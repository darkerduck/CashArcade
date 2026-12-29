// 鏡花六影 階段 3 驗收測試（配樂）。由規格附上，請勿修改；不通過就修正程式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const S = createRequire(import.meta.url)('../sixfold/score.js');
const pc = n => ((n % 12) + 12) % 12, LEVELS = [1, 5, 9, 13], STEPS = Array.from({ length: 256 }, (_, i) => i);
const chordOf = (p, bar) => { const { root } = S.barOf(p, bar); return [0, 2, 4].map(d => pc(p.base + S.pitch(root + d))); };

test('四首曲子對應三章與無盡模式，超出範圍的值會退回安全值', () => {
    const names = Array.from({ length: 13 }, (_, i) => S.profile(i + 1).label);
    assert.equal(new Set(names).size, 4); assert.equal(S.ENDLESS_LEVEL, 13);
    for (const i of [0, 4, 8]) { assert.equal(new Set(names.slice(i, i + 4)).size, 1); assert.ok(S.profile(i + 4).bpm > S.profile(i + 1).bpm); }
    assert.equal(S.profile(NaN).level, 1); assert.equal(S.profile(99).level, 13);
    assert.equal(S.profile(1, 'shield').intensity, 0); assert.equal(S.profile(1, 9).intensity, 3); assert.equal(S.profile(1, -2).intensity, 0);
});

test('後 8 小節是前 8 小節的倒影：節奏相同，音高上下相反', () => {
    for (const level of LEVELS) {
        const p = S.profile(level), axis = 2 * p.base + 24, lead = i => S.notesForStep(p, i).find(e => e.voice === 'lead');
        for (let i = 0; i < 128; i++) { const a = lead(i), b = lead(i + 128); assert.equal(Boolean(a), Boolean(b), `${p.label} ${i}`); if (a) { assert.equal(a.note + b.note, axis, `${p.label} ${i}`); assert.equal(a.length, b.length); } }
    }
});

test('強拍落在和弦音上、低音走根音、第二聲部是和弦音，而且 16 小節可以無縫循環', () => {
    const voices = new Set(['lead', 'echo', 'arp', 'bass', 'kick', 'snare', 'hat']);
    for (const level of LEVELS) for (const heat of [0, 1, 2, 3]) {
        const p = S.profile(level, heat);
        for (const i of STEPS) {
            const events = S.notesForStep(p, i), chord = chordOf(p, Math.floor(i / 16));
            assert.deepEqual(events, S.notesForStep(p, i + 256)); assert.ok(events.length <= 7);
            assert.equal(new Set(events.map(e => e.voice)).size, events.length, '同一格不會有兩個相同聲部');
            for (const e of events) {
                assert.ok(voices.has(e.voice) && Number.isFinite(e.note) && e.length > 0 && e.level > 0 && e.level <= 1);
                if (e.voice === 'lead') { assert.ok(e.note >= 60 && e.note <= 86, `${p.label} ${i} ${e.note}`); if (i % 8 === 0) assert.ok(chord.includes(pc(e.note)), `${p.label} ${i}`); }
                if (e.voice === 'echo' || e.voice === 'arp') assert.ok(chord.includes(pc(e.note)), `${p.label} ${i} ${e.voice}`);
                if (e.voice === 'bass') { assert.ok(e.note >= 34 && e.note <= 52); if (i % 16 === 0) assert.equal(pc(e.note), chord[0]); }
            }
        }
    }
});

test('層次越高編曲越滿，旋律不變；第二聲部從第 2 層才加入', () => {
    for (const level of LEVELS) {
        const count = heat => STEPS.reduce((n, i) => n + S.notesForStep(S.profile(level, heat), i).length, 0), pick = (heat, voice) => STEPS.map(i => S.notesForStep(S.profile(level, heat), i).find(e => e.voice === voice)?.note ?? null);
        for (const heat of [1, 2, 3]) { assert.ok(count(heat) > count(heat - 1), `${level} ${heat}`); assert.deepEqual(pick(heat, 'lead'), pick(0, 'lead')); }
        assert.ok(pick(1, 'echo').every(n => n === null)); assert.ok(pick(2, 'echo').some(n => n !== null));
    }
});
