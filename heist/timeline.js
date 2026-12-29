import { LIMIT, simulate } from './engine.js';

const FORMAT=1;
export const MAX_ECHOES=4;

// Only input edges are persisted. A gap between two edges holds the last mask.
export function pack(level,tapes,body) {
    const encode=tape=>{
        const edges=[];
        let prev=0;
        for (let t=0;t<LIMIT;t++) {
            if (tape[t]!==prev) edges.push([t,prev=tape[t]]);
        }
        return edges;
    };
    return {format:FORMAT,level:level.id,version:level.version,echoes:tapes.map(encode),
        ...(body ? {body:encode(body.tape),finish:body.tick} : {})};
}

function decode(edges) {
    if (!Array.isArray(edges) || edges.length>LIMIT) return null;
    const tape=new Uint8Array(LIMIT);
    let prev=0, start=0;
    for (const edge of edges) {
        if (!Array.isArray(edge) || edge.length!==2) return null;
        const [tick,mask]=edge;
        if (!Number.isInteger(tick)||tick<start||tick>=LIMIT||!Number.isInteger(mask)||mask<0||mask>31||mask===prev) return null;
        tape.fill(prev,start,tick);
        tape[tick]=prev=mask;
        start=tick+1;
    }
    return tape.fill(prev,start);
}

export function unpack(level,data,success=false) {
    if (!data || data.format!==FORMAT || data.level!==level.id || data.version!==level.version ||
        !Array.isArray(data.echoes) || data.echoes.length>Math.min(level.maxEchoes,MAX_ECHOES)) return null;
    const tapes=data.echoes.map(decode);
    if (tapes.includes(null)) return null;
    if (!success) return tapes.map(tape=>({tape}));
    const body=decode(data.body);
    if (!body || !Number.isInteger(data.finish) || data.finish<1 || data.finish>LIMIT || body.some((mask,i)=>i>=data.finish&&mask)) return null;
    const film=simulate(level,tapes,body);
    return film.won && film.tick===data.finish ? film : null;
}

export function intervals(take,who) {
    const result=[];
    let start=null, previous=-1;
    // A second teammate can join a lever while it is already counting down
    // or powered. Show the actual live portion of their hold in either case.
    for (const frame of take.frames) {
        const actor=who?frame.copies[who-1]:frame.player;
        const live=actor && frame.powered[actor.active]?actor.active:-1;
        if (live===previous) continue;
        if (start!==null) result.push([start,frame.tick]);
        start=live>=0?frame.tick:null;
        previous=live;
    }
    if (start!==null && start<take.tick) result.push([start,take.tick]);
    return result;
}
