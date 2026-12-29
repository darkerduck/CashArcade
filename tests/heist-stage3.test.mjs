import test from 'node:test';
import assert from 'node:assert/strict';
import { levels as campaignLevels, maxStars, regions } from '../heist/levels.js';
import { demonstration, inputs } from '../heist/demo.js';
import { Take, Session, HZ, LIMIT, RIGHT, DOWN, UP, USE, simulate, causeOf, failureHint, seconds } from '../heist/engine.js';
import { ALERT_TICKS, canSee, cone, occluders, patrol } from '../heist/security.js';
import { Campaign, earned, KEY } from '../heist/storage.js';
import { pack, unpack } from '../heist/timeline.js';
import { figures } from '../heist/overlay.js';

const levels=campaignLevels.slice(0,15);
const gallery=levels[5], midnight=levels[14];
const records=tapes=>tapes.map(tape=>({tape}));
function memory(stars=[]) {
    return {
        value:JSON.stringify({version:1,progress:stars.map(stars=>({stars}))}),
        getItem(k) {assert.equal(k,KEY);return this.value;},
        setItem(k,v) {assert.equal(k,KEY);this.value=v;},
    };
}
function perform(session,tape) {
    assert.ok(session.start());
    for (const mask of tape) {
        session.step(mask);
        if (session.take.done) break;
    }
}
function complete(campaign,id,fast=false) {
    const s=campaign.session(id);
    if (s.saved) assert.ok(s.clear());
    const film=demonstration(s.level,fast);
    for (const tape of film.tapes) {
        perform(s,tape);
        assert.equal(s.mode,'recorded',id+' · '+failureHint(s.take));
        assert.ok(s.save());
        campaign.checkpoint(s);
    }
    perform(s,film.tape);
    assert.equal(s.mode,'won',id+' · '+failureHint(s.take));
    assert.deepEqual(s.take.events,film.events);
    assert.ok(campaign.finish(s));
    assert.deepEqual(campaign.film(id).events,film.events);
    return s;
}

test('region unlocks require the preceding exit, including old five-slot saves',()=>{
    assert.equal(new Campaign(memory([7,7,7,7])).unlocked,5);
    const c=new Campaign(memory([7,7,7,7,0,7]));
    assert.equal(c.total,12);
    assert.equal(c.session(6),null);
    const saved=memory([1,1,1,1,1]);
    const old=new Campaign(saved);
    assert.equal(old.total,5);
    assert.equal(old.session(6).level,gallery);
    assert.equal(old.session(7),null);
    for(let id=6;id<=10;id++) complete(old,id);
    assert.equal(old.unlocked,11);
    const reloaded=new Campaign(saved);
    assert.equal(reloaded.session(11).level,levels[10]);
    assert.equal(reloaded.session(12),null);
    assert.equal(reloaded.progress[5].fewest,0);
});

test('15 playable levels, 45 stars and replayable progress through the real session lifecycle',()=>{
    assert.deepEqual(regions.slice(0,3),['鐘錶工坊','雨夜畫廊','中央金庫']);
    assert.equal(maxStars,campaignLevels.length*3);
    assert.equal(levels.length*3,45);
    const saved=memory(), c=new Campaign(saved);
    for (const l of levels) {
        assert.equal(c.unlocked,l.id);
        complete(c,l.id);
        if (l.id===4 || l.id===15) complete(c,l.id,true);
        assert.equal(c.total,l.id*3);
    }
    const restored=new Campaign(saved);
    assert.equal(restored.total,45);
    assert.equal(restored.current,15);
    assert.deepEqual(restored.progress[14],{stars:7,fastest:912,fewest:2});
    assert.equal(restored.session().records.length,3);
    for(const l of levels) assert.ok(restored.film(l.id).won);
});

test('the ten room definitions survive a JSON round trip with their original timings',()=>{
    for(const l of levels.slice(5)) {
        assert.equal(l.maxEchoes,l.id<=10?2:3);
        const restored=JSON.parse(JSON.stringify(l));
        for(const eye of restored.guards) {
            assert.equal(eye.keyframes[0][0],0);
            assert.ok(eye.hears.every(i=>restored.bells[i]));
            assert.ok(eye.keyframes.every(([t],i,a)=>t<=LIMIT && (!i || t>a[i-1][0])));
        }
        const demo=demonstration(l);
        const film=unpack(restored,pack(l,demo.tapes,demo),true);
        assert.deepEqual(film.events,demo.events);
    }
});

