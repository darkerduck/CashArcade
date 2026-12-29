import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Run, HZ, RAIL, DOCK, PITCH, TAU, forecast, launch, platform, routes } from '../express/engine.js';
import { KEY, Logbook } from '../express/storage.js';
import { notesForStep, profile } from '../express/score.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
// These are ticks of normal release inputs, not authored hit positions.
const rides=[
    [131,429,726,1016],
    [121,417,704,996,1222],
    [108,326,585,874,1069],
    [119,372,621,898,1145,1380],
    [101,394,648,862,1089,1287,1501],
];

function ride(id,inputs=rides[id],increment=1) {
    const t=new Run(id);
    assert.ok(t.start());
    for(const tick of inputs) {
        while(t.ticks<tick)t.advance(Math.min(increment,tick-t.ticks)/HZ);
        const aim=forecast(t);
        assert.ok(t.release());
        assert.equal(t.release(),false);
        assert.equal(forecast(t),null);
        while(t.flight)t.step();
        const event=t.results.at(-1), end=aim.path.at(-1);
        close(t.time-tick/HZ,aim.duration);
        close(event.error,aim.error);
        close(Math.hypot(event.x,event.y),DOCK);
        close(event.x,end.x);
        close(event.y,end.y);
        assert.equal(event.reason,aim.reason);
    }
    assert.equal(t.state,'done');
    return t;
}

test('the last car departs along its own tangent, preserving the original speed',()=>{
    for(const angle of [-Math.PI,-.35,0,.7,3.8]){
        const {x,y,vx,vy}=launch(angle,196);
        close(Math.hypot(x,y),RAIL);
        close(Math.hypot(vx,vy),196);
        close(x*vx+y*vy,0);
        assert.ok(x*vy-y*vx>0);
    }
    const t=new Run();
    assert.equal(t.release(),false);
    t.start();
    const {speed,tail,head,left}=t;
    t.release();
    close(t.head,head);
    close((t.tail-tail)*RAIL,PITCH);
    assert.equal(t.left,left-1);
    assert.ok(t.speed>speed);
    close(Math.hypot(t.flight.vx,t.flight.vy),speed);
    t.advance(.4);
    assert.ok(t.head>head && Math.hypot(t.flight.vx,t.flight.vy)<speed);
});

for(const [id,route] of routes.entries())test(route.name+' can earn three stars with single-button inputs',()=>{
    assert.equal(route.loads.length,route.stops.length);
    const t=ride(id),n=route.stops.length;
    assert.equal(t.medals,3);
    assert.equal(t.perfects,n);
    assert.equal(t.longest,n);
    assert.equal(t.score,100*n+5*n*(n-1));
    assert.equal(t.left,0);
    assert.equal(t.dock,null);
    assert.equal(t.start(),false);
    assert.equal(t.release(),false);
    assert.equal(forecast(t),null);
    assert.deepEqual(t.drain().map(e=>e.type),['depart',...Array.from({length:n},()=>['release','arrive']).flat(),'finish']);
    assert.deepEqual(t.drain(),[]);
});

test('time partition, long frames and paused time cannot change a shipment',()=>{
    const t=ride(4,rides[4],23);
    assert.deepEqual(t.results,ride(4).results);
    const r=new Run(1);
    r.start();r.advance(.4);r.release();r.advance(.25);
    r.pause();
    const frozen=JSON.stringify(r);
    r.advance(8);r.step();
    assert.equal(r.release(),false);
    assert.equal(JSON.stringify(r),frozen);
    r.resume();r.advance(3);
    assert.equal(r.results.length,1);
    assert.equal(r.ticks,3.65*HZ);
    r.advance(Infinity);r.advance(NaN);r.advance(-3);
    assert.equal(r.ticks,3.65*HZ);
});

test('one additional orbit has the same stationary aim without spending any cargo',()=>{
    const r=new Run(0);
    r.start();r.advance(131/HZ);
    const before=forecast(r);
    r.advance(TAU*RAIL/r.speed);
    const after=forecast(r);
    assert.ok(before.perfect && after.perfect);
    assert.equal(r.left,4);
    assert.equal(r.index,0);
    assert.equal(r.score,0);
});

