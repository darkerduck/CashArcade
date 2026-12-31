import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {bays,reefs,BAY_SIZE} from '../tidekeeper/reefs.js';
import {profile,notesForStep,ENDLESS_TRACK} from '../tidekeeper/score.js';
import {soundtrack} from '../tidekeeper/soundtrack.js';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const home=read('index.html'),page=read('tidekeeper/index.html');
const card=home.match(/<article class="game-card tidekeeper-card">([\s\S]+?)<\/article>/)[1];

test('machine 22 opens the title screen with local art, two modes, help and sound controls at either hosting depth',()=>{
    assert.match(home,/<section class="game-grid"[^>]*>\s*<article class="game-card witness-card">[\s\S]*?<\/article>\s*<article class="game-card glass-card">[\s\S]*?<\/article>\s*<article class="game-card dragon-card">[\s\S]*?<\/article>\s*<article class="game-card glyphshift-card">[\s\S]*?<\/article>\s*<article class="game-card cuts-card">[\s\S]*?<\/article>\s*<article class="game-card thunder-card">[\s\S]*?<\/article>\s*<article class="game-card tidekeeper-card">/);
    assert.match(card,/22 \/ TIDEKEEPER/);
    assert.match(card,/<h2>潮汐牧場<\/h2>/);
    assert.match(card,/水流解謎.*三十關＋無盡.*全程免費/);
    assert.match(page,/<body class="at-title">/);
    assert.match(page,/<main hidden>/);
    for(const id of ['continue','map','rescue','titleHelp','titleSettings','toTitle','settings','volume','listen']){
        assert.equal(page.split('id="'+id+'"').length,2,id);
    }
    const href=card.match(/class="play-link" href="([^"]+)"/)[1];
    const exit=page.match(/<a class="brand" href="([^"]+)"/)[1];
    for(const base of ['https://site.test/','https://site.test/CashArcade/']){
        const entry=new URL(href,base);
        assert.equal(entry.href,base+'tidekeeper/');
        assert.equal(new URL(exit,entry).href,base);
        for(const path of readdirSync(new URL('tidekeeper/',root)).filter(s=>/\.(css|js|html)$/.test(s))){
            const source=read('tidekeeper/'+path);
            assert.doesNotMatch(source,/CashLink|linkincash|PaymentRequest|XMLHttpRequest|\bfetch\s*\(/i);
            for(const [,value] of source.matchAll(/(?:from '|url\(|(?:src|href)=")(\.{1,2}\/[^'")\s]+)/g)){
                const target=new URL(value,entry);
                assert.ok(target.href.startsWith(base));
                assert.ok(existsSync(new URL(target.href.slice(base.length),root)),value);
            }
        }
    }
});

test('title and cabinet share a 1672 × 941 JPEG with a recorded text-free art brief',()=>{
    assert.match(card,/tidekeeper\.jpg\?v=1" alt="" width="1672" height="941"/);
    assert.match(read('tidekeeper/title.css'),/url\(\.\.\/assets\/covers\/tidekeeper\.jpg\?v=1\)/);
    const brief=read('assets/covers/tidekeeper-prompt.txt');
    for(const key of ['ImageGen','NO WORDS','letters','numerals','logos','watermark','no UI'])assert.ok(brief.includes(key));
    const data=readFileSync(new URL('assets/covers/tidekeeper.jpg',root));
    assert.equal(data.readUInt16BE(0),0xffd8);
    assert.ok(data.length>50000 && data.length<1000000);
    for(let i=2;i+9<data.length;){
        const tag=data.readUInt16BE(i),size=data.readUInt16BE(i+2);
        if(tag===0xffc0 || tag===0xffc2){
            assert.equal(data.readUInt16BE(i+5),941);
            assert.equal(data.readUInt16BE(i+7),1672);
            return;
        }
        assert.ok(size>=2 && tag!==0xffda);
        i+=2+size;
    }
    assert.fail('Missing JPEG frame');
});

test('the five bays and endless rescue use six distinct 16-bar scores with a stronger current after the first rescue',()=>{
    assert.equal(ENDLESS_TRACK,reefs.length+1);
    for(const [i] of reefs.entries())assert.equal(profile(i+1).area,bays[Math.floor(i/BAY_SIZE)]);
    assert.equal(profile(ENDLESS_TRACK).area,'無盡潮汐');
    const titles=new Set(),melodies=new Set();
    for(let level=1;level<=ENDLESS_TRACK;level+=BAY_SIZE){
        const theme=profile(level),flow=profile(level,'flow');
        assert.equal(theme.intensity,0);assert.equal(flow.intensity,1);
        assert.equal(flow.bpm,theme.bpm);assert.ok(theme.bpm>=65&&theme.bpm<120);
        titles.add(theme.label);
        const bars=Array.from({length:256},(_,index)=>notesForStep(theme,index));
        melodies.add(JSON.stringify(bars.map(step=>step.filter(e=>e.voice==='lead'))));
        let extra=0;
        for(const [i,base] of bars.entries()){
            const notes=notesForStep(flow,i);
            assert.deepEqual(notesForStep(theme,i+256),base);
            assert.deepEqual(notesForStep(flow,i+256),notes);
            assert.deepEqual(notes.slice(0,base.length),base);
            extra+=notes.length-base.length;
            if(i%16===0)assert.equal(notes[0].voice,'bass');
            for(const e of notes){
                assert.ok(e.level>0&&e.level<=1&&e.length>0&&e.length<=8);
                if(['kick','hat','snare'].includes(e.voice))assert.equal(e.note,0);
                else assert.ok(Number.isInteger(e.note)&&e.note>=24&&e.note<=96);
            }
        }
        assert.ok(extra>0);
        assert.ok(bars.flat().some(e=>e.voice==='echo'));
    }
    assert.equal(titles.size,6);assert.equal(melodies.size,6);
});

class Control extends EventTarget {
    attrs=new Map();
    elements=new Map();
    textContent='';
    setAttribute(key,value){this.attrs.set(key,value);}
    getAttribute(key){return this.attrs.get(key);}
    querySelector(key){
        if(!this.elements.has(key))this.elements.set(key,new Control());
        return this.elements.get(key);
    }
    click(){if(!this.disabled){this.dispatchEvent(new Event('click'));this.onclick?.();}}
}
function setup(services){
    const host=new Control(),get=key=>host.querySelector(key);
    const actions=[],sounds=[];
    const backend=services??{
        CashArcadeAudio:{create:opts=>{
            assert.equal(opts.musicMix,true);
            return {isMuted:()=>false,play:(cue,delay)=>sounds.push([cue,delay]),resume(){}};
        }},
        CashArcadeMusic:{create:options=>{
            assert.equal(options.fills,false);
            return Object.fromEntries(['pause','resume','start','phase','duck'].map(k=>[k,(...args)=>actions.push([k,...args])]));
        }},
    };
    return {radio:soundtrack(get,backend),get,actions,sounds};
}

test('silent entry, preview wrap, pause, restore the selected reef and switch to endless without carrying over the last phase',()=>{
    const {get,radio,actions,sounds}=setup();
    radio.select(12);radio.open();
    assert.equal(get('track').textContent,profile(13).label);
    assert.deepEqual(sounds,[]);
    assert.ok(!actions.some(a=>a[0]==='start'));
    radio.flow({ticks:0});
    radio.tick({saved:1});radio.tick({saved:2});
    radio.pause();radio.flow({ticks:31});
    assert.deepEqual(actions.slice(-4),[['start',13,0],['phase','flow'],['pause'],['resume']]);
    radio.pause();radio.open();get('listen').click();get('next').click();
    assert.equal(get('track').textContent,profile(19).label);
    radio.pause();radio.flow({ticks:60});
    assert.deepEqual(actions.at(-1),['start',13,'flow']);
    radio.select(-1);radio.open();
    get('next').click();assert.equal(get('track').textContent,profile(1).label);
    get('prev').click();assert.equal(get('track').textContent,profile(ENDLESS_TRACK).label);
    radio.flow({ticks:0});assert.deepEqual(actions.at(-1),['start',ENDLESS_TRACK,0]);
});

test('one six-second warning per crossing, undo restores the arrangement and a win lets the last arrival ring out',()=>{
    const {radio,actions,sounds}=setup();
    radio.select(15);radio.flow({ticks:0});
    for(const remaining of [7,6,5,4])radio.tick({remaining});
    radio.tick({remaining:0,done:true});
    assert.deepEqual(actions.slice(-2),[['duck'],['phase','flow']]);
    radio.rewind({remaining:8,saved:0});
    radio.flow({ticks:60});radio.tick({remaining:6});radio.finish(true);
    assert.deepEqual(sounds.map(([id])=>id),['tideFlow','tideClock','tideUndo','tideClock','tideSafe']);
    assert.ok(sounds.at(-1)[1]>0);
    assert.equal(actions.at(-1)[0],'pause');
    radio.finish(false);assert.equal(sounds.at(-1)[0],'tideLost');
});

test('all fourteen Tidekeeper effects are registered and used by the game or soundtrack',()=>{
    const effects=[...read('audio.js').matchAll(/\b(tide[A-Z]\w+): \{ tones:/g)].map(m=>m[1]);
    assert.equal(effects.length,14);
    const source=read('tidekeeper/game.js')+read('tidekeeper/soundtrack.js');
    for(const name of effects)assert.ok(source.includes("'"+name+"'"),name);
    assert.doesNotMatch(source,/play\('(?:bubble|ferry)/);
});

test('actual audio library remembers independent settings and degrades gracefully without Web Audio',()=>{
    const data=new Map([['casharcade-tidekeeper-music-muted','1'],['casharcade-tidekeeper-music-volume','0.39']]);
    const context={localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}};
    context.window=context;
    runInNewContext(read('audio.js'),context);runInNewContext(read('music.js'),context);
    const {radio,get}=setup(context);
    radio.select(0);radio.open();
    assert.equal(get('volume').value,'39');assert.ok(get('listen').disabled);
    get('sound').click();get('music').click();
    assert.equal(data.get('casharcade-tidekeeper-sound-muted'),'1');
    assert.equal(data.get('casharcade-tidekeeper-music-muted'),'0');
    for(const value of ['0','32']){
        get('volume').value=value;get('volume').dispatchEvent(new Event('input'));
        assert.equal(get('listen').disabled,value==='0');
    }
    assert.equal(data.get('casharcade-tidekeeper-music-volume'),'0.32');
    get('listen').click();assert.ok(get('listen').disabled);assert.match(get('track').textContent,/無法播放/);
    assert.equal(get('listen').getAttribute('aria-pressed'),'false');
});

test('a missing audio library never prevents a new game, pause, undo or retry',()=>{
    const {radio,get}=setup({});
    assert.ok(get('listen').disabled && get('music').disabled && get('sound').disabled);
    for(const id of [0,29,-1]){
        radio.select(id);radio.open();radio.flow({ticks:0});radio.tick({remaining:5});
        radio.pause();radio.rewind({remaining:9,saved:0});radio.flow({ticks:32});radio.finish(false);
    }
});
