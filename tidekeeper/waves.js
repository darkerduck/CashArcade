import {Tide,HZ} from './engine.js';
import {reefs,species} from './reefs.js';

// Gate decisions measured in seconds from release. These are reference
// routes for generating and checking puzzles, never inputs to a live game.
const layouts=[
    ['A'],['A'],['AC'],['FAB'],['A',2.5,'A'],['FBC',5.6,'B'],
    ['',5.5,'A'],['F'],['AF'],['AF'],['ABF'],['CF',6.5,'AB'],
    ['AF'],['',6,'AF'],['',3,'F'],['AB',2,'F'],['FAB'],['BC',6.2,'BF'],
    ['A'],['AC'],['A',4,'B'],['A',2.2,'B'],['B',8.1,'CF'],['AB',4.3,'C'],
    ['',2.5,'A'],['A',4.9,'B'],['A',3.5,'B'],['B',1.9,'F',4,'A'],['AB',7.2,'C'],['ABF',6.55,'AB'],
];
export const currents=[
    {name:'淺灘',routes:[1,2,3],slack:10},
    {name:'珊瑚',routes:[4,5,6],slack:8},
    {name:'迴潮',routes:[7,8,9,10,11,12],slack:6},
    {name:'海扇',routes:[13,14,15,16,17,18],slack:5},
    {name:'雙生',routes:[19,20,21,22,23,24],slack:4},
    {name:'時鐘',routes:[25,26,27,28,29,30],slack:3},
];
export const STRETCH=3;
const finale=[5,6,11,12,15,16,18,21,22,23,24,25,26,27,28,29,30];
export const difficulty=wave=>Math.min(currents.length-1,Math.floor((wave-1)/STRETCH));

