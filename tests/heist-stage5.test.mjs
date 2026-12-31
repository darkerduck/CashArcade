import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { levels, regions } from '../heist/levels.js';
import { demonstration } from '../heist/demo.js';
import { Session } from '../heist/engine.js';
import { figures, layoutBadges } from '../heist/overlay.js';
import { profile, notesForStep } from '../heist/score.js';
import { soundtrack } from '../heist/soundtrack.js';

const root=new URL('../',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');
const lobby=read('index.html'), page=read('heist/index.html');
const heistCard=lobby.match(/<article class="game-card heist-card"[\s\S]*?<\/article>/)[0];

test('lobby retains machine 20 without renumbering or removing any previous game',()=>{
    const cards=[...lobby.matchAll(/<article class="game-card (\w+)-card">[\s\S]*?<\/article>/g)];
    assert.deepEqual(cards.map(m=>m[1]),[
        'witness','glass','dragon','glyphshift','cuts','thunder','tidekeeper','express','heist','sixfold','ferry','afterglow','cogfront','aurora','bubbles','asteroids','arena','pulse',
        'reactor','prism','circuit','gravity','drift','assault','missile','snake','breakout','flappy',
    ]);
    // The original cabinet numbers are stable, even where display order differs.
    const numbers=[28,27,26,25,24,23,22,21,20,19,18,17,16,15,14,13,12,11,9,10,7,8,6,5,4,1,2,3];
    for (const [i,[markup,slug]] of cards.entries()) {
        assert.ok(markup.includes('href="./'+slug+'/"'),slug);
        assert.equal(Number(markup.match(/class="card-number">(\d+)/)[1]),numbers[i],slug);
    }
    assert.match(heistCard,/20 \/ EIGHT SECOND HEIST/);
    assert.match(heistCard,/<h2>八秒共犯<\/h2>/);
    assert.match(heistCard,/時間迴圈.*六區三十關.*全程免費/);
    assert.match(lobby,/28 MACHINES ONLINE/);
});

test('heist, its dependencies and both lobby links resolve at either deployment depth',()=>{
    const href=heistCard.match(/class="play-link" href="([^"]+)"/)[1];
    const exits=[...page.matchAll(/<a (?:class="brand"|id="return-lobby") href="([^"]+)"/g)];
    assert.equal(exits.length,2);
    const imports=JSON.parse(page.match(/<script type="importmap">([^<]+)</)[1]).imports;
    const paths=[...page.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m=>m[1]);
    for (const base of ['https://example.test/','https://example.test/CashArcade/']) {
        const target=new URL(href,base);
        assert.equal(target.href,base+'heist/');
        for (const [,link] of exits) assert.equal(new URL(link,target).href,base);
        for (const path of [...paths,...Object.values(imports)]) {
            const asset=new URL(path,target);
            assert.ok(asset.href.startsWith(base),path);
            assert.ok(existsSync(new URL(asset.href.slice(base.length),root)),path);
        }
    }
});

