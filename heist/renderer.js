import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { badges, figures as poses, placeRoom, subject } from './overlay.js';
import { cone, occluders } from './security.js';
import { workshop, divider, links } from './levels.js';
import { texture, clockFace, gearGeometry, halo, floorMap } from './art.js';

const { exit, watch, floor } = workshop;
const TAU = Math.PI * 2, GOLD = 0xffb444, BRASS = 0xb6682d, DARK = 0x171c36;
const AQUA = 0x41fafa, MINT = 0x65ffd1, RED = 0xff466d, WHITE = 0xf4fbff;
const solids = new Map(), lights = new Map(), shapes = new Map();
function cached(pool, key, create) {
    if (!pool.has(key)) pool.set(key, create());
    return pool.get(key);
}
function paint(color) {
    return cached(solids,color,()=>new T.MeshStandardMaterial({color, metalness:.18, roughness:.62}));
}
function lit(color) {
    return cached(lights,color,()=>new T.MeshBasicMaterial({color}));
}
function part(parent, mesh, x, y, z) {
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
}
const group = (parent, ...xyz) => part(parent,new T.Group(), ...xyz);
function mesh(g, shape, color, ...xyz) {
    return part(g, new T.Mesh(shape, color.isMaterial ? color : paint(color)), ...xyz);
}
function box(g, x,y,z, w,h,d, color, radius = 0) {
    const shape = radius ? cached(shapes,[w,h,d,radius].join(),()=>new RoundedBoxGeometry(w,h,d,1,radius)) :
        cached(shapes,'box',()=>new T.BoxGeometry());
    const m = mesh(g,shape,color,x,y,z);
    if (!radius) m.scale.set(w,h,d);
    return m;
}
function ball(g,x,y,z,w,h,d,color) {
    const m = mesh(g,cached(shapes,'sphere',()=>new T.SphereGeometry(1,20,14)),color,x,y,z);
    m.scale.set(w,h,d);
    return m;
}
function cylinder(g,x,y,z,r,h,color) {
    const m = mesh(g,cached(shapes,'cylinder',()=>new T.CylinderGeometry(1,1,1,40)),color,x,y,z);
    m.scale.set(r,h,r);return m;
}
function ring(g,x,y,z,r,t,color,flat=false) {
    const shape=cached(shapes,'ring'+r+','+t,()=>new T.TorusGeometry(r,t,8,48));
    const m=mesh(g,shape,color,x,y,z);
    if(flat)m.rotation.x=-Math.PI/2;
    return m;
}

function glow(g,x,y,z,size,color,alpha=.5) {
    const mat=new T.SpriteMaterial({map:cached(shapes,'halo',halo),color,transparent:true,
        blending:T.AdditiveBlending,depthWrite:false,opacity:alpha});
    const m=part(g,new T.Sprite(mat),x,y,z);
    m.scale.setScalar(size);
    return m;
}
function shadow(g,x,z,w,d) {
    const shape=cached(shapes,'disc',()=>new T.CircleGeometry(1,40));
    const m=mesh(g,shape,cached(solids,'shade',()=>new T.MeshBasicMaterial({
        color:0x070b20,opacity:.57,transparent:true,depthWrite:false})),x,.031,z);
    m.rotation.x=-Math.PI/2; m.scale.set(w,d,1);return m;
}
function face(g,x,y,z,r) {
    const mat=cached(solids,'clock',()=>new T.MeshBasicMaterial({map:clockFace()}));
    return mesh(g,new T.CircleGeometry(r,56),mat,x,y,z);
}

