import assert from "assert";

import { ModuleBuilder } from "../main.js";

// Compiles the module and runs it, so the tests check what the code does in the engine
async function instantiate(module, imports) {
    const memory = new WebAssembly.Memory({initial: module.memory.pagesSize});
    const wasmModule = await WebAssembly.compile(module.build());
    const instance = await WebAssembly.instantiate(wasmModule, {
        env: {
            "memory": memory
        },
        ...imports
    });
    return {
        exports: instance.exports,
        memory: memory
    };
}

describe("Modules that run in the engine", () => {
    it("Should return the constants as they are given", async () => {
        const values32 = [0, 1, -1, 63, 64, -64, -65, 0x7FFFFFFF, -0x80000000];
        const values64 = [0n, 1n, -1n, 63n, 64n, -64n, -65n, (1n << 63n) - 1n, -(1n << 63n)];

        const module = new ModuleBuilder();

        values32.forEach((v, i) => {
            const f = module.addFunction("c32_" + i);
            f.setReturnType("i32");

            const c = f.getCodeBuilder();
            f.addCode(c.i32_const(v));

            module.exportFunction("c32_" + i);
        });

        values64.forEach((v, i) => {
            const f = module.addFunction("c64_" + i);
            f.setReturnType("i64");

            const c = f.getCodeBuilder();
            f.addCode(c.i64_const(v));

            module.exportFunction("c64_" + i);
        });

        const { exports } = await instantiate(module);

        values32.forEach((v, i) => assert.strictEqual(exports["c32_" + i](), v));
        values64.forEach((v, i) => assert.strictEqual(exports["c64_" + i](), v));
    });

    it("Should run a loop with the params and the locals", async () => {
        const module = new ModuleBuilder();

        // The sum of the integers from 1 to n
        const f = module.addFunction("sum");
        f.addParam("n", "i32");
        f.addLocal("i", "i32");
        f.addLocal("acc", "i64");
        f.setReturnType("i64");

        const c = f.getCodeBuilder();
        f.addCode(
            c.setLocal("i", c.i32_const(1)),
            c.block(c.loop(
                c.br_if(1, c.i32_gt_u(c.getLocal("i"), c.getLocal("n"))),
                c.setLocal(
                    "acc",
                    c.i64_add(
                        c.getLocal("acc"),
                        c.i64_extend_i32_u(c.getLocal("i"))
                    )
                ),
                c.setLocal("i", c.i32_add(c.getLocal("i"), c.i32_const(1))),
                c.br(0)
            )),
            c.getLocal("acc")
        );

        module.exportFunction("sum");

        const { exports } = await instantiate(module);

        assert.strictEqual(exports.sum(0), 0n);
        assert.strictEqual(exports.sum(100), 5050n);
        assert.strictEqual(exports.sum(100000), 5000050000n);
    });

    it("Should take the branches of an if", async () => {
        const module = new ModuleBuilder();

        buildMax();
        buildAbs();

        const { exports } = await instantiate(module);

        assert.strictEqual(exports.max(3, 5), 5);
        assert.strictEqual(exports.max(5, 3), 5);
        assert.strictEqual(exports.max(-5, 3), 3);
        assert.strictEqual(exports.abs(7), 7);
        assert.strictEqual(exports.abs(-7), 7);

        // With then and else
        function buildMax() {
            const f = module.addFunction("max");
            f.addParam("a", "i32");
            f.addParam("b", "i32");
            f.addLocal("r", "i32");
            f.setReturnType("i32");

            const c = f.getCodeBuilder();
            f.addCode(
                c.if(
                    c.i32_gt_s(c.getLocal("a"), c.getLocal("b")),
                    c.setLocal("r", c.getLocal("a")),
                    c.setLocal("r", c.getLocal("b"))
                ),
                c.getLocal("r")
            );

            module.exportFunction("max");
        }

        // Only with then, that returns
        function buildAbs() {
            const f = module.addFunction("abs");
            f.addParam("a", "i32");
            f.setReturnType("i32");

            const c = f.getCodeBuilder();
            f.addCode(
                c.if(
                    c.i32_lt_s(c.getLocal("a"), c.i32_const(0)),
                    c.ret(c.i32_sub(c.i32_const(0), c.getLocal("a")))
                ),
                c.getLocal("a")
            );

            module.exportFunction("abs");
        }
    });

    it("Should store and load the memory", async () => {
        const module = new ModuleBuilder();

        buildPut();
        buildPutHigh();
        buildGetLow();
        buildGetLastByte();

        const { exports, memory } = await instantiate(module);
        const view = new DataView(memory.buffer);

        exports.put(16, 0x1122334455667788n);
        assert.strictEqual(view.getBigUint64(16, true), 0x1122334455667788n);
        assert.strictEqual(exports.getLow(16), 0x55667788);
        assert.strictEqual(exports.getLastByte(16), 0x11);

        exports.putHigh(16, 0xAABBCCDD);
        assert.strictEqual(view.getBigUint64(16, true), 0xAABBCCDD55667788n);
        assert.strictEqual(exports.getLastByte(16), 0xAA);

        // The store with the address and the value
        function buildPut() {
            const f = module.addFunction("put");
            f.addParam("p", "i32");
            f.addParam("v", "i64");

            const c = f.getCodeBuilder();
            f.addCode(c.i64_store(c.getLocal("p"), c.getLocal("v")));

            module.exportFunction("put");
        }

        // The store with the address, the offset and the value
        function buildPutHigh() {
            const f = module.addFunction("putHigh");
            f.addParam("p", "i32");
            f.addParam("v", "i32");

            const c = f.getCodeBuilder();
            f.addCode(c.i32_store(c.getLocal("p"), 4, c.getLocal("v")));

            module.exportFunction("putHigh");
        }

        function buildGetLow() {
            const f = module.addFunction("getLow");
            f.addParam("p", "i32");
            f.setReturnType("i32");

            const c = f.getCodeBuilder();
            f.addCode(c.i32_load(c.getLocal("p")));

            module.exportFunction("getLow");
        }

        // The load with the address and the offset
        function buildGetLastByte() {
            const f = module.addFunction("getLastByte");
            f.addParam("p", "i32");
            f.setReturnType("i32");

            const c = f.getCodeBuilder();
            f.addCode(c.i32_load8_u(c.getLocal("p"), 7));

            module.exportFunction("getLastByte");
        }
    });

    it("Should place the data that is allocated", async () => {
        const module = new ModuleBuilder();

        const p1 = module.alloc([1, 2, 3]);
        const p2 = module.allocString("hi");
        const p3 = module.alloc(16);

        // The allocations are aligned to 64 bits, after the pointer of the address 0
        assert.strictEqual(p1, 8);
        assert.strictEqual(p2, 16);
        assert.strictEqual(p3, 24);

        const { memory } = await instantiate(module);
        const i8 = new Uint8Array(memory.buffer);
        const i32 = new Uint32Array(memory.buffer);

        assert.deepStrictEqual([...i8.slice(p1, p1+3)], [1, 2, 3]);
        assert.deepStrictEqual([...i8.slice(p2, p2+3)], [0x68, 0x69, 0]);

        // The address 0 has the first position that is free
        assert.strictEqual(i32[0], 40);
    });

    it("Should call the functions that are imported", async () => {
        const module = new ModuleBuilder();

        const fTriple = module.addIimportFunction("triple", "test");
        fTriple.addParam("x", "i32");
        fTriple.setReturnType("i32");

        const f = module.addFunction("triplePlusOne");
        f.addParam("x", "i32");
        f.setReturnType("i32");

        const c = f.getCodeBuilder();
        f.addCode(c.i32_add(
            c.call("triple", c.getLocal("x")),
            c.i32_const(1)
        ));

        module.exportFunction("triplePlusOne");

        const { exports } = await instantiate(module, {
            test: {
                triple: (x) => 3*x
            }
        });

        assert.strictEqual(exports.triplePlusOne(5), 16);
    });

    it("Should call the functions of the table", async () => {
        const module = new ModuleBuilder();

        for (const [fnName, op] of [["double", "i32_add"], ["square", "i32_mul"]]) {
            const f = module.addFunction(fnName);
            f.addParam("x", "i32");
            f.setReturnType("i32");

            const c = f.getCodeBuilder();
            f.addCode(c[op](c.getLocal("x"), c.getLocal("x")));

            module.addFunctionToTable(fnName);
        }

        const f = module.addFunction("apply");
        f.addParam("fn", "i32");
        f.addParam("x", "i32");
        f.setReturnType("i32");

        const c = f.getCodeBuilder();
        f.addCode(c.call_indirect(c.getLocal("fn"), c.getLocal("x")));

        module.exportFunction("apply");

        const { exports } = await instantiate(module);

        assert.strictEqual(exports.apply(0, 7), 14);
        assert.strictEqual(exports.apply(1, 7), 49);
    });

    // Regression test: the locals that followed one of several slots got the index of one of its slots
    it("Should index the locals that follow a local of several slots", async () => {
        const module = new ModuleBuilder();

        const f = module.addFunction("inc");
        f.addParam("x", "i64");
        f.addLocal("a", "i32", 3);
        f.addLocal("b", "i64");
        f.setReturnType("i64");

        const c = f.getCodeBuilder();
        f.addCode(
            c.setLocal("b", c.i64_add(c.getLocal("x"), c.i64_const(1))),
            c.getLocal("b")
        );

        module.exportFunction("inc");

        const { exports } = await instantiate(module);

        assert.strictEqual(exports.inc(41n), 42n);
    });
});
