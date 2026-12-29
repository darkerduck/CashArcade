import { initialCircuit, resolveCircuits } from './circuits.js';
import { patrol, checkSecurity } from './security.js';
import { workshop, divider, links, beamCycle } from './levels.js';

export const HZ = 120, LIMIT = 8 * HZ, RADIUS = .32, SPEED = 3;
export const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, USE = 16;
const EPS = 1e-8;
export const seconds = tick => (tick / HZ).toFixed(2);
export const onTile = (p, tile) => Math.abs(p.x - tile.x) <= tile.halfX + EPS &&
    Math.abs(p.z - tile.z) <= tile.halfZ + EPS;
export const nearWatch = (p, { watch }) => Math.hypot(p.x - watch.x, p.z - watch.z) <= watch.reach + EPS;
export const direction = (x, z) => (x < 0 ? LEFT : x > 0 ? RIGHT : 0) | (z < 0 ? UP : z > 0 ? DOWN : 0);

function actor(start) {
    return { ...start, erased:false,end:0,alert:0, spottedBy:-1, using:false, held:-1, active:-1, blockedBy:-1, dx: 0, dz: 1, moving: false, distance: 0, blocked: false };
}

// Resolve the two axes separately so walking against a corner slides along the wall.
// A door is solid until its centre line is crossed. On closure choose the actor's
// current side and never eject them through the door.
function move(p, input, level, walls, devices, powered, echo) {
    const dx = Number(!!(input & RIGHT)) - Number(!!(input & LEFT));
    const dz = Number(!!(input & DOWN)) - Number(!!(input & UP));
    const { floor } = level;
    const step = SPEED / HZ * (dx && dz ? Math.SQRT1_2 : 1);
    const x = p.x, z = p.z, lastDx = p.dx;
    if (dx || dz) { p.dx = dx; p.dz = dz; }
    p.blocked = false;
    p.blockedBy = -1;
    p.x = Math.max(floor.left + RADIUS, Math.min(floor.right - RADIUS, x + step * dx));
    for (const wall of walls) {
        if (Math.abs(z - wall.z) >= wall.halfZ + RADIUS - EPS) continue;
        const edge = wall.halfX + RADIUS;
        if (Math.abs(p.x - wall.x) < edge) p.x = wall.x + (x < wall.x ? -edge : edge);
    }
    for (let i=0; i<devices.length; i++) {
        const {gate} = devices[i];
        if (!gate || (powered[i] && !(echo && gate.identity)) || Math.abs(z-gate.z)>gate.halfZ+EPS) continue;
        const side = Math.abs(x - gate.x) <= EPS ? (lastDx < 0 ? -1 : 1) : Math.sign(x - gate.x);
        const limit = gate.x + side * (gate.halfX + RADIUS);
        if (side * (p.x - limit) < -EPS) {
            p.x = limit;
            p.blocked = dx === -side;
            if (p.blocked) p.blockedBy=i;
        }
    }
    p.z = Math.max(floor.back + RADIUS, Math.min(floor.front - RADIUS, z + step * dz));
    for (const wall of walls) {
        if (Math.abs(p.x - wall.x) >= wall.halfX + RADIUS - EPS) continue;
        const edge = wall.halfZ + RADIUS;
        if (Math.abs(p.z - wall.z) < edge) p.z = wall.z + (z < wall.z ? -edge : edge);
    }
    const walked = Math.hypot(p.x - x, p.z - z);
    p.moving = walked > EPS;
    p.distance += walked;
}

