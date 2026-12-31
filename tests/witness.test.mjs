import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { stories } from '../witness/cases.js';
import { rooms, letters, cast } from '../witness/rooms.js';
import { mystery } from '../witness/random.js';
import { Records, KEY } from '../witness/records.js';
import { LIMIT, openBook, awaken, possible, options, check, verdict, key, toggle } from '../witness/engine.js';
import { profile, notesForStep } from '../witness/score.js';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const memory = (initial=null) => ({
    value:initial,
    getItem(k) { assert.equal(k,KEY); return this.value; },
    setItem(k,v) { assert.equal(k,KEY); this.value=v; }
});
const answers = '22 23 11 32 32 22 23 12 32 33 32 13 43 22 42 21 22 33 41 33 22 11 33 31 42 22 13 31 42 32'.split(' ');
// One hand-selected route per case. These use object numbers as seen by a player.
const routes = '36 14 13 12 136 24 146 23 145 16 12 25 156 124 126 126 46 236 123 45 123 145 126 12 234 145 25 12 246 245'.split(' ');
function solve(file, digits, answer) {
    const b = openBook();
    for (const n of digits) assert.ok(awaken(file,b,+n-1));
    b.cited = [...b.heard];
    b.person = +answer[0]-1;
    b.method = +answer[1]-1;
    return b;
}

