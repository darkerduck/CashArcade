/* Sixfold: Game App controller (12-stage campaign + endless mode, storage, keyboard & relative drag, audio/music, PNG card & bouquet export, overlays, drawer). */
(() => {
    'use strict';

    const $ = id => document.getElementById(id);
    const { LEVELS, CHAPTERS } = SixfoldLevels;
    const { Game, MAX_HP } = SixfoldEngine;
    const EndlessAPI = globalThis.SixfoldEndless;
    const EndlessGame = EndlessAPI?.EndlessGame;
    const StorageAPI = globalThis.SixfoldStorage;
    const CoachAPI = globalThis.SixfoldCoach;
    const { Renderer, drawCard } = SixfoldRenderer;
    const BouquetAPI = globalThis.SixfoldBouquet;

    const machine = $('machine');
    const canvas = $('canvas');
    const drawer = $('game-drawer');
    const backdrop = $('drawer-backdrop');
    const hudControls = $('hud-controls');
    const setTimer = globalThis.setTimeout;
    const clearTimer = globalThis.clearTimeout;
    const CHROME_IDLE_MS = 2200;
    const CLEAR_DELAY_MS = 1200;
    const BLOOM_BANNER_SEC = 2.4;
    const COACH_DRIFT_FLOOR = CoachAPI?.DRIFT_FLOOR ?? 1.5;
    const DRAG_MAX_R = 288;
    const GLOW = { strength: 1.25, spread: 1.1, threshold: 0.56, gain: 1 };
    const GLOW_CLEARED = { ...GLOW, strength: 0.8 };
    const SAVE_FAIL_MSG = '這個瀏覽器不能存檔，關掉頁面後紀錄會消失。';
    const CARD_FAIL_MSG = '這個瀏覽器存不了圖片，請改用截圖。';

    let local = null;
    let reducedMotion = false;
    let motionQuery = null;
    let coarsePointer = false;
    try { local = localStorage; } catch {}
    try {
        motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
        reducedMotion = Boolean(motionQuery.matches);
    } catch {}
    try { coarsePointer = Boolean(matchMedia('(pointer: coarse)').matches); } catch {}

    const store = StorageAPI?.create
        ? StorageAPI.create(local)
        : {
            load: () => ({
                version: 1,
                selected: 0,
                mode: 'stage',
                records: LEVELS.map(() => ({ cleared: false, safe: false, full: false, best: null, score: 0 })),
                endless: { flowers: 0, score: 0, runs: 0 },
            }),
            save: () => false,
            available: false,
        };
    const save = store.load();
    const unlockedCount = () => (StorageAPI?.unlocked ? StorageAPI.unlocked(save) : LEVELS.length);
    const endlessOpen = () => Boolean(StorageAPI?.endlessOpen?.(save));
    const clearedCount = () => save.records.filter(r => r.cleared).length;
    const starsOf = rec => (StorageAPI?.starsOf ? StorageAPI.starsOf(rec) : 0);
    const totalStarsCount = () => (StorageAPI?.totalStars ? StorageAPI.totalStars(save) : 0);

    let levelIndex = Number.isInteger(save.selected) && save.selected >= 0 && save.selected < LEVELS.length
        ? save.selected : 0;
    let endless = save.mode === 'endless' && endlessOpen() && Boolean(EndlessGame);
    let lastSeed = 0;

    function nextSeed() {
        let s = 0;
        try {
            if (globalThis.crypto?.getRandomValues) {
                const buf = new Uint32Array(1);
                globalThis.crypto.getRandomValues(buf);
                s = buf[0] >>> 0;
            }
        } catch {}
        if (!s) s = Math.floor(Math.random() * 0xffffffff) >>> 0;
        if (!s || s === lastSeed) s = ((lastSeed * 1664525 + 1013904223) >>> 0) || 1;
        lastSeed = s;
        return s;
    }

    function newGame() {
        return endless && EndlessGame ? new EndlessGame(nextSeed()) : new Game(LEVELS[levelIndex]);
    }

    const musicLevel = () => (endless ? (globalThis.SixfoldScore?.ENDLESS_LEVEL || 13) : levelIndex + 1);

    if (!store.available) {
        $('notice').textContent = SAVE_FAIL_MSG;
    }

    const silentAudio = { resume() {}, play() {}, musicOutput() { return null; } };
    const quietMusic = { start() {}, pause() {}, resume() {}, wake() {}, phase() {} };
    let sound = silentAudio;
    let music = quietMusic;
    let soundAvailable = true;
    let musicAvailable = true;
    let sfxMuted = false;
    let musicMuted = false;
    let musicPlaying = false;
    try {
        sfxMuted = local?.getItem('casharcade-sixfold-sound-muted') === '1';
        musicMuted = local?.getItem('casharcade-sixfold-music-muted') === '1';
    } catch {}

    try {
        sound = globalThis.CashArcadeAudio?.create({
            storageKey: 'casharcade-sixfold-sound-muted',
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
        const score = globalThis.SixfoldScore;
        if (!score || !globalThis.CashArcadeMusic) throw new Error('Music unavailable');
        music = globalThis.CashArcadeMusic.create({
            score,
            storagePrefix: 'casharcade-sixfold-music',
            toggleButton: $('music-toggle'),
            volumeInput: $('music-volume'),
            volumeLabel: $('music-volume-value'),
            trackLabel: $('music-track'),
            audioOutput: sound.musicOutput,
            initialLevel: musicLevel(),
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

    let game = newGame();
    const renderer = new Renderer(canvas);
    let prev = 0;
    let dirty = true;
    let lastHud = 0;
    let phase = 0;
    let drawerOpen = false;
    let pausedByDrawer = false;
    let chromeTimer = null;
    let fallbackFullscreen = false;
    let resultTimer = null;
    let pendingClear = null;
    let bloomBannerTimer = 0;
    let coach = null;
    let coachForced = false;
    let lastCoachLiveKey = null;

    // Input state: keyboard directions + single-pointer relative drag
    const MOVE_KEYS = {
        ArrowLeft: [-1, 0], KeyA: [-1, 0],
        ArrowRight: [1, 0], KeyD: [1, 0],
        ArrowUp: [0, -1], KeyW: [0, -1],
        ArrowDown: [0, 1], KeyS: [0, 1],
    };
    const heldKeys = new Set();
    let drag = null;

    const fmtNum = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const starGlyphs = n => '★'.repeat(n) + '☆'.repeat(3 - n);

    function syncSteer() {
        let dx = 0;
        let dy = 0;
        for (const code of heldKeys) {
            const vec = MOVE_KEYS[code];
            if (vec) { dx += vec[0]; dy += vec[1]; }
        }
        game.setMove(Math.sign(dx), Math.sign(dy));
    }

    function clearInput() {
        heldKeys.clear();
        drag = null;
        game.release();
    }

    function wake() {
        try { sound.resume(); } catch {}
        try { music.wake(); } catch {}
    }

    function syncAudioUi() {
        if (soundAvailable) {
            $('sound-quick').setAttribute?.('aria-pressed', String(!sfxMuted));
            $('sound-quick').setAttribute?.('title', sfxMuted ? '開啟音效' : '靜音音效');
            $('sound-quick').setAttribute?.('aria-label', sfxMuted ? '開啟音效' : '靜音音效');
            $('sound-toggle').textContent = sfxMuted ? '♪ 音效：關' : '♪ 音效：開';
        }
        if (musicAvailable) {
            $('music-quick').setAttribute?.('aria-pressed', String(!musicMuted));
            $('music-quick').setAttribute?.('title', musicMuted ? '開啟背景音樂' : '靜音背景音樂');
            $('music-quick').setAttribute?.('aria-label', musicMuted ? '開啟背景音樂' : '靜音背景音樂');
            $('music-toggle').textContent = musicMuted ? '♫ 音樂：關' : '♫ 音樂：開';
        }
    }

    function syncMusicTrack() {
        if (!musicAvailable || musicPlaying || game.state !== 'ready') return;
        const trackEl = $('music-track');
        const currentText = trackEl.textContent || '';
        if (/無法播放|暫不可用|靜音/.test(currentText)) return;
        const profile = globalThis.SixfoldScore?.profile?.(musicLevel(), 0);
        if (!profile?.label) return;
        trackEl.textContent = `${profile.label} · 待命`;
    }

    function syncFromStore() {
        if (!StorageAPI?.merge || typeof store.load !== 'function') return;
        const latest = store.load();
        const merged = StorageAPI.merge(save, latest);
        save.records = merged.records;
        save.endless = merged.endless;
    }

    function persistSave() {
        const ok = store.save(save);
        if (!ok) {
            $('notice').textContent = SAVE_FAIL_MSG;
        } else if ($('notice').textContent === SAVE_FAIL_MSG) {
            $('notice').textContent = '';
        }
        return ok;
    }

    function showChrome() {
        machine.dataset.chrome = 'active';
        if (chromeTimer !== null && clearTimer) clearTimer(chromeTimer);
        chromeTimer = null;
        if (game.state === 'running' && !drawerOpen && setTimer) {
            chromeTimer = setTimer(() => {
                chromeTimer = null;
                if (game.state === 'running' && !drawerOpen) machine.dataset.chrome = 'idle';
            }, CHROME_IDLE_MS);
        }
    }

    function setBackgroundInert(flag) {
        const children = machine.children;
        if (!children) return;
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (child === drawer || child === backdrop || child.id === 'live') continue;
            if (child.tagName === 'H1' || child.classList?.contains('stage-ambient')) continue;
            child.inert = flag;
        }
    }

    function cancelResultDelay() {
        if (resultTimer !== null && clearTimer) {
            clearTimer(resultTimer);
            resultTimer = null;
        }
        pendingClear = null;
    }

    function showBloomBanner(text) {
        const el = $('bloom-banner');
        el.textContent = text;
        el.hidden = false;
        bloomBannerTimer = BLOOM_BANNER_SEC;
        $('live').textContent = text;
    }

    function hideBloomBanner() {
        const el = $('bloom-banner');
        el.textContent = '';
        el.hidden = true;
        bloomBannerTimer = 0;
    }

    function shouldUseCoach() {
        return Boolean(CoachAPI?.create) && !endless && levelIndex === 0 && (!save.records[0]?.cleared || coachForced);
    }

    function currentCoachView() {
        if (!coach || game.state !== 'running' || drawerOpen) return null;
        return coach.view(game, { coarse: coarsePointer, reducedMotion });
    }

    function syncCoachUi() {
        const view = currentCoachView();
        const el = $('coach');
        const bloomStat = $('bloom-stat');
        if (!view || !view.visible) {
            el.hidden = true;
            el.dataset.done = 'false';
            bloomStat.dataset.coach = 'false';
            return null;
        }
        el.hidden = false;
        el.dataset.done = String(Boolean(view.done));
        $('coach-tag').textContent = view.tag;
        $('coach-text').textContent = view.text;
        bloomStat.dataset.coach = String(Boolean(view.bloomHighlight));
        const liveKey = view.liveKey || view.step;
        if (liveKey !== lastCoachLiveKey) {
            lastCoachLiveKey = liveKey;
            $('live').textContent = view.liveText;
        }
        return view;
    }

    function clearCoach() {
        coach = null;
        lastCoachLiveKey = null;
        syncCoachUi();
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

    function formatClock(sec) {
        const m = Math.floor(sec / 60);
        const s = sec - m * 60;
        return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
    }

    function stageKicker(idx) {
        const lvl = LEVELS[idx];
        const chap = CHAPTERS[lvl.chapter] || `${lvl.mirrors} 面鏡`;
        return `${chap} · ${String(lvl.id).padStart(2, '0')} / ${String(LEVELS.length).padStart(2, '0')}`;
    }

    function hintText(kind) {
        if (coarsePointer) {
            if (kind === 'pause') return '點擊繼續';
            if (kind === 'lost') return '點擊再試一次';
            return '在畫面任意處拖曳移動';
        }
        if (kind === 'pause') return 'Enter / Space / P 繼續 · R 重試';
        if (kind === 'lost') return '按 Enter / Space / R 再試一次';
        return '方向鍵 / WASD 或拖曳移動 · P 暫停 · R 重試';
    }

    function renderResultStars(meta) {
        const host = $('result-stars');
        clearChildren(host);
        if (!meta) {
            host.hidden = true;
            return;
        }
        const items = [
            ['過關', true],
            ['無傷', Boolean(meta.safe)],
            [`滿格 ${meta.fullBlasts}/${meta.starGoal}`, Boolean(meta.full)],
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

    // Explicitly reset every overlay slot on every state transition.
    function showOverlay(kicker, title, message, button, hint = hintText('ready'), options = {}) {
        const overlay = $('overlay');
        overlay.hidden = false;
        overlay.dataset.state = options.overlayState || game.state;
        $('overlay-kicker').textContent = kicker;
        $('title').textContent = title;
        $('message').textContent = message;
        $('start').textContent = button;
        $('overlay-hint').textContent = hint;

        renderResultStars(options.starsMeta || null);

        const noteEl = $('result-note');
        if (options.note) {
            noteEl.textContent = options.note;
            noteEl.hidden = false;
        } else {
            noteEl.textContent = '';
            noteEl.hidden = true;
        }

        const retryBtn = $('overlay-retry');
        retryBtn.hidden = !options.showRetry;
        if (options.retryLabel) retryBtn.textContent = options.retryLabel;

        const saveBtn = $('overlay-save');
        saveBtn.hidden = !options.showSave;
        saveBtn.textContent = options.saveLabel || '保存花窗';

        $('overlay-coach').hidden = !options.showCoach;

        $('drawer-resume').textContent = button.replace(/\s*→\s*$/, '');
        $('live').textContent = `${title}。${message}`;
    }

    function showReadyOverlay() {
        if (endless) {
            showOverlay(
                'ENDLESS · 無盡萬花',
                EndlessAPI?.NAME || '無盡萬花',
                game.level.tip,
                '開始 →',
                hintText('ready'),
                { showRetry: false, showSave: false }
            );
            return;
        }
        const lvl = LEVELS[levelIndex];
        showOverlay(
            stageKicker(levelIndex),
            lvl.name,
            lvl.tip,
            '開始 →',
            hintText('ready'),
            {
                showRetry: false,
                showSave: false,
                showCoach: levelIndex === 0 && Boolean(save.records[0]?.cleared),
            }
        );
    }

    function showPausedOverlay() {
        showOverlay(
            endless ? `無盡萬花 · 第 ${(game.index || 0) + 1} 朵` : stageKicker(levelIndex),
            '鏡面靜止',
            '準備好了就繼續。',
            '繼續',
            hintText('pause'),
            { showRetry: true, retryLabel: '重新開始', showSave: false }
        );
    }

    function clearedNote(meta) {
        if (meta.savedOk === false) return SAVE_FAIL_MSG;
        if (meta.news?.best && meta.news?.score) return '新紀錄：最短時間、最高分';
        if (meta.news?.best) return '新紀錄：最短時間';
        if (meta.news?.score) return '新紀錄：最高分';
        if (!meta.full) return '存滿 12 格再合體，就算一次滿格引爆。';
        return '';
    }

    function presentCleared(meta) {
        cancelResultDelay();
        if (game.state !== 'cleared') return;
        const isLast = levelIndex >= LEVELS.length - 1;
        const timeText = (meta?.time ?? game.time).toFixed(1);
        const scoreVal = meta?.score ?? game.score;
        const hitsVal = meta?.hits ?? game.hits;
        const title = meta?.allTwelveFirst ? '十二朵都開了' : '花開了';
        showOverlay(
            stageKicker(levelIndex),
            title,
            `${timeText} 秒，${scoreVal} 分，受傷 ${hitsVal} 次。`,
            isLast ? '再開一朵' : '下一關 →',
            '',
            {
                starsMeta: {
                    safe: Boolean(meta?.safe ?? game.safe),
                    full: Boolean(meta?.full ?? game.full),
                    fullBlasts: meta?.fullBlasts ?? game.fullBlasts,
                    starGoal: game.level.star,
                },
                note: clearedNote(meta || { savedOk: true, news: null, full: game.full }),
                showRetry: !isLast,
                retryLabel: '再開一朵',
                showSave: true,
            }
        );
        hud();
        showChrome();
    }

    function scheduleCleared(meta) {
        cancelResultDelay();
        pendingClear = { meta, wait: CLEAR_DELAY_MS / 1000 };
        if (setTimer) {
            resultTimer = setTimer(() => {
                resultTimer = null;
                if (pendingClear) presentCleared(pendingClear.meta);
            }, CLEAR_DELAY_MS);
        }
    }

    function endlessNote(meta) {
        if (meta?.savedOk === false) return SAVE_FAIL_MSG;
        if (meta?.news?.flowers && meta?.news?.score) return '新紀錄：最多朵、最高分';
        if (meta?.news?.flowers) return '新紀錄：最多朵';
        if (meta?.news?.score) return '新紀錄：最高分';
        const best = save.endless?.flowers || 0;
        const count = game.count || 0;
        if (best > count) return `最多 ${best} 朵，還差 ${best - count} 朵。`;
        return '';
    }

    function showEndlessResult(copyIndex, meta) {
        const kicker = copyIndex === 0 ? '無盡萬花 · 本人撞上雜訊' : '無盡萬花 · 分身撞上雜訊';
        const count = game.count || 0;
        const title = count > 0 ? `開了 ${count} 朵花` : '第一朵還沒開完';
        const message = `${game.time.toFixed(1)} 秒，${fmtNum(game.score)} 分。`;
        showOverlay(
            kicker,
            title,
            message,
            '再開一局 →',
            '',
            {
                overlayState: 'cleared',
                starsMeta: null,
                note: endlessNote(meta),
                showRetry: false,
                showSave: true,
                saveLabel: '保存萬花圖',
            }
        );
    }

    function showLostOverlay(copyIndex) {
        const pct = Math.round(game.progress * 100);
        const message = copyIndex === 0
            ? `本人撞上了雜訊，花開了 ${pct}%。`
            : `是分身撞上了雜訊，花開了 ${pct}%。留意身邊的虛線殘影。`;
        showOverlay(
            stageKicker(levelIndex),
            '光散了',
            message,
            '再試一次',
            hintText('lost'),
            { showRetry: false, showSave: false }
        );
    }

    function levelMenu() {
        const openLimit = unlockedCount();
        const openEndless = endlessOpen();
        const eCard = $('endless-card');
        const eRec = save.endless || { flowers: 0, score: 0, runs: 0 };
        eCard.disabled = !openEndless;
        eCard.setAttribute?.('aria-pressed', String(openEndless && endless));
        if (!openEndless) {
            const need = Math.max(1, (StorageAPI?.ENDLESS_UNLOCK || 4) - clearedCount());
            eCard.textContent = `無盡萬花 · 再過 ${need} 關開放`;
        } else if (eRec.runs > 0) {
            eCard.textContent = `無盡萬花 · 最多 ${eRec.flowers} 朵 · 最高 ${fmtNum(eRec.score)} 分`;
        } else {
            eCard.textContent = '無盡萬花 · 一朵接一朵，直到光散';
        }

        const container = $('levels');
        clearChildren(container);

        for (let chap = 0; chap < CHAPTERS.length; chap++) {
            const group = document.createElement?.('div');
            if (!group) continue;
            group.className = 'chapter-group';
            const heading = document.createElement('p');
            heading.className = 'chapter-title';
            heading.textContent = CHAPTERS[chap];
            const grid = document.createElement('div');
            grid.className = 'chapter-grid';

            for (let idx = 0; idx < LEVELS.length; idx++) {
                const lvl = LEVELS[idx];
                if (lvl.chapter !== chap) continue;
                const locked = idx >= openLimit;
                const rec = save.records[idx];
                const stars = starsOf(rec);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'level-button';
                btn.disabled = locked;
                btn.dataset.levelIndex = String(idx);
                btn.setAttribute?.('aria-pressed', String(!endless && !locked && idx === levelIndex));
                btn.setAttribute?.(
                    'aria-label',
                    locked
                        ? `第 ${lvl.id} 關 ${lvl.name}，尚未開放`
                        : `第 ${lvl.id} 關 ${lvl.name}，${CHAPTERS[chap]}，${stars} 顆星`
                );

                const numEl = document.createElement('span');
                numEl.className = 'lvl-num';
                numEl.textContent = String(lvl.id).padStart(2, '0');
                const nameEl = document.createElement('span');
                nameEl.className = 'lvl-name';
                nameEl.textContent = lvl.name;
                const subEl = document.createElement('small');
                subEl.textContent = locked ? '鎖定' : starGlyphs(stars);
                appendChild(btn, numEl);
                appendChild(btn, nameEl);
                appendChild(btn, subEl);
                btn.addEventListener?.('click', () => {
                    if (idx >= unlockedCount()) return;
                    selectLevel(idx);
                });
                appendChild(grid, btn);
            }

            appendChild(group, heading);
            appendChild(group, grid);
            appendChild(container, group);
        }

        $('total-stars').textContent = `${totalStarsCount()} / ${LEVELS.length * 3} ★`;

        const recEl = $('mission-record');
        if (endless) {
            $('mission-title').textContent = EndlessAPI?.NAME || '無盡萬花';
            $('mission-tip').textContent = '開滿一朵就換下一朵。生命不會補滿，撐越久開越多。';
            if (eRec.runs > 0) {
                recEl.textContent = `最多 ${eRec.flowers} 朵 · 最高 ${fmtNum(eRec.score)} 分`;
                recEl.hidden = false;
            } else {
                recEl.textContent = '';
                recEl.hidden = true;
            }
            $('mission-stars').textContent = '結束後把開過的花排成萬花圖，可保存成 1200×1200 圖片。';
            return;
        }

        const current = LEVELS[levelIndex];
        const rec = save.records[levelIndex];
        $('mission-title').textContent = `${String(current.id).padStart(2, '0')} / ${current.name}`;
        $('mission-tip').textContent = current.tip;

        if (rec?.cleared) {
            const parts = [];
            if (rec.best !== null) parts.push(`最短 ${rec.best.toFixed(1)} 秒`);
            parts.push(`最高 ${fmtNum(rec.score)} 分`);
            recEl.textContent = parts.join(' · ');
            recEl.hidden = false;
        } else {
            recEl.textContent = '';
            recEl.hidden = true;
        }

        $('mission-stars').textContent = `三顆星：過關、全程無傷、滿格引爆 ${current.star} 次`;
    }

    function syncPhase() {
        const next = endless
            ? Math.max(0, Math.min(3, Math.floor(Number(game.phase) || 0)))
            : (game.progress >= 0.75 ? 3 : game.progress >= 0.45 ? 2 : game.progress >= 0.2 ? 1 : 0);
        if (next > phase) {
            phase = next;
            music.phase?.(phase);
        }
    }

    function hud() {
        machine.dataset.state = game.state;
        machine.dataset.mode = endless ? 'endless' : 'stage';
        if (game.state === 'running') syncPhase();
        const pct = Math.round(game.progress * 100);
        $('bloom').textContent = `${pct}%`;

        const hp = Math.max(0, game.hp);
        if (endless) {
            $('hp-stat').dataset.safe = 'false';
            $('hp-label').textContent = 'LIFE';
            $('hp').textContent = '♥'.repeat(hp) + '♡'.repeat(Math.max(0, MAX_HP - hp));
            $('hp').setAttribute?.('aria-label', `生命 ${hp} / ${MAX_HP}`);

            const flowerNum = (game.index || 0) + 1;
            $('full-stat').dataset.done = 'false';
            $('full-label').textContent = '花';
            $('full').textContent = String(flowerNum);
            $('full').setAttribute?.('aria-label', `第 ${flowerNum} 朵`);
        } else {
            const safe = game.safe;
            $('hp-stat').dataset.safe = String(safe);
            $('hp-label').textContent = safe ? '無傷' : 'LIFE';
            $('hp').textContent = '♥'.repeat(hp) + '♡'.repeat(Math.max(0, MAX_HP - hp));
            $('hp').setAttribute?.('aria-label', safe ? `生命 ${hp} / ${MAX_HP}，無傷` : `生命 ${hp} / ${MAX_HP}`);

            const fullDone = game.full;
            const fullGoal = game.level.star;
            $('full-stat').dataset.done = String(fullDone);
            $('full-label').textContent = 'FULL';
            $('full').textContent = fullDone ? `★${game.fullBlasts}/${fullGoal}` : `${game.fullBlasts}/${fullGoal}`;
            $('full').setAttribute?.('aria-label', `滿格引爆 ${game.fullBlasts} / ${fullGoal} 次`);
        }

        $('score').textContent = String(game.score);
        $('time').textContent = formatClock(game.time);

        const pauseBtn = $('pause');
        pauseBtn.disabled = !['running', 'paused'].includes(game.state);
        pauseBtn.textContent = game.state === 'paused' ? '▶' : '⏸';
        pauseBtn.setAttribute?.('aria-label', game.state === 'paused' ? '繼續遊戲 (P)' : '暫停遊戲 (P)');
        pauseBtn.setAttribute?.('title', game.state === 'paused' ? '繼續 (P)' : '暫停 (P)');
    }

    function openDrawer() {
        if (drawerOpen) return;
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
        syncCoachUi();
        showChrome();
        $('drawer-close').focus({ preventScroll: true });
    }

    function closeDrawer({ resume: shouldTryResume = true } = {}) {
        if (!drawerOpen) {
            setBackgroundInert(false);
            drawer.inert = true;
            return false;
        }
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
                showPausedOverlay();
            }
            canvas.focus({ preventScroll: true });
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

    function selectLevel(index) {
        if (!Number.isInteger(index) || index < 0 || index >= LEVELS.length || index >= unlockedCount()) return false;
        cancelResultDelay();
        hideBloomBanner();
        coachForced = false;
        clearCoach();
        pausedByDrawer = false;
        music.pause();
        musicPlaying = false;
        clearInput();
        prev = 0;
        phase = 0;
        endless = false;
        levelIndex = index;
        save.selected = index;
        save.mode = 'stage';
        persistSave();
        game = newGame();
        renderer.reset();
        closeDrawer({ resume: false });
        levelMenu();
        syncMusicTrack();
        showReadyOverlay();
        hud();
        showChrome();
        canvas.focus({ preventScroll: true });
        dirty = true;
        return true;
    }

    function selectEndless() {
        if (!endlessOpen() || !EndlessGame) return false;
        cancelResultDelay();
        hideBloomBanner();
        coachForced = false;
        clearCoach();
        pausedByDrawer = false;
        music.pause();
        musicPlaying = false;
        clearInput();
        prev = 0;
        phase = 0;
        endless = true;
        save.mode = 'endless';
        persistSave();
        game = newGame();
        renderer.reset();
        closeDrawer({ resume: false });
        levelMenu();
        syncMusicTrack();
        showReadyOverlay();
        hud();
        showChrome();
        canvas.focus({ preventScroll: true });
        dirty = true;
        return true;
    }

    function start() {
        if (!['ready', 'paused', 'cleared', 'lost'].includes(game.state)) return;
        cancelResultDelay();
        pausedByDrawer = false;
        closeDrawer({ resume: false });

        // Cleared on Stages 1..11: advance to next stage's ready screen so the player reads its tip.
        if (!endless && game.state === 'cleared' && levelIndex < LEVELS.length - 1) {
            selectLevel(levelIndex + 1);
            return;
        }

        wake();
        clearInput();
        prev = 0;
        if (game.state === 'paused') {
            game.resume();
            music.resume();
            musicPlaying = true;
        } else {
            hideBloomBanner();
            phase = 0;
            if (game.state === 'cleared' || game.state === 'lost') {
                game = newGame();
                renderer.reset();
            }
            coach = shouldUseCoach() ? CoachAPI.create(game) : null;
            lastCoachLiveKey = null;
            game.start();
            music.start(musicLevel());
            musicPlaying = true;
        }
        $('overlay').hidden = true;
        const events = handleEvents();
        if (coach && game.state === 'running') {
            coach.update(game, events, 0);
            if (coach.finished) coach = null;
        }
        syncCoachUi();
        hud();
        showChrome();
        syncAudioUi();
        canvas.focus({ preventScroll: true });
        dirty = true;
    }

    function startWithCoach() {
        if (endless || levelIndex !== 0 || game.state !== 'ready') return;
        coachForced = true;
        start();
    }

    function pause(silent = false) {
        const quiet = silent === true;
        if (game.state === 'running') {
            game.pause();
            music.pause();
            musicPlaying = false;
            clearInput();
            handleEvents();
            if (!quiet) {
                pausedByDrawer = false;
                showPausedOverlay();
            }
            syncCoachUi();
            hud();
            showChrome();
        } else if (game.state === 'paused') {
            start();
        }
        dirty = true;
    }

    function retry() {
        cancelResultDelay();
        hideBloomBanner();
        clearCoach();
        pausedByDrawer = false;
        closeDrawer({ resume: false });
        music.pause();
        musicPlaying = false;
        clearInput();
        prev = 0;
        phase = 0;
        game = newGame();
        renderer.reset();
        start();
    }

    function saveCard() {
        const btn = $('overlay-save');
        const noteEl = $('result-note');
        const targetGame = game;
        const targetState = game.state;
        const isStillSameResult = () => (
            game === targetGame
            && game.state === targetState
            && !$('overlay').hidden
            && $('overlay').dataset.state === 'cleared'
            && !btn.hidden
        );
        const showCardError = () => {
            if (!isStillSameResult()) return;
            noteEl.textContent = CARD_FAIL_MSG;
            noteEl.hidden = false;
        };
        try {
            const out = document.createElement?.('canvas');
            const createUrl = globalThis.URL?.createObjectURL;
            const revokeUrl = globalThis.URL?.revokeObjectURL;
            const isEndlessCard = Boolean(targetGame.level?.endless);
            const drawFn = isEndlessCard ? BouquetAPI?.drawBouquetCard : drawCard;
            const fileName = isEndlessCard
                ? `sixfold-endless-${Math.max(0, Math.floor(Number(targetGame.count) || 0))}.png`
                : `sixfold-${String(targetGame.level.id).padStart(2, '0')}.png`;
            if (!out || typeof out.toBlob !== 'function' || typeof createUrl !== 'function' || typeof drawFn !== 'function') {
                showCardError();
                return;
            }
            if (!drawFn(out, targetGame)) {
                showCardError();
                return;
            }
            out.toBlob(blob => {
                if (!blob) {
                    showCardError();
                    return;
                }
                try {
                    const url = createUrl(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = fileName;
                    link.click?.();
                    if (isStillSameResult()) {
                        btn.textContent = '已保存 ✓';
                        playSfx('starPickup');
                    }
                    if (typeof revokeUrl === 'function') {
                        if (setTimer) setTimer(() => { try { revokeUrl(url); } catch {} }, 1000);
                        else revokeUrl(url);
                    }
                } catch {
                    showCardError();
                }
            }, 'image/png');
        } catch {
            showCardError();
        }
    }

    function playSfx(name) {
        if (!document.hidden && name) {
            try { sound.play(name); } catch {}
        }
    }

    function handleEvents() {
        let grabPlayed = false;
        let killPlayed = false;
        let twinWarnPlayed = false;
        const drained = game.drain();
        for (const ev of drained) {
            dirty = true;
            renderer.event(ev, game);

            if (ev.type === 'start') playSfx('start');
            else if (ev.type === 'resume') playSfx('resume');
            else if (ev.type === 'pause') playSfx('pause');
            else if (ev.type === 'ring') playSfx('auroraCell');
            else if (ev.type === 'grab') {
                if (!grabPlayed) {
                    grabPlayed = true;
                    playSfx('bubblePop');
                }
            } else if (ev.type === 'full') playSfx('arenaUpgrade');
            else if (ev.type === 'blast') playSfx(ev.core ? 'arenaExplosion' : 'bubblePulse');
            else if (ev.type === 'split') playSfx('bubbleCrack');
            else if (ev.type === 'warn') {
                if (ev.kind === 'sweep') playSfx('bubbleDrill');
                else if (ev.kind === 'twin' && !twinWarnPlayed) {
                    twinWarnPlayed = true;
                    playSfx('starBoss');
                }
            } else if (ev.type === 'kill') {
                if (!killPlayed) {
                    killPlayed = true;
                    playSfx('starRock');
                }
            } else if (ev.type === 'heal') playSfx('cogHeal');
            else if (ev.type === 'hurt') playSfx('arenaHurt');
            else if (ev.type === 'bloom') {
                playSfx('win');
                syncPhase();
                showBloomBanner(`第 ${ev.count + 1} 朵　${ev.tip}`);
                hud();
            } else if (ev.type === 'cleared') {
                playSfx('win');
                music.pause();
                musicPlaying = false;
                clearInput();
                hideBloomBanner();
                coachForced = false;
                clearCoach();
                // Merge latest storage before judging new records or first 12-stage completion.
                syncFromStore();
                const allClearedBefore = save.records.every(r => r.cleared);
                const news = StorageAPI?.complete ? StorageAPI.complete(save, levelIndex, game) : null;
                const savedOk = persistSave();
                const allTwelveFirst = !allClearedBefore && save.records.every(r => r.cleared);
                levelMenu();
                $('drawer-resume').textContent = levelIndex < LEVELS.length - 1 ? '下一關' : '再開一朵';
                scheduleCleared({
                    time: ev.time ?? game.time,
                    score: ev.score ?? game.score,
                    hits: game.hits,
                    safe: Boolean(ev.safe ?? game.safe),
                    full: Boolean(ev.full ?? game.full),
                    fullBlasts: game.fullBlasts,
                    news,
                    savedOk,
                    allTwelveFirst,
                });
                hud();
                showChrome();
            } else if (ev.type === 'lost') {
                playSfx('lose');
                music.pause();
                musicPlaying = false;
                clearInput();
                hideBloomBanner();
                clearCoach();
                if (endless) {
                    syncFromStore();
                    const news = StorageAPI?.finish ? StorageAPI.finish(save, game) : null;
                    const savedOk = persistSave();
                    levelMenu();
                    showEndlessResult(ev.copy, { news, savedOk });
                } else {
                    showLostOverlay(ev.copy);
                }
                hud();
                showChrome();
            }
        }
        return drained;
    }

    // Button bindings
    $('start').addEventListener('click', start);
    $('overlay-coach').addEventListener('click', startWithCoach);
    $('drawer-resume').addEventListener('click', start);
    $('endless-card').addEventListener('click', selectEndless);
    $('pause').addEventListener('click', () => pause());
    $('retry').addEventListener('click', retry);
    $('retry-quick').addEventListener('click', retry);
    $('overlay-retry').addEventListener('click', retry);
    $('overlay-save').addEventListener('click', saveCard);
    $('overlay-menu').addEventListener('click', openDrawer);
    $('menu-toggle').addEventListener('click', toggleDrawer);
    $('edge-tab').addEventListener('click', openDrawer);
    $('drawer-close').addEventListener('click', () => closeDrawer());
    backdrop.addEventListener('click', () => closeDrawer());

    $('sound-toggle').addEventListener('click', () => {
        sfxMuted = typeof sound.isMuted === 'function' ? Boolean(sound.isMuted()) : !sfxMuted;
        syncAudioUi();
    });
    $('sound-quick').addEventListener('click', () => $('sound-toggle').click?.());
    $('music-toggle').addEventListener('click', () => {
        const pressed = $('music-toggle').getAttribute?.('aria-pressed');
        musicMuted = pressed === 'false' ? true : pressed === 'true' ? false : !musicMuted;
        syncAudioUi();
        syncMusicTrack();
    });
    $('music-quick').addEventListener('click', () => $('music-toggle').click?.());
    $('music-volume').addEventListener('input', syncMusicTrack);

    // Return focus to canvas after pointer-clicking toolbar controls, save button, or overlay fullscreen so Space/Enter/Arrow keys keep working smoothly.
    for (const id of ['sound-quick', 'music-quick', 'fullscreen', 'pause', 'retry-quick', 'overlay-save', 'overlay-fullscreen']) {
        $(id).addEventListener('click', event => {
            if (event?.detail !== 0 && !drawerOpen) canvas.focus({ preventScroll: true });
        });
    }

    machine.addEventListener('pointermove', event => {
        if (event.pointerType === 'mouse' || event.pointerType === '') showChrome();
    });
    hudControls.addEventListener('pointerenter', showChrome);
    hudControls.addEventListener('pointerleave', showChrome);
    hudControls.addEventListener('focusin', showChrome);
    $('edge-tab').addEventListener('pointerenter', showChrome);

    // Relative pointer drag anywhere on stage
    const BLOCKED_DRAG_SEL = 'button,a,input,select,textarea,summary,.overlay,.game-drawer,.hud,.hud-controls,.edge-tab';
    machine.addEventListener('pointerdown', event => {
        showChrome();
        if (game.state !== 'running' || drawerOpen) return;
        if (event.button !== undefined && event.button > 0) return;
        if (drag !== null) return;
        if (event.target?.closest?.(BLOCKED_DRAG_SEL)) return;
        event.preventDefault?.();
        wake();
        drag = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            tx: game.p.x,
            ty: game.p.y,
        };
        machine.setPointerCapture?.(event.pointerId);
    });

    function onPointerMove(event) {
        if (!drag || event.pointerId !== drag.id || game.state !== 'running') return;
        const width = canvas.clientWidth || canvas.getBoundingClientRect?.().width || 640;
        const k = (640 / Math.max(1, width)) * 1.25;
        drag.tx += (event.clientX - drag.x) * k;
        drag.ty += (event.clientY - drag.y) * k;
        drag.x = event.clientX;
        drag.y = event.clientY;
        const dist = Math.hypot(drag.tx, drag.ty);
        if (dist > DRAG_MAX_R) {
            drag.tx *= DRAG_MAX_R / dist;
            drag.ty *= DRAG_MAX_R / dist;
        }
        game.setTarget(drag.tx, drag.ty);
    }

    function endDrag(event) {
        if (!drag) return;
        if (event && event.pointerId !== undefined && event.pointerId !== drag.id) return;
        drag = null;
        game.setTarget(null);
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    machine.addEventListener('lostpointercapture', endDrag);

    // Keyboard controls (Section 6.3)
    document.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.target?.matches?.('input,select,textarea,[contenteditable="true"]') || event.target?.isContentEditable) {
            if (!event.repeat && event.code === 'Escape' && (closeDrawer() || exitFallbackFullscreen())) event.preventDefault();
            return;
        }
        if (!event.repeat && event.code === 'KeyM') { event.preventDefault(); toggleDrawer(); return; }
        if (!event.repeat && event.code === 'KeyF') { event.preventDefault(); toggleFullscreen(); return; }
        if (!event.repeat && event.code === 'Escape') {
            event.preventDefault();
            if (closeDrawer() || exitFallbackFullscreen()) return;
            pause();
            return;
        }
        if (drawerOpen) return;

        if (MOVE_KEYS[event.code]) {
            event.preventDefault();
            if (game.state === 'running') {
                wake();
                heldKeys.add(event.code);
                syncSteer();
            }
            return;
        }

        if (event.code === 'Space' || event.code === 'Enter') {
            if (event.repeat) {
                event.preventDefault();
                return;
            }
            if (event.target?.closest?.('button, a, summary')) return;
            if (game.state === 'running') {
                if (event.code === 'Space') event.preventDefault();
                return;
            }
            event.preventDefault();
            if (pendingClear) presentCleared(pendingClear.meta);
            else start();
            return;
        }

        if (!event.repeat && event.code === 'KeyP') { event.preventDefault(); pause(); return; }
        if (!event.repeat && event.code === 'KeyR') { event.preventDefault(); retry(); }
    });

    document.addEventListener('keyup', event => {
        if (MOVE_KEYS[event.code] && heldKeys.delete(event.code)) {
            syncSteer();
        }
    });

    // Blur / visibility / pagehide stop movement cleanly
    function onInterrupt() {
        clearInput();
        prev = 0;
        if (pausedByDrawer) {
            pausedByDrawer = false;
            if (game.state === 'paused' && $('overlay').hidden) showPausedOverlay();
        }
        if (game.state === 'running') pause();
    }
    window.addEventListener('blur', onInterrupt);
    document.addEventListener('visibilitychange', () => { if (document.hidden) onInterrupt(); else prev = 0; });
    window.addEventListener('pagehide', () => { onInterrupt(); music.pause(); musicPlaying = false; });
    window.addEventListener('resize', () => { dirty = true; });

    // Only follow system reduced-motion preference (no on-page toggle by design).
    motionQuery?.addEventListener?.('change', e => {
        reducedMotion = Boolean(e.matches);
        dirty = true;
    });

    // Dark only by design (keep light palette & CSS untouched, ignore casharcade-theme).
    document.documentElement.dataset.theme = 'dark';
    renderer.setTheme('dark');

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

    // Main loop
    function frame(now) {
        const dt = prev ? Math.max(0, Math.min(0.05, (now - prev) / 1000)) : 0;
        prev = now;
        if (coach && game.state === 'running' && coach.holdDrift && game.timers.drift < COACH_DRIFT_FLOOR) {
            game.timers.drift = COACH_DRIFT_FLOOR;
        }
        game.update(dt);
        const events = handleEvents();
        let coachView = null;
        if (coach && game.state === 'running') {
            coach.update(game, events, dt);
            if (coach.holdDrift && game.timers.drift < COACH_DRIFT_FLOOR) {
                game.timers.drift = COACH_DRIFT_FLOOR;
            }
            if (coach.finished) coach = null;
            coachView = syncCoachUi();
        }
        if (bloomBannerTimer > 0 && game.state === 'running') {
            bloomBannerTimer -= dt;
            if (bloomBannerTimer <= 0) hideBloomBanner();
        }
        if (pendingClear) {
            pendingClear.wait -= dt;
            if (pendingClear.wait <= 0) presentCleared(pendingClear.meta);
        }
        if (dirty || game.state === 'running' || renderer.busy || Boolean(pendingClear)) {
            const theme = document.documentElement.dataset.theme || 'dark';
            const renderOpts = { theme, reducedMotion, dt };
            if (coachView?.visible) renderOpts.coach = coachView;
            renderer.render(game, renderOpts);
            const glow = (game.state === 'cleared' || (endless && game.state === 'lost')) ? GLOW_CLEARED : GLOW;
            globalThis.CashArcadeNeon?.apply(canvas, { theme, ...glow });
            dirty = false;
        }
        if (game.state === 'running' && now - lastHud >= 80) {
            hud();
            lastHud = now;
        }
        requestAnimationFrame(frame);
    }

    // Read-only diagnostics (Section 6.7)
    globalThis.SixfoldApp = Object.freeze({
        snapshot() {
            const activeCoach = currentCoachView();
            return {
                state: game.state,
                mode: endless ? 'endless' : 'stage',
                endless,
                seed: game.level.seed,
                levelIndex,
                levelId: game.level.id,
                levelName: game.level.name,
                mirrors: game.level.mirrors,
                time: game.time,
                score: game.score,
                bloom: game.bloom,
                progress: game.progress,
                hp: game.hp,
                charge: game.charge,
                hits: game.hits,
                kills: game.kills,
                merged: game.merged,
                flowers: game.flowers.length,
                count: game.count || 0,
                index: game.index || 0,
                phase: game.phase || 0,
                changing: game.changing || 0,
                musicPhase: phase,
                stars: game.stars,
                safe: game.safe,
                full: game.full,
                fullBlasts: game.fullBlasts,
                turn: game.turn,
                unlocked: unlockedCount(),
                endlessOpen: endlessOpen(),
                endlessBest: { ...(save.endless || { flowers: 0, score: 0, runs: 0 }) },
                totalStars: totalStarsCount(),
                p: { ...game.p },
                copies: game.copies.map(c => ({ ...c })),
                ghosts: game.ghosts().length,
                drawerOpen,
                reducedMotion,
                pendingClear: Boolean(pendingClear),
                coach: activeCoach?.visible ? activeCoach.step : null,
            };
        },
    });

    syncAudioUi();
    fullscreenLabel();
    levelMenu();
    showReadyOverlay();
    hud();
    showChrome();
    requestAnimationFrame(frame);
})();