// An action replays button states against the current room. Only the film
// viewer and editing ghosts read old poses. Neither participates in physics.
export class Take {
    constructor(echo = null, level = workshop, { ghosts = [], edit = -1, trial = false } = {}) {
        this.level = level;
        this.links = links(level);
        this.walls = [...level.walls, ...this.links.flatMap(l=>l.gate ? divider(level,l.gate) : [])];
        this.tapes = Array.isArray(echo) ? echo : echo ? [echo] : [];
        if (this.tapes.length > level.maxEchoes) throw new RangeError('分身超過名額');
        this.echo = this.tapes[0] ?? null;
        this.tape = new Uint8Array(LIMIT);
        this.events = [];
        this.tick = 0;
        this.player = actor(level.start);
        this.copies = this.tapes.map(()=>actor(level.start));
        this.copy = this.copies[0] ?? null;
        this.actors = [this.player,...this.copies];
        this.edit = edit;
        this.trial = trial;
        this.ghosts = ghosts;
        this.powered = this.links.map(()=>false);
        this.circuits=this.links.map(initialCircuit);
        this.exitLock=this.links.findIndex(l=>l.exit || l.relay);
        this.watch = this.won = false;
        this.alarm = null;
        this.guards=patrol(level,0);
        this.frames = [this.snapshot()];
    }
    get open() { return this.powered[0]; }
    get done() { return this.won || !!this.alarm || this.tick === LIMIT; }
    snapshot() {
        const copies = this.copies.map(p=>({...p}));
        const previews = this.ghosts.map(path=>path[Math.min(this.tick,path.length-1)]);
        return { tick:this.tick, player:{ ...this.player }, copy:copies[0] ?? null, copies, previews,
            circuits:this.circuits.map(c=>({...c})),exitLock:this.exitLock,
            trial:this.trial, edit:this.edit, guards:this.guards, open:this.open, powered:[...this.powered], watch:this.watch, won:this.won,
            alarm:this.alarm, beam:this.level.beam && beamCycle(this.level.beam,this.tick) };
    }
    event(type, who=0, link=0) {
        const e = {type, tick:this.tick, who, link};
        this.events.push(e);
        return e;
    }
    step(input = 0) {
        if (this.done) return;
        const {level,player} = this;
        const t = this.tick++;
        this.tape[t] = input;
        const sounds=[];
        // All actors see the same gates. A switch can only be latched by
        // pressing while in range, never by walking in with an old press.
        for (let who=this.trial ? 1 : 0; who<this.actors.length; who++) {
            const p=this.actors[who];
            if (p.erased) continue;
            const mask = who ? this.tapes[who-1][t] : input;
            const x = p.x, previous = p.blockedBy;
            move(p,mask,level,this.walls,this.links,this.powered,who>0);
            if (p.blocked && previous!==p.blockedBy) this.event('blocked',who,p.blockedBy);
            this.links.forEach(({gate},i)=>{
                if (gate && this.powered[i] && x<gate.x-EPS && p.x>=gate.x-EPS) this.event('cross',who,i);
            });
            const erase=who && level.erasers?.some(area=>onTile(p,area));
            if (erase) {
                if (p.held>=0) this.event('release',who,p.held);
                if (p.active>=0) this.event('off',who,p.active);
                Object.assign(p,{erased:true,using:false,held:-1,active:-1,alert:0,spottedBy:-1,moving:false});
                this.event('erase',who);
                continue;
            }
            const use = !!(mask & USE), pressed = use && !p.using;
            p.using = use;
            if (p.held >= 0 && (!use || !onTile(p,this.links[p.held].tile))) {
                this.event('release',who,p.held);
                p.held = -1;
            }
            if (pressed) {
                const handle = this.links.findIndex(l=>(l.lever || l.latch) && onTile(p,l.tile));
                const bell=level.bells?.findIndex(b=>onTile(p,b.tile)) ?? -1;
                if (bell>=0) {
                    sounds.push(this.event('bell',who,bell));
                } else if (handle>=0 && this.links[handle].latch) {
                    const c=this.circuits[handle];
                    if (!c.latched) {
                        c.latched=true;
                        c.owner=who;
                        this.event('latch',who,handle);
                    }
                } else if (handle>=0) {
                    p.held=handle;
                    this.event('pull',who,handle);
                } else if (!who && this.edit<0 && !this.watch && nearWatch(p,level)) {
                    this.watch=true;
                    this.event('watch');
                } else if (who || !this.watch) {
                    this.event('miss',who,Math.max(0,this.links.findIndex(l=>l.lever)));
                }
            }
            const active=this.links.findIndex((l,i)=>l.lever ? p.held===i :
                !l.latch && (onTile(p,l.tile) || (l.relay && onTile(p,l.relay.other))));
            const relay=this.links[active]?.relay;
            p.end=relay && onTile(p,relay.other) ? 1 : 0;
            if (active!==p.active) {
                if (p.active>=0) this.event('off',who,p.active);
                if (active>=0) this.event('on',who,active);
                p.active=active;
            }
        }
        resolveCircuits(this);
        if (level.beam && !this.powered[1] && beamCycle(level.beam,this.tick).active) {
            const hit=this.actors.findIndex((p,i)=>(i>0 || !this.trial) && Math.abs(p.x-level.beam.x)<=RADIUS+.055);
            if (hit>=0) this.alarm=this.event('beam',hit,1);
        }
        if (level.devices) checkSecurity(this,sounds);
        if (!this.alarm && this.watch && onTile(player,level.exit)) {
            if (this.exitLock<0) {
                this.won=true;
                this.event('exit');
            } else if (this.last('exitLocked')?.link!==this.exitLock) this.event('exitLocked',0,this.exitLock);
        }
        if (!this.alarm && !this.won && this.tick===LIMIT) this.event('timeout');
        this.frames.push(this.snapshot());
    }
    hold(input=USE) {
        if (this.done) return;
        this.event('hold');
        const mask=this.player.held>=0 ? input & USE : 0;
        while (!this.done) this.step(mask);
    }
    last(type,who) { return this.events.findLast(e=>e.type===type && (who===undefined || e.who===who)); }
}

