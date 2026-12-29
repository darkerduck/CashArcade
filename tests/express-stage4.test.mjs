import test from 'node:test';
import assert from 'node:assert/strict';
import { HZ, Run, forecast } from '../express/engine.js';
import { contracts, ports, region } from '../express/contracts.js';
import { RelayLeg, fresh, timetable } from '../express/relay.js';
import { Logbook, KEY } from '../express/storage.js';
import { inputs, mainLine } from './express-rides.mjs';

function ride(train=new RelayLeg(),taps=inputs[train.id]) {
    assert.ok(train.start());
    for(const tick of taps) {
        train.advance((tick-train.ticks)/HZ);
        assert.equal(train.ticks,tick);
        assert.ok(train.release());
    }
    train.advance(60);
    assert.equal(train.state,'done');
    return train;
}
function storage(data) {
    let value=JSON.stringify(data);
    return {
        getItem(key){assert.equal(key,KEY);return value??null;},
        setItem(key,v){assert.equal(key,KEY);value=v;},
    };
}

test('the relay starts at the harbor and visits every contract before rotating advanced routes',()=>{
    const first=new RelayLeg(fresh(),true);
    assert.equal(first.express,false);
    assert.equal(first.limit,26);
    assert.equal(first.hp,3);
    const plans=Array.from({length:66},(_,i)=>timetable(i));
    assert.deepEqual(plans.slice(0,6).map(p=>p.id),[0,5,10,15,20,25]);
    assert.equal(new Set(plans.slice(0,30).map(p=>p.id)).size,30);
    assert.equal(new Set(plans.slice(30).map(p=>p.id)).size,18);
    for(const [i,plan] of plans.entries()){
        assert.equal(plan.lap,Math.floor(i/6)+1);
        assert.equal(region(plan.id),i%ports.length);
        assert.equal(plan.route,contracts[plan.id]);
        assert.equal(plan.standard-plan.express,3);
        assert.ok(plan.express>plan.route.rush && plan.standard<=plan.route.limit);
        if(i>=30)assert.ok(plan.id%5>=2);
        if(i>=48)assert.ok(plan.standard<=plans[i-18].standard);
    }
});

test('180 consecutive legs with full express cargo stay playable, including the shortest deadlines',()=>{
    let stop=fresh();
    const store=storage();
    for(let i=0;i<180;i++) {
        const book=new Logbook(store);
        if(i)assert.deepEqual(book.stop,stop);
        const leg=new RelayLeg(stop,true);
        book.clearStop();
        ride(leg);
        assert.ok(leg.passed);
        assert.ok(leg.sentAt<=leg.limit);
        assert.equal(leg.perfects,leg.total);
        assert.equal(leg.hp,3);
        assert.equal(leg.medals,0);
        assert.equal(leg.drill(0),null);
        book.finish(leg);
        stop=book.stop;
        assert.equal(stop.legs,i+1);
        assert.equal(stop.combo,stop.hits);
        assert.equal(stop.longest,stop.combo);
        assert.equal(book.earned,0);
        if(i===29)assert.deepEqual(stop,{legs:30,hp:3,score:58200,hits:187,perfects:187,goldHits:43,combo:187,longest:187});
    }
    assert.ok(JSON.stringify(stop).length<180);
});

test('cross-port chains retain their count while the score bonus caps at 100 and express expires',()=>{
    const first=ride(),second=ride(new RelayLeg(first.totals,true));
    assert.equal(first.score,600);
    assert.equal(second.combo,10);
    assert.deepEqual(second.results.map(r=>r.points),[225,240,255,270,285]);
    assert.equal(second.score,1875);
    const third=ride(new RelayLeg(second.totals));
    assert.equal(third.limit,26);
    assert.deepEqual(third.results.map(r=>r.points),[200,200,200,200,200]);
    assert.equal(third.score,2875);
    assert.equal(third.longest,15);
});

test('an express gold platform adds 75 points over an equally accurate ordinary delivery',()=>{
    const start={...fresh(),legs:4};
    const gold=ride(new RelayLeg(start,true));
    const normal=ride(new RelayLeg(start,true),mainLine[21]);
    assert.equal(gold.goldHits,3);
    assert.equal(normal.goldHits,0);
    assert.equal(normal.perfects,5);
    assert.equal(gold.score-normal.score,3*75);
    assert.equal(gold.totals.goldHits,3);
    assert.deepEqual(start,{...fresh(),legs:4});
});

