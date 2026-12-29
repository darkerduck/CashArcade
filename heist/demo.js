import { UP, DOWN, RIGHT, USE, LIMIT, simulate } from './engine.js';

// Demonstrations go through the same collisions and input edges as a live
// attempt. They are only attached to the read-only replay controls.
export function demonstration(level, fast=false) {
    if (level.district) return finaleDemo(level);
    if (level.devices) return operationDemo(level,fast);
    const tape=()=>new Uint8Array(LIMIT);
    const first=level.id===2 ? tape().fill(DOWN,0,80) : tape().fill(UP,0,153);
    if (level.lever) first.fill(USE,153);
    const team=[first];
    let delay=0;
    if (level.power) {
        if (fast) team.push(tape().fill(RIGHT,0,246).fill(USE,246));
        else delay=174;
    }
    if (level.inner) {
        team.push(tape().fill(RIGHT,0,246).fill(UP,246,396));
        delay=84;
    }
    const body=tape().fill(RIGHT,delay,delay+456).fill(USE,delay+456,delay+468).fill(UP,delay+468,delay+606);
    return simulate(level,team,body);
}

// Absolute tick ranges [start,end). Each row is a separate eight-second
// input track, so demonstrations are also reproducible solver fixtures.
export function inputs(...actions) {
    const tape=new Uint8Array(LIMIT);
    for (const [start,end,key] of actions) {
        for (let tick=start; tick<end; tick++) tape[tick]|=key;
    }
    return tape;
}
function operationDemo(level,fast) {
    const ring=inputs([0,151,UP],[179,187,USE]);
    const plate=inputs([0,150,UP]);
    const cut=inputs([0,150,UP],[161,960,USE]);
    const lower=inputs([0,130,RIGHT],[130,217,DOWN],[230,960,USE]);
    const run=(delay=0)=>inputs([delay,delay+456,RIGHT],[delay+456,delay+468,USE],[delay+468,delay+606,UP]);
    const play=(team,body)=>simulate(level,team,body);
    switch (level.id) {
        case 6: return play([],run(185));
        case 7: return play([],run());
        case 8: return play([ring],run(155));
        case 9: return play([ring,inputs([146,356,RIGHT],[356,508,UP],[520,531,USE])],run(276));
        case 10: return play([ring,inputs([145,361,RIGHT],[361,510,UP])],run(229));
        case 11: return play([cut],run());
        case 12: return play([cut,inputs([0,303,RIGHT],[303,390,DOWN])],run(117));
        case 13: return play([cut,inputs([0,156,RIGHT],[156,239,DOWN],[245,960,USE])],run(44));
        case 14: return play([plate,lower],run());
        case 15: {
            const power=inputs([108,346,RIGHT],[258,353,UP],[359,960,USE]);
            const combo=inputs([0,151,UP],[179,187,USE],[190,402,RIGHT],[413,960,USE]);
            const key=inputs([192,514,RIGHT],[472,608,UP]);
            const offset=fast?0:36;
            const body=inputs([288+offset,744+offset,RIGHT],[767+offset,774+offset,USE],[774+offset,912+offset,UP]);
            return play(fast?[ring,power,key]:[combo,key],body);
        }
    }
}

// Tapes contain button edges, including the waits before a partner takes over.
// Each tape is recordable before the next teammate is added.
function finaleDemo(level) {
    const rise=[0,144,UP],drop=[0,80,DOWN],hold=from=>[from,LIMIT,USE];
    const top=inputs(rise,hold(155)), bottom=inputs(drop,hold(95));
    const bell=inputs(rise,[179,186,USE]);
    const rightLow=inputs([0,130,RIGHT],[130,210,DOWN]);
    const rightHigh=inputs([0,130,RIGHT],[130,274,UP]);
    const play=(delay,...tapes)=>simulate(level,tapes,
        inputs([delay,delay+456,RIGHT],[delay+456,delay+468,USE],[delay+468,delay+606,UP]));
    const power=inputs([108,346,RIGHT],[258,353,UP],hold(359));
    const lowerGate=inputs([201,336,RIGHT],[336,416,DOWN],hold(430));
    switch(level.id) {
        case 16: return play(126,inputs(rise,[360,572,RIGHT],hold(588)),rightLow);
        case 17: return play(168,inputs(drop,[420,653,RIGHT],hold(666)),rightHigh);
        case 18: return play(293,
            inputs(rise,[420,506,RIGHT],hold(520)),
            inputs([100,326,RIGHT],[326,406,DOWN]));
        case 19: return play(199,
            inputs([0,129,RIGHT],[129,209,DOWN],[480,584,RIGHT],hold(600)),
            inputs([0,223,RIGHT],[223,366,UP]),top);
        case 20: return play(319,
            inputs(rise,[300,444,DOWN],[444,665,RIGHT],[665,809,UP],hold(820)),
            inputs([0,130,RIGHT],[130,210,DOWN],[468,570,RIGHT],hold(578)),
            inputs([360,504,UP]));
        case 21: return play(75,inputs(rise,[158,167,USE],[180,296,RIGHT]));
        case 22: return play(131,
            inputs([0,140,RIGHT],[140,220,DOWN],[231,244,USE],[246,350,RIGHT]),top);
        case 23: return play(134,top,inputs([110,401,RIGHT],[401,480,DOWN],hold(490)));
        case 24: return play(218,
            inputs(drop,[100,108,USE],[116,221,RIGHT]),top,
            inputs([112,407,RIGHT],[407,552,UP],hold(562)));
        case 25: return play(245,bottom,inputs(rise),
            inputs([108,283,RIGHT],[283,426,UP],hold(430)),
            inputs([120,417,RIGHT],[417,497,DOWN],[510,517,USE],[524,602,RIGHT]));
        case 26: return play(276,bell,inputs([146,356,RIGHT],[356,508,UP],[520,531,USE]),
            inputs([160,370,RIGHT],[370,450,DOWN],hold(467)));
        case 27: return play(280,bell,
            inputs([142,357,RIGHT],[357,501,UP],[600,695,RIGHT],hold(710)),inputs([332,467,RIGHT],[467,547,DOWN]));
        case 28: return play(209,
            inputs(rise,[360,576,RIGHT],hold(587)),inputs(drop,[360,440,UP]),rightLow,rightHigh);
        case 29: return play(321,bell,inputs([108,320,RIGHT],[320,464,UP],hold(475)),
            inputs([292,607,RIGHT],[607,662,DOWN],[667,674,USE],[680,745,RIGHT]),lowerGate);
        case 30: return play(298,bell,power,
            inputs([192,505,RIGHT],[505,582,UP],[660,744,UP],hold(750)),
            inputs([235,548,RIGHT],[548,628,DOWN]));
    }
}
