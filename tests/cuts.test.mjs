import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {area,rectangle,segment,split,point,contains,distance,meets} from '../cuts/geometry.js';
import {sites,sandbox,blueprint,materials,districts} from '../cuts/sites.js';
import {budget,prepare,preview,Run,simulate,grade,HZ} from '../cuts/engine.js';
import {hints} from '../cuts/tips.js';
import {Lens} from '../cuts/renderer.js';
import {Progress,KEY} from '../cuts/progress.js';
import {profile,notesForStep} from '../cuts/score.js';

const root=new URL('../',import.meta.url);
const text=path=>readFileSync(new URL(path,root),'utf8');
function store(raw=null){
    return {
        getItem(k){assert.equal(k,KEY);return raw;},
        setItem(k,v){assert.equal(k,KEY);raw=v;}
    };
}
const cut=(id,lines)=>prepare(blueprint(sites[id]),lines);
const pass=id=>simulate(sites[id],hints(sites[id]));
test('Finite blade splits arbitrary angles and conserves cross-sectional area',()=>{
    const shape=rectangle(0,0,2,6);
    for(const line of [segment(-1,.7,3,3.1),segment(-1,-3,3,9),segment(.6,-1,1.55,7),segment(0,3,2,3)]){
        const pair=split(shape,line);
        assert.equal(pair.length,2);
        assert.ok(pair.every(p=>area(p)>0&&p.length>=3&&p.length<=8));
        assert.ok(Math.abs(area(pair[0])+area(pair[1])-12)<1e-8);
        assert.deepEqual(split(shape,[...line].reverse()),[pair[1],pair[0]]);
    }
    assert.equal(split(shape,segment(-1,1,1,1)),null);
    assert.equal(split(shape,segment(-1,0,3,0)),null);
    assert.equal(split(shape,segment(-1,1,1,-1)),null);
    assert.equal(split(shape,segment(0,0,0,0)),null);
    assert.equal(contains(shape,point(1,1)),true);
    assert.equal(contains(shape,point(-.1,1)),false);
    assert.equal(distance(point(3,0),segment(0,0,2,0)),1);
    assert.equal(meets(segment(1,2,1,3),segment(0,0,2,0)),false);
});
test('Invalid, partial, repeated or grazing strokes cannot spend a cut or mutate the draft',()=>{
    const line=segment(-1.3,1.1,-.05,1.1);
    const a=cut(0,[null,[],{},[{},{}],segment(0,NaN,0,1),segment(-3,8,-2,8),segment(0,4,.4,4)]);
    assert.equal(a.cuts.length,0);
    assert.deepEqual(preview(a,line).hits,['斜撐']);
    assert.equal(a.broken.size,0);
    const b=cut(0,[line,line]);
    assert.equal(b.cuts.length,1);
    assert.equal(preview(b,line),null);
    const lines=Array.from({length:10},(_,i)=>segment(-.2,2+.42*i,1.1,2+.42*i));
    assert.equal(cut(0,lines).cuts.length,3);
    const lab=sandbox();
    assert.equal(prepare(blueprint(lab),lines).cuts.length,9);
    assert.equal(budget(lab),9);
    assert.equal(cut(0,lines.slice(0,1)).pieces.length,2);
});
test('A stroke can cut several ropes. Cutting the building instead changes the physical result',()=>{
    const cable=sites[2];
    assert.equal(cut(2,hints(cable)).broken.size,2);
    const interrupted=simulate(cable,[segment(-1.11,1,-.04,1)]);
    assert.equal(interrupted.plan.broken.size,1);
    assert.equal(interrupted.result.won,false);
    const bad=simulate(sites[0],[segment(-1,3,2,3)]);
    assert.equal(bad.result.stars,0);
    assert.equal(bad.result.reason,'道路受阻');
    assert.equal(simulate(sites[0],[segment(-1,1.05,-.09,1.09)]).result.stars,3);
    assert.equal(simulate(sites[0],[segment(-.95,.9,-.12,1.2)]).result.stars,3);
});
test('Orbit and projection return the same physical points across phone and desktop sizes',()=>{
    for(const s of sites)for(const [w,h] of [[303,340],[390,620],[780,320],[1440,700]]){
        for(const [yaw,pitch] of [[-.18,.18],[.7,.56],[-.7,.33],[0,0]]){
            const lens=new Lens(blueprint(s),w,h,yaw,pitch);
            for(const [a,b] of hints(s))for(const p of [a,b]){
                const xy=lens.screen(p.x,p.y),out=lens.world(xy.x,xy.y);
                assert.ok(Math.hypot(out.x-p.x,out.y-p.y)<1e-9);
                assert.ok(xy.x>=0&&xy.x<w&&xy.y>=0&&xy.y<h,'site '+s.id);
            }
        }
    }
});
test('Nothing drives before dispatch. Replay data stays immutable through the whole run',()=>{
    const r=new Run(cut(0,hints(sites[0])));
    const first=structuredClone(r.frames[0]);
    assert.equal(r.launch(),false);
    while(r.phase==='fall')r.tick();
    assert.equal(r.fleet.length,0);
    const n=r.steps;
    assert.equal(r.tick(),false);assert.equal(r.steps,n);
    assert.ok(Math.abs(r.parts[0].body.getAngle()+Math.PI/2)<.03);
    assert.equal(r.launch(),true);assert.equal(r.launch(),false);
    while(r.phase==='drive')r.tick();
    assert.deepEqual(r.frames[0],first);
    assert.equal(r.frames.at(-1).phase,'end');
    assert.equal(r.frames.at(-1).arrived,1);
    assert.equal(r.frames.at(-1).cars[0].length,3);
    assert.ok(r.frames.length>=r.steps/3);
    assert.ok(r.frames.every((f,i)=>!i||f.step>=r.frames[i-1].step));
    assert.equal(r.tick(),false);
    assert.deepEqual(r.drain(),['land','drive','pass','win']);
    assert.deepEqual(r.drain(),[]);
    assert.deepEqual(pass(0).frames,r.frames);
});
test('Removing the lift in site 26 sends two cars through and breaks the weld under the heavy one',()=>{
    const s=sites[25],lines=hints(s);
    const bad=simulate(s,lines.slice(0,1)),good=simulate(s,lines);
    assert.equal(bad.arrived,2);
    assert.equal(bad.result.reason,'車輛落水');
    assert.ok(bad.seams[0].broken);
    assert.equal(bad.frames.find(f=>f.cracks[0])?.arrived,2);
    assert.ok(bad.drain().includes('crack'));
    assert.equal(good.arrived,3);assert.equal(good.damaged,false);
    assert.equal(good.fleet[2].chassis.getMass()>good.fleet[0].chassis.getMass(),true);
});
test('Active explosive locks and uncut overhead ties prevent unintended shortcuts',()=>{
    for(const id of [4,7,12,15]){
        const s=sites[id];
        assert.equal(simulate(s,hints(s).slice(0,-1)).result.won,false);
    }
    const s=sites[29],a=cut(29,hints(s));
    assert.equal(a.detonated.size,1);assert.equal(a.raised.size,2);assert.equal(a.broken.size,4);
    assert.equal(a.pieces.length,4);
});
test('All 6 districts, 30 missions and 90 stars are reachable using only legal strokes and simulated wheel travel',()=>{
    const mem=store(),p=new Progress(mem);
    assert.equal(districts.length,6);assert.equal(sites.length,30);
    assert.equal(new Set(sites.map(s=>s.name)).size,30);
    assert.equal(p.select(1),false);
    for(const [id,s] of sites.entries()){
        assert.equal(s.id,id);assert.equal(s.zone,Math.floor(id/5));
        assert.ok(p.available(id));assert.ok(!p.available(id+1));
        const lines=hints(s);
        assert.ok(lines.length<=s.par&&lines.length>0&&s.par<=3);
        const run=simulate(s,lines);
        assert.equal(run.plan.cuts.length,lines.length,s.name);
        assert.equal(run.result.stars,3,s.name);
        assert.equal(run.arrived,s.loads.length);
        assert.ok(run.frames.at(-1).cars.every(([car])=>car[0]>=s.span+1.24));
        assert.ok(run.steps<HZ*45);
        assert.ok(p.complete(run));
    }
    const copy=new Progress(mem);
    assert.equal(copy.current,29);assert.equal(copy.total,90);assert.equal(copy.warning,'');
});
test('Score distinguishes the convoy, cut budget and a smooth ride',()=>{
    const s=sites[0];
    assert.equal(grade(s,1,0,false).stars,0);
    assert.equal(grade(s,3,1,true).stars,1);
    assert.equal(grade(s,1,1,true).stars,2);
    assert.equal(grade(s,2,1,false).stars,2);
    assert.equal(grade(s,1,1,false).stars,3);
});
test('Sandbox materials, optional reinforcement, layouts and wind affect bodies without unlocking missions',()=>{
    const mem=store(),p=new Progress(mem),masses=[];
    for(const material of Object.keys(materials)){
        const s=sandbox({span:8,material});
        const a=simulate(s,hints(s));masses.push(a.parts[0].body.getMass());
        assert.equal(a.result.won,true);
        assert.equal(p.complete(a),false);
    }
    assert.equal(new Set(masses).size,3);
    for(const layout of ['left','right','drop','twin']){
        const s=sandbox({layout,excess:2,cable:true,charge:true,weak:true,wind:-2,loads:3});
        const bp=blueprint(s);
        assert.ok(bp.charges.length&&bp.seams.length&&bp.props.length);
        assert.equal(s.loads.length,3);
        const run=simulate(s,[segment(-3,1.2,10,1.2),segment(-2,6,12,3),segment(0,-2,9,-2)]);
        assert.ok(run.steps<=45*HZ);
        assert.ok(run.frames.every(f=>f.blocks.flat().every(Number.isFinite)));
    }
    const windy=sandbox({wind:3}),calm=sandbox();
    assert.notDeepEqual(simulate(windy,hints(windy)).frames[15].blocks,simulate(calm,hints(calm)).frames[15].blocks);
    assert.equal(mem.getItem(KEY),null);
    assert.equal(sandbox({span:55,wind:8}).span,14);
    assert.equal(sandbox({material:'constructor'}).material,'steel');
});
test('Broken saves and quota failures preserve previous data. Losing never lowers stars',()=>{
    const win=pass(0);
    for(const raw of ['{','null',JSON.stringify({version:1,stars:sites.map(()=>0),current:2})]){
        const m=store(raw),p=new Progress(m);
        assert.ok(p.warning);assert.ok(p.complete(win));
        assert.equal(m.getItem(KEY),raw);
    }
    const quota=new Progress({getItem(){return null;},setItem(){throw Error('quota');}});
    assert.ok(quota.complete(win));assert.ok(quota.warning);
    assert.equal(quota.complete(simulate(sites[0],[])),false);
    assert.equal(quota.total,3);
    const denied=new Progress({getItem(){throw Error('blocked');}});
    assert.ok(denied.warning);assert.equal(denied.available(0),true);
});
test('The 24th machine and its dependencies resolve on root and project mounts without payment',()=>{
    const card=text('index.html').match(/<article class="game-card cuts-card">([\s\S]*?)<\/article>/)[1];
    assert.match(card,/24 \/ THREE CUTS/);assert.match(card,/三刀造橋局/);assert.match(card,/全程免費/);
    const href=card.match(/href="([^"]+)"/)[1],back=text('cuts/index.html').match(/class="brand" href="([^"]+)"/)[1];
    for(const base of ['https://arcade.test/','https://arcade.test/CashArcade/']){
        const url=new URL(href,base);assert.equal(url.href,base+'cuts/');assert.equal(new URL(back,url).href,base);
        for(const file of ['index.html','game.js','engine.js','geometry.js','progress.js','renderer.js','sites.js','score.js','tips.js','style.css']){
            const source=text('cuts/'+file);
            assert.doesNotMatch(source,/CashLink|PaymentRequest|XMLHttpRequest|\bfetch\s*\(/i);
            for(const [,path] of source.matchAll(/(?:from '|url\(|(?:src|href)=")(\.{1,2}\/[^'")\s]+)/g)){
                assert.ok(new URL(path,url).href.startsWith(base));
                assert.ok(existsSync(new URL(path,new URL('cuts/',root))),path);
            }
        }
    }
    assert.match(text('vendor/planck-1.4.2/LICENSE.txt'),/MIT License/);
    assert.match(text('vendor/planck-1.4.2/dist/planck.js'),/Planck.js v1\.4\.2/);
    assert.ok(existsSync(new URL('assets/covers/cuts-prompt.txt',root)));
});
test('Seven unique game scores have a driving variation and dedicated effects',()=>{
    const names=new Set();
    for(let i=1;i<=7;i++){
        const a=profile(i),b=profile(i,'convoy');names.add(a.label);
        const notes=p=>Array.from({length:256},(_,j)=>notesForStep(p,j)).flat();
        assert.ok(notes(a).length>0&&notes(b).length>notes(a).length);
    }
    assert.equal(names.size,7);
    for(const name of ['Slice','Undo','Blast','Land','Drive','Crack','Pass','Win','Fail'])assert.ok(text('audio.js').includes('cut'+name+':'));
});
