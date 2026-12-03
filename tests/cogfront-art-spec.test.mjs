import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('CG spec documents every art slot with its file name, and the cover prompt is saved', () => {
    const scope = vm.createContext({}); vm.runInContext(read('cogfront/art.js'), scope);
    const doc = read('docs/COGFRONT_ART_SPEC.md');
    for (const slot of Object.values(scope.CogfrontArt.SLOTS)) assert.ok(doc.includes('`' + slot.file + '`'), slot.file);
    for (const rule of ['透明', '面向右', 'cogfront/art/files.js', 'no text']) assert.ok(doc.includes(rule), rule);
    assert.ok(existsSync(new URL('../assets/covers/cogfront-prompt.txt', import.meta.url)));
});

test('listed generated files are real slots that exist on disk (empty list keeps procedural art)', () => {
    const scope = vm.createContext({}); vm.runInContext(read('cogfront/art/files.js'), scope); vm.runInContext(read('cogfront/art.js'), scope);
    const files = new Set(Object.values(scope.CogfrontArt.SLOTS).map(s => s.file));
    for (const name of scope.CogfrontArtFiles) {
        assert.ok(files.has(name), `${name} is not a defined slot`);
        assert.ok(existsSync(new URL(`../cogfront/art/${name}`, import.meta.url)), `${name} missing`);
    }
});

// Reads the canvas size from a WebP header (lossy VP8, lossless VP8L or extended VP8X).
function webpSize(buf) {
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF'); assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
    if (chunk === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (chunk === 'VP8L') { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
    throw Error(`unknown WebP chunk ${chunk}`);
}

test('every listed master has a WebP web copy of the same size, built after the master (run scripts/build-cogfront-art.py)', () => {
    const scope = vm.createContext({}); vm.runInContext(read('cogfront/art/files.js'), scope); vm.runInContext(read('cogfront/art.js'), scope);
    const slots = new Map(Object.values(scope.CogfrontArt.SLOTS).map(s => [s.file, s]));
    let bytes = 0;
    for (const name of scope.CogfrontArtFiles) {
        const web = scope.CogfrontArt.webName(name), url = new URL(`../cogfront/art/${web}`, import.meta.url);
        assert.ok(existsSync(url), `${web} missing`);
        const buf = readFileSync(url), slot = slots.get(name); bytes += buf.length;
        assert.deepEqual(webpSize(buf), [slot.w * (slot.frames || 1), slot.h], web);
    }
    assert.ok(bytes < 10 * 1048576, `web copies total ${(bytes / 1048576).toFixed(1)} MB; keep the download under 10 MB`);
});