test('cabinet 28, images, free play and relative imports at both hosting depths', () => {
    const html = read('witness/index.html');
    assert.match(read('index.html'),/28 \/ THE MIDNIGHT WITNESS[\s\S]*?午夜物證社[\s\S]*?href="\.\/witness\/"/);
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size,ids.length);
    for (const [,target] of html.matchAll(/<use href="#([^"]+)"/g)) assert.ok(ids.includes(target));
    assert.match(html,/<a class="brand" href="\.\.\/"/);
    assert.doesNotMatch(html+read('witness/game.js'),/cashlink|checkout|payment\.js/i);
    for (const prefix of ['/','/CashArcade/']) {
        for (const part of ['index.html','style.css','game.js','engine.js','records.js','random.js','rooms.js','cases.js','score.js']) {
            const base = new URL('https://test.invalid'+prefix+'witness/'+part);
            for (const [,link] of read('witness/'+part).matchAll(/(?:src="|href="|from '|url\()(\.\.?\/[^'")\s]+)['")]/g)) {
                const url = new URL(link,base);
                assert.ok(url.pathname.startsWith(prefix));
                assert.ok(existsSync(new URL('../'+url.pathname.slice(prefix.length), import.meta.url)),link);
            }
        }
    }
    for (const asset of ['assets/covers/witness','witness/cover','witness/faces',...rooms.map(r=>'witness/'+r.id)]) {
        assert.match(read(asset+'-prompt.txt'),/ImageGen/);
        const bytes = readFileSync(new URL('../'+asset+'.jpg',import.meta.url));
        assert.equal(bytes.readUInt16BE(0),0xffd8);
        assert.ok(bytes.length>100000 && bytes.length<1000000);
    }
});
test('six districts have distinct scenes, actors, accessible hotspots and case arcs', () => {
    assert.equal(stories.length,30);
    assert.equal(new Set(stories.map(f=>f.title)).size,30);
    assert.equal(new Set(rooms.map(r=>r.image)).size,6);
    assert.equal(new Set(letters).size,6);
    assert.equal(new Set(cast.map(c=>c.face)).size,16);
    for (const room of rooms) {
        assert.equal(room.spots.length,6);
        for (const p of room.spots) {
            assert.ok(p.sense && p.name && p.x>=8 && p.x<=92 && p.y>=14 && p.y<=86);
            for (const q of room.spots) if (p!==q) {
                assert.ok(Math.abs(p.x-q.x)*3>=44 || Math.abs(p.y-q.y)*1.69>=44);
            }
        }
    }
});
for (const f of stories) test('case '+(f.index+1)+' '+f.title+' has a unique, attainable answer and minimal proof', () => {
    const expected = answers[f.index];
    assert.equal(f.region, Math.floor(f.index / 5));
    assert.ok(f.brief && f.ending && f.people.length>=3);
    assert.equal(f.traces.length,6);
    assert.equal(f.methods.length,3);
    assert.equal(f.answer,expected);
    const b = solve(f,routes[f.index],expected);
    assert.equal(check(f,b).stars,3);
    assert.deepEqual(options(f,b)[0],[]);
    const all = possible(f);
    assert.equal(all.length,f.people.length*3);
    // Independently enumerate every admissible set, including irrelevant traces.
    const minimal = [];
    for (let mask=1;mask<64;mask++) {
        const group = [0,1,2,3,4,5].filter(i=>mask & 1<<i);
        if (group.length>3) continue;
        const remaining = all.filter(pair=>group.every(i=>f.traces[i].worlds.includes(pair)));
        assert.ok(remaining.includes(expected));
        const unique = remaining.length===1;
        if (unique) assert.ok(group.length>=2);
        const essential = unique && group.every(i =>
            all.some(pair=>pair!==expected && group.every(j=>j===i || f.traces[j].worlds.includes(pair))));
        if (essential) minimal.push(group.join(''));
        const record = {...b,heard:group,cited:group};
        assert.equal(verdict(f,record).stars,essential?3:undefined);
        if (!essential) assert.equal(verdict(f,record).reason,unique?'extra':'short');
    }
    assert.deepEqual(f.proofs.map(g=>g.join('')).sort(),minimal.sort());
    for (const [p] of f.people.entries()) for (const [m] of f.methods.entries()) {
        assert.equal(verdict(f,{...b,person:p,method:m}).stars,key(p,m)===expected?3:undefined);
    }
});
test('a fourth object, a repeated wake and fabricated citations are rejected', () => {
    const f=stories[0], b=openBook();
    for(const bad of [-1,6,2.1,NaN,'1']) assert.equal(awaken(f,b,bad),false);
    assert.equal(LIMIT,3);
    for (const i of [0,1,3]) {
        assert.equal(awaken(f,b,i),true);
        assert.equal(awaken(f,b,i),false);
    }
    assert.equal(awaken(f,b,5),false);
    assert.deepEqual(b.heard,[0,1,3]);
    assert.deepEqual(options(f,b),[]);
    Object.assign(b,{person:1,method:1,cited:[2,5]});
    assert.equal(check(f,b).reason,'missing');
    assert.equal(b.mistakes,0);
    b.cited=[1,1];
    assert.equal(check(f,b).reason,'missing');
});
test('wrong guess, help, insufficient proof and clean replay have distinct scores', () => {
    const f=stories[0], b=solve(f,'36','12');
    assert.equal(check(f,b).reason,'wrong');
    b.person=1;
    assert.equal(check(f,b).stars,2);
    b.hinted=true;
    assert.equal(check(f,b).stars,1);
    const clean=solve(f,'36','22');
    assert.equal(check(f,clean).stars,3);
    clean.hinted=true;
    assert.equal(check(f,clean).stars,2);
    toggle(clean.cited,5);
    assert.deepEqual(check(f,clean),{reason:'short',count:3});
    assert.equal(clean.mistakes,1);
});
test('weight, time and gear readings match the numeric possibilities in the stories', () => {
    for (const [n,spot,a,b,target] of [
        [3,3,[72,75,60],[12,9,24],84], [5,3,[55,65,55],[5,15,25],70],
        [15,6,[52,57,62,57],[3,8,13],65],[17,4,[1000,1250,1500],[-250,-500,-750],750],
        [20,5,[90,110,130,110],[-30,-50,-70],60],[21,3,[72,62,52,62],[8,18,28],80],
        [25,3,[67,72,77,72],[13,8,3],80],[27,5,[10,20,30,20],[5,15,25],35],
        [28,2,[12,18,24,18],[4,10,16],28],[29,2,[2,4,6,4],[1,3,5],7],
        [30,2,[2,4,4,6],[2,4,6],8]
    ]) {
        const f=stories[n-1];
        assert.deepEqual(possible(f,[spot-1]),possible(f).filter(w=>a[w[0]-1]+b[w[1]-1]===target),String(n));
    }
});
test('the same random number restores the same investigation, and every solution draws on both kinds of evidence', () => {
    const regions = new Set(), answers = new Set();
    for (let i=0;i<600;i++) {
        const seed = (i * 2654435761) >>> 0;
        const f = mystery(seed);
        if (i<12) assert.deepEqual(mystery(seed),f);
        regions.add(f.region);
        answers.add(f.answer);
        assert.equal(f.proofs.length,9);
        assert.equal(new Set(f.people.map(p=>p.face)).size,4);
        assert.equal(new Set(f.people.map(p=>p.note)).size,4);
        assert.ok(f.proofs.every(p=>p.length===3));
        for (const t of f.traces) {
            assert.doesNotMatch(t.say,/undefined|\$|@/);
            assert.ok(t.ask && t.say);
        }
        const b = solve(f,f.proofs[0].map(n=>n+1),f.answer);
        assert.equal(check(f,b).stars,3);
    }
    assert.equal(regions.size,6);
    assert.equal(answers.size,12);
});
test('a story can resume beside a random case with choices, notes and attempts intact', () => {
    const store = memory(), log=new Records(store);
    assert.throws(()=>log.play(stories[1]));
    const first = log.play(stories[0]);
    Object.assign(first,solve(stories[0],'36','12'),{hinted:true,crossed:['23','32']});
    check(stories[0],first);
    const r=log.newRandom(31415926), other=log.play(r);
    awaken(r,other,3);
    log.save();
    const restored=new Records(store);
    assert.deepEqual(restored.play(stories[0]),first);
    assert.deepEqual(restored.play(restored.random),other);
    assert.deepEqual(restored.random,r);
    const b=restored.play(stories[0],true);
    assert.deepEqual(b,openBook());
    assert.deepEqual(restored.drafts.random.heard,[3]);
    const solved=restored.random;
    restored.finish(solved,3);
    restored.finish(solved,3);
    const final=new Records(store);
    assert.equal(final.count,1);
    assert.equal(final.perfect,1);
    assert.equal(final.random,null);
    assert.equal(final.solved,0);
    assert.equal(final.total,0);
});
test('only solved cases unlock successors; replays keep the best stars, including after reload', () => {
    const store=memory(), log=new Records(store);
    for (const f of stories) {
        assert.equal(log.next,f.index);
        Object.assign(log.play(f),solve(f,routes[f.index],answers[f.index]));
        log.finish(f,check(f,log.drafts[f.index]).stars);
        assert.equal(log.solved,f.index+1);
    }
    assert.equal(log.total,90);
    log.play(stories[3]);
    log.finish(stories[3],1);
    const restored = new Records(store);
    assert.equal(restored.total,90);
    assert.equal(restored.next,29);
    assert.equal(restored.unlocked(30),false);
});
test('bad saves cannot add phantom progress or witnesses; denied storage falls back to tab memory', () => {
    const store=memory(JSON.stringify({version:1, stars:[3,0,3], drafts:{0:{heard:[0,0,5]},1:{heard:[1],cited:[2]}},latest:2,seed:-1}));
    const log=new Records(store);
    assert.equal(log.solved,1);
    assert.equal(log.latest,1);
    assert.equal(log.random,null);
    assert.deepEqual(log.drafts[0],openBook());
    assert.deepEqual(log.drafts[1].cited,[]);
    for(const store of [memory('not JSON'),memory('{"version":2}'),{getItem(){throw Error();}},{getItem(){return null;},setItem(){throw Error();}}]) {
        const log=new Records(store);
        const b=log.play(stories[0]);
        assert.equal(awaken(stories[0],b,2),true);
        assert.deepEqual(log.play(stories[0]).heard,[2]);
        assert.equal(log.warning,true);
    }
});
test('six original themes have safe notes and a second voice after awakening; all sound effects are registered',()=>{
    const titles=new Set();
    for (let i=1;i<=6;i++) {
        const p=profile(i);
        titles.add(p.label);
        assert.ok(p.bpm>=60 && p.bpm<=110);
        assert.equal(profile(i,'listen').intensity,1);
        for (let s=0;s<256;s++) for(const e of notesForStep(profile(i,'listen'),s)){
            assert.ok(Number.isInteger(e.note) && e.note>20 && e.note<100);
            assert.ok(e.level>0 && e.level<.5 && e.length>0);
        }
    }
    assert.equal(titles.size,6);
    for (const name of ['Open','Pen','Pin','Wake','Doubt','Solve']) assert.ok(read('audio.js').includes('witness'+name+':'));
});
