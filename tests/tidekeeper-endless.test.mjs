import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Tide,HZ} from '../tidekeeper/engine.js';
import {reefs} from '../tidekeeper/reefs.js';
import {Journal,SAVE_KEY} from '../tidekeeper/storage.js';
import {Rescue,RESCUE_KEY,LIVES} from '../tidekeeper/endless.js';
import {currents,makeWave,STRETCH,verifyRoute} from '../tidekeeper/waves.js';

function store(value=null){
    const map=new Map([[RESCUE_KEY,value]]);
    return {getItem:key=>map.get(key)??null,setItem:(key,v)=>map.set(key,v)};
}
function play(round,chunk=Infinity){
    const {game,wave}=round;
    function until(tick){
        while(!game.done && game.ticks<tick)game.advance(Math.min(chunk,tick-game.ticks)/HZ);
    }
    for(const {tick,keys} of wave.steps){
        until(tick);
        for(const k of keys)assert.ok(game.switch(k));
        if(tick===0)assert.ok(game.play());
    }
    until(60*HZ);
    assert.equal(game.state,'won');
    assert.equal(game.saved,game.agents.length);
    return game;
}
test('the campaign is unchanged and every wave is reproducible independently of visit order',()=>{
    const original=structuredClone(reefs);
    const sequence=[1,3,9,15,18,19,24,35,1337,1000000];
    const draw=n=>makeWave(8796,n);
    const routes=sequence.map(draw);
    assert.deepEqual(sequence.reverse().map(draw).reverse(),routes);
    assert.deepEqual(reefs,original);
    const maps=new Set(Array.from({length:24},(_,i)=>JSON.stringify(makeWave(i,2).reef.nodes)));
    assert.ok(maps.size>20);
});
test('every three waves progress to a new pool, then shuffle advanced layouts without repeats per deck',()=>{
    for(const seed of [0,1,12,0xffffffff]){
        let last=Infinity;
        for(const [tier,pool] of currents.entries()){
            const distinct=new Set();
            for(let j=1;j<=STRETCH;j++){
                const wave=makeWave(seed,tier*STRETCH+j);
                assert.equal(wave.tier,tier);
                assert.equal(wave.mixed,false);
                assert.ok(pool.routes.includes(wave.layout+1));
                assert.equal(wave.slack,pool.slack);
                distinct.add(wave.layout);
            }
            assert.ok(pool.slack<last);last=pool.slack;
            assert.equal(distinct.size,STRETCH);
        }
        const late=Array.from({length:17},(_,i)=>makeWave(seed,i+19));
        assert.equal(new Set(late.map(x=>x.layout)).size,late.length);
        assert.ok(late.every(x=>x.mixed && x.slack<=3 && x.slack>=2));
        assert.equal(makeWave(seed,24).slack,2);
        assert.equal(makeWave(seed,1000).slack,2);
    }
});
test('generated waves need input, allow a margin on timed turns and cover all 30 layouts',()=>{
    const layouts=new Set(),features=new Set(),kinds=new Set();
    for(let seed=0;seed<12;seed++){
        for(let n=1;n<=36;n++){
            const {reef,steps,layout,slack}=makeWave(seed,n);
            layouts.add(layout);
            for(const key of ['tide','urchin','shell','link','spring','puffer','current'])if(reef[key])features.add(key);
            for(const {kind} of reef.groups)kinds.add(kind);
            assert.ok(reef.par>=1);
            assert.ok(reef.tip.includes('放流'));
            assert.equal(verifyRoute(reef,[{tick:0,keys:[]}]),null);
            for(const ticks of steps.length>1?[-18,0,18]:[0]){
                const time=verifyRoute(reef,steps,ticks);
                assert.ok(time>0 && time<=reef.limit-slack,'seed '+seed+' wave '+n);
            }
            const t=new Tide(-1,reef);
            assert.ok(t.agents.length>=2 && t.agents.length<=12);
            assert.ok(t.agents.every(a=>a.d>=0 && a.d<=t.channels[a.edge].length-45));
            const ends=Object.values(reef.nodes).filter(n=>!n.to&&!n.arms);
            for(const a of ends)for(const b of ends)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=100);
        }
    }
    assert.equal(layouts.size,reefs.length);
    assert.equal(features.size,7);assert.equal(kinds.size,4);
});
test('50 waves stay in sync after reload, even with different time chunks and a long shell queue',()=>{
    const storage=store(),a=new Rescue(storage);
    let total=0;
    a.start(31415);
    for(let i=1;i<=50;i++){
        const other=new Rescue(storage);
        assert.equal(other.message,'');
        const round=a.round,copy=other.resume();
        assert.equal(round.run.wave,i);
        assert.equal(round.game.saved,0);
        const one=play(round),two=play(copy,1);
        assert.deepEqual(one.agents,two.agents);
        assert.equal(one.time,two.time);
        assert.deepEqual(one.events,two.events);
        total+=one.saved;
        assert.equal(a.finish(one),true);
        assert.equal(a.finish(one),false);
        assert.equal(a.active.saved,total);
        assert.equal(a.active.wave,i+1);
        assert.deepEqual(a.best,{saved:total,waves:i,streak:i});
        assert.ok(a.resume());
        assert.equal(a.finish(one),false);
    }
});
test('only a complete wave scores, wrong habitats and partial rescues cost exactly one life',()=>{
    const book=new Rescue(store());
    let round=book.start(31415);
    assert.equal(book.finish(round.game),false);
    assert.ok(book.finish(play(round)));
    const score=book.active.saved;
    const old=book.resume();
    // On this split map send only the turtles home.
    const t=old.game;
    for(const k of old.wave.steps[0].keys)if(k!=='B')t.switch(k);
    t.play();t.advance(40);
    assert.equal(t.state,'lost');assert.ok(t.saved>0);
    assert.equal(book.finish(t),true);assert.equal(book.finish(t),false);
    assert.equal(book.active.lives,LIVES-1);
    assert.equal(book.active.saved,score);assert.equal(book.active.streak,0);
    assert.equal(book.active.wave,2);
    const retry=book.resume();
    assert.deepEqual(retry.wave,old.wave);
    assert.equal(retry.game.saved,0);assert.equal(retry.game.moves,0);
    assert.equal(book.finish(play(retry)),true);
    assert.equal(book.best.waves,2);assert.equal(book.best.streak,1);
    assert.ok(book.best.saved>score);
});
test('running out of lives clears only the checkpoint and a new game keeps independent records',()=>{
    const storage=store(),book=new Rescue(storage),journal=new Journal(storage);
    journal.record(12,2);journal.record(13);
    const campaign=storage.getItem(SAVE_KEY);
    book.start(388);
    for(let i=1;i<=8;i++){
        book.finish(play(book.round));book.resume();
    }
    const best={...book.best};
    for(let i=LIVES-1;i>=0;i--){
        const game=book.resume().game;
        game.play();game.advance(45);
        assert.equal(game.state,'lost');
        assert.ok(book.finish(game));
        assert.equal(book.round.result.lives,i);
        assert.equal(book.round.result.saved,best.saved);
        assert.deepEqual(book.best,best);
    }
    assert.equal(book.active,null);
    assert.equal(book.resume(),null);
    const fresh=new Rescue(storage);
    assert.equal(fresh.active,null);
    fresh.start(44);
    assert.deepEqual(fresh.active,{wave:1,lives:3,saved:0,streak:0,seed:44});
    fresh.finish(play(fresh.round));
    assert.deepEqual(fresh.best,best);
    assert.equal(storage.getItem(SAVE_KEY),campaign);
});
test('invalid, newer or unavailable storage stays untouched and a session can continue',()=>{
    const base={version:1,best:{saved:4,waves:1,streak:1},active:{seed:1,wave:2,saved:4,lives:1,streak:1}};
    const invalid=[{version:2},null,{}, {...base,best:{saved:1,waves:7,streak:9}}];
    for(const patch of [{seed:-1},{seed:4294967296},{wave:4},{wave:0},{lives:0},{lives:4},{streak:2},{saved:10},{saved:1.5}]){
        invalid.push({...base,active:{...base.active,...patch}});
    }
    for(const raw of ['bad json',...invalid.map(x=>JSON.stringify(x))]){
        const storage=store(raw),book=new Rescue(storage);
        assert.ok(book.message);
        book.start(17);assert.ok(book.finish(play(book.round)));
        assert.equal(book.active.wave,2);assert.equal(storage.getItem(RESCUE_KEY),raw);
    }
    for(const method of ['getItem','setItem']){
        const storage=store();
        storage[method]=()=>{throw Error('disabled')};
        const book=new Rescue(storage);
        book.start(11);
        assert.ok(book.message);book.finish(play(book.round));
        assert.equal(book.resume().run.wave,2);
    }
});
test('the endless entry, display and game code use local resources without payment or network requests',()=>{
    const read=file=>readFileSync(new URL('../tidekeeper/'+file,import.meta.url),'utf8');
    assert.match(read('index.html'),/id="endless"/);
    assert.match(read('endless.css'),/rescue-stats/);
    const files=['endless.js','waves.js','game.js'].map(read).join('\n');
    assert.doesNotMatch(files,/CashLink|PaymentRequest|XMLHttpRequest|\bfetch\s*\(/i);
    assert.match(files,/mode.*endless/);
});
