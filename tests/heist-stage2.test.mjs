import test from 'node:test';
import assert from 'node:assert/strict';
import { levels as campaignLevels, beamCycle } from '../heist/levels.js';
import { demonstration } from '../heist/demo.js';
import { Take, Session, simulate, causeOf, failureHint, eventText, onTile,
    LIMIT, HZ, UP, DOWN, LEFT, RIGHT, USE } from '../heist/engine.js';
import { pack, unpack, intervals } from '../heist/timeline.js';
import { Campaign, KEY, earned } from '../heist/storage.js';

const levels=campaignLevels.slice(0,5);
const [,bottom,handle,laser,relay]=levels;
const record=(...segments)=>{
    const tape=new Uint8Array(LIMIT);
    let tick=0;
    for (const [duration,mask=0] of segments) {
        tape.fill(mask,tick,tick+duration);
        tick+=duration;
    }
    return tape;
};
const plate=(tick=132)=>record([tick-132],[132,UP]);
const power=record([246,RIGHT],[714,USE]);
const inner=record([246,RIGHT],[150,UP]);
const run=(...tapes)=>tapes.map(tape=>({tape}));
const steps=(s,ticks,mask=0)=>s.advance(ticks/HZ,mask);

function store() {
    return {
        getItem(key) { assert.equal(key,KEY);return this.value; },
        setItem(key,value) { assert.equal(key,KEY);this.value=value; },
        read() { return JSON.parse(this.value); },
    };
}

function first(s) {
    const {level}=s;
    assert.ok(s.start());
    if(level===bottom) steps(s,80,DOWN);
    else steps(s,153,UP);
    if (level===handle) steps(s,7,USE);
    assert.ok(s.hold());
    assert.equal(s.mode,'ready');
    assert.equal(s.records.length,1);
    assert.ok(s.saved.open);
}
function second(s) {
    assert.ok(s.start());
    steps(s,246,RIGHT);
    if (s.level===relay) steps(s,150,UP);
    else steps(s,8,USE);
    assert.ok(s.hold());
    assert.equal(s.mode,'ready');
    assert.equal(s.records.length,2);
}
function escape(s,delay=0) {
    assert.ok(s.start());
    steps(s,delay);
    steps(s,456,RIGHT);
    steps(s,12,USE);
    steps(s,160,UP);
    assert.equal(s.mode,'won',s.level.name+' '+failureHint(s.take));
    assert.equal(s.take.tick,606+delay);
    assert.equal(s.take.last('watch').tick,457+delay);
    assert.equal(s.take.last('exit').tick,s.take.tick);
    assert.equal(s.take.last('timeout'),undefined);
}
function clearLevel(campaign,id) {
    const s=campaign.session(id);
    if (s.saved) assert.ok(s.clear());
    first(s);
    if(id===5) second(s);
    escape(s,id===4?174:id===5?84:0);
    campaign.finish(s);
    return s;
}
function through(n) {
    const db=store(), c=new Campaign(db);
    for (let id=1;id<=n;id++) clearLevel(c,id);
    return db;
}

test('鐘錶工坊｜六條示範路線都能離場，觀看示範不解鎖、不給星、不寫入錄影',()=>{
    for (const l of levels) {
        const db=through(l.id-1), c=new Campaign(db);
        const s=c.session(l.id);
        const previous=db.value;
        for (const fast of l.power?[false,true]:[false]) {
            const demo=demonstration(l,fast);
            assert.ok(demo.won && !demo.alarm);
            assert.equal(earned(demo),l.power ? fast?5:3 : 7);
            assert.ok(s.replay(demo));
            s.advance(8,RIGHT);
            assert.equal(c.finish(s),0);
            assert.equal(c.unlocked,l.id);
            assert.equal(c.progress[l.id-1].stars,0);
            assert.equal(db.value,previous);
            s.review=null;
        }
    }
});

