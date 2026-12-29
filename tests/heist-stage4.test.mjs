import test from 'node:test';
import assert from 'node:assert/strict';
import { levels, regions, maxStars } from '../heist/levels.js';
import { demonstration, inputs } from '../heist/demo.js';
import { Take, Session, simulate, HZ, LIMIT, RIGHT, UP, DOWN, USE, causeOf, failureHint, eventText } from '../heist/engine.js';
import { Campaign, KEY, earned } from '../heist/storage.js';
import { pack, unpack, intervals } from '../heist/timeline.js';
import { figures, subject } from '../heist/overlay.js';

const demo=id=>demonstration(levels[id-1]);
const handoffs=take=>take.events.filter(e=>e.type==='handoff');
function memory(cleared=0) {
    return {
        value:JSON.stringify({version:1,progress:Array.from({length:cleared},()=>({stars:1}))}),
        getItem(k) { assert.equal(k,KEY); return this.value; },
        setItem(k,v) { assert.equal(k,KEY); this.value=v; },
    };
}
function perform(s,tape) {
    assert.ok(s.start());
    for (const mask of tape) {
        s.step(mask);
        if (s.take.done) break;
    }
}
function record(s,tapes) {
    for (const tape of tapes) {
        perform(s,tape);
        assert.equal(s.mode,'recorded','level '+s.level.id+' slot '+s.slot);
        assert.ok(s.save());
    }
}

test('six districts contain five successive levels each, with up to four echoes',()=>{
    assert.deepEqual(regions,['鐘錶工坊','雨夜畫廊','中央金庫','空中車站','鏡像研究所','零點拍賣會']);
    assert.equal(maxStars,90);
    assert.deepEqual(levels.map(l=>l.id),Array.from({length:30},(_,i)=>i+1));
    for (const [i,l] of levels.entries()) {
        assert.equal(l.region,regions[Math.floor(i/5)]);
        if (l.id>=16) {
            assert.equal(l.maxEchoes,l.id<25?3:4);
            assert.equal(l.cues.length,l.roles.length);
            assert.ok(l.roles.length<=l.maxEchoes);
        }
    }
    assert.equal(new Set(levels.map(l=>l.name)).size,30);
});

test('the previous 15-stage save and single-star district boundaries unlock only the next room',()=>{
    for (const id of [15,20,25]) {
        const c=new Campaign(memory(id));
        assert.equal(c.total,id);
        assert.equal(c.unlocked,id+1);
        assert.ok(c.session(id+1));
        assert.equal(c.session(id+2),null);
    }
});

test('record all solutions in order, collect 90 stars, reload and replay every successful film',()=>{
    const store=memory();
    let c=new Campaign(store);
    for (const level of levels) {
        const {id}=level;
        assert.equal(c.unlocked,id);
        for (const fast of [4,15].includes(id)?[false,true]:[false]) {
            const s=c.session(id);
            if (s.saved) assert.ok(s.clear());
            const solution=demonstration(level,fast);
            record(s,solution.tapes);
            perform(s,solution.tape);
            assert.equal(s.mode,'won','stage '+id);
            assert.deepEqual(s.take.events,solution.events);
            assert.ok(c.finish(s));
        }
        assert.equal(c.progress[id-1].stars,7);
        assert.equal(c.total,3*id);
        if (id%5===0) c=new Campaign(store);
        assert.equal(c.unlocked,Math.min(id+1,30));
    }
    for (const {id} of levels) {
        const film=c.film(id), reference=demonstration(levels[id-1],true);
        assert.deepEqual(film.events,reference.events);
        assert.equal(film.tick,reference.tick);
        assert.ok(c.session(id));
    }
    assert.equal(c.total,90);
    assert.equal(c.session(31),null);
});

test('the recommended countdown for the final run leaves time for all three stars',()=>{
    for (const level of levels.slice(15)) {
        const d=demonstration(level);
        const start=Math.round((level.suggestedWait??0)*HZ);
        const route=inputs([start,start+456,RIGHT],[start+456,start+468,USE],[start+468,start+606,UP]);
        const t=simulate(level,d.tapes,route);
        assert.equal(earned(t),7,'stage '+level.id);
    }
});

test('same-tick A to B exchange is atomic in either actor order, one empty tick costs the handoff',()=>{
    const d=demo(16), first=d.tapes[0];
    const second=t=>inputs([t,t+130,RIGHT],[t+130,t+210,DOWN]);
    for (const tapes of [[first,second(231)],[second(231),first]]) {
        const t=simulate(d.level,tapes,d.tape);
        assert.equal(t.last('handoff').tick,400);
        assert.equal(t.last('close'),undefined);
        assert.equal(earned(t),7);
    }
    const gap=simulate(d.level,[first,second(232)],d.tape);
    assert.equal(gap.frames[400].powered[0],false);
    assert.equal(gap.frames[401].powered[0],true);
    assert.equal(gap.last('handoff'),undefined);
    assert.equal(gap.last('exitLocked').link,0);
    assert.equal(gap.exitLock,0);
    assert.equal(causeOf(gap).tick,400);
    assert.match(failureHint(gap),/還差 1 次交接/);
    assert.equal(earned(gap),0);
});

