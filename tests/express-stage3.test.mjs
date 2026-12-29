import test from 'node:test';
import assert from 'node:assert/strict';
import { contracts, ports, region, PER_PORT, GOLD_BONUS, assess } from '../express/contracts.js';
import { Run, HZ, GAP, DOCK, TAU, BOOST_HALF, GATE_PERIOD, OPEN_TICKS,
    traction, platform, forecast, cargo, marker } from '../express/engine.js';
import { Logbook, KEY } from '../express/storage.js';
import { inputs, mainLine } from './express-rides.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
function simulate(id,ticks=inputs[id],{trial=false,fps=0}={}) {
    const t=new Run(id,true,trial);
    const advanceTo=end=>{
        assert.ok(end>=t.ticks);
        let remaining=(end-t.ticks)/HZ;
        if(fps)while(remaining>1/fps){t.advance(1/fps);remaining-=1/fps;}
        t.advance(remaining);
        assert.equal(t.ticks,end);
    };
    t.start();
    for(const tick of ticks) {
        advanceTo(tick);
        const aim=forecast(t);
        assert.ok(aim);
        assert.ok(t.release());
        assert.equal(t.flight.gateOpen,aim.dock.open);
        assert.equal(t.release(),false);
        advanceTo(tick+Math.round(aim.duration*HZ));
        const result=t.results.at(-1);
        assert.equal(result.tick,t.ticks);
        assert.equal(result.bonus,aim.bonus);
        assert.equal(result.reason,aim.reason);
        near(result.dock.angle,(aim.alternate?aim.dock.bonus:aim.dock).angle);
        near(result.error,aim.error);
    }
    return t;
}

test('six distinct districts contain 30 complete contracts, priority manifests and valid signals',()=>{
    assert.equal(ports.length,6);
    assert.equal(PER_PORT,5);
    assert.equal(contracts.length,ports.length*PER_PORT);
    assert.equal(inputs.length,30);
    assert.equal(new Set(contracts.map(c=>c.name)).size,30);
    assert.equal(inputs.flat().length,187);
    for(const [id,c] of contracts.entries()) {
        assert.ok(ports[region(id)].tip);
        assert.match(c.loads,/^[NTMBGFX]{5,8}$/);
        assert.equal(inputs[id].length,c.loads.length);
        assert.equal([c.combo,c.precision,c.treasures].filter(Boolean).length,1);
        for(const indices of [c.priority,c.gold?.map(Math.abs),c.gates?.map(pair=>pair[0])]) {
            if(!indices)continue;
            assert.equal(new Set(indices).size,indices.length);
            assert.ok(indices.every(i=>Number.isInteger(i) && i>=1 && i<=c.loads.length));
        }
        for(const [,phase] of c.gates??[])assert.ok(Number.isInteger(phase) && phase>=0 && phase<GATE_PERIOD);
        if(c.treasures)assert.ok(c.treasures<=c.gold.length);
    }
});

test('a reverse train launches along the opposite tangent and still reports early and late in travel order',()=>{
    const r=new Run(5,true);
    assert.equal(r.dir,-1);
    const start=r.head;
    r.start();r.advance(.25);
    assert.ok(r.head<start);
    const tail=r.tail;
    assert.ok(r.release());
    near(r.tail,tail-GAP);
    const {x,y,vx,vy}=r.flight;
    near(x*vx+y*vy,0);
    assert.ok(x*vy-y*vx<0);
    assert.equal(simulate(5,[78]).results[0].reason,'early');
    assert.equal(simulate(5,[186]).results[0].reason,'late');
});

test('mirrored magnetic tracks have mirrored forecasts, including a moving target',()=>{
    const route=contracts[7];
    for(const index of [0,3,5])for(const offset of [-.3,-.13,.05,.19]) {
        const tail=route.stops[index]+offset;
        const args={index,speed:route.speed+13*index,time:1.8};
        const a={...args,tail,route:{...route,reverse:false}},b={...args,tail:-tail,route};
        const normal=forecast(a),reversed=forecast(b);
        near(normal.error,reversed.error);
        near(marker(a),-marker(b));
        assert.equal(normal.path.length,reversed.path.length);
        for(const [i,p] of normal.path.entries()) {
            near(p.x,reversed.path[i].x);near(p.y,-reversed.path[i].y);
        }
    }
});

test('a timed gate is inclusive at opening, exclusive at closing and resolved on arrival',()=>{
    const c=contracts[10];
    const open=tick=>platform(c,0,tick/HZ).open;
    for(const start of [45,45+GATE_PERIOD,45+2*GATE_PERIOD]){
        assert.equal(open(start-1),false);
        assert.equal(open(start),true);
        assert.equal(open(start+OPEN_TICKS-1),true);
        assert.equal(open(start+OPEN_TICKS),false);
    }
    assert.ok(open(113));
    const blocked=simulate(10,[113]);
    const result=blocked.results[0];
    assert.ok(Math.abs(result.error)<=result.dock.width);
    assert.equal(result.reason,'closed');
    assert.equal(result.hit,false);
    assert.equal(result.points,0);
    assert.equal(simulate(10,[114]).hits,1);
    assert.equal(platform(c,2,765/HZ).open,false);
    assert.equal(simulate(10).results[2].perfect,true);
});

