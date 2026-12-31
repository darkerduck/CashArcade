import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {card,keys,price,sets,tally,gain,missing,piles,splits,resolve} from '../dragon/loot.js';
import {stages,chapters,draw,contestants} from '../dragon/deals.js';
import {rivals,choose,divide,reason} from '../dragon/rivals.js';
import {start,divider,chooser,seat,deal,move,complete,submit,take,advance,nextMatch,ladder,totals,outcome,snapshot,restore} from '../dragon/engine.js';
import {Archive,KEY} from '../dragon/archive.js';
import {profile,notesForStep} from '../dragon/score.js';

const root=new URL('../',import.meta.url);
const file=name=>readFileSync(new URL(name,root),'utf8');
const sorted=s=>[...s].sort().join('');
const memory=(raw=null)=>({
    getItem(k){assert.equal(k,KEY);return raw;},
    setItem(k,v){assert.equal(k,KEY);raw=v;}
});
const roundTrip=g=>assert.deepEqual(restore(JSON.parse(JSON.stringify(snapshot(g)))),g);
function split(g,mask){
    assert.equal(g.phase,'split');
    for(const i of g.layout.keys())assert.ok(move(g,i,mask&(1<<i)?1:2));
    assert.ok(complete(g));
    assert.ok(submit(g));
}
function autoplay(g,book){
    while(g.phase!=='end'){
        if(g.phase==='split')split(g,5);
        else if(g.phase==='choose')assert.ok(take(g,1));
        else assert.ok(advance(g));
        roundTrip(g);book?.record(g);
    }
}

