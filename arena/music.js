(() => {
    'use strict';
    // Original field and boss motifs for the three sectors.
    const themes=[
        {name:'銅線脈動',root:48,bpm:142,chords:[[0,3,7],[5,8,12],[8,12,15],[7,11,14]],melody:[[0,7,10,12,7,3],[5,12,8,15,12,8],[8,15,12,20,15,12],[7,11,14,19,14,11]]},
        {name:'鋸齒指令',root:43,bpm:158,chords:[[0,3,6],[1,5,8],[0,3,7],[7,10,14]],melody:[[12,6,3,0,6,12],[13,8,5,1,8,13],[15,12,7,3,7,12],[14,10,7,2,10,19]]},
        {name:'磁流回聲',root:50,bpm:148,chords:[[0,3,7],[10,14,17],[5,8,12],[7,10,14]],melody:[[7,12,15,10,7,12],[10,17,14,22,17,14],[12,8,5,15,12,8],[14,10,7,19,17,14]]},
        {name:'離子心跳',root:46,bpm:166,chords:[[0,3,7],[6,10,13],[1,5,8],[7,11,14]],melody:[[0,12,7,15,3,12],[6,18,13,22,10,18],[1,13,8,17,5,13],[7,19,14,23,11,19]]},
        {name:'封鎖線之外',root:45,bpm:154,chords:[[0,3,7],[8,12,15],[3,7,10],[7,11,14]],melody:[[12,7,3,10,15,12],[8,15,20,12,15,8],[15,10,7,19,15,10],[19,14,11,7,14,19]]},
        {name:'零時解鎖',root:42,bpm:174,chords:[[0,3,7],[1,5,8],[8,12,15],[7,11,14]],melody:[[0,3,12,7,15,19],[13,8,1,5,17,20],[8,20,15,12,24,20],[19,14,7,11,23,26]]},
    ];
    // Sixteenth-note placements for each theme. Roots, fifths and octaves
    // move independently from the kick, leaving room for the arc cannon.
    const grooves = [
        { kick:[0,6,10], snare:[4,12], bass:[0,3,6,8,11,14], call:[0,3,6,8,11,14], arp:[2,5,10,13] },
        { kick:[0,3,6,8,14], snare:[4,12], bass:[0,2,5,8,10,13], call:[0,2,5,8,10,14], arp:[1,4,7,10,13] },
        { kick:[0,7,10], snare:[4,12], bass:[0,3,7,10,12,15], call:[0,3,5,9,12,15], arp:[1,4,6,11,14] },
        { kick:[0,2,8,10], snare:[6,12], bass:[0,3,6,8,11,14], call:[0,3,6,9,12,14], arp:[2,5,7,10,13] },
        { kick:[0,4,8,12], snare:[4,12], bass:[0,2,6,7,10,14], call:[0,2,6,9,11,14], arp:[2,6,10,14] },
        { kick:[0,3,5,8,11,14], snare:[4,12], bass:[0,3,5,7,10,12,14], call:[0,3,5,8,11,13], arp:[1,4,6,9,12,15] },
    ];
    function profile(wave = 1, phase = 0) {
        const level = Math.max(1, Math.min(12, Math.floor(wave) || 1));
        const boss = level % 4 === 0, index = Math.floor((level - 1) / 4) * 2 + Number(boss);
        const theme = themes[index];
        const intensity = phase === 'overload' && boss || phase === 'surge' && !boss ? 2 : phase === 'pressure' ? 1 : 0;
        const stage = (boss ? ['頭目戰','強襲','過載'] : ['出擊','交鋒','突圍'])[intensity];
        const bpm = theme.bpm + (boss && intensity === 2 ? 8 : 0);
        return { ...theme, level, index, boss, intensity, bpm, stage, label:theme.name + ' · ' + stage + ' · ' + bpm + ' BPM' };
    }

    // Four related four-bar phrases. Start consecutive waves on different
    // phrases, keeping bar boundaries aligned across changes in intensity.
    function notesForStep(p, index) {
        const bar = (Math.floor(index / 16) + (p.boss ? 0 : (p.level - 1) % 4 * 4)) % 16;
        const phrase = bar >> 2, step = index % 16, beat = bar % 4;
        const chord = p.chords[beat], melody = p.melody[beat], groove = grooves[p.index];
        const high = p.intensity === 2, tension = p.intensity > 0;
        const lift = phrase === 1 || phrase === 3, breakBar = bar === 7 || bar === 15;
        const notes = [];
        const add = (voice, note, length, level) => notes.push({voice, note, length, level});

        // The shared synth adds an open fifth on a downbeat bass. The third
        // and a delayed upper voicing give chords their individual colour.
        if (step === 0) add('pad', p.root + 12 + chord[1], 15.8, lift ? 1.1 : .9);
        if (step === 6 && (tension || phrase === 2)) add('pad', p.root + 12 + chord[2], 9.6, .88);
        const bass = groove.bass.indexOf(step);
        if (bass >= 0 && !(breakBar && step >= 12)) {
            const fifth = bass === groove.bass.length - 1 || (bass === 2 && lift);
            const offset = fifth ? chord[2] : chord[0] + (bass % 2 && (p.boss || tension || lift) ? 12 : 0);
            const gate = (groove.bass[bass + 1] ?? 16) - step;
            add('bass', p.root - 12 + offset, gate * (p.boss ? .76 : .9), bass === 0 ? .86 : .67);
        }

        // Let the answer take the foreground on alternate bars. Held notes
        // open the synth's vibrato, short ones leave space for the reply.
        const m = groove.call.indexOf(step), answer = beat % 2 === 1;
        const sparse = phrase === 2 && !high;
        if (m >= 0 && !(breakBar && m >= 4)) {
            const pitch = melody[lift ? [0,2,1,4,3,5][m] : m];
            if (answer && m >= 3 || sparse && m % 2 === 1) {
                add('echo', p.root + 12 + pitch, m === 5 ? 1.5 : 2.1, .65);
            } else if (!answer || m !== 1 || high) {
                const length = answer && m === 0 ? 4 : m === 2 && !lift ? 1.8 : m === 3 ? 2.6 : 1.36;
                add('lead', p.root + 12 + pitch, length, m === 0 || m === 3 ? .64 : .5);
            }
        }
        if (tension && (step === 2 || step === 7 || step === 13) && !breakBar) {
            const tone = step === 2 ? 2 : step === 7 ? 1 : 0;
            add('echo', p.root + chord[tone] + (answer ? 12 : 0), step === 7 ? 3.8 : 2.4, .44);
        }

        const pluck = groove.arp.indexOf(step);
        if (high || (pluck >= 0 && (tension || p.boss || lift || answer))) {
            const pos = high ? step : pluck;
            const tone = [0,1,2,1,2,1,0,2][(pos + phrase) % 8];
            add('arp', p.root + chord[tone] + (pos % 4 === 3 ? 24 : 12), .78, high ? .37 : .32);
        }

        if (step === 0 && beat === 0 && (bar || p.boss)) add('crash', 0, 1, high ? .82 : .56);
        if (breakBar && step >= 12) {
            if (step !== 13 || tension) add('snare', 0, 1, .32 + (step - 12) * .13);
        } else {
            if (groove.kick.includes(step) || (high && step === 15 && answer)) add('kick', 0, 1, step % 4 ? .61 : .78);
            if (groove.snare.includes(step)) add('snare', 0, 1, .67);
            else if ((tension || beat === 3) && (step === 7 || step === 15)) add('snare', 0, 1, .22);
            if (step % 4 === 2 || (step % 2 === 0 && !sparse) || (high && step % 4 === 1)) {
                add('hat', 0, 1, step % 4 === 2 ? .44 : .21);
            }
        }
        return notes;
    }
    globalThis.NeonArenaScore = Object.freeze({ profile, notesForStep });
})();
