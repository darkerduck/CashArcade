/* Afterglow original score. Four authored themes; the arrangement thickens as the spark climbs. Used by the shared CashArcadeMusic synth. */
(function (root) {
    'use strict';

    // chords：相對主音的 [根音, 三音, 五音]。旋律：[起始十六分音, 相對主音的半音, 長度]。
    // A 段四小節、B 段四小節，共演奏兩輪（16 小節）；第二輪最後一小節改用 turn。
    const THEMES = [
        { name: '夜市慢行', bpm: 104, tonic: 48, groove: 'stroll',
            chords: [[5, 9, 12], [4, 7, 11], [9, 12, 16], [7, 11, 14], [2, 5, 9], [7, 11, 14], [0, 4, 7], [9, 12, 16]],
            melody: [
                [[0, 21, 3], [3, 19, 2], [6, 16, 2], [8, 21, 4], [14, 24, 2]],
                [[0, 23, 3], [3, 19, 2], [6, 16, 2], [8, 19, 6]],
                [[0, 24, 3], [3, 21, 2], [6, 19, 2], [8, 16, 4], [12, 19, 2], [14, 21, 2]],
                [[0, 19, 3], [3, 14, 3], [8, 14, 2], [10, 16, 2], [12, 19, 4]],
                [[0, 21, 2], [2, 24, 4], [8, 17, 3], [11, 19, 2], [14, 21, 2]],
                [[0, 23, 3], [4, 19, 3], [8, 14, 6]],
                [[0, 16, 3], [3, 19, 3], [6, 24, 2], [8, 19, 4], [12, 16, 3]],
                [[0, 21, 6], [8, 16, 3], [12, 14, 2], [14, 16, 2]],
            ],
            turn: [[0, 21, 2], [4, 24, 2], [8, 28, 6]] },
        { name: '霓虹大道', bpm: 118, tonic: 45, groove: 'drive',
            chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17], [5, 8, 12], [8, 12, 15], [7, 11, 14], [7, 11, 14]],
            melody: [
                [[0, 24, 2], [2, 19, 2], [4, 22, 2], [7, 24, 3], [12, 19, 2], [14, 15, 2]],
                [[0, 20, 3], [4, 24, 2], [6, 20, 2], [8, 15, 4], [12, 20, 3]],
                [[0, 22, 2], [2, 19, 2], [4, 22, 2], [7, 27, 4], [12, 26, 2], [14, 22, 2]],
                [[0, 26, 4], [6, 22, 2], [8, 17, 4], [12, 19, 2], [14, 22, 2]],
                [[0, 24, 4], [4, 20, 2], [6, 17, 2], [8, 20, 3], [12, 24, 3]],
                [[0, 27, 4], [4, 24, 2], [6, 20, 2], [8, 24, 6]],
                [[0, 26, 3], [4, 23, 2], [6, 19, 2], [8, 23, 3], [12, 26, 3]],
                [[0, 31, 4], [6, 26, 2], [8, 23, 3], [12, 19, 3]],
            ],
            turn: [[0, 31, 2], [2, 26, 2], [4, 23, 2], [6, 26, 2], [8, 31, 6]] },
        { name: '天線之上', bpm: 108, tonic: 50, groove: 'float',
            chords: [[0, 3, 7], [5, 9, 12], [3, 7, 10], [10, 14, 17], [8, 12, 15], [10, 14, 17], [0, 3, 7], [0, 3, 7]],
            melody: [
                [[0, 19, 6], [8, 15, 4], [12, 14, 4]],
                [[0, 17, 7], [8, 21, 6]],
                [[0, 22, 6], [6, 19, 2], [8, 15, 6]],
                [[0, 14, 7], [10, 17, 3], [13, 19, 3]],
                [[0, 24, 6], [6, 20, 2], [8, 24, 4], [12, 27, 4]],
                [[0, 26, 7], [8, 22, 6]],
                [[0, 19, 3], [3, 24, 3], [8, 27, 6]],
                [[0, 24, 9], [12, 19, 4]],
            ],
            turn: [[0, 24, 4], [4, 27, 4], [8, 31, 7]] },
        { name: '不夜城', bpm: 124, tonic: 40, groove: 'drive',
            chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14], [3, 7, 10], [10, 14, 17], [8, 12, 15], [7, 11, 14]],
            melody: [
                [[0, 24, 2], [3, 27, 2], [6, 31, 2], [8, 31, 3], [11, 27, 2], [14, 26, 2]],
                [[0, 27, 3], [4, 24, 2], [6, 20, 2], [8, 24, 4], [14, 26, 2]],
                [[0, 29, 3], [4, 27, 2], [6, 24, 2], [8, 20, 3], [12, 24, 2], [14, 27, 2]],
                [[0, 26, 4], [6, 22, 2], [8, 26, 3], [12, 31, 4]],
                [[0, 34, 3], [4, 31, 2], [6, 27, 2], [8, 31, 3], [12, 34, 2], [14, 36, 2]],
                [[0, 34, 4], [6, 29, 2], [8, 26, 6]],
                [[0, 32, 3], [4, 27, 2], [6, 24, 2], [8, 27, 3], [12, 32, 3]],
                [[0, 31, 4], [6, 35, 2], [8, 38, 3], [12, 35, 3]],
            ],
            turn: [[0, 35, 2], [2, 31, 2], [4, 26, 2], [6, 31, 2], [8, 35, 3], [12, 38, 4]] },
    ];
    const ENDLESS_LEVEL = 13;

    // level 1–12 對應關卡，13 是不夜城。phase 0–3 是編曲層次。
    function profile(level = 1, phase = 0) {
        const n = Math.min(ENDLESS_LEVEL, Math.max(1, Math.floor(Number(level)) || 1));
        const endless = n === ENDLESS_LEVEL;
        const theme = THEMES[endless ? 3 : Math.floor((n - 1) / 4)];
        const intensity = typeof phase === 'number' && Number.isFinite(phase) ? Math.min(3, Math.max(0, Math.floor(phase))) : 0;
        return { ...theme, level: n, intensity, bpm: theme.bpm + (endless ? 0 : ((n - 1) % 4) * 2), label: `餘光登樓 · ${theme.name}` };
    }

    const low = note => { while (note > 45) note -= 12; while (note < 34) note += 12; return note; };

    const KICK = {
        stroll: [[0, 10], [0, 7, 10], [0, 6, 10], [0, 4, 8, 12]],
        drive: [[0, 8], [0, 8, 14], [0, 4, 8, 12], [0, 4, 8, 12, 14]],
        float: [[0], [0, 10], [0, 8, 10], [0, 4, 8, 12]],
    };
    const BASS = {
        stroll: [[0, 5], [6, 2], [8, 3], [14, 2]],
        drive: [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]],
        float: [[0, 7], [8, 5], [14, 2]],
    };

    function notesForStep(p, index) {
        const at = ((index % 256) + 256) % 256, bar = Math.floor(at / 16), tick = at % 16;
        const chord = p.chords[bar % 8], heat = p.intensity, events = [];
        const add = (voice, note, length, level) => events.push({ voice, note, length, level });

        const line = bar === 15 ? p.turn : p.melody[bar % 8];
        const lead = line.find(([step]) => step === tick);
        if (lead) add('lead', p.tonic + lead[1], lead[2] * 0.92, p.groove === 'float' ? 0.5 : 0.56);
        // 第二層起，旋律在三個十六分音後高八度回聲；只回應四分音以上的長音。
        if (heat >= 2) {
            const reply = line.find(([step, , length]) => step + 3 === tick && length >= 3);
            if (reply) add('echo', p.tonic + reply[1] + 12, 1.6, 0.42);
        }

        const pulse = BASS[p.groove].find(([step]) => step === tick);
        if (pulse) {
            const lift = p.groove === 'drive' ? tick % 8 === 6 : tick === 14;
            add('bass', low(p.tonic + chord[0]) + (lift ? 7 : 0), pulse[1] * 0.86, tick === 0 ? 0.78 : 0.62);
        }

        // 琶音：第 0 層只有反拍，之後變成連續十六分音。
        const dense = heat >= 2 || p.groove === 'float';
        if (dense ? tick % 2 === 1 || heat >= 3 : tick % 4 === 2) {
            const tone = chord[[0, 1, 2, 1][(tick >> (dense ? 0 : 1)) % 4]];
            add('arp', p.tonic + 24 + tone, 0.8, heat >= 3 ? 0.4 : 0.5);
        }

        if (KICK[p.groove][heat].includes(tick)) add('kick', 0, 1, tick === 0 ? 0.74 : 0.6);
        if (heat >= 1 && (tick === 4 || tick === 12)) add('snare', 0, 1, heat >= 3 ? 0.56 : 0.44);
        if (heat >= 2 ? tick % 2 === 0 : tick % 4 === 2) add('hat', 0, 1, tick % 4 === 2 ? 0.52 : 0.3);
        return events;
    }

    const api = Object.freeze({ profile, notesForStep, ENDLESS_LEVEL });
    root.AfterglowScore = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
