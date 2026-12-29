// Same geometry and controls on browsers without WebGL 2.
import { badges, figures, placeRoom, subject } from './overlay.js';
import { cone, occluders } from './security.js';
import { links, divider, regions } from './levels.js';

const aqua = '#45f8ff', mint = '#5dffce', gold = '#ffbd59', ink = '#10172e';

export function mount(canvas, markers) {
    const ctx = canvas.getContext('2d');
    let scale, width, height,ox,oz;
    function pin(node, x, z) {
        node.style.left = ox + x*scale + 'px';
        node.style.top = oz + z*scale + 'px';
    }
    function box(x,z,w,d,color) {
        ctx.fillStyle = color;
        ctx.fillRect(x-w/2,z-d/2,w,d);
    }
    function ring(x,z,r,stroke,fill) {
        ctx.beginPath();
        ctx.arc(x,z,r,0,2*Math.PI);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = .066;
        ctx.strokeStyle = stroke;
        ctx.stroke();
    }
    function path(color, points) {
        ctx.lineWidth = .085;
        ctx.strokeStyle = color;
        ctx.beginPath();
        for (const [x,z] of points) ctx.lineTo(x,z);
        ctx.stroke();
    }
    function person(p, color, node) {
        if (!p) return;
        const {x,z,dx,dz} = p;
        ring(x,z,.41,color,ink);
        ring(x,z,.29,color,color);
        const mag = Math.hypot(dx,dz);
        box(x+.18*dx/mag,z+.18*dz/mag,.38,.16,ink);
        pin(node,x,z-.65-11/scale);
    }
    return (frame,time,level,lens=-1) => {
        const {floor,exit,watch,beam}=level;
        const devices=links(level);
        const walls=[...level.walls,...devices.flatMap(l=>l.gate?divider(level,l.gate):[])];
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        if (!width || !height) return;
        const focus=subject(frame,lens);
        scale=Math.min(width/16.6,height/10.3)*(focus?2:1);
        const offset=(n,size,limit)=>Math.sign(n)*Math.min(Math.abs(n)*scale,Math.max(0,limit*scale-size/2));
        ox=width/2-offset(focus?.x??0,width,8.38);
        oz=height/2-offset(focus?.z??0,height,5.22);
        const res = Math.min(2,window.devicePixelRatio || 1);
        if (canvas.width !== Math.round(width*res) || canvas.height !== Math.round(height*res)) {
            canvas.width = Math.round(width*res);
            canvas.height = Math.round(height*res);
        }
        ctx.setTransform(res,0,0,res,0,0);
        ctx.clearRect(0,0,width,height);
        ctx.translate(ox,oz);
        ctx.scale(scale,scale);
        const w = floor.right-floor.left, d = floor.front-floor.back;
        box(0,.10,w+.54,d+.52,'#79523e');
        const zone=regions.indexOf(level.region);
        box(0,0,w+.4,d+.4,['#d19551','#927bc4','#4b8e9b','#7aaddb','#8b99d9','#e7ac5a'][zone]);
        box(0,0,w,d,['#212d48','#2a2449','#192f41','#203655','#282b52','#411b39'][zone]);
        for (let i=-7;i<=7;i++) box(i,0,.038,d,'#182038');
        for (let i=-4;i<=4;i++) box(0,i,w,.038,'#182038');
        if (level.devices) placeRoom(level,markers,(node,x,y,z)=>pin(node,x,z));
        devices.forEach(({tile,gate,laser,exit:shutter},i)=>{
            const {x,z}=tile, end=gate??(shutter?exit:{x:laser?.endX??beam.x,z:laser?4.15:.9});
            path(frame.powered[i]?mint:i?'#bb87ef':aqua,[[x,z],[x+1.4,z],[x+1.4,end.z-.93],[end.x,end.z-.93]]);
        });
        for (const wall of walls) {
            const {x,z,halfX,halfZ} = wall;
            box(x,z,2*halfX,2*halfZ,'#995f3a');
            box(x,z-.1,2*halfX-.08,2*halfZ-.08,'#535778');
        }
        for(const {x,z,halfZ} of level.erasers??[]) {
            box(x,z,.115,halfZ*2,'white');
            for (let k=-2;k<=2;k++) box(x,z+k*.41,.33,.061,'white');
        }
        devices.forEach(({tile,lever,gate,relay,latch,delay},i)=>{
            const on=frame.powered[i], power=on?mint:[aqua,'#bb87ef',gold,'#9bffa5'][i];
            const {x,z}=tile;
            ring(x,z,.86,power,on?'#1c836c':'#206387');
            ring(x,z,.64,power,'#113444');
            if (lever) {
                box(x,z,.15,.7,gold);
                box(x,z+(on?.34:-.34),.85,.2,power);
            } else if (latch) ring(x,z,.37,gold,on?mint:gold);
            else box(x,z,.5,.5,power);
            if (relay) {
                const b=relay.other;
                path(power,[[b.x,b.z],[gate.x,b.z],[gate.x,gate.z]]);
                ring(b.x,b.z,.83,power,ink);
                for (const dx of [-.16,.16]) box(b.x+dx,b.z,.16,.54,power);
            }
            if (delay) {
                const left=frame.circuits[i].due-frame.tick;
                for (let j=0;j<5;j++) box(x+(j-2)*.27,z+.88,.21,.134,on?mint:j*12<left?gold:'#616687');
            }
            if (!level.devices) pin(i?markers.second:markers.plate,x,z+(z>1?1.05:1.34));
            if (!gate) return;
            const lock = on ? mint : '#ff486c';
            if (!on) box(gate.x,gate.z,2*gate.halfX,2*gate.halfZ,lock);
            for (const side of [-1,1]) box(gate.x,gate.z+side*gate.halfZ,.87,.2,lock);
            if (!level.devices) pin(i?markers.lock2:markers.lock,gate.x,gate.z+(gate.x>=4?2.6:1.5));
        });
        devices.forEach(({laser,gate},i)=>{
            if (gate?.identity) for(const sign of [-1,1]) box(gate.x,gate.z+sign*gate.halfZ,.51,.24,'white');
            if (!laser) return;
            const {x,z,endX,endZ}=laser;
            ctx.setLineDash(frame.powered[i]?[.25,.18]:[]);
            path(frame.powered[i]?mint:i?'#e768ff':'#ff4466',[[x,z],[endX,endZ]]);
            ctx.setLineDash([]);
        });
        level.bells?.forEach(({tile:{x,z}},i)=>{
            ring(x,z,.63,frame.guards.some(g=>g.bell===i)?mint:gold,ink);
            ring(x,z,.46,gold,'#cb772f');
            box(x,z,.25,.25,gold);
        });
        frame.guards.forEach((eye,i)=>{
            const {x,z,angle}=eye, tint=eye.bell>=0?gold:'#ff4166';
            const edge=cone(eye,occluders(walls,devices,frame.powered),floor);
            path(tint,[[x,z],...edge,[x,z]]);
            ctx.fillStyle=tint+'55';
            ctx.fill();
            ring(x,z,.5,tint,ink);
            ring(x+Math.cos(angle)*.29,z+Math.sin(angle)*.29,.15,tint,tint);
            pin(markers['guard'+(i+1)],x,z-.95);
        });
        if (beam) {
            const live=frame.beam.active&&!frame.powered[1];
            box(beam.x,0,live?.16:.06,d,live?'#ff4466':mint);
            box(beam.x-1.19,2.76,1.66,1.83,'#1d695e');
            pin(markers.laser,beam.x,-3.3);
        }
        box(exit.x,exit.z,2*exit.halfX,1.5,'#136057');
        for (const z of [-3.54,-3.1]) path(mint,[[exit.x-.5,z],[exit.x,z-.18],[exit.x+.5,z]]);
        if(frame.exitLock>=0) box(exit.x,exit.z,2.46,.17,'#ff597d');
        if (frame.watch) {
            for (const z of [-1.83,-1.04,-.25,.54,1.33]) path(mint,[[exit.x-.43,z],[exit.x,z-.23],[exit.x+.43,z]]);
        } else if (level.loot==='名畫') {
            box(watch.x,watch.z,1.42,1.21,gold);
            box(watch.x,watch.z,1.24,1,'#4d5d99');
            path('#e5bcff',[[watch.x-.57,1.23],[watch.x,.64],[watch.x+.58,1.24]]);
        } else if (level.loot==='鑽石') {
            const {x,z}=watch;
            path(aqua,[[x-.67,z-.15],[x-.35,z-.62],[x+.35,z-.62],[x+.67,z-.15],[x,z+.68],[x-.67,z-.15],[x+.67,z-.15]]);
        } else {
            ring(watch.x,watch.z-.67,.17,gold,ink);
            ring(watch.x,watch.z,.56,gold,'#5f432a');
            path(gold,[[watch.x-.28,watch.z-.16],[watch.x,watch.z],[watch.x+.28,watch.z-.33]]);
        }
        pin(markers.exit,exit.x,-4.24);
        pin(markers.watch,watch.x,watch.z+1.28);
        const people=figures(frame);
        for (let i=people.length-1;i>=0;i--) {
            const p=people[i];
            if(!p)continue;
            ctx.globalAlpha=i>frame.copies.length ? .38 : 1;
            person(p,['#fff',aqua,'#c295ff','#ffb764','#84ffad'][i],markers[badges[i]]);
            ctx.globalAlpha=1;
        }
    };
}
