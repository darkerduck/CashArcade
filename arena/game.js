(() => {
    'use strict';
    const $ = id => document.getElementById(id), { fresh } = NeonArenaStorage;
    const machine = $('machine'), drawer = $('game-drawer'), backdrop = $('drawer-backdrop'), hudControls = $('hud-controls');
    const setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout;
    const CHROME_IDLE_MS = 2200;

    const storage = NeonArenaStorage.create(
        { getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k) },
        () => { $('storage-note').textContent = '瀏覽器儲存無法使用，進度及偏好可能無法保存；本頁仍可免費遊玩。'; }
    );
    function applyTheme() {
        let stored = null;
        try { stored = localStorage.getItem('casharcade-theme'); } catch { /* Dark default. */ }
        document.documentElement.dataset.theme = stored === 'light' ? 'light' : 'dark';
    }
    applyTheme();

    const finePointer = globalThis.matchMedia?.('(pointer: fine)') ?? { matches: false };
    const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };
    const restored = storage.load();
    let game = new NeonArena.Game(restored || fresh()), best = storage.best(), mode = 'ready';
    let previous = 0, accumulator = 0, transition = 0, pausedMode = 'running', hudTime = 0, renderDirty = true;
    let drawerOpen = false, pausedByDrawer = false, lastFocusBeforeDrawer = null, chromeTimer = null;
    let fallbackFullscreen = false, sfxMuted = false, musicMuted = false;
    try {
        sfxMuted = localStorage.getItem('casharcade-arena-sound-muted') === '1';
        musicMuted = localStorage.getItem('casharcade-arena-music-muted') === '1';
    } catch {}

    const renderer = new NeonArenaRenderer($('game-canvas'));
    const GLOW = { strength: 1.35, spread: 1.15, threshold: .54, gain: 1 };
    const sound = CashArcadeAudio.create({ storageKey: 'casharcade-arena-sound-muted', toggleButton: $('sound-toggle'), outputLevel: .6, musicMix: true });
    const music = CashArcadeMusic.create({
        score: NeonArenaScore, storagePrefix: 'casharcade-arena-music',
        toggleButton: $('music-toggle'), volumeInput: $('music-volume'), volumeLabel: $('music-volume-value'),
        trackLabel: $('music-track'), audioOutput: sound.musicOutput, initialLevel: game.wave
    });
    const input = NeonArenaInput.create({
        canvas: $('game-canvas'), joystick: $('joystick'), knob: $('stick-knob'), dash: $('dash'),
        onDash: dash, onPause: togglePause, onRetry: retry,
        onFullscreen: toggleFullscreen, onMenu: toggleDrawer, closeDrawer, exitFallbackFullscreen,
        isDrawerOpen: () => drawerOpen,
        onConfirm: () => { if (['ready', 'paused', 'lost', 'won'].includes(mode)) $('start').click?.(); },
        onUpgrade: idx => { if (mode !== 'upgrade') return false; const btn = $('upgrades').children[idx]; if (!btn) return false; btn.click?.(); return true; },
        active: () => mode === 'running'
    });

    function displayThemeUi() {
        const isLight = document.documentElement.dataset.theme === 'light';
        $('theme-toggle').setAttribute('aria-pressed', String(isLight));
        $('theme-toggle').textContent = isLight ? '☀ 淺色主題' : '◐ 深色主題';
        const meta = document.querySelector?.('meta[name="theme-color"]');
        if (meta && meta !== machine) meta.setAttribute?.('content', isLight ? '#e8f0f9' : '#070d1c');
    }

    function syncAudioUi() {
        const sfxOn = typeof sound.isMuted === 'function' ? !sound.isMuted() : !sfxMuted;
        $('drawer-sound').textContent = sfxOn ? '♪ 音效：開' : '♪ 音效：關';
        $('drawer-sound').setAttribute('aria-pressed', String(sfxOn));
        const musicAttr = $('music-toggle').getAttribute?.('aria-pressed');
        const musicOn = musicAttr !== undefined && musicAttr !== null ? musicAttr !== 'false' : !musicMuted;
        $('music-quick').setAttribute('aria-pressed', String(musicOn));
        $('music-quick').setAttribute('title', musicOn ? '背景音樂：開' : '背景音樂：關');
    }

    function showChrome() {
        machine.dataset.chrome = 'active';
        if (chromeTimer !== null && clearTimer) { clearTimer(chromeTimer); chromeTimer = null; }
        if (mode === 'running' && !drawerOpen && finePointer.matches && setTimer) {
            chromeTimer = setTimer(() => {
                chromeTimer = null;
                if (mode === 'running' && !drawerOpen && !hudControls.matches?.(':hover') && !hudControls.contains?.(document.activeElement)) {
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
        if (mode === 'running' || mode === 'transition') {
            pausedByDrawer = true;
            pause(true);
            $('drawer-resume').textContent = '繼續戰役';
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

    function closeDrawer({ resume: shouldTryResume = true } = {}) {
        if (!drawerOpen) return false;
        drawerOpen = false;
        machine.dataset.drawer = 'closed';
        setBackgroundInert(false);
        drawer.inert = true;
        backdrop.hidden = true;
        $('menu-toggle').setAttribute('aria-expanded', 'false');
        const doResume = shouldTryResume && pausedByDrawer && mode === 'paused';
        pausedByDrawer = false;
        if (doResume) {
            resume();
        } else {
            if (mode === 'paused' && $('overlay').hidden) {
                overlay('機甲連線暫停', '戰場與冷卻已凍結。準備好後，繼續突破。', '繼續戰役');
            }
            if (mode === 'running') $('game-canvas').focus({ preventScroll: true });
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
        renderer.resize();
        renderDirty = true;
    }

    async function toggleFullscreen() {
        if (fallbackFullscreen) {
            fallbackFullscreen = false;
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
            fallbackFullscreen = true;
            machine.classList.add('fullscreen-fallback');
        }
        fullscreenLabel();
    }

    function clear() { input.clear(); accumulator = 0; previous = performance.now(); renderDirty = true; }
    function persist() { best = Math.max(best, game.score); storage.saveBest(best); if (game.state === 'won') storage.clear(); else storage.save(game.checkpoint()); }

    function overlay(title, message, button) {
        $('overlay').hidden = false;
        $('overlay-kicker').textContent = 'ONE MECH. TWELVE WAVES.';
        $('overlay-title').textContent = title;
        $('overlay-message').textContent = message;
        $('start').textContent = button;
        $('start').hidden = false;
        $('upgrades').hidden = true;
        $('overlay').classList.remove('choosing');
        $('overlay-retry').hidden = !(mode === 'paused' && game.saved.kind === 'wave');
        if (button) $('drawer-resume').textContent = button.replace(/\s*→\s*$/, '');
        $('live').textContent = title;
    }

    function hud() {
        machine.dataset.mode = mode;
        machine.dataset.sector = String(game.config.sector);
        $('score').textContent = String(game.score).padStart(6, '0');
        $('best').textContent = String(Math.max(best, game.score)).padStart(6, '0');
        $('health').textContent = `${Math.max(0, game.hp)} / ${game.stats.maxHp}`;
        $('health').style.color = game.hp <= 2 ? 'var(--danger)' : 'var(--cyan)';
        const waveText = `${String(game.wave).padStart(2, '0')} / 12`;
        const sectorText = NeonArenaData.sectors[game.config.sector];
        $('wave').textContent = waveText;
        $('hud-wave').textContent = waveText;
        $('sector').textContent = sectorText;
        $('hud-sector').textContent = sectorText;
        $('weapon').textContent = `電弧 ${game.stats.damage} · ${game.stats.jumps + 1} 目標`;
        $('shield').textContent = game.player.shield ? '護盾已就緒' : game.upgrades.shield ? '護盾已消耗' : '護盾未裝備';
        $('dash-status').textContent = `衝刺 ${game.player.charges} / ${game.stats.charges}${game.player.recharge > 0 ? ` · ${game.player.recharge.toFixed(1)}s` : ''}`;
        $('dash').disabled = mode !== 'running' || game.player.charges < 1;

        const pauseBtn = $('pause');
        pauseBtn.disabled = !['running', 'paused', 'transition'].includes(mode);
        pauseBtn.textContent = mode === 'paused' ? '▶' : '⏸';
        const pauseLabel = mode === 'paused' ? '繼續戰役 (P)' : '暫停遊戲 (P)';
        pauseBtn.setAttribute('aria-label', pauseLabel);
        pauseBtn.setAttribute('title', pauseLabel);

        const retryDisabled = !['running', 'paused', 'lost'].includes(mode) || game.saved.kind !== 'wave';
        $('retry').disabled = retryDisabled;
        $('retry-quick').disabled = retryDisabled;

        const progress = game.boss ? 100 * (1 - Math.max(0, game.boss.hp) / game.boss.maxHp) : 100 * game.spawned / game.config.count;
        $('progress-fill').style.width = `${progress}%`;
        $('progress').setAttribute('aria-valuenow', String(Math.round(progress)));
        $('progress').setAttribute('aria-label', game.boss ? '頭目擊破進度' : '本波生成進度');

        if (mode === 'running') {
            const st = game.boss ? `${game.config.boss}${game.boss.overload ? ' · 過載！留意暖色預警' : ''}` : `入口 ${game.spawned} / ${game.config.count} · 場上 ${game.enemies.length} · ${Math.floor(game.time)}s`;
            $('status').textContent = st;
            $('hud-status').textContent = st;
        } else {
            $('hud-status').textContent = $('status').textContent;
        }
        const build = NeonArenaData.upgrades.filter(u => game.upgrades[u.id]).map(u => `${u.name} ${game.upgrades[u.id]}`);
        $('build').textContent = build.length ? build.join(' · ') : '本戰役尚未取得升級';
        $('drawer-resume').disabled = mode === 'upgrade' || mode === 'transition';
    }

    function consume() {
        const events = game.drain();
        renderer.consume(events);
        const effects = { arc: 'arenaArc', chain: 'arenaChain', dash: 'arenaDash', explode: 'arenaExplosion', hurt: 'arenaHurt', shield: 'arenaShield', upgrade: 'arenaUpgrade', boss: 'arenaBoss', bossAttack: 'arenaBoss', bossDown: 'arenaBossDown', overload: 'arenaBoss', lost: 'lose', won: 'win', waveClear: 'level' };
        for (const e of events) {
            if (effects[e.type]) sound.play(effects[e.type]);
            if (e.type === 'overload') music.phase('overload');
            if (['hurt', 'explode', 'bossDown'].includes(e.type)) music.duck();
        }
    }

    function upgrades() {
        mode = 'upgrade'; clear(); music.pause(); persist();
        overlay(`第 ${game.wave} 波突破`, `裝甲已修復一格。選擇一項能力，進入第 ${game.wave + 1} 波。`, '');
        $('overlay-kicker').textContent = 'UPGRADE / CHOOSE ONE';
        $('start').hidden = true;
        $('upgrades').hidden = false;
        $('overlay').classList.add('choosing');
        $('upgrades').replaceChildren();
        game.getUpgrades().forEach((u, idx) => {
            const b = document.createElement('button');
            b.className = 'upgrade';
            b.dataset.upgrade = u.id;
            const rank = document.createElement('span'), name = document.createElement('strong'), effect = document.createElement('span');
            rank.className = 'rank'; rank.textContent = `[${idx + 1}] ${u.route} / Lv.${u.level} → ${u.level + 1} · 上限 ${u.max}`;
            name.textContent = u.name;
            effect.className = 'effect'; effect.textContent = u.effect;
            b.append(rank, name, effect);
            b.addEventListener('click', () => {
                if (mode !== 'upgrade' || !game.chooseUpgrade(u.id)) return;
                storage.save(game.checkpoint());
                activate();
            });
            $('upgrades').append(b);
        });
        $('status').textContent = '波次完成 · 選擇升級';
        hud(); showChrome();
        $('upgrades').firstElementChild?.focus({ preventScroll: true });
    }

    function activate() {
        closeDrawer({ resume: false });
        mode = 'running'; clear(); renderer.reset();
        $('overlay').hidden = true;
        sound.resume(); music.start(game.wave, 0); consume();
        hud(); showChrome(); syncAudioUi();
        $('game-canvas').focus({ preventScroll: true });
    }

    function begin(cp) {
        closeDrawer({ resume: false });
        if (cp) game = new NeonArena.Game(cp);
        storage.save(game.checkpoint());
        if (game.state === 'upgrade') upgrades();
        else activate();
    }

    function retry() {
        if (['running', 'lost', 'paused'].includes(mode) && game.saved.kind === 'wave') {
            closeDrawer({ resume: false });
            game.retry();
            begin();
        }
    }

    function pause(silent = false) {
        const quiet = silent === true;
        if (!['running', 'transition'].includes(mode)) return;
        pausedMode = mode; mode = 'paused'; clear(); music.pause(); persist();
        if (!quiet) {
            pausedByDrawer = false;
            overlay('機甲連線暫停', '戰場與冷卻已凍結。準備好後，繼續突破。', '繼續戰役');
        }
        $('status').textContent = '已暫停';
        hud(); showChrome();
    }

    function resume() {
        if (mode !== 'paused') return;
        if (drawerOpen) closeDrawer({ resume: false });
        mode = pausedMode; clear(); sound.resume();
        if (mode === 'running') music.resume();
        $('overlay').hidden = true;
        hud(); showChrome();
        $('game-canvas').focus({ preventScroll: true });
    }

    function togglePause() { if (mode === 'paused') resume(); else pause(); }
    function dash(value) { if (mode !== 'running') return; sound.resume(); game.dash(value); consume(); hud(); }

    function settle() {
        clear(); music.pause(); persist();
        if (game.state === 'upgrade') { upgrades(); return; }
        mode = game.state;
        if (mode === 'lost') {
            overlay('重新連線，再次突圍', `本次分數 ${game.score.toLocaleString()}。免費重試，還原第 ${game.wave} 波起點的分數、裝甲及能力。`, '重試本波');
            $('status').textContent = '機甲離線';
        } else {
            const m = Math.floor(game.elapsed / 60), s = Math.floor(game.elapsed % 60);
            overlay('十二重封鎖，全部解除。', `戰役完成 · ${m} 分 ${s} 秒 · ${game.score.toLocaleString()} 分。你的電弧點亮了整座城市。`, '再次出擊');
            $('status').textContent = '全戰役通關';
        }
        hud(); showChrome();
        $('start').focus({ preventScroll: true });
    }

    $('start').addEventListener('click', () => {
        if (mode === 'paused') resume();
        else if (mode === 'lost') retry();
        else begin(mode === 'won' ? fresh() : undefined);
    });
    $('drawer-resume').addEventListener('click', () => {
        if (mode === 'paused') { closeDrawer({ resume: false }); resume(); }
        else if (mode === 'lost') retry();
        else if (mode !== 'upgrade' && mode !== 'transition') begin(mode === 'won' ? fresh() : undefined);
    });
    $('new').addEventListener('click', () => begin(fresh()));
    $('retry').addEventListener('click', retry);
    $('retry-quick').addEventListener('click', retry);
    $('overlay-retry').addEventListener('click', retry);
    $('pause').addEventListener('click', togglePause);
    $('overlay-menu').addEventListener('click', openDrawer);
    $('menu-toggle').addEventListener('click', toggleDrawer);
    $('edge-tab').addEventListener('click', openDrawer);
    $('drawer-close').addEventListener('click', () => closeDrawer());
    backdrop.addEventListener('click', () => closeDrawer());

    $('sound-toggle').addEventListener('click', () => { sfxMuted = !sfxMuted; syncAudioUi(); });
    $('drawer-sound').addEventListener('click', () => $('sound-toggle').click?.());
    $('music-toggle').addEventListener('click', () => { musicMuted = !musicMuted; syncAudioUi(); });
    $('music-quick').addEventListener('click', () => $('music-toggle').click?.());

    // Smart mouse-aim auto-hide: aiming inside the arena keeps controls tucked away; moving toward top-right/right edge wakes controls.
    machine.addEventListener('pointermove', event => {
        if (mode !== 'running') { showChrome(); return; }
        const w = globalThis.innerWidth || 1440;
        if ((event.clientX > w - 280 && event.clientY < 130) || event.clientX > w - 36) showChrome();
    });
    hudControls.addEventListener('pointerenter', showChrome);
    hudControls.addEventListener('pointerleave', showChrome);
    hudControls.addEventListener('focusin', showChrome);
    $('edge-tab').addEventListener('pointerenter', showChrome);

    $('theme-toggle').addEventListener('click', () => {
        const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = theme;
        displayThemeUi();
        renderDirty = true;
        try { localStorage.setItem('casharcade-theme', theme); } catch { $('storage-note').textContent = '主題偏好無法保存；本頁仍可使用。'; }
    });
    $('preview-sound').addEventListener('click', () => { sound.resume(); sound.play('arenaArc'); sound.play('arenaChain', .15); sound.play('arenaDash', .4); });

    $('fullscreen').addEventListener('click', toggleFullscreen);
    $('overlay-fullscreen').addEventListener('click', toggleFullscreen);
    $('drawer-fullscreen').addEventListener('click', toggleFullscreen);
    const onFullscreenChange = () => {
        clear();
        if (document.fullscreenElement === machine || document.webkitFullscreenElement === machine) {
            fallbackFullscreen = false;
            machine.classList.remove('fullscreen-fallback');
        }
        fullscreenLabel();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    const onInterrupt = () => {
        clear();
        if (pausedByDrawer) {
            pausedByDrawer = false;
            if (mode === 'paused' && $('overlay').hidden) {
                overlay('機甲連線暫停', '戰場與冷卻已凍結。準備好後，繼續突破。', '繼續戰役');
            }
        }
        pause();
    };
    window.addEventListener('blur', onInterrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) onInterrupt(); });
    window.addEventListener('pagehide', () => { persist(); music.pause(); });
    window.addEventListener('resize', () => { clear(); renderer.resize(); });

    function frame(now) {
        const dt = Math.min(.1, Math.max(0, (now - (previous || now)) / 1000)), animated = mode === 'running' || mode === 'transition';
        previous = now;
        if (mode === 'running') {
            accumulator += dt * (renderer.timeScale?.() ?? 1);
            while (accumulator >= 1 / 120 && game.state === 'running') { game.update(1 / 120, input.value()); accumulator -= 1 / 120; }
            consume(); renderer.update(dt);
            if (game.state !== 'running') {
                music.pause(); persist(); clear();
                if (game.state === 'lost') settle();
                else { mode = 'transition'; transition = reduceMotion.matches ? .35 : 1.1; }
            }
        } else if (mode === 'transition') {
            renderer.update(dt);
            transition -= dt;
            if (transition <= 0) settle();
        }
        if (animated) { hudTime += dt; if (hudTime >= .1) { hud(); hudTime = 0; } }
        if (animated || renderDirty) {
            const theme = document.documentElement.dataset.theme;
            renderer.draw(game, theme);
            globalThis.CashArcadeNeon?.apply(renderer.canvas, { theme, ...GLOW });
            renderDirty = false;
        }
        requestAnimationFrame(frame);
    }

    if (restored) {
        overlay(
            '機甲記錄已恢復',
            restored.kind === 'upgrade' ? `第 ${game.wave} 波已完成。繼續選擇已保存的三項升級。` : `從第 ${game.wave} 波起點恢復：裝甲 ${game.hp}，分數 ${game.score}。`,
            '繼續戰役'
        );
    }
    displayThemeUi(); syncAudioUi(); fullscreenLabel(); hud(); showChrome(); requestAnimationFrame(frame);
})();
