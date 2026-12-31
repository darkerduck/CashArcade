import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {N,SOFT,blank,valid,thin,width,neck,pinch,step,anneal,dye,minerals,forms,patterns} from '../glass/kiln.js';
import {orders,chapters,assess,zone} from '../glass/orders.js';
import {KEY,Archive,CAP} from '../glass/archive.js';
import {profile,notesForStep} from '../glass/score.js';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const memory=(raw=null)=>({
    getItem(key){assert.equal(key,KEY);return raw;},
    setItem(key,value){assert.equal(key,KEY);raw=value;}
});
const pose={yaw:-.17,tilt:.1};
function finish(g){anneal(g);step(g,8);assert.equal(g.phase,'done');return g;}

// Tenths of a second blowing, 1 mm vertical steps, 1 mm jaw steps at row four.
const routes=[
    [19,0,0],[26,0,0],[24,0,0],[14,0,0],[37,0,0],
    [22,9,0],[14,-1,0],[26,5,-5],[33,7,-4],[23,5,-6],
    [14,-5,0],[30,0,0],[23,8,-7],[24,-4,0],[35,1,-7],
    [22,7,0],[28,-2,0],[27,9,-6],[33,3,-3],[37,7,-5],
    [21,3,0],[26,-4,0],[26,6,-4],[32,4,-2],[36,4,-5],
    [19,2,0],[24,-7,-6],[25,4,-7],[31,1,-6],[37,6,-6]
];
function make(o){
    const [time,up,out]=routes[o.id];
    const g=blank(o.form,.5);
    step(g,time/10,'blow');
    for(let j=0;j<Math.abs(up);j++)pinch(g,4/24,0,Math.sign(up));
    for(let j=0;j<Math.abs(out);j++)pinch(g,4/24,Math.sign(out),0);
    for(const c of o.colors)assert.ok(dye(g,({'上':5,'中':12,'下':19}[c.zone]??12)/24,0,c.ore));
    g.pattern=o.pattern??0;return g;
}

