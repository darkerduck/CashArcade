import * as T from '../vendor/three-r186/build/three.module.js';
import { texture } from './optics.js?v=1';

// Use longitudinal distance as arc length. The same road frame places tarmac,
// vehicles, furniture, the chase camera and the mirrored camera.
export function course(level) {
    let x = 0, z = 0;
    const samples = level.road.map(({ heading }, i) => {
        const angle = heading * 2.12;
        const next = (level.road[i+1]?.heading ?? heading) * 2.12;
        const section = { x, z, angle };
        x += Math.sin((angle + next) / 2) * 10;
        z -= Math.cos((angle + next) / 2) * 10;
        return section;
    });
    return function at(distance, offset = 0) {
        const i = Math.max(0, Math.min(samples.length - 2, Math.floor(distance / 10)));
        const t = distance / 10 - i, a = samples[i], b = samples[i+1];
        const angle = T.MathUtils.lerp(a.angle, b.angle, t);
        return { x: T.MathUtils.lerp(a.x,b.x,t) + Math.cos(angle) * offset,
            z: T.MathUtils.lerp(a.z,b.z,t) + Math.sin(angle) * offset, angle };
    };
}

function roadRibbon(at, start, end, material) {
    const pos = [], uv = [], index = [];
    for (let s = start; s <= end; s += 2) {
        const k = pos.length / 3;
        for (const side of [-8.2, 8.2]) {
            const p = at(s, side);
            pos.push(p.x,0,p.z); uv.push(side,s);
        }
        if (k > 0) index.push(k-2,k-1,k, k,k-1,k+1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
    g.setIndex(index);
    return new T.Mesh(g,material);
}

function facades(rng, tint) {
    const map = texture(256,512,ctx=>{
        ctx.fillStyle = '#090d28'; ctx.fillRect(0,0,256,512);
        for(let i=0;i<23;i++) {
            const col = rng()>.48 ? tint : '#9ebdff';
            for(let j=0;j<10;j++) {
                ctx.fillStyle = rng()>.91 ? '#ffce91' : col;
                ctx.globalAlpha = rng()>.66 ? .48+rng()*.44 : rng()*.23;
                ctx.fillRect(6+j*25,10+i*22,19,10);
            }
        }
        ctx.globalAlpha=1;ctx.fillStyle='#303763';ctx.fillRect(0,2,256,6);
        ctx.fillStyle=tint;ctx.fillRect(0,8,4,504);
    });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return map;
}

function billboard(word, color, side = '') {
    const map = texture(768,192,ctx=>{
        ctx.fillStyle='#080927';ctx.fillRect(0,0,768,192);
        ctx.fillStyle=color;ctx.fillRect(5,9,758,7);ctx.fillRect(5,176,758,7);
        ctx.shadowColor=color;ctx.shadowBlur=18;
        ctx.save();ctx.transform(1,0,-.16,1,0,0);
        for(let i=0;i<4;i++)ctx.fillRect(67+i*20,50,11,92);
        ctx.font='italic 900 87px Arial, sans-serif';ctx.textAlign='center';ctx.fillStyle='#ffffff';
        ctx.fillText(word,409,126,492);ctx.restore();
        ctx.fillStyle=color;ctx.font='bold 64px monospace';ctx.fillText(side || '»',661,116);
    });
    return new T.MeshBasicMaterial({ map, color:new T.Color(1.7,1.7,1.7) });
}

// Instance each material inside a 100 m section so the GPU never draws the
// entire route. Boundaries and rail lights use the sampled road, not the camera.
function scenery(at, level, start, assets, routes) {
    const { sector } = level;
    const rng = routes.rng(37791 + start * 127 + level.id);
    const { steel, black, lights, town, signs, mist, geometry } = assets;
    const group = new T.Group(), sets = new Map(), marker = new T.Object3D();
    const cone = geometry.cone, cube = geometry.cube;
    function shape(geo, mat, s, offset, y, w, h, d, roll = 0, yaw = 0, color = null) {
        const p = at(s,offset);
        marker.position.set(p.x, y, p.z); marker.rotation.set(0, -p.angle + yaw, roll, 'YXZ');
        marker.scale.set(w,h,d);marker.updateMatrix();
        const key=geo.id+':'+mat.id;
        if(!sets.has(key))sets.set(key,{geo,mat,list:[]});
        sets.get(key).list.push([marker.matrix.clone(),color]);
    }
    const box = (...args)=>shape(cube,...args);
    const tunnel = (s)=>routes.tunnelAt(level,s);
    for (let s = start; s < start + 100; s += 5) {
        const inside = tunnel(s);
        const bend = routes.roadAt(level,s).curve;
        // Amber chevrons sit on the outside of the curve and face approaching cars.
        if (s % 20 === 10 && Math.abs(bend) > .31) {
            const direction = Math.sign(bend);
            box(black,s,-direction*7.84,1.55,1.28,1.14,.14);
            for (const dy of [-1,1]) for (const x of [-.31,.21]) {
                box(lights[3],s-.09,-direction*7.84+x,1.55+dy*.2,.63,.135,.087,-direction*dy*.77);
            }
        }
        for (let i=0; i<2; i++) {
            const sign = i ? 1 : -1;
            const edge = lights[i];
            box(black,s+2.5,sign*8.08,.3,.65,.62,5.16);
            box(steel,s+2.5,sign*8.01,.65,.52,.09,5.16);
            box(edge,s+2.5,sign*7.745,.45,.053,.102,5.14);
            box(edge,s+2.5,sign*7.686,.1,.11,.055,4.85);
            box(black,s,sign*7.83,.71,.28,.57,.29);
            box(s%20===0 ? lights[3] : edge,s,sign*7.81,.927,.23,.071,.22);
            if (s % 10 === 0) {
                box(mist,s+.5,sign*33,-2.4,58,.3,10.5);
                box(black,s,sign*8.47,-2,2.2,3.8,10.45);
            }
            if (!inside && s%20 === 0) {
                box(steel,s,sign*8.62,3.27,.117,6.72,.17);
                box(edge,s,sign*8.53,4.2,.04,4.25,.18);
                box(steel,s,sign*7.88,6.8,1.83,.152,.213,-sign*.35);
                box(edge,s,sign*6.93,7.08,1.07,.154,.293);
                box(lights[4],s,sign*6.93,7.14,.9,.051,.25);
            }
        }
        if (inside) {
            // Continuous segmented shell with open ends, inset strips and ribs.
            const entrance = !tunnel(s-5);
            const lit = entrance || s % 15 === 0;
            if (entrance) {
                for(const side of [-1,1]) box(lights[0],s-2.62,side*8.39,2.55,.5,5.09,.3);
            }
            for (const side of [-1,1]) {
                box(black,s,side*8.43,2.48,.5,5.25,5.24);
                box(lights[side < 0 ? 0 : 1],s,side*8.14,1.9,.038,.087,5.24);
                if (lit) box(lights[2],s,side*8.081,2.55,.145,5.09,.32);
            }
            for(let j=-4;j<=4;j++){
                const a = j*Math.PI/9, dx=Math.sin(a), dy=Math.cos(a);
                box(black,s,8.37*dx,5+8.37*dy,3.04,.6,5.24,-a);
                if(entrance) box(lights[0],s-2.62,8.35*dx,5+8.35*dy,2.98,.54,.3,-a);
                if(lit) box(lights[2],s,8*dx,5+8*dy,2.84,.132,.33,-a);
                if(Math.abs(j)===1) box(lights[4],s,8.01*dx,5+8.01*dy,.31,.1,4.16,-a);
            }
        }
        if (!inside && s%20 === 0) {
            for (const sign of [-1,1]) {
                const glow = sign<0?lights[0]:lights[1];
                if (sector===0) {
                    for (let j=0;j<3;j++) {
                        const width=9+rng()*10, depth=9+rng()*10;
                        const x=sign*(19+j*19+rng()*4);
                        const height=9+rng()*(24+j*19);
                        const mat=town[Math.floor(rng()*town.length)];
                        box(mat,s,x,height/2-3,width,height,depth);
                        if (j === 0 && s % 60 === 20) {
                            // Vertical neon edges on the front of the nearest towers.
                            const near = x - sign * (width * .5 - 1.04);
                            box(black,s-depth*.5,near,height*.41,1.42,height*.72,.76);
                            for (let band = -1; band <= 1; band++) {
                                box(glow,s-depth*.5-.4,near+band*.37,height*.41,.13,height*(.56+.09*band),.08);
                            }
                        }
                        if(rng()>.4) {
                            box(mat,s,x,height-2,width*.58,5,depth*.66);
                            box(glow,s,x,height+.52,width*.56,.087,depth*.67);
                            box(steel,s,x,height+2,.16,4,.16);
                            box(lights[5],s,x,height+4,.31,.29,.31);
                        }
                        if(j===0) {
                            const face=x-sign*width*.503;
                            box(glow,s,face,height*.45,.13,height*.85,.19);
                            box(black,s,face,3.1,.6,6.23,depth+.1);
                            for(let band=0;band<3;band++)box(glow,s,face-sign*.39,3.5+band*.46,.09,.098,depth);
                        }
                    }
                } else if (sector===1) {
                    const y= 1+Math.floor(rng()*4);
                    for(let j=0;j<y;j++) {
                        box(steel,s+4,sign*14,1.39+j*2.97,6,2.83,13,0,0,
                            [0xff385b,0x28a6d1,0x5967ed,0xff9b24][Math.floor(rng()*4)]);
                        for(let k=0;k<12;k++)box(black,s-2+k*1.08,sign*10.96,1.39+j*2.97,.08,2.77,.14);
                    }
                    if(s%60===0){
                        for(const rel of [-6,6]){
                            box(steel,s+rel,sign*23,10.25,1,21,1);
                            box(lights[3],s+rel,sign*22.44,10.25,.13,21.5,.25);
                        }
                        box(steel,s,sign*23,19,2,1.8,22);
                        box(glow,s,sign*23,20.1,2.2,.33,22);
                        box(steel,s,sign*23,24,1.4,11,1.5);
                        box(steel,s,sign*21,21,32,1.3,1.35,-sign*.18);
                        box(lights[3],s,sign*21,21.8,32,.18,1.41,-sign*.18);
                        for (const d of [-1,1]) {
                            box(steel,s+d*.48,sign*15.05,26.27,.1,17,.1,-sign*1.19);
                            box(steel,s+d*.48,sign*8.7,15.86,.096,14.36,.096);
                        }
                        box(lights[3],s,sign*23,29.5,.59,.37,.7);
                        box(lights[3],s,sign*8.7,8.68,.85,.61,1.44);
                    }
                } else {
                    const height=33+rng()*40, mx=sign*(57+rng()*33), radius=32+rng()*12;
                    const yaw = rng()*Math.PI;
                    shape(cone,black,s,mx,height/2-6,radius,height,39,0,yaw);
                    shape(cone,assets.snow,s,mx,height*.85-6,radius*.329,height*.312,12.8,0,yaw);
                    for(let n=0;n<8;n++) {
                        const x=sign*(12+rng()*27), y=5+rng()*11, z=s+rng()*19;
                        box(black,z,x,y*.19-1,.38,y*.54+2,.38);
                        for(let tier=0;tier<3;tier++) {
                            const w=y*(.227-tier*.048);
                            shape(cone,black,z,x,y*(.36+tier*.222),w,y*.54,w);
                            if(tier===2)shape(cone,assets.snow,z,x,y*.967,w*.44,y*.23,w*.44);
                        }
                    }
                }
                if(s%60===0 && sign === (s%120===0?-1:1)){
                    const index = Math.floor(rng()*3);
                    box(steel,s,sign*10,3,.175,7,.18);
                    shape(geometry.sign,signs[index],s,sign*10,6.1,6.82,1.71,1,0,-sign*.4);
                }
            }
        }
    }
    const gate = (s,mat,width)=>{
        for(const sign of [-1,1]){
            box(black,s,sign*8.08,4.1,.59,8.2,.74);
            box(lights[2],s,sign*8.08,4.1,.17,8.2,.81);
        }
        box(black,s,0,8.19,16.7,.75,.87);
        box(lights[0],s,0,7.76,16.3,.15,.94);
        shape(geometry.sign,mat,s-.49,0,8.6,width,width*.25,1);
    };
    if (start<=level.length && level.length<start+100) gate(level.length,signs[4],10);
    if(start>=0 && start%300===0 && !tunnel(start+60) && start + 100 < level.length) gate(start+60,signs[3],7.9);
    for(const { geo,mat,list } of sets.values()) {
        const mesh = new T.InstancedMesh(geo,mat,list.length);
        list.forEach(([matrix, color],i)=>{
            mesh.setMatrixAt(i,matrix);
            if (color != null) mesh.setColorAt(i,new T.Color(color));
        });
        if (mat === mist) mesh.layers.set(1);
        mesh.frustumCulled = false;
        group.add(mesh);
    }
    return group;
}

export function disposeGroup(group) {
    const materials = new Set(), geometry = new Set(), textures = new Set();
    group.traverse(obj=>{
        if (!obj.isMesh && !obj.isPoints) return;
        if (obj.isInstancedMesh) obj.dispose();
        geometry.add(obj.geometry);
        materials.add(obj.material);
        if (obj.material.map) textures.add(obj.material.map);
    });
    for (const resource of [...materials,...geometry,...textures]) resource.dispose();
    group.removeFromParent();
}

export function createCourse(world, level, routes, surface) {
    const at = course(level), rng=routes.rng(52767+level.id);
    const { accent, light } = routes.sectors[level.sector];
    const glow = (color,value)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(value)});
    const names = [['NIGHT','電光都市','SPEED'],['DOCK 04','海  港','TRANSIT'],['ALPINE','雪  線','NORTH']][level.sector];
    const assets = {
        steel:new T.MeshPhongMaterial({ color:0x606594, specular:0x8c9cf4, shininess:29 }),
        black:new T.MeshPhongMaterial({ color:0x161733, specular:0x525485, shininess:44 }),
        mist:new T.MeshBasicMaterial({ color:0x0b0b23 }),
        snow:new T.MeshPhongMaterial({ color:0xabd6ff, flatShading:true }),
        lights:[glow(accent,2.55),glow(light,2.56),glow(level.sector===2?0xcf44ff:light,3.05),glow(0xff8826,2.6),glow(0xe4fcff,2.8),glow(0xff235b,2.8)],
        town:[accent,light,'#ff69b4','#428bff'].map(c=>new T.MeshBasicMaterial({ map:facades(rng,c) })),
        signs:[...names.map((name,i)=>billboard(name,i%2?light:accent)),
            billboard('AURORA',light,'0'+level.id),billboard('FINISH','#ffa340')],
        geometry:{cube:new T.BoxGeometry(),cone:new T.ConeGeometry(1,1,7).toNonIndexed(),sign:new T.PlaneGeometry()}
    };
    assets.geometry.cone.computeVertexNormals();
    const ground = roadRibbon(at,-40, level.length+380,surface);
    ground.layers.set(1);
    const district = new T.Group();
    world.add(district,ground);
    const chunks = new Map();
    function update(distance) {
        const first = Math.floor((distance-14)/100)*100;
        for (const [s,part] of chunks) if (s<first || s>first+400) {
            part.removeFromParent(); part.traverse(m=>{ if(m.isInstancedMesh)m.dispose(); });
            chunks.delete(s);
        }
        for (let s=first;s<=first+400;s+=100) {
            if (!chunks.has(s)) {
                const part=scenery(at,level,s,assets,routes);
                chunks.set(s,part); district.add(part);
            }
            chunks.get(s).visible = s < distance+285;
        }
    }
    function dispose() {
        for(const part of chunks.values())part.traverse(m=>{ if(m.isInstancedMesh)m.dispose(); });
        for(const m of [assets.steel,assets.black,assets.snow,assets.mist,...assets.signs,...assets.lights,...assets.town]) {
            m.map?.dispose(); m.dispose();
        }
        for (const g of Object.values(assets.geometry))g.dispose();
        ground.geometry.dispose(); ground.removeFromParent(); district.removeFromParent();
    }
    return { at, update, dispose };
}
