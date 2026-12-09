import assert from "assert";

import { ModuleBuilder, ModuleBuilderWat } from "../main.js";

// The lines of the text, without the indentation
function lines(wat) {
    return wat.flat(Infinity).join("\n").split("\n").map((l) => l.trim().replace(/\s+/g, " "));
}

function methodNames(codeBuilder) {
    return Object.getOwnPropertyNames(Object.getPrototypeOf(codeBuilder)).filter((n) => n != "constructor");
}

describe("Basic tests for the WAT generator", () => {
    it("Should generate the text of a module", () => {
        const module = new ModuleBuilderWat();

        const fLog = module.addIimportFunction("log", "debug");
        fLog.addParam("x", "i32");

        const f = module.addFunction("zeros", "Counts the leading and the trailing zeros of x");
        f.addParam("x", "i32");
        f.addLocal("r", "i32");
        f.setReturnType("i32");

        const c = f.getCodeBuilder();
        f.addCode(
            c.setLocal("r", c.i32_add(
                c.i32_clz(c.getLocal("x")),
                c.i32_ctz(c.getLocal("x"))
            )),
            c.if(
                c.i32_eqz(c.getLocal("r")),
                c.unreachable()
            ),
            c.call("log", c.getLocal("r")),
            c.getLocal("r")
        );

        module.exportFunction("zeros");

        assert.deepStrictEqual(lines(module.build()), [
            "(module",
            "(type $_sig_i32 (func (param i32)))",
            "(type $_sig_i32ri32 (func (param i32) (result i32)))",
            "(import \"env\" \"memory\" (memory 1))",
            "(import \"debug\" \"log\" (func $log (type $_sig_i32)))",
            "(export \"zeros\" (func $zeros))",
            ";; Counts the leading and the trailing zeros of x",
            "(func $zeros (type $_sig_i32ri32)",
            "(param $x i32)",
            "(result i32)",
            "(local $r i32)",
            "get_local $x",
            "i32.clz",
            "get_local $x",
            "i32.ctz",
            "i32.add",
            "set_local $r",
            "get_local $r",
            "i32.eqz",
            "if",
            "unreachable",
            "end",
            "get_local $r",
            "call $log",
            "get_local $r",
            ")",
            "(data (i32.const 0) \"\\08\\00\\00\\00\")",
            ")"
        ]);
    });

    it("Should count the zeros of the integers of 64 bits", () => {
        const module = new ModuleBuilderWat();

        const f = module.addFunction("f");
        f.addParam("x", "i64");

        const c = f.getCodeBuilder();

        assert.deepStrictEqual(lines(c.i64_clz(c.getLocal("x"))), ["get_local $x", "i64.clz"]);
        assert.deepStrictEqual(lines(c.i64_ctz(c.getLocal("x"))), ["get_local $x", "i64.ctz"]);
    });

    // unreachable was only available with a typo in its name
    it("Should keep the old name of unreachable", () => {
        const module = new ModuleBuilderWat();

        const c = module.addFunction("f").getCodeBuilder();

        assert.strictEqual(c.unreachable(), "unreachable");
        assert.strictEqual(c.ureachable(), "unreachable");
    });

    it("Should have the instructions that the binary builder has", () => {
        const c = new ModuleBuilder().addFunction("f").getCodeBuilder();
        const cWat = new ModuleBuilderWat().addFunction("f").getCodeBuilder();

        const missing = methodNames(c).filter((n) => typeof cWat[n] !== "function");

        assert.deepStrictEqual(missing, []);
    });
});
