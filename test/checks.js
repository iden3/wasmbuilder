import assert from "assert";

import { ModuleBuilder, ModuleBuilderWat } from "../main.js";

// The two builders make the same checks while the module is defined
for (const Builder of [ModuleBuilder, ModuleBuilderWat]) {
    describe(`Checks of ${Builder.name}`, () => {
        // Regression test: the first param or local, the one with the index 0, could be declared again
        it("Should reject a param or a local that is declared twice", () => {
            const module = new Builder();

            const f = module.addFunction("f");
            f.addParam("x", "i32");
            f.addParam("y", "i32");
            f.addLocal("z", "i32");

            assert.throws(() => f.addParam("x", "i32"), /param already exists/);
            assert.throws(() => f.addParam("y", "i32"), /param already exists/);
            assert.throws(() => f.addLocal("x", "i32"), /local already exists/);
            assert.throws(() => f.addLocal("z", "i32"), /local already exists/);
        });

        it("Should reject a function that is defined twice", () => {
            const module = new Builder();

            module.addIimportFunction("imp", "env");
            module.addFunction("f");

            assert.throws(() => module.addFunction("f"), /Function already defined: f/);
            assert.throws(() => module.addFunction("imp"), /Function already defined: imp/);
        });

        // Regression test: the import was accepted, and the build failed later with an error that did not explain it
        it("Should reject an import function that is declared after an internal one", () => {
            const module = new Builder();

            module.addIimportFunction("imp1", "env");
            module.addFunction("f");

            assert.throws(
                () => module.addIimportFunction("imp2", "env"),
                /Import functions must be declared before internal: imp2/
            );
        });

        // Regression test: the error said that the function was undefined
        it("Should name the function in the error of a local that is not defined", () => {
            const module = new Builder();

            const f = module.addFunction("myFunction");
            const c = f.getCodeBuilder();

            assert.throws(() => c.getLocal("x"), /Function: myFunction local: x/);
            assert.throws(() => c.setLocal("x", c.i32_const(0)), /Function: myFunction local: x/);
            assert.throws(() => c.teeLocal("x", c.i32_const(0)), /Function: myFunction local: x/);
        });

        it("Should reject the use of a function that is not defined", () => {
            const module = new Builder();

            const f = module.addFunction("f");
            const c = f.getCodeBuilder();

            assert.throws(() => c.call("g"), /Function not defined: Function: g/);
            assert.throws(() => module.exportFunction("g"), /Function not defined: g/);
        });
    });
}