test('鐘錶工坊｜五關獨立解法、逐關開鎖、重載完整分身、十五顆星與成功回放',()=>{
    const db=store();
    let c=new Campaign(db);
    assert.equal(c.unlocked,1);
    assert.equal(c.total,0);
    assert.equal(c.session(2),null);
    assert.deepEqual(levels.map(l=>l.maxEchoes),[1,1,1,2,2]);
    for (const l of levels) {
        const id=l.id;
        assert.equal(c.unlocked,id);
        assert.equal(c.session(id+1),null);
        let s=c.session(id);
        first(s);
        if (id===5) second(s);
        c.checkpoint(s);
        s.start();
        steps(s,56,DOWN);
        c=new Campaign(db);
        s=c.session();
        assert.equal(s.level.id,id);
        assert.equal(s.mode,'ready');
        assert.equal(s.frame.tick,0);
        assert.equal(s.records.length,id===5?2:1);
        escape(s,id===4?174:id===5?84:0);
        assert.equal(c.finish(s),id===4?3:7);
        assert.equal(c.unlocked,id+1);
        if(id===4) {
            c=new Campaign(db);
            s=c.session();
            second(s);
            escape(s);
            assert.equal(earned(s.take),5);
            assert.equal(c.finish(s),4);
        }
        c=new Campaign(db);
        assert.equal(c.total,id*3);
        const film=c.film();
        assert.deepEqual(film.events,s.take.events);
        assert.deepEqual(film.frames,s.take.frames);
        assert.equal(c.progress[id-1].stars,7);
    }
    assert.equal(c.session(6).level.id,6);
    assert.equal(c.session(7),null);
    const replay=c.session(1);
    assert.ok(replay.replay(c.film(1)));
    replay.advance(20,LEFT);
    assert.equal(c.finish(replay),0);
    assert.equal(c.total,15);
    assert.equal(c.unlocked,6);
});

test('鐘錶工坊｜通關一星就開下一關，重玩前關不跳關、不遺失紀錄',()=>{
    const c=new Campaign(store());
    const s=c.session();
    s.start();
    steps(s,270);
    steps(s,144,UP);
    s.hold();
    s.start();
    steps(s,654,RIGHT);
    steps(s,12,USE);
    steps(s,180,UP);
    assert.equal(s.mode,'won');
    assert.equal(c.finish(s),1);
    assert.equal(c.unlocked,2);
    assert.equal(c.session(3),null);
    clearLevel(c,1);
    assert.equal(c.total,3);
    assert.equal(c.unlocked,2);
    clearLevel(c,1);
    assert.equal(c.total,3);
});

test('鐘錶工坊｜精簡星和限時星可分次取得，最少人與最快紀錄各自保留',()=>{
    const db=through(4);
    const c=new Campaign(db);
    const s=c.session();
    const progress=c.progress[3];
    assert.deepEqual(progress,{stars:3,fastest:780,fewest:1});
    const original=db.value;
    s.start();
    steps(s,330,RIGHT);
    assert.equal(s.take.alarm.who,0);
    assert.equal(c.finish(s),0);
    assert.equal(db.value,original);
    s.retry();
    second(s);
    const trial=s.candidate();
    assert.ok(trial.trial);
    assert.equal(earned(trial),0);
    s.replay(trial);
    s.advance(8,0);
    assert.equal(c.finish(s),0);
    assert.equal(db.value,original);
    s.review=null;
    escape(s);
    assert.equal(c.finish(s),4);
    assert.deepEqual(progress,{stars:7,fastest:606,fewest:1});
    const updated=new Campaign(db);
    assert.equal(updated.total,12);
    const next=updated.session();
    escape(next,180);
    assert.equal(earned(next.take),1);
    assert.equal(updated.finish(next),0);
    assert.equal(updated.total,12);
    assert.equal(updated.progress[3].fastest,606);
    assert.equal(updated.film().tick,786);
    next.retry();
    next.start();
    steps(next,456,RIGHT);
    steps(next,504,USE);
    assert.equal(next.mode,'failed');
    assert.ok(next.take.watch);
    assert.equal(updated.finish(next),0);
    assert.equal(updated.film().tick,786);
});

test('鐘錶工坊｜把手要在範圍內按下，放開立即關門，留守補足按住狀態',()=>{
    const t=new Take(null,handle);
    for(let i=0;i<150;i++)t.step(UP|USE);
    assert.equal(t.last('miss').tick,1);
    assert.equal(t.open,false);
    t.step();
    t.step(USE);
    assert.ok(t.open);
    t.step();
    assert.equal(t.open,false);
    assert.equal(t.last('release').tick,153);
    t.step(USE);
    t.hold();
    assert.ok(t.tape.slice(153).every(mask=>mask===USE));
    assert.deepEqual(intervals(t,0),[[152,153],[154,960]]);
    const s=new Session(handle,run(t.tape));
    escape(s);
    assert.equal(earned(s.take),5);
    assert.equal(s.take.last('release',1).tick,153);
});

