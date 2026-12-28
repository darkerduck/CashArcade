/* Afterglow: Game App controller (12-stage campaign, storage, input, loop, audio, overlays, drawer, theme). */
(() => {
    'use strict';

    const $ = id => document.getElementById(id);
    const { LEVELS } = AfterglowLevels;
    const { Game, MAX_HP } = AfterglowEngine;
    const { EndlessGame, ZONES } = AfterglowEndless;
    const { Renderer } = AfterglowRenderer;
    const SkylineAPI = globalThis.AfterglowSkyline;
    const StorageAPI = globalThis.AfterglowStorage;

    const machine = $('machine');
    const canvas = $('canvas');
    const drawer = $('game-drawer');
    const backdrop = $('drawer-backdrop');
    const hudControls = $('hud-controls');
    const setTimer = globalThis.setTimeout;
    const clearTimer = globalThis.clearTimeout;
    const CHROME_IDLE_MS = 2200;
    const RESULT_DELAY_MS = 700;
    const GLOW = { strength: 1.35, spread: 1.15, threshold: 0.54, gain: 1 };

    let local = null;
    let systemMotion = false;
    let finePointer = false;
    let coarsePointer = false;
    let motionQuery = null;
    try { local = localStorage; } catch {}
    try {
        motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
        systemMotion = Boolean(motionQuery.matches);
    } catch {}
    try { finePointer = Boolean(matchMedia('(pointer: fine)').matches); } catch {}
    try { coarsePointer = Boolean(matchMedia('(pointer: coarse)').matches); } catch {}

    const storage = StorageAPI?.create ? StorageAPI.create(local) : {
        load: () => ({ version: 1, selected: 0, unlocked: 1, reducedMotion: null, records: LEVELS.map(() => ({ cleared: false, precise: false, films: false, best: null, score: 0, combo: 0 })) }),
        save: () => false,
        available: false,
    };
    const settings = storage.load();
    let levelIndex = Number.isInteger(settings.selected) && settings.selected >= 0 && settings.selected < LEVELS.length
        ? settings.selected : 0;

    function save() {
        if (!storage.save(settings)) {
            $('notice').textContent = '瀏覽器無法儲存進度；本頁仍可正常遊玩，關閉後可能失去紀錄。';
        }
    }
    if (!storage.available) {
        $('notice').textContent = '瀏覽器儲存不可用；進度暫時只保留在本頁。';
    }

    const silentAudio = { resume() {}, play() {}, musicOutput() { return null; } };
    const quietMusic = { start() {}, pause() {}, resume() {}, wake() {}, phase() {} };
    let endless = settings.mode === 'endless' && Boolean(StorageAPI?.endlessOpen?.(settings));
    let trail = [];
    let phase = 0;
    let sound = silentAudio;
    let music = quietMusic;
    let soundAvailable = true;
    let musicAvailable = true;
    let sfxMuted = false;
    let musicMuted = false;
    try {
        sfxMuted = local?.getItem('casharcade-afterglow-sound-muted') === '1';
        musicMuted = local?.getItem('casharcade-afterglow-music-muted') === '1';
    } catch {}

    try {
        sound = globalThis.CashArcadeAudio?.create({
            storageKey: 'casharcade-afterglow-sound-muted',
            toggleButton: $('sound-toggle'),
            outputLevel: 0.65,
            musicMix: true,
        }) || silentAudio;
        if (sound === silentAudio) throw new Error('Audio unavailable');
    } catch {
        soundAvailable = false;
        $('sound-toggle').disabled = true;
        $('sound-quick').disabled = true;
        $('sound-toggle').textContent = '音效暫不可用';
    }

    try {
        if (!globalThis.AfterglowScore || !globalThis.CashArcadeMusic) {
            throw new Error('Music unavailable');
        }
        music = globalThis.CashArcadeMusic.create({
            score: AfterglowScore,
            storagePrefix: 'casharcade-afterglow-music',
            toggleButton: $('music-toggle'),
            volumeInput: $('music-volume'),
            volumeLabel: $('music-volume-value'),
            trackLabel: $('music-track'),
            audioOutput: sound.musicOutput,
            initialLevel: endless ? AfterglowScore.ENDLESS_LEVEL : levelIndex + 1,
        }) || quietMusic;
        if (music === quietMusic) throw new Error('Music unavailable');
    } catch {
        musicAvailable = false;
        $('music-toggle').disabled = true;
        $('music-quick').disabled = true;
        $('music-volume').disabled = true;
        $('music-toggle').textContent = '音樂暫不可用';
        $('music-track').textContent = '音樂暫不可用；可正常遊玩';
    }

    let lastSeed = 0;
    const newSeed = () => {
        let s = 1 + Math.floor(Math.random() * 0xfffffffe);
        if (s === lastSeed) s = (s % 0xfffffffe) + 1;
        lastSeed = s;
        return s;
    };
    const newGame = () => {
        trail = [];
        phase = 0;
        return endless ? new EndlessGame(newSeed()) : new Game(LEVELS[levelIndex]);
    };

    let game = newGame();
    const renderer = new Renderer(canvas);
    let prev = 0;
    let dirty = true;
    let lastHud = 0;
    let reducedMotion = settings.reducedMotion !== null ? Boolean(settings.reducedMotion) : systemMotion;
    let drawerOpen = false;
    let pausedByDrawer = false;
    let lastFocusBeforeDrawer = null;
    let chromeTimer = null;
    let fallbackFullscreen = false;
    let resultTimer = null;
    let pendingResult = null;
    let zoneTimer = 0;
    let skylineOpen = false;
    let skylinePainter = null;
    let skylineStartMs = 0;
    const SKYLINE_REVEAL_SEC = 1.6;
    const clockNow = () => globalThis.performance?.now?.() ?? Date.now();

    function showZoneBanner(name, tip) {
        const text = `${name}　${tip}`;
        const el = $('zone-banner');
        el.textContent = text;
        el.hidden = false;
        zoneTimer = 3;
        $('live').textContent = text;
    }

    function hideZoneBanner() {
        zoneTimer = 0;
        const el = $('zone-banner');
        el.hidden = true;
        el.textContent = '';
    }

    const recordStars = rec => Number(Boolean(rec?.cleared)) + Number(Boolean(rec?.precise)) + Number(Boolean(rec?.films));
    const starGlyphs = n => '★'.repeat(n) + '☆'.repeat(3 - n);
    const fmtNum = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const stageKicker = idx => `${LEVELS[idx].zone} · ${String(idx + 1).padStart(2, '0')} / ${LEVELS.length}`;

    function hintText(kind) {
        if (coarsePointer) {
            if (kind === 'pause') return '點擊繼續登樓';
            if (kind === 'endlessLost') return '點擊再爬一次，或點看夜景保存成果';
            if (kind === 'lost') return '點擊免費重試立即重來';
            if (kind === 'cleared') return levelIndex < LEVELS.length - 1 ? '點擊前往下一關，或點擊再挑戰重玩本關' : '點擊再爬一次，或開啟選單重溫各關';
            return '左下 ← → 移動 · 右下放光鈕（輕點腳下 / 長按全向）';
        }
        if (kind === 'pause') return 'P / Esc 或 Enter 繼續 · R 重玩本關';
        if (kind === 'endlessLost') return '按 Enter 或 R 再爬一次';
        if (kind === 'lost') return '按 R 或 Enter 立即重來';
        if (kind === 'cleared') return levelIndex < LEVELS.length - 1 ? '按 Enter 進入下一關 · R 重玩本關' : '按 Enter 或 R 再爬一次';
        return '←→ / A D 移動 · Space 放光（輕點腳下 / 長按全向）· P 暫停';
    }

    function cancelResultDelay() {
        if (resultTimer !== null && clearTimer) {
            clearTimer(resultTimer);
            resultTimer = null;
        }
        pendingResult = null;
    }

    function clearChildren(el) {
        if (!el) return;
        if (typeof el.replaceChildren === 'function') el.replaceChildren();
        else if (Array.isArray(el.children)) el.children.length = 0;
        else el.innerHTML = '';
    }

    function appendChild(parent, child) {
        if (!parent || !child) return;
        if (typeof parent.append === 'function') parent.append(child);
        else if (typeof parent.appendChild === 'function') parent.appendChild(child);
        else if (Array.isArray(parent.children)) parent.children.push(child);
    }

    function renderResultStars(meta) {
        const host = $('result-stars');
        clearChildren(host);
        if (!meta) {
            host.hidden = true;
            return;
        }
        const items = [
            ['登頂', true],
            ['精準', Boolean(meta.precise)],
            ['底片', Boolean(meta.allFilms)],
        ];
        const earned = items.filter(([, ok]) => ok).length;
        host.setAttribute?.(
            'aria-label',
            `本局獲得 ${earned} / 3 顆星：` + items.map(([label, ok]) => `${label}（${ok ? '已獲得' : '未獲得'}）`).join('、')
        );
        for (const [label, ok] of items) {
            const slot = document.createElement?.('div');
            if (slot) {
                slot.className = 'star-slot';
                slot.dataset.earned = String(ok);
                const glyph = document.createElement('span');
                glyph.className = 'star-glyph';
                glyph.setAttribute?.('aria-hidden', 'true');
                glyph.textContent = ok ? '★' : '☆';
                const cap = document.createElement('span');
                cap.className = 'star-label';
                cap.textContent = label;
                appendChild(slot, glyph);
                appendChild(slot, cap);
                appendChild(host, slot);
            }
        }
        if (!host.children?.length) {
            host.textContent = items.map(([l, ok]) => `${ok ? '★' : '☆'} ${l}`).join(' · ');
        }
        host.hidden = false;
    }

    function presentResult(result) {
        cancelResultDelay();
        hideZoneBanner();
        if (!result) return;
        const level = LEVELS[levelIndex];
        if (result.type === 'cleared') {
            const meta = result.meta || {
                time: game.time,
                score: game.score,
                maxCombo: game.maxCombo,
                perfects: game.perfects,
                landings: game.landings,
                precise: game.landings > 0 && game.perfects * 2 >= game.landings,
                allFilms: level.films.length > 0 && game.films.length === level.films.length,
                newBest: false,
                newScore: false,
                newCombo: false,
            };
            const isFinal = levelIndex >= LEVELS.length - 1;
            const timePart = `用時 ${meta.time.toFixed(1)} 秒${meta.newBest ? ' 新紀錄' : ''}`;
            const scorePart = `${fmtNum(meta.score)} 分${meta.newScore ? ' 新紀錄' : ''}`;
            const comboPart = `最高連擊 ${meta.maxCombo}${meta.newCombo ? ' 新紀錄' : ''}`;
            const note = meta.endlessOpened
                ? '不夜城開放了！從「關卡與設定」進入無盡模式。'
                : meta.precise
                    ? ''
                    : `完美落地 ${meta.perfects} / ${meta.landings}。落地前一刻只按一次，就算完美。`;
            showOverlay(
                stageKicker(levelIndex),
                isFinal ? '整條街都亮了。' : '在天亮之前，你登上了屋頂。',
                `${timePart} · ${scorePart} · ${comboPart}`,
                isFinal ? '再爬一次 →' : '下一關 →',
                hintText('cleared'),
                { starsMeta: meta, note, retryLabel: '再挑戰', showRetry: !isFinal, showSkyline: true }
            );
        } else if (result.type === 'endlessLost') {
            const meta = result.meta || {
                height: game.height,
                zoneName: ZONES[game.zone]?.name || game.level.zone,
                score: game.score,
                maxCombo: game.maxCombo,
                films: game.films.length,
                note: '',
            };
            showOverlay(
                result.reason === 'shock' ? '不夜城 · 觸電熄滅' : '不夜城 · 日出追上',
                `你爬到 ${fmtNum(meta.height)} 公尺。`,
                `${meta.zoneName} · ${fmtNum(meta.score)} 分 · 最高連擊 ${meta.maxCombo} · 底片 ${meta.films}`,
                '再爬一次 →',
                hintText('endlessLost'),
                { note: meta.note, showRetry: false, showSkyline: true }
            );
        } else if (result.reason === 'shock') {
            showOverlay(
                'CIRCUIT OVERLOAD · 觸電熄滅',
                '火花在紅霓虹中熄滅。',
                '亮著的紅色危險招牌會造成傷害。改用輕點放光避開頭頂紅招牌，趁它熄滅時安全穿過。',
                '免費重試 →',
                hintText('lost')
            );
        } else {
            showOverlay(
                'SUNRISE CAUGHT UP · 日出追上',
                '天亮了，餘光散去。',
                `日出吞沒了火花（最高到達 ${Math.round(game.progress * 100)}%）。彈跳是自動的，專注抓準越過招牌後的輕點時機，別讓燈管太早熄滅。`,
                '免費重試 →',
                hintText('lost')
            );
        }
        hud();
        showChrome();
    }

    function scheduleResult(type, reason = '', meta = null) {
        cancelResultDelay();
        pendingResult = { type, reason, meta, wait: RESULT_DELAY_MS / 1000 };
        if (setTimer) {
            resultTimer = setTimer(() => {
                resultTimer = null;
                if (pendingResult) presentResult(pendingResult);
            }, RESULT_DELAY_MS);
        }
    }

    // Multi-source input state (keyboard + simultaneous touch controls)
    let keyLeft = false;
    let keyRight = false;
    let lastKeyDir = 0;
    let keyPulse = false;
    const leftPointers = new Set();
    const rightPointers = new Set();
    const pulsePointers = new Set();

    function wake() {
        try { sound.resume(); music.wake(); } catch {}
    }

    function syncSteer() {
        const left = keyLeft || leftPointers.size > 0;
        const right = keyRight || rightPointers.size > 0;
        let steer = 0;
        if (left && right) steer = lastKeyDir || 0;
        else if (left) steer = -1;
        else if (right) steer = 1;
        game.setSteer(steer);
        if (typeof $('left').classList?.toggle === 'function') {
            $('left').classList.toggle('active', left);
            $('right').classList.toggle('active', right);
        } else {
            if (left) $('left').classList?.add('active'); else $('left').classList?.remove('active');
            if (right) $('right').classList?.add('active'); else $('right').classList?.remove('active');
        }
    }

    function syncPulseVisual() {
        const active = keyPulse || pulsePointers.size > 0;
        if (active) $('pulse').classList?.add('active');
        else $('pulse').classList?.remove('active');
    }

    function clearInput() {
        keyLeft = false;
        keyRight = false;
        lastKeyDir = 0;
        keyPulse = false;
        leftPointers.clear();
        rightPointers.clear();
        pulsePointers.clear();
        game.setSteer(0);
        game.release();
        $('left').classList?.remove('active');
        $('right').classList?.remove('active');
        $('pulse').classList?.remove('active');
    }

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

    function setBackgroundInert(flag, except = null) {
        const dialog = $('skyline');
        for (const child of machine.children || []) {
            if (!child || child === except) continue;
            if (!except && (child === drawer || child === backdrop || child === dialog)) continue;
            child.inert = flag;
        }
    }

    function openSkyline() {
        if (skylineOpen) return false;
        if (!(game.state === 'cleared' || (endless && game.state === 'lost'))) return false;
        if (!SkylineAPI) return false;
        closeDrawer({ resume: false });

        const scCanvas = $('skyline-canvas');
        scCanvas.width = SkylineAPI.WIDTH;
        scCanvas.height = SkylineAPI.HEIGHT;
        const scene = SkylineAPI.layout({
            signs: game.signs,
            trail,
            top: game.peakY,
            cleared: game.state === 'cleared',
        });
        const litCount = game.signs.filter(s => s.everLit).length;
        const text = endless
            ? {
                kicker: `無盡模式 · ${ZONES[game.zone]?.name || game.level.zone}`,
                title: `不夜城 ${fmtNum(game.height)} 公尺`,
                stats: `${fmtNum(game.score)} 分 · 點亮 ${litCount} 面招牌`,
            }
            : {
                kicker: stageKicker(levelIndex),
                title: LEVELS[levelIndex].name,
                stats: `${starGlyphs(game.stars)} ${game.time.toFixed(1)} 秒 · ${fmtNum(game.score)} 分`,
            };
        scCanvas.setAttribute?.('aria-label', `${text.kicker}，${text.title}，${text.stats}`);

        const scCtx = scCanvas.getContext?.('2d');
        skylinePainter = scCtx ? SkylineAPI.painter(scCtx, scene, text) : null;
        skylineOpen = true;
        const dialog = $('skyline');
        dialog.hidden = false;
        dialog.inert = false;
        setBackgroundInert(true, dialog);

        if (reducedMotion) {
            skylinePainter?.draw(1);
            skylineStartMs = 0;
        } else {
            skylinePainter?.draw(0);
            skylineStartMs = clockNow();
        }
        $('skyline-save').focus({ preventScroll: true });
        return true;
    }

    function closeSkyline({ restoreFocus = true } = {}) {
        if (!skylineOpen) return false;
        skylineOpen = false;
        skylinePainter = null;
        skylineStartMs = 0;
        const dialog = $('skyline');
        dialog.hidden = true;
        setBackgroundInert(false);
        backdrop.inert = false;
        if (restoreFocus) $('overlay-skyline').focus({ preventScroll: true });
        return true;
    }

    function saveSkyline() {
        if (!skylineOpen) return;
        skylinePainter?.draw(1);
        const scCanvas = $('skyline-canvas');
        const urlAPI = globalThis.URL;
        if (typeof scCanvas.toBlob !== 'function' || typeof urlAPI?.createObjectURL !== 'function') {
            $('notice').textContent = '目前瀏覽器不支援直接下載圖片。';
            return;
        }
        try {
            scCanvas.toBlob(blob => {
                if (!blob) return;
                const url = urlAPI.createObjectURL(blob);
                try {
                    const link = document.createElement?.('a');
                    if (link) {
                        link.href = url;
                        link.download = endless
                            ? `afterglow-endless-${game.height}m.png`
                            : `afterglow-${LEVELS[levelIndex].id}.png`;
                        link.click?.();
                    }
                } finally {
                    const revoke = () => { try { urlAPI.revokeObjectURL?.(url); } catch {} };
                    if (setTimer) setTimer(revoke, 1000);
                    else revoke();
                }
            }, 'image/png');
        } catch {
            $('notice').textContent = '儲存圖片失敗；仍可繼續遊玩。';
        }
    }

    function openDrawer() {
        if (drawerOpen) return;
        lastFocusBeforeDrawer = document.activeElement;
        drawerOpen = true;
        if (game.state === 'running') {
            pausedByDrawer = true;
            pause(true);
            $('drawer-resume').textContent = '繼續登樓';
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

    function closeDrawer({ resume: shouldTryResume = true } = {}) {
        if (!drawerOpen) return false;
        drawerOpen = false;
        machine.dataset.drawer = 'closed';
        setBackgroundInert(false);
        drawer.inert = true;
        backdrop.hidden = true;
        $('menu-toggle').setAttribute?.('aria-expanded', 'false');
        const doResume = shouldTryResume && pausedByDrawer && game.state === 'paused';
        pausedByDrawer = false;
        if (doResume) {
            start();
        } else {
            if (game.state === 'paused' && $('overlay').hidden) {
                showOverlay(
                    'LIGHTS ON HOLD',
                    '餘光，等你回來。',
                    '日出與燈管都已暫停。準備好後繼續往上攀登。',
                    '繼續登樓 →',
                    hintText('pause'),
                    { retryLabel: '重新開始', showRetry: true }
                );
            }
            if (game.state === 'running') canvas.focus({ preventScroll: true });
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

    function formatClock(sec) {
        const m = Math.floor(sec / 60);
        const s = sec - m * 60;
        return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
    }

    // Explicitly reset every overlay slot on every state transition.
    function showOverlay(kicker, title, message, button, hint = hintText('ready'), options = {}) {
        $('overlay').hidden = false;
        $('overlay').dataset.state = game.state;
        $('overlay-kicker').textContent = kicker;
        $('title').textContent = title;
        $('message').textContent = message;
        $('start').textContent = button;
        $('overlay-hint').textContent = hint;

        const noteEl = $('result-note');
        if (options.note) {
            noteEl.textContent = options.note;
            noteEl.hidden = false;
        } else {
            noteEl.textContent = '';
            noteEl.hidden = true;
        }

        renderResultStars(options.starsMeta || null);

        const retryBtn = $('overlay-retry');
        retryBtn.hidden = !options.showRetry;
        if (options.retryLabel) retryBtn.textContent = options.retryLabel;

        const showSkyline = Boolean(options.showSkyline);
        $('overlay-skyline').hidden = !showSkyline;
        $('overlay-fullscreen').hidden = showSkyline;

        $('drawer-resume').textContent = button.replace(/\s*→\s*$/, '');
        $('live').textContent = title;
    }

    function showReadyOverlay() {
        if (endless) {
            const best = settings.endless?.best || 0;
            const body = best > 0
                ? `${ZONES[0].tip}目前最佳紀錄 ${fmtNum(best)} 公尺。`
                : ZONES[0].tip;
            showOverlay(`無盡模式 · ${ZONES[0].name}`, '不夜城', body, '開始登樓 →', hintText('ready'));
            return;
        }
        const level = LEVELS[levelIndex];
        const isBrandNew = !settings.records[0]?.cleared;
        const body = isBrandNew ? `${level.tip}落在亮起的招牌上會自動彈起。` : level.tip;
        showOverlay(stageKicker(levelIndex), level.name, body, '開始登樓 →', hintText('ready'));
    }

    function levelMenu() {
        const endlessBtn = $('endless-card');
        const unlockedEndless = Boolean(StorageAPI?.endlessOpen?.(settings));
        const eRec = settings.endless || { best: 0, score: 0, combo: 0, films: 0, runs: 0 };
        endlessBtn.disabled = !unlockedEndless;
        endlessBtn.setAttribute?.('aria-pressed', String(unlockedEndless && endless));
        if (!unlockedEndless) {
            endlessBtn.textContent = '不夜城 · 通過第 4 關解鎖';
            endlessBtn.setAttribute?.('aria-label', '不夜城，無盡模式，通過第 4 關解鎖');
        } else if (eRec.best > 0 || eRec.runs > 0) {
            endlessBtn.textContent = `不夜城 · 最高 ${fmtNum(eRec.best)} 公尺`;
            endlessBtn.setAttribute?.('aria-label', `不夜城，無盡模式，最高 ${eRec.best} 公尺`);
        } else {
            endlessBtn.textContent = '不夜城 · 無盡模式 · 還沒有紀錄';
            endlessBtn.setAttribute?.('aria-label', '不夜城，無盡模式，還沒有紀錄');
        }

        const container = $('levels');
        clearChildren(container);

        // Group 12 levels by zone dynamically (3 zones × 4 stages)
        const groups = [];
        for (let i = 0; i < LEVELS.length; i++) {
            const zone = LEVELS[i].zone;
            let group = groups.find(g => g.zone === zone);
            if (!group) {
                group = { zone, items: [] };
                groups.push(group);
            }
            group.items.push(i);
        }

        for (const group of groups) {
            const section = document.createElement?.('div');
            if (!section) continue;
            section.className = 'zone-group';
            const heading = document.createElement('p');
            heading.className = 'zone-title';
            heading.textContent = group.zone;
            const grid = document.createElement('div');
            grid.className = 'zone-grid';

            for (const idx of group.items) {
                const level = LEVELS[idx];
                const rec = settings.records[idx];
                const stars = recordStars(rec);
                const locked = idx >= settings.unlocked;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'level-button';
                btn.disabled = locked;
                btn.dataset.levelIndex = String(idx);
                btn.setAttribute?.('aria-pressed', String(!endless && idx === levelIndex));
                btn.setAttribute?.(
                    'aria-label',
                    `第 ${idx + 1} 關 ${level.name}，${locked ? '完成前一關解鎖' : `${stars} 顆星`}`
                );
                const num = document.createElement('span');
                num.textContent = String(idx + 1).padStart(2, '0');
                const sub = document.createElement('small');
                sub.textContent = locked ? '鎖定' : starGlyphs(stars);
                appendChild(btn, num);
                appendChild(btn, sub);
                btn.addEventListener?.('click', () => {
                    if (idx >= settings.unlocked) return;
                    selectLevel(idx);
                });
                appendChild(grid, btn);
            }

            appendChild(section, heading);
            appendChild(section, grid);
            appendChild(container, section);
        }

        const total = settings.records.reduce((sum, r) => sum + recordStars(r), 0);
        $('total-stars').textContent = `${total} / ${LEVELS.length * 3} ★`;
        if (endless) {
            $('mission-title').textContent = '不夜城 · 無盡模式';
            $('mission-tip').textContent = ZONES[0].tip;
            $('best-label').textContent = '最高高度';
            $('best-time').textContent = eRec.best > 0 ? `${fmtNum(eRec.best)} 公尺` : '—';
            $('best-score').textContent = eRec.runs > 0 || eRec.score > 0 ? `${fmtNum(eRec.score)} 分` : '—';
        } else {
            const current = LEVELS[levelIndex];
            const rec = settings.records[levelIndex];
            $('mission-title').textContent = `${String(levelIndex + 1).padStart(2, '0')} / ${current.name}`;
            $('mission-tip').textContent = current.tip;
            $('best-label').textContent = '最佳時間';
            $('best-time').textContent = rec?.best != null ? `${rec.best.toFixed(1)} 秒` : '—';
            $('best-score').textContent = rec?.cleared ? `${fmtNum(rec.score)} 分` : '—';
        }
    }

    function syncPhase() {
        const p = game.progress;
        const next = endless ? game.zone : p >= 0.85 ? 3 : p >= 0.6 ? 2 : p >= 0.3 ? 1 : 0;
        if (next > phase) {
            phase = next;
            music.phase?.(phase);
        }
    }

    function hud() {
        machine.dataset.state = game.state;
        if (game.state === 'running') syncPhase();
        let pct;
        if (endless) {
            const target = Math.max(200, settings.endless?.best || 0);
            pct = Math.min(100, Math.round((game.height / target) * 100));
            $('height').textContent = `${game.height}m`;
        } else {
            pct = Math.round(game.progress * 100);
            $('height').textContent = pct + '%';
        }
        $('progress-fill').style.width = pct + '%';
        $('progress').setAttribute?.('aria-valuenow', String(pct));

        const hp = Math.max(0, game.player.hp);
        $('hp').textContent = '♥'.repeat(hp) + '♡'.repeat(Math.max(0, MAX_HP - hp));
        $('hp').setAttribute?.('aria-label', `生命 ${hp} / ${MAX_HP}`);

        const filmCount = game.films.length;
        if (endless) {
            $('films').textContent = String(filmCount);
            $('films').setAttribute?.('aria-label', `底片 ${filmCount} 張`);
        } else {
            const filmTotal = game.level.films?.length || 3;
            $('films').textContent = `${filmCount}/${filmTotal}`;
            $('films').setAttribute?.('aria-label', `底片 ${filmCount} / ${filmTotal}`);
        }

        const comboEl = $('combo');
        if (game.combo >= 2) {
            comboEl.textContent = `×${game.combo}`;
            comboEl.setAttribute?.('aria-label', `連擊 ${game.combo}`);
            comboEl.hidden = false;
        } else {
            comboEl.textContent = '';
            comboEl.hidden = true;
        }

        $('time').textContent = formatClock(game.time);

        const running = game.state === 'running';
        $('pulse').disabled = !running;
        $('left').disabled = !running;
        $('right').disabled = !running;
        const pauseBtn = $('pause');
        pauseBtn.disabled = !['running', 'paused'].includes(game.state);
        pauseBtn.textContent = game.state === 'paused' ? '▶' : '⏸';
        pauseBtn.setAttribute?.('aria-label', game.state === 'paused' ? '繼續登樓 (P)' : '暫停遊戲 (P)');
        pauseBtn.setAttribute?.('title', game.state === 'paused' ? '繼續 (P)' : '暫停 (P)');
    }

    // Switch to an unlocked stage (ready screen), abandoning any running attempt immediately without confirmation.
    function selectLevel(index) {
        if (!Number.isInteger(index) || index < 0 || index >= settings.unlocked || index >= LEVELS.length) return false;
        closeSkyline({ restoreFocus: false });
        cancelResultDelay();
        hideZoneBanner();
        pausedByDrawer = false;
        music.pause();
        clearInput();
        prev = 0;
        endless = false;
        settings.mode = 'stage';
        levelIndex = index;
        settings.selected = index;
        game = newGame();
        renderer.reset();
        closeDrawer({ resume: false });
        save();
        levelMenu();
        showReadyOverlay();
        hud();
        showChrome();
        canvas.focus({ preventScroll: true });
        dirty = true;
        return true;
    }

    function selectEndless() {
        if (!StorageAPI?.endlessOpen?.(settings)) return false;
        closeSkyline({ restoreFocus: false });
        cancelResultDelay();
        hideZoneBanner();
        pausedByDrawer = false;
        music.pause();
        clearInput();
        prev = 0;
        endless = true;
        settings.mode = 'endless';
        game = newGame();
        renderer.reset();
        closeDrawer({ resume: false });
        save();
        levelMenu();
        showReadyOverlay();
        hud();
        showChrome();
        canvas.focus({ preventScroll: true });
        dirty = true;
        return true;
    }

    function start() {
        if (!['ready', 'paused', 'cleared', 'lost'].includes(game.state)) return;
        closeSkyline({ restoreFocus: false });
        cancelResultDelay();
        pausedByDrawer = false;
        closeDrawer({ resume: false });
        wake();
        clearInput();
        prev = 0;
        if (game.state === 'paused') {
            game.resume();
            music.resume();
        } else {
            hideZoneBanner();
            if (game.state === 'cleared') {
                if (!endless && levelIndex < LEVELS.length - 1) {
                    levelIndex++;
                    settings.selected = levelIndex;
                    save();
                    levelMenu();
                }
                game = newGame();
                renderer.reset();
            } else if (game.state === 'lost') {
                game = newGame();
                renderer.reset();
            }
            game.start();
            music.start(endless ? AfterglowScore.ENDLESS_LEVEL : levelIndex + 1);
        }
        $('overlay').hidden = true;
        hud();
        showChrome();
        syncAudioUi();
        canvas.focus({ preventScroll: true });
        dirty = true;
    }

    function pause(silent = false) {
        const quiet = silent === true;
        if (game.state === 'running') {
            game.pause();
            music.pause();
            clearInput();
            if (!quiet) {
                pausedByDrawer = false;
                showOverlay(
                    'LIGHTS ON HOLD',
                    '餘光，等你回來。',
                    '日出與燈管都已暫停。準備好後繼續往上攀登。',
                    '繼續登樓 →',
                    hintText('pause'),
                    { retryLabel: '重新開始', showRetry: true }
                );
            }
            hud();
            showChrome();
        } else if (game.state === 'paused') {
            start();
        }
        dirty = true;
    }

    // Retry replays the current level (or a fresh endless seed) immediately and cancels any pending result delay.
    function retry() {
        closeSkyline({ restoreFocus: false });
        cancelResultDelay();
        hideZoneBanner();
        pausedByDrawer = false;
        closeDrawer({ resume: false });
        music.pause();
        clearInput();
        prev = 0;
        game = newGame();
        renderer.reset();
        start();
    }

    const soundMap = {
        start: 'start',
        pause: 'pause',
        resume: 'resume',
        pulse: 'confirm',
        light: 'breakoutSwitch',
        unlight: 'wrap',
        film: 'starPickup',
        empty: 'cogDenied',
        land: 'bubbleBounce',
        landArrow: 'bubbleLaunch',
        perfect: 'food',
        zone: 'speed',
        bump: 'cogHurt',
        hurt: 'cogHurt',
        cleared: 'win',
        lost: 'lose',
    };

    function playSfx(name) {
        if (!document.hidden && name) {
            try { sound.play(name); } catch {}
        }
    }

    function handleEvents() {
        let litSoundPlayed = false;
        for (const ev of game.drain()) {
            dirty = true;
            renderer.event?.(ev, game);
            if (ev.type === 'light') {
                if (!litSoundPlayed) {
                    litSoundPlayed = true;
                    playSfx(soundMap.light);
                }
            } else if (ev.type === 'land') {
                trail.push([ev.x, ev.y, Boolean(ev.perfect)]);
                playSfx(ev.kind === 'arrow' ? soundMap.landArrow : soundMap.land);
                if (ev.perfect) playSfx(soundMap.perfect);
            } else if (ev.type !== 'moth' && soundMap[ev.type]) {
                playSfx(soundMap[ev.type]);
            }

            if (ev.type === 'film') {
                $('live').textContent = endless ? `日出推遠，已收集底片 ${ev.count} 張` : `收集底片 ${ev.count} / 3`;
            } else if (ev.type === 'zone') {
                syncPhase();
                showZoneBanner(ev.name, ev.tip);
            } else if (ev.type === 'cleared') {
                hideZoneBanner();
                music.pause();
                clearInput();
                // Compare against existing records BEFORE saving (Section 6.2)
                const prevRec = settings.records[levelIndex];
                const hadRecord = Boolean(prevRec?.cleared);
                const clearMeta = {
                    time: game.time,
                    score: game.score,
                    maxCombo: game.maxCombo,
                    perfects: game.perfects,
                    landings: game.landings,
                    precise: Boolean(ev.precise),
                    allFilms: (game.level.films?.length || 0) > 0 && game.films.length === game.level.films.length,
                    stars: game.stars,
                    newBest: hadRecord && (prevRec.best === null || game.time < prevRec.best),
                    newScore: hadRecord && game.score > prevRec.score,
                    newCombo: hadRecord && game.maxCombo > prevRec.combo && game.maxCombo > 0,
                };
                // Save immediately upon receiving cleared event (do not wait 700ms!)
                const endlessWasOpen = Boolean(StorageAPI?.endlessOpen?.(settings));
                StorageAPI?.complete?.(settings, levelIndex, game);
                clearMeta.endlessOpened = !endlessWasOpen && Boolean(StorageAPI?.endlessOpen?.(settings));
                save();
                levelMenu();
                $('drawer-resume').textContent = levelIndex < LEVELS.length - 1 ? '下一關' : '再爬一次';
                scheduleResult('cleared', '', clearMeta);
                hud();
                showChrome();
            } else if (ev.type === 'lost') {
                hideZoneBanner();
                music.pause();
                clearInput();
                if (endless) {
                    const prevBest = settings.endless?.best || 0;
                    const isNewRecord = Boolean(StorageAPI?.finish?.(settings, game));
                    save();
                    levelMenu();
                    const note = isNewRecord
                        ? '新紀錄！'
                        : game.height === prevBest && prevBest > 0
                            ? '追平最佳紀錄。'
                            : prevBest > game.height
                                ? `最佳 ${fmtNum(prevBest)} 公尺，還差 ${fmtNum(prevBest - game.height)} 公尺。`
                                : '';
                    const endlessMeta = {
                        height: game.height,
                        zoneName: ZONES[game.zone]?.name || game.level.zone,
                        score: game.score,
                        maxCombo: game.maxCombo,
                        films: game.films.length,
                        note,
                    };
                    $('drawer-resume').textContent = '再爬一次';
                    scheduleResult('endlessLost', ev.reason, endlessMeta);
                } else {
                    $('drawer-resume').textContent = '免費重試';
                    scheduleResult('lost', ev.reason);
                }
                hud();
                showChrome();
            }
        }
    }

    // Button listeners
    $('start').addEventListener('click', start);
    $('endless-card').addEventListener('click', selectEndless);
    $('drawer-resume').addEventListener('click', start);
    $('pause').addEventListener('click', () => pause());
    $('retry').addEventListener('click', retry);
    $('retry-quick').addEventListener('click', retry);
    $('overlay-retry').addEventListener('click', retry);
    $('overlay-menu').addEventListener('click', openDrawer);
    $('overlay-skyline').addEventListener('click', openSkyline);
    $('skyline-save').addEventListener('click', saveSkyline);
    $('skyline-close').addEventListener('click', () => closeSkyline());
    $('menu-toggle').addEventListener('click', toggleDrawer);
    $('edge-tab').addEventListener('click', openDrawer);
    $('drawer-close').addEventListener('click', () => closeDrawer());
    backdrop.addEventListener('click', () => closeDrawer());

    $('sound-toggle').addEventListener('click', () => { sfxMuted = !sfxMuted; syncAudioUi(); });
    $('sound-quick').addEventListener('click', () => $('sound-toggle').click?.());
    $('music-toggle').addEventListener('click', () => { musicMuted = !musicMuted; syncAudioUi(); });
    $('music-quick').addEventListener('click', () => $('music-toggle').click?.());

    // 滑鼠點過快捷鈕後把焦點還給畫布；鍵盤操作（detail 為 0）維持原焦點。
    for (const id of ['sound-quick', 'music-quick', 'fullscreen']) {
        $(id).addEventListener('click', event => {
            if (event?.detail > 0 && game.state === 'running') canvas.focus({ preventScroll: true });
        });
    }

    machine.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' || event.pointerType === '') showChrome(); });
    machine.addEventListener('pointerdown', showChrome);
    hudControls.addEventListener('pointerenter', showChrome);
    hudControls.addEventListener('pointerleave', showChrome);
    hudControls.addEventListener('focusin', showChrome);
    $('edge-tab').addEventListener('pointerenter', showChrome);

    // Touch controls: multi-touch safe (left thumb moves while right thumb taps/holds pulse)
    function bindDirButton(id, set, dir) {
        const el = $(id);
        el.addEventListener('pointerdown', event => {
            if (game.state !== 'running' || (event.button !== undefined && event.button > 0)) return;
            event.preventDefault();
            wake();
            set.add(event.pointerId);
            lastKeyDir = dir;
            el.setPointerCapture?.(event.pointerId);
            syncSteer();
        });
        const release = event => {
            if (set.delete(event.pointerId)) syncSteer();
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('lostpointercapture', release);
        el.addEventListener('contextmenu', event => event.preventDefault());
    }
    bindDirButton('left', leftPointers, -1);
    bindDirButton('right', rightPointers, 1);

    const pulseBtn = $('pulse');
    pulseBtn.addEventListener('pointerdown', event => {
        if (game.state !== 'running' || (event.button !== undefined && event.button > 0)) return;
        event.preventDefault();
        wake();
        const wasEmpty = pulsePointers.size === 0 && !keyPulse;
        pulsePointers.add(event.pointerId);
        pulseBtn.setPointerCapture?.(event.pointerId);
        if (wasEmpty) { game.press(); dirty = true; }
        syncPulseVisual();
    });
    const releasePulse = event => {
        if (!pulsePointers.delete(event.pointerId)) return;
        if (pulsePointers.size === 0 && !keyPulse) { game.release(); dirty = true; }
        syncPulseVisual();
    };
    pulseBtn.addEventListener('pointerup', releasePulse);
    pulseBtn.addEventListener('pointercancel', releasePulse);
    pulseBtn.addEventListener('lostpointercapture', releasePulse);
    pulseBtn.addEventListener('contextmenu', event => event.preventDefault());

    // Keyboard controls (Section 6.3 key matrix; skyline modal isolates all game keys)
    document.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (skylineOpen) {
            if (!event.repeat && event.code === 'Escape') {
                event.preventDefault();
                closeSkyline();
                return;
            }
            if (event.code === 'Tab') {
                event.preventDefault();
                const saveBtn = $('skyline-save');
                const closeBtn = $('skyline-close');
                if (document.activeElement === saveBtn) closeBtn.focus({ preventScroll: true });
                else saveBtn.focus({ preventScroll: true });
                return;
            }
            if (!['Enter', 'Space'].includes(event.code) || !event.target?.closest?.('button')) {
                event.preventDefault();
            }
            return;
        }
        if (event.target.matches?.('input,select,textarea,[contenteditable="true"]') || event.target.isContentEditable) {
            if (!event.repeat && event.code === 'Escape' && (closeDrawer() || exitFallbackFullscreen())) event.preventDefault();
            return;
        }
        if (['Space', 'Enter'].includes(event.code) && event.target.closest?.('button,a,summary')) return;
        if (!event.repeat && event.code === 'KeyM') { event.preventDefault(); toggleDrawer(); return; }
        if (!event.repeat && event.code === 'KeyF') { event.preventDefault(); toggleFullscreen(); return; }
        if (!event.repeat && event.code === 'Escape') {
            event.preventDefault();
            if (closeDrawer() || exitFallbackFullscreen()) return;
            pause();
            return;
        }
        if (drawerOpen) return;

        if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
            event.preventDefault();
            if (game.state === 'running') { wake(); keyLeft = true; lastKeyDir = -1; syncSteer(); }
            return;
        }
        if (event.code === 'ArrowRight' || event.code === 'KeyD') {
            event.preventDefault();
            if (game.state === 'running') { wake(); keyRight = true; lastKeyDir = 1; syncSteer(); }
            return;
        }
        if (event.code === 'Space') {
            event.preventDefault();
            if (!event.repeat) {
                if (game.state === 'running') {
                    wake();
                    keyPulse = true;
                    game.press();
                    syncPulseVisual();
                    dirty = true;
                } else if (game.state === 'ready') {
                    // Space starts from ready only; ignored on cleared/lost/paused.
                    start();
                }
            }
            return;
        }
        if (!event.repeat && event.code === 'KeyP') { event.preventDefault(); pause(); return; }
        if (!event.repeat && event.code === 'KeyR') { event.preventDefault(); retry(); return; }
        if (!event.repeat && event.code === 'Enter' && game.state !== 'running') { event.preventDefault(); start(); }
    });

    document.addEventListener('keyup', event => {
        if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
            if (keyLeft) { keyLeft = false; syncSteer(); }
        } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
            if (keyRight) { keyRight = false; syncSteer(); }
        } else if (event.code === 'Space') {
            if (keyPulse) {
                keyPulse = false;
                if (pulsePointers.size === 0) { game.release(); dirty = true; }
                syncPulseVisual();
            }
        }
    });

    // Blur / visibility / pagehide cleanup
    function onInterrupt() {
        clearInput();
        prev = 0;
        if (pausedByDrawer) {
            pausedByDrawer = false;
            if (game.state === 'paused' && $('overlay').hidden) {
                showOverlay(
                    'LIGHTS ON HOLD',
                    '餘光，等你回來。',
                    '日出與燈管都已暫停。準備好後繼續往上攀登。',
                    '繼續登樓 →',
                    hintText('pause'),
                    { retryLabel: '重新開始', showRetry: true }
                );
            }
        }
        if (game.state === 'running') pause();
    }
    window.addEventListener('blur', onInterrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) onInterrupt(); else prev = 0; });
    window.addEventListener('pagehide', () => { onInterrupt(); music.pause(); save(); });
    window.addEventListener('resize', () => { dirty = true; });

    // Reduced motion (persisted in AfterglowStorage; null follows system preference)
    $('motion').checked = reducedMotion;
    $('motion').addEventListener('change', () => {
        reducedMotion = Boolean($('motion').checked);
        settings.reducedMotion = reducedMotion;
        save();
        dirty = true;
    });
    motionQuery?.addEventListener?.('change', e => {
        systemMotion = Boolean(e.matches);
        if (settings.reducedMotion === null) {
            reducedMotion = systemMotion;
            $('motion').checked = reducedMotion;
            dirty = true;
        }
    });

    function displayTheme() {
        const isLight = document.documentElement.dataset.theme === 'light';
        $('theme').setAttribute?.('aria-pressed', String(isLight));
        $('theme').textContent = isLight ? '☀ 淺色主題' : '◐ 深色主題';
        const meta = document.querySelector?.('meta[name="theme-color"]');
        if (meta && meta !== machine) meta.setAttribute?.('content', isLight ? '#dce8f3' : '#060b18');
        renderer.setTheme?.(isLight ? 'light' : 'dark');
        dirty = true;
    }
    try { document.documentElement.dataset.theme = local?.getItem('casharcade-theme') === 'light' ? 'light' : 'dark'; } catch {}
    if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = 'dark';
    $('theme').addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = next;
        try { local?.setItem('casharcade-theme', next); } catch { $('notice').textContent = '無法儲存主題偏好；本頁仍可正常遊玩。'; }
        displayTheme();
    });

    // Fullscreen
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

    // Main loop (700ms result delay + hitStop timeScale)
    function frame(now) {
        const dt = prev ? Math.max(0, Math.min(0.05, (now - prev) / 1000)) : 0;
        prev = now;
        const simDt = dt * (renderer.timeScale?.() ?? 1);
        game.update(simDt);
        handleEvents();
        if (game.state === 'running' && zoneTimer > 0) {
            zoneTimer -= simDt;
            if (zoneTimer <= 0) hideZoneBanner();
        }
        if (pendingResult) {
            pendingResult.wait -= dt;
            if (pendingResult.wait <= 0) presentResult(pendingResult);
        }
        if (skylineOpen && skylinePainter && !skylinePainter.done) {
            const elapsed = Math.max(0, (clockNow() - skylineStartMs) / 1000);
            skylinePainter.draw(Math.min(1, elapsed / SKYLINE_REVEAL_SEC));
        }
        if (dirty || game.state === 'running' || renderer.busy || Boolean(pendingResult)) {
            const theme = document.documentElement.dataset.theme || 'dark';
            renderer.render(game, { theme, reducedMotion, dt });
            globalThis.CashArcadeNeon?.apply(canvas, { theme, ...GLOW });
            dirty = false;
        }
        if (game.state === 'running' && now - lastHud >= 80) {
            hud();
            lastHud = now;
        }
        requestAnimationFrame(frame);
    }

    // Read-only diagnostics (AFTERGLOW_STAGE2 §6.7 & AFTERGLOW_STAGE3)
    globalThis.AfterglowApp = Object.freeze({
        snapshot() {
            return {
                state: game.state,
                reason: game.reason,
                mode: endless ? 'endless' : 'stage',
                endless,
                seed: endless ? game.level.seed : null,
                height: endless ? game.height : Math.round(game.progress * 100),
                zone: endless ? game.zone : null,
                phase,
                levelIndex,
                levelId: game.level.id,
                time: game.time,
                progress: game.progress,
                peakY: game.peakY,
                dawn: game.dawn,
                charge: game.charge,
                films: [...game.films],
                score: game.score,
                combo: game.combo,
                perfects: game.perfects,
                landings: game.landings,
                stars: game.stars,
                unlocked: settings.unlocked,
                player: { ...game.player },
                ring: game.ring ? { x: game.ring.x, y: game.ring.y, r: game.ring.r, full: game.ring.full } : null,
                litSigns: game.signs.filter(s => s.glow > 0).map(s => s.id),
                everLitCount: game.signs.filter(s => s.everLit).length,
            };
        },
    });

    displayTheme();
    syncAudioUi();
    fullscreenLabel();
    levelMenu();
    showReadyOverlay();
    hud();
    showChrome();
    requestAnimationFrame(frame);
})();