// Batch the fixed architecture into a single geometry per material. This keeps
// the gears, wall trim and floor details cheap even on a phone.
function bake(root) {
    const groups=new Map();
    root.updateMatrixWorld(true);
    root.traverse(m=>{
        if(!m.isMesh || m.material.transparent) return;
        if(!groups.has(m.material)) groups.set(m.material,[]);
        groups.get(m.material).push(m);
    });
    for(const [material,items] of groups) {
        if(items.length<2) continue;
        const positions=[], normals=[], uvs=[];
        for(const m of items) {
            const geo=(m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
            for(const v of geo.attributes.position.array)positions.push(v);
            for(const v of geo.attributes.normal.array)normals.push(v);
            for(const v of geo.attributes.uv.array)uvs.push(v);
            geo.dispose();
            m.removeFromParent();
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
        g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
        g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
        root.add(new T.Mesh(g,material));
    }
}

function architecture(scene) {
    const g=group(scene,0,0,0);
    box(g,0,-.46,0,16.45,.73,9.43,0x12172f,.15);
    box(g,0,-.32,0,16.47,.06,9.44,0x56658d);
    box(g,0,-.12,0,16.27,.23,9.27,0x364462,.075);
    const ground=mesh(g,new T.PlaneGeometry(15.48,8.5),new T.MeshBasicMaterial({map:floorMap()}),0,.008,0);
    ground.rotation.x=-Math.PI/2;
    // Copper pressure pipes and riveted fascia below the cutaway front.
    for(const x of [-6.85,-4.55,-1.5,1.5,4.55,6.85]){
        box(g,x,-.53,4.72,1.62,.23,.04,DARK);
        box(g,x,-.51,4.75,1.34,.048,.02,lit(0x697af1));
        for(const dx of [-.93,.93])ball(g,x+dx,-.5,4.72,.055,.055,.036,BRASS);
    }
    for(const side of [-1,1]){
        const x=side*7.9;
        box(g,x,.35,0,.51,.79,8.92,0x242842,.06);
        box(g,x,.78,0,.54,.095,9,0x605a77);
        for(const z of [-3.86,-1.3,1.3,3.86]){
            box(g,x,.51,z,.67,1.07,.55,0x313958,.045);
            box(g,x,1.05,z,.69,.085,.51,BRASS);
            box(g,x,1.12,z,.35,.07,.28,lit(0xffd49a));
            glow(g,x,1.18,z,1.05,GOLD,.34);
        }
        for(const z of [-2.56,0,2.56]){
            box(g,x,.84,z,.13,.046,1.8,BRASS);
            box(g,x,.88,z,.04,.04,1.46,lit(0xffbb68));
        }
    }
    box(g,0,1.08,-4.41,16.19,2.2,.52,0x252745);
    for(let i=-4;i<=4;i++){
        const x=i*1.75;
        box(g,x,1.11,-4.13,1.53,1.7,.075,0x12182d,.05);
        for(const dx of [-.72,.72])box(g,x+dx,1.07,-4.064,.052,1.55,.06,0x555176);
        for(let j=0;j<4;j++)box(g,x,.45+j*.288,-4.068,1.36,.035,.065,0x313753);
        for(const dx of [-.38,.38])box(g,x+dx,1,-4.022,.068,1.6,.065,0x8e623c);
    }
    for (const y of [.21,1.94,2.16]) {
        box(g,0,y,-4.03,16.2,.074,.11,BRASS);
        box(g,0,y+.042,-3.965,16.2,.016,.02,0xffc569);
    }
    for (const x of [-7.48,-4.34,-.04,3.72,7.48]) {
        box(g,x,1.23,-3.98,.39,2.22,.52,0x3c3b61,.045);
        for(const y of [.34,1.87,2.19])box(g,x,y,-3.96,.47,.1,.58,BRASS);
        box(g,x,1.33,-3.65,.18,.61,.12,lit(0xffe1a0),.05);
        glow(g,x,1.49,-3.49,1.72,0xff8d32,.81);
    }
    const trim=group(scene,0,0,0);
    const gears=[];
    // An oversized workshop chronometer and its train of gears.
    for(const [x,y,r,teeth] of [[-3.26,1.43,.73,14],[-2.13,1.04,.49,10],[-1.14,1.56,.61,13],
        [1.84,1.03,.51,12],[2.82,1.37,.69,14],[-6.72,1.25,.45,10]]) {

        gears.push({x,y,r,teeth});
        ring(trim,x,y,-3.68,r*.75,.02,0xf0ac59);
        ball(trim,x,y,-3.67,.11,.11,.052,GOLD);
    }
    const clock=group(trim,-2.26,2.02,-3.52);
    clock.rotation.x=-.29;
    ring(clock,0,0,0,.84,.12,0x63402e);
    ring(clock,0,0,.08,.78,.075,0xffb842);
    face(clock,0,0,.09,.73);
    glow(trim,-2.26,2.02,-3.21,2.42,GOLD,.21);
    bake(trim);
    // Moving parts stay outside the static batch so seeking a film never
    // integrates angular speed from the last pose.
    const wheels=gears.map(({x,y,r,teeth})=>mesh(trim,gearGeometry(r,teeth),x<-3?0xc78a44:BRASS,x,y,-3.78));
    const secondHand=group(clock,0,0,.108);
    box(secondHand,0,.22,.025,.033,.76,.032,lit(0xc84c2e));
    ball(secondHand,0,.56,.029,.048,.048,.027,lit(GOLD));
    // The escape hatch stands just behind its trigger.
    const door=group(g,exit.x,0,-3.96);
    box(door,0,1,0,2.25,2.28,.46,DARK,.07);
    for(const side of [-1,1]){
        box(door,side*1.08,1.14,.23,.22,2.35,.38,0x547588,.06);
        box(door,side*.9,1.04,.29,.068,2.04,.065,lit(MINT));
    }
    box(door,0,2.15,.2,2.39,.3,.45,0x30465b,.05);
    box(door,0,2.03,.45,1.91,.075,.054,lit(MINT));
    for(let i=0;i<3;i++)box(door,0,.04+i*.051,1.08-i*.32,2.2,.1,.3,0x29665f);
    for(let i=0;i<2;i++)for(const s of [-1,1]){
        const bar=box(door,s*.2,.87+i*.51,.31,.54,.095,.09,lit(MINT));
        bar.rotation.z=-s*.57;
    }
    glow(door,0,1,.61,2.77,0x2affb8,.46);
    for (const z of [-2.67,-2.38])for(const s of [-1,1]){
        box(g,exit.x+s*.21,.047,z,.48,.027,.091,lit(MINT)).rotation.y=-s*.47;
    }
    // Low front curb with a top rail that fades when a character walks behind it.
    box(g,0,.09,4.39,16,.19,.48,0x2c3055);
    const rail=[0x514065,BRASS,0x414565,0xbd844d].map(color=>new T.MeshStandardMaterial({color,transparent:true}));
    box(g,0,.44,4.39,15.85,.64,.39,rail[0],.065);
    box(g,0,.77,4.39,15.94,.06,.45,rail[1]);
    for(const x of [-7.85,-5.35,-2.6,.9,3.45,5.8,7.85]){
        box(g,x,.29,4.39,.65,.58,.61,rail[2],.04);
        box(g,x,.54,4.39,.68,.12,.59,rail[3]);
    }
    bake(g);
    return {rail,trim,tick(time) {
        secondHand.rotation.z=-TAU*time/8;
        wheels.forEach((gear,i)=>gear.rotation.z=(i%2?1:-1)*TAU*time/gears[i].teeth);
    }};
}

// Regional sets share a camera and floor coordinates, but have different
// silhouettes, lighting, floor inlays and prizes.
function landscape(parent,x,y,z,scale=1) {
    const art=group(parent,x,y,z);
    art.scale.setScalar(scale);
    box(art,0,0,0,1.93,1.46,.13,BRASS,.036);
    box(art,0,0,.075,1.82,1.35,.045,lit(0xffc86b));
    box(art,0,0,.113,1.7,1.23,.056,lit(0x343a91));
    ball(art,.29,.14,.158,.29,.29,.03,lit(0xffbd8e));
    for (const [x,y,r,c] of [[-.37,-.29,.43,0x7985eb],[.43,-.4,.34,0x6376d1],[-.09,-.47,.37,0x25396b]]) {
        const hill=mesh(art,cached(shapes,'hill',()=>new T.ConeGeometry(1,1,4)),lit(c),x,y,.2);
        hill.scale.set(r,.77,.025);
    }
    box(art,0,-.43,.24,1.68,.36,.02,lit(0x278dac));
    for(let j=0;j<3;j++) box(art,.27,-.32-j*.1,.26,.39-j*.09,.031,.02,lit(0xffd699));
    return art;
}

// A different silhouette along the back of each district, kept behind the
// playfield so even the tight follow shot leaves each floor device visible.
function facade(g,style,x,tint) {
    if (style==='sky') {
        box(g,x,1.25,-3.82,3.46,2.05,.11,lit(0x456bb4));
        for(let i=-4;i<=4;i++) {
            const h=.5+((i+4)*7%11)/9;
            box(g,x+.36*i,.24+h/2,-3.72,.34,h,.09,lit(0x273f74));
            box(g,x+.36*i,h+.17,-3.65,.051,.059,.03,lit(GOLD));
        }
        box(g,x,1.25,-3.57,3.45,1.05,.28,0x97cddf,.17);
        box(g,x,.98,-3.4,3.45,.17,.08,lit(0xfd983d));
        for(let i=-2;i<=2;i++) {
            box(g,x+.61*i,1.45,-3.38,.5,.39,.055,lit(0x132b4a),.041);
            box(g,x+.61*i,1.56,-3.34,.39,.053,.027,lit(tint));
        }
        box(g,x,2.37,-3.94,3.64,.16,.33,0x3b5369);
        box(g,x,2.33,-3.68,3.36,.048,.05,lit(tint));
        for(const dx of [-1.26,1.26]) cylinder(g,x+dx,.74,-3.48,.23,.12,DARK).rotation.x=Math.PI/2;
    } else if (style==='lab') {
        for(let i=-1;i<=1;i++) {
            const u=x+i*1.08;
            box(g,u,1.38,-3.75,.92,2.28,.22,0x495981,.095);
            box(g,u,1.34,-3.61,.79,2.07,.09,lit(0x334e79));
            for(const side of [-1,1]) box(g,u+side*.36,1.39,-3.55,.043,1.87,.034,lit(tint));
            box(g,u,1.35,-3.53,.053,1.58,.034,lit(0x7798bc)).rotation.z=-.34;
            const shard=mesh(g,cached(shapes,'shard',()=>new T.OctahedronGeometry(.32)),i?lit(0x9eaaff):lit(WHITE),u,1.35,-3.4);
            shard.scale.y=1.52;
            for(const y of [.46,2.26]) box(g,u,y,-3.52,.87,.076,.19,lit(i?tint:WHITE));
        }
    } else {
        box(g,x,1.23,-3.77,3.48,2.19,.14,0x681e42);
        for(let i=-7;i<=7;i++) {
            const u=x+.22*i;
            box(g,u,1.31,-3.66,.19,2.16,.12,i%2?0x852546:0x9d2941,.047);
            box(g,u,1.55+.013*i*i,-3.49,.256,.052,.051,lit(GOLD)).rotation.z=.1*i;
        }
        for(const dx of [-1.38,1.38]) {
            cylinder(g,x+dx,1.32,-3.5,.126,2.27,BRASS);
            for(const y of [.29,2.29]) cylinder(g,x+dx,y,-3.5,.24,.12,GOLD);
        }
        box(g,x,1.33,-3.45,.95,.95,.15,lit(GOLD)).rotation.z=.785;
        box(g,x,1.33,-3.35,.79,.79,.16,0x471938).rotation.z=.785;
        mesh(g,cached(shapes,'jewel',()=>new T.OctahedronGeometry(.37)),0xffce83,x,1.33,-3.17);
        glow(g,x,1.38,-3.14,2.37,GOLD,.44);
    }
}

function district(scene,vault,style) {
    const g=group(scene,0,0,0);
    const palettes={sky:[0x83e6ff,0x223353,0x2d4062],lab:[0x75ffeb,0x243454,0x273b5e],sale:[0xffbb60,0x411b39,0x512039]};
    const [tint,dark,light]=palettes[style]??(vault?[0x6df5dd,0x192d42,0x243951]:[0x69bfff,0x222449,0x292d55]);
    box(g,0,.012,0,15.35,.008,8.39,lit(0x101a33));
    for(let i=-6;i<=6;i++) for(let j=-3;j<=3;j++) {
        const x=i*1.18,z=j*1.19;
        box(g,x,.018,z,1.158,.012,1.164,lit((i+j)%2?dark:light));
        if (style==='sale') {
            box(g,x,.026,z,.11,.005,.11,lit(0x985448)).rotation.y=.785;
        } else if (vault) {
            for (const sign of [-1,1]) box(g,x+.49*sign,.026,z+.49*sign,.049,.006,.049,lit(0x52748a));
        } else {
            box(g,x,.026,z,.092,.005,.092,lit(0x51598d)).rotation.y=.785;
        }
    }
    for (const side of [-1,1]) {
        for (const z of [3.79,3.91]) box(g,0,.026,z*side,14.82,.008,.038,lit(vault?0x42777b:0x815995));
        for (const x of [7.25,7.36]) box(g,x*side,.027,0,.043,.009,7.74,lit(vault?0x42777b:0x815995));
        for (const z of [-2.52,0,2.52]) box(g,side*7.54,.051,z,.072,.045,1.25,lit(tint));
    }
    for (const x of [-5.92,-2.19,1.86]) {
        box(g,x,1.25,-3.93,3.61,2.22,.16,0x0f1534,.033);
        if (style) facade(g,style,x,tint);
        else if (vault) {
            for (const side of [-1,1]) {
                box(g,x+side*1.36,1.22,-3.76,.28,1.98,.29,0x415574);
                box(g,x+side*1.36,1.22,-3.59,.076,1.55,.084,lit(tint));
            }
            for (let i=-2;i<=2;i++) box(g,x+i*.39,.41,-3.75,.18,.37,.14,lit(0xf4b53e)).rotation.z=-.49;
            for (const y of [.94,1.29,1.64,1.99]) box(g,x,y,-3.76,2.15,.16,.11,0x3a5265);
        } else {
            box(g,x,1.32,-3.82,3.28,1.94,.11,lit(0x254490));
            for(let i=0;i<19;i++) {
                const h=.22+(i*17%11)/13;
                box(g,x-1.54+i*.17,.43+h/2,-3.735,.18,h,.081,lit(0x171f52));
                box(g,x-1.54+i*.17,.36+h,-3.68,.048,.069,.023,lit(i%3?0xb3aaff:0xffae72));
            }
            for (const dx of [-1.62,-.55,.55,1.62]) box(g,x+dx,1.25,-3.63,.052,2.05,.07,0x28284a);
            box(g,x,2.34,-3.81,3.35,.057,.11,lit(tint));
            if (x!==-2.19) landscape(g,x,1.44,-3.51,.96).rotation.x=-.25;
        }
    }
    if (style==='sky') for(let i=-23;i<=23;i++) box(g,i*.31,.029,3.57,.17,.01,.092,lit(GOLD));
    if (style==='sale') for(const z of [-.03,1.85]) box(g,0,.036,z,14.8,.024,.051,lit(0xbb7758));
    if (vault && !style) {
        const safe=group(g,-2.2,1.36,-3.69);
        safe.rotation.x=-.14;
        for(const [r,z,c] of [[1.44,0,0x29374d],[1.3,.12,0x7a8ea7],[1.19,.18,0x1f2943],[.92,.24,0x495f78]]) {
            cylinder(safe,0,0,z,r,.17,c).rotation.x=Math.PI/2;
        }
        ring(safe,0,0,.25,1.05,.038,lit(tint));
        for(let i=0;i<12;i++){
            const a=i*TAU/12;
            box(safe,1.23*Math.sin(a),1.23*Math.cos(a),.29,.117,.19,.12,BRASS).rotation.z=-a;
            if(i%2===0) box(safe,.41*Math.sin(a),.41*Math.cos(a),.38,.093,.63,.12,GOLD).rotation.z=-a;
        }
        ring(safe,0,0,.37,.65,.061,0xfab253);
        cylinder(safe,0,0,.46,.23,.21,GOLD).rotation.x=Math.PI/2;
    }
    bake(g);
    const accent=animateDistrict(g,vault,style,tint);
    const prize=group(g,watch.x,0,watch.z);
    shadow(prize,0,0,.85,.72);
    cylinder(prize,0,.133,0,.71,.23,0x171d39);
    ring(prize,0,.241,0,.69,.052,lit(GOLD),true);
    const display=group(prize,0,1.08,0);
    if (vault) {
        const crystal=mesh(display,new T.OctahedronGeometry(.78),new T.MeshStandardMaterial({
            color:0x91faff,emissive:0x194998,flatShading:true,roughness:.2,metalness:.14,
        }),0,0,0);
        crystal.rotation.z=.19;
        ring(display,0,0,0,.76,.021,lit(WHITE),true);
    } else landscape(display,0,0,0,.85).rotation.x=-.56;
    glow(prize,0,.92,-.15,3.08,vault?AQUA:GOLD,.57);
    return {g,draw(frame,t){
        accent(frame,t);
        prize.visible=!frame.watch;
        display.position.y=1.11+.077*Math.sin(t*2.5);
        if(vault) display.rotation.y=.32+t*.87;
    }};
}

// Decorative movement stays on the back wall, outside the walkable plane.
// All phases are absolute so paused and rewound shots are reproducible.
function animateDistrict(g,vault,style,tint) {
    const bays=[-5.92,-2.19,1.86];
    if (style==='sky') {
        // Platform chase lights race alongside the train.
        const lamps=Array.from({length:12},(_,i)=>box(g,-6.82+i*1.24,.043,3.56,.48,.022,.106,lit(WHITE)));
        const signal=bays.map(x=>glow(g,x-1.45,1.14,-3.28,.81,0xffc574,.56));
        return (_,t)=>{
            lamps.forEach((lamp,i)=>lamp.visible=(i+Math.floor(t*5))%4===0);
            signal.forEach((light,i)=>light.material.opacity=.4+.24*Math.cos(t*3+i));
        };
    }
    if (style==='lab') {
        // A mirrored pair of scan lines sweeps each glass column.
        const scans=bays.flatMap(x=>[-1,0,1].map(i=>box(g,x+i*1.08,1.33,-3.36,.73,.036,.036,lit(i?0x7effee:0xf1eaff))));
        return (_,t)=>scans.forEach((scan,i)=>scan.position.y=1.37+.81*Math.sin(2.15*t+(i%3===1?Math.PI:0)));
    }
    if (style==='sale') {
        const lights=bays.flatMap(x=>[-1,1].map(dx=>{
            const lamp=group(g,x+dx*1.02,2.42,-3.24);
            cylinder(lamp,0,-.26,0,.024,.56,BRASS);
            cylinder(lamp,0,-.52,0,.13,.097,lit(GOLD));
            const tear=mesh(lamp,cached(shapes,'prism',()=>new T.OctahedronGeometry(.183)),lit(0xffe4a0),0,-.77,0);
            tear.scale.y=1.42;
            glow(lamp,0,-.77,.06,.94,0xff964f,.48);
            return lamp;
        }));
        return (_,t)=>lights.forEach((lamp,i)=>lamp.rotation.z=.097*Math.sin(t*1.82+i*.57));
    }
    if (vault) {
        const dial=group(g,-2.2,1.38,-3.16);
        dial.rotation.x=-.14;
        const wheel=group(dial,0,0,0);
        for (let i=0;i<8;i++) {
            const a=i*TAU/8;
            box(wheel,.82*Math.sin(a),.82*Math.cos(a),.04,.175,.073,.05,lit(tint)).rotation.z=-a;
        }
        return (frame,t)=>{wheel.rotation.z=frame.watch?-TAU/16:-Math.floor(t*2)*TAU/64;};
    }
    // Rain is confined to the three windows. One shared geometry for all drops.
    const drops=new T.BufferGeometry(), points=new T.BufferAttribute(new Float32Array(3*14*6),3);
    drops.setAttribute('position',points.setUsage(T.DynamicDrawUsage));
    const lines=new T.LineSegments(drops,new T.LineBasicMaterial({color:0x98c8ff,transparent:true,opacity:.76}));
    lines.frustumCulled=false;
    g.add(lines);
    return (_,t)=>{
        for (let i=0;i<42;i++) {
            const f=(t*(.82+i%5*.23)+i*.618)%1;
            const x=bays[i%3]+((i*7)%15-7)*.187-f*.23;
            const y=2.21-1.56*f;
            points.setXYZ(i*2,x,y,-3.61);
            points.setXYZ(i*2+1,x-.035,y-.18,-3.61);
        }
        points.needsUpdate=true;
    };
}

function laserModel(scene,line,i) {
    const {x,z,endX,endZ}=line, dx=endX-x,dz=endZ-z,len=Math.hypot(dx,dz);
    const g=group(scene,(x+endX)/2,0,(z+endZ)/2);
    g.rotation.y=Math.atan2(dx,dz);
    const color=i && line.x!==line.endX?0xda66ff:RED;
    const led=new T.MeshBasicMaterial({color});
    const beams=group(g,0,0,0);
    box(g,0,.052,0,.24,.021,len,0x11172e);
    for(let d=.25;d<len;d+=.44) box(g,0,.09,d-len/2,.086,.043,.26,led);
    for (const sign of [-1,1]) {
        const end=(len/2-.18)*sign;
        box(g,0,.65,end,.37,1.28,.34,0x202940,.04);
        for(const h of [.42,1.04,1.28]) box(g,0,h,end,.39,.111,.36,led);
    }
    for(const h of [.42,1.04]) box(beams,0,h,0,.071,.078,len-.25,lit(color));
    for(let k=-3;k<=3;k+=1.5) glow(beams,0,.73,k,1.57,color,.48);
    return frame=>{
        beams.visible=!frame.powered[i];
        led.color.set(beams.visible?color:MINT);
    };
}

function bellModel(scene,{tile},i) {
    const bell=group(scene,tile.x,0,tile.z);
    cylinder(bell,0,.08,0,.76,.14,DARK);
    ring(bell,0,.17,0,.68,.046,lit(GOLD),true);
    cylinder(bell,0,.32,0,.57,.26,BRASS);
    ball(bell,0,.47,0,.55,.54,.55,0xffb332);
    ring(bell,0,.49,0,.54,.036,lit(0xffde83),true);
    cylinder(bell,0,1.02,0,.094,.19,BRASS);
    cylinder(bell,0,1.14,0,.19,.092,lit(0xffda75));
    const wave=ring(bell,0,.31,0,.77,.04,lit(MINT),true);
    glow(bell,0,.74,-.26,2.4,GOLD,.55);
    return (frame,t)=>{
        wave.visible=frame.guards.some(g=>g.bell===i);
        wave.scale.setScalar(1.14+Math.sin(t*8)*.16);
    };
}

function sentinel(scene,i,walls,devices,level) {
    const g=group(scene,0,0,0);
    const lamp=new T.MeshBasicMaterial({color:RED});
    shadow(g,0,0,.6,.48);
    for (const side of [-1,1]) {
        box(g,side*.161,.25,0,.254,.42,.34,DARK,.058);
        box(g,side*.392,.75,.09,.23,.43,.32,0x4e6283,.085);
        box(g,side*.392,.92,.08,.24,.109,.33,0xcc3651);
    }
    box(g,0,.72,0,.68,.67,.52,0x2d3354,.12);
    box(g,0,.59,0,.73,.18,.55,DARK,.064);
    box(g,0,1.28,0,.9,.74,.79,0x596685,.24);
    box(g,0,1.26,.26,.858,.41,.39,DARK,.11);
    box(g,0,1.28,.46,.66,.114,.048,lamp,.016);
    cylinder(g,0,1.65,.057,.575,.104,DARK);
    cylinder(g,0,1.77,-.03,.5,.17,0x323961);
    cylinder(g,0,1.684,-.03,.508,.074,lamp);
    box(g,0,1.78,.455,.155,.134,.054,GOLD);
    box(g,0,.115,.76,.29,.037,.29,lamp).rotation.y=.785;
    const shade=new T.MeshBasicMaterial({transparent:true,opacity:.37,depthWrite:false,side:T.DoubleSide});
    const geo=new T.BufferGeometry();
    const points=new T.BufferAttribute(new Float32Array(98*3),3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',points);
    geo.setIndex(Array.from({length:96},(_,k)=>[0,k+1,k+2]).flat());
    mesh(scene,geo,shade,0,.124,0).frustumCulled=false;
    const rim=new T.BufferGeometry();
    rim.setAttribute('position',points);
    const outline=part(scene,new T.LineLoop(rim,new T.LineBasicMaterial({color:RED})),0,.128,0);
    outline.frustumCulled=false;
    return frame=>{
        const eye=frame.guards[i];
        g.position.set(eye.x,0,eye.z);
        g.rotation.y=Math.PI/2-eye.angle;
        const color=eye.bell>=0?0xffb432:0xff3354;
        lamp.color.set(color);
        outline.material.color.set(color);
        shade.color.set(color);
        const edge=cone(eye,occluders(walls,devices,frame.powered),level.floor);
        points.setXYZ(0,eye.x,0,eye.z);
        edge.forEach(([x,z],k)=>points.setXYZ(k+1,x,0,z));
        points.needsUpdate=true;
    };
}

function buildRoom(scene,level) {
    const g=group(scene,0,0,0);
    const devices=links(level);
    const walls=[...level.walls,...devices.flatMap(l=>l.gate?divider(level,l.gate):[])];
    for(const wall of walls){
        const w=wall.halfX*2,d=wall.halfZ*2;
        const high=devices.some(l=>l.gate?.x===wall.x);
        const h=high?1.46:.78;
        const block=group(g,wall.x,0,wall.z);
        box(block,0,h/2,0,w,h,d,0x323959,.052);
        box(block,0,h,0,w+.054,.1,d+.028,0x655976,.024);
        box(block,0,h+.055,0,w-.1,.043,d-.12,0x353959);
        for(const sign of [-1,1]){
            box(block,sign*(w/2-.072),h+.093,0,.04,.02,d-.15,0xc8844d);
            box(block,0,h*.46,sign*d/2,w*.96,.09,.07,0xae744a);
        }
        const count=Math.max(1,Math.floor(d/.87));
        for(let i=0;i<count;i++)box(block,0,h+.093,d*((i+.5)/count-.5),w+.08,.04,.066,BRASS);
    }

    // Merge the fixed walls before adding any animated switch or door.
    bake(g);
    for(const area of level.erasers??[]) eraseLine(g,area);
    const updates=devices.map((link,i)=>device(g,link,i,level));
    devices.forEach(({laser},i)=>{if (laser) updates.push(laserModel(g,laser,i));});
    level.bells?.forEach((b,i)=>updates.push(bellModel(g,b,i)));
    level.guards?.forEach((_,i)=>updates.push(sentinel(g,i,walls,devices,level)));
    if (devices.some(l=>l.exit||l.relay)) updates.push(exitShutter(g));
    if (level.beam) updates.push(beamModel(g,level.beam.x));
    return {g, draw:(frame,time)=>updates.forEach(f=>f(frame,time))};
}

// Each room reuses the shell, camera, figures and clock. Only the moving
// mechanisms, dividing walls and their wiring change on a level switch.
function wire(g,tile,end,power,index) {
    const color=new T.MeshBasicMaterial({color:0x37a9ba});
    const bend=tile.x+(index?1.22:1.58);
    const z=end.z+(tile.z>1?1.01:-1.02);
    const points=[[tile.x,tile.z],[bend,tile.z],[bend,z],[end.x,z]];
    for (let i=1;i<points.length;i++) {
        const [ax,az]=points[i-1], [bx,bz]=points[i];
        const w=Math.abs(bx-ax)+.07,d=Math.abs(bz-az)+.07;
        box(g,(ax+bx)/2,.03,(az+bz)/2,w+.09,.022,d+.09,0x0a2036);
        box(g,(ax+bx)/2,.055,(az+bz)/2,w,.02,d,color);
        for (let k=0;k<Math.max(w,d);k+=.9) {
            const t=k/Math.max(w,d);
            box(g,ax+(bx-ax)*t,.077,az+(bz-az)*t,.104,.02,.103,lit(0xbffbfc));
        }
    }
    return on=>color.color.set(on?MINT:power);
}

function beamModel(g,x) {
    const strip=new T.MeshBasicMaterial({color:RED});
    const light=group(g,x,0,0);
    for (const sign of [-1,1]) {
        box(g,x,.68,sign*3.96,.57,1.38,.44,0x30324d,.08);
        box(g,x,1.4,sign*3.96,.6,.11,.47,BRASS,.05);
        box(g,x,1.49,sign*3.96,.42,.1,.25,strip);
    }
    box(g,x,.057,0,.36,.06,8.12,0x17172c);
    for(let k=-8;k<=8;k++) box(g,x,.094,k*.44,.11,.03,.31,strip);
    for (const y of [.35,.98]) box(light,0,y,0,.075,.083,7.9,lit(0xff3f6b));
    for (const z of [-3.1,-1.55,0,1.55,3.1]) glow(light,0,.65,z,1.95,RED,.47);
    // A striped refuge to the left of the emitter.
    box(g,x-1.19,.043,2.76,1.66,.045,1.83,0x16605f,.08);
    for(let k=-1;k<=1;k++)box(g,x-1.19+k*.4,.083,2.76,.145,.035,.96,lit(MINT)).rotation.y=.43;
    return frame=>{
        light.visible=frame.beam.active&&!frame.powered[1];
        strip.color.set(light.visible ? RED : MINT);
    };
}

function eraseLine(g,area) {
    const {x,z,halfZ}=area;
    box(g,x,.064,z,.35,.036,halfZ*2,0x475575);
    box(g,x,.091,z,.114,.043,halfZ*2,lit(WHITE));
    for (const side of [-1,1]) {
        box(g,x,.24,z+side*halfZ,.42,.42,.26,0x57557a,.04);
        box(g,x,.47,z+side*halfZ,.32,.061,.21,lit(WHITE));
        glow(g,x,.41,z+side*halfZ,1.23,WHITE,.45);
    }
    for(let k=-2;k<=2;k++) box(g,x,.113,z+k*.44,.27,.041,.053,lit(WHITE));
}

function exitShutter(g) {
    const bars=group(g,exit.x,0,-3.33);
    for(let j=-2;j<=2;j++) box(bars,j*.37,.96,0,.094,1.83,.104,0x455472);
    for(const h of [.44,1.42]) box(bars,0,h,0,1.83,.082,.12,lit(RED));
    return frame=>{bars.visible=frame.exitLock>=0;};
}

function partnerPad(scene,link,i,tint) {
    const {x,z}=link.relay.other;
    const g=group(scene,x,.052,z);
    const light=new T.MeshBasicMaterial({color:tint});
    cylinder(g,0,.043,0,.97,.105,DARK);
    cylinder(g,0,.118,0,.85,.101,0x265072);
    for (const r of [.68,.88]) ring(g,0,.17,0,r,.033,light,true);
    for (const side of [-1,1]) box(g,.19*side,.186,0,.178,.042,.58,light);
    const circuit=wire(scene,link.relay.other,link.gate,tint,i);
    return frame=>{
        const occupied=[frame.player,...frame.copies].some(p=>p.active===i && p.end);
        g.position.y=occupied?-.073:.052;
        light.color.set(occupied?MINT:tint);
        circuit(frame.powered[i]);
    };
}

function delayLights(pad) {
    const lamps=[];
    for (let j=-2;j<=2;j++) {
        const a=j*.4;
        lamps.push(box(pad,1.07*Math.sin(a),.25,1.07*Math.cos(a),.32,.096,.145,lit(WHITE)));
        lamps.at(-1).rotation.y=a;
    }
    return (left,on)=>lamps.forEach((lamp,i)=>{
        lamp.material=lit(on?MINT:left>0&&i<Math.ceil(left/12)?GOLD:0x3d496a);
    });
}

function device(scene,link,i,level) {
    const {gate,tile:plate,lever}=link;
    const tint=[AQUA,0xca93ff,0xffb859,0x7bffb1][i];
    const partner=link.relay && partnerPad(scene,link,i,tint);
    const endpoint=link.laser?{x:link.laser.endX,z:link.laser.endZ-1.02}:{...level.beam,z:plate.z};
    const circuit=wire(scene,plate,gate??(link.exit?{x:exit.x,z:exit.z+1.1}:endpoint),i?tint:0x37a9ba,i);
    const pad = group(scene,plate.x,.035,plate.z);
    if (level.district) pad.scale.setScalar(.89);
    const countdown=link.delay && delayLights(pad);
    const active = new T.MeshBasicMaterial({ color:AQUA });
    const lockLight = new T.MeshBasicMaterial({ color:RED });
    cylinder(pad,0,.03,0,1.03,.09,DARK);
    cylinder(pad,0,.116,0,.91,.11,0x185772);
    ring(pad,0,.155,0,.91,.044,active,true);
    ring(pad,0,.176,0,.68,.025,active,true);
    const core=box(pad,0,.19,0,.56,.048,.56,active);
    core.rotation.y=Math.PI*.25;
    for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        box(pad,.79*Math.sin(a),.18,.79*Math.cos(a),.09,.028,.14,active).rotation.y=a;
    }
    const plateGlow=glow(pad,0,.32,.31,2.66,0x3bfaff,.42);
    let handle;
    if (lever) {
        box(pad,0,.28,-.38,.91,.22,.58,0x374266,.09);
        handle=group(pad,0,.38,-.38);
        for (const side of [-1,1])box(handle,.32*side,.44,0,.098,.94,.098,GOLD,.04);
        box(handle,0,.89,0,1.0,.2,.24,active,.08);
    }
    let button;
    if (link.latch) {
        cylinder(pad,0,.29,0,.48,.21,BRASS);
        button=cylinder(pad,0,.51,0,.38,.22,lit(GOLD));
    }
    const door=gate && gateModel(scene,gate,lockLight);
    return (frame,t)=>{
        const activeNow=frame.powered[i];
        circuit(activeNow);
        const occupied=link.relay?[frame.player,...frame.copies].some(p=>p.active===i && !p.end):activeNow || !!frame.circuits[i].due;
        if (partner) partner(frame);
        if (button) button.position.y=activeNow?.33:.51;
        if (countdown) countdown(frame.circuits[i].due-frame.tick,activeNow);
        active.color.set(occupied?MINT:tint);
        if (door) door(activeNow);
        if (handle) handle.rotation.x=occupied?1.09:-.64;
        pad.position.y=occupied?-.082:.035;
        plateGlow.material.opacity=activeNow?.18:.44+.11*Math.sin(t*3);
    };
}

function gateModel(scene,gate,lockLight) {
    const door=group(scene,gate.x,.02,gate.z);
    if (gate.identity) for(const s of [-1,1]) {
        box(door,0,1.06,s*1.44,.91,1.55,.51,lit(WHITE),.043);
        box(door,0,2.11,s*1.44,.38,.38,.072,lit(WHITE)).rotation.z=.785;
    }
    for(const s of [-1,1]){
        box(door,0,.91,s*1.44,.86,1.82,.48,0x252846,.072);
        box(door,0,1.78,s*1.44,.88,.16,.51,0xd48248,.04);
        box(door,0,1.89,s*1.44,.52,.09,.26,lockLight);
        box(door,-.441,.93,s*1.44,.045,1.33,.13,lockLight);
    }
    box(door,0,.024,0,.83,.03,2.41,DARK);
    for(const s of [-1,1])box(door,s*.36,.067,0,.052,.036,2.5,lockLight);
    const shut=group(door,0,.04,0);
    for(const s of [-1,1]){
        box(shut,0,.7,s*.71,.4,1.39,1.14,0x542941,.04);
        box(shut,s*.21,1.4,0,.055,.055,2.44,lockLight);
    }
    for(let i=-2;i<=2;i++){
        box(shut,0,1.43,i*.43,.38,.036,.14,lockLight).rotation.y=.48;
    }
    box(shut,0,.71,0,.12,1.42,.11,lit(0xffb7ae));
    glow(shut,0,1,.31,2.6,RED,.37);
    return on=>{
        lockLight.color.set(on?MINT:RED);
        shut.visible=!on;
    };
}

function timepiece(scene) {
    // Raised watch face with a loop, crown, minute marks and ticking second hand.
    const pick=group(scene,watch.x,0,watch.z);
    shadow(pick,0,0,.87,.76);
    cylinder(pick,0,.057,0,.76,.11,0x58374a);
    ring(pick,0,.12,0,.721,.033,lit(GOLD),true);
    const dial=group(pick,0,.88,0); dial.rotation.x=-.65;
    ring(dial,0,.73,0,.17,.05,GOLD);
    cylinder(dial,0,.59,0,.094,.2,GOLD);
    ring(dial,0,0,0,.54,.082,0xffa629);
    ring(dial,0,0,.029,.59,.023,lit(0xffed9c));
    face(dial,0,0,.064,.484);
    const hand=group(dial,0,0,.079);
    box(hand,0,.161,0,.024,.4,.015,lit(0xe14c26));
    glow(pick,0,.65,-.3,3,0xffac26,.54);
    const arrows=group(scene,exit.x,0,0);
    for (const z of [-1.83,-1.04,-.25,.54,1.33]) for (const side of [-1,1]) {
        box(arrows,.22*side,.053,z,.54,.035,.11,lit(MINT)).rotation.y=-side*.47;
    }
    return (frame, t, workshop) => {
        arrows.visible=frame.watch;
        pick.visible=!frame.watch && workshop;
        dial.position.y=.97+.085*Math.sin(t*2.7);
        hand.rotation.z=-t*TAU/8;
    };
}

function thief(scene,id=0,ghost=false) {
    const isEcho=id>0;
    const person=group(scene,0,0,0), body=group(person,0,0,0);
    const suit=id===4?0x33cb7b:id===3?0xff923b:id===2?0xb784f5:isEcho?0x21cbe3:0xf8f9ff, trim=id===4?0x188d62:id===3?0xa45324:id===2?0x734ac3:isEcho?0x167baf:0x889acc;
    const cloth=id===4?0xb7ff96:id===3?0xffef9d:id===2?0xeec7ff:isEcho?0x76fffc:0xff544c, accent=id===4?0x82ff95:id===3?GOLD:id===2?0xd2a4ff:isEcho?AQUA:WHITE;
    const ink=0x171933;
    shadow(person,0,0,.51,.4);
    ring(person,0,.06,0,.51,.023,lit(accent),true);
    const torso=group(body,0,0,0);
    box(torso,0,.635,0,.55,.61,.39,suit,.12);
    box(torso,0,.513,0,.58,.12,.41,ink,.04);
    box(torso,0,.52,.216,.12,.117,.043,GOLD,.017);
    box(torso,0,.7,-.216,.41,.36,.14,trim,.036);
    const head=group(torso,0,1.158,0);
    box(head,0,.016,0,.86,.775,.78,suit,.27);
    box(head,0,-.012,.213,.754,.504,.495,ink,.19);
    for(const sign of [-1,1]) {
        box(head,sign*.145,.017,.469,.067,.142,.032,lit(isEcho?WHITE:AQUA),.017);
        box(head,sign*.411,-.019,-.013,.063,.24,.19,trim,.03);
    }
    box(head,0,.276,.332,.13,.09,.048,trim,.022);
    box(torso,0,.859,.026,.67,.158,.58,cloth,.068);
    const scarf=group(torso,.235,.846,-.199);
    box(scarf,.075,0,-.26,.21,.077,.6,cloth,.026);
    box(scarf,.12,-.06,-.66,.16,.062,.28,cloth,.02).rotation.x=-.4;
    const limbs=[-1,1].map(sign=>{
        const arm=group(torso,sign*.316,.778,0), leg=group(body,sign*.148,.4,0);
        box(arm,0,-.123,0,.16,.29,.19,suit,.049);
        box(arm,0,-.292,.04,.17,.181,.2,ink,.046);
        box(leg,0,-.117,0,.2,.272,.23,trim,.048);
        box(leg,0,-.277,.033,.25,.17,.333,ink,.049);
        return {sign,arm,leg};
    });
    // Keep facial features legible against the dark floor.
    head.rotation.x=-.29;
    if (ghost) person.traverse(part=>{
        if (!part.isMesh) return;
        part.material=part.material.clone();
        part.material.transparent=true;
        part.material.opacity=.34;
        part.material.depthWrite=false;
    });
    return (actor, t, hasWatch)=>{
        person.visible=!!actor;
        if(!actor)return;
        const { x,z,dx,dz,moving,distance }=actor;
        const phase=distance*6;
        person.position.set(x,actor.active>=0?.12:0,z);
        body.rotation.y=Math.atan2(dx,dz);
        torso.position.y=moving?Math.abs(Math.sin(phase))*.077:Math.sin(t*3)*.017;
        scarf.rotation.x=(moving?.23:-.35)+Math.sin(t*6)*.11;
        for (const {sign,arm,leg} of limbs) {
            const swing=moving ? sign*Math.sin(phase)*.72 : 0;
            arm.rotation.x=hasWatch && sign===-1 ? -1.33 : swing-.15;
            leg.rotation.x=-swing;
        }
    };
}

// Fixed orthographic projection. Positions used by the overlay come from this
// same camera, including when the viewport changes aspect ratio.
export function mount(canvas, markers) {
    const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-9,9,5,-5,.1,65);
    camera.position.set(0,22,16);
    camera.lookAt(0,0,0);
    camera.updateMatrixWorld();
    const sky=new T.HemisphereLight(0xdddfff,0x8070ac,1.76);
    const key=new T.DirectionalLight(0xffeed7,2.06);key.position.set(-5,12,6);
    const rim=new T.DirectionalLight(0xbcabff,1.52);rim.position.set(8,8,-9);
    scene.add(sky,key,rim);
    const {rail,trim,tick}=architecture(scene);
    const sets=new Map();
    let set;
    const updateWatch=timepiece(scene), player=thief(scene);
    const copies=[1,2,3,4].map(i=>thief(scene,i)), ghosts=[2,3,4].map(i=>thief(scene,i,true));
    const rooms=new Map();
    let room,level;
    const coords=new T.Vector3();
    function pin(node,x,h,z) {
        coords.set(x,h,z).project(camera);
        node.style.left=(50+50*coords.x)+'%';
        node.style.top=(50-50*coords.y)+'%';
    }
    let width=0,height=0,lastFocus;
    const compact=navigator.hardwareConcurrency<=4 || navigator.deviceMemory<=4;
    let economical=compact, slow=0;
    function size(focus) {
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(!w||!h)return;
        if(w!==width || h!==height) {
            width=w;height=h;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,economical?1.25:2.35));
            renderer.setSize(w,h,false);
        } else if (lastFocus===focus) return;
        lastFocus=focus;
        const aspect=w/h;
        const half=focus?Math.max(2.53,4.1/aspect):Math.max(5.06,8.6/aspect);
        // Compute framing purely from this tick, including on backward seeks.
        let x=0,y=.55;
        if (focus) {
            const at=coords.set(focus.x,.94,focus.z).applyMatrix4(camera.matrixWorldInverse);
            const limX=Math.max(0,8.75-half*aspect),limY=Math.max(0,5.42-half);
            x=T.MathUtils.clamp(at.x,-limX,limX);
            y=T.MathUtils.clamp(at.y,.55-limY,.55+limY);
        }
        camera.left=x-half*aspect;camera.right=x+half*aspect;
        camera.top=y+half;camera.bottom=y-half;
        camera.updateProjectionMatrix();
        const {plate,gate,inner,innerGate,power,beam}=level;
        if (level.devices) placeRoom(level,markers,pin);
        else {
            pin(markers.plate,plate.x,.26,plate.z+(plate.z>1?1.03:1.29));
            pin(markers.lock,gate.x,.28,gate.z+1.22);
        }
        if (inner) {
            pin(markers.second,inner.x,.26,inner.z+1.27);
            pin(markers.lock2,innerGate.x,.28,innerGate.z+1.22);
        } else if (power) {
            pin(markers.second,power.x,.27,power.z+1.27);
            pin(markers.laser,beam.x,.48,-2.97);
        }
        pin(markers.watch,watch.x,.24,watch.z+1.28);
        pin(markers.exit,exit.x,2.72,-3.74);
    }
    const still=matchMedia('(prefers-reduced-motion: reduce)');
    return (frame, elapsed, next, lens=-1) => {
        if (level!==next) {
            if (room) scene.remove(room.g);
            level=next;
            if (set) scene.remove(set.g);
            trim.visible=!next.devices;
            set=next.devices && cached(sets,next.region,()=>district(scene,next.loot==='鑽石',next.district));
            if (set) scene.add(set.g);
            room=cached(rooms,next.id,()=>buildRoom(scene,next));
            scene.add(room.g);
            width=0;
        }
        size(subject(frame,lens));
        const time=still.matches?0:elapsed;
        const started=performance.now();
        player(frame.trial ? null : frame.player,time,frame.watch);
        // At a shared spawn keep the white silhouette legible. Stack the
        // badges independently so every participant is still identifiable.
        const figures=poses(frame);
        function visible(id) {
            const p=figures[id];
            if (!p) return null;
            const covered=figures.slice(0,id).some(q=>q && Math.hypot(q.x-p.x,q.z-p.z)<.06);
            return covered?null:p;
        }
        copies.forEach((draw,i)=>draw(i<frame.copies.length?visible(i+1):null,time));
        ghosts.forEach((draw,i)=>draw(i+2>frame.copies.length?visible(i+2):null,time));
        const front=Math.max(...figures.map(p=>p?.z??-Infinity));
        const opacity=T.MathUtils.clamp((floor.front-front-.35)*1.05,.14,1);
        for(const material of rail) {
            material.opacity=opacity;
            material.depthWrite=opacity>.99;
        }
        room.draw(frame,time);
        updateWatch(frame,time,!set);
        if (set) set.draw(frame,time);
        else tick(time);
        const small=height<300 || width<518;
        frame.guards.forEach((eye,i)=>pin(markers['guard'+(i+1)],eye.x,small?2.91:2.66,eye.z));
        figures.forEach((p,i)=>{
            if (!p) return;
            pin(markers[badges[i]],p.x,small?2.49:2.54,p.z);
        });
        renderer.render(scene,camera);
        if (!economical && window.devicePixelRatio>1.25) {
            slow=performance.now()-started>24?slow+1:Math.max(0,slow-1);
            if (slow>=8) {
                economical=true;
                width=0; // Reallocate once, keeping the same camera and physics.
            }
        }
    };
}