test('ordinary misses cost one cell, priority misses two, and repair never exceeds three',()=>{
    const ordinary=ride(new RelayLeg(),[132,446,650,1045,1326]);
    const priority=ride(new RelayLeg(),[132,380,748,1045,1326]);
    assert.equal(ordinary.hp,2);
    assert.equal(ordinary.combo,2);
    assert.equal(ordinary.score,420);
    assert.equal(priority.hp,1);
    assert.equal(priority.combo,3);
    assert.equal(priority.score,430);
    assert.ok(priority.passed);
    assert.equal(priority.totals.legs,1);
    assert.equal(new RelayLeg(priority.totals).hp,2);
    assert.equal(new RelayLeg(priority.totals,true).hp,1);
    const repaired=ride(new RelayLeg(ordinary.totals));
    assert.equal(repaired.hp,3);
    assert.equal(new RelayLeg(repaired.totals).hp,3);
});

test('a fatal miss stops the train before later input or an idle timeout can change the score',()=>{
    const train=ride(new RelayLeg(),[0,340]);
    assert.equal(train.index,2);
    assert.equal(train.hp,0);
    assert.equal(train.expired,0);
    assert.equal(train.passed,false);
    assert.equal(train.totals.legs,0);
    assert.ok(train.time<5);
    assert.deepEqual(train.drain().map(e=>e.type),['depart','release','arrive','release','arrive','finish']);
    assert.equal(train.release(),false);
    train.advance(500);
    train.finish();
    assert.deepEqual(train.drain(),[]);
    assert.equal(forecast(train),null);
});

test('only unlaunched cars count against the deadline, including priority damage',()=>{
    const saved=ride(new RelayLeg(),inputs[0].slice(0,4));
    assert.equal(saved.expired,1);
    assert.deepEqual(saved.totals,{...fresh(),legs:1,hp:1,score:460,hits:4,perfects:4,longest:4});
    const lost=ride(new RelayLeg(),inputs[0].slice(0,3));
    assert.equal(lost.expired,2);
    assert.equal(lost.hp,0);
    assert.equal(lost.totals.legs,0);
    assert.equal(lost.score,330);
    const idle=ride(new RelayLeg(),[]);
    assert.equal(idle.hp,0);
    assert.equal(idle.expired,5);
    assert.equal(idle.totals.legs,0);
});

test('a release on the exact clock boundary lands once, with no second charge for that car',()=>{
    for(const count of [4,5]) {
        const t=new RelayLeg();
        t.plan.standard=inputs[0][count-1]/HZ;
        t.start();
        for(const tick of inputs[0].slice(0,count)){
            t.advance((tick-t.ticks)/HZ);
            assert.ok(t.release());
        }
        assert.equal(t.remaining,0);
        assert.equal(t.state,'running');
        assert.ok(t.flight);
        t.advance(2);
        assert.equal(t.hits,count);
        assert.equal(t.hp,count===4?1:3);
        assert.equal(t.expired,5-count);
        assert.equal(t.drain().filter(e=>e.type==='finish').length,1);
    }
});

test('an express flight survives pause and resumes with identical physics and damage',()=>{
    const start=ride().totals;
    const sequence=[5,...inputs[5].slice(1)];
    const reference=ride(new RelayLeg(start,true),sequence);
    const t=new RelayLeg(start,true);
    t.start();
    for(const tick of sequence) {
        while(t.ticks+4<tick)t.advance(1/30);
        t.advance((tick-t.ticks)/HZ);
        assert.ok(t.release());
        t.advance(.125);t.pause();
        const frozen=JSON.stringify(t);
        t.advance(80);
        assert.equal(t.release(),false);
        assert.equal(JSON.stringify(t),frozen);
        t.resume();
    }
    t.advance(10);
    assert.deepEqual(t.results,reference.results);
    assert.deepEqual(t.totals,reference.totals);
    assert.equal(t.hp,1);
    assert.equal(t.combo,4);
    assert.equal(t.longest,5);
});

