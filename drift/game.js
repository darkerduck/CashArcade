(() => {
    'use strict';
    const $=id=>document.getElementById(id), {Game,TRACKS}=NeonDrift;
    const storage=NeonDriftStorage.create(), settings=storage.load(), audio=new NeonDriftAudio.Audio();
    let game=new Game(settings.track), renderer=new NeonDriftRenderer.Renderer($('game-canvas'));
    const keys=new Set(), pointers=new Map();let previous=0,reported=false,lastHud=0,lastRender=0,lastRenderKey='';
    // Dark only by design: the light styles are kept, but there is no switch, so a saved light preference must not apply.
    const theme='dark';
    document.documentElement.dataset.theme=theme;
    // No on-page option by design: only follow the operating system preference.
    const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
    function save(){if(!storage.save(settings))$('storage-note').textContent='瀏覽器無法儲存紀錄；仍可在本頁免費遊玩。';}
    if(!storage.available)$('storage-note').textContent='瀏覽器儲存不可用；紀錄只保留在本頁。';
    function clearInput(){keys.clear();pointers.clear();for(const id of ['left','right','drift'])$(id).classList.remove('active');}
    function record(){const r=settings.records[settings.track];r.score=Math.max(r.score,Math.floor(game.score));r.combo=Math.max(r.combo,game.maxCombo);if(game.bestLap>0&&Number.isFinite(game.bestLap))r.lap=r.lap?Math.min(r.lap,game.bestLap):game.bestLap;save();}
    function formatLap(v){return v>0&&Number.isFinite(v)?v.toFixed(2)+'s':'—';}
    function updateHud(){$('position').textContent=game.rank+' / 3';$('durability').textContent=Math.ceil(game.health)+'%';$('durability').dataset.damaged=String(game.health<35);const r=settings.records[settings.track];$('time').textContent=Math.max(0,game.timeLeft).toFixed(1);$('score').textContent=Math.floor(game.score).toString().padStart(6,'0');$('laps').textContent=String(game.laps).padStart(2,'0');$('best-lap').textContent=formatLap(game.bestLap&&r.lap?Math.min(game.bestLap,r.lap):game.bestLap||r.lap);$('lap-time').innerHTML=(game.lapTime||0).toFixed(2)+' <small>LAP</small>';$('speed').innerHTML=Math.round(game.car.speed*.65)+' <small>KM/H</small>';$('combo').textContent='×'+Math.max(1,game.combo);const energy=Math.round(100*(game.boost>0?game.boost:game.charge));$('boost-fill').style.width=energy+'%';$('boost-meter').setAttribute('aria-valuenow',energy);$('boost-label').textContent=game.offroad?'OFF ROAD / 回到賽道':game.boost>0?'BOOST / 全速衝刺':game.drifting?'CHARGING / 甩尾蓄能':'DRIFT → BOOST';$('best-score').textContent=String(r.score).padStart(6,'0');$('best-combo').textContent='×'+r.combo;}
    function overlay(title,message,button,kicker='OWN THE NIGHT'){$('overlay').hidden=false;$('overlay-title').textContent=title;$('overlay-message').textContent=message;$('start').textContent=button;$('overlay-kicker').textContent=kicker;}
    function ready(index=settings.track){if(index>settings.unlocked)return;audio.pause();record();clearInput();settings.track=index;game=new Game(index);reported=false;save();renderTracks();$('pause').disabled=true;$('pause').textContent='暫停';overlay('每個彎道，都是加速的起點。','自動油門。左右轉向，按住空白鍵甩尾蓄能，出彎放開就加速。90 秒與兩位車手競速；只有第一名且車未毀才解鎖下一賽道。撞護欄會損壞，耐久歸零就爆炸。','點火開跑 →');updateHud();}
    function start(){if(game.state==='finished'&&game.won&&settings.track<2){ready(settings.track+1);return;}audio.unlock();if(game.state==='paused')game.resume();else{if(game.state!=='ready')game=new Game(settings.track);game.start();reported=false;}clearInput();$('overlay').hidden=true;$('pause').disabled=false;$('pause').textContent='暫停';$('game-canvas').focus({preventScroll:true});}
    function pause(){if(game.state==='running'){game.pause();audio.pause();clearInput();record();$('pause').textContent='繼續';overlay('夜色，等你回來。','時間已停止。準備好後繼續這一圈。','繼續駕駛 →','RACE PAUSED');}else if(game.state==='paused')start();}
    function renderTracks(){$('tracks').replaceChildren();TRACKS.forEach((track,i)=>{const b=document.createElement('button');b.className='track';b.type='button';b.disabled=i>settings.unlocked;b.setAttribute('aria-pressed',String(i===settings.track));b.innerHTML='<span>'+(i>settings.unlocked?'🔒':'0'+(i+1))+'</span><div><b>'+track.name+'</b><small>'+track.zone+'</small></div>';b.addEventListener('click',()=>ready(i));$('tracks').append(b);});$('track-note').textContent=['寬闊弧線，找回轉向與甩尾的節奏。','連續彎道，考驗出彎時機與路線。','高速與急彎交錯，挑戰更乾淨的單圈。'][settings.track];}
    $('start').addEventListener('click',start);$('pause').addEventListener('click',pause);$('retry').addEventListener('click',()=>ready());
    function soundUI(){for(const [id,key,label] of [['sound-toggle','sound','♪ 音效'],['music-toggle','music','♫ 音樂']]){$(id).textContent=label+'：'+(settings[key]?'開':'關');$(id).setAttribute('aria-pressed',String(settings[key]));}audio.configure(settings);}
    for(const [id,key] of [['sound-toggle','sound'],['music-toggle','music']])$(id).addEventListener('click',()=>{audio.unlock();settings[key]=!settings[key];soundUI();save();});
    $('volume').value=settings.volume*100;$('volume-value').value=Math.round(settings.volume*100)+'%';$('volume').addEventListener('input',()=>{settings.volume=Number($('volume').value)/100;$('volume-value').value=Math.round(settings.volume*100)+'%';soundUI();save();});
    for(const id of ['left','right','drift']){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();if(game.state!=='running')return;audio.unlock();pointers.set(e.pointerId,id);b.classList.add('active');b.setPointerCapture(e.pointerId);});const release=e=>{pointers.delete(e.pointerId);b.classList.toggle('active',[...pointers.values()].includes(id));};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);b.addEventListener('contextmenu',e=>e.preventDefault());}
    const controls=['ArrowLeft','ArrowRight','KeyA','KeyD','Space','ShiftLeft','ShiftRight'];
    document.addEventListener('keydown',e=>{if(e.target.matches('input,select,textarea')||((e.code==='Space'||e.code==='Enter')&&e.target.closest('button,a')))return;if(controls.includes(e.code)){e.preventDefault();if(game.state==='running'){audio.unlock();keys.add(e.code);};}if(!e.repeat&&['KeyP','Escape'].includes(e.code)){e.preventDefault();pause();}if(!e.repeat&&e.code==='KeyR'){e.preventDefault();ready();}});
    document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{if(game.state==='running')pause();clearInput();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&game.state==='running')pause();clearInput();});
    window.addEventListener('pagehide',()=>{audio.pause();record();clearInput();});
    $('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.machine').requestFullscreen();}catch{$('live').textContent='這個瀏覽器不支援全螢幕；可繼續在頁面遊玩。';}});
    document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'離開全螢幕':'全螢幕';});
    function frame(now){const dt=previous?Math.min((now-previous)/1000,.05):0;previous=now;const held=id=>[...pointers.values()].includes(id);const left=keys.has('ArrowLeft')||keys.has('KeyA')||held('left'),right=keys.has('ArrowRight')||keys.has('KeyD')||held('right');game.update(dt*(renderer.timeScale?.()??1),{steer:Number(right)-Number(left),drift:keys.has('Space')||keys.has('ShiftLeft')||keys.has('ShiftRight')||held('drift')});for(const event of game.drain()){audio.event(event.type);renderer.event?.(event,game);if(event.type==='lap'){record();$('live').textContent='完成第 '+game.laps+' 圈，圈速 '+formatLap(game.bestLap);}}
        if(['finished','destroyed'].includes(game.state)&&!reported){
            reported=true;clearInput();record();$('pause').disabled=true;
            NeonDriftStorage.unlock(settings,game);save();renderTracks();
            const stats='第 '+game.rank+' 名 · '+game.laps+' 圈 · 耐久 '+Math.ceil(game.health)+'% · '+Math.floor(game.score)+' 分';
            const next=game.won&&settings.track<2;
            overlay(game.state==='destroyed'?'車輛爆炸，維修後再戰。':game.won?'第一名！'+(next?'下一條賽道已解鎖。':'三條賽道全部征服。'):'這次未奪冠，再挑戰一次。',stats+(game.won?'':'。須完整有效繞圈、贏得第一名且車未毀才能晉級。'),next?'前往下一賽道 →':'免費重試 →',game.state==='destroyed'?'CAR DESTROYED':game.won?'RACE WON':'RACE COMPLETE');
            $('live').textContent=$('overlay-title').textContent+' '+stats;
        }
        audio.update(game);const reducedMotion=systemMotion.matches;const renderKey=[game.track.id,game.state,theme,reducedMotion,innerWidth,innerHeight,Boolean(document.fullscreenElement)].join(':');if(((game.state==='running'||renderer.busy)&&now-lastRender>=1000/61)||renderKey!==lastRenderKey){renderer.render(game,{theme,reducedMotion});globalThis.CashArcadeNeon?.apply(renderer.canvas,{theme,strength:1});lastRender=now;lastRenderKey=renderKey;}if(now-lastHud>80){updateHud();lastHud=now;}requestAnimationFrame(frame);}
    renderTracks();soundUI();updateHud();requestAnimationFrame(frame);
})();