test('Machine 27 uses local resources at both site roots, with original text-free covers and no checkout',()=>{
    const html=read('glass/index.html');
    assert.match(read('index.html'),/27 \/ GLASSBREATH[\s\S]*?星火玻璃工坊[\s\S]*?href="\.\/glass\/"/);
    assert.match(html,/<a class="brand" href="\.\.\/"/);
    assert.doesNotMatch(html+read('glass/game.js'),/cashlink|checkout|payments?\.js/i);
    for(const host of ['/','/CashArcade/']){
        for(const name of ['index.html','game.js','renderer.js','guide.js','orders.js','archive.js','style.css']){
            const base=new URL('https://example.invalid'+host+'glass/'+name);
            for(const [,path] of read('glass/'+name).matchAll(/(?:src="|href="|from '|url\()(\.\.?\/[^'"\s)]+)["')]/g)){
                const url=new URL(path,base);
                assert.ok(url.pathname.startsWith(host)&&existsSync(new URL(url.pathname.slice(host.length),root)),path);
            }
        }
    }
    for(const path of ['glass/atelier','assets/covers/glass']){
        const art=readFileSync(new URL(path+'.jpg',root));
        assert.equal(art.readUInt16BE(0),0xffd8);assert.match(read(path+'-prompt.txt'),/ImageGen/);
    }
});
test('All six blanks have 25 finite rings, including the jellyfish crown and both poles',()=>{
    assert.equal(forms.length,6);assert.equal(N,25);
    for(let i=0;i<forms.length;i++){
        const g=blank(i);assert.equal(g.r.length,N);assert.ok(valid(g));assert.ok(Math.abs(thin(g)-3.05)<1e-6);
        step(g,1.9,'blow');assert.ok(valid(g));assert.ok(thin(g)<2.8);
        assert.ok(valid(finish(g)));
    }
});
test('Blowing gets faster as the piece thins and eventually breaks it',()=>{
    for(let form=0;form<6;form++){
        const g=blank(form),a=width(g);step(g,1,'blow');const b=width(g);
        step(g,1,'blow');assert.ok(width(g)-b>b-a);
        step(g,10,'blow');assert.equal(g.fault,'薄壁破裂');assert.equal(g.phase,'broken');
        const copy=structuredClone(g);pinch(g,.5,10,3);anneal(g);step(g,3);assert.deepEqual(g,copy);
    }
});
test('Equal press lengths at 30 and 120 fps give nearly identical sizes',()=>{
    const a=blank(),b=structuredClone(a);
    for(let i=0;i<60;i++)step(a,1/30,'blow');
    for(let i=0;i<240;i++)step(b,1/120,'blow');
    assert.ok(Math.abs(width(a)-width(b))<.03);
    assert.ok(Math.abs(a.h-b.h)<.03);
});
test('Cold glass resists jaws, air and pigment until selectively reheated',()=>{
    const g=blank(1);step(g,65);
    assert.ok(g.temp.every(v=>v<SOFT));
    const r=[...g.r],h=g.h;
    pinch(g,.5,-4,12);step(g,1,'blow');
    assert.deepEqual(g.r,r);assert.equal(g.h,h);assert.equal(dye(g,.5,0,0),false);
    step(g,1,'fire',.5);
    assert.ok(g.temp[12]>SOFT&&g.temp[0]<SOFT);
    step(g,.2,'blow');
    assert.ok(g.r[12]>r[12]);assert.equal(g.r[0],r[0]);assert.ok(dye(g,.5,0,0));
});
test('Jaws act at the selected height and can both stretch and flatten glass',()=>{
    const g=blank(1),w=width(g),n=neck(g),h=g.h;
    pinch(g,4/24,-4,0);assert.ok(neck(g)<n-7);assert.ok(Math.abs(width(g)-w)<.01);
    pinch(g,.5,0,10);assert.equal(g.h,h+10);assert.ok(width(g)<w);
    pinch(g,.5,0,-18);assert.equal(g.h,h-8);assert.ok(width(g)>w);
});
test('A mineral stroke has a height and angle, duplicates coalesce and only the latest sixteen remain',()=>{
    const g=blank();
    assert.equal(minerals.length,6);assert.equal(patterns.length,4);
    assert.deepEqual([.12,.48,.76].map(zone),['上','中','下']);
    for(let i=0;i<17;i++)assert.ok(dye(g,.5,i*.35,i%6));
    assert.equal(g.dyes.length,16);assert.equal(g.dyes[0].ore,1);
    assert.equal(dye(g,.5,16*.35,4),false);finish(g);
    assert.equal(dye(g,.7,2,1),false);
});
test('Quick cooling fractures hot glass, changing speeds in time can save it',()=>{
    const g=blank(5);step(g,2,'blow');anneal(g);g.speed=2;step(g,.2);
    const copy=structuredClone(g);step(g,4);assert.equal(g.fault,'急冷碎裂');
    copy.speed=0;step(copy,7);assert.equal(copy.phase,'done');assert.ok(copy.peak>0&&copy.stress<copy.peak);
    const locked=structuredClone(copy);step(copy,2,'blow');pinch(copy,.5,3,1);assert.deepEqual(copy,locked);
});
test('Only correct dimensions, mineral bands, blank and pattern on a cooled object earn stars',()=>{
    const o=orders[29],g=make(o);assert.ok(assess(g,o).ready);assert.equal(assess(g,o).stars,0);
    for(const change of [p=>p.pattern=2,p=>p.dyes[0].at=.1,p=>p.form=3,p=>p.h+=6,p=>p.r[4]+=7,p=>p.r[12]+=8]){
        const wrong=structuredClone(g);change(wrong);assert.ok(!assess(wrong,o).ready);
    }
    finish(g);assert.equal(assess(g,o).stars,3);
    g.peak=.35;assert.equal(assess(g,o).stars,2);
});
test('All 30 commissions can be completed for three stars, sequentially unlocked and preserved after reload',()=>{
    const store=memory();
    assert.equal(orders.length,30);assert.equal(chapters.length,6);
    assert.equal(new Set(orders.map(o=>o.name)).size,30);
    for(const o of orders){
        const book=new Archive(store);
        assert.equal(book.next,o.id);assert.equal(book.unlocked(o.id+1),false);
        const g=make(o);
        assert.equal(book.complete(o.id,g),false);book.draft(o.id,g);
        assert.deepEqual(new Archive(store).data.drafts.order.glass,g);
        const result=assess(finish(g),o);
        assert.equal(result.stars,3,o.name);assert.ok(book.complete(o.id,g));
        g.peak=.4;book.complete(o.id,g);assert.equal(book.data.stars[o.id],3);
    }
    assert.equal(new Archive(store).total,90);
});
test('Two drafts can resume independently, including mid-cool, without unlocking later orders',()=>{
    const store=memory(),book=new Archive(store),a=make(orders[0]),b=blank(2);
    book.draft(5,b);assert.equal(book.data.drafts.order,null);
    book.draft(null,b);const before=structuredClone(a);anneal(a);step(a,.5);book.draft(0,a,before);
    const next=new Archive(store);assert.deepEqual(next.data.drafts.order.glass,a);
    assert.deepEqual(next.data.drafts.order.before,before);
    step(a,7);next.complete(0,a);assert.equal(next.data.drafts.order,null);
    assert.deepEqual(next.data.drafts.free.glass,b);assert.equal(next.total,3);
    assert.equal(next.complete(2,finish(make(orders[2]))),false);
});
test('Gallery captures geometry and angle, handles renaming, swapping and capacity without replacing older pieces',()=>{
    const store=memory(),book=new Archive(store),g=finish(blank(3));
    assert.equal(book.add(blank(),null,'test',pose),false);
    assert.ok(book.add(g,null,'狐狸',pose));g.r[4]+=1;
    assert.notEqual(g.r[4],book.data.gallery[0].glass.r[4]);
    assert.ok(book.add(finish(blank(0)),null,'星河',pose));book.swap(0,1);
    assert.equal(book.data.gallery[0].name,'狐狸');book.rename(0,'小狐',{yaw:.44,tilt:0});
    book.remove(1);const next=new Archive(store);
    assert.equal(next.data.gallery[0].yaw,.44);assert.equal(next.data.gallery[0].name,'小狐');
    for(let i=1;i<CAP;i++)assert.ok(next.add(g,null,'作品 '+i,pose));
    assert.equal(next.add(g,null,'滿架',pose),false);
    assert.equal(new Archive(store).data.gallery.at(-1).name,'小狐');
});
test('Invalid saves and quota errors never destroy the original archive',()=>{
    const g=blank();g.r[7]=NaN;assert.equal(valid(g),false);
    for(const raw of ['{','{}',JSON.stringify({...new Archive(memory()).data,stars:orders.map((_,i)=>i===7?3:0)})]){
        const store=memory(raw),book=new Archive(store);assert.ok(book.warning);
        book.draft(null,blank());assert.equal(store.getItem(KEY),raw);
    }
    for(const store of [{getItem(){throw Error('disabled');}},{...memory(),setItem(){throw Error('quota');}}]){
        const book=new Archive(store);book.draft(null,blank());assert.ok(book.warning&&book.data.drafts.free);
    }
});
test('Six original scores have cooling variations and all eight workshop effects exist',()=>{
    const tracks=new Set(),audio=read('audio.js');
    for(const name of ['Blow','Fire','Jaw','Ore','Chime','Cool','Break','Done'])assert.ok(audio.includes('glass'+name+':'));
    for(let i=1;i<=6;i++){
        const normal=profile(i),final=profile(i,'cool');
        const notes=p=>Array.from({length:256},(_,k)=>notesForStep(p,k)).flat();
        const events=notes(final);
        assert.ok(events.length>notes(normal).length);
        assert.ok(events.every(e=>e.voice&&Number.isFinite(e.note)&&e.level>0&&e.length>0));
        tracks.add(normal.label);
    }
    assert.equal(tracks.size,6);
});
