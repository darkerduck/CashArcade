/* Afterglow: deterministic 120 Hz rules engine. Pure logic; no DOM, audio, or storage access.
   Coordinate system: y is height (upward positive). Signs record x (left edge), w (width), y (top edge). */
(function (root) {
    'use strict';

    // Tuning constants (AFTERGLOW_BRIEF.md §3 and AFTERGLOW_STAGE2.md §3)
    const STEP = 1 / 120;
    const W = 420;
    const VIEW_H = 680;
    const WALL = 14;
    const R = 10;
    const GRAVITY = 881;
    const BOUNCE = 623;
    const MAX_FALL = 527;
    const BONK_VY = -80;
    const ACCEL = 1900;
    const DECEL = 1500;
    const MAX_VX = 270;
    const SIGN_H = 24;
    const FOOT = 6;
    const GLOW = 1.2;
    const RING_MIN = 76;
    const RING_TAP_SPEED = 900;
    const HOLD_THRESHOLD = 0.16;
    const RING_HOLD_SPEED = 520;
    const RING_MAX = 170;
    const PULSE_COOLDOWN = 0.08;
    const MAX_CHARGE = 3;
    const LATE_CATCH = 16;
    const PRESS_BUFFER = 0.1;
    const PERFECT_AGE = 0.16;
    const FLICKER_ON = Object.freeze([Object.freeze([0, 0.42]), Object.freeze([0.68, GLOW])]);
    const ARROW_VX = 360;
    const ARROW_TIME = 0.4;
    const ARROW_UP = 808;
    const FILM_R = 30;
    const MOTH_SPEED = 150;
    const MOTH_SENSE = 240;
    const MOTH_PERCH = 14;
    const MOTH_DRAIN = 5;
    const MAX_HP = 3;
    const INVULN = 1;
    const DAWN_START = -160;
    const DAWN_DELAY = 4;
    const DAWN_SPEED = 30;
    const DAWN_MAX_LAG = 620;
    const DANGER_BOUNCE_UP = BOUNCE * 0.8;
    const DANGER_BOUNCE_DOWN = -160;

    // glow 會隨時間遞減的招牌；toggle 與 transformer 是鎖定式，點亮後不會自己熄滅。
    const TIMED = new Set(['plain', 'arrow', 'flicker', 'danger']);

    const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

    function circleRectDistSq(cx, cy, x, bottom, w, top) {
        const nx = clamp(cx, x, x + w);
        const ny = clamp(cy, bottom, top);
        const dx = cx - nx;
        const dy = cy - ny;
        return dx * dx + dy * dy;
    }

    function resolveLevel(level) {
        if (level && Array.isArray(level.signs) && Number.isFinite(level.goal)) return level;
        const levelsMod = root.AfterglowLevels || (typeof require === 'function' ? require('./levels.js') : null);
        const list = levelsMod?.LEVELS;
        if (list?.length) return list[Number.isInteger(level) && level >= 0 && level < list.length ? level : 0];
        throw new Error('AfterglowEngine requires a valid level object or AfterglowLevels.');
    }

    class Game {
        constructor(level) {
            this.level = resolveLevel(level);
            this.reset();
        }

        reset() {
            this.state = 'ready';
            this.reason = '';
            this.time = 0;
            this.player = {
                x: W / 2,
                y: R,
                vx: 0,
                vy: 0,
                hp: MAX_HP,
                invuln: 0,
            };
            this.peakY = R;
            this.dawn = DAWN_START;
            this.steer = 0;
            this.holding = false;
            this.ring = null;
            this.cooldown = 0;
            this.charge = MAX_CHARGE;
            this.buffer = 0;
            this.boost = 0;
            this.films = [];
            this.score = 0;
            this.combo = 0;
            this.maxCombo = 0;
            this.perfects = 0;
            this.landings = 0;
            this.stars = 0;
            this.moths = (this.level.moths || []).map(m => ({ x: m.x, y: m.y, homeX: m.x, homeY: m.y, perch: -1 }));
            this.signs = this.level.signs.map((s, idx) => ({
                id: s.id ?? idx,
                kind: s.kind,
                x: s.x,
                w: s.w,
                y: s.y,
                glyph: s.glyph || 'circle',
                dir: s.dir || null,
                glow: s.on ? GLOW : 0,
                everLit: Boolean(s.on),
            }));
            this.events = [];
            this._accumulator = 0;
        }

        emit(type, data = {}) {
            this.events.push({ type, ...data });
        }

        drain() {
            return this.events.splice(0);
        }

        start() {
            if (this.state !== 'ready') return false;
            this.state = 'running';
            this.player.vy = BOUNCE;
            this.emit('start', { x: this.player.x, y: this.player.y });
            return true;
        }

        pause() {
            if (this.state !== 'running') return false;
            this.state = 'paused';
            this._accumulator = 0;
            this.buffer = 0;
            this.emit('pause', { x: this.player.x, y: this.player.y });
            return true;
        }

        resume() {
            if (this.state !== 'paused') return false;
            this.state = 'running';
            this.emit('resume', { x: this.player.x, y: this.player.y });
            return true;
        }

        restart() {
            this.reset();
            return this.start();
        }

        setSteer(value) {
            const n = Number(value);
            this.steer = Number.isFinite(n) ? clamp(n, -1, 1) : 0;
        }

        // 招牌此刻是否為實體。danger 永遠不是平台；flicker 只有在導通時段才是。
        isSolid(sign) {
            if (sign.glow <= 0 || sign.kind === 'danger') return false;
            if (sign.kind !== 'flicker') return true;
            const age = GLOW - sign.glow;
            return FLICKER_ON.some(([from, to]) => age >= from && age < to);
        }

        press() {
            this.holding = true;
            if (this.state !== 'running' || this.ring) return false;
            if (this.cooldown > 0) {
                if (this.charge > 0) this.buffer = PRESS_BUFFER;
                return false;
            }
            this.buffer = 0;
            if (this.charge <= 0) {
                this.emit('empty', { x: this.player.x, y: this.player.y });
                return false;
            }
            this.charge--;
            this.ring = {
                x: this.player.x,
                y: this.player.y,
                r: 0,
                held: true,
                holdTime: 0,
                full: false,
                hit: new Set(),
            };
            this.emit('pulse', { x: this.player.x, y: this.player.y, full: false, charge: this.charge });
            return true;
        }

        release() {
            this.holding = false;
            if (this.ring) this.ring.held = false;
        }

        _endRing() {
            if (!this.ring) return;
            this.ring = null;
            this.cooldown = PULSE_COOLDOWN;
        }

        _illuminate(ring) {
            const p = this.player;
            const rSq = ring.r * ring.r;
            for (const sign of this.signs) {
                if (ring.hit.has(sign.id)) continue;
                const bottom = sign.y - SIGN_H;
                // Tap mode only illuminates signs whose bottom edge is at or below the spark center.
                if (!ring.full && bottom > ring.y) continue;
                if (circleRectDistSq(ring.x, ring.y, sign.x, bottom, sign.w, sign.y) <= rSq) {
                    const wasDark = sign.glow <= 0;
                    ring.hit.add(sign.id);
                    const at = { x: sign.x + sign.w / 2, y: sign.y - SIGN_H / 2, signId: sign.id, kind: sign.kind };
                    if (sign.kind === 'toggle' && !wasDark) {
                        sign.glow = 0;
                        this.emit('unlight', at);
                        continue;
                    }
                    sign.glow = GLOW;
                    if (!sign.everLit) {
                        sign.everLit = true;
                        if (sign.kind !== 'danger') this.score += 10;
                    }
                    this.emit('light', at);
                    // A2: Late-catch forgiveness at the exact moment a plain sign lights while descending.
                    if (wasDark && sign.kind !== 'danger' && p.vy < 0) {
                        const footY = p.y - R;
                        if (
                            footY >= sign.y - LATE_CATCH && footY < sign.y &&
                            p.x >= sign.x - FOOT && p.x <= sign.x + sign.w + FOOT
                        ) {
                            this._land(sign);
                            return true;
                        }
                    }
                }
            }
            return false;
        }

        // 所有落地共用：彈起、補滿發數、收圈、箭頭效果、完美判定。sign 為 null 代表地面。
        _land(sign) {
            const p = this.player;
            p.y = (sign ? sign.y : 0) + R;
            p.vy = sign?.kind === 'arrow' && sign.dir === 'up' ? ARROW_UP : BOUNCE;
            if (sign?.kind === 'arrow' && sign.dir !== 'up') {
                p.vx = (sign.dir === 'left' ? -1 : 1) * ARROW_VX;
                this.boost = ARROW_TIME;
            }
            // 完美落地：點亮後 0.16 秒內踩到，而且這次騰空只放過一次光。
            const timed = Boolean(sign && TIMED.has(sign.kind));
            const perfect = timed && this.charge === MAX_CHARGE - 1 && GLOW - sign.glow <= PERFECT_AGE + 1e-9;
            if (timed) this.landings++;
            this.charge = MAX_CHARGE;
            this._endRing();
            if (perfect) {
                this.combo++;
                this.perfects++;
                this.maxCombo = Math.max(this.maxCombo, this.combo);
                this.score += 50 * Math.min(5, this.combo);
            } else {
                this.combo = 0;
            }
            this.emit('land', { x: p.x, y: p.y, signId: sign ? sign.id : -1, kind: sign ? sign.kind : 'ground', perfect, combo: this.combo });
        }

        _stepMoths(dt) {
            const p = this.player;
            for (let k = 0; k < this.moths.length; k++) {
                const m = this.moths[k];
                if (Math.abs(m.homeY - p.y) > 700) continue;
                let target = null;
                for (const sign of this.signs) {
                    if (!TIMED.has(sign.kind) || sign.glow <= 0 || (target && sign.glow <= target.glow)) continue;
                    if (Math.hypot(sign.x + sign.w / 2 - m.x, sign.y - m.y) <= MOTH_SENSE) target = sign;
                }
                const tx = target ? clamp(m.x, target.x + 12, target.x + target.w - 12) : m.homeX + Math.sin(this.time * 1.7 + k) * 6;
                const ty = target ? target.y + 6 : m.homeY + Math.sin(this.time * 2.3 + k) * 3;
                const d = Math.hypot(tx - m.x, ty - m.y);
                const go = Math.min(d, MOTH_SPEED * dt);
                if (d > 1e-6) { m.x += (tx - m.x) / d * go; m.y += (ty - m.y) / d * go; }
                const perch = target && d < MOTH_PERCH ? target.id : -1;
                if (perch >= 0) target.glow = Math.max(1e-6, target.glow - MOTH_DRAIN * dt);
                if (perch >= 0) { m.homeX = clamp(m.x, target.x + 12, target.x + target.w - 12); m.homeY = target.y + 6; }   // 停過的招牌成為新的棲身處
                if (perch !== m.perch) {
                    m.perch = perch;
                    if (perch >= 0) this.emit('moth', { x: m.x, y: m.y, signId: perch });
                }
            }
        }

        update(dt) {
            if (this.state !== 'running' || !Number.isFinite(dt) || dt <= 0) return;
            this._accumulator += Math.min(dt, 0.25);
            while (this._accumulator + 1e-10 >= STEP && this.state === 'running') {
                this.step(STEP);
                this._accumulator = Math.max(0, this._accumulator - STEP);
            }
            if (this.state !== 'running') this._accumulator = 0;
        }

        step(dt) {
            const p = this.player;
            this.time += dt;

            // 1. Decay sign glows, cooldown, and invulnerability
            for (const sign of this.signs) {
                if (sign.glow > 0 && TIMED.has(sign.kind)) {
                    sign.glow = Math.max(0, sign.glow - dt);
                    if (sign.glow === 0) {
                        this.emit('fade', {
                            x: sign.x + sign.w / 2,
                            y: sign.y - SIGN_H / 2,
                            signId: sign.id,
                            kind: sign.kind,
                        });
                    }
                }
            }
            if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
            if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
            if (this.boost > 0) this.boost = Math.max(0, this.boost - dt);
            this._stepMoths(dt);

            // 冷卻中按下的輸入會記住 PRESS_BUFFER 秒；若已放開按鍵就視為輕點。
            if (this.buffer > 0) {
                if (!this.ring && this.cooldown <= 0) {
                    const holding = this.holding;
                    this.press();
                    if (!holding) this.release();
                } else {
                    this.buffer = Math.max(0, this.buffer - dt);
                }
            }

            // 2. Advance active pulse ring before collision so a clutch tap right above/into a sign catches the spark
            let lateCaught = false;
            if (this.ring) {
                const ring = this.ring;
                if (ring.held) {
                    ring.x = p.x;
                    ring.y = p.y;
                    ring.holdTime += dt;
                    if (ring.holdTime >= HOLD_THRESHOLD) {
                        ring.full = true;
                        ring.r = Math.min(RING_MAX, ring.r + RING_HOLD_SPEED * dt);
                    } else {
                        ring.r = Math.min(RING_MIN, ring.r + RING_TAP_SPEED * dt);
                    }
                    lateCaught = this._illuminate(ring);
                } else {
                    if (!ring.full && ring.r < RING_MIN) {
                        ring.r = Math.min(RING_MIN, ring.r + RING_TAP_SPEED * dt);
                        lateCaught = this._illuminate(ring);
                    } else {
                        lateCaught = this._illuminate(ring);
                    }
                    if (!lateCaught && (ring.full || ring.r >= RING_MIN)) {
                        this._endRing();
                    }
                }
            }

            // 3. Horizontal acceleration / deceleration and side-wall clamping
            const grip = this.boost > 0 ? 0.5 : 1;
            const maxVx = this.boost > 0 ? ARROW_VX : MAX_VX;
            if (this.steer !== 0) {
                p.vx += this.steer * ACCEL * grip * dt;
            } else if (p.vx > 0) {
                p.vx = Math.max(0, p.vx - DECEL * grip * dt);
            } else if (p.vx < 0) {
                p.vx = Math.min(0, p.vx + DECEL * grip * dt);
            }
            p.vx = clamp(p.vx, -maxVx, maxVx);
            p.x += p.vx * dt;
            const minX = WALL + R;
            const maxX = W - WALL - R;
            if (p.x < minX) { p.x = minX; if (p.vx < 0) p.vx = 0; }
            else if (p.x > maxX) { p.x = maxX; if (p.vx > 0) p.vx = 0; }

            // 4–6. Vertical physics & solid collisions (skipped if A2 late-catch already landed this step)
            if (!lateCaught) {
                const y0 = p.y;
                p.vy = Math.max(-MAX_FALL, p.vy - GRAVITY * dt);
                const y1 = y0 + p.vy * dt;
                p.y = y1;

                // 5. Ground collision (y = 0 is always solid)
                let landed = false;
                if (p.vy <= 0 && y1 - R <= 0) {
                    landed = true;
                    this._land(null);
                }

                // 6. Plain sign collisions (crossing-only, only when lit)
                if (!landed) {
                    if (p.vy <= 0) {
                        // Check highest crossed plain sign first when descending
                        for (let i = this.signs.length - 1; i >= 0; i--) {
                            const sign = this.signs[i];
                            if (!this.isSolid(sign)) continue;
                            if (p.x < sign.x - FOOT || p.x > sign.x + sign.w + FOOT) continue;
                            if (y0 - R >= sign.y && y1 - R <= sign.y) {
                                landed = true;
                                this._land(sign);
                                break;
                            }
                        }
                    } else {
                        // Check lowest crossed plain sign first when ascending
                        for (let i = 0; i < this.signs.length; i++) {
                            const sign = this.signs[i];
                            if (!this.isSolid(sign)) continue;
                            if (p.x < sign.x - FOOT || p.x > sign.x + sign.w + FOOT) continue;
                            if (sign.kind === 'transformer') continue;   // 變電箱是單向平台，不會撞頭
                            const bottom = sign.y - SIGN_H;
                            if (y0 + R <= bottom && y1 + R >= bottom) {
                                p.y = bottom - R;
                                p.vy = BONK_VY;
                                this.combo = 0;
                                this.emit('bump', { x: p.x, y: p.y, signId: sign.id });
                                break;
                            }
                        }
                    }
                }
            }

            // 7. Danger (red) sign contact: never solid; hurts only when lit and not invulnerable
            if (p.invuln <= 0) {
                const hitSq = R * R;
                for (const sign of this.signs) {
                    if (sign.kind !== 'danger' || sign.glow <= 0) continue;
                    const bottom = sign.y - SIGN_H;
                    if (circleRectDistSq(p.x, p.y, sign.x, bottom, sign.w, sign.y) <= hitSq) {
                        p.hp = Math.max(0, p.hp - 1);
                        p.invuln = INVULN;
                        this.combo = 0;
                        const midY = sign.y - SIGN_H / 2;
                        p.vy = p.y >= midY ? DANGER_BOUNCE_UP : DANGER_BOUNCE_DOWN;
                        this.emit('hurt', { x: p.x, y: p.y, signId: sign.id, hp: p.hp });
                        if (p.hp <= 0) {
                            this.state = 'lost';
                            this.reason = 'shock';
                            this.ring = null;
                            this.emit('lost', { reason: 'shock', x: p.x, y: p.y, signId: sign.id });
                            return;
                        }
                        break;
                    }
                }
            }

            // 收集底片
            const films = this.level.films || [];
            for (let i = 0; i < films.length; i++) {
                if (this.films.includes(i) || Math.hypot(p.x - films[i].x, p.y - films[i].y) >= FILM_R) continue;
                this.films.push(i);
                this.score += 250;
                this.emit('film', { x: films[i].x, y: films[i].y, index: i, count: this.films.length });
            }

            // 8. Track peak height and advance rising dawn
            if (p.y > this.peakY) this.peakY = p.y;
            if (this.time > DAWN_DELAY) {
                const riseDt = Math.min(dt, this.time - DAWN_DELAY);
                this.dawn += (this.level.dawnSpeed ?? DAWN_SPEED) * riseDt;
            }
            const minDawn = this.peakY - (this.level.dawnGap ?? DAWN_MAX_LAG);
            if (this.dawn < minDawn) this.dawn = minDawn;

            // 9. Win / Dawn loss checks
            if (p.y >= this.level.goal) {
                this.state = 'cleared';
                this.ring = null;
                // 登頂、精準（半數以上落地為完美）、底片到齊各一顆星。
                const precise = this.landings > 0 && this.perfects * 2 >= this.landings;
                this.stars = 1 + Number(precise) + Number(films.length > 0 && this.films.length === films.length);
                this.emit('cleared', { x: p.x, y: p.y, time: this.time, stars: this.stars, precise, score: this.score });
                return;
            }
            if (p.y - R <= this.dawn) {
                this.state = 'lost';
                this.reason = 'dawn';
                this.ring = null;
                this.emit('lost', { reason: 'dawn', x: p.x, y: p.y });
            }
        }

        get progress() {
            const span = Math.max(1, this.level.goal - R);
            return clamp((this.peakY - R) / span, 0, 1);
        }
    }

    const api = Object.freeze({
        Game,
        STEP, W, VIEW_H, WALL, R, GRAVITY, BOUNCE, MAX_FALL, BONK_VY,
        ACCEL, DECEL, MAX_VX, SIGN_H, FOOT, GLOW,
        RING_MIN, RING_TAP_SPEED, HOLD_THRESHOLD, RING_HOLD_SPEED, RING_MAX,
        PULSE_COOLDOWN, MAX_CHARGE, LATE_CATCH, PRESS_BUFFER, PERFECT_AGE, FLICKER_ON, MAX_HP, INVULN,
        ARROW_VX, ARROW_TIME, ARROW_UP, FILM_R, MOTH_SPEED, MOTH_SENSE, MOTH_PERCH, MOTH_DRAIN,
        DAWN_START, DAWN_DELAY, DAWN_SPEED, DAWN_MAX_LAG,
        DANGER_BOUNCE_UP, DANGER_BOUNCE_DOWN,
        circleRectDistSq,
    });
    root.AfterglowEngine = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