test('cover is a 1672 x 941 JPEG with a saved text-free art brief',()=>{
    assert.match(heistCard,/assets\/covers\/heist\.jpg\?v=\d+" alt="" width="1672" height="941"/);
    assert.match(read('assets/covers/heist-prompt.txt'),/ABSOLUTELY NO WORDS/);
    const jpg=readFileSync(new URL('assets/covers/heist.jpg',root));
    assert.equal(jpg.readUInt16BE(0),0xffd8);
    for (let i=2;i+9<jpg.length;) {
        const marker=jpg.readUInt16BE(i), size=jpg.readUInt16BE(i+2);
        if (marker===0xffc0 || marker===0xffc2) {
            assert.equal(jpg.readUInt16BE(i+5),941);
            assert.equal(jpg.readUInt16BE(i+7),1672);
            return;
        }
        assert.ok(size>=2 && marker!==0xffda);
        i+=size+2;
    }
    assert.fail('JPEG frame header not found');
});

test('six distinct 16-bar loops cover five rooms apiece and return to the same downbeat',()=>{
    const labels=new Set(),melodies=new Set();
    for (const [i,region] of regions.entries()) {
        const theme=profile(i*5+1);
        assert.ok(theme.label.startsWith(region+'・'));
        assert.ok(theme.bpm>=96 && theme.bpm<=135);
        labels.add(theme.label);
        const rooms=levels.filter(l=>l.region===region);
        assert.equal(rooms.length,5);
        for (const {id} of rooms) assert.deepEqual(profile(id),{...theme,level:id});
        const loop=Array.from({length:256},(_,n)=>notesForStep(theme,n));
        const voices=new Set();
        for (const [step,notes] of loop.entries()) {
            assert.deepEqual(notes,notesForStep(theme,step+256));
            for (const {voice,note,length,level} of notes) {
                voices.add(voice);
                assert.ok(length>0 && length<=4 && level>0 && level<=1);
                if (['kick','snare','hat'].includes(voice)) assert.equal(note,0);
                else assert.ok(Number.isInteger(note) && note>=24 && note<=96);
            }
        }
        assert.deepEqual([...voices].sort(),['arp','bass','echo','hat','kick','lead','snare']);
        melodies.add(JSON.stringify(loop.map(step=>step.filter(n=>n.voice==='lead'))));
    }
    assert.equal(labels.size,6);
    assert.equal(melodies.size,6);
});

class Control extends EventTarget {
    attrs=new Map();
    setAttribute(key,value) {this.attrs.set(key,value);}
    getAttribute(key) {return this.attrs.get(key);}
    click() {if (!this.disabled) {this.dispatchEvent(new Event('click'));this.onclick?.();}}
}
function controls() {
    const nodes=new Map();
    return id=>{
        if (!nodes.has(id)) nodes.set(id,new Control());
        return nodes.get(id);
    };
}
function instrument(t,player) {
    const previous=globalThis.CashArcadeMusic;
    t.after(()=>{
        if (previous) globalThis.CashArcadeMusic=previous;
        else delete globalThis.CashArcadeMusic;
    });
    globalThis.CashArcadeMusic=player;
}

test('music starts once, pauses and resumes across takes, and stops preview on a room change',t=>{
    const calls=[],get=controls();
    instrument(t,{create:()=>({
        start:id=>calls.push(id),pause:()=>calls.push('pause'),resume:()=>calls.push('resume'),
    })});
    const music=soundtrack(get,null,1);
    music.update(false);
    music.update(true); music.update(true); music.update(false);
    get('listen').click();
    assert.equal(get('listen').getAttribute('aria-pressed'),'true');
    music.update(false);
    music.select(6);
    assert.equal(get('listen').getAttribute('aria-pressed'),'false');
    assert.ok(get('track-title').textContent.startsWith('雨夜畫廊'));
    music.update(true); music.select(6); music.stop();
    assert.deepEqual(calls,[1,'pause','resume','pause',6,'pause']);
});

test('real shared audio controls persist independent mutes and keep the selected room label',t=>{
    const values=new Map([['casharcade-heist-music-muted','1'],['casharcade-heist-music-volume','.36']]);
    const env={localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}};
    env.window=env;
    runInNewContext(read('audio.js'),env);
    runInNewContext(read('music.js'),env);
    instrument(t,env.CashArcadeMusic);
    const get=controls(),toggle=get('sound');
    const sfx=env.CashArcadeAudio.create({storageKey:'casharcade-heist-muted',toggleButton:toggle,musicMix:true});
    const music=soundtrack(get,sfx,5);
    assert.equal(get('music-volume').value,'36');
    assert.equal(get('listen').disabled,true);
    assert.equal(sfx.isMuted(),false);
    music.select(11);
    get('music-toggle').click();
    assert.equal(get('listen').disabled,false);
    toggle.click();
    assert.equal(values.get('casharcade-heist-muted'),'1');
    assert.equal(values.get('casharcade-heist-music-muted'),'0');
    get('music-volume').value='0';
    get('music-volume').dispatchEvent(new Event('input'));
    assert.equal(values.get('casharcade-heist-music-volume'),'0');
    assert.equal(get('listen').disabled,true);
    assert.ok(get('track-title').textContent.startsWith('中央金庫'));
    music.update(true);
    get('music-volume').value='27';
    get('music-volume').dispatchEvent(new Event('input'));
    assert.match(get('track-title').textContent,/無法播放音樂/); // No Web Audio in this context.
    assert.equal(values.get('casharcade-heist-music-volume'),'0.27');
    music.stop();
});

