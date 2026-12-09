import assert from "assert";

import * as utils from "../src/utils.js";

// Decodes an unsigned LEB128 as the WebAssembly specification defines it
function decodeUnsigned(bytes) {
    let res = 0n;
    for (let i=0; i<bytes.length; i++) {
        const isLast = (i == bytes.length-1);
        assert.strictEqual((bytes[i] & 0x80) == 0, isLast, "Only the last byte has the bit 7 clear");
        res += BigInt(bytes[i] & 0x7F) << BigInt(7*i);
    }
    return res;
}

// Decodes a signed LEB128: the bit 6 of the last byte is the sign
function decodeSigned(bytes) {
    const res = decodeUnsigned(bytes);
    if (bytes[bytes.length-1] & 0x40) {
        return res - (1n << BigInt(7*bytes.length));
    }
    return res;
}

// The values next to each power of two, where the length of the encoding changes
function boundaries(bits) {
    const res = [0n];
    for (let i=0n; i<bits; i++) {
        for (const d of [-1n, 0n, 1n]) {
            res.push((1n << i) + d);
            res.push(-(1n << i) + d);
        }
    }
    return res;
}

describe("LEB128 encoders", () => {
    it("Should encode the unsigned integers", () => {
        assert.deepStrictEqual(utils.varuint32(0), [0x00]);
        assert.deepStrictEqual(utils.varuint32(127), [0x7f]);
        assert.deepStrictEqual(utils.varuint32(128), [0x80, 0x01]);
        assert.deepStrictEqual(utils.varuint32(624485), [0xe5, 0x8e, 0x26]);
        assert.deepStrictEqual(utils.varuint32(0xFFFFFFFF), [0xff, 0xff, 0xff, 0xff, 0x0f]);
        assert.deepStrictEqual(
            utils.varuint64(0xFFFFFFFFFFFFFFFFn),
            [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x01]
        );
    });

    it("Should encode the signed integers", () => {
        assert.deepStrictEqual(utils.varint32(0), [0x00]);
        assert.deepStrictEqual(utils.varint32(1), [0x01]);
        assert.deepStrictEqual(utils.varint32(-1), [0x7f]);
        assert.deepStrictEqual(utils.varint32(63), [0x3f]);
        assert.deepStrictEqual(utils.varint32(64), [0xc0, 0x00]);
        assert.deepStrictEqual(utils.varint32(-65), [0xbf, 0x7f]);
        assert.deepStrictEqual(utils.varint32(-123456), [0xc0, 0xbb, 0x78]);
        assert.deepStrictEqual(utils.varint32(-0x80000000), [0x80, 0x80, 0x80, 0x80, 0x78]);
    });

    it("Should encode the signed integers of 32 bits so that they decode to the same value", () => {
        for (const v of boundaries(32n)) {
            if ((v < -(1n << 31n)) || (v >= (1n << 31n))) continue;
            const bytes = utils.varint32(v);
            assert.strictEqual(decodeSigned(bytes), v);
            assert(bytes.length <= 5, `${v} takes ${bytes.length} bytes`);
        }
    });

    it("Should encode the signed integers of 64 bits so that they decode to the same value", () => {
        for (const v of boundaries(64n)) {
            if ((v < -(1n << 63n)) || (v >= (1n << 63n))) continue;
            const bytes = utils.varint64(v);
            assert.strictEqual(decodeSigned(bytes), v);
            assert(bytes.length <= 10, `${v} takes ${bytes.length} bytes`);
        }
    });

    it("Should encode the values over the signed maximum as their two's complement", () => {
        assert.strictEqual(decodeSigned(utils.varint32(0xFFFFFFFF)), -1n);
        assert.strictEqual(decodeSigned(utils.varint32(0x80000000)), -(1n << 31n));
        assert.strictEqual(decodeSigned(utils.varint64(0xFFFFFFFFFFFFFFFFn)), -1n);
        assert.strictEqual(decodeSigned(utils.varint64(1n << 63n)), -(1n << 63n));
    });

    it("Should reject the integers that are out of range", () => {
        assert.throws(() => utils.varuint32(0x100000000), /Number too big/);
        assert.throws(() => utils.varuint32(-1), /Number cannot be negative/);
        assert.throws(() => utils.varuint64(1n << 64n), /Number too big/);
        assert.throws(() => utils.varint32(0x100000000), /Number too big/);
        assert.throws(() => utils.varint32(-0x80000001), /Number too small/);
        assert.throws(() => utils.varint64(1n << 64n), /Number too big/);
        assert.throws(() => utils.varint64(-(1n << 63n) - 1n), /Number too small/);
    });
});
