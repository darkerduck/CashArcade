import {segment} from './geometry.js';

// Ghost strokes only. A hint never edits the player's plan or the simulation.
export function hints(spec){
    const {span:s,layout,excess,charge,weak}=spec;
    const lines=[];
    if(layout==='drop'){
        const y=2.85+(s-6)*.19;
        lines.push(segment(.05,y+2,s-.05,y+2));
        if(excess)lines.push(segment(s-.08,y-.5,s-.08,y+1.4));
        if(charge)lines.push(segment(s/2-1.91,y-.48,s/2-.49,y-.48));
    }else{
        const right=layout==='right',twin=layout==='twin';
        const reach=twin?s/2+(spec.offset||0):s-.13;
        const release=r=>{
            const x=r?s:0,d=r?-1:1;
            lines.push(segment(x-2.98*d,1.24,x-.08*d,1.24));
        };
        release(right);
        if(twin)release(true);
        if(excess)lines.push(right?segment(s+.31,reach,s-1.32,reach):segment(-.42,reach,1.38,reach));
        if(charge&&!weak){
            const x=right?s:0,d=right?-1:1;
            lines.push(segment(x+d*1.24,reach*.72-.74,x+d*1.24,reach*.72+.74));
        }
    }
    if(weak){
        if(layout==='twin')lines.push(segment(1,-1.98,s-1,-1.98));
        else lines.push(segment(s/2-1,-1.98,s/2+1,-1.98));
    }
    return lines;
}