// Re-simulate only inputs. A trial has no live player, so it cannot take a
// watch, earn stars, or inadvertently hold an extra switch at the spawn.
export function simulate(level,tapes,body=null) {
    const take=new Take(tapes,level,{trial:body===null});
    while (!take.done) take.step(body?.[take.tick] ?? 0);
    return take;
}

export const nameOf = who=>who ? '分身 '+who : '本體';
export const deviceName = (level,i)=>level.devices ? level.devices[i]?.name ?? '機關' : i===1 ? level.power?'斷電桿':'內板' : level.lever?'把手':level.inner?'外板':'踏板';
export function eventText(level,e) {
    const door=level.devices?.[e.link]?.gate?.identity?'身分門':level.inner || level.id===12 ? e.link ? '內門':'外門' : '門';
    const unit=deviceName(level,e.link);
    if (level.devices) {
        const guard='警衛 '+(e.link+1);
        const link=level.devices[e.link];
        const laser=level.id===13?(e.link?'紫線雷射':'紅線雷射'):'雷射';
        if (e.type==='handoff') return seconds(e.tick)+' 秒 · '+unit+' '+nameOf(e.from)+' → '+nameOf(e.who)+' 接手 '+(e.end?'B':'A');
        const action={
            erase:'穿越白線，分身消失',latch:'按下'+unit,delay:'啟動'+unit+'，等待 0.50 秒',
            cancelDelay:'提早放開'+unit+'，倒數重置',exitLocked:'抵達出口，'+unit+'尚未完成',
            bell:'敲響'+(level.bells.length===1?'鈴鐺':e.link?'右鈴':'左鈴'),
            seen:'進入'+guard+' 的視野',hidden:'脫離視線，警戒歸零',
            caught:'被'+guard+' 抓到',laser:'碰到'+laser,
            watch:'取得'+level.loot,miss:'互動落空，請靠近後再按',
            open:link?.latch?'按下'+unit+'，門已鎖定開啟':link?.exit?'拉開出口閘門':(link?.lever?'按住':'踩下')+unit+(link?.laser?'，雷射斷電':'，門開啟'),
            close:(link?.lever?'放開':'離開')+unit+(link?.laser?'，雷射復電':link?.exit?'，出口關閉':'，門關閉'),
            blocked:'被'+door+'擋住',cross:'穿過'+door,
        };
        if (e.type==='return') return seconds(e.tick)+' 秒 · '+guard+' 恢復巡邏';
        if (action[e.type]) return seconds(e.tick)+' 秒 · '+nameOf(e.who)+' '+action[e.type];
    }
    const label={
        'on':'啟動'+unit, off:'離開'+unit, pull:'按住'+unit, release:'放開'+unit,
        blocked:'被'+door+'擋住', cross:'穿過'+door, hold:'留守', beam:'碰到光束',
        miss:(level.lever||level.power)&&e.who ? '離'+unit+'太遠，互動落空' : '距離太遠，互動落空',
        open:e.link && level.power?'切斷光束':level.lever?'按住把手開門':'踩下'+unit+'，'+door+'開啟',
        close:e.link && level.power?'放開斷電桿':level.lever?'放開把手，門關閉':'離開'+unit+'，'+door+'關閉',
        watch:'取得懷錶', exit:'抵達出口',timeout:'時間到',
    };
    return seconds(e.tick)+' 秒 · '+nameOf(e.who)+' '+label[e.type];
}

