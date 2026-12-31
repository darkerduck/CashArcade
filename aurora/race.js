import * as T from '../vendor/three-r186/build/three.module.js';
import { createCourse, disposeGroup } from './course.js?v=1';
import { createVehicle, place } from './vehicles.js?v=1';
import { asphalt, effects, horizon, studio, texture } from './optics.js?v=1';

const mix = T.MathUtils.lerp;
function assets(random) {
    const plate = texture(192,64,ctx=>{
        ctx.fillStyle='#10132e';ctx.fillRect(0,0,192,64);
        ctx.font='bold 38px Arial';ctx.textAlign='center';ctx.fillStyle='#c6eeff';ctx.fillText('AURORA',96,46);
    });
    const halo = texture(128,128,ctx=>{
        const g=ctx.createRadialGradient(64,64,0,64,64,64);
        g.addColorStop(0,'white');g.addColorStop(.47,'#fffd');g.addColorStop(1,'#fff0');
        ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
    const noise = texture(256,256,ctx=>{
        const image=ctx.createImageData(256,256);
        for(let i=0;i<image.data.length;i+=4){
            for(let j=0;j<3;j++)image.data[i+j]=random()*255;
            image.data[i+3]=255;
        }
        ctx.putImageData(image,0,0);
    });
    noise.colorSpace=T.NoColorSpace;noise.wrapS=noise.wrapT=T.RepeatWrapping;
    return { plate, halo, noise };
}

// Hit objects stay in the simulation for scoring. Once their body overlaps the
// driver, clip them out of both cameras so a trailer cannot hide the next turn.
export function visibleTraffic(obj, game) {
    const gap = obj.z - game.distance;
    if (obj.collected || gap < -6 || gap > 270) return false;
    if (!obj.collided && !obj.passed) return true;
    const truck = obj.type === 'truck';
    const clearance = truck ? 2.18 : obj.type === 'barrier' ? 2.28 : 1.86;
    return Math.abs(obj.x - game.x) >= clearance || gap > (truck ? 5.9 : obj.type === 'barrier' ? 2.7 : 3.9);
}

export function createRace(canvas, routes) {
    const context = canvas.getContext('webgl2', { antialias:false, alpha:false, powerPreference:'high-performance' });
    if (!context) return null;
    const gl = new T.WebGLRenderer({canvas, context});
    let broken = false;
    gl.debug.onShaderError = (context, program, vert, frag) => {
        broken = true;
        console.error('Aurora shader:', context.getProgramInfoLog(program),context.getShaderInfoLog(vert),context.getShaderInfoLog(frag));
    };
    const world = new T.Scene(), sky = horizon(), env = studio(), textures = assets(routes.rng(8422));
    const pipeline = effects(gl);
    const floor = asphalt(pipeline.reflection, textures.noise), uniforms = floor.uniforms;
    const camera = new T.PerspectiveCamera(56,1.6,.11,430), mirror = camera.clone();
    camera.layers.enable(1);
    world.fog = new T.FogExp2(0x582883,.0096);
    world.add(sky.quad,new T.HemisphereLight(0xe2dcff,0x574487,1.36));
    place(world,new T.DirectionalLight(0xa2cfff,1.7),-5,8,4);
    place(world,new T.DirectionalLight(0xf49aff,1.32),6,4,-4);
    const rim = place(world,new T.PointLight(0x00dcff,12,9,2),0,3,0);
    const tail = place(world,new T.PointLight(0xff2658,2.8,5,2),0,2,0);
    const overhead = place(world, new T.PointLight(0xecdbff, 0, 8, 2), 0, 4, 0);
    const player = createVehicle('player',0,env,textures), pool = new Map();
    world.add(player.root);
    const tunnelFog = new T.Color(0x532589);
    const aim = new T.Vector3(), forward = new T.Vector3();
    let circuit, route, previousTime=0, boost=0, high=0, strain=0, quality=1;
    function setRoute(level) {
        circuit?.dispose();
        route=level;
        circuit=createCourse(world,level,routes,floor);
        const sector=routes.sectors[level.sector];
        uniforms.leftLight.value.set(sector.accent);uniforms.rightLight.value.set(sector.light);
    }
    function traffic(game, reduced) {
        for(const group of pool.values()) for(const v of group) v.root.visible=false;
        for(const obj of game.objects) {
            if (!visibleTraffic(obj, game)) continue;
            const key=obj.type+'/'+(obj.color||0);
            if(!pool.has(key)) pool.set(key,[]);
            const group=pool.get(key);
            let v=group.find(item=>!item.root.visible);
            if(!v) {
                v=createVehicle(obj.type,obj.color??0,env,textures);
                world.add(v.root); group.push(v);
            }
            const p=circuit.at(obj.z,obj.x);
            v.root.visible=true;v.root.position.set(p.x,0,p.z);
            const steer=obj.px===undefined?0:T.MathUtils.clamp((obj.x-obj.px)*3.5,-.22,.22);
            v.root.rotation.y=-p.angle-steer;
            v.update(obj,game.time,reduced);
        }
    }
    function frameCamera(game, at, preview, reduced, upper, dt, shake) {
        const intro = reduced ? 0 : preview ? 1 : 1-T.MathUtils.smoothstep(game.time,0,.88);
        high = reduced || preview || !dt ? Number(upper) : mix(high,Number(upper),1-Math.exp(-dt*8));
        boost = reduced ? 0 : mix(boost,Number(game.boosting),1-Math.exp(-dt*6.5));
        const narrow = T.MathUtils.clamp((1.56-camera.aspect)*1.54,0,1);
        const turn = reduced ? 0 : game.lateral;
        const back = mix(6.85 + high*2.32 + narrow*1.21, 5.09+narrow*.73,intro);
        const height = mix(2.96+high*1.47,1.36,intro);
        const side = game.x*(1-.102*(1-narrow)) - turn*.035 + intro*2.35;
        const eye=at(game.distance-back,side);
        const look=at(game.distance+19,game.x*.84 + turn*.155 - intro*6.8);
        camera.position.set(eye.x,height,eye.z);
        aim.set(look.x,mix(-.45-high*1.3,.71,intro),look.z);
        camera.fov=mix(53+narrow*13+boost*7+high*1.3,43+narrow*14,intro);
        camera.lookAt(aim);
        camera.rotateZ(-turn*.0026);
        const w=camera.aspect*450;
        camera.setViewOffset(w,450,-shake.x,-shake.y,w,450);
        camera.updateMatrixWorld();

        camera.getWorldDirection(forward);
        mirror.position.copy(camera.position); mirror.position.y*=-1;
        forward.y*=-1;
        mirror.lookAt(aim.copy(mirror.position).add(forward));
        mirror.rotateZ(turn*.0026);
        mirror.projectionMatrix.copy(camera.projectionMatrix);
        mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        mirror.updateMatrixWorld();
        uniforms.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    }
    function draw(game, { preview, reduced, upper, shake, dt }) {
        if(route !== game.level) setRoute(game.level);
        if(game.time < previousTime || preview) { boost=0; high=Number(upper); }
        previousTime=game.time;
        if(!preview && dt>0) {
            strain=T.MathUtils.clamp(strain+(dt>.029 ? 1 : dt<.019 ? -.45 : 0),0,45);
            if(strain>=42)quality=.65; else if(strain>=21 && quality===1)quality=.82;
            else if(strain<3)quality=1;
        }
        const width=canvas.clientWidth || 720, height=canvas.clientHeight || 450;
        const ratio=Math.min(1.9,Math.max(1.45,window.devicePixelRatio||1),1680/width,1080/height)*quality;
        pipeline.resize(Math.max(2,Math.round(width*ratio)),Math.max(2,Math.round(height*ratio)));
        const at=circuit.at;
        circuit.update(game.distance);
        const p=at(game.distance,game.x);
        player.root.position.set(p.x,0,p.z);
        player.root.rotation.y=-p.angle-Math.atan2(game.lateral,Math.max(27,game.speed));
        player.update(game,game.time,reduced);
        traffic(game,reduced);
        const light=at(game.distance+1,game.x-2.2);
        rim.position.set(light.x,1.68,light.z);
        const tailPos=at(game.distance-3,game.x+.86);
        tail.position.set(tailPos.x,1.1,tailPos.z);
        tail.intensity=game.braking?7:game.boosting?9:2.8;
        tail.color.set(game.boosting?0x15cfff:0xff2658);
        // The visible light sweeps along the same 15 m ribs and 20 m street
        // lamps as the scenery. Crossfade the fog at each tunnel portal.
        const s = game.distance;
        let shelter = 0;
        for (const [begin, end] of route.tunnels) {
            shelter = Math.max(shelter, T.MathUtils.smoothstep(Math.min(s - begin, end - s), -12, 17));
        }
        const spacing = game.inTunnel ? 15 : 20;
        const lamp = Math.round(s / spacing) * spacing;
        const pLight = at(lamp, game.inTunnel ? 0 : Math.sign(game.x) * Math.min(5, Math.abs(game.x)));
        overhead.position.set(pLight.x, 4.45, pLight.z);
        overhead.color.copy(uniforms.leftLight.value).lerp(uniforms.rightLight.value, .5 + shelter * .4);
        overhead.intensity = reduced ? 0 : (10 + 22 * shelter) * (1 - T.MathUtils.smoothstep(Math.abs(s-lamp),4,7.45));
        world.fog.density = mix(.0087,.014,shelter);
        world.fog.color.set([0x852785,0xbc4b74,0x435cb1][route.sector]).lerp(tunnelFog, shelter);
        uniforms.haze.value.copy(world.fog.color);
        uniforms.car.value.set(game.x,route.length,game.distance);
        uniforms.boost.value=boost; uniforms.brake.value=Number(game.braking);
        camera.aspect=width/height;
        frameCamera(game,at,preview,reduced,upper,dt,shake);
        const time=reduced?0:game.time;
        sky.update(mirror,game,time);
        gl.setRenderTarget(pipeline.reflection);gl.render(world,mirror);
        sky.update(camera,game,time);
        pipeline.draw(world,camera,game,reduced,boost);
        if(broken)throw Error('WebGL shader compilation failed');
    }
    function dispose() {
        circuit?.dispose();floor.dispose();env.dispose();
        for(const t of Object.values(textures))t.dispose();
        disposeGroup(world);pipeline.dispose();gl.dispose();
    }
    return {draw,dispose};
}
