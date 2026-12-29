import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, HZ, RAIL, DOCK, TAU, forecast, cargo, marker } from '../express/engine.js';
import { contracts, assess, objectives, GOLD_BONUS } from '../express/contracts.js';
import { Logbook, KEY } from '../express/storage.js';

import { inputs } from './express-rides.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const memory=data=>({
    value:data?JSON.stringify(data):null,writes:0,
    getItem(key){assert.equal(key,KEY);return this.value;},
    setItem(key,value){assert.equal(key,KEY);this.value=value;this.writes++;},
});

function send(t,tick) {
    assert.ok(t.ticks<=tick,'the previous car still had not landed at tick '+tick);
    t.advance((tick-t.ticks)/HZ);
    const aim=forecast(t);
    assert.ok(t.release());
    assert.equal(t.release(),false);
    assert.equal(forecast(t),null);
    t.advance(aim.duration);
    assert.equal(t.flight,null);
    const result=t.results.at(-1);
    const end=aim.path.at(-1);
    close(result.error,aim.error);
    close(result.x,end.x);
    close(result.y,end.y);
    close(Math.hypot(end.x,end.y),DOCK);
    assert.equal(result.reason,aim.reason);
    assert.equal(result.tick,tick+Math.round(aim.duration*HZ));
    return result;
}
function run(id=0,ticks=inputs[id],night=true) {
    const t=new Run(id,night);
    assert.ok(t.start());
    for(const tick of ticks)send(t,tick);
    return t;
}

for(const [id,route] of contracts.entries())test(route.name+' can be completed with three stars on the first pass',()=>{
    const n=route.loads.length;
    assert.equal(n,route.stops.length);
    assert.ok(route.goal<n && route.goal>=route.priority.length);
    assert.ok(route.priority.length>0 && route.priority.every(i=>i>0 && i<=n));
    assert.ok(route.rush<route.limit);
    assert.equal(objectives(route).length,3);
    if(route.winds)assert.equal(route.winds.length,n);
    const t=run(id);
    assert.equal(t.state,'done');
    assert.equal(t.perfects,n);
    assert.equal(t.score,n*100+5*n*(n-1)+(route.gold?.length??0)*GOLD_BONUS);
    assert.equal(t.medals,3);
    assert.deepEqual(assess(t),{stars:[true,true,true],missing:[],shortage:0,pending:0});
    assert.deepEqual(t.results.map((r,i)=>r.dock.priority?i+1:0).filter(Boolean),route.priority);
    assert.equal(t.drain().filter(e=>e.type==='finish').length,1);
    assert.equal(t.release(),false);
    assert.equal(t.dock,null);
});

test('missing a priority car fails even at quota, ordinary misses can still earn a rush star',()=>{
    const priority=run(0,[132,380,748,1045,1326]);
    const ordinary=run(0,[132,446,650,1045,1326]);
    assert.equal(priority.hits,ordinary.hits);
    assert.equal(priority.hits,priority.route.goal);
    assert.deepEqual(assess(priority).missing,[2]);
    assert.equal(priority.medals,0);
    assert.deepEqual(assess(ordinary).stars,[true,false,true]);
    const low=run(0,[5,446,650,960,1326]);
    assert.equal(low.hits,2);
    assert.deepEqual(assess(low).missing,[]);
    assert.equal(assess(low).shortage,2);
    assert.equal(low.passed,false);
});

test('deadline is inclusive at the last release and the flight may finish after closing',()=>{
    const t=run(0,inputs[0].slice(0,4));
    t.route={...t.route,limit:1326/HZ,rush:1326/HZ};
    t.advance((1326-t.ticks)/HZ);
    assert.equal(t.remaining,0);
    assert.equal(t.release(),true);
    assert.equal(t.sentAt,t.limit);
    t.advance(.5);
    assert.equal(t.state,'running');
    assert.equal(t.passed,false);
    assert.ok(t.flight);
    t.advance(50);
    assert.ok(t.time>t.limit);
    assert.equal(t.medals,3);
    assert.equal(t.drain().at(-1).type,'finish');
});

