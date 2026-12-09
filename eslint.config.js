import js from "@eslint/js";
import globals from "globals";
import mocha from "eslint-plugin-mocha";

export default [
    {
        // Generated files
        ignores: [
            "build/**",
        ],
    },
    js.configs.recommended,
    {
        plugins: {
            mocha,
        },
        languageOptions: {
            ecmaVersion: 2020,
            sourceType: "module",
            globals: {
                ...globals.node,
                ...globals.mocha,
            },
        },
        rules: {
            "indent": [
                "error",
                4
            ],
            "linebreak-style": [
                "error",
                "unix"
            ],
            "quotes": [
                "error",
                "double"
            ],
            "semi": [
                "error",
                "always"
            ],
            "mocha/no-exclusive-tests": "error"
        }
    },
];
