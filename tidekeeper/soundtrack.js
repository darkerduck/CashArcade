import * as score from './score.js';
import {bays,BAY_SIZE} from './reefs.js';

export function soundtrack(get,services=globalThis){
    const sound=get('sound'),toggle=get('music'),volume=get('volume'),track=get('track'),listen=get('listen');
    const audio=services.CashArcadeAudio?.create({
        toggleButton:sound,storageKey:'casharcade-tidekeeper-sound-muted',outputLevel:.27,musicMix:true,
    });
    const music=services.CashArcadeMusic?.create({
        score,storagePrefix:'casharcade-tidekeeper-music',toggleButton:toggle,volumeInput:volume,
        volumeLabel:get('percent'),trackLabel:track,audioOutput:audio?.musicOutput,fills:false,
    });
    const play=(cue,delay)=>audio?.play(cue,delay);
    let level=1,selection=1,playing=false,preview=false,phase=0,warned=false;
    function render(){
        const unavailable=!music || track.textContent.includes('無法播放');
        const quiet=unavailable || toggle.getAttribute('aria-pressed')==='false' || volume.value==='0';
        if(preview && quiet){preview=false;music?.pause();}
        listen.disabled=quiet;
        listen.textContent=preview?'停止試聽':'試聽';
        listen.setAttribute('aria-pressed',String(preview));
        const theme=score.profile(selection);
        get('area').textContent=theme.area+'　'+(theme.track+1)+' / '+(bays.length+1);
        if(!unavailable)track.textContent=theme.label;
        else if(!music)track.textContent='無法載入配樂';
        const muted=!audio || audio.isMuted();
        sound.querySelector('use').setAttribute('href',muted?'#sound-off':'#sound-on');
        sound.querySelector('span').textContent=muted?'音效關':'音效開';
    }
    function pause(){
        music?.pause();
        preview=false;
        if(!get('audioPanel').hidden)render();
    }
    function tune(n){
        const count=bays.length+1;
        selection=(score.profile(selection).track+n+count)%count*BAY_SIZE+1;
        if(preview)music.start(selection);
        render();
    }
    get('prev').onclick=()=>tune(-1);
    get('next').onclick=()=>tune(1);
    listen.onclick=()=>{
        if(preview){pause();return;}
        if(listen.disabled)return;
        preview=true;
        // A preview replaces the current sequencer. Restore the correct bay on resume.
        playing=false;
        music.start(selection);
        render();
    };
    toggle.addEventListener('click',render);
    volume.addEventListener('input',render);
    sound.addEventListener('click',render);
    sound.disabled=!audio;
    toggle.disabled=volume.disabled=!music;
    render();

    return {
        play,pause,
        select(id){
            pause();
            selection=level=id<0?score.ENDLESS_TRACK:id+1;
            phase=0;warned=playing=false;
        },
        open(){selection=level;render();},
        flow(game){
            if(playing)music?.resume();
            else {
                audio?.resume();
                music?.start(level,phase);
                playing=true;
            }
            if(!game.ticks)play('tideFlow');
        },
        rewind(game){
            pause();
            playing=false;
            phase=game.saved?'flow':0;
            warned=game.remaining<=6;
            play('tideUndo');
        },
        tick(game){
            if(game.done)return;
            if(!warned && game.remaining<=6){
                warned=true;
                play('tideClock');
                music?.duck();
            }
            if(!phase && (game.saved || warned)){
                phase='flow';
                music?.phase(phase);
            }
        },
        finish(won){
            pause();
            play(won?'tideSafe':'tideLost',won ? .13 : 0);
        },
    };
}
