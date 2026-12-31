// Original construction-yard grooves. Add the upper counterpoint on dispatch.
const themes=[
    ['吊臂晨曦',102,[38,45,41,43,38,48,46,45],[74,81,76,0,72,77,69,76,70,74,77,72]],
    ['松木長廊',95,[40,43,48,45,40,38,43,47],[71,76,79,78,0,74,67,74,76,72,79,76]],
    ['晚班起重機',112,[36,39,41,43,36,46,43,41],[72,67,75,0,79,80,77,75,67,75,72,0]],
    ['河心雙塔',106,[43,38,40,47,43,45,42,40],[79,74,81,83,0,76,74,78,71,78,76,79]],
    ['逆風燈號',118,[41,36,38,45,41,46,43,36],[69,72,77,79,72,74,77,0,81,76,77,72]],
    ['重建之夜',120,[37,40,44,42,45,44,40,39],[73,76,80,75,0,78,80,83,76,73,0,75]],
    ['無限工地',108,[45,43,38,40,41,36,38,43],[76,72,81,79,77,0,74,69,72,79,74,0]]
];
export function profile(level=1,phase=0){
    const [label,bpm]=themes[level-1];
    return {level,label,bpm,intensity:Number(phase==='convoy')};
}
export function notesForStep({level,intensity},index){
    const [,,roots,tune]=themes[level-1],bar=(index>>4)%16,i=index%16;
    const root=roots[bar%8],events=[];
    function put(voice,note,length,gain){events.push({voice,note,length,level:gain});}
    if(i===0||i===10)put('bass',root+(i?7:0),i?3:6,.22);
    if(i===0||i===8)put('kick',0,1,.16);
    if(i===4||i===12)put('snare',0,1,.08);
    if(i%4===2)put('hat',0,1,.075);
    const part=(bar<8?[0,6,13]:[2,5,10]).indexOf(i);
    if(part>=0){
        const note=tune[(bar%4)*3+part];
        if(note)put(bar%8<4?'echo':'lead',note-(bar%8<4?0:12),part===2?2:3,.155);
    }
    if(intensity&&[3,7,9,14].includes(i))put('arp',root+(i%3?24:19),2,.23);
    return events;
}