test('midnight shift supports four full recordings and the two-echo side passage',()=>{
    const four=demonstration(midnight,true), three=demonstration(midnight);
    assert.equal(four.tapes.length,3);
    assert.deepEqual(four.events.map(({tick,who,type})=>[tick,who,type]),[
        [180,1,'bell'],[360,2,'pull'],[360,2,'on'],[360,2,'open'],
        [572,3,'on'],[572,3,'open'],[600,0,'return'],[668,0,'cross'],[768,0,'watch'],[912,0,'exit'],
    ]);
    assert.equal(earned(four),5);
    assert.equal(seconds(four.tick),'7.60');
    assert.equal(three.tapes.length,2);
    assert.equal(three.last('bell').who,1);
    assert.equal(three.last('pull').who,1);
    assert.equal(three.last('pull').tick,414);
    assert.equal(earned(three),3);
    assert.equal(seconds(three.tick),'7.90');
    assert.equal(earned(three)|earned(four),7);
});

test('late bell, early release and leaving the vault pad each identify the responsible actor and time',()=>{
    const {tapes:[bell,power,plate],tape}=demonstration(midnight,true);
    const late=simulate(midnight,[bell.slice().fill(0,179).fill(USE,359,368),power,plate],tape);
    assert.deepEqual(causeOf(late),{type:'caught',who:2,link:0,tick:234});
    assert.match(failureHint(late),/1\.95.*分身 2.*警衛 1.*分身 1.*3\.00.*敲鈴/);
    const released=simulate(midnight,[bell,power.slice().fill(0,425),plate],tape);
    assert.deepEqual(released.alarm,{type:'laser',who:3,link:0,tick:432});
    assert.match(failureHint(released),/3\.60.*分身 3.*雷射.*3\.55.*分身 2.*斷電桿/);
    const early=simulate(midnight,[bell,power,plate.slice().fill(0,597).fill(DOWN,598,695)],tape);
    assert.deepEqual(causeOf(early),{type:'close',who:3,link:1,tick:624});
    assert.match(failureHint(early),/5\.20.*分身 3.*金庫板.*5\.38.*本體.*門/);
    for (const f of [late,released,early]) {
        assert.equal(f.won,false);
        assert.equal(earned(f),0);
    }
});

test('editing the second echo keeps the third silent through a live laser, then the actual trial stops at 3.60',()=>{
    const {tapes}=demonstration(midnight,true);
    const s=new Session(midnight,records(tapes));
    assert.ok(s.edit(1));
    const late=tapes[1].slice().fill(0,359,455);
    perform(s,late);
    assert.equal(s.mode,'recorded');
    assert.equal(s.take.actors.length,2);
    const frame=s.take.frames[432];
    assert.equal(frame.powered[0],false);
    assert.equal(frame.previews.length,1);
    assert.equal(figures(frame)[3],frame.previews[0]);
    assert.equal(figures(frame)[2],undefined);
    assert.equal(s.take.last('on',3),undefined);
    assert.equal(s.take.last('bell').who,1);
    const trial=s.candidate();
    assert.deepEqual(trial.alarm,{type:'laser',tick:432,who:3,link:0});
    assert.equal(earned(trial),0);
    assert.match(failureHint(trial),/3\.60.*分身 3.*雷射.*分身 2.*3\.80.*0\.20/);
    assert.ok(s.replay(trial));
    s.seek(432);
    assert.equal(s.frame.alarm,trial.alarm);
    s.review=null;
    assert.ok(s.cancel());
    assert.deepEqual(s.tapes,tapes);
    assert.ok(s.edit(0));
    assert.equal(s.frame.previews.length,2);
    perform(s,tapes[0]);
    assert.ok(s.save());
    assert.equal(s.tapes[1],tapes[1]);
    assert.equal(s.tapes[2],tapes[2]);
    assert.ok(s.edit(2));
    assert.equal(s.frame.previews.length,0);
    assert.equal(s.frame.copies.length,2);
});

test('a saved team that fails early still provides the complete original path when re-recording',()=>{
    const {tapes}=demonstration(midnight,true);
    tapes[1].fill(0,359,455);
    const session=new Session(midnight,records(tapes));
    assert.equal(session.candidate().tick,432);
    assert.ok(session.edit(1));
    perform(session,inputs());
    assert.equal(session.take.alarm,null);
    assert.equal(session.take.last('on',3),undefined);
    assert.equal(session.frame.previews[0].active,1);
    assert.equal(session.frame.previews[0].alert,0);
    assert.deepEqual(session.frame.powered,[false,false]);
    assert.equal(session.frame.tick,960);
});

