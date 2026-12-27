(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const machine = $('machine'), drawer = $('game-drawer'), backdrop = $('drawer-backdrop'), hudControls = $('hud-controls');
    const setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout;
    const CHROME_IDLE_MS = 2200;

    let local = null, systemMotion = false, finePointer = false;
    try { local = localStorage; } catch {}
    try { systemMotion = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}
    try { finePointer = matchMedia('(pointer: fine)').matches; } catch {}

    const store = PrismStackStorage.create(local, systemMotion), saved = store.load();
    function storageNotice() { $('notice').textContent = '瀏覽器無法儲存紀錄；仍可免費遊玩。'; }
    if (!store.available) storageNotice();
    function persist() { if (!store.save(saved)) storageNotice(); }

    const silent = { resume() {}, play() {}, musicOutput() { return null; } };
    let sound = silent, music = { start() {}, pause() {}, resume() {}, wake() {} };
    let soundAvailable = true, musicAvailable = true;
    let sfxMuted = false, musicMuted = false;
    try {
        sfxMuted = local?.getItem('casharcade-prism-sound-muted') === '1';
        musicMuted = local?.getItem('casharcade-prism-music-muted') === '1';
    } catch {}

    try {
        sound = CashArcadeAudio.create({ storageKey: 'casharcade-prism-sound-muted', toggleButton: $('sound-toggle'), musicMix: true });
    } catch {
        soundAvailable = false;
        $('sound-toggle').disabled = true;
        $('sound-quick').disabled = true;
        $('sound-toggle').textContent = '音效暫時無法使用';
    }
    try {
        music = CashArcadeMusic.create({
            score: CashArcadeExpansionScores.prism, storagePrefix: 'casharcade-prism-music',
            toggleButton: $('music-toggle'), volumeInput: $('music-volume'), volumeLabel: $('music-volume-value'),
            trackLabel: $('music-track'), audioOutput: sound.musicOutput
        });
    } catch {
        musicAvailable = false;
        $('music-toggle').disabled = true;
        $('music-quick').disabled = true;
        $('music-volume').disabled = true;
        $('music-toggle').textContent = '音樂暫時無法使用';
    }

    let game = new PrismStack.Game(), render = new PrismRenderer.Renderer($('canvas'));
    let prev = 0, lastDraw = 0, soft = false, dirty = true, musicLevel = 1, swipe = null;
    let drawerOpen = false, pausedByDrawer = false, lastFocusBeforeDrawer = null, chromeTimer = null;
    let fallbackFullscreen = false;

    function syncAudioUi() {
        if (soundAvailable) {
            const sfxOn = typeof sound.isMuted === 'function' ? !sound.isMuted() : !sfxMuted;
            $('sound-toggle').textContent = sfxOn ? '♪ 音效：開' : '♪ 音效：關';
            $('sound-quick').setAttribute?.('aria-pressed', String(sfxOn));
            $('sound-quick').setAttribute?.('title', sfxOn ? '音效：開' : '音效：關');
        }
        if (musicAvailable) {
            const pressed = $('music-toggle').getAttribute?.('aria-pressed');
            const musicOn = pressed !== undefined && pressed !== null ? pressed !== 'false' : !musicMuted;
            $('music-quick').setAttribute?.('aria-pressed', String(musicOn));
            $('music-quick').setAttribute?.('title', musicOn ? '背景音樂：開' : '背景音樂：關');
        }
    }

    function showChrome() {
        machine.dataset.chrome = 'active';
        if (chromeTimer !== null && clearTimer) { clearTimer(chromeTimer); chromeTimer = null; }
        if (game.state === 'running' && !drawerOpen && finePointer && setTimer) {
            chromeTimer = setTimer(() => {
                chromeTimer = null;
                if (game.state === 'running' && !drawerOpen && !hudControls.matches?.(':hover') && !hudControls.contains?.(document.activeElement)) {
                    machine.dataset.chrome = 'idle';
                }
            }, CHROME_IDLE_MS);
        }
    }

    function setBackgroundInert(flag) {
        for (const child of machine.children || []) {
            if (child && child !== drawer && child !== backdrop) child.inert = flag;
        }
    }

    function openDrawer() {
        if (drawerOpen) return;
        lastFocusBeforeDrawer = document.activeElement;
        drawerOpen = true;
        if (game.state === 'running') {
            pausedByDrawer = true;
            pause(true);
            $('drawer-resume').textContent = '繼續';
        } else {
            pausedByDrawer = false;
        }
        machine.dataset.drawer = 'open';
        setBackgroundInert(true);
        drawer.inert = false;
        backdrop.hidden = false;
        $('menu-toggle').setAttribute?.('aria-expanded', 'true');
        showChrome();
        $('drawer-close').focus({ preventScroll: true });
    }

    function closeDrawer({ resume = true } = {}) {
        if (!drawerOpen) return false;
        drawerOpen = false;
        machine.dataset.drawer = 'closed';
        setBackgroundInert(false);
        drawer.inert = true;
        backdrop.hidden = true;
        $('menu-toggle').setAttribute?.('aria-expanded', 'false');
        const shouldResume = resume && pausedByDrawer && game.state === 'paused';
        pausedByDrawer = false;
        if (shouldResume) {
            start();
        } else {
            if (game.state === 'paused' && $('overlay').hidden) {
                overlay('讓光，停留片刻。', '棋盤已暫停。準備好再繼續接線。', '繼續 →');
            }
            if (game.state === 'running') $('canvas').focus({ preventScroll: true });
            else if (lastFocusBeforeDrawer?.isConnected && !drawer.contains?.(lastFocusBeforeDrawer)) {
                lastFocusBeforeDrawer.focus?.({ preventScroll: true });
            } else {
                $('menu-toggle').focus({ preventScroll: true });
            }
        }
        showChrome();
        return true;
    }

    function toggleDrawer() {
        if (drawerOpen) closeDrawer();
        else openDrawer();
    }

    function isFullscreen() {
        return document.fullscreenElement === machine
            || document.webkitFullscreenElement === machine
            || fallbackFullscreen;
    }

    function exitFallbackFullscreen() {
        if (!fallbackFullscreen) return false;
        fallbackFullscreen = false;
        machine.classList?.remove('fullscreen-fallback');
        fullscreenLabel();
        return true;
    }

    function fullscreenLabel() {
        const expanded = isFullscreen();
        const label = expanded ? '離開全螢幕 (F)' : '全螢幕 (F)';
        $('fullscreen').textContent = expanded ? '⤢' : '⛶';
        $('fullscreen').setAttribute?.('aria-label', label);
        $('fullscreen').setAttribute?.('title', label);
        $('fullscreen').setAttribute?.('aria-pressed', String(expanded));
        $('overlay-fullscreen').textContent = expanded ? '⤢ 離開全螢幕' : '⛶ 全螢幕';
        $('drawer-fullscreen').textContent = expanded ? '⤢ 離開全螢幕' : '⛶ 全螢幕';
        $('drawer-fullscreen').setAttribute?.('aria-pressed', String(expanded));
        dirty = true;
    }

    async function toggleFullscreen() {
        if (fallbackFullscreen) {
            fallbackFullscreen = false;
            machine.classList?.remove('fullscreen-fallback');
            fullscreenLabel();
            return;
        }
        try {
            if (document.fullscreenElement === machine) {
                await document.exitFullscreen();
            } else if (document.webkitFullscreenElement === machine) {
                await document.webkitExitFullscreen?.();
            } else if (document.fullscreenEnabled !== false && machine.requestFullscreen) {
                const req = machine.requestFullscreen();
                if (req && typeof req.then === 'function' && setTimer) {
                    await Promise.race([req, new Promise((_, reject) => setTimer(() => reject(new Error('Fullscreen timeout')), 300))]);
                } else {
                    await req;
                }
                if (document.fullscreenElement !== machine && document.webkitFullscreenElement !== machine) {
                    throw new Error('Fullscreen request did not activate');
                }
            } else if (machine.webkitRequestFullscreen) {
                await machine.webkitRequestFullscreen();
                if (document.fullscreenElement !== machine && document.webkitFullscreenElement !== machine) {
                    throw new Error('Fullscreen request did not activate');
                }
            } else {
                throw new Error('Fullscreen API unavailable');
            }
        } catch {
            fallbackFullscreen = true;
            machine.classList?.add('fullscreen-fallback');
        }
        fullscreenLabel();
    }

    function wake() { sound.resume(); music.wake(); }
    function play(name) { if (!document.hidden && game.state !== 'paused') sound.play(name); }
    function record() { saved.best = Math.max(saved.best, game.score); saved.chain = Math.max(saved.chain, game.bestChain); persist(); }

    function overlay(title, message, button) {
        $('title').textContent = title;
        $('message').textContent = message;
        $('start').textContent = button;
        $('overlay').hidden = false;
        $('overlay-retry').hidden = game.state !== 'paused';
        $('drawer-resume').textContent = button.replace(/\s*→\s*$/, '');
    }

    function start() {
        if (!['ready', 'paused', 'finished'].includes(game.state)) return;
        closeDrawer({ resume: false });
        wake(); soft = false; swipe = null; prev = 0;
        if (game.state === 'paused') {
            game.resume();
            if (game.level !== musicLevel) { music.start(game.level); musicLevel = game.level; }
            else music.resume();
        } else {
            game = new PrismStack.Game(Date.now());
            game.start();
            music.start(1);
            musicLevel = 1;
        }
        $('overlay').hidden = true;
        const pauseBtn = $('pause');
        pauseBtn.disabled = false; pauseBtn.textContent = '⏸';
        pauseBtn.setAttribute?.('aria-label', '暫停遊戲 (P)'); pauseBtn.setAttribute?.('title', '暫停 (P)');
        $('live').textContent = '接線開始。';
        $('canvas').focus({ preventScroll: true });
        showChrome();
        dirty = true;
    }

    function pause(silent = false) {
        const quiet = silent === true;
        if (game.state === 'running') {
            game.pause(); music.pause(); soft = false; swipe = null; record();
            if (!quiet) {
                pausedByDrawer = false;
                overlay('讓光，停留片刻。', '棋盤已暫停。準備好再繼續接線。', '繼續 →');
            }
            const pauseBtn = $('pause');
            pauseBtn.textContent = '▶';
            pauseBtn.setAttribute?.('aria-label', '繼續接線 (P)'); pauseBtn.setAttribute?.('title', '繼續 (P)');
            showChrome();
        } else if (game.state === 'paused') {
            start();
        }
        dirty = true;
    }

    function retry() {
        closeDrawer({ resume: false });
        music.pause(); record(); soft = false; swipe = null; prev = 0;
        game = new PrismStack.Game(Date.now());
        const pauseBtn = $('pause');
        pauseBtn.disabled = true; pauseBtn.textContent = '⏸';
        pauseBtn.setAttribute?.('aria-label', '暫停遊戲 (P)'); pauseBtn.setAttribute?.('title', '暫停 (P)');
        overlay('再接一條漂亮的迴路。', '首組向下放，就能點亮第一個迴路。試試把下一條光路留給連鎖。', '開始接線 →');
        showChrome();
        dirty = true;
    }

    function act(name) {
        wake();
        if (name === 'left') game.move(-1);
        else if (name === 'right') game.move(1);
        else if (name === 'rotate') game.rotate();
        else if (name === 'counter') game.rotate(-1);
        else if (name === 'drop') game.drop();
        else if (name === 'hold') game.swap();
        dirty = true;
    }

    for (const id of ['left', 'right', 'rotate', 'drop', 'hold']) $(id).addEventListener('click', () => act(id));
    $('start').addEventListener('click', start);
    $('drawer-resume').addEventListener('click', start);
    $('pause').addEventListener('click', () => pause());
    $('retry').addEventListener('click', retry);
    $('retry-quick').addEventListener('click', retry);
    $('overlay-retry').addEventListener('click', retry);
    $('overlay-menu').addEventListener('click', openDrawer);
    $('menu-toggle').addEventListener('click', toggleDrawer);
    $('edge-tab').addEventListener('click', openDrawer);
    $('drawer-close').addEventListener('click', () => closeDrawer());
    backdrop.addEventListener('click', () => closeDrawer());

    $('sound-toggle').addEventListener('click', () => { sfxMuted = !sfxMuted; syncAudioUi(); });
    $('sound-quick').addEventListener('click', () => $('sound-toggle').click?.());
    $('music-toggle').addEventListener('click', () => { musicMuted = !musicMuted; syncAudioUi(); });
    $('music-quick').addEventListener('click', () => $('music-toggle').click?.());

    machine.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' || event.pointerType === '') showChrome(); });
    machine.addEventListener('pointerdown', showChrome);
    hudControls.addEventListener('pointerenter', showChrome);
    hudControls.addEventListener('pointerleave', showChrome);
    hudControls.addEventListener('focusin', showChrome);
    $('edge-tab').addEventListener('pointerenter', showChrome);

    document.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.target.matches?.('input,select,textarea,[contenteditable="true"]') || event.target.isContentEditable) {
            if (!event.repeat && event.code === 'Escape' && (closeDrawer() || exitFallbackFullscreen())) event.preventDefault();
            return;
        }
        if (['Space', 'Enter'].includes(event.code) && event.target.closest?.('button,a')) return;
        if (!event.repeat && event.code === 'KeyM') { event.preventDefault(); toggleDrawer(); return; }
        if (!event.repeat && event.code === 'KeyF') { event.preventDefault(); toggleFullscreen(); return; }
        if (!event.repeat && event.code === 'Escape') {
            event.preventDefault();
            if (closeDrawer() || exitFallbackFullscreen()) return;
            wake(); pause();
            return;
        }
        if (drawerOpen) return;
        if (!event.repeat && event.code === 'Enter' && game.state !== 'running') { event.preventDefault(); start(); return; }
        const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'rotate', KeyX: 'rotate', KeyZ: 'counter', Space: 'drop', KeyC: 'hold' };
        if (map[event.code]) {
            event.preventDefault();
            if (!event.repeat || ['ArrowLeft', 'ArrowRight'].includes(event.code)) act(map[event.code]);
        }
        if (event.code === 'ArrowDown') { event.preventDefault(); wake(); soft = game.state === 'running'; }
        if (!event.repeat && event.code === 'KeyP') { event.preventDefault(); wake(); pause(); }
        if (!event.repeat && event.code === 'KeyR') { event.preventDefault(); wake(); retry(); }
    });
    document.addEventListener('keyup', event => { if (event.code === 'ArrowDown') soft = false; });

    $('canvas').addEventListener('pointerdown', event => {
        if (game.state !== 'running' || swipe || event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
        event.preventDefault(); wake(); swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
        try { $('canvas').setPointerCapture(event.pointerId); } catch {}
    });
    $('canvas').addEventListener('pointerup', event => {
        if (!swipe || swipe.id !== event.pointerId) return;
        const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y; swipe = null;
        if (dy > 36 && Math.abs(dy) > Math.abs(dx)) act('drop');
        else if (Math.abs(dx) > 20) for (let i = 0; i < Math.min(7, Math.max(1, Math.round(Math.abs(dx) / 35))); i++) act(dx > 0 ? 'right' : 'left');
        else if (Math.abs(dy) <= 36) act('rotate');
    });
    for (const event of ['pointercancel', 'lostpointercapture']) $('canvas').addEventListener(event, e => { if (swipe?.id === e.pointerId) swipe = null; });

    function hide() {
        swipe = null; soft = false; prev = 0;
        if (pausedByDrawer) {
            pausedByDrawer = false;
            if (game.state === 'paused' && $('overlay').hidden) {
                overlay('讓光，停留片刻。', '棋盤已暫停。準備好再繼續接線。', '繼續 →');
            }
        }
        if (game.state === 'running') pause();
    }
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
    window.addEventListener('pagehide', () => { hide(); music.pause(); record(); });
    window.addEventListener('beforeunload', event => {
        if (['running', 'paused'].includes(game.state)) { event.preventDefault(); event.returnValue = ''; }
    });
    window.addEventListener('resize', () => { dirty = true; });

    $('motion').checked = saved.motion;
    $('motion').addEventListener('change', () => { saved.motion = $('motion').checked; persist(); dirty = true; });

    function displayTheme() {
        const isLight = document.documentElement.dataset.theme === 'light';
        $('theme').setAttribute?.('aria-pressed', String(isLight));
        $('theme').textContent = isLight ? '☀ 淺色主題' : '◐ 深色主題';
        const meta = document.querySelector?.('meta[name="theme-color"]');
        if (meta && meta !== machine) meta.setAttribute?.('content', isLight ? '#e8f0f9' : '#070d19');
        dirty = true;
    }
    try { document.documentElement.dataset.theme = local?.getItem('casharcade-theme') === 'light' ? 'light' : 'dark'; } catch {}
    $('theme').addEventListener('click', () => {
        const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = theme;
        try { local?.setItem('casharcade-theme', theme); } catch {}
        displayTheme();
    });

    $('fullscreen').addEventListener('click', toggleFullscreen);
    $('overlay-fullscreen').addEventListener('click', toggleFullscreen);
    $('drawer-fullscreen').addEventListener('click', toggleFullscreen);
    const onFullscreenChange = () => {
        if (document.fullscreenElement === machine || document.webkitFullscreenElement === machine) {
            fallbackFullscreen = false;
            machine.classList?.remove('fullscreen-fallback');
        }
        fullscreenLabel();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    function hud() {
        machine.dataset.state = game.state;
        $('score').textContent = String(game.score).padStart(6, '0');
        $('level').textContent = String(game.level).padStart(2, '0');
        $('loops').textContent = String(game.loops).padStart(2, '0');
        $('best').textContent = saved.best;
        $('chain').textContent = '×' + Math.max(saved.chain, game.bestChain);
        for (const id of ['left', 'right', 'rotate', 'drop', 'hold']) {
            $(id).disabled = game.state !== 'running' || game.clearTime > 0 || (id === 'hold' && game.usedHold);
        }
        [...$('queue').children].forEach((canvas, i) => render.preview(canvas, game.next[i]));
        render.preview($('held'), game.hold);
    }

    function frame(now) {
        const dt = prev ? Math.max(0, Math.min(.05, (now - prev) / 1000)) : 0; prev = now;
        game.update(dt, soft);
        for (const event of game.drain()) {
            dirty = true;
            if (event.type === 'clear') {
                play('win');
                if (game.state === 'running' && game.level !== musicLevel) { music.start(game.level); musicLevel = game.level; }
                record();
                $('live').textContent = '接通迴路！' + event.count + ' 格，' + event.chain + ' 連鎖。';
            } else if (event.type === 'lose') {
                play('lose'); music.pause(); soft = false; swipe = null; record(); $('pause').disabled = true;
                overlay('每次接線，都是新的想法。', game.score + ' 分 · ' + game.loops + ' 個迴路 · 最長 ' + game.bestChain + ' 連鎖', '再試一次 →');
                $('live').textContent = '遊戲結束。' + game.score + ' 分。';
                showChrome();
            } else if (event.type === 'lock') play('brick');
            else if (event.type === 'rotate') play('flap');
        }
        if (dirty || game.state === 'running' || game.clearTime > 0 || render.busy) {
            render.render(game, saved.motion, document.documentElement.dataset.theme === 'light');
            globalThis.CashArcadeNeon?.apply(render.canvas, { theme: document.documentElement.dataset.theme, strength: 1.35, spread: 1.15, threshold: .54, gain: 1 });
            hud(); lastDraw = now; dirty = false;
        }
        requestAnimationFrame(frame);
    }

    displayTheme(); syncAudioUi(); fullscreenLabel(); hud(); showChrome(); requestAnimationFrame(frame);
})();
