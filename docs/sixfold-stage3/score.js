/* Sixfold original score「鏡射」. Four authored themes in the Dorian mode, the one diatonic mode that is its own mirror image:
   bars 9-16 are bars 1-8 turned upside down, melody and chords alike. Used by the shared CashArcadeMusic synth. */
(function (root) {
    'use strict';

    const DORIAN = [0, 2, 3, 5, 7, 9, 10];
    const MIRROR = 14;          // 音級 d 的倒影是 14 - d，也就是以高八度的主音為鏡面
    const mod7 = n => ((n % 7) + 7) % 7;
    const pitch = degree => 12 * Math.floor(degree / 7) + DORIAN[mod7(degree)];

    // base：音級 0 的 MIDI 音高。chords：前 8 小節的和弦根音（音級）。
    // melody：[起始十六分音, 音級, 長度]，每行一小節。後 8 小節由 MIRROR 算出來，不用寫。
    const THEMES = [
        { name: '單影', bpm: 92, base: 62, groove: 'still', chords: [0, 6, 3, 0, 2, 3, 1, 6], melody: [
            [[0, 4, 4], [4, 5, 2], [6, 4, 2], [8, 7, 4], [12, 4, 2], [14, 2, 2]],
            [[0, 3, 4], [4, 4, 2], [6, 3, 2], [8, 1, 6]],
            [[0, 3, 3], [3, 5, 3], [6, 7, 2], [8, 5, 4], [12, 7, 3]],
            [[0, 4, 6], [8, 2, 3], [11, 3, 2], [13, 4, 3]],
            [[0, 6, 3], [3, 4, 3], [6, 6, 2], [8, 9, 4], [12, 8, 2], [14, 6, 2]],
            [[0, 7, 4], [4, 5, 2], [6, 7, 2], [8, 10, 4], [12, 7, 3]],
            [[0, 8, 3], [3, 5, 3], [6, 3, 2], [8, 5, 4], [12, 3, 2], [14, 1, 2]],
            [[0, 3, 6], [8, 6, 6]],
        ] },
        { name: '十字迴廊', bpm: 106, base: 64, groove: 'cross', chords: [0, 3, 6, 4, 0, 2, 3, 6], melody: [
            [[0, 7, 2], [3, 9, 2], [6, 7, 2], [8, 4, 2], [11, 7, 2], [14, 8, 2]],
            [[0, 10, 3], [3, 9, 2], [6, 7, 2], [8, 5, 4], [13, 7, 2]],
            [[0, 8, 2], [3, 6, 2], [6, 8, 2], [8, 10, 3], [11, 8, 2], [14, 6, 2]],
            [[0, 6, 3], [4, 4, 2], [6, 6, 2], [8, 8, 6]],
            [[0, 9, 2], [3, 7, 2], [6, 9, 2], [8, 11, 3], [11, 9, 2], [14, 7, 2]],
            [[0, 9, 3], [3, 6, 3], [6, 4, 2], [8, 6, 4], [12, 9, 3]],
            [[0, 10, 2], [3, 7, 2], [6, 5, 2], [8, 7, 3], [11, 10, 2], [14, 9, 2]],
            [[0, 8, 4], [4, 6, 2], [6, 3, 2], [8, 6, 4], [12, 8, 3]],
        ] },
        { name: '六瓣', bpm: 114, base: 59, groove: 'six', chords: [0, 6, 2, 3, 0, 1, 3, 6], melody: [
            [[0, 4, 3], [3, 7, 3], [6, 9, 3], [9, 7, 3], [12, 4, 2], [14, 5, 2]],
            [[0, 6, 3], [3, 8, 3], [6, 10, 3], [9, 8, 3], [12, 6, 4]],
            [[0, 9, 3], [3, 11, 3], [6, 9, 3], [9, 6, 3], [12, 4, 2], [14, 6, 2]],
            [[0, 7, 6], [6, 5, 3], [9, 7, 3], [12, 10, 4]],
            [[0, 11, 3], [3, 9, 3], [6, 7, 3], [9, 9, 3], [12, 11, 2], [14, 12, 2]],
            [[0, 12, 3], [3, 10, 3], [6, 8, 3], [9, 10, 3], [12, 8, 4]],
            [[0, 10, 3], [3, 7, 3], [6, 5, 3], [9, 3, 3], [12, 5, 2], [14, 7, 2]],
            [[0, 8, 6], [6, 6, 3], [9, 3, 3], [12, 6, 4]],
        ] },
        { name: '無盡萬花', bpm: 122, base: 61, groove: 'whirl', chords: [0, 0, 6, 3, 2, 3, 4, 6], melody: [
            [[0, 9, 2], [2, 7, 2], [4, 9, 2], [6, 11, 2], [8, 9, 3], [12, 7, 2], [14, 8, 2]],
            [[0, 9, 2], [2, 11, 2], [4, 9, 2], [6, 7, 2], [8, 4, 3], [12, 7, 2], [14, 9, 2]],
            [[0, 10, 2], [2, 8, 2], [4, 10, 2], [6, 13, 2], [8, 10, 3], [12, 8, 2], [14, 6, 2]],
            [[0, 7, 2], [2, 10, 2], [4, 7, 2], [6, 5, 2], [8, 7, 5], [14, 8, 2]],
            [[0, 9, 3], [3, 6, 3], [6, 9, 2], [8, 11, 3], [11, 9, 3], [14, 8, 2]],
            [[0, 7, 3], [3, 10, 3], [6, 7, 2], [8, 5, 3], [11, 7, 3], [14, 5, 2]],
            [[0, 6, 3], [3, 8, 3], [6, 11, 2], [8, 8, 3], [11, 6, 3], [14, 8, 2]],
            [[0, 10, 4], [4, 8, 2], [6, 6, 2], [8, 8, 2], [10, 10, 2], [12, 13, 4]],
        ] },
    ];
    const ENDLESS_LEVEL = 13;

    // level 1–12 對應關卡，13 是無盡萬花。phase 0–3 是編曲層次。
    function profile(level = 1, phase = 0) {
        const n = Math.min(ENDLESS_LEVEL, Math.max(1, Math.floor(Number(level)) || 1)), endless = n === ENDLESS_LEVEL;
        const theme = THEMES[endless ? 3 : Math.floor((n - 1) / 4)];
        const intensity = typeof phase === 'number' && Number.isFinite(phase) ? Math.min(3, Math.max(0, Math.floor(phase))) : 0;
        return { ...theme, level: n, intensity, bpm: theme.bpm + (endless ? 0 : ((n - 1) % 4) * 2), label: `鏡花六影 · ${theme.name}` };
    }

    /* 第 bar 小節（0–15）的旋律與和弦音級。後半段是前半段的倒影，大三和弦與小三和弦也會互換。 */
    function barOf(p, bar) {
        const b = ((bar % 16) + 16) % 16, flip = b >= 8, r = p.chords[b % 8];
        return {
            line: flip ? p.melody[b % 8].map(([at, d, len]) => [at, MIRROR - d, len]) : p.melody[b],
            root: flip ? mod7(MIRROR - 4 - r) : r,
        };
    }

    const low = note => { while (note > 45) note -= 12; while (note < 34) note += 12; return note; };
    /* 鏡中的第二聲部：和旋律反向移動，再貼到最近的和弦音，所以一定和諧。 */
    function reflect(p, degree, root) {
        const want = p.base + pitch(MIRROR - degree), sung = p.base + pitch(degree);
        let best = null;
        for (let d = root - 7; d <= root + 14; d += 7) for (const step of [0, 2, 4]) {
            const note = p.base + pitch(d + step);
            if ((note - sung) % 12 === 0) continue;
            if (best === null || Math.abs(note - want) < Math.abs(best - want)) best = note;
        }
        return best;
    }

    const KICK = {
        still: [[0], [0, 8], [0, 6, 10], [0, 4, 8, 12]],
        cross: [[0, 8], [0, 6, 10], [0, 4, 8, 12], [0, 4, 8, 12, 14]],
        six: [[0, 8], [0, 6, 10], [0, 3, 6, 10, 13], [0, 4, 8, 12, 14]],
        whirl: [[0, 8], [0, 4, 8, 12], [0, 4, 8, 12], [0, 4, 8, 12, 14]],
    };
    const BASS = {
        still: [[0, 7], [8, 5], [14, 2]],
        cross: [[0, 3], [4, 2], [6, 2], [8, 3], [12, 2], [14, 2]],
        six: [[0, 3], [3, 3], [6, 3], [9, 3], [12, 2], [14, 2]],
        whirl: [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]],
    };
    // 琶音以小節正中央為鏡面，左右對稱；數字是和弦的第幾個音，3 是高八度的根音。
    const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 2];

    function notesForStep(p, index) {
        const at = ((index % 256) + 256) % 256, tick = at % 16, heat = p.intensity, { line, root } = barOf(p, Math.floor(at / 16)), events = [];
        const add = (voice, note, length, level) => events.push({ voice, note, length, level });

        const lead = line.find(([step]) => step === tick);
        if (lead) {
            add('lead', p.base + pitch(lead[1]), lead[2] * 0.92, p.groove === 'still' ? 0.5 : 0.55);
            if (heat >= 2 && lead[2] >= 3) add('echo', reflect(p, lead[1], root), lead[2] * 0.8, 0.44);
        }

        const pulse = BASS[p.groove].find(([step]) => step === tick);
        if (pulse) add('bass', low(p.base + pitch(root)) + (tick === 14 || (p.groove === 'whirl' && tick === 6) ? 7 : 0), pulse[1] * 0.86, tick === 0 ? 0.78 : 0.62);

        // 第 0 層只有反拍，之後越來越密
        if (heat >= 3 || (heat === 2 ? tick % 2 === 1 || tick % 4 === 2 : heat === 1 ? tick % 2 === 0 && tick % 8 !== 0 : tick % 4 === 2)) {
            const tone = ARP[Math.min(tick, 16 - tick)];
            add('arp', p.base + pitch(root + (tone === 3 ? 7 : tone * 2)) + (root >= 4 ? 0 : 12), 0.8, heat >= 2 ? 0.42 : 0.5);
        }

        if (KICK[p.groove][heat].includes(tick)) add('kick', 0, 1, tick === 0 ? 0.74 : 0.6);
        if (heat >= 1 && (tick === 4 || tick === 12)) add('snare', 0, 1, heat >= 3 ? 0.56 : 0.44);
        if (heat >= 2 ? tick % 2 === 0 : tick % 4 === 2) add('hat', 0, 1, tick % 4 === 2 ? 0.5 : 0.3);
        return events;
    }

    const api = Object.freeze({ profile, notesForStep, barOf, pitch, MIRROR, ENDLESS_LEVEL });
    root.SixfoldScore = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