test('an old logbook can suspend the relay, play another mode and consume the stop exactly once',()=>{
    const store=storage({version:1,selected:4,night:true,shift:1,records:[{score:460,stars:3}],
        shifts:[{score:600,stars:[true,true,true],fastest:1326}]});
    const book=new Logbook(store);
    assert.equal(book.stop,null);
    const first=ride(new RelayLeg(),[132,380,748,1045,1326]);
    book.finish(first);
    const again=new Logbook(store);
    assert.equal(again.shift,1);
    assert.equal(again.night,true);
    assert.equal(again.unlocked,1);
    assert.equal(again.earned,3);
    assert.equal(again.selected,4);
    assert.deepEqual(again.records[0],{score:460,stars:3});
    assert.deepEqual(again.shifts[0],{score:600,stars:[true,true,true],fastest:1326});
    assert.deepEqual(again.stop,first.totals);
    assert.ok(again.select(2));
    again.finish(ride(new Run(1,true)));
    const resumed=new Logbook(store);
    assert.equal(resumed.earned,6);
    const second=new RelayLeg(resumed.stop,true);
    resumed.clearStop();
    assert.equal(new Logbook(store).stop,null);
    assert.equal(second.hp,1);
    assert.equal(second.id,5);
    assert.equal(second.combo,3);
    assert.equal(second.score,430);
    resumed.finish(ride(second));
    const restored=new Logbook(store);
    assert.equal(restored.selected,2);
    assert.equal(restored.night,false);
    assert.equal(restored.earned,6);
    assert.equal(restored.unlocked,2);
    assert.deepEqual(restored.stop,second.totals);
    assert.equal(restored.stop.legs,2);
    assert.equal(restored.stop.combo,8);
    restored.clearStop();
    assert.equal(new Logbook(store).relay.legs,2);
    assert.equal(new Logbook(store).stop,null);
});

test('failures keep individual records including the last partial leg but never store a failed stop',()=>{
    const store=storage(),book=new Logbook(store);
    const first=ride();
    book.finish(first);
    const train=new RelayLeg(book.stop,true);
    book.clearStop();
    const before=store.getItem(KEY);
    book.finish(train);
    train.start();train.advance(.1);train.pause();
    book.finish(train);
    assert.equal(store.getItem(KEY),before);
    train.resume();
    for(const tick of inputs[5].slice(0,2)) {
        train.advance((tick-train.ticks)/HZ);
        train.release();
    }
    train.advance(30);
    book.finish(train);
    book.finish(ride(new RelayLeg(),[]));
    const restored=new Logbook(store);
    assert.equal(restored.stop,null);
    assert.deepEqual(restored.relay,{score:1065,legs:1,hits:7,longest:7,perfects:7,goldHits:0});
    assert.equal(restored.earned,0);
    assert.equal(restored.unlocked,0);
    assert.equal(restored.records[0].score,0);
});

test('invalid checkpoints are ignored without discarding free routes or individual records',()=>{
    const good=ride().totals;
    for(const bad of [{legs:-1},{hp:4},{hp:0},{legs:1.5},{score:9e17},{combo:9},{hits:0},
        {perfects:6},{goldHits:6},{longest:999},{legs:'3'},{combo:null},{hp:undefined}]) {
        const book=new Logbook(storage({version:1,selected:3,relay:{score:600,hits:-1,longest:'5'},stop:{...good,...bad}}));
        assert.equal(book.stop,null);
        assert.equal(book.selected,3);
        assert.equal(book.relay.score,600);
        assert.equal(book.relay.hits,0);
        assert.equal(book.relay.longest,0);
    }
});

test('foreign and write-blocked storage still allow a full relay and a retry in this tab',()=>{
    const newer=storage({version:2});
    for(const store of [newer,{getItem(){return null;},setItem(){throw Error('quota');}},
        {getItem(){throw Error('blocked');}}]) {
        const book=new Logbook(store);
        book.finish(ride());
        assert.ok(book.message);
        assert.equal(book.stop.legs,1);
        const next=new RelayLeg(book.stop);
        book.clearStop();
        book.finish(ride(next));
        assert.equal(book.relay.legs,2);
        assert.equal(book.relay.score,1450);
        assert.equal(book.stop.combo,10);
        book.clearStop();
        book.finish(ride(new RelayLeg(),[]));
        assert.equal(book.relay.longest,10);
        assert.equal(book.stop,null);
    }
    assert.equal(newer.getItem(KEY),'{"version":2}');
});
