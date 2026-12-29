import { soundtrack } from './soundtrack.js';
import { demonstration } from './demo.js';
import { Campaign, starsOf } from './storage.js';
import { ALERT_TICKS } from './security.js';
import { figures, badges, clearBadges, tiles, locks, other } from './overlay.js';
import { levels, regions, maxStars, links } from './levels.js';
import { tracks } from './tracks.js';
import { simulate, eventText, causeOf, deviceName, onTile, HZ, LIMIT, direction, UP, DOWN, RIGHT, LEFT, USE, seconds, nearWatch, failureHint } from './engine.js';

const THEME='casharcade-heist-theme';
function applyTheme(light) {
    document.documentElement.dataset.theme=light?'light':'dark';
    document.querySelector('meta[name="theme-color"]').content=light?'#eaf4fc':'#090e1b';
    const button=document.getElementById('theme-toggle');
    button.setAttribute('aria-pressed',String(light));
    button.textContent=light?'切換深色':'切換淺色';
}
try { applyTheme(localStorage.getItem(THEME)==='light'); }
catch { applyTheme(false); }
const $ = id => document.getElementById(id);
const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const icon = (id, name) => {
    const ref = $(id).querySelector('use') || $(id);
    if (ref.getAttribute('href') !== '#i-' + name) ref.setAttribute('href','#i-' + name);
};
const campaign=new Campaign();
let game=campaign.session(), team;
const markers = Object.fromEntries([...tiles,...locks,...tiles.map((_,i)=>other(i)),...badges,'watch','exit','erase','guard1','guard2','bell1','bell2','laser'].map(id=>[id,$(id)]));
const pad = $('stick'), slider = $('scrub'), modal = $('panel');
const sound = window.CashArcadeAudio?.create({
    storageKey:'casharcade-heist-muted',toggleButton:$('sound'),outputLevel:.34,musicMix:true,
});
const music=soundtrack($,sound,game.level.id);
const play = name => sound?.play(name);
const directions = new Map(Object.entries({
    ArrowUp:UP, KeyW:UP, ArrowDown:DOWN, KeyS:DOWN,
    ArrowLeft:LEFT, KeyA:LEFT, ArrowRight:RIGHT, KeyD:RIGHT,
}));
const keys = new Set();
let stickInput = 0, joystick = null, usePointer = null, lastTime = 0;
let render, dialogType, beforeHelp, dirty = true, lastDraw = -Infinity;
let message = '', messageUntil = 0;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clearStick = () => {
    joystick = null;
    stickInput = 0;
    pad.querySelector('b').style.transform = '';
};
function clearInput() {
    keys.clear();
    clearStick();
    pendingUse = false;
    usePointer = null;
}
function held() {
    let mask = stickInput | (usePointer !== null || keys.has('Space') ? USE : 0);
    for (const k of keys) mask |= directions.get(k) || 0;
    return mask;
}
function announce(value) {
    message = value;
    messageUntil = performance.now() + 1500;
    dirty = true;
}
function resetControls() {
    clearInput();
    lastTime = performance.now();
    dirty = true;
    message = '';
    if (modal.open) modal.close();
    dialogType = '';
    if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur();
}
let retryTap, holdTap;
function retake(event) {
    if (!game.retry()) return;
    // The dialog disappears on the first tap. On small screens a second
    // tap at the same spot would otherwise hit Start or Replace underneath.
    if (event?.detail && modal.open) {
        retryTap = {x:event.clientX, y:event.clientY, until:performance.now()+400};
    }
    resetControls();
    play('resume');
}
function ignoreRepeatTap(e) {
    // Leave completes on pointerdown so a held lever is still pressed. Once the
    // toolbar changes, a touch click at that point can hit the new Edit button.
    if (e.type==='pointerdown') holdTap=null;
    else if (holdTap && e.detail && Math.hypot(e.clientX-holdTap.x,e.clientY-holdTap.y)<24) {
        holdTap=null;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
    }
    if (!retryTap || (e.type==='click' && !e.detail) || performance.now()>retryTap.until) return;
    if (Math.hypot(e.clientX-retryTap.x,e.clientY-retryTap.y)>36 || modal.open) {
        retryTap=null;
        return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
}
function recordAgain(index=0) {
    if (!game.edit(index)) return;
    resetControls();
    play('confirm');
}
function cancelEdit() {
    game.cancel();
    resetControls();
}
function saveTake() {
    if (!game.save()) return;
    sync(true);
    resetControls();
    play('confirm');
}
function panel(kind, heading, subheading, details, symbol, actions) {
    clearInput();
    dirty = true;
    dialogType = kind;
    modal.dataset.kind = kind;
    $('extra').replaceChildren();
    music.update(false);
    $('guide').hidden = kind !== 'help';
    $('preferences').hidden = kind !== 'settings';
    icon('emblem',symbol);
    text($('panel-title'),heading);
    text($('eyebrow'),subheading);
    text($('detail'),details);
    const list = $('choices');
    list.replaceChildren();
    for(const [name,fn] of actions.filter(Boolean)) {
        const button = document.createElement('button');
        if (!list.children.length) button.className = 'primary';
        button.textContent = name;
        button.addEventListener('click',fn);
        list.append(button);
    }
    if (!modal.open) modal.showModal();
    modal.scrollTop=0;
    list.firstChild.focus({ preventScroll:true });
}
const pad2=n=>String(n).padStart(2,'0');
const starText=mask=>[1,2,4].map(bit=>mask&bit?'★':'☆').join('');
const itemIcon=l=>l.loot==='鑽石'?'gem':l.loot==='名畫'?'art':'watch';
const goals=level=>['帶'+(level.pickup??'取錶')[1]+'離場',level.task,level.target.toFixed(2)+' 秒內'];
const highlight=(node,level,added=0)=>{
    node.replaceChildren();
    const mask=campaign.progress[level.id-1].stars;
    goals(level).forEach((goal,i)=>{
        const star=document.createElement('span');
        const bit=1<<i;
        star.className=(mask&bit?'lit ':'')+(added&bit?'new':'');
        star.textContent=(mask&bit?'★ ':'☆ ')+goal+(added&bit?' ＋':'');
        node.append(star);
    });
};
function sync(save=false) {
    if (save) campaign.checkpoint(game);
    const l=game.level;
    music.select(l.id);
    team=game.saved ? simulate(l,game.tapes) : null;
    text($('number'),pad2(l.id));
    text($('level-title'),l.name);
    text($('region'),l.region);
    $('shell').dataset.region=regions.indexOf(l.region)+1;
    text($('watch').querySelector('span'),l.loot??'懷錶');
    icon('watch',itemIcon(l));
    $('relay-guide').hidden=!l.devices?.some(d=>d.relay);
    $('delay-guide').hidden=!l.devices?.some(d=>d.delay);
    $('lab-guide').hidden=!l.erasers?.length;
    $('guard-guide').hidden=!l.guards?.length;
    $('laser-guide').hidden=!l.devices?.some(d=>d.laser);
    text($('loot-guide'),'靠近右側的'+(l.loot??'懷錶')+'後按「'+(l.pickup??'取錶')+'」或空白鍵，只有本體能取物。');
    $('plate').classList.toggle('low',!!l.lever);
    text($('total'),'★ '+campaign.total+'/'+maxStars);
    text($('tip'),l.intro);
    text($('notice'),campaign.notice);
    $('notice').hidden=!campaign.notice;
    $('console').setAttribute('aria-label',l.region+' '+l.name);
    $('room').setAttribute('aria-label',l.intro+' 右側為'+(l.loot??'懷錶')+'，右上方是出口。');
    for (const el of Object.values(markers)) el.classList.remove('covered','clipped');
    const devices=links(l);
    $('shell').classList.toggle('advanced',!!l.district);
    tiles.forEach((tile,i)=>{
        const d=devices[i];
        $(tile).hidden=!d;
        $(locks[i]).hidden=!(d?.gate||d?.laser);
        $(other(i)).hidden=!d?.relay;
        icon(tile,d?.lever?'lever':d?.latch?'lock':'pad');
    });
    $('erase').hidden=!l.erasers?.length;
    text($('erase').querySelector('span'),'白線');
    icon('erase','cross');
    for (let i=0;i<2;i++) {
        $('guard'+(i+1)).hidden=!l.guards?.[i];
        $('bell'+(i+1)).hidden=!l.bells?.[i];
    }
    $('laser').hidden=!l.beam;
    highlight($('targets'),l);
    dirty=true;
}
function select(id) {
    const session=campaign.session(id);
    if (!session) return;
    game=session;
    resetControls();
    sync();
    play('confirm');
}
function showMap(region=game.level.region) {
    if (!regions.includes(region)) region=game.level.region;
    if (game.review) return;
    if (game.mode==='running' || game.editing || game.mode==='recorded') {
        panel('depart','離開本輪？','選關','會保留已確認的分身，捨棄本輪尚未採用的操作。','map',
            [['返回',restore],['前往選關',()=>{select(game.level.id);showMap();}]]);
        return;
    }
    const rooms=levels.filter(l=>l.region===region);
    const total=rooms.reduce((sum,l)=>sum+starsOf(campaign.progress[l.id-1].stars),0);
    const first=rooms[0].id;
    const hint=campaign.progress.every(p=>p.stars)?'戰役完成！選擇任一關補星或欣賞最近一次通關。':campaign.unlocked<first?'通過第 '+(first-1)+' 關後開放。':
        rooms.every(l=>campaign.progress[l.id-1].stars)?'本區已完成。可以回頭補星或重看通關行動。':'帶著'+(rooms[0].loot??'懷錶')+'離場，即可解鎖下一關。';
    panel('map',region+'  ·  '+total+'/'+(rooms.length*3)+' ★','選擇行動  /  累計 ★ '+campaign.total+' / '+maxStars,
        hint,'map',[['返回',restore]]);
    const tabs=document.createElement('div');
    tabs.className='regions';
    for (const name of regions) {
        const button=document.createElement('button');
        button.textContent=name;
        button.setAttribute('aria-pressed',String(name===region));
        button.onclick=()=>showMap(name);
        tabs.append(button);
    }
    $('extra').append(tabs);
    for(const l of rooms) {
        const p=campaign.progress[l.id-1], chosen=l.id===game.level.id;
        const row=document.createElement('div');
        const entry=document.createElement('button');
        row.className='map-row'+(chosen?' current':'');
        entry.className='map-entry';
        entry.disabled=l.id>campaign.unlocked;
        const status=entry.disabled?'尚未解鎖':p.fastest?'最快 '+seconds(p.fastest)+' 秒 · 最少 '+p.fewest+' 分身':
            campaign.drafts[l.id]?'接續 '+campaign.drafts[l.id].echoes.length+' 名分身':l.maxEchoes+' 名分身';
        for (const [el,value] of [['b',pad2(l.id)],['span',l.name],['small',status],['em',entry.disabled?'鎖定':starText(p.stars)]]) {
            const node=document.createElement(el);
            node.textContent=value;
            entry.append(node);
        }
        entry.onclick=()=>select(l.id);
        row.append(entry);
        if (campaign.films[l.id]) {
            const film=document.createElement('button');
            film.className='view-film';
            film.textContent='回放';
            film.title=l.name+' 最近一次通關';
            film.onclick=()=>{
                const take=campaign.film(l.id);
                if (!take) return;
                select(l.id);
                review(take,false,'上次通關');
            };
            row.append(film);
        }
        $('extra').append(row);
    }
}
function demos() {
    if (game.review || game.mode==='running' || game.editing) return [];
    const demo=(fast=false)=>review(demonstration(game.level,fast),false,'通關示範');
    if (game.level.id===15) return [['四人示範',()=>demo(true)],['側廊三人示範',()=>demo()]];
    return game.level.power ? [['單分身示範',()=>demo()],['雙分身示範',()=>demo(true)]] :
        [['觀看示範',()=>demo()]];
}
function result() {
    const {mode,take,editing,level}=game;
    const replay=['回放本輪',()=>review(take,true)];
    const retry=['再來一次',retake];
    const cancel=editing&&['取消重錄',cancelEdit];
    if (mode==='recorded') {
        const stayed=!take.watch && (level.devices ? take.player.active>=0 || take.last('bell',0) || take.last('latch',0) || (level.district && take.last('on',0)) : take.player.active===game.slot);
        const trial=game.candidate();
        const error=!take.watch && (trial.alarm || trial.events.find(e=>e.type==='miss'&&e.who));
        const innerMiss=level.inner && trial.tapes.length===2 && !trial.powered[1];
        const detail=take.watch && take.exitLock>=0 ? failureHint(take) :
            take.watch ? '還沒帶著'+(level.loot??'懷錶')+'離場。按「再來一次」試走出口，或保留本輪操作。' :
            error ? failureHint(trial) : innerMiss ? '第二人沒有踩住內板。試跑檢查外門開啟時間，再決定是否採用。' :
            stayed ? (game.slot===0 && level.inner?'下一輪往右穿外門，往上踩住內板。':'準備好了。確認後，分身就會重演這一輪。') :
            level.devices ? '本輪沒有留守機關或敲鈴。可以重錄，或檢查回放後保留。' :
            '沒有留在'+deviceName(level,game.slot)+'上。可以重試、檢查回放，或保留這段操作。';
        const adopt=[editing?'採用新版':'保留為分身',saveTake];
        panel(mode,error?'試跑異常':stayed?'分身已就位':'錄製結束','分身 '+(game.slot+1)+'  /  08.00 s',detail,'loop',
            [error?['檢查整隊試跑',()=>review(trial,true,'整隊試跑')]:null,
                stayed?adopt:retry,replay,stayed?retry:adopt,editing&&!error&&['整隊試跑',()=>review(trial,false,'整隊試跑')],cancel]);
    } else if (mode==='won') {
        const added=campaign.finish(game);
        sync();
        const last=level.id===levels.length;
        const earned=[1,2,4].filter(bit=>added&bit).length;
        const nextRegion=!last && levels[level.id].region!==level.region;
        panel(mode,last?'戰役完成':(level.loot??'懷錶')+'到手','行動成功  /  '+seconds(take.tick)+' s',
            (earned?'新獲得 '+earned+' 顆星':'本關星星已保留')+'，累計 '+campaign.total+' / '+maxStars+' 顆。'+(nextRegion?'下一區開放了！前往'+levels[level.id].region+'。':'')+campaign.notice,itemIcon(level),
            [last?['回到選關',showMap]:['下一關',()=>select(level.id+1)],['電影回放',()=>review(take,false,'電影回放')],retry,
                !last&&['選關',showMap],['重新安排',clearRoom]]);
        highlight($('extra'),level,added);
    } else if (mode==='failed') {
        const who=take.alarm?.who;
        const edit=i=>['重錄分身 '+(i+1),()=>recordAgain(i)];
        const danger=take.alarm?.type;
        const title={caught:'警衛發現了你們',laser:'雷射警報',beam:'光束警報'}[danger]??'時間到了';
        panel(mode,title,'行動結束  /  '+seconds(take.tick)+' s',failureHint(take),'retry',
            [retry,replay,!editing&&who&&edit(who-1),
                ...(!editing?game.records.flatMap((_,i)=>i+1===who?[]:[edit(i)]):[]),
                !editing&&!!game.saved&&['撤回一輪',withdraw],cancel,['選關',showMap],...demos()]);
    }
}
function clearRoom() {
    panel('clear','清空這一關？','重新安排','這會移除目前的分身。開始新一輪前可以復原，通關紀錄不受影響。','retry',
        [['取消',restore],['確認清空',()=>{if(game.clear()){resetControls();sync(true);}}]]);
}
function withdraw() {
    panel('withdraw','撤回分身 '+game.records.length+'？','撤回最後一輪','只撤回最後錄製的分身，保留較早的操作和通關進度。','retry',
        [['取消',restore],['確認撤回',()=>{if(game.removeLast()){resetControls();sync(true);}}]]);
}
function inspectEcho(i) {
    if (!team || !game.records[i] || game.mode!=='ready' || game.review || game.editing) return;
    const events=team.events.filter(e=>e.type==='handoff' && e.from===i+1 || e.who===i+1 && (['blocked','miss','beam','cross','seen','hidden','caught','laser','bell','handoff','erase','latch','delay','cancelDelay'].includes(e.type) ||
        (team.links[e.link]?.lever ? ['pull','release'] : ['on','off']).includes(e.type)));
    panel('echo','分身 '+(i+1),'目前隊伍  /  '+seconds(team.tick)+' s',
        events.length?'點選事件，查看當時的位置。':'這一輪沒有觸發機關。','loop',
        [['回放分身',()=>review(team,false,'整隊試跑')],['重錄這一輪',()=>recordAgain(i)],
            i===game.records.length-1&&['撤回一輪',withdraw],['返回',restore]]);
    for (const e of events) {
        const btn=document.createElement('button');
        btn.textContent=eventText(game.level,e);
        btn.className='event-row '+e.type;
        btn.onclick=()=>{review(team,false,'整隊試跑');seek(e.tick);};
        $('extra').append(btn);
    }
}
function restore() {
    resetControls();
    game.paused = false;
    if (backgrounded && game.mode==='running' && !game.review) { backgrounded=false; pause(); return; }
    if (game.take.done && !game.review) result();
}
function pause() {
    if (!render || modal.open) return;
    if (game.review) {
        game.review.playing = false;
        dirty = true;
        return;
    }
    backgrounded=false;
    game.paused = true;
    play('pause');
    panel('paused','行動暫停',game.level.region+'  /  '+seconds(game.take.tick)+' s',
        '倒數和分身已暫停。繼續時，請重新按下方向鍵。','pause',
        [['繼續行動',restore],game.mode==='running'&&['再來一次',retake],
            game.editing&&['取消重錄',cancelEdit],game.saved&&['清空全關',clearRoom]]);
}
let backgrounded=false;
function help(settings=false) {
    if (!render || modal.open) return;
    backgrounded=false;
    beforeHelp = game.review?.playing;
    if (game.review) game.review.playing = false;
    game.paused = true;
    if (settings) {
        panel('settings','音樂與畫面','個人設定','每區有自己的配樂。喇叭鍵可單獨切換音效。','music',[['完成',closeHelp]]);
        return;
    }
    panel('help',game.level.name,'玩法說明','每輪八秒，可用 '+game.level.maxEchoes+' 名分身。','loop',
        [['知道了',closeHelp],...demos()]);
}
function closeHelp() {
    music.stop();
    if (game.review) game.review.playing = !!beforeHelp;
    restore();
}
function review(source, findCause=false, title='行動回放') {
    if (!game.replay(source)) return;
    game.paused=false;
    game.review.title=title;
    backgrounded=false;
    const cameras=[new Option('全景','-1'),new Option('跟拍本體','0')];
    source.tapes.forEach((_,i)=>cameras.push(new Option('跟拍分身 '+(i+1),String(i+1))));
    $('camera').replaceChildren(...cameras);
    $('handoffs').replaceChildren();
    for (const e of source.events.filter(e=>e.type==='handoff')) {
        const button=document.createElement('button');
        button.textContent=seconds(e.tick)+'s';
        button.title=eventText(game.level,e);
        button.setAttribute('aria-label',button.title);
        button.onclick=()=>seek(e.tick);
        $('handoffs').append(button);
    }
    if (findCause) {
        const cause=causeOf(source);
        if (cause) game.seek(cause.tick);
    }
    resetControls();
}
function cleanScreen(enabled) {
    if (!game.review) return;
    game.review.clean=enabled;
    $('shell').classList.toggle('clean-screen',enabled);
    $('show-ui').hidden=!enabled;
    dirty=true;
}
function exitReview() {
    cleanScreen(false);
    game.review = null;
    game.subtick = 0;
    restore();
}
function toggleReplay() {
    const r = game.review;
    if (!r) return;
    if (r.tick === r.source.tick) r.tick = 0;
    r.playing = !r.playing;
    dirty = true;
    lastTime = performance.now();
}
function seek(tick) {
    game.seek(tick);
    dirty = true;
}
function begin() {
    if (!game.start()) return;
    backgrounded=false;
    sound?.resume();
    music.update(true);
    lastTime = performance.now();
    dirty = true;
    message = '';
}
function feedback(take,prior) {
    for (let i=prior; i<take.events.length; i++) {
        const {type} = take.events[i];
        music.cue(type);
        if (type==='watch'|| type==='open') message = '';
        if (type==='miss' && !take.events[i].who) announce('距離太遠。靠近後重新按一次。');
    }
}
function leave() {
    if (!game.recording) return;
    begin();
    if (pendingUse && (held()&USE) && game.mode==='running') {
        pendingUse=false;
        const prior=game.take.events.length;
        game.step(held());
        feedback(game.take,prior);
        if(game.take.done) { result(); return; }
        // The interaction has consumed the first tick of the hold.
    }
    if (game.hold(held())) {
        resetControls();
        if (game.mode==='ready') sync(true);
        else result();
        if (game.mode==='failed') music.cue(game.take.alarm?.type??'timeout');
        else play('confirm');
    }
}
function action() {
    const {level,take,recording,slot}=game;
    if (level.devices) {
        const p=take.player;
        if (level.bells.some(b=>onTile(p,b.tile))) return 'bell';
        if (level.devices.some(d=>d.lever && onTile(p,d.tile))) return 'lever';
        if (level.devices.some(d=>d.latch && onTile(p,d.tile))) return 'latch';
        if (recording && p.active>=0) return 'hold';
        return !game.editing && (nearWatch(p,level) || take.watch) ? 'watch' : 'interact';
    }
    const canUseLever=(level.lever && slot===0) || (level.power && slot===1);
    if (!recording || take.watch || (!game.editing && canUseLever && level.power && take.player.x>level.beam.x)) return 'watch';
    return canUseLever ? 'lever' : 'hold';
}
function interact() {
    if (game.review || modal.open) return;
    begin();
    if (game.mode !== 'running') return;
    if (action()==='hold') {
        if (game.level.devices || game.take.player.active===game.slot) leave();
        else announce(game.level.intro);
    } else {
        pendingUse=true;
    }
}
let pendingUse = false;
function advance(now) {
    const dt = (now-lastTime)/1000;
    lastTime = now;
    if (modal.open || game.paused || !(dt>0)) return;
    if (game.review) {
        if (game.review.playing) { game.advance(dt,0); dirty = true; }
        return;
    }
    if (game.mode !== 'running') return;
    const take = game.take;
    const old = take.tick, prior = take.events.length;
    game.advance(dt,held() | (pendingUse ? USE : 0));
    if (old !== take.tick) pendingUse = false;
    feedback(take,prior);
    dirty = true;
    if (take.done) result();
}
function doAction() {
    if (game.review || modal.open) return;
    if (action()==='hold') leave();
    else interact();
}
function assigned() {
    const {level,slot}=game;
    if (!level.devices || game.editing) return false;
    if (slot>=level.roles.length) return true;
    return team && !team.alarm && team.exitLock<0 && team.powered.every(Boolean) &&
        level.bells.every((_,i)=>team.events.some(e=>e.type==='bell' && e.link===i));
}
function operationCue(frame) {
    const {level,slot,recording,editing}=game;
    const p=frame.player;
    const seen=[p,...frame.copies].findIndex(a=>a.alert);
    if (seen>=0) return ['eye',(seen?'分身 '+seen:'本體')+' 暴露了！立刻離開紅區，0.4 秒就會被抓。'];
    if (p.blocked) {
        const d=level.devices[p.blockedBy];
        const next=team?.events.find(e=>e.type==='open' && e.link===p.blockedBy && e.tick>frame.tick);
        if (next) return ['lock','再 '+seconds(next.tick-frame.tick)+' 秒開門，繼續往右走。'];
        return ['lock','門還沒開。請讓分身'+(d.latch?'按一次':'留守')+d.name+'。'];
    }
    if (nearWatch(p,level) && !editing) return [itemIcon(level),'按「'+level.pickup+'」拿起'+level.loot+'，對準綠色箭頭往上走。'];
    if (p.held>=0 && frame.circuits[p.held].due) return ['lever','倒數 '+seconds(frame.circuits[p.held].due-frame.tick)+' 秒。繼續按住，按「留守」保持供電。'];
    if (p.held>=0) return ['lever',recording?'繼續按住，再按「留守」讓分身維持開關。':'已按住開關。讓分身代勞，本體才能取物。'];
    if (level.devices[p.active]?.relay) {
        const d=level.devices[p.active];
        if (!assigned() && level.cues[slot]) return ['pad',level.cues[slot]];
        if (frame.circuits[p.active].owner===0) return ['pad','等另一端有人再離開。'];
        return ['pad','已踩住 '+d.name+(p.end?' B':' A')+'。留守等另一人離開，就能完成交接。'];
    }
    if (p.active>=0) return ['pad','已踩住'+deviceName(level,p.active)+(recording?'，按「留守」留下分身。':'。')];
    if (action()==='latch') return ['lock',game.take.last('latch',0)?'門已鎖定開啟。向右穿過白線後按「留守」。':'按一次「鎖定」或空白鍵，門就會持續開啟。'];
    if (action()==='lever' && recording) return ['lever','靠近了！按住空白鍵或「按住」，再按「留守」。'];
    if (action()==='bell') {
        if (!recording) return ['bell','按「敲鈴」讓警衛轉頭，注意警衛頭上的倒數。'];
        if (!game.take.last('bell',0)) return ['bell','按空白鍵或「敲鈴」讓警衛轉頭。'];
        return ['bell',level.id===15?'按「留守」或沿上方側廊向右走，兼任斷電。':'已敲鈴，按「留守」結束這一輪。'];
    }
    if (frame.previews.length && !frame.tick) return ['loop','虛線編號是預覽，不會觸發警報。重錄後可試跑全隊。'];
    if (team?.alarm && !editing && !frame.tick) return ['retry',eventText(level,team.alarm)+'。點分身編號重錄。'];
    if (level.district && recording && !assigned()) {
        const cue=level.cues[slot]??level.intro;
        if (game.take.last('latch',0)) return ['loop','穿過白線後按「留守」。下一輪分身會在這裡消失。'];
        return ['loop',cue];
    }
    if (!slot || level.id===7) return [level.guards.length?'eye':'pad',level.intro];
    if (assigned()) {
        if (level.district) {
            if (!frame.tick && team?.exitLock>=0) {
                const d=level.devices[team.exitLock];
                return ['lock',d.relay?d.name+'交接還沒完成。點分身編號檢查兩端踩板時間。':'出口還沒開。檢查'+d.name+'是否有人留守。'];
            }
            const wait=level.suggestedWait??0;
            if (frame.tick<wait*HZ && p.x===level.start.x) {
                const start=frame.tick?'':'按「開始」，';
                return [level.bells.length?'bell':'play',start+'倒數剩 '+(8-wait)+' 秒時往右走，沿走廊取鑽。'];
            }
            if (!frame.tick) return ['play','向右出發，等通道開啟，取鑽後往上離場。'];
        }
        const bell=team?.events.find(e=>e.type==='bell' && e.tick>frame.tick);
        if (bell && !frame.tick) return ['bell','先按「開始」，第 '+seconds(bell.tick)+' 秒響鈴後往右走。'];
        if (bell) return ['bell','再 '+seconds(bell.tick-frame.tick)+' 秒響鈴。先往右靠近，等警衛轉身再穿過。'];
        const laser=level.devices.findIndex((d,i)=>d.laser && !frame.powered[i] && p.x<d.laser.x);
        if (laser>=0) return ['beam',deviceName(level,laser)+'尚未斷電。先向右靠近，等光束熄滅再通過。'];
        return [itemIcon(level),'跟著分身穿過走廊，向右'+level.pickup+'再往上離場。'];
    }
    if (level.id===15) {
        return !team?.powered[0] || (editing && slot===1 && game.records.length===3) ?
            ['lever','按「開始」等響鈴，向右穿過警衛，再往上按住斷電桿。'] :
            ['pad','等響鈴後往右走，雷射熄滅後穿過，向上踩金庫板。'];
    }
    if (level.id===9) return ['bell','等左鈴響後往右走到兩道屏風之間，向上敲右鈴。'];
    if (level.id===10) return ['pad','等兩名警衛轉頭，跑到中央再往上踩板。'];
    if (level.id===12) return ['pad','向右穿過外門，往下踩住紫色內板。'];
    if (level.id===13 || level.id===14) return ['lever','往右走到隔間，再往下按住斷電桿並留守。'];
    return ['loop',level.intro];
}
function cue(frame) {
    const {level,review:r,slot}=game;
    if (r) {
        const source=r.source;
        if (r.camera>0 && frame.copies[r.camera-1]?.erased) return ['loop','分身 '+r.camera+' 已消失，鏡頭停在最後位置。'];
        const exchange=source.events.findLast(e=>e.type==='handoff' && e.tick<=frame.tick && frame.tick-e.tick<60);
        if (exchange && !frame.won && !frame.alarm) return ['loop',eventText(level,exchange)];
        const e=source.events.findLast(e=>e.tick<=frame.tick && !['timeout','on','off'].includes(e.type));
        if (frame.tick===source.tick && source.alarm) return ['retry',eventText(level,source.alarm)+'。'];
        if(frame.tick===source.tick && !source.won && !source.trial && source.copy) return ['retry',failureHint(source)];
        return ['tape',e ? eventText(level,e) : '拖曳時間軸，檢查每個人的動作。'];
    }
    const p=frame.player;
    if (level.devices && (p.alert || frame.copies.some(a=>a.alert))) return operationCue(frame);
    if (message) return ['help',message];
    if (frame.watch && frame.exitLock>=0) {
        const lock=level.devices[frame.exitLock];
        return ['lock',lock.relay?'還要完成交接，出口才會開。':'帶鑽石前往右上方，等'+lock.name+'啟動。'];
    }
    if (frame.watch) return ['exit',p.x<level.exit.x-level.exit.halfX?'先往右走到綠色箭頭，再向上離場。':'已對準出口！往上走，帶著'+(level.loot??'懷錶')+'離場。'];
    if (level.devices) return operationCue(frame);
    if (game.recording && p.active===slot) {
        return p.held>=0 ? ['lever','繼續按住，再按「留守」保持開啟。'] : ['hold','已踩住'+deviceName(level,slot)+'！按「留守」留下分身。'];
    }
    if (!slot) {
        if (level.lever && onTile(p,level.plate)) return ['lever','按住空白鍵或「按住」，再按「留守」。'];
        if (game.editing && frame.previews.length) return ['loop','重錄'+deviceName(level,0)+'。紫色預覽只顯示舊路線。'];
        if (p.blocked) return ['lock','門被鎖住了。先留下一名分身開門。'];
        return [level.lever?'lever':'pad',level.intro];
    }
    if (p.blocked) {
        const close=game.take.events.findLast(e=>e.type==='close'&&e.link===p.blockedBy);
        if (close) return ['lock',eventText(level,close)+'，可以重錄。'];
        const open=team?.events.find(e=>e.type==='open'&&e.link===p.blockedBy&&e.tick>frame.tick);
        if (open) return ['lock','分身會在 '+seconds(open.tick)+' 秒開門，繼續向右走。'];
        return ['lock',level.inner && slot===1?'穿過外門後往上走，踩住紫色內板。':'分身沒有開門。重來後可檢查分身紀錄。'];
    }
    if (level.inner && slot===1) {
        return p.x<level.gate.x ? ['pad','往右穿過外門，站到兩扇門之間。'] :
            ['pad','往上走到紫色內板，再按「留守」。'];
    }
    if (game.editing && level.power && slot===1 && p.x>level.beam.x) return ['lever','重錄分身時，回到紫色斷電桿按住並留守。'];
    if (nearWatch(p,level)) return ['watch',p.x<level.exit.x-level.exit.halfX?'再往右對準出口，按「取錶」。':'按「取錶」拿起懷錶，再往上走。'];
    if (level.beam && p.x<level.beam.x+.4) {
        if(frame.powered[1]) return ['open','光束已斷電。向右穿過，靠近金色懷錶。'];
        if (slot===1 && p.x<level.gate.x) return ['beam','門後等光束熄滅，或按住紫色斷電桿留守。'];
        if (slot===1 && onTile(p,level.power)) return ['lever','按住斷電桿再留守，或等光束熄滅。'];
        if (frame.beam.active) return ['beam','停在光束左側。熄滅後立即往右穿越。'];
        return ['open','光束已熄滅，抓緊時間向右通過！'];
    }
    if (p.x>(level.innerGate??level.gate).x) return ['watch','靠近右側金色懷錶，按「取錶」。'];
    const issue=team?.events.find(e=>e.type==='miss' || e.type==='beam');
    if (issue) return ['lock',eventText(level,issue)];
    const close=team?.last('close');
    if (close && !team.powered[close.link]) return ['lock',eventText(level,close)+'，可重錄並留守。'];
    if (!team?.open) return ['lock','分身沒有開門。點分身編號檢查時間。'];
    if (level.inner) {
        if (!team.powered[1]) return ['lock','內門沒開。查看分身 2 是否被外門擋住。'];
        return ['loop','跟著兩名分身，等兩扇門打開後往右取錶。'];
    }
    return frame.open ? ['open','分身已開門！向右穿過，靠近懷錶。'] : ['loop','分身會替你開門。往右穿門，取走懷錶。'];
}
function actionLabel(id, symbol, label) {
    icon(id,symbol);
    text($(id).querySelector('span'),label);
}
function phaseName() {
    const {level,review,editing,slot,recording}=game;
    if (review) return review.title;
    if (editing) return '重錄 '+(slot+1);
    if (level.devices) return assigned()?'取回'+level.loot:'分身 '+(slot+1)+' · '+level.roles[slot];
    if (!recording) return '取回懷錶';
    return level.power && slot===1?'取錶或斷電':'錄製分身 '+(slot+1);
}
function update(now) {
    const frame=game.frame, r=game.review, ready=game.mode==='ready';
    music.update(!modal.open && !game.paused && (r?r.playing:game.mode==='running'));
    const time=r ? frame.tick : LIMIT-frame.tick;
    const l=game.level;
    $('arc').style.strokeDashoffset = String(1-time/LIMIT);
    text($('time'),seconds(time).padStart(5,'0'));
    $('countdown').classList.toggle('urgent',!r && time<=2*HZ);
    text($('phase-name'),phaseName());
    const caption=r ? ' · '+r.title : '分身上限 '+l.maxEchoes;
    if ($('level-title').dataset.capacity!==caption) $('level-title').dataset.capacity=caption;
    $('phase').title='已錄 '+game.records.length+' 名，最多 '+l.maxEchoes+' 名分身';
    text($('capacity'),game.records.length+'/'+l.maxEchoes);
    $('capacity').hidden=!!r;
    icon('phase',r?'tape':game.recording&&!assigned()?'loop':itemIcon(l));
    $('map').disabled=!!r;
    const [glyph,hint]=cue(frame);
    icon('goal-icon',glyph);
    $('hint').parentElement.dataset.type=glyph;
    text($('hint'),hint);
    const plate=l.plate;
    const nearLabel=p=>p && !onTile(p,plate) && plate.z<0 && Math.abs(p.x-plate.x)<1.14 && p.z>plate.z+.75 && p.z<.60;
    $('plate').classList.toggle('aside',!!plate && [frame.player,...frame.copies].some(nearLabel));
    for (let i=0;i<frame.powered.length;i++) {
        const on=frame.powered[i], tile=tiles[i], lock=locks[i];
        $(tile).classList.toggle('open',on);
        const d=l.devices?.[i];
        const c=frame.circuits[i];
        const label=c.due?seconds(c.due-frame.tick)+'s':d?.latch?(on?'已鎖定':'鎖定鈕'):
            on?(d?.lever||l.lever||i&&l.power?'已按住':'已踩下'):deviceName(l,i);
        text($(tile).querySelector('span'),d?.relay?d.name+' A':label);
        if (d?.relay) {
            const b=$(other(i));
            const people=frame.trial?frame.copies:[frame.player,...frame.copies];
            $(tile).classList.toggle('open',people.some(p=>p.active===i && !p.end));
            b.classList.toggle('open',people.some(p=>p.active===i && p.end));
            text(b.querySelector('span'),d.name+' B');
        }
        $(lock).classList.toggle('open',on);
        if (d?.laser) {
            icon(lock,on?'check':'beam');
            text($(lock).querySelector('span'),l.district?(on?'斷電':'雷射'):(l.id===13?(i?'紫線':'紅線'):'雷射')+(on?'斷電':''));
            continue;
        }
        icon(lock,on?'open':'lock');
        text($(lock).querySelector('span'),d?.relay?(l.id===28?d.name:'交接')+' '+c.transfers+'/'+d.relay.count:d?.gate?.identity?'本體限定':l.inner||l.id===12?(i?'內門':'外門'):(on?'開啟':'上鎖'));
    }
    if (frame.beam) {
        const unpowered=frame.powered[1];
        $('laser').classList.toggle('open',unpowered||!frame.beam.active);
        text($('laser').querySelector('span'),unpowered?'斷電':(frame.beam.active?'危險 ':'安全 ')+seconds(frame.beam.remaining));
    }
    $('watch').hidden=frame.watch;
    $('exit').classList.toggle('lit',frame.watch && frame.exitLock<0);
    $('exit').classList.toggle('shut',frame.exitLock>=0);
    icon('exit',frame.exitLock<0?'exit':'lock');
    text($('exit').querySelector('span'),frame.exitLock<0?'出口':'出口鎖定');
    frame.guards.forEach((g,i)=>{
        const el=$('guard'+(i+1));
        el.classList.toggle('turned',g.bell>=0);
        icon(el.id,g.bell>=0?'bell':'eye');
        text(el.querySelector('span'),g.bell>=0?seconds(g.until-frame.tick)+'s':'警衛 '+(i+1));
    });
    l.bells?.forEach((_,i)=>{
        const el=$('bell'+(i+1));
        el.classList.toggle('open',frame.guards.some(g=>g.bell===i));
        text(el.querySelector('span'),l.bells.length===1?'響鈴':i?'右鈴':'左鈴');
    });
    figures(frame).forEach((p,i)=>{
        const el=markers[badges[i]];
        el.hidden=!p;
        if (!p) return;
        const ghost=i>frame.copies.length;
        el.classList.toggle('preview',ghost);
        el.classList.toggle('danger',!ghost && !!p.alert);
        el.classList.toggle('tripped',frame.alarm?.who===i);
        if (!ghost && p.alert) el.style.setProperty('--alert',p.alert/ALERT_TICKS*100+'%');
        text(el,i?pad2(i)+(ghost?' 預覽':''):!frame.watch?'你':p.x<l.exit.x-l.exit.halfX?'你 →':'你 ↑');
    });
    $('start').hidden=!!r || !ready;
    $('undo').hidden=!!r || !game.cleared;
    $('cancel').hidden=!!r || !game.editing;
    $('edit').hidden=!!r || !game.saved || !ready || game.editing;
    $('act').hidden=!!r || ready || frame.watch;
    $('retry').hidden=!!r || ready;
    $('press').disabled=frame.watch;
    const kind=action();
    $('anchor').hidden=!!r || ready || !game.recording || frame.watch || (l.devices?kind==='hold':kind!=='lever');
    $('press').classList.toggle('engaged',frame.player.held>=0);
    $('act').classList.toggle('engaged',frame.player.held>=0);
    const label=kind==='hold'?'留守':kind==='lever'?(frame.player.held>=0?'按住中':'按住'):kind==='latch'?'鎖定':kind==='bell'?'敲鈴':kind==='interact'?'互動':(frame.watch?'已':'')+(l.pickup??'取錶');
    for(const id of ['act','press']) actionLabel(id,frame.watch?'check':kind==='latch'?'lock':kind==='interact'?'loop':kind==='watch'?itemIcon(l):kind,label);
    text($('act').querySelector('kbd'),kind==='hold'?'E':'空白');
    tracks(game,team);
    $('replay').disabled=!(game.lastRun||team)||!ready;
    $('replay').hidden=!!r;
    $('touch').hidden=$('actions').hidden=!!r;
    $('transport').hidden=$('cinema').hidden=!r;
    if (r) {
        $('lens').hidden=$('hide-ui').hidden=!r.source.won;
        for (const button of $('speeds').children) button.setAttribute('aria-pressed',String(+button.value===r.speed));
        slider.max=String(r.source.tick);
        slider.value=String(frame.tick);
        slider.setAttribute('aria-valuetext',seconds(frame.tick)+' 秒');
        $('prev').disabled=!r.tick;
        $('next').disabled=r.tick===r.source.tick;
        icon('pp',r.playing?'pause':'play');
        $('pp').setAttribute('aria-label',r.playing?'暫停回放':'播放回放');
    }
    icon('pause',r&&!r.playing?'play':'pause');
    $('pause').setAttribute('aria-label',r&&!r.playing?'播放回放':'暫停');
    // The clock hand and moving set pieces agree between a take and its replay.
    render(frame,ready && !r && !modal.open ? now/1000 : frame.tick/HZ,l,r?.camera??-1);
    if (!r?.clean) clearBadges(markers,r?.camera>=0);
}
function loop() {
    const now=performance.now();
    advance(now);
    if (message && now>=messageUntil) { message=''; dirty=true; }
    if (dirty || (!reduced.matches && !modal.open && !game.review && now-lastDraw>=50)) {
        update(now);
        lastDraw=now;
        dirty=false;
    }
    requestAnimationFrame(loop);
}

function keyDown(e) {
    if (e.altKey||e.metaKey||e.ctrlKey||e.isComposing) return;
    const key=e.code;
    if(modal.open){
        if(key==='KeyR' && !e.repeat && ['failed','recorded','won'].includes(dialogType))retake();
        if(key==='KeyP' && !e.repeat && dialogType==='paused')restore();
        return;
    }
    if (key==='Enter' && e.target.closest?.('a,button')) return;
    if (key==='KeyF') {
        e.preventDefault();
        if (!e.repeat) fullscreen();
        return;
    }
    if(game.review) {
        if (key==='KeyH' && game.review.source.won && !e.repeat) {cleanScreen(!game.review.clean);return;}
        if (key==='Escape' && game.review.clean) {cleanScreen(false);return;}
        if (e.target.tagName==='SELECT' && key!=='Escape') return;
        if(!['Space','ArrowLeft','ArrowRight','Escape','KeyP'].includes(key))return;
        e.preventDefault();
        if(key==='ArrowLeft'||key==='ArrowRight')seek(game.review.tick+(key==='ArrowLeft'?-1:1));
        else if(!e.repeat) key==='Escape'?exitReview():toggleReplay();
        return;
    }
    if(key==='Space' && e.target.tagName==='BUTTON' && e.target.matches(':focus-visible') && game.mode==='ready')return;
    if(!directions.has(key)&&!['Space','KeyR','KeyP','Escape','KeyE','Enter'].includes(key))return;
    e.preventDefault();
    if(e.repeat)return;
    advance(performance.now());
    if(modal.open)return;
    if(directions.has(key)) {
        keys.add(key);
        begin();
    } else if(key==='Space'){
        if(action()!=='hold') keys.add(key);
        interact();
    } else if(key==='KeyE')leave();
    else if(key==='KeyR')retake();
    else if(key==='Enter')begin();
    else pause();
}
function pointerDirection(e) {
    if (e.pointerId!==joystick)return;
    advance(performance.now());
    if (modal.open) return;
    const b=pad.getBoundingClientRect();
    const dx=(e.clientX-b.left-b.width/2), dz=(e.clientY-b.top-b.height/2);
    const angle=Math.atan2(dz,dx), rad=Math.hypot(dx,dz);
    const len=Math.min(rad,b.width*.266);
    pad.querySelector('b').style.transform='translate('+Math.cos(angle)*len+'px,'+Math.sin(angle)*len+'px)';
    const snap=Math.round(angle/(Math.PI/4))*Math.PI/4;
    stickInput=rad<b.width*.105 ? 0 : direction(Math.round(Math.cos(snap)),Math.round(Math.sin(snap)));
    if(stickInput)begin();
}
async function fullscreen() {
    try {
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch { announce('此瀏覽器無法切換全螢幕。'); }
}
function wire() {
    for (const type of ['pointerdown','click']) document.addEventListener(type,ignoreRepeatTap,true);
    $('help').onclick=()=>help();
    $('sound').hidden=!sound;
    $('settings').onclick=()=>help(true);
    $('theme-toggle').onclick=()=>{
        const light=document.documentElement.dataset.theme!=='light';
        applyTheme(light);
        try {localStorage.setItem(THEME,light?'light':'dark');} catch { /* Session only. */ }
        dirty=true;
    };
    $('effects-toggle').disabled=!sound;
    $('effects-toggle').onclick=()=>$('sound').click();
    const soundIcon=()=>{
        const on=sound && !sound.isMuted();
        icon('sound',on?'vol':'mute');
        $('effects-toggle').setAttribute('aria-pressed',String(!!on));
        text($('effects-toggle'),on?'音效開啟':'音效關閉');
    };
    $('sound').addEventListener('click',soundIcon);
    soundIcon();
    $('start').onclick=()=>{begin();document.activeElement.blur();};
    $('retry').onclick=retake;
    $('map').onclick=showMap;
    $('edit').onclick=()=>game.records.length===1 ? recordAgain() :
        panel('choose','選擇要重錄的分身','從第 0 秒重新操作','較早的分身照常行動，較晚的分身只顯示預覽。','loop',
            [...game.records.map((_,i)=>['分身 '+(i+1),()=>recordAgain(i)]),['取消',restore]]);
    $('echo-button').onclick=()=>inspectEcho(0);
    $('echo-button2').onclick=()=>inspectEcho(1);
    $('echo-button3').onclick=()=>inspectEcho(2);
    $('echo-button4').onclick=()=>inspectEcho(3);
    $('camera').onchange=e=>{
        if (game.follow(Number(e.target.value))) dirty=true;
        e.target.blur();
    };
    for (const button of $('speeds').children) button.onclick=()=>{
        if (!game.review) return;
        advance(performance.now());
        game.setSpeed(Number(button.value));
        dirty=true;
    };
    $('hide-ui').onclick=()=>cleanScreen(true);
    $('show-ui').onclick=()=>cleanScreen(false);
    $('stage').onclick=()=>{if (game.review?.clean) cleanScreen(false);};
    $('anchor').onpointerdown=e=>{
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        holdTap={x:e.clientX,y:e.clientY};
        advance(performance.now());
        if (!modal.open) leave();
    };
    $('anchor').onclick=e=>{if (!e.detail) leave();};
    $('undo').onclick=()=>{if(game.undoClear()){resetControls();sync(true);}};
    $('cancel').onclick=cancelEdit;
    $('pause').onclick=()=>game.review?toggleReplay():pause();
    $('replay').onclick=()=>game.lastRun?review(game.lastRun):review(team,false,'整隊試跑');
    $('close-replay').onclick=exitReview;
    $('pp').onclick=toggleReplay;
    $('next').onclick=()=>seek(game.review.tick+1);
    $('prev').onclick=()=>seek(game.review.tick-1);
    slider.oninput=()=>seek(slider.valueAsNumber);
    slider.onpointerdown=()=>seek(game.review.tick);
    const tracks=$('tracks');
    function drag(e) {
        if (!game.review || !tracks.hasPointerCapture(e.pointerId)) return;
        const b=tracks.getBoundingClientRect();
        seek((e.clientX-b.left)/b.width*LIMIT);
    }
    tracks.addEventListener('pointerdown',e=>{
        if(!game.review || e.button!==0)return;
        tracks.setPointerCapture(e.pointerId);
        drag(e);
    });
    tracks.addEventListener('pointermove',drag);
    $('full').hidden=!document.fullscreenEnabled;
    $('full').onclick=fullscreen;
    document.addEventListener('fullscreenchange',()=>{
        $('full').setAttribute('aria-label',document.fullscreenElement?'退出全螢幕':'全螢幕');
        dirty=true;
    });
    modal.addEventListener('cancel',e=>{
        e.preventDefault();
        if(dialogType==='help'||dialogType==='settings')closeHelp();
        if(['paused','clear','echo','withdraw','map','choose','depart'].includes(dialogType))restore();
    });
    pad.addEventListener('pointerdown',e=>{
        if(joystick!==null || modal.open || game.review)return;
        e.preventDefault();
        pad.setPointerCapture(e.pointerId);
        joystick=e.pointerId;
        sound?.resume();
        pointerDirection(e);
    });
    pad.addEventListener('pointermove',pointerDirection);
    for(const el of [$('act'),$('press')]){
        el.addEventListener('pointerdown',e=>{
            if(usePointer!==null||game.review||modal.open)return;
            e.preventDefault();
            advance(performance.now());
            if(modal.open)return;
            el.setPointerCapture(e.pointerId);
            if(action()!=='hold')usePointer=e.pointerId;
            else holdTap={x:e.clientX,y:e.clientY};
            doAction();
        });
        el.addEventListener('click',e=>{if(!e.detail)doAction();});
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture']) {
        document.addEventListener(name,e=>{
            if(e.pointerId!==joystick&&e.pointerId!==usePointer)return;
            advance(performance.now());
            if(e.pointerId===joystick)clearStick();
            if(e.pointerId===usePointer)usePointer=null;
        });
    }
    window.addEventListener('keydown',keyDown);
    window.addEventListener('keyup',e=>{
        if(keys.has(e.code))advance(performance.now());
        keys.delete(e.code);
    });
    function lost() {
        clearInput();
        music.stop();
        if (game.mode==='running' && modal.open && dialogType!=='paused') backgrounded=true;
        if(game.review) { game.review.playing=false;beforeHelp=false;dirty=true; }
        else if(game.mode==='running'&&!modal.open)pause();
    }
    window.addEventListener('blur',lost);
    $('room').addEventListener('webglcontextlost',lost);
    $('room').addEventListener('webglcontextrestored',()=>{ dirty=true; });
    document.addEventListener('visibilitychange',()=>{ if(document.hidden)lost(); });
    window.addEventListener('pagehide',lost);
    reduced.addEventListener('change',()=>{dirty=true;});
    new ResizeObserver(()=>{dirty=true;}).observe($('stage'));
    document.addEventListener('contextmenu',e=>{if(e.target.closest('#touch'))e.preventDefault();});
}
async function init() {
    try {
        if (!$('room').getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})) {
            throw new Error('WebGL 2 unavailable');
        }
        const {mount}=await import('./renderer.js');
        render=mount($('room'),markers);
    } catch (error) {
        console.warn('3D renderer unavailable. Using workshop plan.',error);
        const {mount}=await import('./floor-plan.js');
        // A canvas that already acquired WebGL cannot also acquire a 2D context.
        $('room').replaceWith($('room').cloneNode(false));
        render=mount($('room'),markers);
        $('room').dataset.fallback='true';
    }
    wire();
    sync();
    $('labels').hidden=false;
    $('load').hidden=true;
    lastTime=performance.now();
    loop();
}
init().catch(error=>{
    console.error(error);
    $('load').hidden=false;
    text($('load'),'遊戲載入失敗，請重新整理，並確認從預覽網站開啟。');
});
