import * as score from './score.js';
import { PER_PORT, ports } from './contracts.js';

// A contract and its drill share the same theme. Free routes use a selection
// from the six districts, from the harbor to the sunrise finale.
const freeThemes=[0,1,3,4,5];
export const trackFor=train=>train.night?train.id+1:freeThemes[train.id]*PER_PORT+1;

export function arrivalCue(event) {
    if(event.bonus)return 'expressGold';
    if(event.perfect)return 'expressCenter';
    if(event.hit)return 'expressDock';
    if(event.blocked)return 'expressGate';
    if(event.broken)return 'expressGlass';
    return 'expressMiss';
}

export function soundtrack(get,sound) {
    const toggle=get('music-toggle'),volume=get('volume'),track=get('track'),listen=get('listen');
    const music=globalThis.CashArcadeMusic?.create({
        score,storagePrefix:'casharcade-express-music',toggleButton:toggle,
        volumeInput:volume,volumeLabel:get('percent'),trackLabel:track,audioOutput:sound?.musicOutput,
    });
    let level=1,selection=1,phase=0,preview=false,restore=false,warned=false;
    const play=(type,delay=0)=>sound?.play(type,delay);

    function display() {
        const unavailable=!music || track.textContent.includes('無法播放');
        const quiet=unavailable || toggle.getAttribute('aria-pressed')==='false' || volume.value==='0';
        if(quiet && preview){
            preview=false;
            music?.pause();
        }
        get('music').dataset.muted=String(quiet);
        listen.disabled=quiet;
        listen.textContent=preview?'停止試聽':'試聽';
        listen.setAttribute('aria-pressed',String(preview));
        const theme=score.profile(selection);
        get('station-number').textContent='0'+(theme.port+1)+' / 0'+ports.length;
        if(!music)track.textContent='無法載入配樂';
        else if(!unavailable)track.textContent=theme.label;
    }
    function stopPreview(){
        if(!preview)return;
        preview=false;
        music?.pause();
        display();
    }
    function tune(step) {
        const port=(score.profile(selection).port+step+ports.length)%ports.length;
        selection=port*PER_PORT+1;
        if(preview)music.start(selection);
        display();
    }
    get('previous-track').onclick=()=>tune(-1);
    get('next-track').onclick=()=>tune(1);
    listen.onclick=()=>{
        if(preview){stopPreview();return;}
        if(listen.disabled)return;
        preview=true;
        restore=true;
        music.start(selection);
        display();
    };
    toggle.addEventListener('click',display);
    volume.addEventListener('input',display);
    toggle.disabled=volume.disabled=get('music').disabled=!music;
    display();
    return {
        stopPreview,
        select(train) {
            stopPreview();
            selection=level=trackFor(train);
            phase=train.express?'express':0;
            restore=warned=false;
            display();
        },
        pause() {stopPreview();music?.pause();},
        open() {selection=level;display();},
        resume() {
            if(restore)music?.start(level,phase);
            else music?.resume();
            restore=false;
        },
        start(train) {
            restore=false;
            sound?.resume();
            music?.start(level,phase);
            if(train.express)play('expressRush');
            else if(train.relay && train.previous.hp<train.hp)play('expressRepair');
            else play('expressHorn');
        },
        tick(train) {
            if(train.state!=='running' || train.practice || train.sentAt!==null)return;
            if(!warned && train.remaining<=5 && train.remaining>0) {
                warned=true;
                play('expressWarning');
                music?.duck();
            }
            if(phase!=='final' && (train.left<=2 || warned)) {
                phase='final';
                music?.phase(phase);
            }
        },
        cue(e,train) {
            if(e.type==='release') {
                play('expressUncouple');
                music?.duck();
            } else if(e.type==='arrive') {
                play(arrivalCue(e));
                if(!e.hit || e.bonus)music?.duck();
            } else if(e.type==='finish' && !train.practice) {
                play(train.passed?'expressArrival':'expressBrake',.24);
            }
        },
    };
}
