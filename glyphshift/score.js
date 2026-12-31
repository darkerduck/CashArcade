// Six original pentatonic sketches for the arcade's shared Web Audio sequencer.
const suites=[
    ['一葉渡江',82,62,[0,2,4,7,9],[0,2,1,4,3,1,3,2,4,5,3,1]],
    ['石階松風',76,57,[0,3,5,7,10],[3,2,1,4,2,0,1,3,5,6,4,3]],
    ['夕照書窗',90,60,[0,2,4,7,9],[4,3,1,5,4,2,3,1,0,2,1,3]],
    ['霜雨成詩',72,59,[0,3,5,7,10],[2,0,3,1,0,2,5,4,2,3,4,1]],
    ['桂影踏月',96,64,[0,2,5,7,9],[1,2,4,2,5,3,4,2,3,0,2,1]],
    ['天書回聲',85,62,[0,2,4,7,9],[5,3,4,2,0,2,1,4,6,5,3,0]]
];
export function profile(level=1,phase){
    const [label,bpm]=suites[level-1];
    return {label,bpm,level,intensity:Number(phase==='walk')};
}
export function notesForStep({level,intensity},index){
    const [,,root,scale,phrase]=suites[level-1],bar=index>>4,i=index%16;
    const note=n=>root+12*Math.floor(n/5)+scale[n%5];
    const events=[],put=(voice,n,length,level)=>events.push({voice,note:n,length,level});
    const bass=[0,3,4,2,0,1,3,0][bar%8];
    if(i===0){put('bass',note(bass)-24,7,.15);put('pad',note(bass),11,.34);}
    if(i===0||i===8)put('arp',note(bass+(i?3:0)),3,.23);
    const k=(bar%2?[1,6,10]:[0,5,12]).indexOf(i);
    if(k!==-1){
        const step=phrase[3*(bar%4)+k];
        if(bar%4!==3||k!==2)put('echo',note(step)+(bar>=8?12:0),k===0?4:3,.19);
        if(bar%4===3&&k===0)put('lead',note(step)-12,6,.08);
    }
    if(i===14&&bar%2)put('hat',0,1,.055);
    if(intensity&&i%4===3)put('arp',note(bass+3+i%3)+12,2,.18);
    return events;
}
