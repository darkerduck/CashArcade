import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { Run, HZ, forecast, routes } from '../express/engine.js';
import { contracts, ports } from '../express/contracts.js';
import { fresh, RelayLeg } from '../express/relay.js';
import { alignment } from '../express/feedback.js';
import { profile, notesForStep } from '../express/score.js';
import { arrivalCue, soundtrack, trackFor } from '../express/soundtrack.js';
import { inputs, mainLine } from './express-rides.mjs';

const root=new URL('../',import.meta.url);
const read=file=>readFileSync(new URL(file,root),'utf8');
const home=read('index.html'),page=read('express/index.html');
const card=home.match(/<article class="game-card express-card">([\s\S]+?)<\/article>/)[1];

test('machine 21 remains in the lobby and both exits preserve root and project paths',()=>{
    assert.deepEqual([...home.matchAll(/class="card-number">(\d+)/g)].map(m=>Number(m[1])),
        [28,27,26,25,24,23,22,21,20,19,18,17,16,15,14,13,12,11,9,10,7,8,6,5,4,1,2,3]);
    assert.match(home,/28 MACHINES ONLINE/);
    assert.match(card,/21 \/ MIDNIGHT EXPRESS/);
    assert.match(card,/<h2>末班甩掛<\/h2>/);
    assert.match(card,/單鍵投遞.*三十關＋無盡.*全程免費/);
    assert.match(card,/開出末班車/);
    const href=card.match(/class="play-link" href="([^"]+)"/)[1];
    const exits=[...page.matchAll(/<a\b[^>]*href="([^"]+)"/g)];
    assert.equal(exits.length,2);
    for(const prefix of ['https://example.test/','https://example.test/CashArcade/']){
        const target=new URL(href,prefix);
        assert.equal(target.href,prefix+'express/');
        for(const [,link] of exits)assert.equal(new URL(link,target).href,prefix);
        for(const [,path] of page.matchAll(/(?:src|href)="([^"#]+)"/g)) {
            const address=new URL(path,target);
            assert.ok(address.href.startsWith(prefix));
            assert.ok(existsSync(new URL(address.href.slice(prefix.length),root)),path);
        }
    }
    for(const file of readdirSync(new URL('express/',root)).filter(f=>f.endsWith('.js'))){
        const source=read('express/'+file);
        for(const [,path] of source.matchAll(/from '([^']+)'/g)){
            assert.ok(path.startsWith('./'));
            assert.ok(existsSync(new URL('express/'+path,root)),path);
        }
        assert.doesNotMatch(source+page,/CashLink|linkincash|PaymentRequest|checkout|XMLHttpRequest|\bfetch\s*\(/i);
    }
});