test('closing during an earlier flight settles it once, then counts only the unlaunched cars as pending',()=>{
    const t=new Run(0,true);
    t.start();
    t.advance(t.limit);
    assert.ok(t.release());
    t.advance(10);
    assert.equal(t.state,'done');
    assert.equal(t.index,1);
    assert.equal(t.sentAt,null);
    assert.equal(assess(t).pending,4);
    assert.equal(t.release(),false);
    assert.equal(t.dock,null);
    assert.equal(forecast(t),null);
    t.advance(5);
    assert.deepEqual(t.drain().map(e=>e.type),['depart','release','arrive','finish']);
});

test('waiting, pausing, background time and long frames do not bypass a contract clock',()=>{
    const t=new Run(1,true);
    assert.equal(t.remaining,24);
    t.advance(300);
    t.start();
    t.advance(1);
    t.release();
    t.advance(.25);
    t.pause();
    const before=JSON.stringify(t);
    t.advance(50);
    assert.equal(JSON.stringify(t),before);
    assert.equal(t.remaining,22.75);
    t.resume();
    t.advance(50);
    assert.equal(t.remaining,0);
    assert.equal(t.state,'done');
    assert.equal(t.results.length,1);
    assert.equal(t.medals,0);
    assert.equal(t.release(),false);
    const empty=new Run(4,true);
    empty.start();empty.advance(20+1/HZ);
    assert.equal(empty.state,'done');
    assert.equal(empty.results.length,0);
    assert.deepEqual(empty.drain().map(e=>e.type),['depart','finish']);
    assert.ok(empty.drill(0));
    assert.equal(empty.drill(1),null);
});

test('wind is horizontal, reverses across stops and only acts for the first half second',()=>{
    const t=new Run(4,true);
    assert.equal(cargo(t.route,0).wind,-70);
    assert.equal(cargo(t.route,1).wind,70);
    const vx=[];
    for(const gust of [-70,0,70]){
        const r=new Run(4,true);
        r.route={...r.route,winds:[gust]};
        r.start();r.release();r.advance(.5);
        vx.push(r.flight.vx);
        r.step();
        close(r.flight.vx,vx.at(-1)*(1-.22/HZ));
    }
    assert.ok(vx[0]<vx[1]-30 && vx[1]<vx[2]-30);
    close(vx[0]+vx[2],2*vx[1]);
    assert.equal(new Run(4).dock.wind,0);
});

test('wind forecasts reach the dock at every sampled angle, including opposing winds and magnets',()=>{
    for(const route of contracts.filter(c=>c.winds)) {
        for(let index=0;index<route.loads.length;index++){
            const speed=route.speed+index*13;
            for(let i=0;i<96;i++) {
                const tail=i*TAU/96,time=(i*23%97)*.2;
                const trial={route,index,speed,tail,time};
                const aim=forecast(trial);
                const end=aim.path.at(-1);
                assert.ok(aim.duration<3);
                close(Math.hypot(end.x,end.y),DOCK);
                assert.ok(Number.isFinite(marker(trial)));
            }
        }
    }
});

test('single-car practice recreates each approach and cannot change the source or official record',()=>{
    const source=run(4);
    const original=JSON.stringify(source);
    const storage=memory();
    const book=new Logbook(storage);
    for(const [i,tick] of inputs[4].entries()) {
        const trial=source.drill(i);
        assert.equal(trial.index,i);
        assert.equal(trial.limit,Infinity);
        assert.equal(trial.ticks,source.results[i-1]?.tick??0);
        assert.equal(trial.state,'ready');
        assert.ok(trial.start());
        const result=send(trial,tick);
        close(result.error,source.results[i].error);
        assert.equal(result.tick,source.results[i].tick);
        assert.equal(trial.state,'done');
        assert.equal(trial.passed,false);
        assert.equal(trial.medals,0);
        assert.equal(trial.release(),false);
        assert.equal(trial.drill(i),null);
        book.finish(trial);
    }
    assert.equal(storage.writes,0);
    assert.equal(JSON.stringify(source),original);
    assert.equal(source.drill(-1),null);
    assert.equal(source.drill(7),null);
    assert.equal(new Run(0,true).drill(0),null);
});

