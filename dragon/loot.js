// One letter per physical card. A lowercase m is a moon dealt in the final round.
const items=[
    ['G','金幣',6,'直接得分。貪婪商人很難拒絕一袋金幣。','#ffd165'],
    ['C','王冠',2,'每三頂王冠湊成皇家套裝，額外獲得 15 分。','#ff9989'],
    ['E','龍蛋',1,'與一顆火焰寶石配對，孵出幼龍，額外獲得 10 分。','#65efd7'],
    ['F','火焰寶石',3,'每顆能孵化一枚龍蛋，額外獲得 10 分。','#ff9961'],
    ['X','詛咒寶箱',-6,'每只扣 6 分。配一瓶聖水額外加 15 分，寶箱變為正 9 分。','#d49aff'],
    ['H','聖水',2,'每瓶可淨化一只詛咒寶箱，該組額外獲得 15 分。','#79dfff'],
    ['M','月晶',4,'最後一輪發出的月晶翻倍為 8 分。配星盤再加 8 分。','#97baff'],
    ['T','龍牙',4,'與一枚龍鱗配對，鑄出龍甲，額外獲得 7 分。','#ffe5ac'],
    ['S','龍鱗',2,'與一顆龍牙配對，鑄出龍甲，額外獲得 7 分。','#9ae68b'],
    ['A','星盤',2,'每組星盤和月晶額外獲得 8 分，末輪只翻倍月晶本身。','#ffd16d'],
    ['W','銀聖杯',4,'與火羽配成鳳凰祭器，額外獲得 9 分。','#ffaece'],
    ['P','火羽',2,'與一只銀聖杯配對，額外獲得 9 分。','#ff7770'],
];
export const loot=Object.fromEntries(items.map(([id,name,value,tip,ink],art)=>[id,{id,name,value,tip,ink,art}]));
export const keys=Object.keys(loot);
export const card=k=>loot[k.toUpperCase()];
export const price=k=>k==='m'?8:card(k).value;
export const sets=[
    {name:'皇家套裝',recipe:'CCC',bonus:15},
    {name:'幼龍孵化',recipe:'EF',bonus:10},
    {name:'聖水解咒',recipe:'XH',bonus:15},
    {name:'龍甲鑄成',recipe:'TS',bonus:7},
    {name:'星月交輝',recipe:'AM',bonus:8},
    {name:'鳳凰祭器',recipe:'WP',bonus:9}
];
export function tally(hand){
    const counts=Object.fromEntries(keys.map(k=>[k,0]));
    let base=0;
    for(const k of hand){
        counts[k.toUpperCase()]++;
        base+=price(k);
    }
    const groups=sets.map(({recipe})=>recipe==='CCC'?Math.floor(counts.C/3):Math.min(counts[recipe[0]],counts[recipe[1]]));
    const bonus=groups.reduce((n,q,i)=>n+q*sets[i].bonus,0);
    return {base,counts,bonus,groups,total:base+bonus,curse:counts.X-groups[2]};
}
export function gain(hand,extra){
    const before=tally(hand),after=tally(hand+extra);
    const combos=[];
    after.groups.forEach((n,i)=>{
        for(let j=before.groups[i];j<n;j++)combos.push(sets[i]);
    });
    return {after,points:after.total-before.total,combos};
}
export function missing(hand){
    const {counts:c}=tally(hand),wants=[];
    if(c.C%3===2)wants.push('C');
    for(const {recipe:[a,b]} of sets.slice(1)){
        if(c[a]>c[b])wants.push(b);
        if(c[b]>c[a])wants.push(a);
    }
    if(wants.includes('H'))return ['H',...wants.filter(x=>x!=='H')];
    return wants;
}
export function piles(deal,mask){
    if(!Number.isInteger(mask)||mask<1||mask>=(1<<deal.length)-1)throw Error('Both piles need treasure');
    const out=['',''];
    for(let i=0;i<deal.length;i++)out[mask&(1<<i)?0:1]+=deal[i];
    return out;
}
// Two complementary masks describe the same split. Keep the first card in A here.
export function* splits(deal){
    for(let mask=1;mask<(1<<deal.length)-1;mask+=2)yield mask;
}
export function resolve(hands,deal,mask,chooser,pick){
    if(![0,1].includes(chooser)||![0,1].includes(pick))throw Error('Invalid seat or pile');
    const groups=piles(deal,mask);
    const won=chooser===pick?groups:[groups[1],groups[0]];
    return {won,hands:won.map((cards,i)=>hands[i]+cards),gains:won.map((cards,i)=>gain(hands[i],cards))};
}