test('Machine 26 uses a local, free entry point and all four art assets under both hosting prefixes',()=>{
    const lobby=file('index.html'),html=file('dragon/index.html');
    assert.match(lobby,/26 \/ DRAGON'S SHARE[\s\S]*?巨龍分贓大會[\s\S]*?href="\.\/dragon\/"/);
    assert.match(html,/<a class="brand" href="\.\.\/"/);
    for(const base of ['/','/CashArcade/']){
        const url=new URL('https://example.invalid'+base+'dragon/');
        for(const [,ref] of html.matchAll(/(?:src|href)="([^"#]+)"/g)){
            const dest=new URL(ref,url);
            assert.equal(dest.origin,url.origin);
            assert.ok(dest.pathname.startsWith(base));
            assert.ok(existsSync(new URL(dest.pathname.slice(base.length),root)),ref);
        }
    }
    for(const name of ['assets/covers/dragon','dragon/rivals','dragon/treasures','dragon/table']){
        const bytes=readFileSync(new URL(name+'.jpg',root));
        assert.equal(bytes.readUInt16BE(0),0xffd8);
        assert.ok(file(name+'-prompt.txt').includes('ImageGen'));
    }
    assert.doesNotMatch(html+file('dragon/game.js'),/cashlink|checkout|payments?\.js/i);
});

test('Twelve treasures, repeatable combinations and correct unmatched counts',()=>{
    assert.equal(keys.length,12);
    assert.equal(sets.length,6);
    assert.equal(new Set(keys.map(k=>card(k).art)).size,12);
    for(const {recipe,bonus} of sets){
        const base=[...recipe].reduce((n,k)=>n+price(k),0);
        assert.equal(tally(recipe.repeat(2)).total,2*(base+bonus));
        const short=recipe.slice(0,-1);
        assert.ok(missing(short).includes(recipe.at(-1)));
        assert.equal(gain(short,recipe.at(-1)).combos.length,1);
        assert.equal(gain(recipe,'G').points,6);
    }
    assert.equal(tally('CC').total,4);
    assert.equal(tally('CCC').total,21);
    assert.equal(tally('EEF').total,15);
    assert.equal(tally('X').total,-6);
    assert.equal(tally('XH').total,11);
    assert.equal(tally('XXH').curse,1);
    assert.equal(gain('X','H').points,17);
    assert.equal(gain('H','X').points,9);
    assert.equal(tally('MAmA').total,32);
    assert.equal(tally('MAmA').base,16);
    assert.equal(tally('MAmA').bonus,16);
});

test('All splits preserve identical copies, both orientations and both chooser seats',()=>{
    for(const cards of ['GECF','CCCXH','PAmMWm']){
        assert.equal([...splits(cards)].length,2**(cards.length-1)-1);
        for(const mask of splits(cards)){
            const pair=piles(cards,mask);
            assert.ok(pair.every(p=>p.length>0));
            assert.equal(sorted(pair.join('')),sorted(cards));
            assert.deepEqual(piles(cards,(1<<cards.length)-1-mask),pair.slice().reverse());
            for(const actor of [0,1])for(const pick of [0,1]){
                const r=resolve(['FX','CC'],cards,mask,actor,pick);
                assert.equal(r.won[actor],pair[pick]);
                assert.equal(r.won[1-actor],pair[1-pick]);
                assert.equal(sorted(r.hands.join('')),sorted('FXCC'+cards));
            }
        }
    }
    for(const m of [-1,0,15,16,1.2,NaN])assert.throws(()=>piles('GECF',m));
    assert.throws(()=>resolve(['',''],'GECF',2,1,2));
});

test('Invalid and repeated actions cannot deal twice or leave a pile empty',()=>{
    const g=start('story',{id:0});
    assert.ok(!submit(g)&&!advance(g)&&!take(g,0));
    for(const i of [-1,5,2.1])assert.equal(move(g,i,2),false);
    assert.equal(move(g,1,3),false);
    g.layout.forEach((_,i)=>move(g,i,1));
    assert.equal(submit(g),false);
    assert.deepEqual(g.hands,['','']);
    assert.ok(move(g,1,2)&&move(g,3,2));
    assert.equal(submit(g),true);
    assert.equal(g.phase,'reveal');
    assert.equal(submit(g),false);
    assert.equal(take(g,0),false);
    assert.deepEqual(totals(g),[14,8]);
    assert.deepEqual(g.log[0].won,['EF','GC']);
    assert.equal(g.log[0].seat,1);
    assert.ok(advance(g));
    assert.equal(seat(g),0);
    assert.equal(g.phase,'choose');
    assert.equal(move(g,0,2),false);
    assert.equal(take(g,-1),false);
    assert.ok(take(g,0)&&advance(g));
    assert.equal(g.phase,'end');
    assert.equal(outcome(g).margin,16);
    assert.equal(advance(g),false);
});

test('Rivals respond to public incentives, including denial, royal sets, armor and moonlight',()=>{
    assert.equal(rivals.length,6);
    assert.equal(choose(0,'','',['GC','EF'],false),0);
    assert.equal(choose(5,'','',['GC','EF'],false),1);
    assert.equal(reason(0,'','','GC','EF',false),'金幣誘惑');
    assert.equal(reason(2,'','X','H','G',false),'壓低你的得分');
    assert.equal(choose(1,'','',['C','F'],false),0);
    assert.equal(choose(2,'','X',['H','G'],false),0);
    assert.equal(choose(3,'','',['T','G'],false),0);
    assert.equal(choose(4,'','',['A','F'],false),0);
    assert.equal(choose(5,'CC','',['C','G'],true),0);
    const cards='GHFXm',mine='E',theirs='CX';
    const floor=m=>Math.min(...[0,1].map(i=>{
        const r=resolve([theirs,mine],cards,m,0,i);return r.gains[1].points-r.gains[0].points;
    }));
    assert.equal(floor(divide(5,mine,theirs,cards,true)),Math.max(...[...splits(cards)].map(floor)));
});

// Numeric entries are masks for pile A. A or B is the human choice on the rival's turn.
const routes=[
    [5,"A"],
    [1,"A",9],
    ["A",11,"A"],
    [1,"A",13],
    [5,"A",1,"B"],
    [9,"A",3],
    ["A",3,"B",5],
    [11,"A",13,"B"],
    ["A",17,"A",25],
    [11,"A",17,"A"],
    [11,"A",13,"B"],
    ["A",15,"B",17],
    [9,"B",3,"A"],
    ["A",13,"A",3],
    [9,"B",19,"B"],
    [5,"A",3,"B"],
    ["B",3,"B",7],
    [1,"B",5,"A"],
    ["B",51,"A",11],
    [23,"A",19,"B",19],
    [5,"B",5,"A"],
    ["A",21,"B",3],
    [53,"B",25,"B"],
    ["B",19,"A",17,"B"],
    [11,"B",5,"A",41],
    [5,"B",5,"A"],
    ["A",5,"A",7,"A"],
    [5,"B",21,"A",37],
    ["A",13,"B",19,"B",13],
    [3,"A",33,"A",11,"A"]
];
test('Replay all 30 tables through legal inputs, preserving the score at every reload',()=>{
    assert.equal(chapters.length,6);
    assert.equal(stages.length,30);
    assert.equal(new Set(stages.map(s=>s.name)).size,30);
    const store=memory();
    for(const l of stages){
        const book=new Archive(store),g=start('story',{id:l.id});
        assert.equal(book.open(l.id),true);
        assert.equal(book.open(l.id+1),false);
        assert.equal(l.rival,Math.floor(l.id/5));
        assert.equal(l.deals.length,routes[l.id].length);
        book.record(g);
        for(const [i,step] of routes[l.id].entries()){
            const s=deal(g);
            assert.ok(s.length>=4&&s.length<=6&&[...s].every(k=>card(k)));
            assert.ok(!s.includes(i===l.deals.length-1?'M':'m'));
            assert.equal(divider(g),(l.first+i)%2);
            const c=chooser(g);
            if(typeof step==='number')split(g,step);
            else assert.ok(take(g,step==='A'?0:1));
            assert.equal(g.log.at(-1).seat,c);
            assert.equal(sorted(g.hands.join('')),sorted(l.deals.slice(0,i+1).join('')));
            roundTrip(g);book.record(g);
            assert.deepEqual(new Archive(store).load('story'),g);
            assert.ok(advance(g));book.record(g);
        }
        assert.equal(outcome(g).stars,3,l.name);
        assert.equal(book.total,3*(l.id+1));
    }
    assert.equal(new Archive(store).total,90);
});

test('Star boundaries and ties are based on the final margin',()=>{
    for(const [hand,stars] of [['X',0],['',0],['E',1],['F',1],['M',2],['GE',2],['m',3]]){
        assert.equal(outcome({hands:[hand,'']}).stars,stars);
    }
});

test('Two seats swap roles after each round and may resume after handing over the device',()=>{
    for(const first of [0,1])for(const length of [2,4,6]){
        const g=start('duo',{first,length,seed:122});
        for(let i=0;i<length;i++){
            assert.equal(g.phase,'split');
            assert.equal(seat(g),(first+i)%2);
            split(g,5);roundTrip(g);
            assert.equal(seat(g),1-(first+i)%2);
            assert.equal(g.phase,'choose');
            assert.equal(move(g,3,1),false);
            assert.deepEqual(g.log.length,i);
            assert.ok(take(g,i%2));roundTrip(g);
            assert.ok(advance(g));roundTrip(g);
        }
        assert.equal(g.phase,'end');
        assert.equal(g.hands.join('').length,length*5);
    }
});

test('Random draws are repeatable per seed, have one late moon or more and three distinct rivals',()=>{
    const deals=new Set();
    for(let seed=0;seed<120;seed++){
        const roster=contestants(seed);
        assert.equal(new Set(roster).size,3);
        assert.ok(roster.every(i=>rivals[i]));
        for(const n of [2,4,6]){
            const d=draw(seed,n);
            assert.deepEqual(draw(seed,n),d);
            assert.equal(d.length,n);
            assert.ok(d.every(s=>s.length===5));
            assert.ok(d.at(-1).includes('m'));
            assert.ok(!d.slice(0,-1).join('').includes('m'));
            deals.add(d.join(''));
        }
    }
    assert.ok(deals.size>300);
});

test('All three cup fixtures count once, parallel scores balance, saved rankings survive reload',()=>{
    for(const seed of [0,17,29,901,1981,60173]){
        const store=memory(),book=new Archive(store);
        let g=start('cup',{seed});book.record(g);
        assert.equal(nextMatch(g),false);
        for(let n=1;n<=3;n++){
            autoplay(g,book);
            const rows=ladder(g);
            assert.equal(rows.length,4);
            assert.ok(rows.every(r=>r.played===n&&r.points<=3*n));
            assert.equal(rows.reduce((s,r)=>s+r.diff,0),0);
            assert.equal(rows[0].rank,1);
            assert.deepEqual(ladder(restore(snapshot(g))),rows);
            if(n<3){
                g=new Archive(store).load('cup');assert.deepEqual(ladder(g),rows);
                assert.ok(nextMatch(g));book.record(g);
            }else{
                assert.equal(nextMatch(g),false);
                book.record(g);
                assert.equal(new Archive(store).data.cups,1);
                assert.equal(book.load('cup'),null);
                assert.equal(book.data.best,rows.find(r=>r.i===0).points);
            }
        }
    }
    assert.deepEqual(ladder(start('cup',{seed:0})).map(r=>r.rank),[1,1,1,1]);
});

test('Three independent drafts, locked tables and replay protection',()=>{
    const store=memory(),book=new Archive(store);
    book.record(start('story',{id:3}));
    assert.equal(book.load('story'),null);
    for(const mode of ['story','cup','duo']){
        const g=start(mode,{id:0,seed:14,length:2,first:0});
        move(g,0,2);book.record(g);
    }
    const again=new Archive(store);
    for(const mode of ['story','cup','duo'])assert.equal(again.load(mode).layout[0],2);
    const duo=again.load('duo');autoplay(duo,again);again.record(duo);
    assert.equal(again.data.duo.reduce((a,b)=>a+b),1);
    assert.equal(again.load('duo'),null);
    assert.ok(again.load('story')&&again.load('cup'));
});

test('Malformed saves and forged AI decisions are rejected without overwriting the original',()=>{
    const game=start('story',{id:0});split(game,5);
    const fake=snapshot(game);
    fake.log[0][1]=1-fake.log[0][1];
    assert.throws(()=>restore(fake));
    const blank=new Archive(memory()).data;
    for(const raw of ['{','null',...[
        {version:3},{runs:{story:fake}},{stars:[1]},{duo:[1,-1,0]},
        {runs:{story:snapshot(start('story',{id:8}))}},{best:20},{champions:1},
        {stars:blank.stars.map((v,i)=>Number(i===3))}
    ].map(change=>JSON.stringify({...blank,...change}))]){
        const store=memory(raw),a=new Archive(store);
        assert.ok(a.warning);
        a.record(start('story',{id:0}));
        assert.equal(store.getItem(KEY),raw);
    }
    for(const store of [{getItem(){throw Error('disabled');}},{...memory(),setItem(){throw Error('quota');}}]){
        const book=new Archive(store);
        book.record(start('cup',{seed:4}));
        assert.ok(book.warning&&book.load('cup'));
    }
});

test('Music and effects are local, each rival has a distinct score with a final round variation',()=>{
    const names=new Set();
    const audio=file('audio.js');
    for(const key of ['Pick','Deal','Left','Right','Claim','Combo','Undo','Win','Loss'])assert.ok(audio.includes('dragon'+key+':'));
    for(let i=1;i<=6;i++){
        const p=profile(i),f=profile(i,'final');names.add(p.label);
        const events=s=>Array.from({length:256},(_,k)=>notesForStep(s,k)).flat();
        const normal=events(p),end=events(f);
        assert.ok(normal.length>30&&end.length>normal.length);
        assert.ok(end.every(e=>e.voice&&Number.isFinite(e.note)&&e.level>0&&e.length>0));
    }
    assert.equal(names.size,6);
});
