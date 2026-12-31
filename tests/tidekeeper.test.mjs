import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Tide,HZ,REEF_POSITION} from '../tidekeeper/engine.js';
import {reefs,species,bays,BAY_SIZE} from '../tidekeeper/reefs.js';
import {Journal,SAVE_KEY} from '../tidekeeper/storage.js';
import {guidance} from '../tidekeeper/guidance.js';

// Real gate inputs, measured from release in simulation ticks.
const routes=[
    {plan:['A'],total:3},
    {plan:['A'],total:3},
    {plan:['A','C'],total:4},
    {plan:['power','A','B'],total:3},
    {plan:['A'],total:7,turn:[150,'A']},
    {plan:['power','B','C'],total:8,turn:[336,'B']},
    {plan:[],total:4,turn:[330,'A']},
    {plan:['power'],total:5},
    {plan:['A','power'],total:2},
    {plan:['A','power'],total:4},
    {plan:['A','B','power'],total:5},
    {plan:['C','power'],total:7,turn:[384,'A','B']},
    {plan:['A','power'],total:3},
    {plan:[],total:5,turn:[372,'A','power']},
    {plan:[],total:4,turn:[180,'power']},
    {plan:['A','B'],total:2,turn:[120,'power']},
    {plan:['power','A','B'],total:4},
    {plan:['B','C'],total:7,turn:[360,'B','power']},
    {plan:['A'],total:3},
    {plan:['A','C'],total:5},
    {plan:['A'],total:3,turn:[234,'B']},
    {plan:['A'],total:6,turn:[120,'B']},
    {plan:['B'],total:6,turn:[498,'C','power']},
    {plan:['A','B'],total:7,turn:[252,'C']},
    {plan:[],total:3,turn:[150,'A']},
    {plan:['A'],total:3,turn:[300,'B']},
    {plan:['A'],total:6,turn:[180,'B']},
    {plan:['B'],total:2,turn:[120,'power'],again:[240,'A']},
    {plan:['A','B'],total:7,turn:[438,'C']},
    {plan:['A','B','power'],total:7,turn:[396,'A','B']},
];
function run(id,chunk=Infinity,extra=0) {
    const t=new Tide(id);
    const advance=ticks=>{
        while(ticks>0&&!t.done){
            const n=Math.min(ticks,chunk);
            t.advance(n/HZ);ticks-=n;
        }
    };
    const {plan,turn,again}=routes[id];
    for(let j=0;j<extra;j++)t.switch('A');
    for(const g of plan)assert.ok(t.switch(g));
    assert.ok(t.play());
    for(const change of [turn,again].filter(Boolean)){
        advance(change[0]-t.ticks);
        for(const gate of change.slice(1))assert.ok(t.switch(gate));
    }
    advance(40*HZ);
    return t;
}
test('all channels connect, homes match their species and the complete school starts on screen',()=>{
    assert.equal(reefs.length,routes.length);
    assert.equal(reefs.length,bays.length*BAY_SIZE);
    for(const [id,{nodes,groups,puffer}] of reefs.entries()){
        const t=new Tide(id);
        for(const [k,n] of Object.entries(nodes)){
            if(n.kind==='gate')assert.equal(new Set(n.arms).size,2);
            if(!['spring','gate','vortex'].includes(n.kind))assert.ok(species[n.kind]);
            assert.ok(n.x>0&&n.x<1000&&n.y>0&&n.y<480,k);
        }
        if(puffer)assert.ok(t.channels[t.block]);
        const {tide,current,urchin,shell,link,spring}=t.reef;
        if(link)assert.ok(new Set(link).size===2 && link.every(g=>t.gates.includes(g)));
        if(spring)assert.ok(t.gates.includes(spring.gate)&&spring.seconds>0);
        for(const g of [tide?.gate,spring?.gate].filter(Boolean))assert.ok(!link?.includes(g));
        if(tide&&spring)assert.notEqual(tide.gate,spring.gate);
        if(tide)assert.ok(t.gates.includes(tide.gate)&&Number.isInteger(t.period)&&t.period>0);
        if(current)assert.ok(t.channels[current]);
        if(shell)assert.ok(t.helpers>0);
        for(const item of [urchin,shell].filter(Boolean)){
            assert.ok(t.channels[item.edge] && item.position>0 && item.position<1);
        }
        for(const g of groups){
            assert.ok(Object.values(nodes).some(n=>n.kind===g.kind));
            assert.ok(nodes[g.start].to);
        }
        for(const a of t.agents)assert.ok(a.d>=0 && a.d<t.channels[a.edge].length);
        for(const edge of Object.values(t.channels)) {
            for(const [d,end] of [[0,edge.from],[edge.length,edge.to]]) {
                const p=edge.at(d);
                assert.ok(Math.hypot(p.x-nodes[end].x,p.y-nodes[end].y)<1e-8);
            }
            assert.ok(edge.points.every((p,i,list)=>i===0||p.d>list[i-1].d));
        }
    }
});
for(const [id,r] of reefs.entries()){
    test((id+1)+' '+r.name+' gives three stars and identical journeys at different render rates',()=>{
        const t=run(id);
        assert.equal(t.state,'won');
        assert.equal(t.moves,r.par);
        assert.equal(t.saved,routes[id].total);
        assert.equal(t.stars,3);
        assert.ok(t.agents.every(a=>a.arrived && r.nodes[t.channels[a.edge].to].kind===a.kind));
        for(const chunk of [.5,1,7,33]){
            const other=run(id,chunk);
            assert.equal(other.ticks,t.ticks);
            assert.equal(other.state,t.state);
            assert.deepEqual(other.agents,t.agents);
            assert.deepEqual(other.events,t.events);
        }
        const events=t.drain();
        assert.equal(events.filter(e=>e.type==='home').length,t.saved);
        assert.equal(events.at(-1).type,'won');
        assert.deepEqual(t.drain(),[]);
        assert.equal(t.undo(),false);
        assert.equal(t.switch('A'),false);
        assert.equal(t.play(),false);
    });
}
test('a gate swaps both currents, sends the turtle against the arrows, and cannot turn animals already past it',()=>{
    const t=new Tide(2);
    assert.equal(t.direction(t.channels['s-A']),1);
    assert.equal(t.direction(t.channels['u-A']),-1);
    assert.equal(t.direction(t.channels['A-B']),-1);
    t.switch('A');t.switch('C');
    assert.equal(t.direction(t.channels['A-B']),1);
    assert.equal(t.direction(t.channels['A-C']),-1);
    t.play();t.advance(4);
    assert.deepEqual(t.agents.map(a=>a.path.A),['B','B','C','C']);
    t.switch('A');t.advance(12);assert.equal(t.state,'won');
});
test('the leader commits once while its followers and the next species take different routes',()=>{
    const t=new Tide(4);
    t.switch('A');t.play();t.advance(2.5);
    assert.equal(t.agents[0].path.A,'f');
    assert.ok(t.agents.slice(1).every(a=>a.path.A===undefined));
    t.switch('A');t.advance(20);
    assert.equal(t.saved,7);
    assert.deepEqual(t.agents.map(a=>a.path.A),['f','f','f','f','f','j','j']);
    const wrong=new Tide(4);wrong.play();wrong.advance(12);
    assert.match(wrong.failure,/光魚.*月光珊瑚.*金羽礁/);
});
test('a closed passage backs up across two entrances without merging animals on the gate',()=>{
    const t=new Tide(5);
    t.switch('B');t.switch('C');t.play();t.advance(8);
    assert.equal(t.waiting,6);
    assert.equal(t.saved,2);
    const blocked=t.agents.filter(a=>!a.arrived);
    for(const a of blocked){
        const lane=t.channels[a.edge];
        if(a.edge===t.block)assert.ok(a.d>50 && a.d<lane.length*REEF_POSITION);
        else assert.ok(lane.length-a.d>55);
        for(const b of blocked){
            if(b!==a&&b.edge===a.edge)assert.ok(Math.abs(a.d-b.d)>50);
        }
    }
    const prior=blocked.map(a=>a.d);
    t.advance(.5);assert.deepEqual(blocked.map(a=>a.d),prior);
    t.switch('power');t.advance(.1);assert.ok(t.swollen);
    t.advance(.6);assert.ok(!t.swollen);
    t.advance(2.1);assert.equal(t.agents[0].path.B,'f');
    t.switch('B');t.advance(18);
    assert.equal(t.state,'won');
    assert.equal(t.saved,8);
});
test('the puffer can reinflate; animals that passed it stay downstream',()=>{
    const t=new Tide(3);
    for(const k of ['power','A','B'])t.switch(k);
    t.play();t.advance(4.95);
    const a=t.agents[0];
    assert.equal(a.edge,t.block);
    assert.ok(a.d>t.channels[t.block].length*REEF_POSITION);
    t.switch('power');t.advance(3.5);
    assert.ok(t.swollen);
    assert.notEqual(a.edge,t.block);
    assert.ok(t.waiting>0);
    t.switch('power');t.advance(15);assert.equal(t.state,'won');
});
test('deadline is counted only in motion; a failed round is frozen and a fresh attempt costs nothing',()=>{
    const t=new Tide(3);t.switch('A');t.switch('B');
    t.advance(100);assert.equal(t.ticks,0);
    t.play();t.advance(t.reef.limit-1/HZ);t.pause();
    const before=structuredClone(t.agents);
    t.advance(300);assert.deepEqual(t.agents,before);
    assert.equal(t.state,'paused');assert.ok(t.remaining>0);
    t.play();t.advance(1/HZ);assert.equal(t.state,'lost');
    assert.match(t.failure,/潮汐結束/);assert.equal(t.remaining,0);
    t.advance(120);assert.equal(t.stars,0);assert.equal(t.remaining,0);
    const fresh=new Tide(3);assert.equal(fresh.state,'ready');assert.equal(fresh.moves,0);
    assert.equal(run(3).stars,3);
});
test('undo rolls back time, earlier arrivals, school memory and tide together, including after failure',()=>{
    const t=new Tide(4);t.switch('A');t.play();t.advance(2.5);
    const before=structuredClone(t.agents);
    t.switch('A');t.advance(.4);t.switch('A');t.advance(10);
    assert.equal(t.state,'lost');assert.ok(t.saved>0);
    assert.ok(t.undo());assert.equal(t.state,'paused');
    assert.ok(t.undo());assert.equal(t.ticks,150);
    assert.deepEqual(t.agents,before);
    assert.equal(t.saved,0);assert.equal(t.failure,null);assert.deepEqual(t.drain(),[]);
    t.switch('A');t.play();t.advance(20);assert.equal(t.stars,3);
    const surge=new Tide(3);
    surge.switch('power');assert.ok(!surge.swollen);surge.undo();
    assert.ok(surge.swollen&&surge.strong);assert.equal(surge.state,'ready');
});
test('a vortex, a wrong habitat and extra gate moves give the appropriate feedback',()=>{
    const wrong=[/漩渦/,/漩渦/,/漩渦/,/漩渦/,/月光珊瑚/,/漩渦/,
        /漩渦/,/幼龜.*月光珊瑚/,/漩渦/,/水母.*海草床/,/漩渦/,/海膽/,
        /潮汐結束/,/潮汐結束/,/潮汐結束/,/潮汐結束/,/潮汐結束/,/光魚.*海扇林/,
        /漩渦/,/幼龜.*海扇林/,/漩渦/,/漩渦/,/漩渦/,/漩渦/,
        /漩渦/,/漩渦/,/漩渦/,/潮汐結束/,/水母.*海草床/,/光魚.*海草床/];
    for(let i=0;i<reefs.length;i++){
        const t=new Tide(i);t.play();t.advance(40);
        assert.equal(t.state,'lost');assert.equal(t.stars,0);
        assert.ok(t.agents.some(a=>a.caught)||t.remaining===0);
        assert.match(t.failure,wrong[i]);
    }
    assert.equal(run(0,4,2).stars,2);assert.equal(run(0,4,4).stars,1);
});
test('unknown controls do not count, invalid time is ignored, and the undo stack is bounded',()=>{
    const t=new Tide(0);assert.equal(t.switch('power'),false);assert.equal(t.switch('B'),false);
    assert.equal(t.moves,0);assert.equal(t.undo(),false);
    for(let i=0;i<70;i++)t.switch('A');
    for(let i=0;i<64;i++)assert.ok(t.undo());
    assert.equal(t.moves,6);assert.equal(t.undo(),false);
    t.play();for(const time of [-1,Infinity,NaN,0])t.advance(time);
    assert.equal(t.ticks,0);
});
test('the moon gate reverses exactly on the tick, independent of player moves or pause',()=>{
    const t=new Tide(6);
    t.play();t.advance(5-1/HZ);
    assert.equal(t.arm('A'),0);
    assert.equal(t.tideLeft,1/HZ);
    assert.deepEqual(t.agents.map(a=>a.path.A),['j','j',undefined,undefined]);
    t.pause();t.advance(30);
    assert.equal(t.ticks,299);
    t.play();t.advance(1/HZ);
    assert.equal(t.arm('A'),1);
    assert.equal(t.moves,0);
    assert.deepEqual(t.drain().filter(e=>e.type==='tide'),[{type:'tide',at:'A'}]);
    t.advance(.5);t.pause();t.switch('A');
    assert.equal(t.arm('A'),0);assert.equal(t.tideLeft,4.5);
    t.play();t.advance(4.5);
    assert.equal(t.arm('A'),1);assert.equal(t.moves,1);
    assert.deepEqual(t.agents.map(a=>a.path.A),['j','j','j','j']);
    t.advance(8);assert.equal(t.stars,3);
});
test('local flow changes only the marked inlet and the turtles can beat the tide',()=>{
    const slow=new Tide(7),fast=new Tide(7);
    fast.switch('power');
    for(const t of [slow,fast]){
        for(const edge of Object.values(t.channels)){
            if(edge.id!=='s-A')assert.equal(t.flow(edge),1);
        }
        t.play();t.advance(1);
    }
    assert.ok(fast.agents[0].d>slow.agents[0].d);
    assert.deepEqual(fast.agents.slice(3),slow.agents.slice(3));
    fast.advance(4);slow.advance(4);
    assert.ok(fast.agents.slice(0,3).every(a=>a.path.A==='t'));
    assert.ok(slow.agents.some(a=>!a.path.A));
    fast.advance(12);slow.advance(12);
    assert.equal(fast.stars,3);assert.match(slow.failure,/幼龜/);
});
test('the urchin forecast matches the first blocked tick and only the crossing line is dangerous',()=>{
    const t=new Tide(8);
    t.switch('A');t.play();
    assert.equal(t.patrol.blocked,false);
    const clearTicks=Math.floor(t.patrol.seconds*HZ);
    t.advance(clearTicks/HZ);
    assert.equal(t.patrol.blocked,false);
    t.advance(1/HZ);assert.equal(t.patrol.blocked,true);
    const forecast=t.patrol;
    t.pause();t.advance(4);assert.deepEqual(t.patrol,forecast);
    t.play();t.advance(12);
    assert.equal(t.state,'lost');assert.match(t.failure,/海膽/);
    const hit=t.agents.find(a=>a.caught),u=t.reef.urchin;
    assert.equal(hit.edge,u.edge);
    assert.equal(hit.d,t.channels[u.edge].length*u.position);
    assert.ok(t.undo());t.switch('A');t.switch('power');t.play();
    t.advance(10);assert.ok(t.patrol.blocked);
    assert.ok(t.agents.every(a=>a.d>t.channels[u.edge].length*u.position));
    t.advance(5);assert.equal(t.stars,3);
});
test('the last turtle opens the shell once and early arrivals wait in order',()=>{
    const t=new Tide(9);
    t.switch('A');t.switch('power');t.play();t.advance(6);
    assert.equal(t.waiting,2);assert.equal(t.helped,0);
    const front=t.agents[0],back=t.agents[1];
    assert.ok(front.d>back.d);
    const line=[front.d,back.d];
    t.advance(1.3);
    assert.equal(t.helped,1);assert.equal(t.shellOpen,false);
    assert.deepEqual([front.d,back.d],line);
    t.advance(.5);
    assert.equal(t.helped,2);assert.equal(t.shellOpen,true);assert.equal(t.waiting,0);
    assert.ok(front.d>line[0] && back.d>line[1] && front.d>back.d);
    t.advance(10);assert.equal(t.stars,3);
    assert.equal(t.drain().filter(e=>e.type==='open').length,1);
    const late=new Tide(9);
    late.switch('A');late.play();late.advance(20);
    assert.ok(late.shellOpen);assert.equal(late.saved,2);assert.match(late.failure,/潮汐結束/);
});
test('a school keeps its route through a tide change, while delayed jellies use the new outlet',()=>{
    const t=new Tide(10);
    const upstream=t.agents[3].d;
    for(const id of routes[10].plan)t.switch(id);
    t.play();t.advance(5);
    assert.equal(t.outlet('B','jelly'),'j');
    assert.equal(t.outlet('A','jelly'),'B');
    assert.deepEqual(t.agents.slice(0,3).map(a=>a.path.B),['f','f',undefined]);
    assert.equal(t.agents[3].d,upstream);
    t.advance(1);assert.equal(t.agents[2].path.B,'f');
    assert.ok(t.agents[3].d>upstream);
    t.advance(12);assert.equal(t.stars,3);
    assert.deepEqual(t.agents.slice(3).map(a=>a.path.B),['j','j']);
});
test('undo crosses a second tide and restores the waiting fish, shell, helpers and patrol',()=>{
    const t=new Tide(11);
    t.switch('power');t.switch('C');t.play();t.advance(6.4);
    t.switch('A');t.switch('B');t.advance(2.4);
    const snapshot=()=>[t.time,t.tideLeft,t.arm('A'),t.moves,t.strong,t.helped,t.patrol,t.waiting,t.agents];
    const before=structuredClone(snapshot());
    assert.equal(t.waiting,3);assert.equal(t.helped,1);assert.ok(!t.shellOpen);
    t.switch('power');t.advance(4);
    assert.equal(t.saved,5);assert.ok(t.shellOpen);assert.equal(t.waiting,0);
    assert.ok(t.undo());assert.equal(t.state,'paused');
    assert.deepEqual(snapshot(),before);assert.ok(!t.shellOpen);assert.deepEqual(t.drain(),[]);
    t.play();t.advance(12);assert.equal(t.stars,3);
    assert.equal(t.drain().filter(e=>e.type==='open').length,1);
});
function mock(value=null){
    const map=new Map([[SAVE_KEY,value],['casharcade-express-v1','unrelated']]);
    return {map,getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
}
test('choose any of the first twelve levels; 36 stars persist, a lower score never erases them',()=>{
    const store=mock(),j=new Journal(store);
    for(const id of [2,3,4,5,1,0,11,7,8,10,9,6])j.record(id,run(id).stars);
    j.record(2,1);j.record(11);
    const saved=new Journal(store);
    assert.equal(saved.total,36);assert.equal(saved.data.level,11);
    assert.equal(store.map.get('casharcade-express-v1'),'unrelated');
    assert.deepEqual([...store.map.keys()],[SAVE_KEY,'casharcade-express-v1']);
});
test('twelve-level saves keep out-of-order progress; only a win advances the new route',()=>{
    const legacy=[3,0,2,0,0,1,3,1,0,0,3,0];
    const store=mock(JSON.stringify({version:1,level:10,stars:legacy}));
    const book=new Journal(store);
    assert.equal(book.message,'');
    assert.equal(book.data.level,10);assert.equal(book.unlocked,12);
    assert.deepEqual(book.data.stars,[...legacy,...Array(18).fill(0)]);
    for(let i=0;i<=12;i++)assert.ok(book.available(i));
    for(const index of [-1,NaN,2.5,13,18,29,30]){
        assert.equal(book.available(index),false);book.record(index,3);
    }
    assert.equal(book.data.level,10);assert.equal(book.total,13);
    for(let id=12;id<30;id++){
        const j=new Journal(store);
        assert.equal(j.unlocked,id);
        j.record(id);
        assert.equal(j.unlocked,id);
        for(const score of [4,-1,1.1,NaN])j.record(id,score);
        assert.equal(j.data.stars[id],0);
        j.record(id,1);
        assert.equal(j.unlocked,Math.min(29,id+1));
    }
    const done=new Journal(store);
    assert.equal(done.data.level,29);assert.equal(done.cleared,24);
    assert.equal(done.total,31);assert.deepEqual(done.data.stars.slice(0,12),legacy);
    for(const id of reefs.keys())done.record(id,run(id).stars);
    done.record(29,1);done.record(19);
    const perfect=new Journal(store);
    assert.equal(perfect.cleared,30);assert.equal(perfect.total,90);
    assert.equal(perfect.data.level,19);
});
test('invalid campaign selections or gaps never overwrite the original save',()=>{
    for(const [level,skip] of [[14,0],[0,16],[29,29],[30,0]]){
        const stars=Array(30).fill(0);stars[skip]=1;
        const raw=JSON.stringify({version:1,level,stars}),store=mock(raw);
        const j=new Journal(store);
        assert.ok(j.message);j.record(12,1);
        assert.equal(j.unlocked,13);assert.equal(store.getItem(SAVE_KEY),raw);
    }
});
test('a seahorse can hold mid-inlet and release without slowing its neighbours or returning upstream',()=>{
    const t=new Tide(13);
    t.play();t.advance(2);
    const horse=t.agents[3],jelly=t.agents[0];
    const start=horse.d,other=jelly.d;
    assert.ok(t.held(horse));assert.ok(!t.held(jelly));
    t.switch('power');t.advance(.6);
    assert.ok(horse.d>start);assert.ok(jelly.d>other);
    const d=horse.d;t.switch('power');t.advance(3);
    assert.equal(horse.d,d);assert.ok(t.agents.slice(0,3).every(a=>a.path.A==='j'));
    t.switch('A');t.switch('power');t.advance(3);
    assert.equal(horse.edge,'A-h');
    t.switch('power');assert.equal(t.held(horse),false);
    assert.ok(t.held(t.agents[4]));
    t.advance(.8);assert.ok(horse.d>100);
    t.switch('power');
    t.advance(12);assert.equal(t.state,'won');
});
test('a linked pair is one move regardless of which endpoint was tapped and undoes atomically',()=>{
    for(const [id,r] of reefs.entries()){
        if(!r.link)continue;
        const a=new Tide(id),b=new Tide(id),original={...a.out};
        a.switch(r.link[0]);b.switch(r.link[1]);
        assert.equal(a.moves,1);assert.deepEqual(a.out,b.out);
        for(const key of a.gates)assert.equal(a.out[key],r.link.includes(key)?1-original[key]:original[key]);
        assert.ok(a.undo());assert.equal(a.moves,0);assert.deepEqual(a.out,original);
    }
    const t=new Tide(20);
    t.switch('B');t.play();t.advance(3.5);
    assert.match(guidance(t),/兩閘之間/);
    t.switch('A');t.advance(20);assert.equal(t.stars,3);
});
test('spring timing survives pause and undo; early closure cancels the old return',()=>{
    const t=new Tide(24);
    t.switch('A');assert.equal(t.returnLeft,3.5);
    t.advance(40);assert.equal(t.returnLeft,3.5);
    t.play();t.advance(1);t.pause();t.advance(99);
    assert.equal(t.returnLeft,2.5);assert.equal(t.arm('A'),1);
    t.switch('A');assert.equal(t.returnAt,0);assert.equal(t.arm('A'),0);
    t.play();t.advance(1.5);t.switch('A');t.advance(1);
    assert.equal(t.returnLeft,2.5);assert.ok(!t.drain().some(e=>e.type==='return'));
    assert.ok(t.undo());assert.equal(t.returnAt,0);assert.equal(t.time,2.5);
    assert.ok(t.undo());assert.equal(t.time,1);assert.equal(t.returnLeft,2.5);
    t.play();t.advance(2.5-1/HZ);assert.equal(t.arm('A'),1);
    t.advance(1/HZ);assert.equal(t.arm('A'),0);assert.equal(t.moves,1);
    assert.equal(t.drain().filter(e=>e.type==='return').length,1);
    t.advance(20);assert.match(t.failure,/漩渦/);assert.ok(t.undo());
    assert.equal(t.state,'ready');assert.equal(t.returnAt,0);
});
test('when a spring returns on the crossing tick the new outlet wins, with no change to committed animals',()=>{
    const t=new Tide(24);
    const edge=t.channels['s-A'];
    t.agents[0].d=edge.length-78*t.reef.spring.seconds+.1;
    t.switch('A');t.play();t.advance(3.5);
    assert.equal(t.agents[0].path.A,'x');
    assert.deepEqual(t.drain().map(e=>e.type),['return','turn']);
    const school=run(26);
    assert.ok(school.agents.slice(0,4).every(a=>a.path.B==='f'));
    assert.ok(school.agents.slice(4).every(a=>a.path.B==='j'));
    assert.equal(school.events.filter(e=>e.type==='return').length,1);
});
test('the final relay restores a closed shell and a returned spring when undoing changes',()=>{
    const t=new Tide(29);
    for(const id of routes[29].plan)t.switch(id);
    t.play();t.advance(6.6);
    assert.equal(t.returnAt,0);assert.ok(t.waiting>0);
    assert.match(guidance(t),/幼龜全過 C/);
    const snapshot=()=>structuredClone([t.ticks,t.waiting,t.out,t.agents,t.patrol,t.saved,t.returnAt]);
    const before=snapshot();
    t.switch('A');t.switch('B');t.advance(4);
    assert.ok(t.shellOpen);assert.ok(!t.returnAt);assert.ok(t.undo());assert.ok(t.returnAt);
    assert.ok(t.undo());assert.deepEqual(snapshot(),before);
    t.switch('C');t.switch('A');t.play();t.advance(25);assert.equal(t.stars,3);
});
test('a six-level save keeps its selection and scores when the second bay is added',()=>{
    const stars=[1,0,2,3,2,1],store=mock(JSON.stringify({version:1,level:4,stars}));
    const j=new Journal(store);
    assert.equal(j.message,'');assert.equal(j.data.level,4);
    assert.deepEqual(j.data.stars,[...stars,...Array(24).fill(0)]);
    j.record(7,3);
    const reload=new Journal(store);
    assert.equal(reload.data.level,7);
    assert.deepEqual(reload.data.stars,[...stars,0,3,...Array(22).fill(0)]);
    for(const [level,count] of [[6,6],[2,7],[12,12],[2,18]]){
        const value=JSON.stringify({version:1,level,stars:Array(count).fill(0)});
        const source=mock(value),invalid=new Journal(source);
        assert.ok(invalid.message);
        invalid.record(11,3);assert.equal(source.getItem(SAVE_KEY),value);
    }
});
test('invalid, unavailable or newer saves are preserved; the session stays playable without storage',()=>{
    for(const bad of ['null','bad json','{"version":3}','{"version":1,"level":-1,"stars":[0,0,0,0,0,0]}','{"version":1,"level":3,"stars":[0,0,0,0,0,4]}']){
        const store=mock(bad),j=new Journal(store);
        assert.ok(j.message);
        j.record(1,2);assert.equal(j.total,2);
        assert.equal(store.getItem(SAVE_KEY),bad);
    }
    for(const key of ['getItem','setItem']){
        const store=mock();store[key]=()=>{throw Error('disabled');};
        const j=new Journal(store);j.record(3,1);
        assert.ok(j.message);assert.equal(j.total,1);
    }
});
test('both hosting depths resolve the UI, artwork, modules, sounds and exit locally',()=>{
    const root=new URL('../',import.meta.url),read=file=>readFileSync(new URL(file,root),'utf8');
    const page=read('tidekeeper/index.html');
    for(const prefix of ['https://example.test/','https://example.test/CashArcade/']){
        const url=new URL('tidekeeper/',prefix);
        assert.equal(new URL(page.match(/class="brand" href="([^"]+)"/)[1],url).href,prefix);
        for(const [,path] of page.matchAll(/(?:src|href)="([^"#]+)"/g)){
            const target=new URL(path,url);
            assert.ok(target.href.startsWith(prefix));
            assert.ok(existsSync(new URL(target.href.slice(prefix.length),root)),path);
        }
    }
    const scripts=['engine','game','storage','reefs','renderer','creatures','hazards','guidance'].map(f=>read('tidekeeper/'+f+'.js')).join('\n');
    for(const [,path] of scripts.matchAll(/from '([^']+)'/g))assert.ok(existsSync(new URL('tidekeeper/'+path,root)));
    assert.doesNotMatch(page+scripts,/CashLink|linkincash|PaymentRequest|checkout|XMLHttpRequest|\bfetch\s*\(/i);
});
