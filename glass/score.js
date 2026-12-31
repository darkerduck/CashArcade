// Six original glass harmonica and bell studies for CashArcadeMusic.
const music=[
    ['第一口氣',74,60,[2,4,6,4,8,5,3,2,1,3,2,0]],
    ['海面星沙',81,62,[5,3,2,4,3,1,6,8,4,2,0,3]],
    ['漫遊行星',88,57,[7,5,4,3,6,4,2,1,3,2,5,3]],
    ['松針的光',79,59,[0,3,5,4,6,4,3,7,8,3,4,2]],
    ['琉璃潮音',67,55,[4,3,0,5,4,2,3,1,2,6,5,2]],
    ['入夜的花',90,58,[3,5,4,7,5,3,1,2,4,2,3,5]]
];
export function profile(level=1,phase){
    const [label,bpm]=music[level-1];
    return {label,bpm,level,intensity:phase==='cool'?1:0};
}
export function notesForStep({level,intensity},n){
    const [,,key,motif]=music[level-1];
    const events=[],beat=n%16,bar=(n>>4)%16;
    const scale=level%2?[0,2,4,6,7,9,11]:[0,2,3,5,7,9,10];
    const note=d=>key+12*Math.floor(d/7)+scale[d%7];
    const base=[0,4,1,5,2,3,1,0][bar%8];
    const push=(voice,note,length,amp)=>events.push({voice,note,length,level:amp});
    if(!beat){
        push('pad',note(base)-12,14,.22);
        push('bass',note(base)-24,9,.16);
    }
    if(beat===2||beat===10)push('arp',note(base+(beat===2?2:4)),2,.13);
    const k=(level%2?[0,6,11]:[2,8,12]).indexOf(beat);
    if(k>=0&&(bar%4!==3||k===0))push('echo',note(motif[(bar%4)*3+k]+(bar>7&&k===2?7:0)),3,.17);
    if(intensity&&(beat===4||beat===14))push('arp',note(base+7),1.2,.105);
    return events;
}
