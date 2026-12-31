import {tally,piles,splits} from './loot.js';

export const rivals=[
    {name:'洛可',title:'貪婪商人',tell:'看到金幣就心動，常忽略湊套的價值。',quote:'閃閃發亮的那堆，歸我！',color:'#ff9d68'},
    {name:'薇拉',title:'皇家收藏家',tell:'偏愛王冠，也願意為完成套裝讓利。',quote:'少了這一件，我怎麼睡得著？',color:'#e5a1ff'},
    {name:'奇奇',title:'騙術師',tell:'喜歡截走你缺的牌，尤其是解咒用的聖水。',quote:'你盯著哪一堆，我就挑哪一堆。',color:'#63eadd'},
    {name:'布隆',title:'龍甲鐵匠',tell:'優先收龍牙和龍鱗，不喜歡未解咒的寶箱。',quote:'好鋼難得，這兩手可不能空著。',color:'#bade88'},
    {name:'蘇芮',title:'觀星師',tell:'收集星盤和月晶，末輪格外在意分差。',quote:'月亮一升起，天秤就會傾斜。',color:'#a5caff'},
    {name:'維爾',title:'赤龍男爵',tell:'精算雙方得失，也會保留下一輪能湊套的牌。',quote:'你拿多少，和我拿多少一樣重要。',color:'#ff808e'}
];
// All six policies receive only public hands, the current deal and whether it is the last round.
// The values below model the rival's preferences. They never affect actual points.
function preferences(type,hand,last){
    const {counts:c,base,bonus,total,curse}=tally(hand);
    switch(type){
        case 0:return {牌面分數:base,套裝加分:bonus*.2,金幣誘惑:c.G*6};
        case 1:return {入袋分數:total,套裝偏好:bonus*.38,王冠收藏:4*c.C};
        case 2:return {入袋分數:total,聖水與龍蛋:.9*(c.H+c.E)};
        case 3:return {入袋分數:total,龍甲材料:3*(c.T+c.S),避開詛咒:-4*curse};
        case 4:return {入袋分數:total,星盤收藏:3*c.A,月晶收藏:2*c.M};
        case 5:{
            if(last)return {入袋分數:total};
            const waiting=Math.abs(c.E-c.F)+Math.abs(c.T-c.S)+Math.abs(c.W-c.P)+Math.abs(c.A-c.M);
            return {入袋分數:total,保留配對機會:1.4*waiting,累積王冠:2*(c.C%3),囤積聖水:2*c.H};
        }
        default:throw Error('Unknown rival');
    }
}
function factors(type,mine,theirs,last){
    const denial=[.04,.16,1.32,.35,last?1:.58,1][type];
    return {...preferences(type,mine,last),壓低你的得分:-denial*tally(theirs).total};
}
const sum=f=>Object.values(f).reduce((a,b)=>a+b,0);
function assess(type,mine,theirs,last){
    return sum(factors(type,mine,theirs,last));
}
// Explain the actual decision by comparing it with the other possible allocation.
export function reason(type,mine,theirs,taken,left,last){
    const a=factors(type,mine+taken,theirs+left,last);
    const b=factors(type,mine+left,theirs+taken,last);
    if(Math.abs(sum(a)-sum(b))<1e-8)return '兩堆評價相同，先選 A 堆';
    return Object.keys(a).sort((x,y)=>(a[y]-b[y])-(a[x]-b[x]))[0];
}
export function choose(type,mine,theirs,groups,last){
    const scores=groups.map((p,i)=>assess(type,mine+p,theirs+groups[1-i],last));
    return scores[0]>=scores[1]?0:1;
}
export function divide(type,mine,theirs,deal,last){
    let top=-Infinity,best=0;
    for(const mask of splits(deal)){
        const pair=piles(deal,mask);
        const possible=pair.map((p,i)=>assess(type,mine+p,theirs+pair[1-i],last));
        const low=Math.min(...possible),high=Math.max(...possible);
        const risk=[.22,.12,.2,.1,.06,0][type];
        const score=low+risk*(high-low);
        if(score>top+.00001){top=score;best=mask;}
    }
    return best;
}
