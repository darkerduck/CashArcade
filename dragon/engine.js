import {tally,piles,resolve} from './loot.js';
import {choose,divide} from './rivals.js';
import {stages,draw,contestants,cupDeals} from './deals.js';

export const modes=['story','cup','duo'];
export const titles={story:'冒險戰役',cup:'隨機錦標賽',duo:'同機雙人'};
const validSeed=n=>Number.isInteger(n)&&n>=0&&n<=4294967295;
export const divider=g=>g.first^(g.log.length%2);
export const chooser=g=>1-divider(g);
export const deal=g=>g.deals[g.log.length];
export const last=g=>g.log.length===g.deals.length-1;
export const bit=(layout,side)=>layout.reduce((m,x,i)=>x===side?m|(1<<i):m,0);
export const complete=g=>g.layout.includes(1)&&g.layout.includes(2)&&!g.layout.includes(0);
export const seat=g=>g.phase==='split'?divider(g):chooser(g);
export const totals=g=>g.hands.map(h=>tally(h).total);
export function outcome(g){
    const [a,b]=totals(g),margin=a-b;
    return {totals:[a,b],margin,stars:margin>0?1+Number(margin>=4)+Number(margin>=8):0};
}
function layoutFor(deal,mask){
    return [...deal].map((_,i)=>(mask&(1<<i))?1:2);
}
function prepare(g){
    g.layout=Array(deal(g).length).fill(0);
    g.phase='split';
    if(g.mode!=='duo'&&divider(g)===1){
        g.layout=layoutFor(deal(g),divide(g.rival,g.hands[1],g.hands[0],deal(g),last(g)));
        g.phase='choose';
    }
}
function begin(g){
    g.log=[];g.hands=['',''];
    if(g.mode==='cup'){
        const n=g.results.length;
        g.first=n%2;g.deals=cupDeals(g.seed,n);
        g.rival=g.roster[n];
    }
    prepare(g);
    return g;
}
export function start(mode,opts={}){
    if(mode==='story'){
        if(!Number.isInteger(opts.id)||!stages[opts.id])throw Error('Unknown table');
        const {id,deals,rival,first}=stages[opts.id];
        return begin({mode,id,deals,rival,first});
    }
    if(!validSeed(opts.seed))throw Error('Invalid seed');
    const seed=opts.seed;
    if(mode==='cup')return begin({mode,seed,results:[],roster:contestants(seed)});
    if(mode==='duo'&&[2,4,6].includes(opts.length)&&[0,1].includes(opts.first)){
        return begin({mode,seed,deals:draw(seed,opts.length),first:opts.first,length:opts.length});
    }
    throw Error('Invalid game');
}
export function move(g,index,side){
    if(g.phase!=='split'||!Number.isInteger(index)||index<0||index>=g.layout.length||![0,1,2].includes(side)||side===g.layout[index])return false;
    g.layout[index]=side;
    return true;
}
export function submit(g){
    if(g.phase!=='split'||!complete(g))return false;
    g.phase='choose';
    if(g.mode!=='duo'){
        const pick=choose(g.rival,g.hands[1],g.hands[0],piles(deal(g),bit(g.layout,1)),last(g));
        return take(g,pick);
    }
    return true;
}
export function take(g,pick){
    if(g.phase!=='choose'||![0,1].includes(pick))return false;
    const mask=bit(g.layout,1),cards=deal(g),seat=chooser(g);
    const {won,hands,gains}=resolve(g.hands,cards,mask,seat,pick);
    g.log.push({mask,pick,seat,won,gains});
    g.hands=hands;
    g.phase='reveal';
    return true;
}
export function advance(g){
    if(g.phase!=='reveal')return false;
    if(g.log.length<g.deals.length)prepare(g);
    else g.phase='end';
    return true;
}
export function nextMatch(g){
    if(g.mode!=='cup'||g.phase!=='end'||g.results.length>=2)return false;
    g.results.push(g.log.map(({mask,pick})=>[mask,pick]));
    begin(g);
    return true;
}