test('identical inputs at 30, 60 and 144 FPS give the same alarm and identical replay frames',()=>{
    const {tapes,tape}=demonstration(midnight,true);
    const bad=tapes.map(t=>t.slice());
    bad[1].fill(0,359,455);
    for (const team of [tapes,bad]) {
        const reference=simulate(midnight,team,tape);
        for (const fps of [30,60,144]) {
            const s=new Session(midnight,records(team));
            s.start();
            // Split render frames at key transitions, as the browser handlers do.
            let tick=0;
            for(let frame=1;frame<=fps*8 && !s.take.done;frame++) {
                const end=frame*HZ/fps;
                while (tick<end) {
                    const start=Math.floor(tick);
                    let edge=start+1;
                    while(edge<end && tape[edge]===tape[start]) edge++;
                    const next=Math.min(end,edge);
                    s.advance((next-tick)/HZ,tape[start]);
                    tick=next;
                }
            }
            assert.equal(s.mode,team===bad?'failed':'won');
            assert.deepEqual(s.take.events,reference.events);
            assert.deepEqual(s.take.frames,reference.frames);
        }
    }
});

// Synthetic sightlines let us position the boundary between two exact ticks.
const eye=(overrides={})=>({range:5,half:25,hears:[],keyframes:[[0,-5.4,-1,90]],...overrides});
const room=(guards=[eye()])=>({...midnight,walls:[],bells:[],devices:[],guards});
const advance=(t,n)=>{for(let i=0;i<n;i++)t.step();};

test('47 ticks are safe, the 48th stops play even if two guards see the same actor',()=>{
    const take=new Take([],room([eye(),eye()]));
    advance(take,47);
    assert.equal(take.player.alert,47);
    assert.equal(take.done,false);
    advance(take,10);
    assert.deepEqual(take.alarm,{type:'caught',tick:48,who:0,link:0});
    assert.equal(take.tick,ALERT_TICKS);
    assert.equal(take.tick/HZ,.4);
});

test('a wall breaks the streak, two simultaneous quarter-second exposures are independent',()=>{
    const take=new Take([inputs()],room());
    advance(take,30);
    assert.deepEqual(take.actors.map(p=>p.alert),[30,30]);
    take.walls.push({x:-5.4,z:0,halfX:.7,halfZ:.08});
    take.step();
    assert.deepEqual(take.actors.map(p=>p.alert),[0,0]);
    assert.equal(take.last('hidden',1).tick,31);
    take.walls.pop();
    advance(take,30);
    assert.deepEqual(take.actors.map(p=>p.alert),[30,30]);
    assert.equal(take.alarm,null);
});

test('the gallery wall splits a run into two brief exposures and the floor cone clips to closed doors',()=>{
    const take=demonstration(levels[6]);
    assert.deepEqual(take.events.filter(e=>['seen','hidden'].includes(e.type)).map(e=>e.tick),[158,181,252,275]);
    const g=patrol(take.level,0)[0];
    assert.ok(!canSee(g,{x:0,z:.9},take.walls));
    const gate={x:0,z:-1.9,halfX:.75,halfZ:.1};
    const blockers=occluders([],[{gate}],[false]);
    assert.equal(cone(g,blockers,take.level.floor)[48][1],-2);
    assert.ok(!canSee(g,{x:0,z:.9},blockers));
    assert.ok(canSee(g,{x:0,z:.9},occluders([],[{gate}],[true])));
});

test('a previous route projected through sight and live laser for all eight seconds is inert',()=>{
    const level=room();
    level.devices=[{tile:midnight.devices[1].tile,laser:{x:-5.4,z:-2,endX:-5.4,endZ:3}}];
    const path=Array.from({length:LIMIT+1},()=>({...level.start,using:true,alert:0}));
    const t=new Take([inputs()],level,{edit:1,ghosts:[path]});
    for(const actor of t.actors) actor.x=3;
    advance(t,LIMIT);
    assert.equal(t.alarm,null);
    assert.deepEqual(t.events.map(e=>e.type),['timeout']);
    assert.ok(t.frames.every(f=>f.previews[0].alert===0));
    assert.equal(t.frames.length,961);
    const actual=new Take([inputs(),inputs(),inputs()],level,{trial:true});
    actual.actors[1].x=actual.actors[2].x=3;
    actual.step();
    assert.deepEqual(actual.alarm,{type:'laser',tick:1,who:3,link:0});
});

