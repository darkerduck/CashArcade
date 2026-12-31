(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const { Game, TRACKS, pointAt, wrapAngle, clamp } = NeonDrift;
    const storage = NeonDriftStorage.create(), settings = storage.load();
    const audio = new NeonDriftAudio.Audio(), renderer = new NeonDriftRenderer.Renderer($('game-canvas'));
    const machine = $('machine'), keys = new Set(), pointers = new Map();
    const theme = 'dark', systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
    document.documentElement.dataset.theme=theme;
    let reducedMotion = systemMotion.matches;
    let game = new Game(settings.track), overview = false, dirty = true;
    let previous = 0, lastHud = 0, lastRender = 0, reported = false;

    function save() {
        if (!storage.save(settings)) $('storage-note').textContent = '瀏覽器無法儲存紀錄，仍可在本頁免費遊玩。';
    }
    if (!storage.available) $('storage-note').textContent = '瀏覽器儲存不可用，紀錄只保留在本頁。';
    function record() {
        const r = settings.records[settings.track];
        r.score = Math.max(r.score, Math.floor(game.score));
        r.combo = Math.max(r.combo, game.maxCombo);
        if (game.bestLap > 0 && Number.isFinite(game.bestLap)) r.lap = r.lap ? Math.min(r.lap, game.bestLap) : game.bestLap;
        save();
    }
    const formatLap = v => v > 0 && Number.isFinite(v) ? v.toFixed(2) + 's' : '—';
    function updateHud() {
        const r = settings.records[settings.track], c = game.car;
        $('position').textContent = game.rank + ' / 3';
        $('durability').textContent = Math.ceil(game.health) + '%';
        $('durability').dataset.damaged = String(game.health < 35);
        $('time').textContent = Math.max(0, game.timeLeft).toFixed(1);
        $('score').textContent = String(Math.floor(game.score)).padStart(6, '0');
        $('laps').textContent = String(game.laps).padStart(2, '0');
        $('best-lap').textContent = formatLap(game.bestLap && r.lap ? Math.min(game.bestLap,r.lap) : game.bestLap || r.lap);
        $('lap-time').textContent = game.lapTime.toFixed(2);
        $('speed').textContent = Math.round(c.speed * .65);
        $('combo').textContent = '×' + Math.max(1,game.combo);
        $('angle').textContent = (game.drifting ? Math.round(Math.abs(c.slip) * 180 / Math.PI) : 0) + '°';
        const boosting = game.boost > 0 && !game._holdingDrift;
        const energy = Math.round(100 * (boosting ? game.boost : game.charge));
        const reverse = Math.abs(wrapAngle(pointAt(game.progress,game.track).angle - c.angle)) > 1.85;
        const charged = game.charge >= .08 && game._holdingDrift;
        machine.dataset.grip = boosting ? 'boost' : game.drifting || charged ? 'drift' : 'grip';
        $('boost-fill').style.width = energy + '%';
        $('boost-meter').setAttribute('aria-valuenow', energy);
        $('boost-label').textContent = game.impactFlash > 0 ? '撞擊護欄' : reverse ? '逆向行駛' :
            boosting ? '加速中' : charged ? '放開加速' : game.drifting ? '蓄能中' : '甩尾蓄能';
        $('best-score').textContent = String(r.score).padStart(6, '0');
        $('best-combo').textContent = '×' + r.combo;
    }
    function overlay(title, message, button, kicker) {
        $('overlay').hidden = false;
        $('overlay-title').textContent = title;
        $('overlay-message').textContent = message;
        $('start').textContent = button;
        $('overlay-kicker').textContent = kicker;
        dirty = true;
    }
    function renderTracks() {
        $('tracks').replaceChildren();
        TRACKS.forEach((track,i) => {
            const b = document.createElement('button');
            b.className = 'track';
            b.type = 'button';
            b.disabled = i > settings.unlocked;
            b.setAttribute('aria-pressed', String(i === settings.track));
            b.style.setProperty('--accent', track.color);
            const points = track.points.map(p => Math.round(p.x) + ',' + Math.round(p.y)).join(' ');
            b.innerHTML = '<i>0' + (i+1) + '</i><span>' + track.name + '<small>' + (b.disabled ? '前一站奪冠解鎖' : track.zone) +
                '</small></span><svg viewBox="0 0 1000 760" aria-hidden="true"><polygon points="' + points + '"/></svg>';
            b.addEventListener('click', () => ready(i));
            $('tracks').append(b);
        });
        $('track-note').textContent = ['長直線接右彎，短按轉向找切入點。','連續彎道，先回正再反打。','髮夾彎密集，提早入彎，延後加速。'][settings.track];
    }
    function briefing() {
        const t = game.track;
        overlay(t.name, '自動油門，入彎時按住甩尾，出彎放開加速。90 秒內完圈並以第一名完賽，' +
            (settings.track === TRACKS.length - 1 ? '征服最後一站。' : '解鎖下一條賽道。'), '點火開跑', '0' + (settings.track+1) + ' / ' + t.zone);
        $('pause').disabled = true;
        $('pause').textContent = '暫停';
        renderTracks();
        updateHud();
    }
    function ready(index = settings.track) {
        if (index > settings.unlocked) return;
        audio.pause();
        record();
        clearInput();
        settings.track = index;
        game = new Game(index);
        renderer.reset();
        reported = false;
        save();
        briefing();
    }
    function start() {
        if (game.state === 'finished' && game.won && settings.track < TRACKS.length-1) return ready(settings.track+1);
        audio.unlock();
        clearInput();
        if (game.state === 'paused') game.resume();
        else {
            if (game.state !== 'ready') renderer.reset();
            game.start();
            reported = false;
        }
        previous = 0;
        dirty = true;
        $('overlay').hidden = true;
        $('pause').disabled = false;
        $('pause').textContent = '暫停';
        $('game-canvas').focus({preventScroll:true});
    }
    function pause() {
        if (game.state === 'paused') return start();
        if (game.state !== 'running') return;
        game.pause();
        audio.pause();
        clearInput();
        record();
        $('pause').textContent = '繼續';
        overlay('比賽暫停', game.track.name + ' · 剩餘 ' + game.timeLeft.toFixed(1) + ' 秒', '繼續駕駛', 'RACE PAUSED');
    }
    function finish() {
        reported = true;
        clearInput();
        record();
        $('pause').disabled = true;
        NeonDriftStorage.unlock(settings,game);
        save();
        renderTracks();
        const stats = '第 ' + game.rank + ' 名 · ' + game.laps + ' 圈 · 耐久 ' + Math.ceil(game.health) + '% · ' + Math.floor(game.score) + ' 分';
        const next = game.won && settings.track < TRACKS.length-1;
        const wreck = game.state === 'destroyed';
        overlay(wreck ? '車輛損毀' : game.won ? (next ? '奪冠晉級' : '全站制霸') : '比賽結束',
            stats + (game.won ? (next ? '。已解鎖' + TRACKS[settings.track+1].name + '。' : '') : '。完成有效圈並以第一名完賽才能晉級。'),
            next ? '下一條賽道' : '免費重試', wreck ? 'CAR DESTROYED' : game.won ? 'RACE WON' : 'RACE COMPLETE');
        $('live').textContent = $('overlay-title').textContent + ' ' + stats;
    }

    function soundUI() {
        for (const [id,key,label] of [['sound-toggle','sound','音效'],['music-toggle','music','音樂']]) {
            $(id).textContent = label + (settings[key] ? '開' : '關');
            $(id).setAttribute('aria-pressed', String(settings[key]));
        }
        $('volume-value').value = Math.round(settings.volume * 100) + '%';
        audio.configure(settings);
    }
    for (const [id,key] of [['sound-toggle','sound'],['music-toggle','music']]) $(id).addEventListener('click', () => {
        audio.unlock();
        settings[key] = !settings[key];
        if (game.state === 'running') $('game-canvas').focus({preventScroll:true});
        soundUI();
        save();
    });
    $('volume').value = settings.volume*100;
    $('volume').addEventListener('input', () => {
        settings.volume = Number($('volume').value) / 100;
        soundUI();
        save();
    });

    const input = {steer:0, drift:false};
    function readInput() {
        let left = keys.has('ArrowLeft') || keys.has('KeyA');
        let right = keys.has('ArrowRight') || keys.has('KeyD');
        let drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
        let drag = 0;
        for (const p of pointers.values()) {
            if (p.id === 'drift') drift = true;
            if (p.id === 'left') left = true;
            if (p.id === 'right') right = true;
            if (p.id === 'game-canvas') drag = p.value;
        }
        input.steer = left || right ? Number(right) - Number(left) : drag;
        input.drift = drift;
        $('left').classList.toggle('active', input.steer < 0);
        $('right').classList.toggle('active', input.steer > 0);
        $('drift').classList.toggle('active', drift);
    }
    function clearInput() {
        keys.clear();
        pointers.clear();
        game.cancelInput();
        readInput();
    }
    // Direct steering buttons can be crossed in one stroke. Dragging the road
    // is analog, with a small dead zone and a movable origin at full lock.
    for (const id of ['left','right','drift','game-canvas']) {
        const b = $(id);
        b.addEventListener('pointerdown', e => {
            if (game.state !== 'running' || e.button !== 0) return;
            e.preventDefault();
            $('game-canvas').focus({preventScroll:true});
            const bounds = $('right').getBoundingClientRect();
            pointers.set(e.pointerId, {id, origin:e.clientX, value:0, split:bounds.x, range:clamp(machine.clientWidth*.16,46,102)});
            b.setPointerCapture(e.pointerId);
            readInput();
        });
        b.addEventListener('pointermove', e => {
            const p = pointers.get(e.pointerId);
            if (!p || p.id === 'drift') return;
            if (p.id === 'game-canvas') {
                const delta = clamp(e.clientX-p.origin, -p.range, p.range);
                p.origin = e.clientX-delta;
                p.value = Math.sign(delta)*Math.max(0, Math.abs(delta)-4)/(p.range-4);
            } else p.id = e.clientX < p.split ? 'left' : 'right';
            readInput();
        });
        const release = e => {
            if (!pointers.delete(e.pointerId)) return;
            const held = input.drift;
            readInput();
            if (e.type !== 'pointerup' && held && !input.drift) game.cancelInput();
        };
        b.addEventListener('pointerup', release);
        b.addEventListener('pointercancel', release);
        b.addEventListener('lostpointercapture', release);
        b.addEventListener('contextmenu', e => e.preventDefault());
    }
    function configureView() {
        machine.dataset.render = renderer.night ? 'three' : 'canvas';
        reducedMotion = systemMotion.matches;
        $('camera').hidden = !renderer.night || reducedMotion;
        $('camera').textContent = overview ? '追車視角' : '全景視角';
        dirty = true;
    }
    function changeCamera() {
        if ($('camera').hidden) return;
        overview = !overview;
        configureView();
        if (game.state === 'running') $('game-canvas').focus({preventScroll:true});
    }
    $('camera').addEventListener('click', changeCamera);
    $('start').addEventListener('click', start);
    $('pause').addEventListener('click', pause);
    $('retry').addEventListener('click', () => ready());
    const controls = ['ArrowLeft','ArrowRight','KeyA','KeyD','Space','ShiftLeft','ShiftRight'];
    document.addEventListener('keydown', e => {
        if (e.target.matches('input,select,textarea') || ((e.code === 'Space' || e.code === 'Enter') && e.target.closest('button,a'))) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (controls.includes(e.code)) {
            e.preventDefault();
            if (!e.repeat && game.state === 'running') { keys.add(e.code); readInput(); }
        }
        if (e.repeat) return;
        if (e.code === 'Enter' && game.state !== 'running') start();
        if (['KeyP','Escape'].includes(e.code)) { e.preventDefault(); pause(); }
        if (e.code === 'KeyR') ready();
        if (e.code === 'KeyC') changeCamera();
    });
    document.addEventListener('keyup', e => { if (keys.delete(e.code)) readInput(); });
    function interrupt() {
        if (game.state === 'running') pause();
        else clearInput();
    }
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
    window.addEventListener('pagehide', () => { interrupt(); audio.pause(); record(); });
    $('fullscreen').addEventListener('click', async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await machine.requestFullscreen();
        } catch { $('live').textContent = '這個瀏覽器不支援全螢幕，請在頁面遊玩。'; }
    });
    document.addEventListener('fullscreenchange', () => {
        $('fullscreen').textContent = document.fullscreenElement ? '離開全螢幕' : '全螢幕';
        if (game.state === 'running') $('game-canvas').focus({preventScroll:true});
        dirty = true;
    });
    new ResizeObserver(() => { dirty = true; }).observe($('arena'));
    systemMotion.addEventListener('change', configureView);

    function frame(now) {
        const dt = previous ? Math.min((now-previous)/1000,.05) : 0;
        previous = now;
        game.update(dt * renderer.timeScale(),input);
        for (const event of game.drain()) {
            audio.event(event.type);
            renderer.event(event,game);
            if (event.type === 'lap') {
                record();
                $('live').textContent = '完成第 ' + game.laps + ' 圈，圈速 ' + formatLap(event.lapTime);
            }
        }
        if (!reported && ['finished','destroyed'].includes(game.state)) finish();
        audio.update(game);
        if (dirty || now-lastHud > 50 && game.state === 'running') { updateHud(); lastHud = now; }
        if (dirty || (game.state === 'running' || renderer.busy) && now-lastRender >= 1000/62) {
            dirty = false;
            renderer.render(game,{theme,reducedMotion,overview});
            if (!renderer.night) globalThis.CashArcadeNeon?.apply(renderer.canvas,{theme,strength:1});
            lastRender = now;
        }
        requestAnimationFrame(frame);
    }
    briefing();
    soundUI();
    renderer.attach($('world'),configureView);
    requestAnimationFrame(frame);
})();