test('the station requires two transfers on one circuit, the auction has two independent relays',()=>{
    const d=demo(20);
    assert.deepEqual(handoffs(d).map(e=>[e.tick,e.from,e.who,e.end,e.count]),[[341,1,2,1,1],[508,2,3,0,2]]);
    const broken=simulate(d.level,d.tapes.slice(0,2),d.tape);
    assert.equal(broken.frames[507].circuits[0].transfers,1);
    assert.equal(broken.frames[508].circuits[0].transfers,0);
    assert.equal(broken.won,false);
    const pair=demo(28);
    assert.deepEqual(handoffs(pair).map(e=>[e.link,e.from,e.who]),[[0,1,3],[1,2,4]]);
    assert.equal(pair.frames[400].exitLock,1);
    assert.equal(pair.frames[401].exitLock,2);
    assert.equal(pair.exitLock,-1);
});

test('white stripes erase echoes for this run only and leave one-shot locks on',()=>{
    const d=demo(21), erased=d.last('erase');
    assert.equal(d.last('latch').tick,159);
    assert.equal(erased.tick,254);
    assert.ok(figures(d.frames[253])[1]);
    assert.equal(figures(d.frames[254])[1],undefined);
    assert.ok(d.frames[254].circuits[0].latched && d.open);
    const live=simulate(d.level,[],d.tapes[0]);
    assert.ok(!live.player.erased && live.open);
    const again=simulate(d.level,d.tapes);
    assert.equal(again.frames[0].copies[0].erased,false);
    assert.deepEqual(again.last('erase'),erased);
});

test('erasure releases a held switch on the same step even with the button still down',()=>{
    const room=levels[20];
    const level={...room,walls:[],devices:[{name:'桿',lever:true,exit:true,tile:{...room.start,halfX:1.2,halfZ:1}}],
        erasers:[{x:room.start.x+.5,z:room.start.z,halfX:.03,halfZ:.4}]};
    const t=simulate(level,[inputs([0,LIMIT,USE|RIGHT])]);
    const at=t.last('erase').tick;
    assert.ok(t.frames[at-1].open);
    assert.equal(t.last('release').tick,at);
    assert.equal(t.last('close').tick,at);
    assert.equal(t.frames[at].open,false);
    assert.equal(t.copy.held,-1);
    assert.equal(t.copy.active,-1);
    assert.equal(t.copy.x,t.frames[at].copy.x);
});

test('delay requires a continuous half second and never shows a canceled pulse as powered',()=>{
    const d=demo(23), due=156+HZ/2;
    assert.equal(d.frames[156].circuits[0].due,due);
    assert.equal(d.frames[due-1].open,false);
    assert.ok(d.frames[due].open);
    assert.deepEqual(intervals(d,1),[[due,d.tick]]);
    const interrupted=simulate(d.level,[inputs([0,144,UP],[155,214,USE])]);
    assert.equal(interrupted.last('cancelDelay').tick,due-1);
    assert.equal(interrupted.circuits[0].due,0);
    assert.equal(interrupted.last('open'),undefined);
    assert.deepEqual(intervals(interrupted,1),[]);
    assert.match(failureHint(interrupted),/倒數重置/);
    const retry=simulate(d.level,[inputs([0,144,UP],[155,214,USE],[220,LIMIT,USE])]);
    assert.equal(retry.last('open').tick,281);
    assert.deepEqual(intervals(retry,1),[[281,LIMIT]]);
    const shared=simulate(d.level,[inputs([0,144,UP],[155,203,USE]),inputs([0,144,UP],[193,LIMIT,USE])]);
    assert.deepEqual(intervals(shared,1),[]);
    assert.deepEqual(intervals(shared,2),[[due,LIMIT]]);
});

test('four saved echoes survive a reload, timeout, capture and two free retries',()=>{
    const store=memory(29), d=demo(30);
    const c=new Campaign(store), s=c.session(30);
    record(s,d.tapes);
    c.checkpoint(s);
    const loaded=new Campaign(store), crew=loaded.session();
    assert.equal(crew.recording,false);
    assert.deepEqual(crew.tapes,d.tapes);
    assert.equal(figures(crew.frame).filter(Boolean).length,5);
    const original=store.value;
    for (const [input,reason] of [[0,'timeout'],[RIGHT,'caught']]) {
        assert.ok(crew.start());
        crew.advance(8,input);
        assert.equal(crew.mode,'failed');
        assert.equal(crew.take.events.at(-1).type,reason);
        assert.equal(crew.take.events.at(-1).who,0);
        assert.equal(crew.save(),false);
        assert.equal(loaded.finish(crew),0);
        assert.ok(crew.retry());
        assert.equal(crew.frame.tick,0);
        assert.deepEqual(crew.tapes,d.tapes);
        assert.equal(store.value,original);
    }
    perform(crew,d.tape);
    assert.equal(loaded.finish(crew),7);
    assert.equal(loaded.unlocked,30);
    assert.deepEqual(loaded.film(30).events,d.events);
    assert.deepEqual(loaded.session(30).tapes,d.tapes);
});