export function causeOf(take) {
    if (take.alarm) return take.alarm;
    if (take.level.district) {
        const interrupted=take.last('cancelDelay');
        if (interrupted && !take.powered[interrupted.link]) return interrupted;
        if (take.watch && take.exitLock>=0) return take.events.findLast(e=>e.type==='close' && e.link===take.exitLock) ?? take.last('exitLocked');
    }
    const blocked=take.last('blocked',0);
    const miss=take.events.find(e=>e.type==='miss'&&e.who);
    if (miss) return take.events.find(e=>e.type==='blocked'&&e.who===miss.who) ?? miss;
    return take.events.findLast(e=>e.type==='close' && (!blocked || (blocked.link===e.link && e.tick<=blocked.tick))) ?? blocked;
}

export function failureHint(take) {
    const level=take.level;
    if (level.devices) return securityHint(take);
    if (take.alarm) return eventText(level,take.alarm)+'。全隊停下，等光束熄滅再穿越。';
    if (take.watch) return '懷錶已到手。等頭頂出現「你 ↑」再向上走，到綠色出口離場。';
    const miss=take.events.find(e=>e.type==='miss'&&e.who);
    if (miss) {
        const blocked=take.events.find(e=>e.type==='blocked'&&e.who===miss.who);
        return (blocked ? eventText(level,blocked)+'。' : '')+eventText(level,miss)+'。';
    }
    const blocked=take.last('blocked',0);
    const gate=blocked && take.links[blocked.link].gate;
    if (blocked && take.player.x<gate.x) {
        const closed=take.events.findLast(e=>e.link===blocked.link && e.type==='close' && e.tick<=blocked.tick);
        const opened=take.events.find(e=>e.link===blocked.link && e.type==='open' && e.tick>blocked.tick);
        const unit=deviceName(level,blocked.link);
        if (closed) return nameOf(closed.who)+'在 '+seconds(closed.tick)+' 秒'+(level.lever?'放開':'離開')+unit+'，'+seconds(blocked.tick)+' 秒抵達門口。重錄分身並留守。';
        if (opened) return '門在 '+seconds(opened.tick)+' 秒才開。等門打開後繼續向右走。';
        if (level.inner && blocked.link) {
            const stuck=take.last('blocked',2);
            if (stuck) return eventText(level,stuck)+'，沒能走上內板。讓外門早點打開。';
        }
        return '門還沒開。讓分身啟動'+unit+'並留守。';
    }
    if (!take.last('open')) return level.intro;
    return '穿過門，靠近金色懷錶後按「取錶」。';
}

// A stopped run contains no future events. For a timing hint, play the saved
// inputs against the same switches and doors without ending at the alarm.
// This private forecast cannot award a win or change the actual film.
function projection(level,tapes) {
    if (!level.devices) return simulate(level,tapes);
    const safe={...level,guards:[],devices:level.devices.map(link=>({...link,laser:null}))};
    return simulate(safe,tapes);
}
function scheduled(take,type,accepts) {
    if (!take.tapes.length) return null;
    return projection(take.level,take.tapes).events.find(e=>e.tick>take.tick && e.type===type && accepts(e.link));
}

