// Original sixteen-bar cues for CashArcadeMusic. Each part enters on a
// sixteenth-note grid. A second voice answers the first in the next bar.
const themes=[
    {
        label:'鐘錶工坊・擒縱輪', tonic:62, bpm:108,
        roots:[0,0,-2,5,3,0,-4,-5], steps:[2,6,9,14], colors:[0,7,15,14],
        line:[[0,7,2],[3,12,1],[6,10,2],[10,5,1],[11,7,2],[14,3,2]],
        reply:[[2,2,2],[5,5,1],[8,9,3],[12,7,1],[14,0,2]],
    },{
        label:'雨夜畫廊・玻璃上的雨', tonic:65, bpm:96,
        roots:[0,-4,-2,3,-5,-2,0,-4], steps:[1,4,7,11,13], colors:[14,19,10,7],
        line:[[1,2,4],[7,7,2],[9,5,3],[14,10,2]],
        reply:[[0,9,4],[6,5,3],[11,2,1],[13,3,3]],
    },{
        label:'中央金庫・第三道鎖', tonic:59, bpm:120,
        roots:[0,1,0,-5,3,1,7,-5], steps:[0,3,6,12,15], colors:[12,7,13,7],
        line:[[2,12,1],[4,7,1],[6,13,2],[10,12,2],[13,7,1]],
        reply:[[1,5,2],[5,3,1],[7,7,2],[11,6,1],[12,5,1],[15,1,1]],
    },{
        label:'空中車站・雲層換乘', tonic:64, bpm:128,
        roots:[0,5,7,2,9,7,5,7], steps:[0,2,5,9,12,14], colors:[4,7,14,12],
        line:[[0,4,2],[4,9,2],[7,11,4],[12,7,2],[15,14,1]],
        reply:[[2,12,3],[6,9,1],[9,6,2],[11,2,3]],
    },{
        label:'鏡像研究所・對面的人', tonic:61, bpm:112,
        roots:[0,6,5,0,-2,5,6,0], steps:[2,5,10,13], colors:[12,19,15,14],
        line:[[0,0,2],[3,3,2],[7,9,1],[9,6,2],[13,12,2]],
        reply:[[1,12,2],[5,6,2],[8,9,1],[11,3,2],[14,0,2]],
    },{
        label:'零點拍賣會・落槌之前', tonic:63, bpm:135,
        roots:[0,3,5,-5,0,-4,2,-5], steps:[1,3,6,8,11,14], colors:[7,14,12,15],
        line:[[0,7,2],[3,10,1],[6,14,3],[10,15,1],[12,14,2],[15,5,1]],
        reply:[[1,7,2],[4,3,1],[6,2,2],[9,5,1],[11,3,2],[14,-1,2]],
    },
];

export function profile(level) {
    const index=Math.floor((level-1)/5);
    return {...(themes[index]??themes[0]),level,intensity:0};
}

export function notesForStep(theme,index) {
    const bar=Math.floor(index/16)%16, beat=index%16;
    const {tonic,roots,steps,colors,line,reply}=theme;
    const low=tonic-24+roots[bar%8], second=bar>=8;
    const events=[];
    const add=(voice,note,length,level)=>events.push({voice,note,length,level});
    if (beat===0 || beat===9) {
        add('bass',low+(beat?7:0),beat?2.6:4,.59);
        add('kick',0,1,.39);
    }
    if (beat===12 || (beat===4 && bar%4!==0)) add('snare',0,1,.32);
    if (beat%4===2 || (second && beat===15)) add('hat',0,1,beat===15?.13:.24);
    const step=steps.indexOf(beat);
    if (step>=0) add('arp',low+12+colors[(step+bar)%4],1.6,.63);
    if (bar%8!==7) {
        for (const [at,pitch,duration] of bar%2?reply:line) {
            if (beat===at) add('lead',tonic+pitch,duration,.47);
        }
        if (second) for (const [at,pitch,duration] of bar%2?line:reply) {
            if (beat===at && duration>=2) add('echo',tonic+pitch-12,1.7,.37);
        }
    } else if (beat===2 || beat===7) add('echo',tonic+(beat===2?7:0),3.5,.58);
    return events;
}
