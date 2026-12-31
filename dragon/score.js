// Original tavern tunes for CashArcadeMusic. Each rival has a distinct phrase and rhythm.
const tunes=[
    ['銅幣與麥酒',102,60,[0,2,4,5,7,9,10],[0,4,5,3,1,2,4,0],[4,2,3,4,6,5,4,2,1,3,4,1,2,0,1,0]],
    ['女王的藏品',86,57,[0,2,3,5,7,8,10],[0,5,3,4,2,3,1,4],[7,6,4,2,3,2,1,3,4,5,4,0,2,4,1,2]],
    ['口袋裡的風',112,62,[0,2,3,5,7,9,10],[0,3,2,6,0,2,5,3],[2,5,3,6,7,4,2,1,0,1,3,5,3,2,4,0]],
    ['琥珀色熔爐',98,55,[0,2,4,5,7,9,11],[0,0,4,3,5,1,4,0],[0,3,4,2,5,4,2,0,4,7,6,5,2,1,0,4]],
    ['月下的契約',78,60,[0,2,3,5,7,9,10],[0,6,5,3,2,4,1,6],[4,7,5,6,3,4,1,3,2,5,4,3,1,3,1,0]],
    ['男爵的賭注',108,57,[0,2,3,5,7,8,11],[0,4,0,1,3,5,1,4],[2,1,4,5,6,3,1,2,4,5,7,6,4,2,1,4]]
];
export function profile(level=1,phase){
    const [label,bpm]=tunes[level-1];
    return {level,label,bpm,intensity:Number(phase==='final')};
}
export function notesForStep({level,intensity},n){
    const [,,root,scale,basses,phrase]=tunes[level-1];
    const i=n%16,bar=(n>>4)%16,base=basses[bar%8],events=[];
    const note=d=>root+12*Math.floor(d/7)+scale[d%7];
    function play(voice,note,length,level){events.push({voice,note,length,level});}
    if(!i){
        play('bass',note(base)-24,6,.21);play('pad',note(base),10,.22);
        if(level%2===0||intensity)play('kick',0,1,.17);
    }
    if(i===8)play('bass',note(base+4)-24,3,.14);
    if(i===3||i===6||i===11)play('arp',note(base+(i===6?4:2)),1.6,.14);
    if((i===4||i===12)&&(level===4||intensity))play('hat',0,1,.1);
    const pulse=level%3===0?[0,3,7,12]:level%3===1?[0,5,8,14]:[0,6,10,12];
    const k=pulse.indexOf(i);
    if(k>=0&&(bar%4!==3||k<2)){
        const d=phrase[bar%4*4+k]+(bar>=8&&k===1?7:0);
        play('echo',note(d),bar%4===3?4:2,.16);
    }
    if(intensity&&i===14)play('arp',note(base+7),1.4,.18);
    return events;
}
