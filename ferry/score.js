// Six original harbour themes for the shared Web Audio sequencer.
// A bar has 16 steps. Each call and answer gives [onset, semitones above tonic, duration].
(function (root) {
    'use strict';
    const themes = [
        {
            label: '淡水・收網點燈', tonic: 62, bpm: 100,
            bass: [0, 7, 9, 4, 5, 0, 7, 7], pluck: [2, 7, 10, 14],
            call: [[0,4,3],[3,7,1],[6,9,3],[10,7,2],[14,2,2]],
            answer: [[0,0,5],[7,2,1],[8,4,2],[11,2,3]],
        }, {
            label: '基隆・騎樓聽雨', tonic: 64, bpm: 106,
            bass: [0, 0, 10, 5, 8, 3, 5, 7], pluck: [1, 3, 6, 9, 11, 14],
            call: [[2,7,1],[4,10,2],[7,7,3],[11,3,1],[12,5,2]],
            answer: [[0,3,2],[3,0,3],[8,-2,1],[10,0,4]],
        }, {
            label: '梧棲・風穿桅杆', tonic: 60, bpm: 114,
            bass: [0, 5, 2, 7, 9, 5, 2, 7], pluck: [0, 3, 6, 11, 14],
            call: [[0,12,2],[4,9,1],[5,7,3],[9,4,2],[12,9,3]],
            answer: [[0,5,4],[6,2,1],[7,5,1],[9,7,2],[14,2,1]],
        }, {
            label: '安平・潮聲入巷', tonic: 65, bpm: 104,
            bass: [0, 5, 7, 0, 9, 2, 5, 7], pluck: [2, 5, 8, 13],
            call: [[0,0,4],[6,4,2],[8,7,1],[10,5,3],[14,4,2]],
            answer: [[1,2,2],[4,-3,2],[7,0,4],[13,2,2]],
        }, {
            label: '高雄・河岸搖擺', tonic: 63, bpm: 118,
            bass: [0, 9, 2, 7, 4, 9, 5, 7], pluck: [2, 4, 7, 10, 13, 15],
            call: [[1,7,2],[4,4,2],[7,9,1],[8,12,3],[13,9,1]],
            answer: [[0,2,2],[3,5,2],[6,7,2],[10,4,1],[12,2,2]],
        }, {
            label: '澎湖・花火滿舷', tonic: 62, bpm: 126,
            bass: [0, 2, 5, 7, 9, 4, 5, 7], pluck: [0, 2, 6, 9, 11, 14],
            call: [[0,7,1],[2,9,1],[4,14,3],[8,12,2],[11,7,1],[12,9,2]],
            answer: [[0,5,3],[4,2,1],[6,5,3],[10,9,2],[14,7,1]],
        },
    ];
    function profile(level) {
        const theme = themes[level - 1] || themes[0];
        return { ...theme, level, intensity: 0 };
    }
    function notesForStep(theme, index) {
        const bar = Math.floor(index / 16) % 16, beat = index % 16;
        const { tonic, bass, pluck } = theme;
        const low = tonic - 24 + bass[bar % 8];
        const refrain = bar >= 8;
        const notes = [];
        function hit(voice, note, length, level) {
            notes.push({ voice, note, length, level });
        }
        if (beat === 0 || beat === 8) {
            hit('bass', low + (beat === 8 ? 7 : 0), beat === 0 ? 5 : 3, .72);
            hit('kick', 0, 1, .6);
        }
        if (beat === 4 || beat === 12) hit('snare', 0, 1, .42);
        if (beat % 4 === 2 || refrain && beat === 15) hit('hat', 0, 1, .46);
        const pick = pluck.indexOf(beat);
        if (pick >= 0) hit('arp', low + [19,24,31,26][(pick + bar) % 4], 1.45, .73);
        // Leave a breath before each eight-bar turnaround. The second pass adds a lower answering voice.
        if (bar % 8 === 7) {
            if (beat === 0 || beat === 6) hit('lead', tonic + (beat ? 0 : 2), 5, .58);
            if (beat === 10) hit('echo', tonic + 7, 3, .45);
        } else {
            const line = bar % 2 ? theme.answer : theme.call;
            for (const [at, pitch, length] of line) {
                if (beat === at) hit('lead', tonic + pitch, length, .57);
                if (refrain && beat === at + 3 && length >= 2) hit('echo', tonic + pitch - 12, 1.8, .48);
            }
        }
        return notes;
    }
    const api = Object.freeze({ profile, notesForStep });
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.FerryScore = api;
})(globalThis);
