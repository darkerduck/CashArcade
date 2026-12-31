import * as T from '../vendor/three-r186/build/three.module.js';
import { studio, effects } from '../aurora/optics.js?v=1';
import { materials, falcon, drone, armor, ionField, dreadnought, rotor } from './fleet.js?v=1';
import { sector, disposeScene } from './sectors.js?v=1';

const W=540,H=780,D=860;
const pi=Math.PI;
const {clamp}=T.MathUtils;
const xpos=x=>x-W/2, ypos=y=>H/2-y;

// The entire combat plane z=0 always projects to the engine's exact 540:780
// rectangle. Perspective and parallax are left to the world below the ships.
export function battleCamera(dx=0,dy=0) {
    const cam=new T.PerspectiveCamera(360/pi*Math.atan(H/(2*D)), W/H, 10, 2900);
    cam.position.z=D;
    cam.setViewOffset(W,H,-dx,-dy,W,H);
    cam.updateMatrixWorld();
    return cam;
}

const luminous = (color,n=2.6) => new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(n)});
function batch(parent,geo,mat,capacity) {
    const mesh=new T.InstancedMesh(geo,mat,capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.count=0;
    parent.add(mesh);
    const temp=new T.Object3D();
    return {
        mesh,
        put(x,y,z,w,h,d,angle=0,pitch=0,roll=0,tint=null) {
            if(mesh.count>=capacity)return;
            temp.position.set(x,y,z);temp.scale.set(w,h,d);
            temp.rotation.set(pitch,roll,angle,'ZXY');
            temp.updateMatrix();
            mesh.setMatrixAt(mesh.count,temp.matrix);
            if(tint)mesh.setColorAt(mesh.count,tint);
            mesh.count++;
        },
        clear(){mesh.count=0;},
        commit(){
            mesh.instanceMatrix.needsUpdate=true;
            if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
        }
    };
}

function jets(parent) {
    const material=new T.ShaderMaterial({
        vertexShader:`
            varying vec2 loc;
            void main(){loc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
            varying vec2 loc;
            void main(){
                float u=abs(loc.x-.5)*2.;
                float v=loc.y;
                float a=exp(-4.7*u)*pow(v,1.23);
                float core=(1.-smoothstep(.12,.31,u/(v+.03)))*v*v;
                vec3 c=mix(vec3(.037,.15,1.),vec3(.0,.85,1.),v);
                gl_FragColor=vec4(3.2*c*a+vec3(2.,2.9,4.1)*core,1.);
            }`,depthWrite:false,transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide
    });
    const geo=new T.PlaneGeometry(1,1).translate(0,-.5,0);
    const plumes=[];
    for (const s of [0,-1,1]) {
        const mesh=new T.Mesh(geo,material);
        mesh.position.set(s*10,s?-18.85:-21.2,s?3:1);
        mesh.rotation.x=.2;
        mesh.frustumCulled=false;
        parent.add(mesh);plumes.push(mesh);
    }
    return (t,thrust)=>{
        plumes.forEach((m,i)=>m.scale.set(i?13:21,(i?24:37)*thrust*(1+.09*Math.sin(t*37+i*2)),1));
    };
}

export function makeFleet(env) {
    const root=new T.Group(),all=materials(env);
    const player=falcon(all), flame=jets(player);
    const fighters=['scout','fighter','gunship'].map(type=>{
        const source=drone(all,type), groups=source.children.map(m=>batch(root,m.geometry,m.material,55));
        return {type,groups};
    });
    const wings=[-1,1].map(sign=>{
        const body=falcon(all);
        root.add(body);
        return {sign,body,jet:jets(body)};
    });
    root.add(player);
    const boss=new T.Group(), frame=armor(all);
    const cores=[rotor(all),rotor(all,0xff470b)];
    const nodes=Array.from({length:4},()=>frame.clone());
    const covers=Array.from({length:2},()=>new T.Mesh(new T.BoxGeometry(49,5,4),
        new T.MeshPhongMaterial({color:0x695086,emissive:0x250b42})));
    const plating=[1,2,3].map(i=>dreadnought(all,i));
    const field=ionField(all);
    field.position.z=-18;
    boss.add(field,...cores,...nodes,...covers,...plating);root.add(boss);
    const flashMat=luminous(0xffdcb0,3);
    const sparks=batch(root,new T.OctahedronGeometry(1),flashMat,60);
    const wrecks=Array.from({length:5},()=>frame.clone());
    const remains=rotor(all);
    root.add(remains);
    root.add(...wrecks);
    const flash=new T.PointLight(0x39faff,1700,88);
    root.add(flash);
    const light=new T.PointLight(0xff069c,13000,190);
    boss.add(light);
    const tint=new T.Color();
    function update(g,fx,low,ready){
        const p=g.player, t=low?0:ready?fx.time:g.time;
        const lean=low?0:p.lean;
        const launch=ready || low ? 0 : Math.max(0,1-g.time*1.8);
        const thrust=low?1:clamp(1-(p.vy||0)/1120+launch*.85,.62,1.8);
        // Standby uses a close-up of the same craft before takeoff.
        player.visible=g.state!=='lost';
        player.position.set(ready?1:xpos(p.x),ready?20+Math.sin(t*1.8)*7:ypos(p.y),0);
        player.rotation.set(ready?-.72:((thrust-1)*.54-.16),ready?-.31+Math.sin(t*.85)*.10:lean*.87,ready?-.37:-lean*.135,'ZXY');
        player.scale.setScalar(ready?4.62:1.04);
        flame(t,ready ? .86:thrust);
        flash.position.copy(player.position);
        flash.position.z=ready?66:16;
        flash.intensity=ready?6300:low?320:360+fx.muzzle*510;
        wings.forEach(({body,sign,jet},i)=>{
            body.visible=ready||i<g.wings && player.visible;
            if(!body.visible)return;
            body.position.set(ready?sign*176-2:xpos(p.x)+sign*38, ready?sign*77-66+Math.sin(t*2.3+sign)*6:ypos(p.y)-5,ready?-20:-4);
            body.scale.setScalar(ready?1.23:.36);
            body.rotation.set(ready?-.64:-.2,ready?sign*.39:lean*.92,ready?-.35:-lean*.13,'ZXY');
            jet(t,thrust*1.3);
        });
        sparks.clear();
        for(const {groups} of fighters)for(const b of groups)b.clear();
        for(const e of g.enemies) {
            if(e.dead)continue;
            const group=fighters.find(entry=>entry.type===e.type);
            const k=low?1:clamp(.7+e.age*2.3,.7,1);
            const turn=low?0:Math.cos(e.age*1.7)*(e.sway||25)/86;
            const size=k*(e.type==='scout' ? .93:1);
            const hit=(e.flash||0)/.08;
            tint.setRGB(1+hit*2,1+hit*1.6,1+hit*.58);
            for(const b of group.groups)b.put(xpos(e.x),ypos(e.y),0,size,size,size,turn*.23,.19,turn*.55,tint);
            if(hit>.25)sparks.put(xpos(e.x),ypos(e.y),18,6*hit,9*hit,4);
        }
        for(const {groups} of fighters)for(const b of groups)b.commit();
        const b=g.boss;
        boss.visible=!!b&&!b.dead;
        if(boss.visible) {
            // Anchor the raised armor faces, not the hull floor, on their collision circles.
            const plateScale=(D-32)/D;
            boss.position.set(xpos(b.x)*plateScale,ypos(b.y)*plateScale,0);
            boss.scale.set(plateScale,plateScale,1);
            plating.forEach((body,i)=>body.visible=g.level===i+1);
            field.visible=g.level===2 && b.phase==='armor';
            field.rotation.z=t*.53;
            light.position.set(0,0,72);
            light.color.set(b.rage?0xff3316:0xff009e);
            light.intensity=b.phase==='armor'?4900:15900;
            cores.forEach((r,i)=>{
                r.visible=Number(b.rage)===i;
                r.position.z=29;
                r.rotation.z=t*(b.rage?2.74:.96);
                r.scale.setScalar(b.phase==='armor' ? .71:1+Math.sin(t*5)*.055);
            });
            if(b.flash>0)sparks.put(xpos(b.x),ypos(b.y),57,22,24,11);
            covers.forEach((lock,i)=>{
                lock.visible=b.phase==='armor';
                lock.position.set(0,0,53);
                lock.rotation.z=pi/4+i*pi/2;
            });
            nodes.forEach((node,i)=>{
                const n=b.nodes[i];
                node.visible=!!n&&n.hp>0;
                if(!node.visible)return;
                node.position.set(n.offset,-n.dy,13);
                node.rotation.z=.039*Math.sin(t*2+i);
                if(n.flash>0)sparks.put(xpos(b.x+n.offset),ypos(b.y+n.dy),59,16,19,8);
            });
        }
        sparks.commit();
        remains.visible=false;
        for(const [i,plate] of wrecks.entries()){
            const piece=fx.wrecks[i];
            plate.visible=false;
            if(!piece||low)continue;
            const w=piece.core?remains:plate;
            w.visible=true;
            w.position.set(xpos(piece.x),ypos(piece.y),-8-(2.2-piece.life)*128);
            w.rotation.set(piece.angle*1.3,piece.angle*1.8,piece.angle);
            w.scale.setScalar(clamp(piece.life*1.6,.04,1));
        }
    }
    return {root,update};
}

function ordnance(root) {
    const rod=new T.CylinderGeometry(1,1,1,8);
    const star=new T.OctahedronGeometry(1);
    const pulse=batch(root,rod,luminous(0x14cfff,3),180);
    const escort=batch(root,rod,luminous(0xc386ff,3),180);
    const glow=batch(root,star,luminous(0xff1559,2.8),240);
    const center=batch(root,rod,luminous(0xb5ffff,3.5),180);
    const laser=batch(root,rod,luminous(0x018eff,1.88),20);
    const core=batch(root,rod,luminous(0x97ffff,3.7),20);
    const items=batch(root,new T.TorusGeometry(1,.113,5,8),luminous(0xffffff,2.35),12);
    const debris=batch(root,star,luminous(0xff7a2c,2.3),300);
    const types={repair:0xffb506,bomb:0xffb506,spread:0xa935ff,laser:0x23eaff,wing:0x43ebff};
    const colors=new T.Color();
    const all=[pulse,escort,glow,center,laser,core,items,debris];
    return (g,fx,low)=>{
        for(const b of all)b.clear();
        for(const s of g.shots){
            const angle=Math.atan2(-s.vx,-s.vy),x=xpos(s.x),y=ypos(s.y);
            const r=s.wing?1.5:2.11;
            (s.wing?escort:pulse).put(x,y,0,r,16,r,angle);
            center.put(x,y,1,r*.58,13,r*.85,angle);
        }
        for(const b of g.beams){
            const r=b.width*clamp(b.life*7,.15,.5);
            const boss=g.boss;
            let end=0;
            if(boss && !boss.dead && boss.age>=2){
                const x=b.x-boss.x;
                const node=boss.nodes.find(n=>n.hp>0 && Math.abs(x-n.offset)<27+b.width/2);
                if(node)end=boss.y+node.dy;
                else if(Math.abs(x)<40+b.width/2)end=boss.y;
            }
            const y=ypos((b.y+end)/2);
            laser.put(xpos(b.x),y,0,r,b.y-end,r*.45);
            core.put(xpos(b.x),y,r*.5,1.84,b.y-end,1.84);
        }
        for(const b of g.bullets)glow.put(xpos(b.x),ypos(b.y),0,b.r+1,b.r+1,4);
        for(const item of g.items)items.put(xpos(item.x),ypos(item.y),0,19,19,14,
            low?0:item.age*1.9,low?0:.42*Math.sin(item.age*4),0,colors.set(types[item.type]));
        if(!low) for(const p of fx.particles)if(p.debris){
            const r=p.size*p.life/p.max;
            debris.put(xpos(p.x),ypos(p.y),-13,r*.6,r,r*.7,p.angle,p.angle*2,p.angle*1.8);
        }
        for(const b of all)b.commit();
    };
}
export function createBattle(canvas) {
    const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
    if(!context)return null;
    const gl=new T.WebGLRenderer({canvas,context}),pipeline=effects(gl),env=studio();
    let failed=false;
    gl.debug.onShaderError=(ctx,program,vs,fs)=>{
        failed=true;
        console.error('Neon Onslaught',ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));
    };
    const scene=new T.Scene(),cam=battleCamera();
    scene.background=new T.Color(0x080c1e);
    scene.fog=new T.Fog(0x0d1751,981,2010);
    scene.add(new T.HemisphereLight(0xe0f8ff,0xff59ef,1.11));
    for(const [color,power,x,y,z] of [[0xb5e3ff,2.18,-8,7,8],[0xff43bd,1.28,9,-8,3],[0x27dbff,1.09,5,4,-8]]){
        const light=new T.DirectionalLight(color,power);
        light.position.set(x,y,z);scene.add(light);
    }
    const fleet=makeFleet(env);
    scene.add(fleet.root);
    const drawFire=ordnance(scene);
    let current=0,area,last=-1,load=0,quality=1;
    const opts={inTunnel:true,time:0,speed:0};
    function draw(g,fx,offset){
        if(g.level!==current){
            if(area)disposeScene(area.root);
            current=g.level;
            area=sector(g.level);scene.add(area.root);
            scene.fog.color.set([0x0a103c,0x26084b,0x0f1139][current-1]);
        }
        const t=performance.now(),live=g.state==='running'||g.state==='clearing';
        if(live && last>0){
            const dt=t-last;
            load=clamp(load+(dt>29?1:dt<21?-.38:0),0,80);
            if(load>53)quality=.62;
            else if(load>24 && quality===1)quality=.8;
            else if(load<3)quality=1;
        }
        last=live?t:-1;
        const scale=clamp(canvas.clientWidth/W*clamp(window.devicePixelRatio,1.74,2.4),1.24,2)*quality;
        pipeline.resize(Math.round(W*scale),Math.round(H*scale));
        const low=fx.reduced;
        cam.setViewOffset(W,H,-offset.x,-offset.y,W,H);
        area.update(g,low,fx.time);
        fleet.update(g,fx,low,g.state==='ready');
        drawFire(g,fx,low);
        opts.time=g.time;
        pipeline.draw(scene,cam,opts,low,0);
        if(failed)throw new Error('Battle scene shader compilation failed');
    }
    return {draw,dispose(){
        disposeScene(scene);
        env.dispose();pipeline.dispose();gl.dispose();
    }};
}