test('each of the four actors can end the mission without changing records, stars, film or tapes',()=>{
    const storage=memory(Array(14).fill(1));
    const c=new Campaign(storage);
    complete(c,15,true);
    const prior=storage.value;
    for(let who=0;who<=3;who++) {
        const s=new Session(room(),records([inputs(),inputs(),inputs()]));
        const copy=s.tapes.slice();
        s.take.actors.forEach((p,i)=>{if(i!==who)p.x=2;});
        s.start();
        s.advance(1,0);
        assert.equal(s.mode,'failed');
        assert.deepEqual(s.take.alarm,{type:'caught',tick:48,who,link:0});
        assert.equal(c.finish(s),0);
        assert.equal(storage.value,prior);
        assert.equal(c.total,16);
        assert.equal(s.take.frames.length,49);
        if(who) {
            assert.ok(s.edit(who-1));
            assert.equal(s.slot,who-1);
            assert.ok(s.cancel());
        } else assert.ok(s.retry());
        assert.deepEqual(s.tapes,copy);
    }
});

test('an alarm takes priority over the exit on tick 720, an exit on 719 cannot be reversed',()=>{
    const l=room([eye({keyframes:[[0,-5.4,-1,-90],[672,-5.4,-1,-90],[673,-5.4,-1,90]]})]);
    for (const tick of [720,719]) {
        const body=inputs([0,456,RIGHT],[456,463,USE],[tick-138,tick,UP]);
        const take=simulate(l,[inputs()],body);
        assert.equal(take.tick,tick);
        assert.ok(take.watch);
        assert.equal(take.won,tick===719);
        if (tick===720) {
            assert.deepEqual(take.alarm,{type:'caught',tick,who:1,link:0});
            assert.equal(take.last('exit'),undefined);
            assert.equal(earned(take),0);
        } else {
            advance(take,241);
            assert.equal(take.last('exit').tick,719);
            assert.equal(take.alarm,null);
        }
    }
});

test('a bell rings on the press edge, nearest sound wins, tied sounds use index, patrol resumes on schedule',()=>{
    const l=room([eye({hears:[0,1]})]);
    const tile={...midnight.start,halfX:.7,halfZ:.7};
    l.bells=[{tile,duration:12},{tile:{...tile,x:-3.4},duration:12}];
    const t=new Take([],l);
    for(let i=0;i<12;i++) t.step(USE);
    assert.equal(t.events.filter(e=>e.type==='bell').length,1);
    assert.equal(t.guards[0].bell,0);
    t.step(USE);
    assert.equal(t.guards[0].bell,-1);
    assert.equal(t.last('return').tick,13);
    const sounds=[{link:1},{link:0}];
    assert.equal(patrol(l,1,sounds)[0].bell,0);
    l.bells[0].tile={...tile,x:-7.4};
    assert.equal(patrol(l,1,sounds)[0].bell,0);
    l.bells[1].tile={...tile,x:-5.4};
    assert.equal(patrol(l,1,sounds.toReversed())[0].bell,1);
});

test('crossed beams have independent switches and a live beam checks the held remainder',()=>{
    const level=levels[12],run=demonstration(level);
    for(let i=0;i<2;i++) {
        const take=simulate(level,[run.tapes[1-i]],run.tape);
        assert.equal(take.alarm.type,'laser');
        assert.equal(take.alarm.link,i);
    }
    const s=new Session(levels[10],records([inputs([0,150,UP],[161,276,USE])]));
    s.start();
    s.advance(220/HZ,RIGHT);
    assert.ok(s.hold());
    assert.equal(s.mode,'failed');
    assert.equal(s.take.alarm.tick,277);
    assert.equal(s.records.length,1);
});

test('the powered identity gate lets only the live body cross, and echoes cannot take loot or exit',()=>{
    const l=levels[13], demo=demonstration(l);
    const take=simulate(l,[...demo.tapes,demo.tape],demo.tape);
    assert.ok(take.won);
    assert.ok(take.last('blocked',3));
    assert.equal(take.last('cross',3),undefined);
    assert.equal(take.last('cross',0).link,0);
    const film=demonstration(gallery);
    const team=simulate(gallery,[film.tape]);
    assert.equal(team.watch,false);
    assert.equal(team.won,false);
    assert.equal(team.last('watch'),undefined);
    assert.equal(team.last('exit'),undefined);
});