// Both parallel tables in a cup round see exactly the same deals.
export function simulate(a,b,deals,first){
    let hands=['',''];
    const types=[a,b];
    deals.forEach((s,n)=>{
        const d=first^(n%2),c=1-d,end=n===deals.length-1;
        const mask=divide(types[d],hands[d],hands[c],s,end);
        const pick=choose(types[c],hands[c],hands[d],piles(s,mask),end);
        hands=resolve(hands,s,mask,c,pick).hands;
    });
    return hands.map(h=>tally(h).total);
}
export function ladder(g){
    const table=[-1,...g.roster].map((rival,i)=>({i,rival,points:0,diff:0,total:0,played:0}));
    function match(i,j,[a,b]){
        for(const [who,score,other] of [[i,a,b],[j,b,a]]){
            const row=table[who];
            row.played++;
            row.points+=score>other?3:score===other?1:0;
            row.diff+=score-other;
            row.total+=score;
        }
    }
    const history=g.results.slice();
    if(g.phase==='end')history.push(g.log.map(({mask,pick})=>[mask,pick]));
    history.forEach((actions,n)=>{
        const cards=cupDeals(g.seed,n),foe=n+1;
        let hands=['',''];
        actions.forEach(([m,p],k)=>{hands=resolve(hands,cards[k],m,1-((n+k)%2),p).hands;});
        match(0,foe,hands.map(h=>tally(h).total));
        const a=(n+1)%3+1,b=(n+2)%3+1;
        match(a,b,simulate(table[a].rival,table[b].rival,cards,n%2));
    });
    const compare=(a,b)=>b.points-a.points||b.diff-a.diff||b.total-a.total;
    table.sort(compare);
    table.forEach((r,i)=>{r.rank=i&&compare(r,table[i-1])===0?table[i-1].rank:i+1;});
    return table;
}

// Serialize decisions, never trust stored scores, collections or computer choices.
export function snapshot(g){
    const {mode,id,seed,length}=g,opts=mode==='story'?{id}:mode==='cup'?{seed}:{seed,length,first:g.first};
    return {mode,opts,previous:g.results||[],log:g.log.map(({mask,pick})=>[mask,pick]),phase:g.phase,layout:g.layout.slice()};
}
function replay(g,log,phase){
    if(!Array.isArray(log)||log.length>g.deals.length)throw Error('Too many rounds');
    log.forEach((step,i)=>{
        if(!Array.isArray(step)||step.length!==2||!deal(g))throw Error('Invalid action');
        const [mask,pick]=step;
        piles(deal(g),mask);
        if(g.phase==='split'){
            g.layout=layoutFor(deal(g),mask);
            submit(g);
        }
        if(g.phase==='choose')take(g,pick);
        const entry=g.log[i];
        if(!entry||entry.mask!==mask||entry.pick!==pick)throw Error('Invalid decision');
        if(i<log.length-1||phase!=='reveal')advance(g);
    });
}
export function restore(data){
    const g=start(data.mode,data.opts);
    if(!Array.isArray(data.previous)||data.previous.length>(g.mode==='cup'?2:0))throw Error('Invalid tournament');
    for(const log of data.previous){
        replay(g,log,'end');
        if(!nextMatch(g))throw Error('Unfinished match');
    }
    replay(g,data.log,data.phase);
    const a=data.layout;
    if(!Array.isArray(a)||a.length!==g.layout.length||a.some(v=>![0,1,2].includes(v)))throw Error('Bad layout');
    if(g.phase==='split'){
        g.layout=a.slice();
        if(data.phase==='choose'&&g.mode==='duo')submit(g);
    }
    if(g.phase!==data.phase||g.layout.some((v,i)=>v!==a[i]))throw Error('Invalid turn');
    return g;
}
