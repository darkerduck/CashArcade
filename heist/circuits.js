// Each actor samples the previous gate state. Resolve the occupied endpoints
// once, after movement. Handoffs never depend on which actor was visited first.
export const initialCircuit=()=>({owner:-1,end:0,transfers:0,due:0,latched:false});

export function missingExit(links,frame) {
    return links.findIndex((l,i)=>l.exit && !frame.powered[i] ||
        l.relay && frame.circuits[i].transfers<l.relay.count);
}

export function resolveCircuits(take) {
    const {actors,links,powered,circuits,tick}=take;
    links.forEach((link,i)=>{
        const state=circuits[i];
        const previous=state.owner;
        let owner=actors.findIndex(p=>p.active===i);
        if (link.latch) {
            if (!state.latched) return;
            owner=previous;
        } else if (link.relay) {
            // While both ends are covered the original end still leads.
            // Transfer only once its last occupant steps off.
            const same=actors.findIndex(p=>p.active===i && p.end===state.end);
            if (same>=0) owner=same;
            if (owner<0) {
                state.transfers=0;
                state.end=0;
            } else {
                const end=actors[owner].end;
                if (previous>=0 && state.end!==end && previous!==owner) {
                    state.transfers++;
                    Object.assign(take.event('handoff',owner,i),{from:previous,end,count:state.transfers});
                }
                state.end=end;
            }
        }
        state.owner=owner;
        if (link.delay) {
            if (owner<0) {
                if (state.due) take.event('cancelDelay',previous,i);
                state.due=0;
            } else if (!powered[i]) {
                if (!state.due) {
                    state.due=tick+link.delay;
                    take.event('delay',owner,i);
                }
                if (tick<state.due) return;
                state.due=0;
            }
        }
        if (powered[i]===(owner>=0)) return;
        powered[i]=owner>=0;
        take.event(owner>=0?'open':'close',owner>=0?owner:previous,i);
    });
    take.exitLock=missingExit(links,take);
}
