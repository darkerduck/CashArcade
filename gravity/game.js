(() => {
    'use strict';
    const $ = id => document.getElementById(id), { Game, LEVELS } = GravityCourier;
    const storage = GravityCourierStorage.create(), settings = storage.load();
    const machine = $('machine'), drawer = $('game-drawer'), backdrop = $('drawer-backdrop'), hudControls = $('hud-controls');
    let game = new Game(settings.selected), renderer = new GravityCourierRenderer.Renderer($('game-canvas'));
    const sound = CashArcadeAudio.create({ storageKey: 'casharcade-gravity-sound-muted', toggleButton: $('sound-toggle'), outputLevel: .7, musicMix: true });
    const music = CashArcadeMusic.create({ score: CashArcadeExpansionScores.gravity, storagePrefix: 'casharcade-gravity-music',
        toggleButton: $('music-toggle'), volumeInput: $('music-volume'), volumeLabel: $('music-volume-value'), trackLabel: $('music-track'), audioOutput: sound.musicOutput, initialLevel: settings.selected + 1 });
    const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = matchMedia('(pointer: fine)');
    const setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout;
    const CHROME_IDLE_MS = 2200;

    let theme = 'dark', previous = 0, lastRender = 0, lostAt = 0, lastHud = 0, renderKey = '', reported = false, activePointer = null;
    let drawerOpen = false, pausedByDrawer = false, lastFocusBeforeDrawer = null, chromeTimer = null;
    let sfxMuted = false;
    try {
        theme = localStorage.getItem('casharcade-theme') === 'light' ? 'light' : 'dark';
        sfxMuted = localStorage.getItem('casharcade-gravity-sound-muted') === '1';
    } catch { /* Local preferences remain usable. */ }

    function applyTheme() {
        document.documentElement.dataset.theme = theme;
        const isLight = theme === 'light';
        $('theme-toggle').setAttribute('aria-pressed', String(isLight));
        $('theme-toggle').textContent = isLight ? '☀ 淺色主題' : '◐ 深色主題';
        const meta = document.querySelector?.('meta[name="theme-color"]');
        if (meta && meta !== machine) meta.setAttribute?.('content', isLight ? '#e8f0f9' : '#070e1d');
        renderKey = '';
    }

    function syncAudioUi() {
        const sfxOn = typeof sound.isMuted === 'function' ? !sound.isMuted() : !sfxMuted;
        $('sound-toggle').textContent = sfxOn ? '♪ 音效：開' : '♪ 音效：關';
        $('sound-quick').setAttribute('aria-pressed', String(sfxOn));
        const sfxLabel = sfxOn ? '關閉音效' : '開啟音效';
        $('sound-quick').setAttribute('aria-label', sfxLabel);
        $('sound-quick').setAttribute('title', sfxOn ? '音效：開' : '音效：關');

        const musicPressed = $('music-toggle').getAttribute?.('aria-pressed');
        const musicOn = musicPressed !== 'false';
        $('music-quick').setAttribute('aria-pressed', String(musicOn));
        const musicLabel = musicOn ? '關閉背景音樂' : '開啟背景音樂';
        $('music-quick').setAttribute('aria-label', musicLabel);
        $('music-quick').setAttribute('title', musicOn ? '背景音樂：開' : '背景音樂：關');
    }

    function showChrome() {
        machine.dataset.chrome = 'active';
        if (chromeTimer !== null && clearTimer) { clearTimer(chromeTimer); chromeTimer = null; }
        if (game.state === 'running' && !drawerOpen && finePointer.matches && setTimer) {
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
            $('drawer-resume').textContent = '繼續配送';
        } else {
            pausedByDrawer = false;
        }
        machine.dataset.drawer = 'open';
        setBackgroundInert(true);
        drawer.inert = false;
        backdrop.hidden = false;
        $('menu-toggle').setAttribute('aria-expanded', 'true');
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
        $('menu-toggle').setAttribute('aria-expanded', 'false');
        const shouldResume = resume && pausedByDrawer && game.state === 'paused';
        pausedByDrawer = false;
        if (shouldResume) {
            begin();
        } else {
            if (game.state === 'paused' && $('overlay').hidden) {
                overlay('DELIVERY ON HOLD', '這束光，等你回來。', '時間和機關都已停止。準備好後，繼續這趟配送。', '繼續配送 →', 'P / Esc 或點擊繼續');
            }
            if (game.state === 'running') $('game-canvas').focus({ preventScroll: true });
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

    function save() { if (!storage.save(settings)) $('storage-note').textContent = '瀏覽器無法儲存；本頁仍可免費遊玩，關閉後可能失去紀錄。'; }
    if (!storage.available) $('storage-note').textContent = '瀏覽器儲存不可用；紀錄暫時只保留在本頁。';
    function clearInput() { activePointer = null; $('flip').classList.remove('active'); }
    function wakeAudio() { sound.resume(); music.wake(); }
    function stars(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
    function overlay(kicker, title, message, button, hint) {
        $('overlay').hidden = false; $('overlay').dataset.state = game.state; $('overlay-kicker').textContent = kicker; $('overlay-title').textContent = title;
        $('overlay-message').textContent = message; $('start').textContent = button; $('overlay-hint').textContent = hint;
        $('result-stars').hidden = game.state !== 'delivered'; $('live').textContent = title;
        $('overlay-retry').hidden = game.state !== 'paused';
        $('drawer-resume').textContent = button.replace(/\s*→\s*$/, '');
    }
    function sync() {
        machine.dataset.state = game.state;
        const pauseBtn = $('pause');
        pauseBtn.disabled = !['running', 'paused'].includes(game.state);
        pauseBtn.textContent = game.state === 'paused' ? '▶' : '⏸';
        const pauseLabel = game.state === 'paused' ? '繼續配送 (P)' : '暫停遊戲 (P)';
        pauseBtn.setAttribute('aria-label', pauseLabel);
        pauseBtn.setAttribute('title', pauseLabel);
        $('flip').disabled = game.state !== 'running'; $('gravity-arrow').textContent = game.player.gravity > 0 ? '↓' : '↑';
        $('level').innerHTML = String(game.levelIndex + 1).padStart(2, '0') + ' <em>/ 10</em>';
        $('time').textContent = game.time.toFixed(2); $('shards').innerHTML = game.collected.length + ' <em>/ 3</em>';
        $('core').textContent = game.state === 'delivered' ? '已送達' : game.state === 'lost' ? '訊號中斷' : '運送中';
        $('goal').textContent = '限時目標 ' + game.level.goal.toFixed(2) + 's';
        $('progress-fill').style.width = game.progress * 100 + '%'; $('progress').setAttribute('aria-valuenow', Math.floor(game.progress * 100));
        $('status').textContent = game.state === 'running' ? game.boost > 0 ? '碎片加速！提早準備下一次翻轉。' : '核心安全 · ' + (game.player.gravity > 0 ? '重力向下 ↓' : '重力向上 ↑') : game.state === 'paused' ? '配送已暫停，核心安全。' : game.state === 'lost' ? '免費重試，重新找回節奏。' : game.state === 'delivered' ? '城市又多了一束光。' : '核心已裝載，等待出發。';
    }
    function levelMenu() {
        $('levels').replaceChildren();
        LEVELS.forEach((level, i) => {
            const button = document.createElement('button'), record = settings.records[i]; button.type = 'button'; button.className = 'level-button';
            button.disabled = i >= settings.unlocked; button.setAttribute('aria-pressed', String(i === settings.selected));
            button.setAttribute('aria-label', '第 ' + (i + 1) + ' 關 ' + level.name + (button.disabled ? '，完成前一關解鎖' : '，' + record.stars + ' 顆星'));
            button.innerHTML = String(i + 1).padStart(2, '0') + '<small>' + (button.disabled ? '鎖定' : stars(record.stars)) + '</small>';
            button.addEventListener('click', () => { closeDrawer({ resume: false }); ready(i); }); $('levels').append(button);
        });
        const record = settings.records[settings.selected]; $('mission-title').textContent = String(settings.selected + 1).padStart(2, '0') + ' / ' + game.level.name;
        $('mission-tip').textContent = game.level.tip; $('best-stars').textContent = stars(record.stars);
        $('best-time').textContent = record.best === null ? '—' : record.best.toFixed(2) + 's';
        $('total-stars').textContent = settings.records.reduce((sum, r) => sum + r.stars, 0) + ' / 30 ★';
    }
    function ready(index = settings.selected) {
        if (index < 0 || index >= settings.unlocked) return;
        music.pause(); clearInput(); settings.selected = index; game = new Game(index); renderer.effects = []; reported = false; previous = 0;
        save(); levelMenu(); sync(); showChrome();
        overlay('ROUTE ' + String(index + 1).padStart(2, '0') + ' / ' + game.level.zone.split(' / ')[0], index === 0 ? '把城市的光，送到另一邊。' : game.level.name, game.level.tip, '開始配送 →', 'Space 或輕點翻轉 · F 全螢幕 · M 路線選單 · 免費重試');
        renderKey = '';
    }
    function begin() {
        closeDrawer({ resume: false });
        wakeAudio(); clearInput(); previous = 0;
        if (game.state === 'paused') { game.resume(); music.resume(); }
        else {
            if (game.state === 'delivered' && game.levelIndex < LEVELS.length - 1) { settings.selected++; game = new Game(settings.selected); save(); levelMenu(); }
            else if (game.state !== 'ready') game = new Game(settings.selected);
            renderer.effects = []; game.start(); reported = false; music.start(game.levelIndex + 1);
        }
        $('overlay').hidden = true; sync(); showChrome(); syncAudioUi(); $('game-canvas').focus({ preventScroll: true });
    }
    function retry() { closeDrawer({ resume: false }); music.pause(); clearInput(); game = new Game(settings.selected); renderer.effects = []; reported = false; begin(); }
    function pause(silent = false) {
        const quiet = silent === true;
        if (game.state === 'running') {
            game.pause(); music.pause(); clearInput(); sync(); showChrome();
            if (!quiet) {
                pausedByDrawer = false;
                overlay('DELIVERY ON HOLD', '這束光，等你回來。', '時間和機關都已停止。準備好後，繼續這趟配送。', '繼續配送 →', 'P / Esc 或點擊繼續');
            }
        } else if (game.state === 'paused') begin();
    }
    function flip() { if (game.state === 'running') { wakeAudio(); game.flip(); sync(); } }

    function isFullscreen() {
        return document.fullscreenElement === machine
            || document.webkitFullscreenElement === machine
            || machine.classList.contains('fullscreen-fallback');
    }
    function exitFallbackFullscreen() {
        if (!machine.classList.contains('fullscreen-fallback')) return false;
        machine.classList.remove('fullscreen-fallback');
        fullscreenLabel();
        return true;
    }
    function fullscreenLabel() {
        const expanded = isFullscreen();
        const label = expanded ? '離開全螢幕 (F)' : '全螢幕 (F)';
        $('fullscreen').textContent = expanded ? '⤢' : '⛶';
        $('fullscreen').setAttribute('aria-label', label);
        $('fullscreen').setAttribute('title', label);
        $('fullscreen').setAttribute('aria-pressed', String(expanded));
        $('overlay-fullscreen').textContent = expanded ? '⤢ 離開全螢幕' : '⛶ 全螢幕';
        $('drawer-fullscreen').textContent = expanded ? '⤢ 離開全螢幕' : '⛶ 全螢幕';
        $('drawer-fullscreen').setAttribute('aria-pressed', String(expanded));
        renderKey = '';
    }
    async function toggleFullscreen() {
        if (machine.classList.contains('fullscreen-fallback')) {
            machine.classList.remove('fullscreen-fallback');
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
            machine.classList.add('fullscreen-fallback');
        }
        fullscreenLabel();
    }

    $('start').addEventListener('click', begin);
    $('drawer-resume').addEventListener('click', begin);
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
    $('music-toggle').addEventListener('click', syncAudioUi);
    $('music-quick').addEventListener('click', () => $('music-toggle').click?.());

    machine.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' || event.pointerType === '') showChrome(); });
    machine.addEventListener('pointerdown', showChrome);
    hudControls.addEventListener('pointerenter', showChrome);
    hudControls.addEventListener('pointerleave', showChrome);
    hudControls.addEventListener('focusin', showChrome);
    $('edge-tab').addEventListener('pointerenter', showChrome);

    for (const id of ['flip', 'game-canvas']) {
        const el = $(id);
        el.addEventListener('pointerdown', event => { if (game.state !== 'running' || activePointer !== null || event.button > 0) return;
            event.preventDefault(); activePointer = event.pointerId; el.setPointerCapture(event.pointerId); $('flip').classList.add('active'); flip(); });
        const release = event => { if (event.pointerId === activePointer) clearInput(); };
        el.addEventListener('pointerup', release); el.addEventListener('pointercancel', release); el.addEventListener('lostpointercapture', release);
        el.addEventListener('contextmenu', event => event.preventDefault());
    }
    $('flip').addEventListener('click', event => { if (event.detail === 0) flip(); });
    document.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.target.matches?.('input,select,textarea')) {
            if (!event.repeat && event.code === 'Escape' && (closeDrawer() || exitFallbackFullscreen())) event.preventDefault();
            return;
        }
        if ((event.code === 'Space' || event.code === 'Enter') && event.target.closest?.('button,a')) return;
        if (!event.repeat && event.code === 'KeyM') { event.preventDefault(); toggleDrawer(); return; }
        if (!event.repeat && event.code === 'KeyF') { event.preventDefault(); toggleFullscreen(); return; }
        if (!event.repeat && event.code === 'Escape') {
            event.preventDefault();
            if (closeDrawer() || exitFallbackFullscreen()) return;
            pause();
            return;
        }
        if (drawerOpen) return;
        if (event.code === 'Space') { event.preventDefault(); if (!event.repeat) { if (game.state === 'running') flip(); else begin(); } }
        if (!event.repeat && event.code === 'Enter' && game.state !== 'running') { event.preventDefault(); begin(); }
        if (!event.repeat && event.code === 'KeyP') { event.preventDefault(); pause(); }
        if (!event.repeat && event.code === 'KeyR') { event.preventDefault(); retry(); }
    });
    const onInterrupt = () => {
        if (pausedByDrawer) {
            pausedByDrawer = false;
            if (game.state === 'paused' && $('overlay').hidden) {
                overlay('DELIVERY ON HOLD', '這束光，等你回來。', '時間和機關都已停止。準備好後，繼續這趟配送。', '繼續配送 →', 'P / Esc 或點擊繼續');
            }
        }
        if (game.state === 'running') pause();
        clearInput();
    };
    window.addEventListener('blur', onInterrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { onInterrupt(); previous = 0; } else { clearInput(); previous = 0; } });
    window.addEventListener('pagehide', () => { if (game.state === 'running') pause(); music.pause(); save(); });
    window.addEventListener('resize', () => { renderKey = ''; });
    $('motion').checked = settings.reducedMotion; $('motion').addEventListener('change', () => { settings.reducedMotion = $('motion').checked; save(); renderKey = ''; });
    $('theme-toggle').addEventListener('click', () => { theme = theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('casharcade-theme', theme); } catch { /* Current page still changes. */ } applyTheme(); });
    $('fullscreen').addEventListener('click', toggleFullscreen);
    $('overlay-fullscreen').addEventListener('click', toggleFullscreen);
    $('drawer-fullscreen').addEventListener('click', toggleFullscreen);
    const onFullscreenChange = () => {
        if (document.fullscreenElement === machine || document.webkitFullscreenElement === machine) machine.classList.remove('fullscreen-fallback');
        fullscreenLabel();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    function finished() {
        reported = true; clearInput(); music.pause();
        if (game.state === 'delivered') {
            GravityCourierStorage.complete(settings, game.levelIndex, game); save(); levelMenu(); $('result-stars').textContent = stars(game.stars);
            overlay(game.levelIndex === 9 ? 'ALL ROUTES DELIVERED' : 'DELIVERY COMPLETE', game.levelIndex === 9 ? '天亮了，城市收到了光。' : '已簽收，謝謝你的光。',
                game.time.toFixed(2) + ' 秒 · ' + game.collected.length + ' / 3 碎片 · ' + game.flips + ' 次翻轉。' + (game.stars === 3 ? '完美三星配送！' : '重跑路線，挑戰更快、更完整的配送。'),
                game.levelIndex === 9 ? '再跑最後一趟 →' : '下一條路線 →', game.levelIndex === 9 ? '十條路線都已解鎖，可隨時回去補滿星章。' : '新路線已解鎖 · R 重跑本關');
        } else overlay('SIGNAL LOST', '再翻一次，就能更靠近。', game.deathReason === 'laser' ? '紅色光束正在通電。留意金色預警，或提早翻到另一側。' : '碰到尖刺了。試著更早翻轉重力，留一點時間飛向另一側。', '免費重試 →', '每次重試，所有機關都從相同節奏開始。');
        sync(); showChrome();
    }
    const effects = { start: 'start', flip: 'breakoutSwitch', shard: 'defensePickup', pause: 'pause', resume: 'resume', death: 'lose', delivery: 'win' };
    function frame(now) {
        const dt = previous ? Math.min((now - previous) / 1000, .05) : 0; previous = now; game.update(dt);
        for (const event of game.drain()) { sound.play(effects[event.type] || 'confirm'); renderer.event(event, game.time); if (event.type === 'shard') $('live').textContent = '取得能量碎片 ' + game.collected.length + ' / 3，短暫加速。'; }
        // Let the crash beat (burst, flash, shake) play for 0.7 s before the result card covers it.
        if (game.state === 'lost' && !reported && !lostAt) lostAt = now;
        if (game.state !== 'lost') lostAt = 0;
        if (!reported && (game.state === 'delivered' || (game.state === 'lost' && now - lostAt >= 700))) finished();
        const reducedMotion = settings.reducedMotion || motionQuery.matches;
        const nextKey = [game.levelIndex, game.state, theme, reducedMotion, innerWidth, innerHeight, isFullscreen()].join(':');
        if (game.state === 'running' || renderer.busy || (lostAt && !reported) || nextKey !== renderKey) {
            renderer.render(game, { theme, reducedMotion, dt });
            globalThis.CashArcadeNeon?.apply(renderer.canvas, { theme, strength: 1.35, spread: 1.15, threshold: .54, gain: 1 });
            lastRender = now; renderKey = nextKey;
        }
        if (now - lastHud >= 80) { sync(); lastHud = now; }
        requestAnimationFrame(frame);
    }
    // Read-only diagnostics for accessibility tooling and deterministic browser QA.
    globalThis.GravityCourierApp = Object.freeze({ snapshot: () => ({ state: game.state, level: game.levelIndex, x: game.player.x, y: game.player.y,
        time: game.time, gravity: game.player.gravity, flips: game.flips, shards: [...game.collected], stars: game.stars, unlocked: settings.unlocked }) });
    applyTheme(); syncAudioUi(); fullscreenLabel(); levelMenu(); sync(); showChrome(); requestAnimationFrame(frame);
})();