function securityHint(take) {
    const {level,alarm,events}=take;
    if (alarm) {
        const head=eventText(level,alarm)+'。';
        if (alarm.type==='caught') {
            const guard=level.guards[alarm.link];
            const ring=events.findLast(e=>e.type==='bell' && guard.hears.includes(e.link));
            if (ring) return head+eventText(level,ring)+'。調整敲鈴時間，讓全隊在警衛回頭前通過。';
            const later=guard.hears.length && scheduled(take,'bell',i=>guard.hears.includes(i));
            if (later) return head+nameOf(later.who)+' 預計 '+seconds(later.tick)+' 秒才敲鈴，請提前。';
            return head+(guard.hears.length?'鈴聲還沒引開警衛。讓敲鈴者早一些行動。':'連續暴露了 0.40 秒。趁警衛轉頭或利用遮蔽物通過。');
        }
        const release=events.findLast(e=>e.type==='close'&&e.link===alarm.link);
        if (release) return head+eventText(level,release)+'。讓這名分身按住到最後。';
        const later=scheduled(take,'pull',i=>i===alarm.link);
        if (later) return head+nameOf(later.who)+' 預計 '+seconds(later.tick)+' 秒斷電，晚了 '+seconds(later.tick-take.tick)+' 秒。';
        return head+deviceName(level,alarm.link)+'還沒斷電，提早按住再留守。';
    }
    const stopped=take.last('cancelDelay');
    if (stopped && !take.powered[stopped.link]) return eventText(level,stopped)+'。至少按住半秒再留守。';
    if (take.watch && take.exitLock>=0) {
        const i=take.exitLock, d=take.links[i], c=take.circuits[i];
        const close=events.findLast(e=>e.type==='close' && e.link===i);
        return (close?eventText(level,close)+'。':'')+(d.relay ?
            d.name+'還差 '+(d.relay.count-c.transfers)+' 次交接。另一端踩穩後，原先的人再離開。':
            '出口未開。讓一名分身按住'+d.name+'並留守。');
    }
    if (take.watch) return level.loot+'已到手。往右對準出口再往上走。';
    const blocked=take.last('blocked',0);
    if (blocked && take.player.x<take.links[blocked.link].gate.x) {
        const closed=events.findLast(e=>e.type==='close' && e.link===blocked.link && e.tick<=blocked.tick);
        if (closed) return eventText(level,closed)+'。'+eventText(level,blocked)+'。';
        const d=take.links[blocked.link];
        return eventText(level,blocked)+'。請讓分身'+(d.latch?'按一次':'留守')+d.name+'。';
    }
    const miss=events.find(e=>e.type==='miss' && e.who) ?? take.last('miss');
    if (!miss) return level.intro;
    const obstacle=events.find(e=>e.type==='blocked' && e.who===miss.who && e.tick<=miss.tick);
    return (obstacle?eventText(level,obstacle)+'。':'')+eventText(level,miss);
}