test('door, patrol and team events have distinct effects, with ducking on alarms and handoffs',t=>{
    const sounds=[],get=controls();
    let ducks=0;
    instrument(t,{create:()=>({duck:()=>ducks++})});
    const music=soundtrack(get,{play:effect=>sounds.push(effect)},30);
    for (const type of ['open','close','bell','seen','caught','handoff','erase','delay','cross']) music.cue(type);
    assert.deepEqual(sounds,['heistUnlock','heistLock','heistBell','heistSeen','heistAlarm','heistHandoff','heistErase','heistDelay']);
    assert.equal(ducks,5);
    const synth=read('audio.js');
    for (const name of sounds) assert.ok(synth.includes(name+': { tones:'));
    for (const hazard of ['beam','laser']) music.cue(hazard);
    assert.deepEqual(sounds.slice(-2),['heistAlarm','heistAlarm']);
    assert.equal(ducks,7);
});

test('missing audio and a free retry leave the final four recordings playable without a payment client',t=>{
    const get=controls();
    instrument(t,undefined);
    const music=soundtrack(get,null,30);
    assert.ok(get('listen').disabled && get('music-toggle').disabled);
    const room=levels[29],solution=demonstration(room,true);
    const session=new Session(room,solution.tapes.map(tape=>({tape})));
    const before=session.tapes.map(tape=>tape.slice());
    music.update(true);
    session.start();
    session.advance(8,0);
    assert.equal(session.mode,'failed');
    music.cue('timeout');
    assert.equal(session.retry(),true);
    assert.equal(session.mode,'ready');
    assert.deepEqual(session.tapes,before);
    session.start();
    for (const input of solution.tape) session.step(input);
    assert.equal(session.mode,'won');
    music.stop();
    const sources=readdirSync(new URL('heist/',root)).filter(file=>file.endsWith('.js')).map(file=>read('heist/'+file));
    assert.doesNotMatch([page,...sources].join('\n'),/CashLink|linkincash|PaymentRequest|checkout|XMLHttpRequest|\bfetch\s*\(/i);
});

test('five final-room badges stay separate through every crossing and preview, including the phone edges',()=>{
    const solution=demonstration(levels[29],true);
    const team=new Session(solution.level,solution.tapes.map(tape=>({tape})));
    assert.ok(team.edit(1));
    team.start();
    for (const mask of solution.tapes[1]) team.step(mask);
    for (const source of [solution,team.take]) {
        for (const frame of source.frames) {
            const people=figures(frame);
            for (const [width,scale] of [[310,18],[380,22],[844,18],[1004,40]]) {
                const actors=[];
                people.forEach((p,slot)=>{
                    if (!p) return;
                    const preview=slot>frame.copies.length;
                    const half=preview?28:p.alert?15:width<900?10:16;
                    const y=scale*p.z*.81;
                    actors.push({slot,anchor:width/2+p.x*scale,half,top:y-(p.alert?21:11),bottom:y+15});
                });
                layoutBadges(actors,3,width-3);
                for (const a of actors) {
                    assert.ok(a.left>=2.99 && a.right<=width-2.99);
                    for (const b of actors) {
                        if (a.slot>=b.slot || a.top>=b.bottom || b.top>=a.bottom) continue;
                        assert.ok(a.left>=b.right+3 || b.left>=a.right+3,'crowded tick '+frame.tick);
                    }
                }
            }
        }
    }
});

test('alert and preview widths push adjacent badges apart without moving an unrelated row',()=>{
    const actors=[
        {anchor:373,slot:0,half:15,top:30,bottom:58},
        {anchor:371,slot:2,half:28,top:37,bottom:57},
        {anchor:298,slot:3,half:11,top:38,bottom:57},
        {anchor:373,slot:4,half:10,top:75,bottom:94},
    ];
    layoutBadges(actors,3,387);
    const [alert,preview,adjacent,isolated]=actors;
    assert.ok(alert.right<=387);
    assert.ok(adjacent.right<preview.left && preview.right<alert.left);
    assert.equal(isolated.left,363);
});
