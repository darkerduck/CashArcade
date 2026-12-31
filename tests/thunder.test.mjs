import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {missions,cities,art} from '../thunder/cities.js';
import {Camera,evaluate,exposure,storm,LEAD} from '../thunder/engine.js';
import {Archive,KEY,CAPACITY} from '../thunder/archive.js';
import {notesForStep,profile} from '../thunder/score.js';

function store(raw=null){
    return {
        getItem(key){assert.equal(key,KEY);return raw;},
        setItem(key,value){assert.equal(key,KEY);raw=value;},
    };
}
function capture(camera,cycle,index,dx=0,phase=.5){
    const m=camera.mission,[,x,y]=m.marks[index];
    const onset=LEAD+cycle*m.period;
    camera.tick(onset-camera.time-.25);
    assert.equal(camera.sky.bright,false);
    assert.equal(camera.point(x+dx,y),true);
    camera.tick(onset+phase*m.lit-camera.time);
    return camera.shoot();
}
function perfect(id=0,offset=0){
    const camera=new Camera(id),m=camera.mission;
    for(let i=0;i<m.marks.length;i++){
        const index=m.rank?m.subject.sequence[i]:i;
        const {shot}=capture(camera,i,index,offset);
        assert.equal(shot.hit,index);
        assert.equal(shot.light,100);
        assert.equal(camera.shoot(),null);
    }
    camera.develop();
    return camera;
}

