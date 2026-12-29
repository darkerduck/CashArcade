import { vault, rect, tile, bell, gate, cut, guard, screen, hall } from './operations.js';

// The relay drives a gate from either end. Its exit interlock counts handoffs
// in the same uninterrupted stretch of power. A break resets that count.
const relay=(ax,az,bx,bz,at,count=1,name='接力')=>({
    ...gate(name,ax,az,at),relay:{other:tile(bx,bz),count},
});
const lever=(x,z,delay=0)=>({name:'出口桿',tile:tile(x,z),exit:true,lever:true,delay});
const button=(x,z,at)=>({...gate('鎖定鈕',x,z,at),latch:true});
const delayed=d=>({...d,delay:60});
const stripe=(x,z)=>rect(x,z,.19,1.19);
const sky={...vault,region:'空中車站',district:'sky',task:'接力不中斷',challenge:'steady'};
const lab={...vault,region:'鏡像研究所',district:'lab',task:'消除一名分身',challenge:'erase'};
const sale={...vault,region:'零點拍賣會',district:'sale',maxEchoes:4,suggestedWait:2.5,task:'全隊零警戒',challenge:'unseen'};
const call={
    bells:[bell(-5.4,-2.89,480)],
    guards:[{...guard(-2.05,-1.09,35,[0],[[0,-2.05,-1.09,90],[500,-2.05,-1.09,90],[730,-1.98,-1.09,96],[960,-2.05,-1.09,90]]),range:3.4}],
};
const screenWall=rect(-4,-2.28,.2,1.87);
const bridge=rect(-2.54,-2.08,1.45,.17);

