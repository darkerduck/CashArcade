// A quiet, original sixteen-bar nocturne in six city variations.
// The second half answers the first with a different register and spacing.
const scores=[
    ['雨落港灣',72,[38,35,43,40,38,45,43,38],[69,74,0,78,76,0,71,74,81,0,79,78,74,69,0,76]],
    ['玻璃花房',81,[41,38,34,36,45,41,36,38],[77,81,79,0,74,69,72,0,70,74,0,77,76,72,67,0]],
    ['火光小徑',88,[40,43,36,38,45,40,38,43],[76,0,71,79,83,81,0,79,72,67,74,0,78,0,74,69]],
    ['靜海回波',69,[36,38,41,43,40,38,36,43],[67,72,0,76,74,77,69,0,72,0,77,81,79,74,71,0]],
    ['風的末班車',93,[45,40,41,43,38,45,43,40],[81,76,0,72,71,76,79,0,77,69,72,0,74,79,0,71]],
    ['天際線之後',86,[35,38,40,42,43,38,45,35],[71,78,74,0,69,0,76,78,79,76,71,0,73,78,0,81]],
];
export function profile(level=1,phase=0){
    const [label,bpm]=scores[level-1];
    return {level,label,bpm,intensity:phase==='image'?1:0};
}
export function notesForStep({level,intensity},index){
    const [,,roots,phrase]=scores[level-1],bar=(index>>4)%16,step=index%16;
    const root=roots[bar%8],notes=[];
    const add=(voice,note,length,level)=>notes.push({voice,note,length,level});
    if(!step)add('bass',root,7,.24);
    if(step===5||step===10)add('arp',root+(step===5?19:24),3,.29);
    const slot=(bar<8?[0,3,8,12]:[1,6,9,14]).indexOf(step);
    if(slot!==-1){
        const n=phrase[(bar%4)*4+slot];
        if(n)add(bar%8<4?'echo':'lead',n-(bar%8<4?0:12),slot===3?1.8:3,bar%8<4 ? .21 : .12);
    }
    if(intensity){
        if(step===8)add('bass',root+7,3,.16);
        if(step===2||step===14)add('arp',root+31,2,.23);
        if(step===6)add('hat',0,1,.09);
    }
    return notes;
}
