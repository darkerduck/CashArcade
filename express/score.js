import { ports, region } from './contracts.js';

// Six original 16-bar charts for the site's sequencer. Each district has
// its own bass line, drum pattern, arpeggio and four call/response phrases.
// Lead triples are sixteenth offset, MIDI pitch and duration in sixteenths.
const charts=[
  {
    name:'月台末燈',bpm:112,roots:[38,38,34,34,41,41,36,33,38,38,34,36,41,40,36,33],
    kick:[0,8],bass:[0,7,10],arp:[12,19,26,19],calls:[
    [[0,69,2],[3,72,1],[6,76,3],[10,74,2],[13,65,2]],
    [[2,67,2],[5,69,1],[7,72,2],[12,64,3]],
    [[0,65,2],[4,69,1],[6,72,2],[9,77,3],[13,74,2]],
    [[2,72,3],[8,67,2],[11,64,2],[14,62,2]],
    ],
  },{
    name:'浮冰之間',bpm:98,roots:[40,35,36,38,40,43,36,35,40,38,36,33,36,38,35,35],
    kick:[0,10],bass:[0,8,14],arp:[31,26,19,12],calls:[
    [[0,83,3],[5,78,1],[7,79,4],[13,76,2]],
    [[2,74,2],[6,71,3],[11,78,1],[12,76,4]],
    [[1,79,2],[4,83,3],[9,81,2],[13,76,3]],
    [[0,74,4],[7,78,2],[10,71,4]],
    ],
  },{
    name:'開閘倒數',bpm:120,roots:[36,36,32,34,36,36,39,38,36,31,32,34,36,34,32,31],
    kick:[0,6,10],bass:[0,3,8,11],arp:[12,19,24,26],calls:[
    [[0,67,1],[2,67,1],[5,72,3],[9,70,2],[12,63,1],[14,65,1]],
    [[1,67,2],[5,63,1],[8,62,2],[12,60,3]],
    [[0,68,1],[2,68,1],[6,75,2],[9,72,2],[13,70,2]],
    [[1,65,2],[4,70,1],[7,67,3],[12,62,2]],
    ],
  },{
    name:'高架電流',bpm:132,roots:[33,36,38,40,33,36,41,40,33,31,41,38,33,36,38,40],
    kick:[0,4,8,12],bass:[0,6,9,14],arp:[19,24,31,26],calls:[
    [[0,69,2],[3,76,1],[5,72,1],[6,74,2],[10,81,3],[14,76,1]],
    [[1,79,1],[3,76,2],[7,72,3],[11,67,2],[14,69,1]],
    [[0,74,2],[3,77,1],[6,81,1],[7,79,1],[9,77,2],[12,74,2]],
    [[2,76,3],[6,71,1],[8,74,2],[13,68,2]],
    ],
  },{
    name:'金潮雙灣',bpm:106,roots:[41,36,38,34,41,43,36,36,38,33,34,41,43,34,36,36],
    kick:[0,7,10],bass:[0,5,10],arp:[24,19,26,31],calls:[
    [[2,72,2],[5,74,2],[8,77,3],[13,81,2]],
    [[0,79,3],[4,76,2],[7,72,1],[10,67,3],[14,69,2]],
    [[2,69,2],[5,72,1],[7,77,2],[11,76,1],[13,74,2]],
    [[0,70,3],[5,65,2],[10,69,2],[13,72,2]],
    ],
  },{
    name:'朝陽穿線',bpm:126,roots:[43,38,40,36,43,45,36,38,40,38,36,31,33,36,38,38],
    kick:[0,3,8,14],bass:[0,7,10,13],arp:[12,26,19,31],calls:[
    [[0,67,3],[4,71,1],[6,74,2],[9,79,3],[13,78,2]],
    [[1,74,1],[3,69,2],[7,66,3],[12,74,3]],
    [[0,71,2],[3,76,3],[7,79,2],[10,83,2],[13,81,2]],
    [[2,79,2],[5,76,2],[8,74,4],[14,72,2]],
    ],
  },
];

export function profile(level=1,phase=0) {
    const port=region(level-1);
    const {name,bpm}=charts[port];
    const intensity=phase==='final'?2:phase==='express'?1:0;
    return {level,port,label:ports[port].name+'・'+name,bpm:bpm+intensity*4,intensity};
}
export function notesForStep({port,intensity},index) {
    const events=[];
    const {roots,kick,bass,arp,calls}=charts[port];
    const bar=Math.floor(index/16)%16,beat=index%16,root=roots[bar];
    const add=(voice,note,length,level)=>events.push({voice,note,length,level});
    if(bass.includes(beat))add('bass',root+(beat===bass[1]?12:0),beat===0?Math.min(4,bass[1]):2,.49);
    if(kick.includes(beat) || (bar%2 && beat===11))add('kick',0,1,.34);
    if(beat%8===4)add('snare',0,1,.29);
    if(beat%4===2 || beat===15)add('hat',0,1,.22);
    if(beat%4===1)add('arp',root+arp[(beat-1)/4],1.36,.47);
    if(intensity && beat%4===3 && beat!==15)add('hat',0,1,.15);
    if(intensity===2 && beat%4===3)add('arp',root+arp[3-(beat-3)/4],.9,.29);
    const call=calls[bar%4];
    if(bar%8<7)for(const [at,n,length] of call) {
        if(at===beat)add('lead',n,length,.39);
        if(bar>=8 && at+2===beat)add('echo',n-12,1.5,.35);
    }
    if(bar%8===7 && [1,4,8].includes(beat))add('echo',root+(beat===1?36:beat===4?31:port?26:28),2.5,.48);
    return events;
}