test('unlimited free-line and timeout drills preserve speed and never save a result',()=>{
    const free=run(0,[131,429,726,1016],false);
    const closed=run(0,[132,446]);
    closed.advance(30);
    assert.equal(closed.drill(3),null);
    const storage=memory();
    const book=new Logbook(storage);
    for(const original of [free,closed]){
        const t=original.drill(2);
        assert.equal(t.speed,t.route.speed+26);
        t.start();t.advance(6*TAU*RAIL/t.speed);
        assert.ok(t.release());
        t.advance(5);
        assert.equal(t.state,'done');
        assert.equal(t.results.length,1);
        assert.equal(t.medals,0);
        book.finish(t);
    }
    assert.equal(storage.writes,0);
});

test('the old logbook stays selectable, and only completed contracts unlock later shifts',()=>{
    const data=memory({version:1,selected:4,records:[{score:460,stars:3}]});
    const book=new Logbook(data);
    assert.equal(book.selected,4);
    assert.equal(book.night,false);
    assert.equal(book.unlocked,0);
    assert.equal(book.select(4,true),false);
    book.finish(run(4));
    book.finish(run(0,[132,380,748,1045,1326]));
    book.finish(run(0,[132]));
    assert.equal(data.writes,0);
    assert.equal(book.unlocked,0);
    for(const [id] of contracts.entries()) {
        assert.equal(book.unlocked,id);
        assert.equal(book.select(id,true),true);
        book.finish(run(id));
        const restored=new Logbook(data);
        assert.equal(restored.earned,(id+1)*3);
        assert.equal(restored.night,true);
        assert.equal(restored.shift,id);
        assert.equal(restored.selected,4);
        assert.equal(restored.unlocked,Math.min(id+1,contracts.length-1));
        assert.deepEqual(restored.records[0],{score:460,stars:3});
    }
    book.select(2);
    const fresh=new Logbook(data);
    assert.equal(fresh.night,false);
    assert.equal(fresh.selected,2);
    assert.equal(fresh.shift,contracts.length-1);
    assert.equal(fresh.earned,contracts.length*3);
    assert.equal(fresh.shifts[4].score,910);
});

test('rush and skill stars bank separately while score and fastest successful dispatch use independent records',()=>{
    const data=memory();
    const first=new Logbook(data);
    first.select(0,true);
    first.finish(run(0,[132,446,650,1045,1326]));
    assert.deepEqual(first.shifts[0],{score:420,stars:[true,false,true],fastest:1326});
    const again=new Logbook(data);
    const slower=run(0,[132,446,748,1045,2080]);
    assert.deepEqual(assess(slower).stars,[true,true,false]);
    again.finish(slower);
    again.finish(run(0,[132,380,748,1045,1310]));
    assert.deepEqual(new Logbook(data).shifts[0],{score:600,stars:[true,true,true],fastest:1326});
    assert.equal(again.records[0].score,0);
});

test('damaged or foreign saves do not open locked routes and blocked storage retains progress in memory',()=>{
    const data=memory({version:1,night:true,shift:4,shifts:[
        {stars:[true,'yes',8],fastest:-100,score:99999},
        {stars:[false,true,true]}, {stars:[true,true,true]},
    ]});
    const book=new Logbook(data);
    assert.equal(book.shift,0);
    assert.equal(book.earned,1);
    assert.equal(book.unlocked,1);
    assert.deepEqual(book.shifts[0],{stars:[true,false,false],fastest:0,score:0});
    assert.equal(book.select(2,true),false);
    const foreign=memory({version:2,night:true});
    const newer=new Logbook(foreign);
    newer.select(0,true);newer.finish(run());
    assert.ok(newer.message);
    assert.equal(foreign.writes,0);
    const blocked=new Logbook({getItem(){return null;},setItem(){throw Error('quota');}});
    blocked.finish(run());
    assert.equal(blocked.earned,3);
    assert.ok(blocked.message);
    assert.ok(blocked.select(1,true));
});
