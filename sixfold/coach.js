/* Sixfold Stage 1 interactive tutorial state machine. Pure logic: no DOM, canvas, audio, or storage. Read-only on game state. */
(function (root) {
    'use strict';

    const E = root.SixfoldEngine || (typeof require === 'function' ? require('./engine.js') : null);
    const MIN_CHARGE = E?.MIN_CHARGE ?? 3;
    const MAX_CHARGE = E?.MAX_CHARGE ?? 12;

    const STEPS = Object.freeze(['move', 'gather', 'blast', 'bloom', 'noise', 'full']);
    const MOVE_GOAL = 80;
    const CHECK_HOLD = 0.6;
    const MIN_SHOW = 1.2;
    const BLOOM_SEC = 3.5;
    const NOISE_SEC = 12;
    const HURT_SEC = 2;
    const FULL_SEC = 20;
    const DRIFT_FLOOR = 1.5;
    const PULSE_PERIOD = 1.2;
    const REDUCED_PULSE = 0.65;
    const EPS = 1e-6;
    const TAU = Math.PI * 2;
    const NBSP = '\u00A0';

    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    function copyText(step, { coarse = false, chargeCount = 0, noiseHurt = false, fullReady = false } = {}) {
        if (step === 'move') {
            return coarse
                ? '在畫面上拖曳，鏡子裡的你會一起動'
                : '用方向鍵或 WASD 移動，鏡子裡的你會一起動';
        }
        if (step === 'gather') {
            return `靠近光就能收集，分身也能撿${NBSP}${NBSP}${chargeCount}${NBSP}/${NBSP}${MIN_CHARGE}`;
        }
        if (step === 'blast') return '走到中間的鏡線，和分身合體引爆！';
        if (step === 'bloom') return `開花了！花瓣開滿${NBSP}100%${NBSP}就過關`;
        if (step === 'noise') {
            return noiseHurt
                ? '撞到了！少一顆心，能量減半'
                : '別撞到雜訊！等它靠近鏡線再引爆';
        }
        if (step === 'full') {
            return fullReady
                ? '滿了！走到鏡線引爆'
                : `存滿再引爆，花更大還能補心${NBSP}${NBSP}${chargeCount}${NBSP}/${NBSP}${MAX_CHARGE}`;
        }
        return '';
    }

    function liveInfo(step, num, total, { coarse = false, noiseHurt = false, fullReady = false } = {}) {
        const prefix = `教學 ${num}/${total}：`;
        if (step === 'gather') {
            return { key: 'gather', text: `${prefix}靠近光就能收集，分身也能撿` };
        }
        if (step === 'noise') {
            return noiseHurt
                ? { key: 'noise:hurt', text: `${prefix}撞到了！少一顆心，能量減半` }
                : { key: 'noise', text: `${prefix}別撞到雜訊！等它靠近鏡線再引爆` };
        }
        if (step === 'full') {
            return fullReady
                ? { key: 'full:ready', text: `${prefix}滿了！走到鏡線引爆` }
                : { key: 'full', text: `${prefix}存滿再引爆，花更大還能補心` };
        }
        return { key: step, text: `${prefix}${copyText(step, { coarse })}` };
    }

    function nearestLights(game, limit = 3) {
        const lights = Array.isArray(game?.lights) ? game.lights : [];
        if (!lights.length) return [];
        const copies = Array.isArray(game?.copies) && game.copies.length
            ? game.copies
            : (game?.p ? [game.p] : []);
        if (!copies.length) return [];

        const ranked = lights.map(l => {
            let best = Infinity;
            for (const c of copies) {
                const d = Math.hypot(l.x - c.x, l.y - c.y);
                if (d < best) best = d;
            }
            return { id: l.id, x: l.x, y: l.y, ring: l.ring || 0, d: best };
        });
        ranked.sort((a, b) => (a.d - b.d) || ((a.id || 0) - (b.id || 0)));
        return ranked.slice(0, limit).map(({ id, x, y, ring }) => ({ id, x, y, ring }));
    }

    function snapshotTargets(marker, game) {
        if (!game || !marker) return null;
        if (marker === 'move') {
            const copies = Array.isArray(game.copies)
                ? game.copies.map(c => ({ x: c.x, y: c.y }))
                : [];
            return {
                player: copies[0] || (game.p ? { x: game.p.x, y: game.p.y } : null),
                copies: copies.slice(1),
            };
        }
        if (marker === 'gather') {
            return { lights: nearestLights(game, 3) };
        }
        if (marker === 'blast') {
            const copies = Array.isArray(game.copies)
                ? game.copies.map(c => ({ x: c.x, y: c.y }))
                : [];
            return {
                axis: Number.isFinite(game.axis) ? game.axis : Math.PI / 2,
                mirrors: Math.max(1, Number(game.level?.mirrors) || 1),
                player: copies[0] || (game.p ? { x: game.p.x, y: game.p.y } : null),
                copies: copies.slice(1),
            };
        }
        if (marker === 'noise') {
            const noise = Array.isArray(game.noise)
                ? game.noise.map(n => ({
                    id: n.id,
                    kind: n.kind,
                    x: n.x,
                    y: n.y,
                    r: n.r,
                    warn: n.warn,
                    a: n.a,
                    r0: n.r0,
                    r1: n.r1,
                }))
                : [];
            return { noise };
        }
        return null;
    }

    class Coach {
        constructor(game = null) {
            this.reset(game);
        }

        resetStepState() {
            this.shown = 0;
            this.done = false;
            this.doneElapsed = 0;
            this.softEnd = false;
            this.noiseHurt = false;
            this.hurtElapsed = 0;
            this.noiseActive = false;
        }

        reset(game = null) {
            this.index = 0;
            this.resetStepState();
            this.moved = 0;
            this.lastPos = game?.p && Number.isFinite(game.p.x) && Number.isFinite(game.p.y)
                ? { x: game.p.x, y: game.p.y }
                : null;
            this.blasted = false;
            this.fullBlasted = false;
            this.clock = 0;
        }

        get finished() {
            return this.index >= STEPS.length;
        }

        get active() {
            return !this.finished;
        }

        get holdDrift() {
            return this.active && this.index <= 3;
        }

        isAlreadyMet(step, game) {
            if (step === 'move') return this.moved >= MOVE_GOAL - EPS || this.blasted;
            if (step === 'gather') return (Number(game?.charge) || 0) >= MIN_CHARGE || this.blasted;
            if (step === 'blast') return this.blasted;
            if (step === 'full') return this.fullBlasted || (Number(game?.fullBlasts) || 0) > 0;
            return false;
        }

        skipAlreadyMet(game) {
            while (this.index < STEPS.length) {
                const step = STEPS[this.index];
                if (this.isAlreadyMet(step, game)) {
                    this.index++;
                    this.resetStepState();
                    continue;
                }
                if (step === 'noise') {
                    this.noiseActive = Array.isArray(game?.noise) && game.noise.length > 0;
                }
                break;
            }
        }

        advance(game) {
            this.index++;
            this.resetStepState();
            this.skipAlreadyMet(game);
        }

        update(game, events = [], dt = 0, options = {}) {
            if (!game || game.state !== 'running' || this.finished) {
                return this.view(game, options);
            }

            const delta = Number.isFinite(dt) && dt > 0 ? dt : 0;
            this.clock += delta;

            // Track cumulative player movement distance (read-only on game.p)
            if (game.p && Number.isFinite(game.p.x) && Number.isFinite(game.p.y)) {
                if (this.lastPos) {
                    this.moved += Math.hypot(game.p.x - this.lastPos.x, game.p.y - this.lastPos.y);
                }
                this.lastPos = { x: game.p.x, y: game.p.y };
            }

            const evList = Array.isArray(events) ? events : [];
            let grabbedMin = false;
            let noiseKilled = false;
            let noiseWasHurt = false;
            for (const ev of evList) {
                if (!ev) continue;
                if (ev.type === 'blast') {
                    this.blasted = true;
                    if ((Number(ev.charge) || 0) >= MAX_CHARGE) this.fullBlasted = true;
                } else if (ev.type === 'grab') {
                    if ((Number(ev.charge) || 0) >= MIN_CHARGE) grabbedMin = true;
                } else if (ev.type === 'kill') {
                    noiseKilled = true;
                } else if (ev.type === 'hurt') {
                    noiseWasHurt = true;
                }
            }
            if ((Array.isArray(game.flowers) && game.flowers.length > 0) || (Number(game.fullBlasts) || 0) > 0) {
                this.blasted = true;
            }
            if ((Number(game.fullBlasts) || 0) > 0) {
                this.fullBlasted = true;
            }

            // If entering a step whose condition is already met before it was displayed, skip directly.
            if (this.shown <= 0 && !this.done && !this.noiseHurt && !this.softEnd) {
                this.skipAlreadyMet(game);
                if (this.finished) return this.view(game, options);
            }

            const step = STEPS[this.index];

            // Noise step waits hidden until noise (including entry warning) appears on field.
            if (step === 'noise' && !this.noiseActive) {
                if (Array.isArray(game.noise) && game.noise.length > 0) {
                    this.noiseActive = true;
                    this.shown = 0;
                    this.done = false;
                    this.doneElapsed = 0;
                    this.softEnd = false;
                    this.noiseHurt = false;
                    this.hurtElapsed = 0;
                } else {
                    return this.view(game, options);
                }
            }

            this.shown += delta;
            if (this.done) {
                this.doneElapsed += delta;
            } else if (this.noiseHurt) {
                this.hurtElapsed += delta;
                if (this.hurtElapsed >= HURT_SEC - EPS && this.shown >= MIN_SHOW - EPS) {
                    this.advance(game);
                    return this.view(game, options);
                }
            } else if (this.softEnd) {
                if (this.shown >= MIN_SHOW - EPS) {
                    this.advance(game);
                    return this.view(game, options);
                }
            } else if (step === 'move') {
                if (this.moved >= MOVE_GOAL - EPS || this.blasted) {
                    this.done = true;
                    this.doneElapsed = 0;
                }
            } else if (step === 'gather') {
                if ((Number(game.charge) || 0) >= MIN_CHARGE || grabbedMin || this.blasted) {
                    this.done = true;
                    this.doneElapsed = 0;
                }
            } else if (step === 'blast') {
                if (this.blasted) {
                    this.done = true;
                    this.doneElapsed = 0;
                } else if ((Number(game.charge) || 0) < MIN_CHARGE) {
                    // Regress back to gather if charge dropped below MIN_CHARGE before blasting.
                    this.index = 1;
                    this.resetStepState();
                    return this.view(game, options);
                }
            } else if (step === 'bloom') {
                // No checkmark: advance directly after 3.5s.
                if (this.shown >= BLOOM_SEC - EPS) {
                    this.advance(game);
                    return this.view(game, options);
                }
            } else if (step === 'noise') {
                const allGone = !Array.isArray(game.noise) || game.noise.length === 0;
                if (noiseKilled) {
                    this.done = true;
                    this.doneElapsed = 0;
                } else if (noiseWasHurt) {
                    this.noiseHurt = true;
                    this.hurtElapsed = 0;
                } else if (allGone || this.shown >= NOISE_SEC - EPS) {
                    if (this.shown >= MIN_SHOW - EPS) {
                        this.advance(game);
                        return this.view(game, options);
                    }
                    this.softEnd = true;
                }
            } else if (step === 'full') {
                if (this.fullBlasted) {
                    this.done = true;
                    this.doneElapsed = 0;
                } else if (this.shown >= FULL_SEC - EPS) {
                    this.advance(game);
                    return this.view(game, options);
                }
            }

            if (this.done && this.doneElapsed >= CHECK_HOLD - EPS && this.shown >= MIN_SHOW - EPS) {
                this.advance(game);
            }

            return this.view(game, options);
        }

        view(game, options = {}) {
            const coarse = Boolean(options.coarse);
            const reduced = Boolean(options.reducedMotion);
            const pulse = reduced
                ? REDUCED_PULSE
                : 0.5 + 0.5 * Math.sin((TAU * this.clock) / PULSE_PERIOD);

            const stepName = !this.finished ? STEPS[this.index] : null;
            const waiting = stepName === 'noise' && !this.noiseActive;
            const visible = Boolean(game && game.state === 'running' && !this.finished && !waiting);

            if (!visible) {
                return {
                    active: this.active,
                    visible: false,
                    finished: this.finished,
                    waiting,
                    holdDrift: this.holdDrift,
                    step: null,
                    marker: null,
                    index: this.index,
                    number: 0,
                    total: STEPS.length,
                    done: false,
                    noiseHurt: false,
                    fullReady: false,
                    tag: '',
                    text: '',
                    liveKey: null,
                    liveText: '',
                    chargeCount: 0,
                    pulse,
                    bloomHighlight: false,
                    targets: null,
                };
            }

            const num = this.index + 1;
            const rawCharge = Math.floor(Number(game.charge) || 0);
            const fullReady = stepName === 'full' && (this.done || rawCharge >= MAX_CHARGE);
            const chargeCount = stepName === 'gather'
                ? (this.done ? MIN_CHARGE : clamp(rawCharge, 0, MIN_CHARGE))
                : stepName === 'full'
                    ? (this.done ? MAX_CHARGE : clamp(rawCharge, 0, MAX_CHARGE))
                    : 0;
            const tag = this.done ? `✓ 教學 ${num}/${STEPS.length}` : `教學 ${num}/${STEPS.length}`;
            const text = copyText(stepName, { coarse, chargeCount, noiseHurt: this.noiseHurt, fullReady });
            const live = liveInfo(stepName, num, STEPS.length, { coarse, noiseHurt: this.noiseHurt, fullReady });
            const marker = stepName === 'move' || stepName === 'gather' || stepName === 'blast' || stepName === 'noise'
                ? stepName
                : (stepName === 'full' && !this.done && rawCharge >= MAX_CHARGE ? 'blast' : null);

            return {
                active: true,
                visible: true,
                finished: false,
                waiting: false,
                holdDrift: this.holdDrift,
                step: stepName,
                marker,
                index: this.index,
                number: num,
                total: STEPS.length,
                done: this.done,
                noiseHurt: stepName === 'noise' && this.noiseHurt,
                fullReady,
                tag,
                text,
                liveKey: live.key,
                liveText: live.text,
                chargeCount,
                pulse,
                bloomHighlight: stepName === 'bloom',
                targets: snapshotTargets(marker, game),
            };
        }
    }

    const create = (game = null) => new Coach(game);

    const api = Object.freeze({
        Coach,
        create,
        STEPS,
        MOVE_GOAL,
        MIN_CHARGE,
        MAX_CHARGE,
        CHECK_HOLD,
        MIN_SHOW,
        BLOOM_SEC,
        NOISE_SEC,
        HURT_SEC,
        FULL_SEC,
        DRIFT_FLOOR,
        PULSE_PERIOD,
        REDUCED_PULSE,
    });

    root.SixfoldCoach = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