test('an aligned closed gate interrupts the combo without producing broken glass or gold points',()=>{
    const t=new Run(29,true);
    t.route={...t.route,gates:[[1,155]]};
    t.start();t.advance(191/HZ);
    const predicted=forecast(t);
    assert.ok(predicted.alternate);
    assert.equal(predicted.dock.bonus.open,predicted.dock.open);
    assert.equal(predicted.blocked,true);
    t.release();
    assert.equal(t.flight.gateOpen,false);
    t.advance(2);
    assert.equal(t.goldHits,0);
    assert.equal(t.score,0);
    assert.equal(t.results[0].broken,false);
    assert.equal(t.combo,0);
    const pass=simulate(10,inputs[10].slice(0,2));
    pass.route={...pass.route,gates:[[3,200]]};
    pass.advance((765-pass.ticks)/HZ);
    assert.equal(pass.combo,2);
    assert.ok(pass.release());
    pass.advance(2);
    assert.equal(pass.results[2].reason,'closed');
    assert.equal(pass.combo,0);
});

test('paired boost zones accelerate from the locomotive, and the detached car keeps its release speed',()=>{
    const c=contracts[15];
    for(const phi of [c.boost,c.boost+Math.PI,c.boost-TAU]){
        near(traction(c,phi),.24);
        near(traction(c,phi+BOOST_HALF),0);
        near(traction(c,phi-BOOST_HALF+.14),.12);
        near(traction(c,phi+Math.PI/2),0);
    }
    assert.equal(traction(contracts[0],.4),0);
    const t=simulate(15,inputs[15].slice(0,2));
    t.advance((780-t.ticks)/HZ);
    near(t.boost,.24);
    near(t.speed,(c.speed+26)*1.24);
    const launchSpeed=t.speed;
    t.release();near(Math.hypot(t.flight.vx,t.flight.vy),launchSpeed);
    t.advance(.2);
    assert.ok(Math.hypot(t.flight.vx,t.flight.vy)<launchSpeed);
    assert.ok(t.speed!==launchSpeed);
});

for(const [no,ticks] of Object.entries(mainLine))test('contract '+no+' accepts either dock for priority cargo and awards the extra points only once',()=>{
    const id=Number(no)-1,c=contracts[id];
    const gold=simulate(id),normal=simulate(id,ticks);
    assert.deepEqual(assess(normal).stars,[true,false,true]);
    assert.equal(normal.goldHits,0);
    assert.equal(normal.perfects,normal.total);
    assert.equal(gold.goldHits,c.gold.length);
    assert.deepEqual(assess(gold).stars,[true,true,true]);
    assert.equal(gold.score-normal.score,gold.goldHits*GOLD_BONUS);
    for(const car of c.gold) {
        const index=Math.abs(car)-1;
        const a=gold.results[index];
        const dock=platform(c,index,a.tick/HZ);
        assert.equal(a.bonus,true);
        assert.ok(a.perfect);
        near(a.dock.angle,dock.bonus.angle);
        assert.ok(dock.bonus.width<=dock.width);
        assert.ok(Math.abs(dock.angle-dock.bonus.angle)*DOCK>dock.width+dock.bonus.width);
        assert.ok(Number.isFinite(marker({route:c,index,time:gold.time,speed:c.speed+index*13},true)));
        assert.equal(cargo(c,index).priority,a.dock.priority);
    }
});

test('a five-contract save can complete every district with independent free scores and maximum gold scores',()=>{
    const records=[{score:460,stars:3}];
    let value=JSON.stringify({version:1,records,selected:0,night:true,shift:4,shifts:inputs.slice(0,5).map((row,i)=>({
        score:simulate(i).score,stars:[true,true,true],fastest:row.at(-1)
    }))});
    const store={getItem:key=>{assert.equal(key,KEY);return value;},setItem:(key,v)=>{assert.equal(key,KEY);value=v;}};
    let log=new Logbook(store);
    assert.equal(log.earned,15);assert.equal(log.unlocked,5);assert.equal(log.shift,4);
    const original=value;
    assert.equal(log.select(29,true),false);
    log.finish(simulate(29));log.finish(simulate(5,inputs[5],{trial:true}));
    assert.equal(value,original);
    for(let id=5;id<30;id++){
        assert.ok(log.select(id,true));
        const t=simulate(id);
        log.finish(t);
        log=new Logbook(store);
        assert.equal(log.shifts[id].score,t.score);
        assert.equal(log.earned,(id+1)*3);
        assert.equal(log.shift,id);
        assert.deepEqual(log.records[0],records[0]);
    }
    assert.equal(log.unlocked,29);
    assert.equal(log.earned,90);
    assert.equal(log.shifts[29].score,1330);
});

test('reverse, boosted, windy, gated and bonus approaches repeat exactly in a drill at different frame rates',()=>{
    const reference=simulate(29);
    for(const fps of [30,60,144]){
        const t=simulate(29,inputs[29],{fps});
        assert.deepEqual(t.results,reference.results);
    }
    const trial=simulate(29,inputs[29],{trial:true});
    for(const [i,tick] of inputs[29].entries()){
        const r=trial.drill(i);
        assert.ok(r.trial && r.practice);
        r.start();r.advance((tick-r.ticks)/HZ);
        assert.ok(r.release());r.advance(.12);r.pause();
        const frozen=JSON.stringify(r);r.advance(200);
        assert.equal(JSON.stringify(r),frozen);
        r.resume();r.advance(3);
        assert.equal(r.results.length,1);
        assert.equal(r.results[0].tick,reference.results[i].tick);
        near(r.results[0].error,reference.results[i].error);
        assert.equal(r.results[0].bonus,reference.results[i].bonus);
        assert.equal(r.medals,0);
    }
});
