import '../drift/engine.js';
import { Texture, Vector3 } from '../vendor/three-r186/build/three.module.js';
import { follow } from '../drift/night.js';
import { buildCoupe } from '../drift/coupe.js';
import { asphaltGeometry, randomSource } from '../drift/circuit.js';
import { makeWake } from '../drift/surface.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
function fixture(){let balance=0,calls=0;const ctx=new Proxy({}, {get(o,k){if(k in o)return o[k];return (...args)=>{calls++;for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),String(k));if(k==='save')balance++;if(k==='restore')balance--;if(String(k).startsWith('create'))return {addColorStop(){}};if(k==='measureText')return {width:30};};},set(o,k,v){o[k]=v;return true;}});class Canvas{constructor(w=1000,h=760){this.width=w;this.height=h;}getContext(){return ctx;}}const scope=vm.createContext({OffscreenCanvas:Canvas,performance:{now:()=>0}});for(const f of ['engine','renderer'])vm.runInContext(readFileSync(new URL('../drift/'+f+'.js',import.meta.url),'utf8'),scope);return {scope,canvas:new Canvas(),balance:()=>balance,calls:()=>calls};}
test('every track renders in dark/light and reduced motion without mutating game',()=>{const h=fixture(),r=new h.scope.NeonDriftRenderer.Renderer(h.canvas);for(let i=0;i<3;i++){const g=new h.scope.NeonDrift.Game(i);for(const theme of ['dark','light'])for(const reducedMotion of [true,false]){const before=JSON.stringify(g);r.render(g,{theme,reducedMotion});assert.equal(JSON.stringify(g),before);}}assert.equal(h.balance(),0);assert.ok(h.calls()>100);r.destroy();});
test('chase camera zooms in on the car, reduced motion shows the whole track, and race events drive arcade FX',()=>{
    const ops=[];let balance=0;const ctx=new Proxy({}, {get(o,k){if(k in o)return o[k];return (...args)=>{for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),String(k));ops.push([k,...args]);if(k==='save')balance++;if(k==='restore')balance--;if(String(k).startsWith('create'))return {addColorStop(){}};};},set(o,k,v){o[k]=v;return true;}});
    class Canvas{constructor(w=1000,h=760){this.width=w;this.height=h;}getContext(){return ctx;}}
    let wall=0;const scope=vm.createContext({OffscreenCanvas:Canvas,performance:{now:()=>wall}});
    for(const f of ['../arcade-fx.js','../drift/engine.js','../drift/renderer.js'])vm.runInContext(readFileSync(new URL(f,import.meta.url),'utf8'),scope);
    const r=new scope.NeonDriftRenderer.Renderer(new Canvas()),g=new scope.NeonDrift.Game(0);g.start();
    r.render(g,{});const zoomed=ops.filter(o=>o[0]==='setTransform').map(o=>o[1]);assert.ok(zoomed.some(v=>v>1.5),'camera is zoomed');
    assert.ok(r.cache.width===2000,'world cache is drawn at 2x');
    ops.length=0;r.render(g,{reducedMotion:true});assert.ok(ops.filter(o=>o[0]==='setTransform').every(o=>o[1]<=1.0001),'reduced motion keeps the full view');r.render(g,{});
    r.event({type:'collision',damage:16,x:g.car.x,y:g.car.y},g);assert.equal(r.timeScale(),0);assert.ok(r.busy);
    r.event({type:'lap',laps:1,lapTime:21.5,best:true},g);assert.equal(r.screenFx.stats().banner,'BEST LAP');
    r.event({type:'explosion',x:500,y:300},g);
    for(let i=0;i<60;i++){wall+=50;r.render(g,{});}
    assert.equal(r.timeScale(),1);assert.equal(r.busy,false);assert.equal(balance,0);
});

test('3D road edges match the engine centerline and close without a position or UV gap', () => {
    for (const track of globalThis.NeonDrift.TRACKS) {
        const mesh = asphaltGeometry(track);
        const {position,uv} = mesh.attributes, n = track.points.length;
        assert.equal(position.count,(n+1)*2);
        assert.equal(mesh.index.count,n*6);
        for (let i=0;i<=n;i++) {
            const k=i*2, p=track.points[i%n];
            const a=new Vector3().fromBufferAttribute(position,k);
            const b=new Vector3().fromBufferAttribute(position,k+1);
            assert.ok(Math.abs(a.distanceTo(b)-track.width-3)<.001);
            assert.ok(a.lerp(b,.5).distanceTo(new Vector3(p.x,0,p.y)) < .001);
            assert.ok(Math.abs(uv.getY(k) - (track.segments[i]?.start ?? track.length))<.001);
            if (i) assert.ok(uv.getY(k)>uv.getY(k-2));
        }
        mesh.dispose();
    }
});

test('chase camera takes the shortest path across the angle seam and remains stable while sliding', () => {
    const a=Math.PI-.02, car={angle:-a,slip:0};
    const heading=follow(car,-a,a,1/60);
    assert.ok(heading>a && heading<a+.04);
    assert.equal(follow(car,-a,a,0),a);
    assert.ok(Math.abs(follow({angle:.5,slip:.5},0,null,0))<.1);
});

test('all three 3D cars align to the simulation and update without changing race state', () => {
    const map=new Texture();
    for (const i of [0,1,2]) {
        const g=new NeonDrift.Game(i).start();
        const {root,update}=buildCoupe(i,map,{plate:map,halo:map});
        for (const input of [{},{steer:1,drift:true},{}]) {
            for (let j=0;j<22;j++) g.update(1/60,input);
            const snapshot=JSON.stringify(g);
            update(g,1/60,false);
            root.updateMatrixWorld();
            assert.equal(JSON.stringify(g),snapshot);
            assert.deepEqual(root.position.toArray(),[g.car.x,0,g.car.y]);
            const front=new Vector3(0,0,-1).applyQuaternion(root.quaternion);
            assert.ok(front.distanceTo(new Vector3(Math.cos(g.car.angle),0,Math.sin(g.car.angle)))<1e-6);
            root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
        }
    }
});

test('tyre trails use bounded, separate strips that break between drifts and clear on reset', () => {
    const wake=makeWake(new Texture(),randomSource(400));
    const g={time:0,state:'running',drifting:true,car:{x:0,y:0,angle:0}};
    const draw=()=>{g.time+=.012; g.car.x+=2; wake.update(g,false);};
    const buffers=wake.root.children.map(o=>o.geometry);
    wake.reset();
    draw();draw();
    const [left,right]=buffers;
    assert.equal(left.drawRange.count,6);
    assert.equal(right.drawRange.count,6);
    assert.ok(left.attributes.position.getZ(0)<0 && right.attributes.position.getZ(0)>0);
    g.drifting=false;draw();g.drifting=true;draw();
    assert.equal(left.drawRange.count,6);
    for (let i=0;i<300;i++) draw();
    for (const b of buffers) {
        assert.ok(b.drawRange.count>0 && b.drawRange.count<=b.attributes.position.count);
        assert.ok(b.attributes.position.array.every(Number.isFinite));
    }
    wake.update(g,true);
    assert.ok(buffers.every(b=>b.drawRange.count===0));
    draw();draw();wake.reset();
    assert.ok(buffers.every(b=>b.drawRange.count===0));
});
