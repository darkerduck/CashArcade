import * as T from '../vendor/three-r186/build/three.module.js';
import { studio, horizon, effects } from '../aurora/optics.js?v=1';
import { buildCircuit, randomSource } from './circuit.js?v=1';
import { buildCoupe } from './coupe.js?v=1';
import { makeMaps, makeWake, wetRoad } from './surface.js?v=1';

const { clamp, lerp, smoothstep } = T.MathUtils;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Keep a stable view down the exit while the chassis swings across it.
// Integration follows a wrapped angle, including over the -PI/PI seam.
export function follow(car, roadAngle, previous, dt) {
    // At the barrier, the velocity may bounce or reverse for one physics
    // step. Keep the camera behind the car during that transient.
    const slip = clamp(car.slip,-.86,.86);
    const travel = car.angle - slip;
    const bend = clamp(wrap(roadAngle-travel),-.85,.85);
    const target = travel + bend*.42 + slip*.16;
    return previous == null ? target : previous + wrap(target-previous)*(1-Math.exp(-dt*11));
}
export function createNight(canvas, api, side) {
    const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
    if (!context) return null;
    const gl=new T.WebGLRenderer({canvas,context});
    let failed=false;
    gl.debug.onShaderError=(ctx,program,vs,fs)=>{
        failed=true;
        console.error('Drift shader',ctx.getProgramInfoLog(program),ctx.getShaderInfoLog(vs),ctx.getShaderInfoLog(fs));
    };
    const scene=new T.Scene(), random=randomSource(84322);
    const sky=horizon(), pipeline=effects(gl), env=studio(), maps=makeMaps(random);
    const surface=wetRoad(pipeline.reflection,maps.noise), u=surface.uniforms;
    const cam=new T.PerspectiveCamera(55,1.7,.5,2800),mirror=cam.clone();
    cam.layers.enable(1);
    scene.add(sky.quad,new T.HemisphereLight(0xd6e2ff,0x663cb2,1.36));
    scene.fog=new T.FogExp2(0x360e75,.00214);
    function light(color,intensity,x,y,z){
        const l=new T.DirectionalLight(color,intensity);
        l.position.set(x,y,z);scene.add(l);
    }
    light(0xb6caff,1.62,8,11,-5);
    light(0xff5dae,1.39,-9,4,7);
    const blue=new T.PointLight(0x19deff,430,51);
    const pink=new T.PointLight(0xff1f86,460,57);
    scene.add(blue,pink);
    const cars=[0,1,2].map(i=>buildCoupe(i,env,maps)),wake=makeWake(maps.halo,random);
    scene.add(...cars.map(v=>v.root),wake.root);
    const dir=new T.Vector3(),aim=new T.Vector3(),highlight=new T.Vector3();
    let circuit, track, yaw=null, power=0,lastTime=-1,strain=0,quality=1;
    const environment={level:{sector:0},time:0,inTunnel:false,speed:0};

    function reset(){
        yaw=null;lastTime=-1;power=0;wake.reset();
    }
    function select(g) {
        reset();circuit?.dispose();track=g.track;
        const half=track.width/2;
        circuit=buildCircuit(track,g.trackIndex,api,[side(track.points,-half),side(track.points,half)],surface);
        scene.add(circuit.root);
        environment.level.sector=g.trackIndex;
        u.lengthM.value=track.length;
        u.right.value.set(track.color);
        u.left.value.set([0xff237f,0x38f8f4,0xf13c84][g.trackIndex]);
        scene.fog.color.set([0x431375,0x612468,0x322d75][g.trackIndex]);
        u.horizon.value.copy(scene.fog.color);
    }

    function camera(g, low, map, dt, shake, aspect) {
        const c=g.car;
        const preview=g.state==='ready';
        const narrow=clamp((1.63-aspect)*1.36,0,1);
        const intro=low?0:preview?1:1-smoothstep(g.time,0,.74);
        const ahead=api.pointAt(g.progress+52/track.length,track);
        // Road steering hint only biases the view, never the car.
        yaw=follow(c,ahead.angle,yaw,dt);
        const heading=yaw-intro*.53;
        const x=Math.cos(heading),z=Math.sin(heading);
        const back=lerp(58+8*narrow,40+10*narrow,intro);
        const up=lerp(33.5+2*narrow,14.4+3*narrow,intro);
        const forward=lerp(38,9,intro);
        const lookSide=-intro*(14-9*narrow);
        cam.position.set(c.x-x*back,up,c.y-z*back);
        aim.set(c.x+x*forward-z*lookSide,-.9,c.y+z*forward+x*lookSide);
        cam.fov=lerp(55+narrow*15+power*6.7,48+13*narrow,intro);
        scene.fog.density=.00189;
        if(map) {
            // An almost top-down perspective includes the entire circuit.
            const h=Math.max(845,1050/aspect);
            cam.position.set(500,h,380+h*.225);
            aim.set(500,0,380);
            scene.fog.density=0;
            cam.fov=51;
        }
        cam.lookAt(aim);
        const roll=map?0:clamp(-c.yaw*.013,-.041,.041);
        cam.rotateZ(roll);
        const shift=low?0:1;
        cam.near=lerp(26,9,intro);
        cam.setViewOffset(aspect*760,760,-shake.x*shift,-shake.y*shift,aspect*760,760);
        cam.updateMatrixWorld();
        cam.getWorldDirection(dir);
        mirror.position.copy(cam.position);mirror.position.y*=-1;dir.y*=-1;
        mirror.lookAt(aim.copy(mirror.position).add(dir));
        mirror.rotateZ(-roll);
        mirror.projectionMatrix.copy(cam.projectionMatrix);
        mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
        mirror.updateMatrixWorld();
        u.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    }

    function draw(g,{real,low,overview,shake}) {
        if(g.track!==track)select(g);
        if(g.time<lastTime)reset();
        const dt=lastTime<0?0:clamp(g.time-lastTime,0,.1);
        lastTime=g.time;
        const c=g.car, index=g.trackIndex;
        const map=low||overview;
        const w=canvas.clientWidth||960,h=canvas.clientHeight||540;
        if(real>0 && g.state==='running') {
            strain=clamp(strain+(real>.029?1:real<.02?-.24:0),0,60);
            if(strain>46)quality=.63;
            else if(strain>22 && quality===1)quality=.8;
            else if(strain<2)quality=1;
        }
        const ratio=Math.min(1.9,Math.max(1.39,window.devicePixelRatio||1),1680/w,1080/h)*quality;
        pipeline.resize(Math.max(2,Math.round(w*ratio)),Math.max(2,Math.round(h*ratio)));
        power=low?0:lerp(power,Number(g.boost>0&&!g._holdingDrift),1-Math.exp(-dt*11));
        camera(g,low,map,dt,shake,w/h);
        cars.forEach(({root,update},i)=>{
            const racer=i===0?g:g.rivals[i-1];
            root.visible=!!racer&&racer.health>0;
            if(!root.visible)return;
            update(racer,dt,low);
            if(i>0 && !map) {
                // Racers are non-blocking. Do not let a lapped car obscure the
                // driver, even when both occupy the same part of the road.
                const dx=racer.car.x-c.x,dz=racer.car.y-c.y;
                const along=dx*Math.cos(yaw)+dz*Math.sin(yaw);
                const across=-dx*Math.sin(yaw)+dz*Math.cos(yaw);
                if(along<23 && Math.abs(across)<13.8 && along>-80)root.visible=false;
            }
        });
        wake.update(g,low);
        const fx=Math.cos(c.angle),fz=Math.sin(c.angle);
        blue.position.set(c.x+fz*14,11,c.y-fx*14);
        pink.position.set(c.x-fz*14,11,c.y+fx*14);
        pink.intensity=g.drifting?750:330;
        u.car.value.set(c.x,c.y,fx,fz);u.power.value=power;u.overview.value=map;
        environment.time=g.time;environment.speed=c.speed*.18;
        environment.inTunnel=index===2||map;
        sky.update(mirror,environment,low?0:g.time);
        gl.setRenderTarget(pipeline.reflection);gl.render(scene,mirror);
        sky.update(cam,environment,low?0:g.time);
        pipeline.draw(scene,cam,environment,map,power);
        if(failed)throw new Error('3D renderer unavailable');
    }
    function project(car,y=11) {
        highlight.set(car.x,y,car.y).project(cam);
        return {x:(highlight.x+1)*.5,y:(1-highlight.y)*.5,visible:Math.abs(highlight.z)<1};
    }
    function dispose(){
        circuit?.dispose();pipeline.dispose();env.dispose();surface.dispose();
        for(const m of Object.values(maps))m.dispose();
        const materials=new Set();
        scene.traverse(obj=>{
            if(obj.geometry)obj.geometry.dispose();
            if(obj.material)materials.add(obj.material);
        });
        for(const m of materials)m.dispose();
        gl.dispose();
    }
    return {draw,project,reset,dispose};
}
