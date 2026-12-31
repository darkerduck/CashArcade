// Original nocturnes for the arcade's sequencer. A second voice answers
// the first one when the first object wakes up.
const themes = [
    ['月桂夜班', 73, 57, [4,1,5,3,2,7,6,1]],
    ['空席之間', 82, 58, [2,5,3,7,4,2,6,0]],
    ['過站不候', 91, 55, [1,3,5,4,1,2,4,6]],
    ['百合的夢', 69, 60, [6,3,2,7,1,4,5,2]],
    ['霧裡三聲', 78, 56, [3,6,0,1,4,2,5,3]],
    ['零點以後', 66, 59, [7,4,2,1,5,3,4,0]]
];
export function profile(level=1, phase) {
    const [label,bpm] = themes[level-1];
    return {label,bpm,level,intensity:phase === 'listen' ? 1 : 0};
}
export function notesForStep({level,intensity}, step) {
    const [,, tonic, melody] = themes[level-1];
    const scale = level % 2 ? [0,2,3,5,7,9,10] : [0,2,3,5,7,8,11];
    const bar = Math.floor(step / 16), pos = step % 16;
    const root = [0,3,5,4,2,1,3,0][bar%8], calls = [];
    function add(voice, degree, length, gain) {
        const pitch = tonic + scale[degree%7] + 12*Math.floor(degree/7);
        calls.push({voice, note:pitch, level:gain, length});
    }
    if (!pos) {
        add('pad',root,13,.135);
        add('bass',root,5,.135);
    }
    if (pos===6 || (pos===12 && bar%2===0)) add('arp',root+4,2,.095);
    if (pos===(bar%2 ? 3 : 2)) add('echo',melody[bar%8]+7,4,.14);
    if (pos===9 && bar%4!==3) add('echo',melody[(bar+3)%8]+7,2.5,.115);
    if (intensity && pos===14) add('arp',melody[(bar+2)%8]+4,1.5,.08);
    return calls;
}