test('Six cities have distinct plates, ordered marks and playable lightning windows',()=>{
    assert.equal(cities.length,6);
    assert.equal(missions.length,18);
    assert.equal(new Set(cities.map(c=>c.id)).size,6);
    for(const [id,m] of missions.entries()){
        assert.equal(m.id,id);
        assert.equal(m.city,Math.floor(id/3));
        assert.deepEqual([...m.subject.sequence].sort(),[0,1,2,3]);
        assert.equal(m.marks.length,m.rank?4:3);
        for(const [name,x,y] of m.marks)assert.ok(name&&x>0&&x<100&&y>0&&y<71);
        assert.ok(m.lit>.9&&m.period-m.lit>=1.49);
        for(let i=0;i<10;i++){
            const t=LEAD+i*m.period;
            assert.equal(storm(m,t-.001).bright,false);
            assert.equal(storm(m,t).bright,true);
            assert.equal(storm(m,t).strike,i);
            assert.equal(storm(m,t+m.lit/2).intensity,1);
            assert.equal(storm(m,t+m.lit).bright,false);
            assert.ok(Math.abs(storm(m,t+m.lit).left-(m.period-m.lit))<1e-6);
        }
    }
});
test('Unlit shots and empty frames use film. Double clicks, waiting and pausing do not',()=>{
    const c=new Camera();
    assert.equal(c.develop(),false);
    assert.equal(c.shoot().shot.light,0);
    assert.equal(c.shoot(),null);
    c.tick(.2);assert.equal(c.shoot(),null);
    c.pause();c.tick(15);
    assert.equal(c.time,.2);assert.equal(c.shoot(),null);
    assert.equal(c.develop(),false);
    assert.equal(c.point(10,20),false);
    c.resume();
    c.point(130,-1);assert.deepEqual(c.aim,{x:100,y:0});
    assert.equal(c.point(NaN,40),false);
    c.tick(LEAD+c.mission.period*100+.4);
    assert.equal(c.sky.bright,true);
    assert.equal(c.shoot().shot.hit,-1);
    c.tick(.42);assert.equal(c.shoot(),null);
    assert.equal(c.result.waste,2);
    assert.equal(c.result.found,0);
    assert.equal(c.shots.length,2);
    assert.equal(c.develop(),true);
    assert.equal(c.result.stars,0);
    c.resume();assert.equal(c.state,'developed');
    assert.equal(c.shoot(),null);
});
test('One closest mark per frame, even when two parts of the moth overlap the frame',()=>{
    const m=missions[3],light=storm(m,LEAD+.5);
    assert.equal(exposure(m,{x:39,y:18},light).hit,0);
    assert.equal(exposure(m,{x:43,y:18},light).hit,1);
    assert.equal(exposure(m,{x:32-m.rx,y:21},light).focus,45);
    assert.equal(exposure(m,{x:32-m.rx-.01,y:21},light).hit,-1);
});
test('In chase mode only the lit mark counts. Memory mode locks until the next dark interval',()=>{
    const chase=new Camera(1);
    assert.equal(chase.sky.target,0);
    assert.equal(capture(chase,0,1).shot.hit,-1);
    assert.equal(chase.point(50,40),true);
    const lock=new Camera(2);
    const m=lock.mission;
    lock.point(28,28);
    lock.tick(LEAD);
    assert.equal(lock.point(50,40),false);
    assert.equal(lock.shoot().shot.hit,0);
    lock.tick(m.lit);
    assert.equal(lock.locked,false);assert.equal(lock.sky.target,1);
    assert.equal(lock.point(51,48),true);
    lock.tick(m.period-m.lit+.01);
    assert.equal(lock.shoot().shot.hit,1);
    assert.equal(lock.sky.target,1);
    lock.tick(m.period);assert.equal(lock.sky.target,3);
    lock.tick(2*m.period);assert.equal(lock.sky.target,0);
});
test('Poor timing and framing lower quality, but a complete negative is still a win',()=>{
    const c=new Camera();
    for(let i=0;i<3;i++)capture(c,i,i,i===1?13:-13,0);
    assert.equal(c.result.complete,true);
    assert.equal(c.result.focus,45);
    assert.equal(c.result.light,48);
    assert.equal(c.result.score,73);
    assert.equal(c.result.stars,1);
    assert.equal(perfect(0,12).result.stars,2);
});
test('Duplicate shots keep the better exposure, cost points and cap stars. Another shot burns the film',()=>{
    const c=new Camera();
    capture(c,0,0,4);
    assert.equal(capture(c,1,0).duplicate,true);
    assert.equal(c.result.best[0].focus,100);
    capture(c,2,1);capture(c,3,2);
    assert.equal(c.result.found,3);
    assert.equal(c.result.score,92);
    assert.equal(c.result.stars,2);
    assert.ok(c.result.fog>0&&c.result.fog<1);
    capture(c,4,2);
    assert.equal(c.state,'developed');
    assert.equal(c.result.burnt,true);
    assert.equal(c.result.complete,false);
    assert.equal(c.result.fog,1);
    assert.equal(c.result.score,0);
    assert.equal(new Archive(store()).record(c),false);
});
test('All 18 missions reach 100 and 54 stars with the same public camera controls',()=>{
    const memory=store(),a=new Archive(memory);
    assert.equal(a.discovered,0);
    assert.equal(a.select(1),false);
    assert.equal(a.record(perfect(1)),false);
    for(const m of missions)assert.equal(a.available(m.id),m.rank===0);
    for(const m of missions){
        assert.ok(a.select(m.id));
        const c=perfect(m.id);
        assert.equal(c.result.score,100);
        assert.equal(c.result.stars,3);
        assert.equal(c.result.waste,0);
        assert.equal(a.record(c),true);
        assert.equal(a.record(c),false);
        assert.equal(a.best(m.id).found,m.marks.length);
    }
    const b=new Archive(memory);
    assert.equal(b.data.current,17);
    assert.equal(b.stars,54);
    assert.equal(b.discovered,6);
    assert.equal(b.data.album.length,0);
});
test('Only developed, complete negatives enter the field guide. An older favourite survives a new best',()=>{
    const memory=store(),a=new Archive(memory),c=new Camera();
    capture(c,0,0);capture(c,1,1);
    assert.equal(a.record(c),false);
    capture(c,2,2,12,.05);
    assert.equal(a.record(c),false);
    assert.equal(a.collect(0,c.shots),null);
    c.develop();assert.equal(a.record(c),true);
    const photo=a.collect(0,c.shots);
    assert.ok(photo);assert.equal(a.collect(0,c.shots),photo);
    assert.equal(a.rate(photo.uid,6),false);
    assert.equal(a.rate(photo.uid,4),true);
    assert.equal(a.record(perfect()),true);
    assert.equal(a.record(c),false);
    c.shots[0].x=0;
    const b=new Archive(memory);
    assert.equal(b.data.album[0].rating,4);
    assert.equal(b.data.album[0].shots[0].x,28);
    assert.ok(evaluate(missions[0],b.data.album[0].shots).score<100);
    assert.equal(b.best(0).score,100);
    assert.equal(b.rate(photo.uid,0),true);
    assert.equal(b.remove(photo.uid),true);
    assert.equal(b.remove(photo.uid),false);
    assert.equal(b.data.album.length,0);
    assert.equal(new Archive(memory).stars,3);
    assert.equal(new Archive(memory).available(1),true);
});
test('Full album never evicts photos and allows reprints after removal',()=>{
    const memory=store(),a=new Archive(memory);
    a.record(perfect());
    for(let i=0;i<CAPACITY;i++)assert.ok(a.collect(0,perfect(0,i*.1).shots));
    const b=new Archive(memory);
    assert.equal(b.data.album.length,CAPACITY);
    assert.ok(b.collect(0,perfect().shots));
    assert.equal(b.collect(0,perfect(0,6).shots),null);
    b.remove(1);
    assert.ok(b.collect(0,perfect(0,6).shots));
    assert.equal(b.data.album[0].uid,CAPACITY+1);
});
test('Invalid records, forged focus and a blocked storage backend cannot destroy the old data',()=>{
    const memory=store(),a=new Archive(memory);
    a.record(perfect());
    const saved=memory.getItem(KEY);
    const invalid=JSON.parse(saved);
    invalid.records[0][0].focus=99;
    for(const raw of ['{',JSON.stringify(invalid),saved.replace('"current":0','"current":17')]){
        const bad=store(raw),b=new Archive(bad);
        assert.ok(b.warning);assert.equal(b.stars,0);
        b.record(perfect());assert.equal(bad.getItem(KEY),raw);
    }
    const b=new Archive({getItem(){throw Error('blocked');}});
    assert.ok(b.warning);assert.equal(b.record(perfect()),true);
    const c=new Archive({getItem(){return saved;},setItem(){throw Error('quota');}});
    assert.ok(c.collect(0,c.data.records[0]));assert.ok(c.warning);assert.equal(c.stars,3);
});
test('Six original music profiles have two playable 16-bar arrangements and seven local effects',()=>{
    const tracks=new Set();
    for(let level=1;level<=6;level++){
        const soft=profile(level),full=profile(level,'image');
        tracks.add(soft.label);
        assert.ok(soft.bpm>=60&&soft.bpm<=100);
        const notes=p=>Array.from({length:256},(_,i)=>notesForStep(p,i)).flat();
        assert.ok(notes(full).length>notes(soft).length);
        for(const n of notes(full)){
            assert.ok(Number.isFinite(n.note)&&n.length>0&&n.level>0&&n.level<1);
        }
    }
    assert.equal(tracks.size,6);
    const sounds=readFileSync(new URL('../audio.js',import.meta.url),'utf8');
    for(const name of ['Storm','Click','Focus','Miss','Film','Print','Burn'])assert.ok(sounds.includes('studio'+name+':'));
});
test('Machine 23 has local artwork, free play and a return path on both local and Pages mounts',()=>{
    const root=new URL('../',import.meta.url);
    const read=file=>readFileSync(new URL(file,root),'utf8');
    const home=read('index.html'),html=read('thunder/index.html');
    const card=home.match(/<article class="game-card thunder-card">([\s\S]*?)<\/article>/)[1];
    assert.match(card,/23 \/ THUNDER EXPOSURE/);
    assert.match(card,/雷雨照相館/);
    assert.match(card,/全程免費/);
    const entry=card.match(/href="([^"]+)"/)[1],back=html.match(/class="brand" href="([^"]+)"/)[1];
    for(const base of ['https://arcade.test/','https://arcade.test/CashArcade/']){
        const path=new URL(entry,base);
        assert.equal(path.href,base+'thunder/');
        assert.equal(new URL(back,path).href,base);
        for(const s of ['index.html','style.css','game.js','renderer.js','archive.js','engine.js','cities.js','score.js']){
            const source=read('thunder/'+s);
            assert.doesNotMatch(source,/CashLink|linkincash|PaymentRequest|XMLHttpRequest|\bfetch\s*\(/i);
            for(const [,url] of source.matchAll(/(?:from '|url\(|(?:src|href)=")(\.{1,2}\/[^'")\s]+)/g)){
                assert.ok(new URL(url,path).href.startsWith(base));
                assert.ok(existsSync(new URL(url,new URL('thunder/',root))),url);
            }
        }
    }
    for(const file of ['assets/covers/thunder.jpg',...cities.map((_,i)=>'thunder/'+art(i))]){
        const bytes=readFileSync(new URL(file,root));
        assert.equal(bytes.subarray(0,3).toString('hex'),'ffd8ff');
        assert.ok(bytes.length<1100000);
    }
});