test('鐘錶工坊｜門從 2.00 改到 2.50，第 2 人仍在 3.00 按下，落空後不補按',()=>{
    const fixed=record([359,RIGHT],[32,RIGHT|USE],[569,USE]);
    const s=new Session(laser,run(plate(240),fixed));
    const original=s.candidate();
    assert.equal(original.last('pull',2).tick,360);
    assert.ok(original.powered[1]);
    const old=s.records[1];
    assert.ok(s.edit(0));
    s.start();
    steps(s,168);
    steps(s,132,UP);
    s.hold();
    const candidate=s.candidate();
    assert.equal(candidate.last('open',1).tick,300);
    assert.equal(candidate.last('blocked',2).tick,121);
    assert.equal(candidate.last('miss',2).tick,360);
    assert.equal(causeOf(candidate).tick,121);
    assert.match(failureHint(candidate),/1\.01 秒.*分身 2.*3\.00 秒.*斷電桿太遠/);
    assert.match(eventText(laser,candidate.last('miss')),/互動落空/);
    assert.equal(candidate.last('pull',2),undefined);
    assert.ok(onTile(candidate.copies[1],laser.power));
    assert.ok(!candidate.powered[1]);
    assert.ok(s.save());
    assert.equal(s.records[1],old);
    assert.equal(s.tapes[1],fixed);
    s.start();
    steps(s,960);
    assert.deepEqual(s.take.last('miss',2),candidate.last('miss',2));
    assert.equal(s.mode,'failed');
});

test('鐘錶工坊｜重錄第一人時第二人走舊路線但不踩板，取消與超時保留兩份原始輸入',()=>{
    const s=new Session(relay,run(plate(),inner));
    const old=s.tapes;
    const baseline=s.candidate();
    assert.ok(baseline.powered.every(Boolean));
    assert.ok(s.edit(0));
    s.start();
    steps(s,480);
    assert.equal(s.frame.copies.length,0);
    assert.deepEqual(s.frame.previews,[baseline.frames[480].copies[1]]);
    assert.ok(onTile(s.frame.previews[0],relay.inner));
    assert.deepEqual(s.frame.powered,[false,false]);
    assert.equal(s.take.events.length,0);
    steps(s,480);
    assert.equal(s.mode,'recorded');
    assert.deepEqual(s.tapes,old);
    s.cancel();
    assert.equal(s.tapes[0],old[0]);
    assert.equal(s.tapes[1],old[1]);
    assert.ok(s.edit(1));
    s.start();
    steps(s,200,RIGHT);
    assert.equal(s.frame.previews.length,0);
    assert.ok(s.frame.open);
    assert.equal(s.take.last('open',1).tick,132);
    s.cancel();
    assert.deepEqual(s.tapes,old);
    assert.ok(s.removeLast());
    assert.equal(s.tapes[0],old[0]);
    assert.ok(s.removeLast());
    assert.equal(s.removeLast(),false);
});

test('鐘錶工坊｜光束週期邊界、分身也會觸發全隊失敗，預覽不觸發，失敗重錄無法替換',()=>{
    const unsafe=record([420,RIGHT]);
    for(const t of [209,450,629]) assert.equal(beamCycle(laser.beam,t).active,false);
    for(const t of [210,449,630]) assert.equal(beamCycle(laser.beam,t).active,true);
    const s=new Session(laser,run(plate(),unsafe));
    const original=s.tapes;
    s.start();
    steps(s,960);
    assert.equal(s.mode,'failed');
    assert.equal(s.take.alarm.who,2);
    assert.ok(s.take.tick<LIMIT);
    assert.equal(s.take.last('timeout'),undefined);
    assert.ok(s.edit(0));
    s.start();
    steps(s,960);
    assert.equal(s.mode,'recorded');
    assert.equal(s.take.alarm,null);
    assert.ok(s.cancel());
    assert.ok(s.edit(1));
    s.start();
    steps(s,480,RIGHT);
    assert.equal(s.take.alarm.who,0);
    assert.equal(s.mode,'failed');
    assert.equal(s.save(),false);
    assert.deepEqual(s.tapes,original);
    assert.ok(s.cancel());
});