// One random stream per wave. Re-entering a checkpoint needs no earlier maps.
function stream(seed,wave){
    let x=(seed^Math.imul(wave,0x9e3779b1))>>>0;
    return n=>{
        x=(x+0x6D2B79F5)>>>0;
        let z=Math.imul(x^(x>>>15),1|x);
        z^=z+Math.imul(z^(z>>>7),61|z);
        return Math.floor((((z^(z>>>14))>>>0)/4294967296)*n);
    };
}
function template(seed,wave) {
    const tier=difficulty(wave);
    const repeat=wave>currents.length*STRETCH;
    const pool=repeat?finale:currents[tier].routes;
    const round=repeat?wave-currents.length*STRETCH-1:(wave-1)%STRETCH;
    const index=Math.floor(round/pool.length);
    const pick=stream(seed,100+tier+index+(repeat?1000:0));
    const deck=[...pool];
    for(let i=deck.length-1;i>0;i--){
        const j=pick(i+1);
        [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    return deck[round%pool.length]-1;
}
const keys=s=>Array.from(s,k=>k==='F'?'power':k);
function route(id){
    const [first,at,next,again,last]=layouts[id];
    const steps=[{tick:0,keys:keys(first)}];
    if(at)steps.push({tick:Math.round(at*HZ),keys:keys(next)});
    if(again)steps.push({tick:Math.round(again*HZ),keys:keys(last)});
    return steps;
}
function vary(reef,steps,pick,tier){
    const flip=pick(2);
    const shift=pick(45)-22;
    for(const n of Object.values(reef.nodes)){
        const dx=n.arms?26:15;
        n.x+=pick(2*dx+1)-dx;
        n.y=Math.max(55,Math.min(425,(flip?480-n.y:n.y)+shift+pick(19)-9));
    }
    // Each fork can send its two channels to opposite sides. Moving just the
    // two endpoints keeps the graph connected without crossing other lanes.
    for(const n of Object.values(reef.nodes)){
        if(!n.arms)continue;
        const [a,b]=n.arms.map(id=>reef.nodes[id]);
        if(a.arms||b.arms||Math.abs(a.x-b.x)>65)continue;
        const shared=n.arms.some(id=>Object.values(reef.nodes).some(m=>m!==n&&m.arms?.includes(id)));
        if(!shared && pick(2))[a.y,b.y]=[b.y,a.y];
    }
    // Vary starting settings and the matching route as a pair.
    // Linked gates must be varied as a single control.
    const controls=Object.keys(reef.nodes).filter(g=>reef.nodes[g].arms && g!==reef.spring?.gate
        && (!reef.link?.includes(g)||g===reef.link[0]));
    if(controls.length){
        const gate=controls[pick(controls.length)];
        const pair=reef.link?.includes(gate)?reef.link:[gate];
        const first=steps[0].keys;
        const prior=first.findIndex(k=>pair.includes(k));
        if(prior===-1 || first.some(k=>!pair.includes(k) && k!=='power') || steps.length>1){
            for(const name of pair)reef.nodes[name].out^=1;
            if(prior>=0)first.splice(prior,1);else first.push(gate);
        }
    }
    for(const g of reef.groups){
        const n=pick(3)-1;
        // Every fish group retains a leader and at least one follower.
        const count=Math.max(2,Math.min(5,g.count+n));
        const gap=Math.max(g.kind==='fish'?54:65,g.gap+pick(11)-5);
        g.count=count;g.gap=gap;
        g.first=Math.max((count-1)*gap+14,g.first+pick(31)-15);
        if(g.delay)g.delay=Math.max(.3,g.delay+(pick(5)-2)*.1);
    }
    // On indirect routes any downstream drifter can take the same home.
    // Avoid replacing fish leaders, turtles, and animals with a special inlet.
    if(tier>=3 && !reef.current && !reef.puffer && !reef.groups.some(g=>g.kind==='horse') && pick(2)){
        for(const g of reef.groups)if(g.kind==='jelly')g.kind='horse';
        for(const n of Object.values(reef.nodes))if(n.kind==='jelly')n.kind='horse';
    }
    if(reef.urchin)reef.urchin.clearAt+=(pick(9)-4)*.1;
}
export function verifyRoute(reef,steps,timing=0){
    const game=new Tide(-1,reef);
    if(game.agents.some(a=>a.d<0||game.channels[a.edge].length-a.d<45))return null;
    for(const {tick,keys} of steps){
        if(tick)game.advance((tick+timing-game.ticks)/HZ);
        for(const key of keys)if(!game.switch(key))return null;
        if(!tick)game.play();
    }
    game.advance(45);
    return game.state==='won'?game.time:null;
}
function instruction(step){
    const actions=step.keys.map(k=>k==='power'?'切換強弱':'轉 '+k+' 閘').join('、');
    if(!step.tick)return actions?'放流前先'+actions+'。':'保持原樣放流。';
    return '放流約 '+Number((step.tick/HZ).toFixed(2))+' 秒時'+actions+'。';
}
function prepare(reef,steps,slack){
    // Leave room for every member of the largest possible queue. A tight
    // shell can otherwise push the last fish backwards through its gate.
    const homes=Object.values(reef.nodes).filter(n=>!n.to&&!n.arms);
    if(homes.some((a,i)=>homes.slice(i+1).some(b=>Math.hypot(a.x-b.x,a.y-b.y)<100)))return false;
    if(reef.shell){
        const edge=new Tide(-1,reef).channels[reef.shell.edge];
        const kind=reef.nodes[edge.to].kind;
        const count=reef.groups.filter(g=>g.kind===kind).reduce((n,g)=>n+g.count,0);
        if(edge.length*reef.shell.position<50+(count-1)*(kind==='fish'?42:54)+32)return false;
    }
    // Require a real solution and enough room for early or late input.
    const runs=steps.length>1?[-18,0,18]:[0];
    const times=runs.map(offset=>verifyRoute(reef,steps,offset));
    if(times.includes(null))return false;
    reef.limit=Math.ceil(Math.max(...times))+slack;
    if(verifyRoute(reef,[{tick:0,keys:[]}]))return false;
    reef.par=steps.reduce((n,s)=>n+s.keys.length,0);
    reef.tip=steps.map(instruction).join('');
    reef.hint=reef.groups.map(g=>species[g.kind].name+' ×'+g.count).join('、')+'。'+
        (steps.length>1?'留意放流後的轉閘時機。':'可以先調整水道再放流。');
    return true;
}
export function makeWave(seed,wave) {
    const tier=difficulty(wave);
    const id=template(seed,wave);
    const pick=stream(seed,wave);
    const mixed=wave>currents.length*STRETCH;
    const slack=wave>=24?2:currents[tier].slack;
    for(let attempt=0;attempt<=10;attempt++){
        const reef=structuredClone(reefs[id]),steps=route(id);
        if(attempt<10)vary(reef,steps,pick,tier);
        reef.limit=40;
        if(!prepare(reef,steps,slack))continue;
        return {reef,steps,tier,layout:id,slack,mixed};
    }
    throw new Error('找不到可完成的水道 '+(id+1));
}
