// Room definitions are plain data. Coordinates are in floor units, patrol
// keyframes in ticks, and angles in degrees clockwise from the right.
const start={x:-5.4,z:.9};
const floor={left:-7.65,right:7.65,back:-4.15,front:4.15};
const watch={x:5.75,z:.9,reach:1.63};
const exit={x:6.15,z:-3.38,halfX:1.32,halfZ:.84};
const rect=(x,z,halfX,halfZ)=>({x,z,halfX,halfZ});
const tile=(x,z)=>rect(x,z,.99,1.02);
const bell=(x,z,duration=460)=>({tile:tile(x,z),duration});
const gate=(name,x,z,at,identity=false)=>({
    name,tile:tile(x,z),gate:{...rect(at,.9,.28,1.36),identity},
});
const cut=(name,x,z,at,bottom=at)=>({
    name,tile:tile(x,z),lever:true,laser:{x:at,z:-4.15,endX:bottom,endZ:4.15},
});
const guard=(x,z,half,hears=[],keyframes=[[0,x,z,90]])=>({
    half, range:8, hears, keyframes,
});
const screen=x=>rect(x,-2.47,.23,1.68);
const hall=x=>rect(x,-1.79,.33,1.65);
const base={
    version:1,start,watch,exit,floor,maxEchoes:2,region:'雨夜畫廊',loot:'名畫',pickup:'取畫',
    bells:[],guards:[],devices:[],walls:[],task:'全隊零警戒',challenge:'unseen',
};
const vault={...base,region:'中央金庫',loot:'鑽石',pickup:'取鑽',maxEchoes:3,
    task:'本體不撞門',challenge:'clean'};
const atrium=[screen(-3.97),screen(-1.23),screen(.85)];
const rightTurn=[[0,0,-1.86,90],[210,.48,-1.86,90],[302,.64,-1.86,-90],
    [637,-.66,-1.86,-90],[745,-.48,-1.86,90],[960,0,-1.86,90]];

export const operations=[
    {
        ...base,id:6,name:'紅色視線',target:7.25,
        intro:'按開始等警衛轉身，沿走廊往右取畫。紅區內滿 0.4 秒就會被抓。',
        roles:[],walls:[hall(-3.55),hall(3.64)],guards:[guard(0,-1.86,33,[],rightTurn)],
    },
    {
        ...base,id:7,name:'牆後一步',target:5.9,
        intro:'一路向右穿過兩道窄光。中間的牆會清空警戒，別在紅區停下。',
        task:'兩次脫離視線',challenge:'breaks',roles:[],
        walls:[rect(-2.83,-.72,1.87,.13),rect(0,-.72,.54,.13),rect(2.83,-.72,1.87,.13)],
        guards:[guard(0,-3.48,43)],
    },
    {
        ...base,id:8,name:'大廳的鈴',target:6.7,
        intro:'往上靠近鈴，按「敲鈴」再「留守」。下一輪等警衛轉頭再向右取畫。',
        roles:['敲鈴'],bells:[bell(-5.4,-2.78)],guards:[guard(-1.7,-2.9,29,[0])],
        walls:[screen(-3.7),hall(2.14),rect(.84,3.36,1.6,.32)],
    },
    {
        ...base,id:9,name:'兩次回頭',target:7.65,
        intro:'兩人分別引開左右警衛。第一人往上敲左鈴，第二人穿過第一道視線再上去敲右鈴。',
        roles:['敲左鈴','敲右鈴'],bells:[bell(-5.4,-2.73,480),bell(-.16,-2.73,423)],
        guards:[guard(-2.68,-2.72,22,[0]),guard(2.35,-2.66,22,[1])],walls:atrium,
    },
    {
        ...base,id:10,name:'盲角取畫',target:7.2,
        intro:'敲鈴讓兩人轉頭。第二人跑到中央再往上踩板，本體趁機穿門取畫。',
        roles:['敲鈴','開畫庫'],bells:[bell(-5.4,-2.82,687)],
        devices:[gate('畫庫板',-.08,-2.76,2.45)],
        guards:[guard(-2.63,-2.66,22,[0]),guard(3.89,-2.71,24,[0],[[0,3.89,-2.71,68],[480,4.25,-2.71,72],[960,3.89,-2.71,68]])],
        walls:[screen(-4),screen(-1.33),rect(-1.92,3.01,1.93,.29)],
    },
    {
        ...vault,id:11,name:'斷電',target:5.8,
        intro:'往上走，按住斷電桿再留守。下一輪等雷射熄滅，向右取鑽。',
        roles:['斷電'],devices:[cut('斷電桿',-5.4,-2.81,.1)],
        task:'只拉一次斷電桿',challenge:'once',
        walls:[screen(-3.3),rect(-2.02,2.7,1.77,.29),hall(2.62)],
    },
    {
        ...vault,id:12,name:'先開哪扇',target:6.6,
        intro:'先按住起點上方的外門把手，第二人穿過外門後往下踩板開內門。',
        roles:['拉把手','踩內板'],
        devices:[{...gate('外門把手',-5.4,-2.72,-2.1),lever:true},gate('內板',.42,2.92,2.92)],
        walls:[rect(.35,-2.03,1.29,.3),rect(4.06,3.16,.33,1)],
    },
    {
        ...vault,id:13,name:'交叉光束',target:6.05,
        intro:'先到左上切斷紅線，再派一人往右下切斷紫線。兩條都熄滅才能通過。',
        roles:['紅線斷電','紫線斷電'],task:'兩桿各按一次',challenge:'once',
        devices:[cut('紅線桿',-5.4,-2.84,1.02,3.28),cut('紫線桿',-1.51,2.93,3.28,1.02)],
        walls:[screen(-3.65),rect(-3.24,3.16,.23,1),rect(.08,3.16,.23,1)],
    },
    {
        ...vault,id:14,name:'只認本體',target:6.05,
        intro:'白色身分門只讓本體通過。分身在門外踩住上方踏板、按住右下斷電桿。',
        roles:['開身分門','斷電'],devices:[gate('辨識板',-5.4,-2.83,.1,true),cut('斷電桿',-2.12,2.97,3.26)],
        walls:[screen(-3.5),rect(-3.79,3.12,.22,1.05),rect(1.75,-1.83,1.04,.26)],
    },
    {
        ...vault,id:15,name:'午夜換班',target:7.7,
        intro:'上方敲鈴，中央斷電，過雷射後向上踩板。敲鈴者也能走上方側廊兼任斷電。',
        roles:['敲鈴','斷電','開金庫'],task:'最多 2 名分身',challenge:'duo',
        bells:[bell(-5.4,-2.89,420)],
        guards:[guard(-2.05,-1.09,35,[0],[[0,-2.05,-1.09,90],[500,-2.05,-1.09,90],[730,-1.98,-1.09,96],[960,-2.05,-1.09,90]])],
        devices:[{...cut('斷電桿',-.12,-1.74,.975),tile:rect(-.12,-1.74,.83,1.32)},
            {...gate('金庫板',2.35,-2.52,4.1),tile:rect(2.35,-2.52,.98,1.25)}],
        walls:[rect(-2.62,-2.08,1.66,.17),rect(-2.24,2.9,2.05,.29)],
    },
];

export { vault, rect, tile, bell, gate, cut, guard, screen, hall };
