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
    // Dark only by design: the light styles are kept, but there is no switch, so a saved light preference must not apply.
    document.documentElement.dataset.theme = 'dark';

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
    const GLOW = { strength: 1.05, spread: 1.05, threshold: .58, gain: 1 };
    const sound = CashArcadeAudio.create({ storageKey: 'casharcade-arena-sound-muted', toggleButton: $('sound-toggle'), outputLevel: .6, musicMix: true });
    const music = CashArcadeMusic.create({
        score: NeonArenaScore, storagePrefix: 'casharcade-arena-music',
        toggleButton: $('music-toggle'), volumeInput: $('music-volume'), volumeLabel: $('music-volume-value'),
        trackLabel: $('music-track'), audioOutput: sound.musicOutput, initialLevel: game.wave, fills: false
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

    // Preview shares the battle synth and volume. Only the title screen can
    // audition tracks, so it can never replace the cursor of a paused wave.
    const tracks = $('track-select'), mixes = $('mix-select'), listen = $('listen');
    let listening = false, musicStage = 0;
    function addOption(select, value, text) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        select.append(option);
    }
    for (const level of [1, 4, 5, 8, 9, 12]) {
        const p = NeonArenaScore.profile(level);
        addOption(tracks, level, '0' + (p.index + 1) + '  /  ' + p.name + (p.boss ? '　頭目' : ''));
    }
    tracks.value = String(game.boss ? game.wave : game.config.sector * 4 + 1);

    function loadMixes() {
        mixes.replaceChildren();
        const boss = NeonArenaScore.profile(tracks.value).boss;
        for (const key of ['base', 'pressure', boss ? 'overload' : 'surge']) {
            addOption(mixes, key, NeonArenaScore.profile(tracks.value, key).stage);
        }
        mixes.value = 'base';
    }
    function previewInfo() {
        const p = NeonArenaScore.profile(tracks.value, mixes.value);
        const available = $('music-toggle').getAttribute?.('aria-pressed') !== 'false' && $('music-volume').value !== '0';
        listen.disabled = !available;
        listen.textContent = listening ? '■ 停止' : '▶ 試聽';
        listen.setAttribute('aria-pressed', String(listening));
        $('preview-detail').textContent = !available ? '請先開啟音樂並調高音量。' :
            ['主旋律、低音與鼓組', '加入對答旋律與和弦', p.boss ? '加速、密集分解和弦與鼓花' : '密集分解和弦與鼓花'][p.intensity];
        if (!listening && mode === 'ready') $('music-track').textContent = p.label + ' · 待命';
    }
    function preview(on) {
        if (on && (!drawerOpen || mode !== 'ready' || listen.disabled)) return;
        if (on) {
            sound.resume();
            music.start(Number(tracks.value), mixes.value);
        } else if (listening) music.pause();
        listening = on;
        previewInfo();
    }
    loadMixes();
    listen.addEventListener('click', () => preview(!listening));
    tracks.addEventListener('change', () => { loadMixes(); preview(listening); });
    mixes.addEventListener('change', () => preview(listening));
    $('music-volume').addEventListener('input', syncAudioUi);

    // Escalate at bar boundaries. A crowded arena can bring in the next
    // layer early. Never toggle it off mid-phrase when a chain wipes a group.
    function updateScore() {
        const boss = game.boss, ratio = boss ? boss.hp / boss.maxHp : game.spawned / game.config.count;
        const count = game.enemies.length;
        let stage = 0;
        if (boss) stage = boss.overload ? 2 : ratio <= .65 ? 1 : 0;
        else if (ratio >= .72 || count >= 7) stage = 2;
        else if (ratio >= .35 || count >= 4) stage = 1;
        if (stage <= musicStage) return;
        musicStage = stage;
        music.phase(stage === 1 ? 'pressure' : boss ? 'overload' : 'surge');
    }

    function syncAudioUi() {
        const sfxOn = typeof sound.isMuted === 'function' ? !sound.isMuted() : !sfxMuted;
        $('drawer-sound').textContent = sfxOn ? '♪ 音效：開' : '♪ 音效：關';
        $('drawer-sound').setAttribute('aria-pressed', String(sfxOn));
        if (listening && ($('music-volume').value === '0' || $('music-toggle').getAttribute?.('aria-pressed') === 'false')) preview(false);
        else previewInfo();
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

    function openDrawer(view = 'tactics') {
        if (drawerOpen) return;
        lastFocusBeforeDrawer = document.activeElement;
        drawerOpen = true;
        drawer.dataset.view = view === 'music' ? 'music' : 'tactics';
        $('drawer-body').scrollTop = 0;
        $('audition').hidden = mode !== 'ready';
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
        if (listening) preview(false);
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
        $('overlay-kicker').textContent = 'NEON BREACH  /  WAVE ' + String(game.wave).padStart(2, '0');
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

    const waveTips = [
        '瞄準金色能量柱，引爆附近敵人。', '紅色虛線是衝撞路線，往側邊閃。', '先解決遠程射手，保留衝刺躲子彈。',
        '側移躲過鋸輪，再衝過扇形彈幕。', '拉開與守衛的距離，從彈幕間穿過。', '分裂機會一分為二，靠連鎖電弧清場。',
        '引敵人靠近金柱，再連鎖引爆。', '順著箭頭移動，或衝刺穿越旋轉光束。', '讓敵群靠攏，串連更多目標。',
        '避開牆角，保留衝刺的空間。', '先清射手，留意重裝守衛的三連彈。', '離開交叉光束，從彈幕空隙反擊。'
    ];
    function updateMeters() {
        const cells = $('armor-cells'), player = game.player;
        const aiming = input.value().autoAim ? '自動瞄準' : '手動瞄準';
        $('aim-status').textContent = aiming;
        $('keyboard-aim').textContent = aiming === '自動瞄準' ? '滑鼠瞄準' : 'Q 自動瞄準';
        if (cells.children.length !== game.stats.maxHp) {
            cells.replaceChildren();
            for (let i = 0; i < game.stats.maxHp; i++) cells.append(document.createElement('i'));
        }
        for (let i = 0; i < cells.children.length; i++) cells.children[i].dataset.filled = String(i < game.hp);
        machine.dataset.low = String(game.hp <= 2);
        machine.dataset.boss = String(Boolean(game.boss));
        const charge = 1 - player.recharge / game.stats.cooldown;
        $('dash').style.setProperty?.('--charge', (charge * 360) + 'deg');
        $('dash-label').textContent = player.charges ? '衝刺' : player.recharge.toFixed(1) + 's';
        const tip = game.beams.some(b => b.warning > 0) ? '光束蓄力中，離開警戒線！'
            : game.boss?.windup > 0 ? '注意衝撞，往兩側閃！'
            : game.hp <= 2 ? '裝甲不足，衝刺時可穿過彈幕。' : waveTips[game.wave - 1];
        if ($('battle-tip').textContent !== tip) $('battle-tip').textContent = tip;
    }

    function hud() {
        machine.dataset.mode = mode;
        machine.dataset.sector = String(game.config.sector);
        $('score').textContent = String(game.score).padStart(6, '0');
        $('best').textContent = String(Math.max(best, game.score)).padStart(6, '0');
        $('health').textContent = `${Math.max(0, game.hp)} / ${game.stats.maxHp}`;
        updateMeters();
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

        const progress = game.boss ? 100 * Math.max(0, game.boss.hp) / game.boss.maxHp
            : game.config.count ? 100 * game.spawned / game.config.count : 0;
        $('progress-fill').style.width = `${progress}%`;
        $('progress').setAttribute('aria-valuenow', String(Math.round(progress)));
        $('progress').setAttribute('aria-label', game.boss ? '頭目剩餘生命' : '本波生成進度');

        if (mode === 'running') {
            updateScore();
            const st = game.boss ? `${game.config.boss} ${Math.ceil(progress)}%${game.boss.overload ? ' · 過載' : ''}`
                : `增援 ${game.spawned}/${game.config.count} · 場上 ${game.enemies.length}`;
            $('status').textContent = st + ' · ' + Math.floor(game.time) + ' 秒';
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
            if (effects[e.type] && (e.type !== 'arc' || e.ids.length)) sound.play(effects[e.type]);
            if (e.type === 'overload') updateScore();
            if (['hurt', 'shield', 'explode', 'bossAttack', 'bossDown'].includes(e.type)) music.duck();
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
            b.dataset.route = u.route;
            b.dataset.key = String(idx + 1);
            const rank = document.createElement('span'), name = document.createElement('strong'), effect = document.createElement('span');
            rank.className = 'rank'; rank.textContent = `${u.route}　Lv.${u.level} → ${u.level + 1} / ${u.max}`;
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
        mode = 'running'; machine.dataset.mode = mode; clear(); renderer.reset(); renderer.resize();
        $('overlay').hidden = true;
        musicStage = 0;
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
    $('open-music').addEventListener('click', () => {
        openDrawer('music');
        tracks.focus({ preventScroll: true });
    });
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
        if (listening) preview(false);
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
    window.addEventListener('pagehide', () => { onInterrupt(); if (mode !== 'ready') persist(); music.pause(); });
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

    $('cover-best').textContent = String(best).padStart(6, '0');
    if (restored) {
        overlay(
            '',
            restored.kind === 'upgrade' ? `第 ${game.wave} 波已過關，繼續選擇升級。` : `第 ${game.wave} 波  /  ${NeonArenaData.sectors[game.config.sector]}　裝甲 ${game.hp} / ${game.stats.maxHp}`,
            '繼續戰役'
        );
    }
    syncAudioUi(); fullscreenLabel(); hud(); showChrome(); requestAnimationFrame(frame);
})();
