import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { chapters, levels } from '../glyphshift/chapters.js';
import { words, glyphs, splitWord, compose } from '../glyphshift/glyphs.js';
import { Scroll, tile, movable, moves, targets, shift, inspect, solve, describe, validateLevel } from '../glyphshift/engine.js';
import { Archive, KEY } from '../glyphshift/archive.js';
import { profile, notesForStep } from '../glyphshift/score.js';

const root=new URL('../',import.meta.url);
const file=path=>readFileSync(new URL(path,root),'utf8');
const store=(raw=null)=>({
    getItem(key){assert.equal(key,KEY);return raw;},
    setItem(key,value){assert.equal(key,KEY);raw=value;}
});
function play(level,book,hidden=false){
    const s=new Scroll(level);
    book.record(s);
    for(const {a,b,next} of solve(level,s.state,hidden)){
        assert.ok(s.swap(a,b));
        assert.equal(s.state,next);
        book.record(s);
    }
    return book.finish(s);
}

test('Glyphshift has a free lobby route with local styles, artwork and scripts under both site bases',()=>{
    const lobby=file('index.html'),html=file('glyphshift/index.html');
    assert.match(lobby,/25 \/ GLYPHSHIFT[\s\S]*?偏旁大挪移[\s\S]*?href="\.\/glyphshift\/"/);
    assert.match(html,/href="\.\.\/" aria-label="返回 CashArcade 大廳"/);
    for(const base of ['/','/CashArcade/']){
        const path=new URL(base+'glyphshift/','https://example.invalid');
        for(const [,ref] of html.matchAll(/(?:src|href)="([^"#]+)"/g)){
            const dest=new URL(ref,path);
            assert.equal(dest.origin,path.origin);
            assert.ok(dest.pathname.startsWith(base));
            assert.ok(existsSync(new URL(dest.pathname.slice(base.length),root)),ref);
        }
    }
    for(const jpg of ['assets/covers/glyphshift.jpg','glyphshift/lake.jpg']){
        assert.equal(readFileSync(new URL(jpg,root)).readUInt16BE(0),0xffd8);
        assert.ok(file(jpg.replace('.jpg','-prompt.txt')).trim());
    }
    assert.doesNotMatch(html+file('glyphshift/game.js'),/\/payments?\.js|CashArcadePayment|checkout/i);
});

test('The complete illustrated dictionary round trips at both decomposition depths',()=>{
    assert.equal(words.length,61);
    const src=file('glyphshift/renderer.js');
    for(const word of words){
        const g=glyphs[word];
        assert.ok(g.caption&&src.includes("case '"+g.art+"'"),word);
        for(const deep of [false,true]){
            const {shape,parts}=splitWord(word,deep);
            assert.equal(compose(shape,parts),word);
            assert.notEqual(parts,g.parts);
        }
    }
    assert.deepEqual(splitWord('湘').parts,['氵','相']);
    assert.deepEqual(splitWord('湘',true).parts,['氵','木','目']);
    assert.deepEqual(splitWord('霜',true).parts,['雨','木','目']);
});

test('Pool and hillside turn into land and a wave in either drag direction',()=>{
    const l=levels[0],s=new Scroll(l),a=[0,0],b=[1,0];
    assert.equal(s.state,'池坡');
    assert.equal(s.result.first,0);
    assert.equal(s.undo(),false);
    assert.deepEqual(targets(l,s.state,a),[{a,b,next:'地波'}]);
    assert.ok(s.swap(b,a));
    assert.equal(s.state,'地波');
    assert.deepEqual(s.result.flags.map(f=>f.title),['平地','推箱']);
    assert.equal(s.result.first,-1);
    assert.equal(s.result.stars,3);
    assert.ok(s.undo());
    assert.equal(s.state,l.start);
    assert.equal(s.result.steps,0);
    assert.ok(s.swap(a,b));
    s.restart();
    assert.deepEqual(s.history,[l.start]);
});

test('Invalid pairs, locked parts and identical pieces never change the board or count a move',()=>{
    const s=new Scroll(levels[0]);
    for(const b of [null,[],[0,1],[1,1],[1,-1],[1,0.1],[10,0],['1',0]]){
        assert.equal(s.swap([0,0],b),false);
    }
    assert.deepEqual(s.history,['池坡']);
    assert.equal(movable(levels[5],0,0),false);
    assert.equal(shift(levels[5],'林僑',[0,1],[1,1]),'橋休');
    assert.equal(shift(levels[6],'柏住',[0,0],[1,1]),null);
    assert.equal(shift(levels[9],'泊桶柱',[1,0],[2,0]),null);
    assert.equal(movable(levels[17],0,0),false);
});

test('Stacked, mixed and nested exchanges keep the shape of each location',()=>{
    assert.equal(shift(levels[15],'雷想',[0,1],[1,0]),'霜思');
    assert.equal(shift(levels[18],'笛湘雷想',[0,1],[1,1]),'箱油雷想');
    assert.equal(shift(levels[25],'林霜苗',[0,1],[1,2]),'相霖苗');
    assert.equal(shift(levels[26],'湘林苗',[0,2],[1,1]),'淋相苗');
    assert.equal(shift(levels[26],'湘林苗',[0,2],[1,0]),null);
});

test('A distant sky, frost or rainfall affects matching goals and only qualifies a completed scroll',()=>{
    const light=inspect(levels[14],'涼請持昭');
    assert.equal(light.flags[0].via,'昭');
    assert.equal(light.won,true);
    assert.equal(inspect(levels[14],'涼請持沼').won,false);
    const ice=inspect(levels[17],'池思霜苞');
    assert.deepEqual(ice.weather,['霜']);
    assert.equal(ice.flags[0].via,'霜');
    assert.equal(ice.won,true);
    assert.equal(inspect(levels[25],'林霜苗').flags[2].pass,false);
    assert.equal(inspect(levels[25],'相霖苗').flags[2].via,'霖');
    assert.equal(inspect(levels[29],'相霜淋校蛙').secret,false);
    const both=inspect(levels[29],'蛟霜淋桂相');
    assert.deepEqual(both.weather,['霜','淋']);
    assert.equal(both.flags[1].via,'淋');
    assert.ok(both.secret);
    assert.match(describe(levels[19],0),/霜/);
});

test('All 30 puzzles across six chapters have independently verified shortest paths, reversible swaps and reachable entries',()=>{
    assert.equal(chapters.length,6);
    assert.equal(levels.length,30);
    const seen=new Set();
    for(const [i,l] of levels.entries()){
        validateLevel(l);
        assert.equal(l.id,i);
        assert.equal(l.chapter,Math.floor(i/5));
        assert.equal(inspect(l,l.start).won,false,l.name);
        const parts=s=>[...s].flatMap(w=>tile(l,w).parts).sort().join('');
        const initial=parts(l.start),distance=new Map([[l.start,0]]);
        let shortest=Infinity;
        for(const [state,d] of distance){
            for(const w of state)seen.add(w);
            assert.equal(parts(state),initial,l.name);
            if(inspect(l,state).won)shortest=Math.min(shortest,d);
            for(const {a,b,next} of moves(l,state)){
                assert.equal(shift(l,next,a,b),state);
                if(!distance.has(next))distance.set(next,d+1);
            }
        }
        assert.equal(shortest,l.par,l.name);
        const result=new Scroll(l,solve(l)).result;
        assert.equal(result.steps,shortest);
        assert.equal(result.stars,3);
    }
    assert.equal(levels.at(-1).par,4);
    assert.deepEqual(seen,new Set(words));
});

test('Every fifth puzzle has a second solution, including a bridge vs dragon and two sources of rain',()=>{
    const hidden=levels.filter(l=>l.secret);
    assert.deepEqual(hidden.map(l=>l.id+1),[5,10,15,20,25,30]);
    assert.equal(new Set(hidden.map(l=>l.secret.name)).size,6);
    for(const l of hidden){
        const basic=new Scroll(l,solve(l)),alt=new Scroll(l,solve(l,l.start,true));
        assert.ok(basic.result.won&&!basic.result.secret);
        assert.ok(alt.result.won&&alt.result.secret);
        assert.notEqual(alt.state,basic.state);
        assert.deepEqual(solve(l,alt.state,true),[]);
    }
    assert.equal(solve(levels[0],'池坡',true),null);
    assert.equal(solve(levels[24]).at(-1).next[0],'橋');
    assert.equal(solve(levels[24],levels[24].start,true).at(-1).next[0],'蛟');
    assert.equal(solve(levels[29]).at(-1).next,'蛟霖湘桂相');
    assert.equal(solve(levels[29],levels[29].start,true).at(-1).next,'蛟霜淋桂相');
});

test('A detour can be solved by hints from the current board without undoing or restarting',()=>{
    const s=new Scroll(levels[7]);
    assert.ok(s.swap([0,0],[2,0]));
    assert.equal(s.state,'他桶注');
    assert.equal(s.result.stars,0);
    for(let remaining=3;remaining>0;remaining--){
        const path=solve(s.level,s.state);
        assert.equal(path.length,remaining);
        assert.ok(s.swap(path[0].a,path[0].b));
    }
    assert.equal(s.state,'柱湧他');
    assert.equal(s.result.stars,1);
    assert.deepEqual(solve(s.level,s.state),[]);
    const l=levels[9];
    assert.equal(new Scroll(l,solve(l,l.start,true)).result.stars,2);
});

test('Only completed, unlocked levels advance and replays cannot erase stars, seals or discoveries',()=>{
    const storage=store(),book=new Archive(storage);
    assert.equal(book.finish(new Scroll(levels[0])),undefined);
    assert.equal(book.finish(new Scroll(levels[1],solve(levels[1]))),undefined);
    for(const l of levels){
        assert.equal(book.unlocked(l.id),true);
        assert.equal(book.unlocked(l.id+1),false);
        assert.equal(play(l,book).stars,3);
    }
    assert.equal(book.data.current,29);
    assert.equal(book.data.seals.length,0);
    for(const l of levels.filter(l=>l.secret)){
        assert.ok(play(l,book,true).secret);
        play(l,book,true);
        play(l,book);
    }
    const reload=new Archive(storage);
    assert.equal(reload.warning,'');
    assert.equal(reload.total,90);
    assert.deepEqual(reload.data.seals,[4,9,14,19,24,29]);
    assert.deepEqual(new Set(reload.data.seen),new Set(words));
    assert.deepEqual(reload.data.draft,[]);
    assert.equal(reload.unlocked(30),false);
});

test('Reload retains the entire active draft, including undo across a long sequence',()=>{
    const storage=store(),book=new Archive(storage),s=new Scroll(levels[0]);
    for(let i=0;i<107;i++)assert.ok(s.swap([0,0],[1,0]));
    book.record(s);
    assert.ok(s.undo());
    const reload=new Archive(storage);
    assert.equal(reload.warning,'');
    assert.equal(reload.data.draft.length,108);
    assert.equal(reload.data.draft.at(-1),'地波');
    assert.equal(reload.total,0);
    assert.equal(reload.unlocked(1),false);
    book.record(s);
    assert.deepEqual(new Archive(storage).data.draft,s.history);
});

test('Malformed progress and illegal board transitions stay intact, denied or full storage still allows play',()=>{
    const blank=new Archive(store()).data;
    for(const raw of ['{','null',...[
        {current:29},{version:5},{draft:['池坡','他泊']},{draft:['地波']},{seen:'林林'},
        {seals:[4]},{stars:blank.stars.map((n,i)=>i===2?3:n)}
    ].map(change=>JSON.stringify({...blank,...change}))]){
        const storage=store(raw),book=new Archive(storage);
        assert.ok(book.warning);
        assert.equal(play(levels[0],book).stars,3);
        assert.equal(storage.getItem(KEY),raw);
    }
    for(const storage of [{getItem(){throw Error('denied');}},{...store(),setItem(){throw Error('quota');}}]){
        const book=new Archive(storage);
        assert.ok(play(levels[0],book).won);
        assert.equal(book.total,3);
        assert.ok(book.warning);
    }
});

test('Six distinct local scores and eight sound cues use the shared arcade audio engine',()=>{
    const audio=file('audio.js'),names=new Set();
    for(const suffix of ['Pick','Swap','Wave','Undo','Miss','Fly','Seal','Win'])assert.ok(audio.includes('glyph'+suffix+':'));
    for(let i=1;i<=6;i++){
        const walk=profile(i,'walk');
        names.add(walk.label);
        const notes=p=>Array.from({length:256},(_,k)=>notesForStep(p,k)).flat();
        const events=notes(walk);
        assert.ok(events.length>notes(profile(i)).length);
        for(const e of events)assert.ok(e.voice&&Number.isFinite(e.note)&&e.length>0&&e.level>0);
    }
    assert.equal(names.size,6);
});