test('a moving platform is evaluated at arrival, not at detach',()=>{
    const r=new Run(4);
    r.start();r.advance(101/HZ);
    const start=r.dock,aim=forecast(r);
    assert.ok(aim.perfect);
    assert.ok(Math.abs(start.angle-aim.dock.angle)*DOCK>aim.dock.width);
    r.release();r.advance(1.5);
    const result=r.results[0];
    assert.ok(result.perfect);
    assert.deepEqual(result.dock,platform(routes[4],0,result.tick/HZ));
});

test('magnet bends a near miss into range but cannot save a distant car',()=>{
    const r=new Run(2);
    const plain={...routes[2],loads:'NNNNN'};
    const straight=()=>forecast({route:plain,index:0,tail:r.tail,speed:r.speed,time:r.time});
    close(forecast(r).error,straight().error);
    r.start();r.advance(80/HZ);
    const noForce=straight(),magnet=forecast(r);
    assert.ok(magnet.hit && !noForce.hit);
    assert.ok(Math.abs(magnet.error)<Math.abs(noForce.error));
    r.release();r.advance(2);
    assert.equal(r.hits,1);
});

test('early, late and broken glass have distinct feedback and a miss breaks the combo',()=>{
    const check=(id,tick)=>{
        const train=new Run(id);train.start();train.advance(tick/HZ);train.release();train.advance(2);
        return train.results[0].reason;
    };
    assert.equal(check(0,5),'early');
    assert.equal(check(0,175),'late');
    assert.equal(check(3,100),'broken');
    assert.equal(check(3,119),'perfect');
    const t=ride(0,[131,350,726,1016]);
    assert.deepEqual(t.results.map(r=>r.points),[100,0,100,110]);
    assert.equal(t.score,310);
    assert.equal(t.combo,2);
    assert.equal(t.longest,2);
});

test('badges require quota, a full train and a perfect train respectively',()=>{
    const samples=[[0,290,600,834],[0,429,726,1016],[108,429,726,1016],rides[0]];
    assert.deepEqual(samples.map(seq=>ride(0,seq).medals),[0,1,2,3]);
});

test('retry and reload preserve best records, selected line and unrelated storage',()=>{
    const data=new Map([['other','unchanged']]);
    const store={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)};
    const book=new Logbook(store);
    book.select(4);
    book.finish(ride(4));
    book.finish(ride(0));
    book.finish(ride(0,[0,290,600,834]));
    book.finish(new Run(4));
    const restored=new Logbook(store);
    assert.deepEqual(restored.records[4],{score:910,stars:3});
    assert.deepEqual(restored.records[0],{score:460,stars:3});
    assert.equal(restored.selected,4);
    assert.equal(data.get('other'),'unchanged');
    assert.equal(data.size,2);
    assert.ok(data.has(KEY));
});

test('unavailable, malformed and newer storage remain playable and never overwrite other versions',()=>{
    for(const value of ['{','{"version":2}']) {
        let writes=0;
        const book=new Logbook({getItem:()=>value,setItem:()=>writes++});
        book.select(2);book.finish(ride(2));
        assert.equal(writes,0);
        assert.ok(book.message);
    }
    const blocked=new Logbook({getItem(){throw Error('blocked')}});
    blocked.finish(ride(0));
    assert.equal(blocked.records[0].stars,3);
    const full=new Logbook({getItem:()=>null,setItem(){throw Error('quota')}});
    full.finish(ride(0));
    assert.ok(full.message);
    const invalid=new Logbook({getItem:()=>JSON.stringify({version:1,selected:42,records:[{stars:7,score:1e9}]})});
    assert.equal(invalid.selected,0);
    assert.deepEqual(invalid.records[0],{stars:0,score:0});
});

test('night freight score loops cleanly and the page loads relative assets without a payment SDK',()=>{
    const music=profile();
    for(let i=0;i<256;i++)assert.deepEqual(notesForStep(music,i),notesForStep(music,i+256));
    const base=new URL('../express/',import.meta.url);
    const page=readFileSync(new URL('index.html',base),'utf8');
    assert.match(page,/href="\.\.\/" aria-label="返回 CashArcade 大廳"/);
    for(const [,src] of page.matchAll(/<script[^>]+src="([^"]+)"/g)) {
        assert.match(src,/^\.{1,2}\//);
        assert.ok(readFileSync(new URL(src,base)).length);
    }
    assert.doesNotMatch(page+readFileSync(new URL('game.js',base),'utf8'),/CashLink|PaymentRequest|linkincash|checkout|\bfetch\s*\(/i);
});