export const finale=[
    {
        ...sky,id:16,name:'月台交接',target:6.8,
        devices:[relay(-5.4,-2.7,-2.2,2.88,2.25),lever(-.1,-2.7)],
        walls:[rect(-1.62,-.86,1.57,.18),rect(3.75,3.32,.29,.86)],
        roles:['起踩再拉桿','下方接手'],
        cues:['往上踩 A，倒數剩 5 秒時向右，按住出口桿再留守。','往右下踩 B 留守，在分身 1 離開前接手。'],
        intro:'A、B 任一端都能開門。先踩一端，再讓另一人踩住另一端，前人才離開。交接一次才能離場。',
    },
    {
        ...sky,id:17,name:'末班車',target:6.9,
        devices:[relay(-5.4,2.91,-2.15,-2.72,2.76),lever(.43,2.91)],
        walls:[screen(-3.62),hall(.48),rect(1.25,-.46,1.14,.28)],
        roles:['下板再拉桿','上方接手'],
        cues:['下踩 A，倒數剩 4.5 秒時往右，按住出口桿留守。','沿走廊向右，穿過兩面隔牆往上踩 B 留守。'],
        intro:'下方先出發，上方接班。要在第一人放開 A 前踩穩 B。',
    },
    {
        ...sky,id:18,name:'不能空拍',target:7.95,
        devices:[relay(-5.4,-2.7,.25,2.89,-1.68),lever(-3.28,-2.68)],
        walls:[rect(-.33,-2.81,.52,1.32),rect(3.91,3.23,.33,.99)],
        roles:['上板再拉桿','過門接手'],
        cues:['上踩 A，倒數剩 4.5 秒時向右走兩格拉住出口桿。','等門打開後往右穿過，往下踩 B 留守，接替分身 1。'],
        intro:'B 在門的另一側。先留出足夠時間，讓下一輪的分身過門接手，再離開 A。',
    },
    {
        ...sky,id:19,name:'借過一下',target:6.95,
        devices:[relay(-2.17,2.88,.17,-2.68,3.44),lever(.43,2.88),cut('斷電桿',-5.4,-2.73,1.83)],
        walls:[screen(-3.66),rect(-3.83,3.22,.25,1)],
        roles:['下板再拉桿','上方接手','斷電'],
        cues:['右下踩 A，倒數剩 4 秒時往右走，按住出口桿。','跑到中央往上踩 B 留守，接手第一人的電路。','起點往上按住斷電桿，讓本體穿過雷射。'],
        intro:'下板交給上板，另一人從左上斷電。讓兩段通路都保持開啟。',
    },
    {
        ...sky,id:20,name:'雙向通行',target:7.95,suggestedWait:2.6,
        devices:[relay(-5.4,-2.71,-2.16,2.89,3.84,2),lever(.14,-2.72),
            {...gate('內門桿',.39,2.9,1.93),lever:true}],
        walls:[rect(-2.21,-1.92,.28,1.23)],
        roles:['A 再拉出口','B 再拉內門','回到 A'],
        cues:['上踩 A，倒數剩 5.5 秒時往下繞牆，到中上方拉出口桿。','右下踩 B 接手，倒數剩 4 秒時向右拉內門桿。','按「開始」等到剩 5 秒，再向上踩 A 留守，接回電路。'],
        intro:'這次要 A → B → A 兩次交接。前兩人各拉一根桿，最後一人留在 A。',
    },
    {
        ...lab,id:21,name:'白線以後',target:6.6,
        devices:[button(-5.4,-2.74,1.82)],erasers:[stripe(-3.37,-2.77)],
        walls:[rect(-2.46,-1.15,1.64,.23),hall(3.44)],
        roles:['按鈕後過線'],cues:['向上按一次鎖定鈕，再向右走過白線並留守。下一輪看分身消失。'],
        intro:'白線只消除下一輪的分身。本體可以穿過。先按一次鎖定鈕，分身消失後門仍開著。',
    },
    {
        ...lab,id:22,name:'最後一按',target:6.7,
        devices:[button(-1.9,2.89,2.07),lever(-5.4,-2.75)],erasers:[stripe(.02,2.9)],
        walls:[screen(-3.65),rect(-3.58,3.14,.19,1.05),hall(.12)],
        roles:['下按再過線','上方拉桿'],
        cues:['往右下找鎖定鈕，先按一次再向右穿白線。','往上按住出口桿並留守。持續開關要有人守著。'],
        intro:'白線會鬆開持續開關。下方鎖定鈕只按一下，上方出口桿則要一直按住。',
    },
    {
        ...lab,id:23,name:'半秒回音',target:6.9,suggestedWait:1,task:'本體不撞門',challenge:'clean',
        devices:[delayed({...gate('延遲桿',-5.4,-2.68,-.55),lever:true}),delayed(lever(1.86,2.86))],
        walls:[screen(-3.61),rect(3.4,3.22,.23,1.02),hall(2.5)],
        roles:['延遲開門','延遲開閘'],
        cues:['向上按住延遲桿並留守。持續半秒才會開門。','等綠燈再過門，到右下按住出口桿留守。'],
        intro:'倒數燈每格 0.1 秒。連續按住半秒才生效，中途放開會重置。',
    },
    {
        ...lab,id:24,name:'消失之前',target:7.55,suggestedWait:1.5,
        devices:[button(-5.4,2.9,3.9),delayed(cut('延遲桿',-5.4,-2.7,-.45)),lever(1.98,-2.65)],
        erasers:[stripe(-3.58,2.9)],walls:[screen(-3.44),hall(.45)],
        roles:['鎖定後過線','延遲斷電','右上開閘'],
        cues:['向下按一次鎖定鈕，向右穿過白線。','向上按住延遲桿留守，半秒後雷射熄滅。','晚一秒出發，穿過雷射，在金庫門前往上拉出口桿。'],
        intro:'消失前鎖定金庫門，另一人延遲斷電，再派第三人穿過雷射拉桿。',
    },
    {
        ...lab,id:25,name:'缺席的第四人',target:7.8,maxEchoes:4,suggestedWait:1.5,
        devices:[cut('斷電桿',-5.4,2.9,.41),gate('外板',-5.4,-2.75,-2.46),
            delayed(lever(-1.03,-2.67)),button(2.03,2.9,4.12)],
        erasers:[stripe(3.38,2.9)],walls:[rect(2.74,-2.76,.19,1.34)],
        roles:['下方斷電','上踩外板','中段拉桿','鎖定過線'],
        cues:['向下按住斷電桿並留守。','向上踩住外板留守。','過第一道門馬上往上走，按住延遲出口桿。','穿過雷射往下按鎖定鈕，再向右走過白線。'],
        intro:'四人分工。最晚出發的人穿過白線消失後，仍會留下已鎖定的門。',
    },
    {
        ...sale,id:26,name:'迎賓鈴',target:7.9,
        bells:[bell(-5.4,-2.73,600),bell(-.16,-2.73,423)],
        guards:[guard(-2.68,-2.72,22,[0]),guard(2.35,-2.66,22,[1])],
        walls:[screen(-3.97),screen(-1.23),screen(.85)],
        devices:[lever(-.16,2.88)],roles:['敲左鈴','敲右鈴','拉出口桿'],
        cues:['向上敲左鈴並留守。','等左鈴響，穿過第一道視線往上敲右鈴。','等左鈴響後直走到中央，往下拉出口桿。'],
        intro:'讓兩名警衛先後轉頭。中央右鈴的正下方還有一根出口桿。',
    },
    {
        ...sale,...call,id:27,name:'隔廳對調',target:7.9,
        devices:[relay(-.04,-2.7,-1.93,2.92,3.87),delayed(lever(2.34,-2.66))],
        walls:[screenWall,bridge,rect(1.24,3.11,.26,1.06)],
        roles:['敲鈴','上板再開閘','下方接手'],
        cues:['向上敲鈴引開警衛。','等響鈴，往右上踩 A。倒數剩 3 秒時向右拉出口桿。','按「開始」等到剩 5.3 秒，往右下踩 B 留守，接替上方 A。'],
        intro:'鈴聲轉移視線後，上下兩廳交換踏板。上廳的人接著去開出口。',
    },
    {
        ...sale,id:28,name:'兩邊都要有人',target:7.4,suggestedWait:0,task:'兩組不中斷',challenge:'steady',
        devices:[relay(-5.4,-2.7,-2.36,2.9,1.61,1,'藍組'),relay(-5.4,2.9,-2.36,-2.7,3.97,1,'紫組'),
            delayed(lever(.01,-2.67))],
        walls:[rect(-.18,3.35,.63,.28)],roles:['藍 A 再拉桿','紫 A 再離開','藍 B 接手','紫 B 接手'],
        cues:['上踩藍 A。倒數剩 5 秒時向右走過紫 B，再按住出口桿。','下踩紫 A，倒數剩 5 秒時往上離開踏板。','往右下踩藍 B 留守，接手藍組。','往右上踩紫 B 留守，接手紫組。'],
        intro:'藍、紫各要完成一次交接。先錄兩個 A 再錄兩個 B，兩側都要留人。',
    },
    {
        ...sale,...call,id:29,name:'最後的空檔',target:7.95,
        devices:[delayed(cut('延遲桿',-.13,-2.7,1.08)),button(2.47,2.8,4.13),lever(-2.18,2.9)],
        erasers:[stripe(3.54,2.9)],walls:[screenWall,bridge,rect(.25,3.23,.21,1.04)],
        roles:['引開警衛','延遲斷電','鎖定過線','拉出口桿'],
        cues:['先敲上方的鈴。','先等一秒，通過警衛後往右上按住延遲桿。','晚兩秒半出發，穿過雷射，右下按鎖定鈕再向右過線。','等鈴響，走到警衛下方按住出口桿留守。'],
        intro:'等半秒延遲結束才能穿越雷射。別讓拉出口桿的人走進白線。',
    },
    {
        ...sale,...call,id:30,name:'八秒共犯',target:7.85,
        devices:[{...cut('斷電桿',-.12,-1.74,.975),tile:rect(-.12,-1.74,.83,1.32)},
            {...relay(2.42,-1.01,2.42,2.93,4.09),tile:rect(2.42,-1.01,.85,.77)},
            {...lever(2.42,-3.13),tile:rect(2.42,-3.13,.86,.86)}],
        walls:[screenWall,bridge,rect(-2.42,2.94,1.94,.27)],
        roles:['敲鈴','斷電','A 再拉出口','B 接手'],
        cues:['上方敲鈴，引開警衛。','先等一秒，穿過警衛後往右上按住斷電桿。','等鈴響後往右過雷射，上踩 A。剩 2.5 秒時再往上拉出口桿。','晚兩秒出發，過雷射後往下踩住 B，接手分身 3。'],
        intro:'最後一案。先引開警衛、切斷雷射。第三人從 A 移到出口桿前，第四人要踩穩 B。',
    },
];
