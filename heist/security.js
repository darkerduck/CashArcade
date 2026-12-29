// Guard sight, the projected floor cone and replay frames share the same
// rectilinear blockers. Keyframes are absolute in the eight-second cycle.
const rad=Math.PI/180;
export const ALERT_TICKS=48;

function pose(keyframes,tick) {
    let a=keyframes[0];
    for (const b of keyframes.slice(1)) {
        if (tick<=b[0]) {
            const u=(tick-a[0])/(b[0]-a[0]);
            return [1,2,3].map(i=>a[i]+u*(b[i]-a[i]));
        }
        a=b;
    }
    return a.slice(1);
}

export function patrol(level,tick,sounds=[],previous=[]) {
    return (level.guards??[]).map((spec,i)=>{
        const [x,z,degrees]=pose(spec.keyframes,tick);
        let bell=previous[i]?.bell??-1, until=previous[i]?.until??0;
        if (tick>=until) bell=-1;
        let best=Infinity;
        for (const e of sounds) {
            if (!spec.hears.includes(e.link)) continue;
            const {tile,duration}=level.bells[e.link];
            const d=(tile.x-x)**2+(tile.z-z)**2;
            if (d<best || (d===best && e.link<bell)) {
                best=d;
                bell=e.link;
                until=tick+duration;
            }
        }
        const target=level.bells?.[bell]?.tile;
        const angle=target?Math.atan2(target.z-z,target.x-x):degrees*rad;
        return {x,z,angle,half:spec.half*rad,range:spec.range,bell,until};
    });
}

// Slab intersection of a unit ray and a closed XZ rectangle.
function entry(origin,dx,dz,wall) {
    const x=wall.x-origin.x, z=wall.z-origin.z;
    let near=0,far=Infinity;
    if (Math.abs(dx)<1e-9) {
        if (Math.abs(x)>wall.halfX) return Infinity;
    } else {
        const t=x/dx, w=wall.halfX/Math.abs(dx);
        near=Math.max(near,t-w);
        far=Math.min(far,t+w);
    }
    if (Math.abs(dz)<1e-9) {
        if (Math.abs(z)>wall.halfZ) return Infinity;
    } else {
        const t=z/dz, w=wall.halfZ/Math.abs(dz);
        near=Math.max(near,t-w);
        far=Math.min(far,t+w);
    }
    return near<=far?near:Infinity;
}

export function canSee(eye,p,walls) {
    const x=p.x-eye.x,z=p.z-eye.z;
    const distance=Math.hypot(x,z);
    if (distance>eye.range) return false;
    if (distance<1e-9) return true;
    if (x*Math.cos(eye.angle)+z*Math.sin(eye.angle)<distance*Math.cos(eye.half)-1e-9) return false;
    return !walls.some(w=>entry(eye,x/distance,z/distance,w)<=distance);
}

export function cone(eye,walls,floor) {
    const points=[];
    for (let k=0;k<=96;k++) {
        const theta=eye.angle+eye.half*(k/48-1);
        const dx=Math.cos(theta),dz=Math.sin(theta);
        let distance=Math.min(eye.range,
            Math.abs(dx)<1e-9?Infinity:((dx>0?floor.right:floor.left)-eye.x)/dx,
            Math.abs(dz)<1e-9?Infinity:((dz>0?floor.front:floor.back)-eye.z)/dz);
        for (const wall of walls) distance=Math.min(distance,entry(eye,dx,dz,wall));
        points.push([eye.x+distance*dx,eye.z+distance*dz]);
    }
    return points;
}

export const occluders=(walls,links,powered)=>[
    ...walls,...links.flatMap((l,i)=>l.gate&&!powered[i]?[l.gate]:[]),
];

export function tripsLaser(p,laser) {
    const dx=laser.endX-laser.x,dz=laser.endZ-laser.z;
    const x=p.x-laser.x,z=p.z-laser.z;
    const u=Math.min(1,Math.max(0,(x*dx+z*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-u*dx,z-u*dz)<=.375+1e-8;
}

export function checkSecurity(take,sounds) {
    const {level,tick,actors,links,powered,trial}=take;
    const old=take.guards;
    take.guards=patrol(level,tick,sounds,old);
    take.guards.forEach((g,i)=>{
        if (g.bell!==old[i].bell && g.bell<0) take.event('return',0,i);
    });
    const blockers=occluders(take.walls,links,powered);
    for (let who=trial?1:0;who<actors.length;who++) {
        const p=actors[who];
        if (p.erased) continue;
        const seen=take.guards.findIndex(g=>canSee(g,p,blockers));
        if (seen>=0) {
            if (!p.alert) take.event('seen',who,seen);
            p.alert++;
            p.spottedBy=seen;
            if (p.alert===ALERT_TICKS && !take.alarm) take.alarm=take.event('caught',who,seen);
        } else if (p.alert) {
            take.event('hidden',who,p.spottedBy);
            p.alert=0;
            p.spottedBy=-1;
        }
        if (!take.alarm) {
            const hit=links.findIndex((l,i)=>l.laser && !powered[i] && tripsLaser(p,l.laser));
            if (hit>=0) take.alarm=take.event('laser',who,hit);
        }
    }
}