test('thumbnail uses a full-size 1672 × 941 JPEG and the art brief excludes overlays',()=>{
    assert.match(card,/express\.jpg\?v=1" alt="" width="1672" height="941"/);
    const brief=read('assets/covers/express-prompt.txt');
    for(const key of ['ImageGen','NO WORDS','letters','numerals','logos','watermark','no UI'])assert.ok(brief.includes(key));
    const art=readFileSync(new URL('assets/covers/express.jpg',root));
    assert.ok(art.length>50000 && art.length<1000000);
    assert.equal(art.readUInt16BE(0),0xffd8);
    for(let pos=2;pos+9<art.length;) {
        const marker=art.readUInt16BE(pos),size=art.readUInt16BE(pos+2);
        if(marker===0xffc0 || marker===0xffc2) {
            assert.equal(art.readUInt16BE(pos+5),941);
            assert.equal(art.readUInt16BE(pos+7),1672);
            return;
        }
        assert.ok(size>=2 && marker!==0xffda);
        pos+=2+size;
    }
    assert.fail('Missing image frame');
});

test('the live gauge matches every receipt on all 30 contracts and both branches of all gold routes',()=>{
    for(const [id,series] of inputs.entries()) {
        for(const taps of [series,mainLine[id+1]].filter(Boolean)){
            const t=new Run(id,true);
            t.start();
            for(const tick of taps){
                t.advance((tick-t.ticks)/HZ);
                const aim=forecast(t);
                const mark=alignment(aim);
                assert.equal(mark.label,'正中');
                assert.ok(Math.abs(mark.offset)<=mark.center);
                assert.ok(t.release());
                t.advance(aim.duration);
                const receipt=t.results.at(-1);
                assert.equal(receipt.bonus,aim.bonus);
                assert.deepEqual(alignment(receipt),mark);
            }
        }
    }
});

test('left means early in either direction, closed gates override alignment, extremes stay on scale',()=>{
    for(const id of [0,5]){
        const t=new Run(id,true);
        t.start();
        assert.deepEqual([alignment(forecast(t)).label,alignment(forecast(t)).offset],['偏早',-1.85]);
        t.advance((inputs[id][0]+60)/HZ);
        assert.equal(alignment(forecast(t)).label,'偏晚');
        assert.equal(alignment(forecast(t)).offset,1.85);
    }
    const t=new Run(10,true);
    t.start();t.advance(.88);
    assert.equal(alignment(forecast(t)).label,'關閘');
});

test('each district has its own 16-bar loop and two denser arrangements',()=>{
    const melodies=new Set(),labels=new Set();
    for(const [port,area] of ports.entries()) {
        const level=port*5+1;
        const theme=profile(level);
        labels.add(theme.label);
        assert.ok(theme.label.startsWith(area.name+'・'));
        let previous=0;
        for(const [intensity,phase] of ['standard','express','final'].entries()){
            const active=profile(level,phase);
            assert.equal(active.intensity,intensity);
            assert.equal(active.bpm,theme.bpm+intensity*4);
            const notes=Array.from({length:256},(_,i)=>notesForStep(active,i));
            const events=notes.flat();
            assert.ok(events.length>previous);
            previous=events.length;
            if(!intensity)melodies.add(JSON.stringify(notes.map(step=>step.filter(n=>n.voice==='lead'))));
            for(const [i,step] of notes.entries())assert.deepEqual(notesForStep(active,i+256),step);
            assert.deepEqual([...new Set(events.map(n=>n.voice))].sort(),['arp','bass','echo','hat','kick','lead','snare']);
            for(const {voice,note,length,level} of events) {
                assert.ok(length>0 && length<=4 && level>0 && level<=1);
                if(['hat','kick','snare'].includes(voice))assert.equal(note,0);
                else assert.ok(Number.isInteger(note) && note>=24 && note<=96);
            }
        }
    }
    assert.equal(melodies.size,6);
    assert.equal(labels.size,6);
    for(const [id] of contracts.entries())assert.equal(profile(trackFor(new Run(id,true))).port,Math.floor(id/5));
    for(let legs=0;legs<36;legs++)assert.equal(profile(trackFor(new RelayLeg({...fresh(),legs}))).port,legs%6);
    assert.deepEqual(routes.map((_,id)=>profile(trackFor(new Run(id))).port),[0,1,3,4,5]);
});

class Button extends EventTarget {
    attrs=new Map();
    dataset={};
    textContent='';
    setAttribute(name,value){this.attrs.set(name,value);}
    getAttribute(name){return this.attrs.get(name);}
    click(){if(!this.disabled){this.dispatchEvent(new Event('click'));this.onclick?.();}}
}
function harness(t,player) {
    const previous=globalThis.CashArcadeMusic,actions=[],sounds=[],buttons=new Map();
    t.after(()=>{if(previous)globalThis.CashArcadeMusic=previous;else delete globalThis.CashArcadeMusic;});
    const get=id=>{
        if(!buttons.has(id))buttons.set(id,new Button());
        return buttons.get(id);
    };
    globalThis.CashArcadeMusic=player===null?undefined:player??{create:()=>Object.fromEntries(
        ['pause','start','resume','duck','phase'].map(key=>[key,(...args)=>actions.push([key,...args])]))};
    const radio=soundtrack(get,{play:(name,delay)=>sounds.push([name,delay]),resume(){}});
    return {get,radio,actions,sounds};
}

test('browse without starting playback, preview wraps and returning restores the original express theme',t=>{
    const {get,radio,actions}=harness(t);
    const leg=new RelayLeg({...fresh(),legs:5},true);
    radio.select(leg);
    radio.open();get('next-track').click();
    assert.match(get('track').textContent,/星港碼頭/);
    assert.deepEqual(actions,[]);
    radio.start(leg);radio.pause();radio.open();
    assert.match(get('track').textContent,/日出終站/);
    get('listen').click();get('next-track').click();get('previous-track').click();
    assert.equal(get('listen').getAttribute('aria-pressed'),'true');
    radio.stopPreview();radio.resume();
    assert.deepEqual(actions,[['start',26,'express'],['pause'],['start',26],['start',1],['start',26],['pause'],['start',26,'express']]);
    radio.pause();radio.resume();
    assert.deepEqual(actions.slice(-2),[['pause'],['resume']]);
});

test('warning and final arrangement fire once even with repeated frames, paused deadlines or completed launches',t=>{
    const {radio,actions,sounds}=harness(t);
    const train=new Run(0,true);
    radio.select(train);train.start();radio.start(train);
    train.advance(21);train.pause();radio.tick(train);
    assert.equal(sounds.length,1);
    train.resume();radio.tick(train);radio.tick(train);
    assert.deepEqual(sounds,[['expressHorn',0],['expressWarning',0]]);
    assert.deepEqual(actions,[['start',1,0],['duck'],['phase','final']]);
    const next=new Run(0,true);
    radio.select(next);next.start();
    for(const tick of inputs[0]){
        next.advance((tick-next.ticks)/HZ);next.release();radio.tick(next);
    }
    assert.deepEqual(actions.at(-1),['phase','final']);
    assert.equal(actions.filter(([type])=>type==='phase').length,2);
    assert.equal(sounds.length,2);
});

test('coupler, priority targets, repair, express, arrival, failure and all miss types have registered sounds',t=>{
    const {radio,sounds}=harness(t);
    for(const leg of [new RelayLeg(),new RelayLeg({...fresh(),legs:1,hp:2}),new RelayLeg({...fresh(),legs:1},true)]){
        radio.select(leg);radio.start(leg);
    }
    radio.cue({type:'release'});
    for(const state of [{hit:true},{hit:true,perfect:true},{hit:true,perfect:true,bonus:true},{blocked:true},{broken:true},{}]){
        radio.cue({type:'arrive',...state});
    }
    assert.equal(arrivalCue({perfect:true,bonus:true}),'expressGold');
    radio.cue({type:'finish'},{passed:true});radio.cue({type:'finish'},{passed:false});
    radio.cue({type:'finish'},{practice:true});
    assert.deepEqual(sounds.map(([name])=>name),['Horn','Repair','Rush','Uncouple','Dock','Center','Gold','Gate','Glass','Miss','Arrival','Brake'].map(n=>'express'+n));
    assert.deepEqual(sounds.slice(-2).map(([,delay])=>delay),[.24,.24]);
    const registry=read('audio.js');
    for(const [name] of [...sounds,['expressWarning']])assert.ok(registry.includes(name+': { tones:'));
});

test('real audio controls keep effect mute separate, persist volume, and handle missing Web Audio',t=>{
    const data=new Map([['casharcade-express-music-muted','1'],['casharcade-express-music-volume','0.39']]);
    const context={localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}};
    context.window=context;
    runInNewContext(read('audio.js'),context);runInNewContext(read('music.js'),context);
    const {radio,get}=harness(t,context.CashArcadeMusic);
    const sound=context.CashArcadeAudio.create({storageKey:'casharcade-express-sound-muted',toggleButton:get('sound')});
    radio.select(new Run(20,true));radio.open();
    assert.equal(get('volume').value,'39');
    assert.ok(get('listen').disabled);
    get('music-toggle').click();get('sound').click();
    assert.ok(sound.isMuted());
    assert.equal(data.get('casharcade-express-music-muted'),'0');
    assert.match(get('track').textContent,/星砂群島/);
    get('volume').value='0';get('volume').dispatchEvent(new Event('input'));
    assert.ok(get('listen').disabled);
    get('volume').value='34';get('volume').dispatchEvent(new Event('input'));
    assert.equal(data.get('casharcade-express-music-volume'),'0.34');
    get('listen').click();assert.match(get('track').textContent,/無法播放音樂/);
    assert.ok(get('listen').disabled);
    assert.equal(get('listen').getAttribute('aria-pressed'),'false');
    assert.equal(get('listen').textContent,'試聽');
    get('next-track').click();
    assert.match(get('track').textContent,/無法播放音樂/);
    assert.ok(get('listen').disabled);
    radio.stopPreview();
});

test('a browser missing both audio libraries can play a whole run and restart',t=>{
    const {get}=harness(t,null);
    const radio=soundtrack(get,null);
    assert.ok(get('music').disabled && get('listen').disabled);
    for(let i=0;i<2;i++){
        const train=new Run(0,true);
        radio.select(train);train.start();radio.start(train);
        for(const tick of inputs[0]){
            train.advance((tick-train.ticks)/HZ);train.release();radio.tick(train);
        }
        train.advance(5);
        for(const event of train.drain())radio.cue(event,train);
        assert.equal(train.score,600);
        radio.pause();
    }
});