test('saving a new second track preserves all other input edges but resimulates both later paths',()=>{
    const store=memory(24), c=new Campaign(store), d=demo(25), s=c.session(25);
    record(s,d.tapes);
    c.checkpoint(s);
    const original=structuredClone(c.drafts[25].echoes);
    assert.ok(s.edit(1));
    assert.equal(s.frame.copies.length,1);
    assert.equal(s.frame.previews.length,2);
    const poses=figures(s.frame);
    assert.equal(poses[2],undefined);
    assert.deepEqual(poses.slice(3),s.frame.previews);
    perform(s,inputs([200,344,UP]));
    const trial=s.candidate();
    assert.match(failureHint(trial),/分身 3 被門擋住.*分身 3 互動落空/);
    for (const who of [3,4]) {
        assert.equal(trial.last('blocked',who).link,1);
        assert.notEqual(trial.frames[270].copies[who-1].x,d.frames[270].copies[who-1].x);
        assert.equal(s.take.frames[270].previews[who-3].x,d.frames[270].copies[who-1].x);
    }
    assert.ok(s.save());
    c.checkpoint(s);
    const reloaded=new Campaign(store), after=reloaded.session();
    for (const i of [0,2,3]) {
        assert.deepEqual(reloaded.drafts[25].echoes[i],original[i]);
        assert.deepEqual(after.tapes[i],d.tapes[i]);
    }
    assert.notDeepEqual(after.tapes[1],d.tapes[1]);
    assert.deepEqual(simulate(d.level,after.tapes).events,trial.events);
    assert.equal(reloaded.total,24);
});

test('previews never trip a laser, a saved late cutoff can fail the entire final team',()=>{
    const d=demo(30), s=new Session(d.level,d.tapes.map(tape=>({tape})));
    assert.ok(s.edit(1));
    perform(s,d.tapes[1].slice().fill(0,359,455));
    assert.equal(s.mode,'recorded');
    assert.equal(s.take.alarm,null);
    const trial=s.candidate();
    assert.equal(trial.alarm.who,3);
    assert.equal(trial.alarm.type,'laser');
    assert.ok(s.save());
    perform(s,d.tape);
    assert.equal(s.mode,'failed');
    assert.deepEqual(s.take.alarm,trial.alarm);
    assert.equal(earned(s.take),0);
});

test('the last room has a bell, power cut, 3 to 4 handoff, lever and exit in sequence',()=>{
    const d=demo(30);
    const e=d.last('handoff');
    assert.deepEqual([d.last('bell').who,d.last('pull',2).link,e.from,e.who,d.last('pull',3).link],[1,0,3,4,2]);
    assert.deepEqual([d.last('bell').tick,d.last('pull',2).tick,e.tick,d.last('pull',3).tick,d.last('exit').tick],
        [180,360,691,751,904]);
    assert.equal(d.frames[690].circuits[1].owner,3);
    assert.equal(d.frames[691].circuits[1].owner,4);
    assert.equal(d.frames[691].exitLock,2);
    assert.equal(d.frames[751].exitLock,-1);
    assert.match(eventText(d.level,e),/5\.76 秒.*分身 3 → 分身 4/);
});

test('cinema speeds, scrubbing and six camera choices leave frames, stars and saved film untouched',()=>{
    const store=memory(29), c=new Campaign(store), s=c.session(30), d=demo(30);
    record(s,d.tapes);
    perform(s,d.tape);
    c.finish(s);
    const original=store.value, score=c.total;
    const film=c.film(30);
    assert.ok(s.replay(film));
    assert.equal(s.setSpeed(2),false);
    for (const speed of [.25,.5,1]) {
        const from=s.frame.tick;
        assert.ok(s.setSpeed(speed));
        s.advance(1,RIGHT);
        assert.equal(s.frame.tick,from+HZ*speed);
    }
    assert.equal(s.follow(5),false);
    for (const id of [-1,0,1,2,3,4]) {
        assert.ok(s.follow(id));
        for (const t of [691,180,359,360,0,751,755,691,904,0,691]) {
            s.seek(t);
            s.advance(1,UP|USE);
            assert.deepEqual(s.frame,d.frames[t]);
            assert.equal(subject(s.frame,id),id<0?null:id===0?s.frame.player:s.frame.copies[id-1]);
            assert.equal(c.finish(s),0);
        }
    }
    s.review.playing=true;
    s.advance(8,0);
    assert.equal(s.frame.tick,904);
    assert.equal(s.review.playing,false);
    assert.equal(s.retry(),false);
    s.review=null;
    c.finish(s);
    assert.equal(c.total,score);
    assert.equal(store.value,original);
    assert.equal(earned(film),7);
});

test('the fourth slot does not permit a third tape in a two-echo room',()=>{
    const {level,tapes}=demo(5);
    const extra=[...tapes,inputs()];
    assert.throws(()=>new Take(extra,level),RangeError);
    assert.equal(unpack(level,pack(level,extra)),null);
    const s=new Session(level);
    record(s,tapes);
    perform(s,inputs());
    assert.equal(s.mode,'failed');
    assert.equal(s.save(),false);
    assert.deepEqual(s.tapes,tapes);
});
