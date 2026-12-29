import { finale } from './finale.js';
import { operations } from './operations.js';
// The visible floor is the XZ plane. +X points right and +Z points down.
export const workshop = {
    id: 1, version: 1, name: '第一扇門', region: '鐘錶工坊', maxEchoes: 1,
    intro: '向上踩住青色踏板，留守後換自己穿門取錶。',
    task: '本體不撞門', target: 5.8,
    floor: { left: -7.65, right: 7.65, back: -4.15, front: 4.15 },
    start: { x: -5.4, z: .9 },
    plate: { x: -5.4, z: -3.15, halfX: .96, halfZ: .75 },
    gate: { x: .9, z: .9, halfX: .28, halfZ: 1.36 },
    watch: { x: 5.75, z: .90, reach: 1.85 },
    exit: { x: 6.15, z: -3.38, halfX: 1.32, halfZ: .84 },
    // Short walls form a recessed plate alcove and a bend around the exit.
    walls: [
        { x: -3.34, z: -2.55, halfX: .28, halfZ: 1.60 },
        { x: 3.18, z: -1.55, halfX: 1.18, halfZ: .25 },
    ],
};

const nearStart = { x:-5.4, z:2.96, halfX:.92, halfZ:.92 };
const top = { x:-5.4, z:-2.92, halfX:.98, halfZ:1.02 };
const sideWall = { x:-3.35, z:-2.52, halfX:.28, halfZ:1.63 };
const gateAt = x => ({...workshop.gate, x});

export const levels = [
    workshop,
    {
        ...workshop, id:2, name:'別急著走', plate:nearStart, gate:gateAt(2.12),
        intro:'踏板就在下方。站穩再留守，別跟著本體跑。',
        task:'分身 1 秒內踩板', target:5.6,
        walls:[{x:-2.54,z:2.97,halfX:.29,halfZ:1.18},
            {x:-.7,z:-1.12,halfX:1.85,halfZ:.3}, {x:4.75,z:3.14,halfX:1.18,halfZ:.27}],
    },
    {
        ...workshop, id:3, name:'兩隻手', plate:top, lever:true, gate:gateAt(-.24),
        intro:'往上靠近把手，按住互動鍵，再按留守。放手就會關門。',
        task:'只拉一次把手', target:5.9,
        walls:[sideWall, {x:-1.93,z:2.56,halfX:1.44,halfZ:.25},
            {x:2.15,z:-1.59,halfX:.36,halfZ:1.79}],
    },
    {
        ...workshop, id:4, name:'錯開半拍', maxEchoes:2, gate:gateAt(-1.8),
        intro:'一人踩板。等光束熄滅再過，或多錄一人按住斷電桿。',
        task:'只用 1 名分身', target:5.55,
        walls:[sideWall,{x:4.1,z:-2.54,halfX:.27,halfZ:1.61}],
        // Safe from 0.25 to 1.75 s, live until 3.75 s, then repeat every 3.5 s.
        beam:{ x:2.72, period:420, from:210, until:450 },
        power:{ x:.62, z:.9, halfX:.88, halfZ:.88 },
    },
    {
        ...workshop, id:5, name:'三人交班', maxEchoes:2, gate:gateAt(-1.8),
        intro:'第一人上踩外板，第二人穿外門後往上踩內板，最後由你取錶。',
        task:'本體不撞門', target:6.25,
        inner:{ x:.52,z:-2.88,halfX:1.1,halfZ:1.06 },
        innerGate:gateAt(2.84),
        walls:[sideWall,{x:4.18,z:3.03,halfX:.27,halfZ:1.12}],
    },
    ...operations,...finale,
];

export const regions=[...new Set(levels.map(l=>l.region))];
export const maxStars=levels.length*3;

// The source of each link can be a floor plate or a held switch.
export function links(level) {
    if (level.devices) return level.devices;
    const result = [{tile:level.plate, gate:level.gate, lever:!!level.lever}];
    if (level.inner) result.push({tile:level.inner, gate:level.innerGate, lever:false});
    if (level.power) result.push({tile:level.power, lever:true});
    return result;
}

export function beamCycle(beam, tick) {
    const elapsed = (tick - beam.from + beam.period) % beam.period;
    const active = elapsed < beam.until - beam.from;
    return { active, remaining:(active ? beam.until-beam.from : beam.period)-elapsed };
}

export function divider(level, gate=level.gate) {
    const { floor } = level;
    const top = gate.z - gate.halfZ, bottom = gate.z + gate.halfZ;
    return [[floor.back, top], [bottom, floor.front]].map(([a, b]) => ({
        x: gate.x, z: (a + b) / 2, halfX: gate.halfX, halfZ: (b - a) / 2,
    }));
}