test('鐘錶工坊｜兩名分身共踩時一人離開仍開門，最後一人離開才關門',()=>{
    const leave=record([132,UP],[47],[132,DOWN]);
    const other=record([132,UP],[107],[132,DOWN]);
    const t=simulate(relay,[leave,other]);
    assert.equal(t.frames[180].open,true);
    assert.equal(t.frames[239].open,true);
    assert.equal(t.frames[240].open,false);
    assert.equal(t.last('close').who,2);
    assert.equal(t.events.filter(e=>e.type==='close').length,1);
});
test('鐘錶工坊｜本體和兩名分身在窄門中心相遇或留守，移動與單人路線一致',()=>{
    const l={...relay,start:{x:-3.3,z:.9},plate:{...relay.gate,halfX:5}};
    const t=new Take([record([1],[120,LEFT]),record()],l), alone=new Take(null,l);
    t.step();alone.step();
    t.copies[0].x=-.3;
    t.copies[1].x=l.gate.x;
    for(let i=1;i<=120;i++){
        t.step(RIGHT);alone.step(RIGHT);
        assert.deepEqual(t.player,alone.player);
        if(i===60) for(const p of t.actors)assert.ok(Math.abs(p.x-l.gate.x)<1e-7);
    }
});

test('鐘錶工坊｜第 5 關晚開外門會讓第二人錯過內板，只重錄第一人即可修復',()=>{
    const s=new Session(relay,run(plate(300),inner));
    s.start();
    steps(s,960,RIGHT);
    assert.equal(s.mode,'failed');
    assert.equal(s.take.powered[1],false);
    assert.match(failureHint(s.take),/分身 2.*外門/);
    const old=s.tapes[1];
    s.edit(0);
    s.start();
    steps(s,150,UP);
    s.hold();
    assert.ok(s.candidate().powered[1]);
    s.save();
    assert.equal(s.tapes[1],old);
    escape(s,84);
});

test('鐘錶工坊｜版本與輸入邊界驗證，過期錄影不影響解鎖和星星',()=>{
    const packed=pack(relay,[plate(),inner]);
    assert.deepEqual(unpack(relay,packed).map(x=>x.tape),[plate(),inner]);
    for(const patch of [
        {format:8},{level:3},{version:-1},{echoes:[[],[],[]]},
        {echoes:[[[960,1]]]},{echoes:[[[2,5],[1,4]]]},{echoes:[[[4,1],[4,2]]]},
        {echoes:[[[20.1,1]]]},{echoes:[[[20,32]]]},{echoes:[[[20,null]]]},
    ])assert.equal(unpack(relay,{...packed,...patch}),null);
    assert.equal(unpack({...relay,maxEchoes:5},{...packed,echoes:[[],[],[],[],[]]}),null);
    const db=through(3), data=db.read();
    data.films[2].finish++;
    data.drafts[3].version++;
    data.current=99;
    db.value=JSON.stringify(data);
    const c=new Campaign(db);
    assert.equal(c.unlocked,4);
    assert.equal(c.total,9);
    assert.equal(c.current,1);
    assert.equal(c.film(2),null);
    assert.equal(c.session(3).records.length,0);
    assert.ok(c.film(3).won);
});
test('鐘錶工坊｜儲存空間不足優先保留進度，唯讀、新格式與破損存檔不覆寫',()=>{
    const db=through(2), c=new Campaign(db);
    const original=db.setItem;
    db.setItem=function(k,v){if(JSON.parse(v).films)throw Error('quota');original.call(this,k,v);};
    c.persist();
    assert.match(c.notice,/回放/);
    assert.ok(db.read().drafts[2]);
    assert.equal(db.read().films,undefined);
    db.setItem=function(k,v){if(JSON.parse(v).drafts)throw Error('quota');original.call(this,k,v);};
    c.persist();
    assert.match(c.notice,/只保存/);
    assert.equal(new Campaign(db).total,6);
    db.setItem=original;
    for (const v of ['{"version":88}','not json']){
        db.value=v;
        const future=new Campaign(db);
        clearLevel(future,1);
        assert.ok(future.notice);
        assert.equal(db.value,v);
    }
    const blocked=new Campaign({getItem(){throw Error('denied');}});
    clearLevel(blocked,1);
    assert.equal(blocked.total,3);
    assert.ok(blocked.notice);
});
