import * as score from './score.js';

// The game clock never waits for audio. The sequencer runs through consecutive
// takes in one room, and stops for dialogs, scrubbing and background tabs.
export function soundtrack(get,sound,level) {
    const toggle=get('music-toggle'), listen=get('listen'), slider=get('music-volume');
    const music=globalThis.CashArcadeMusic?.create({
        toggleButton:toggle,volumeInput:slider,volumeLabel:get('volume-value'),
        trackLabel:get('track-title'),score,storagePrefix:'casharcade-heist-music',
        audioOutput:sound?.musicOutput,initialLevel:level,
    });
    let current=level, running=false, started=false, preview=false;
    function update(playing) {
        const active=!!music && (playing || preview);
        if (active===running) return;
        running=active;
        if (!running) music.pause();
        else if (started) music.resume();
        else { music.start(current); started=true; }
    }
    function previewing(on) {
        preview=on;
        listen.textContent=on?'停止試聽':'試聽';
        listen.setAttribute('aria-pressed',String(on));
        update(false);
    }
    function refresh() {
        listen.disabled=!music || toggle.getAttribute('aria-pressed')==='false' || slider.value==='0';
        if (listen.disabled && preview) previewing(false);
        // Until the next gesture starts the new score, the shared player still
        // holds the previous track and may rewrite the label on volume changes.
        if (music && !started) get('track-title').textContent=score.profile(current).label+' · 待命';
    }
    listen.onclick=()=>previewing(!preview);
    toggle.addEventListener('click',refresh);
    slider.addEventListener('input',refresh);
    if (!music) {
        get('track-title').textContent='無法載入音樂';
        toggle.disabled=slider.disabled=true;
    }
    refresh();
    return {
        update,
        select(id) {
            if (current===id) return;
            previewing(false);
            current=id;
            started=false;
            refresh();
        },
        stop() { previewing(false); },
        cue(type) {
            if (['caught','laser','beam','seen','handoff','bell','close'].includes(type)) music?.duck();
            const name=effects[type];
            if (name) sound?.play(name);
        },
    };
}

const effects={
    handoff:'heistHandoff',erase:'heistErase',delay:'heistDelay',cancelDelay:'heistLock',
    bell:'heistBell',open:'heistUnlock',close:'heistLock',blocked:'wall',watch:'starPickup',exit:'win',
    seen:'heistSeen',caught:'heistAlarm',beam:'heistAlarm',laser:'heistAlarm',timeout:'lose',
};