// Recordings are replaced atomically. Preview paths are computed once against
// the original team and never become actors in the candidate take.
export class Session {
    constructor(level=workshop,records=[]) {
        this.level=level;
        this.records=[...records];
        this.lastRun=this.cleared=this.beforeEdit=null;
        this.editIndex=-1;
        this.reset();
    }
    get saved() { return this.records[0] ?? null; }
    get editing() { return this.editIndex>=0; }
    get tapes() { return this.records.map(r=>r.tape); }
    get slot() { return this.editing ? this.editIndex : this.records.length; }
    get recording() { return this.slot<this.level.maxEchoes; }
    reset() {
        const tapes=this.tapes;
        const ghosts=[];
        if (this.editing && this.slot+1<tapes.length) {
            const previous=projection(this.level,tapes);
            for (let i=this.slot+1; i<tapes.length; i++) ghosts.push(previous.frames.map(f=>f.copies[i]));
        }
        this.take=new Take(tapes.slice(0,this.slot),this.level,{ghosts,edit:this.editIndex});
        this.mode='ready';
        this.paused=false;
        this.review=null;
        this.subtick=0;
    }
    get frame() { return this.review ? this.review.source.frames[this.review.tick] : this.take.frames[this.take.tick]; }
    start() {
        if (this.paused || this.review || this.mode !== 'ready') return false;
        this.cleared = null;
        this.mode = 'running';
        return true;
    }
    step(input) {
        if (this.mode !== 'running' || this.paused || this.review) return;
        this.take.step(input);
        if (this.take.done) {
            this.lastRun = this.take;
            this.mode = this.take.alarm ? 'failed' : this.take.won ? 'won' : this.recording ? 'recorded' : 'failed';
        }
    }
    advance(dt, input) {
        if (this.paused || !(dt > 0)) return;
        const replay = this.review;
        if (replay ? !replay.playing : this.mode !== 'running') return;
        this.subtick += dt * HZ * (replay?.speed??1);
        const steps = Math.floor(this.subtick + EPS);
        this.subtick -= steps;
        if (replay) {
            replay.tick = Math.min(replay.source.tick, replay.tick + steps);
            if (replay.tick === replay.source.tick) replay.playing = false;
            return;
        }
        for (let k = 0; k < steps && this.mode === 'running'; k++) this.step(input);
    }
    hold(input=USE) {
        if (this.review || this.paused || this.mode!=='running' || !this.recording || this.take.watch) return false;
        this.take.hold(input);
        this.lastRun=this.take;
        this.mode=this.take.alarm ? 'failed' : 'recorded';
        const assigned=this.level.devices ?
            (this.take.player.active>=0 || this.take.last('bell',0) || this.take.last('latch',0)) : this.take.player.active===this.slot;
        if (!this.take.alarm && !this.editing && assigned) this.save();
        return true;
    }
    candidate() {
        const tapes=this.tapes;
        if (this.mode==='recorded') tapes[this.slot]=this.take.tape;
        return simulate(this.level,tapes);
    }
    save() {
        if (this.review || this.mode!=='recorded' || !this.recording || this.take.alarm) return false;
        this.records[this.slot]=this.take;
        this.beforeEdit=null;
        this.editIndex=-1;
        this.reset();
        return true;
    }
    retry() {
        if (this.review || this.mode==='ready') return false;
        this.reset();
        return true;
    }
    edit(index=0) {
        if (this.review || !Number.isInteger(index) || !this.records[index] || this.editing || this.mode==='running') return false;
        this.beforeEdit=this.lastRun;
        this.editIndex=index;
        this.reset();
        return true;
    }
    cancel() {
        if (this.review || !this.editing) return false;
        this.lastRun=this.beforeEdit;
        this.beforeEdit=null;
        this.editIndex=-1;
        this.reset();
        return true;
    }
    removeLast() {
        if (this.review || this.editing || this.mode==='running' || !this.saved) return false;
        this.records.pop();
        this.lastRun=null;
        this.reset();
        return true;
    }
    clear() {
        if (this.review || !this.saved) return false;
        this.cleared={records:this.records,lastRun:this.editing?this.beforeEdit:this.lastRun};
        this.lastRun=this.beforeEdit=null;
        this.records=[];
        this.editIndex=-1;
        this.reset();
        return true;
    }
    undoClear() {
        if (!this.cleared || this.review || this.mode!=='ready') return false;
        this.records=this.cleared.records;
        this.lastRun=this.cleared.lastRun;
        this.cleared=null;
        this.reset();
        return true;
    }
    replay(source = this.lastRun) {
        if (this.review || !source || !source.done || this.mode === 'running') return false;
        this.review = { source, tick: 0, playing: true, speed:1, camera:-1, clean:false };
        this.subtick = 0;
        return true;
    }
    setSpeed(rate) {
        if (!this.review || ![1,.5,.25].includes(rate)) return false;
        this.review.speed=rate;
        return true;
    }
    follow(id) {
        const r=this.review;
        if (!r || !r.source.won || !Number.isInteger(id) || id< -1 || id>r.source.tapes.length) return false;
        r.camera=id;
        return true;
    }
    seek(tick) {
        if (!this.review || !Number.isFinite(tick)) return;
        this.review.tick = Math.max(0, Math.min(this.review.source.tick, Math.round(tick)));
        this.review.playing = false;
        this.subtick = 0;
    }
}
