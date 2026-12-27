(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const storage = PulseStorage.create(), settings = storage.load();
    const audio = new PulseAudio.Transport(), renderer = new PulseRenderer.Renderer($('game-canvas'));
    const machine = $('machine'), drawer = $('game-drawer'), backdrop = $('drawer-backdrop'), hudControls = $('hud-controls');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = matchMedia('(pointer: fine)');
    const setTimer = globalThis.setTimeout, clearTimer = globalThis.clearTimeout;
    const CHROME_IDLE_MS = 2200;

    let game = new PulseEngine.Game(settings.track, settings.difficulty);
    let controller = new PulseController.Controller(game, audio, settings.offset);
    let theme = 'dark', token = 0, starting = false, reported = false, calibration = null;
    let lastHud = 0, lastRender = 0, lastRenderKey = '';
    let drawerOpen = false, pausedByDrawer = false, lastFocusBeforeDrawer = null, chromeTimer = null;
    let fallbackFullscreen = false;

    try { theme = localStorage.getItem('casharcade-theme') === 'light' ? 'light' : 'dark'; } catch {}

    function applyTheme() {
        document.documentElement.dataset.theme = theme;
        const isLight = theme === 'light';
        $('theme-toggle').setAttribute('aria-pressed', String(isLight));
        $('theme-toggle').textContent = isLight ? '☀ 淺色主題' : '◐ 深色主題';
        const meta = document.querySelector?.('meta[name="theme-color"]');
        if (meta && meta !== machine) meta.setAttribute?.('content', isLight ? '#e8f0f9' : '#070e1d');
        lastRenderKey = '';
    }

    function showChrome() {
        machine.setAttribute('data-chrome', 'active');
        if (chromeTimer !== null && clearTimer) { clearTimer(chromeTimer); chromeTimer = null; }
        if (game.state === 'running' && !drawerOpen && !calibration && finePointer.matches && setTimer) {
            chromeTimer = setTimer(() => {
                chromeTimer = null;
                if (game.state === 'running' && !drawerOpen && !calibration && !hudControls.matches?.(':hover') && !hudControls.contains?.(document.activeElement)) {
                    machine.setAttribute('data-chrome', 'idle');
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
        if (calibration) {
            ready();
            $('calibration-note').textContent = '已取消校正，原設定保留。';
            pausedByDrawer = false;
        } else if (game.state === 'running') {
            pausedByDrawer = true;
            pause('開啟選單已自動暫停。', true);
            $('drawer-resume').textContent = '繼續演奏';
        } else {
            pausedByDrawer = false;
        }
        machine.setAttribute('data-drawer', 'open');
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
        machine.setAttribute('data-drawer', 'closed');
        setBackgroundInert(false);
        drawer.inert = true;
        backdrop.hidden = true;
        $('menu-toggle').setAttribute('aria-expanded', 'false');
        const shouldResume = resume && pausedByDrawer && game.state === 'paused';
        pausedByDrawer = false;
        if (shouldResume) {
            start();
        } else {
            if (game.state === 'paused' && $('overlay').hidden) {
                overlay('節奏，為你停留。', '離開畫面已自動暫停。 繼續前有兩拍預備；長音請按回原軌。', '繼續演奏 →', 'PAUSED / 暫停');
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
        const label = expanded ? '離開全螢幕' : '全螢幕';
        $('fullscreen').textContent = expanded ? '⤢' : '⛶';
        $('fullscreen').setAttribute('aria-label', label);
        $('fullscreen').setAttribute('title', label);
        $('fullscreen').setAttribute('aria-pressed', String(expanded));
        $('overlay-fullscreen').textContent = expanded ? '⤢ 離開全螢幕' : '⛶ 全螢幕';
        $('drawer-fullscreen').textContent = expanded ? '⤢ 離開全螢幕' : '⛶ 全螢幕';
        $('drawer-fullscreen').setAttribute('aria-pressed', String(expanded));
        lastRenderKey = '';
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

    function save() {
        if (!storage.save(settings)) $('storage-note').textContent = '瀏覽器無法儲存紀錄；你仍可免費遊玩，本頁紀錄會暫時保留。';
    }
    if (!storage.available) $('storage-note').textContent = '瀏覽器儲存不可用；紀錄只保留在本頁。';

    function overlay(title, message, button, kicker = 'FIND YOUR FREQUENCY') {
        $('overlay').hidden = false;
        $('overlay-title').textContent = title;
        $('overlay-message').textContent = message;
        $('start').textContent = button;
        $('overlay-kicker').textContent = kicker;
        $('overlay-retry').hidden = game.state !== 'paused';
        $('drawer-resume').textContent = button.replace(/\s*→\s*$/, '');
    }

    function inputUI() {
        for (let lane = 0; lane < 2; lane++) $(lane ? 'rail-right' : 'rail-left').classList.toggle('active', game.held[lane]);
    }
    function clear() { controller.clear(); inputUI(); }

    function renderTracks() {
        $('tracks').replaceChildren();
        PulseTracks.TRACKS.forEach((t, i) => {
            const b = document.createElement('button');
            b.className = 'track';
            b.type = 'button';
            b.setAttribute('aria-pressed', String(i === settings.track));
            b.innerHTML = '<span>0' + (i + 1) + '</span><div><b>' + t.name + '</b><small>' + t.bpm + ' BPM · ' + Math.round(t.duration) + ' SEC · ' + t.subtitle + '</small></div>';
            b.addEventListener('click', () => ready(i));
            $('tracks').append(b);
        });
        $('track-note').textContent = game.track.mood;
        $('chart-note').textContent = game.windows.description + ' · ' + game.notes.length + ' 音符 · ' + game.chart.totalUnits + ' 判定';
        $('difficulty').value = settings.difficulty;
        $('bpm').textContent = game.track.bpm + ' BPM';
        $('hud-track-name').textContent = game.track.name;
        machine.setAttribute('data-track', String(settings.track));
    }

    function ready(track = settings.track) {
        token++; starting = false; pausedByDrawer = false; $('start').disabled = false; audio.stop(); calibration = null;
        $('calibrate').textContent = '跟拍校正';
        settings.track = track;
        game = new PulseEngine.Game(track, settings.difficulty);
        controller = new PulseController.Controller(game, audio, settings.offset);
        reported = false; clear(); save(); renderTracks();
        const pauseBtn = $('pause');
        pauseBtn.disabled = true; pauseBtn.textContent = '⏸';
        pauseBtn.setAttribute('aria-label', '暫停遊戲 (P)'); pauseBtn.setAttribute('title', '暫停 (P)');
        $('silent-start').hidden = true;
        $('overlay-hint').textContent = 'F / J 或 ← / → 敲擊 · M 曲目與設定 · P 暫停';
        overlay('把心跳，交給兩道光。', '音符抵達亮線時點按。長音按住蓄能，在尾端放開；金色閘門同時按下雙軌。', '開始演奏 →');
        hud();
        showChrome();
    }

    async function start(silent = false) {
        if (starting || game.state === 'running') return;
        closeDrawer({ resume: false });
        if (calibration) { ready(); }
        if (game.state === 'finished') { ready(); }
        const request = ++token; starting = true; $('start').disabled = true; $('audio-note').textContent = '';
        const opened = silent || await audio.unlock();
        if (request !== token) return;
        starting = false; $('start').disabled = false;
        if (document.hidden) { audio.stop(); return; }
        if (!opened) { $('audio-note').textContent = audio.error; $('silent-start').hidden = false; return; }
        if (game.state === 'paused') { if (silent) audio.fallback = true; controller.resume(); }
        else { game.start(); audio.start(PulseTracks.profile(settings.track), { silent }); }
        reported = false; $('overlay').hidden = true; $('silent-start').hidden = true;
        const pauseBtn = $('pause');
        pauseBtn.disabled = false; pauseBtn.textContent = '⏸';
        pauseBtn.setAttribute('aria-label', '暫停遊戲 (P)'); pauseBtn.setAttribute('title', '暫停 (P)');
        $('game-canvas').focus({ preventScroll: true });
        hud();
        showChrome();
    }

    function pause(reason = '休息一下，下一拍等你。', silent = false) {
        const quiet = silent === true;
        if (game.state === 'running') {
            controller.pause(); clear();
            const pauseBtn = $('pause');
            pauseBtn.textContent = '▶';
            pauseBtn.setAttribute('aria-label', '繼續演奏 (P)'); pauseBtn.setAttribute('title', '繼續 (P)');
            if (!quiet) {
                pausedByDrawer = false;
                overlay('節奏，為你停留。', reason + ' 繼續前有兩拍預備；長音請按回原軌。', '繼續演奏 →', 'PAUSED / 暫停');
            }
            hud();
            showChrome();
        } else if (game.state === 'paused') {
            start();
        }
    }

    audio.interrupted = () => {
        if (game.state === 'running') pause('音訊被系統暫停，分數與譜面已停住。');
        else if (calibration) { ready(); $('calibration-note').textContent = '校正因音訊中斷而停止，請重新跟拍。'; }
    };

    function record() {
        const key = settings.track + '-' + settings.difficulty;
        const old = settings.records[key] || { score: 0, accuracy: 0, combo: 0, plays: 0 };
        settings.records[key] = {
            score: Math.max(old.score, game.score),
            accuracy: Math.max(old.accuracy, game.accuracy),
            combo: Math.max(old.combo, game.maxCombo),
            plays: old.plays + 1
        };
        save();
    }

    function finish() {
        reported = true; audio.stop(); clear(); record(); $('pause').disabled = true;
        const s = game.snapshot();
        overlay(
            s.grade + ' 級 · ' + (s.counts.miss === 0 && s.strays === 0 ? '全連達成！' : '讓下一次更靠近拍點。'),
            s.score.toLocaleString() + ' 分 · 準確率 ' + (s.accuracy * 100).toFixed(1) + '% · 最長 ' + s.maxCombo + ' 連段。PERFECT ' + s.counts.perfect + ' / GREAT ' + s.counts.good + ' / GOOD ' + s.counts.ok + ' / MISS ' + s.counts.miss + '。',
            '再演奏一次 →', 'TRACK COMPLETE / 演奏完成'
        );
        $('overlay-hint').textContent = game.gates + ' 道雙軌閘門 · ' + game.strays + ' 次空拍 · 免費重玩';
        $('live').textContent = game.track.name + '演奏完成，' + s.grade + '級，' + s.score + '分。';
        hud();
        showChrome();
    }

    function hud() {
        const s = game.snapshot(), r = settings.records[settings.track + '-' + settings.difficulty];
        machine.setAttribute('data-state', calibration ? 'calibrating' : s.state);
        $('score').textContent = String(s.score).padStart(7, '0');
        $('accuracy').textContent = (s.accuracy * 100).toFixed(1) + '%';
        $('combo').textContent = String(s.combo).padStart(3, '0');
        $('time').textContent = Math.max(0, s.duration - Math.max(0, s.time)).toFixed(1);
        $('best-score').textContent = r ? String(r.score).padStart(7, '0') : '—';
        $('best-detail').textContent = r ? (r.accuracy * 100).toFixed(1) + '% / ' + r.combo + ' 連段' : '—';
        const bar = Math.max(0, Math.floor(Math.max(0, s.time) * s.bpm / 240));
        $('section').textContent = calibration ? 'CALIBRATION / 校正'
            : s.state === 'ready' ? 'READY / 待命'
            : s.state === 'paused' ? 'PAUSED / 暫停'
            : s.state === 'finished' ? 'FINISHED / 完成'
            : PulseTracks.section(game.track, bar) + ' / ' + String(bar + 1).padStart(2, '0');
        if (!game.last) $('judgement').textContent = '準備好了嗎？';
        else $('judgement').textContent = { perfect: 'PERFECT / 完美', good: 'GREAT / 精準', ok: 'GOOD / 命中', miss: 'MISS / 失誤', empty: '空拍 / 請跟著音符' }[game.last.result];
        inputUI();
    }

    function soundUI() {
        for (const [id, quickId, key, label] of [
            ['sound-toggle', 'sound-quick', 'sound', '♪ 音效'],
            ['music-toggle', 'music-quick', 'music', '♫ 音樂']
        ]) {
            $(id).textContent = label + '：' + (settings[key] ? '開' : '關');
            $(id).setAttribute('aria-pressed', String(settings[key]));
            $(quickId).setAttribute('aria-pressed', String(settings[key]));
            $(quickId).setAttribute('title', label + '：' + (settings[key] ? '開' : '關'));
        }
        audio.configure(settings);
    }

    function offsetUI() {
        $('offset').value = settings.offset;
        $('offset-value').value = (settings.offset > 0 ? '+' : '') + settings.offset + ' ms';
    }

    function changeOffset(value) {
        if (game.state === 'running' || game.state === 'paused') ready();
        settings.offset = Math.round(Math.max(-250, Math.min(250, value)));
        controller.offset = settings.offset;
        offsetUI();
        save();
    }

    async function beginCalibration() {
        if (calibration) { ready(); $('calibration-note').textContent = '已取消校正，原設定保留。'; return; }
        closeDrawer({ resume: false });
        ready();
        const request = ++token;
        const ok = await audio.unlock();
        if (request !== token || document.hidden) return;
        if (!ok) { $('calibration-note').textContent = '跟拍校正需要聲音；請允許瀏覽器播放音訊後再試。'; return; }
        audio.calibrate();
        calibration = { samples: [], beats: new Set() };
        $('overlay').hidden = true;
        $('calibrate').textContent = '取消校正';
        $('calibration-note').textContent = '先聽 3 拍，再跟著聲音點 12 次。每拍只算一次；校正節拍會暫時發聲。';
        $('game-canvas').focus({ preventScroll: true });
        hud();
    }

    function completeCalibration() {
        if (!calibration) return;
        const result = PulseEngine.calibration(calibration.samples);
        const enough = calibration.samples.length >= 8;
        audio.stop(); calibration = null; ready();
        if (result && result.reliable && enough) {
            changeOffset(result.offset);
            $('calibration-note').textContent = '已儲存 ' + (result.offset > 0 ? '+' : '') + result.offset + ' ms，拍點分散約 ' + result.spread + ' ms。可直接開始演奏，或重新校正。';
            overlay('校正完成 · ' + (result.offset > 0 ? '+' : '') + result.offset + ' ms', '設定已儲存。音符會依照你的跟拍習慣判定，現在就選一段夜色開始演奏。', '開始演奏 →', 'TIMING CALIBRATED');
        } else {
            $('calibration-note').textContent = '拍點不足或較分散，原設定保留。請跟著聲音均勻點拍，再試一次。';
        }
    }

    function tapCalibration(timestamp) {
        if (!calibration) return;
        const pos = audio.calibrationPosition(timestamp), beat = Math.round(pos);
        if (beat < 3 || beat >= 20 || calibration.beats.has(beat)) return;
        calibration.beats.add(beat);
        calibration.samples.push((pos - beat) * .6);
        if (calibration.samples.length >= 12) completeCalibration();
    }

    function eventTime(event) {
        const now = performance.now();
        return Number.isFinite(event.timeStamp) && Math.abs(event.timeStamp - now) < 2000 ? event.timeStamp : now;
    }

    function down(source, lane, event) {
        if (calibration) { tapCalibration(eventTime(event)); return; }
        controller.down(source, lane, eventTime(event));
        inputUI();
    }
    function up(source, event) { controller.up(source, eventTime(event)); inputUI(); }

    $('start').addEventListener('click', () => start());
    $('drawer-resume').addEventListener('click', () => start());
    $('silent-start').addEventListener('click', () => start(true));
    $('pause').addEventListener('click', () => pause());
    $('retry').addEventListener('click', () => { closeDrawer({ resume: false }); ready(); });
    $('retry-quick').addEventListener('click', () => ready());
    $('overlay-retry').addEventListener('click', () => ready());
    $('overlay-menu').addEventListener('click', openDrawer);
    $('menu-toggle').addEventListener('click', toggleDrawer);
    $('edge-tab').addEventListener('click', openDrawer);
    $('drawer-close').addEventListener('click', () => closeDrawer());
    backdrop.addEventListener('click', () => closeDrawer());

    $('difficulty').addEventListener('change', () => { settings.difficulty = $('difficulty').value; ready(); });
    $('theme-toggle').addEventListener('click', () => {
        theme = theme === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('casharcade-theme', theme); } catch {}
        applyTheme();
    });

    for (const [id, quickId, key] of [['sound-toggle', 'sound-quick', 'sound'], ['music-toggle', 'music-quick', 'music']]) {
        const toggle = () => { settings[key] = !settings[key]; soundUI(); save(); };
        $(id).addEventListener('click', toggle);
        $(quickId).addEventListener('click', toggle);
    }

    for (const [id, key, label] of [['volume', 'volume', 'volume-value'], ['sfx-volume', 'sfxVolume', 'sfx-value']]) {
        $(id).value = Math.round(settings[key] * 100);
        $(label).value = Math.round(settings[key] * 100) + '%';
        $(id).addEventListener('input', () => {
            settings[key] = Number($(id).value) / 100;
            $(label).value = Math.round(settings[key] * 100) + '%';
            soundUI(); save();
        });
    }

    $('offset').addEventListener('input', () => changeOffset(Number($('offset').value)));
    $('offset-reset').addEventListener('click', () => changeOffset(0));
    $('calibrate').addEventListener('click', beginCalibration);
    $('motion').checked = settings.reducedMotion;
    $('motion').addEventListener('change', () => { settings.reducedMotion = $('motion').checked; save(); });

    machine.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' || event.pointerType === '') showChrome(); });
    machine.addEventListener('pointerdown', showChrome);
    hudControls.addEventListener('pointerenter', showChrome);
    hudControls.addEventListener('pointerleave', showChrome);
    hudControls.addEventListener('focusin', showChrome);
    $('edge-tab').addEventListener('pointerenter', showChrome);

    for (let lane = 0; lane < 2; lane++) {
        const b = $(lane ? 'rail-right' : 'rail-left');
        b.addEventListener('pointerdown', e => {
            e.preventDefault();
            if (game.state !== 'running' && !calibration) return;
            b.setPointerCapture(e.pointerId);
            down('pointer-' + e.pointerId, lane, e);
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, e => up('pointer-' + e.pointerId, e));
        b.addEventListener('contextmenu', e => e.preventDefault());
    }

    // F / ArrowLeft = Left rail, J / ArrowRight = Right rail (do NOT bind bare F to fullscreen!)
    const keyLanes = { KeyF: 0, ArrowLeft: 0, KeyJ: 1, ArrowRight: 1 }, calKeys = new Set();
    document.addEventListener('keydown', e => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target.matches?.('input,select,textarea')) {
            if (!e.repeat && e.code === 'Escape' && (closeDrawer() || exitFallbackFullscreen())) e.preventDefault();
            return;
        }
        if (!e.repeat && e.code === 'KeyM') { e.preventDefault(); toggleDrawer(); return; }
        if (!e.repeat && e.code === 'Escape') {
            e.preventDefault();
            if (closeDrawer() || exitFallbackFullscreen()) return;
            if (calibration) ready(); else pause();
            return;
        }
        if (drawerOpen) return;
        const lane = keyLanes[e.code];
        if (lane !== undefined) {
            e.preventDefault();
            if (!e.repeat && !calKeys.has(e.code)) { calKeys.add(e.code); down('key-' + e.code, lane, e); }
            return;
        }
        if (calibration && e.code === 'Space') { e.preventDefault(); if (!e.repeat) tapCalibration(eventTime(e)); return; }
        if (!e.repeat && e.code === 'Enter' && !calibration && game.state !== 'running' && !e.target.closest?.('button,a')) { e.preventDefault(); start(); return; }
        if (!e.repeat && e.code === 'KeyP') { e.preventDefault(); if (calibration) ready(); else pause(); }
        if (!e.repeat && e.code === 'KeyR') { e.preventDefault(); closeDrawer({ resume: false }); ready(); }
    });
    document.addEventListener('keyup', e => { calKeys.delete(e.code); if (keyLanes[e.code] !== undefined) up('key-' + e.code, e); });

    function interrupt() {
        calKeys.clear();
        if (starting) { token++; starting = false; $('start').disabled = false; audio.stop(); }
        if (calibration) { ready(); $('calibration-note').textContent = '校正因離開畫面而停止，原設定保留。'; }
        if (pausedByDrawer) {
            pausedByDrawer = false;
            if (game.state === 'paused' && $('overlay').hidden) {
                overlay('節奏，為你停留。', '離開畫面已自動暫停。 繼續前有兩拍預備；長音請按回原軌。', '繼續演奏 →', 'PAUSED / 暫停');
            }
        }
        if (game.state === 'running') pause('離開畫面已自動暫停。');
        clear();
    }
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
    window.addEventListener('pagehide', () => { interrupt(); audio.hush(); });
    window.addEventListener('resize', () => { lastRenderKey = ''; });

    $('fullscreen').addEventListener('click', toggleFullscreen);
    $('overlay-fullscreen').addEventListener('click', toggleFullscreen);
    $('drawer-fullscreen').addEventListener('click', toggleFullscreen);
    const onFullscreenChange = () => {
        if (document.fullscreenElement === machine || document.webkitFullscreenElement === machine) {
            fallbackFullscreen = false;
            machine.classList.remove('fullscreen-fallback');
        }
        fullscreenLabel();
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    function frame(now) {
        if (game.state === 'running') {
            controller.tick();
            for (const e of game.drain()) { audio.effect(e); renderer.event?.(e, game); }
            if (game.state === 'finished' && !reported) finish();
        }
        if (calibration && audio.calibrationPosition() > 20) completeCalibration();
        const renderKey = [game.chart.trackIndex, game.state, theme, settings.reducedMotion, motion.matches, innerWidth, innerHeight, Boolean(calibration), isFullscreen()].join(':');
        if (((game.state === 'running' || calibration || renderer.busy) && now - lastRender > 1000 / 60) || renderKey !== lastRenderKey) {
            renderer.render(game, {
                time: game.state === 'running' ? audio.position() : game.time,
                theme,
                reducedMotion: settings.reducedMotion || motion.matches,
                countdown: audio.countdown(),
                calibration: calibration ? { position: audio.calibrationPosition(), count: calibration.samples.length } : null
            });
            globalThis.CashArcadeNeon?.apply(renderer.canvas, { theme, strength: 1.35, spread: 1.15, threshold: .54, gain: 1 });
            lastRender = now; lastRenderKey = renderKey;
        }
        if (now - lastHud > 80) { hud(); if (audio.error) $('audio-note').textContent = audio.error; lastHud = now; }
        requestAnimationFrame(frame);
    }

    // Read-only production diagnostics: no mutation / cheat commands exposed.
    Object.defineProperty(globalThis, 'PulseSwitch', {
        value: Object.freeze({
            snapshot: () => ({
                ...game.snapshot(),
                transport: audio.snapshot(),
                settings: { track: settings.track, difficulty: settings.difficulty, offset: settings.offset, music: settings.music, sound: settings.sound, volume: settings.volume, sfxVolume: settings.sfxVolume },
                calibration: calibration ? { count: calibration.samples.length, position: audio.calibrationPosition() } : null
            })
        }),
        writable: false
    });

    applyTheme(); fullscreenLabel(); renderTracks(); offsetUI(); soundUI(); hud(); showChrome(); requestAnimationFrame(frame);
})();
