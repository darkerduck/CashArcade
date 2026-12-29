// Keep badge numbers tied to their slots. Editing a middle slot removes that
// actor from the simulation and displays only the later ones as projections.
export const badges=['you','copy','copy2','copy3','copy4'];
export const tiles=['plate','second','third','fourth'];
export const locks=['lock','lock2','lock3','lock4'];
export const other=i=>'partner'+(i+1);
export const subject=(frame,id)=>id>0?frame.copies[id-1]:id===0?frame.player:null;
export function figures(frame) {
    return badges.map((_,id)=>{
        if (!id) return frame.trial?null:frame.player;
        const p=frame.edit>=0 && id>frame.edit+1 ? frame.previews[id-frame.edit-2] : frame.copies[id-1];
        return p?.erased?undefined:p;
    });
}

export function placeRoom(level,markers,pin) {
    level.devices.forEach(({tile,gate,laser,relay},i)=>{
        pin(markers[tiles[i]],tile.x,.22,tile.z+(tile.z>1?1:level.district ? .92 : 1.18));
        if (relay) {
            const b=relay.other;
            pin(markers[other(i)],b.x,.22,b.z+(b.z>1?1:.94));
        }
        const lock=markers[locks[i]];
        if (gate) pin(lock,gate.x,.31,gate.z+(gate.x>=4&&!level.district?2.66:1.55));
        if (laser) pin(lock,laser.endX+(level.district?(laser.endX>0?-.63:.55):0),.44,3.91);
    });
    level.erasers?.forEach(({x,z})=>pin(markers.erase,x+.45,.18,z+(z>0?1.2:1.11)));
    level.bells.forEach(({tile},i)=>pin(markers['bell'+(i+1)],tile.x,.28,tile.z+1.04));
}

// Use the actual screen widths of numbers, previews and alert bars. For up
// to five actors, at most four merges are needed. Each row stays centred
// around the actors' projected positions, independent of the previous frame.
export function layoutBadges(actors,left,right) {
    const gap=4;
    const rows=actors.map(a=>[a]);
    function place(row) {
        const width=row.reduce((w,a)=>w+a.half*2+gap,-gap);
        const centre=row.reduce((x,a)=>x+a.anchor,0)/row.length;
        let x=Math.max(left,Math.min(right-width,centre-width/2));
        for (const a of row) {
            a.left=x;
            a.right=x+a.half*2;
            x=a.right+gap;
        }
    }
    const conflict=(a,b)=>a.bottom>b.top && a.top<b.bottom && a.right+gap>b.left && a.left-gap<b.right;
    for (const row of rows) place(row);
    for (let i=0;i<rows.length;i++) {
        const row=rows[i];
        for (let j=i+1;j<rows.length;j++) {
            if (!row.some(a=>rows[j].some(b=>conflict(a,b)))) continue;
            row.push(...rows.splice(j,1)[0]);
            row.sort((a,b)=>a.anchor-b.anchor || a.slot-b.slot);
            place(row);
            i=-1; // The wider row may touch a previously clear neighbour.
            break;
        }
    }
}

// The renderer pins all badges afresh before each call. Read layout once,
// then move labels and dim the floor markers covered by their final bounds.
export function clearBadges(markers,follow=false) {
    const zone=markers.you.parentElement.getBoundingClientRect();
    const actors=[],pins=[];
    for (const el of Object.values(markers)) {
        if (el.hidden) continue;
        const b=el.getBoundingClientRect();
        if (el.classList.contains('pin')) {
            pins.push({el,b});
            continue;
        }
        const anchor=b.left+b.width/2;
        if (follow && (anchor<zone.left || anchor>zone.right || b.bottom<zone.top || b.top>zone.bottom)) continue;
        const danger=el.classList.contains('danger');
        const half=danger?Math.max(b.width/2,15):b.width/2;
        const head=danger?10:0;
        const dy=Math.max(0,zone.top+head+2-b.top)-Math.max(0,b.bottom+5-zone.bottom);
        actors.push({el,slot:actors.length,anchor,half,top:b.top+dy-head,bottom:b.bottom+dy+4,dy,y:b.top+b.height/2});
    }
    layoutBadges(actors,zone.left+3,zone.right-3);
    for (const a of actors) {
        const x=a.left+a.half;
        if (Math.abs(x-a.anchor)>.01) a.el.style.left=(x-zone.left)+'px';
        if (a.dy) a.el.style.top=(a.y+a.dy-zone.top)+'px';
    }
    for (const {el,b} of pins) {
        const near=actors.some(a=>a.right>b.left && a.left<b.right && a.bottom>b.top && a.top-1<b.bottom);
        const clipped=follow && (b.left<zone.left || b.right>zone.right || b.top<zone.top || b.bottom>zone.bottom);
        el.classList.toggle('clipped',clipped);
        el.classList.toggle('covered',near);
    }
}
