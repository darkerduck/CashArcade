import {bays,BAY_SIZE} from './reefs.js';

// Original 16-bar loops. The "answer" uses a second set of bass roots and
// replies to the opening line over the last eight bars. Notes are MIDI pitches.
const themes=[
    {
        title:'月亮的魚缸',bpm:78,
        bass:[38,43,35,45,38,40,43,45,35,43,38,40,43,45,38,38],
        beats:[0,3,6,10,12],
        call:[69,76,78,74,0, 71,0,74,81,78, 78,76,0,71,74, 73,0,69,0,76],
        answer:[78,0,81,83,81, 79,78,74,0,71, 76,0,78,69,76, 74,0,0,69,74],
    },
    {
        title:'回聲繞過礁石',bpm:88,
        bass:[40,36,43,38,40,45,36,38,43,38,40,36,45,40,38,40],
        beats:[1,4,7,9,11,14],
        call:[71,79,0,78,76,0, 67,72,76,0,79,0, 83,0,81,79,0,74, 78,76,0,69,0,74],
        answer:[79,0,74,71,0,67, 69,74,0,81,78,0, 76,79,83,0,79,0, 72,0,67,71,0,76],
    },
    {
        title:'海草搖籃',bpm:74,
        bass:[41,36,38,34,41,45,34,36,38,34,41,36,34,36,41,41],
        beats:[0,4,6,9,13],
        call:[72,69,0,77,76, 67,0,72,76,0, 74,77,81,0,77, 70,0,74,65,0],
        answer:[69,74,0,76,81, 77,74,70,0,65, 72,0,81,79,77, 76,72,0,67,65],
    },
    {
        title:'兩道金色漣漪',bpm:94,
        bass:[43,47,40,36,45,38,43,38,40,36,43,38,45,40,36,43],
        beats:[0,2,5,8,10,13],
        call:[67,74,0,71,78,0, 74,0,83,78,0,71, 76,83,0,79,86,0, 79,0,76,72,0,67],
        answer:[83,79,0,76,71,0, 72,0,67,76,0,79, 74,71,0,67,62,0, 69,0,74,78,0,79],
    },
    {
        title:'玻璃沙漏',bpm:102,
        bass:[45,41,38,40,45,36,41,40,38,45,41,36,38,40,45,45],
        beats:[0,3,5,7,10,12,15],
        call:[76,0,81,0,72,69,0, 65,0,69,72,0,77,76, 74,0,81,0,77,74,0, 71,76,0,80,0,76,0],
        answer:[77,0,74,0,69,74,76, 81,0,72,69,0,64,0, 65,72,0,77,0,79,0, 76,0,72,0,67,69,0],
    },
    {
        title:'沒有岸的星海',bpm:98,
        bass:[36,43,38,40,36,45,38,43,40,38,36,43,45,40,38,36],
        beats:[0,3,6,8,11,14],
        call:[67,76,79,0,74,0, 71,0,79,83,0,81, 78,0,74,69,76,0, 71,79,0,76,0,67],
        answer:[76,0,83,79,0,74, 81,78,0,74,0,69, 72,79,76,0,67,0, 71,0,69,67,0,72],
    },
];
export const ENDLESS_TRACK=bays.length*BAY_SIZE+1;

export function profile(level=1,phase=0){
    const track=level===ENDLESS_TRACK?bays.length:Math.floor((level-1)/BAY_SIZE);
    const theme=themes[track];
    return {level,track,bpm:theme.bpm,label:theme.title,area:bays[track]??'無盡潮汐',intensity:phase==='flow'?1:0};
}
export function notesForStep({track,intensity},index){
    const theme=themes[track],bar=(index>>4)%16,step=index%16;
    const root=theme.bass[bar],line=bar<8?theme.call:theme.answer;
    const notes=[];
    function add(voice,note,length,level){notes.push({voice,note,length,level});}
    if(step===0)add('bass',root,6,.39);
    if(step===9)add('bass',root+7,3,.22);
    const hit=theme.beats.indexOf(step);
    const pitch=line[bar%4*theme.beats.length+hit];
    if(hit>=0 && pitch){
        const reply=bar%8>=4;
        const space=(theme.beats[hit+1]??16)-step;
        add(reply?'echo':'lead',pitch,Math.min(3.6,space*.92),reply ? .29 : .22);
        if(reply && !hit)add('arp',pitch-12,3,.37);
    }
    // A high, offbeat shimmer follows the lower current. No automatic drum fills.
    if(step===2 || step===7 || step===12)add('arp',root+({2:24,7:31,12:26})[step],2.4,.28);
    if(step===0 || (intensity && step===10))add('kick',0,1,.125);
    if(intensity){
        if(step%4===2)add('hat',0,1,.16);
        if(step===4 || step===14)add('arp',root+(bar%2?19:24),1.7,.34);
        if(step===12)add('snare',0,1,.12);
    }
    return notes;
}
