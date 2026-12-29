export const ports=[
    {name:'星港碼頭',tip:'金色菱形標示必送急件'},
    {name:'霜月峽灣',tip:'逆時針行車，車尾甩向反方向'},
    {name:'赤潮水閘',tip:'閘門要在貨車抵達時開啟'},
    {name:'雷鳴高架',tip:'車頭經過亮藍軌道就會加速'},
    {name:'星砂群島',tip:'送到金色月台，每節加 50 分'},
    {name:'日出終站',tip:'混合風向、閘門、加速與雙月台'},
];
export const PER_PORT=5;
export const region=id=>Math.floor(id/PER_PORT);
export const GOLD_BONUS=50;

// Stops are launch bearings measured along the direction of travel.
// Priority numbers follow the manifest (1 is the car closest to the tail).
// Wind is signed acceleration across the harbor, in track units per s².
// Gate entries are [car, first opening in ticks], repeating every 240 ticks.
// A signed gold car number puts the extra platform before (-) or after (+) the main one.
export const contracts=[
    { name:'東岸急件', subtitle:'金色菱形是必送急件', speed:174, goal:4, width:62,
      stops:[-.96,1.44,3.91,6.48,9.06], loads:'NNNNN',
      priority:[2,5], limit:26, rush:14, combo:5 },
    { name:'渡輪接駁', subtitle:'追上移動中的渡輪', speed:187, goal:5, width:56,
      stops:[1.36,3.79,6.34,9.05,11.42,14.03], loads:'TNTTNT',
      priority:[1,4], limit:24, rush:16, precision:3 },
    { name:'逆風郵袋', subtitle:'海風吹向左側，留意偏移', speed:195, goal:5, width:51,
      stops:[2.44,4.97,7.41,9.96,12.71,15.22], loads:'NMNTMB',
      priority:[2,3,6], limit:22, rush:16, combo:6,
      winds:[-56,-56,-64,-64,-72,-72] },
    { name:'玻璃燈塔', subtitle:'右吹的海風與易碎貨', speed:203, goal:5, width:50,
      stops:[1.41,3.94,6.52,9.18,11.63,14.09], loads:'GNGMGF',
      priority:[1,3,5], limit:21, rush:15, precision:4,
      winds:[58,58,74,74,82,82] },
    { name:'破曉之前', subtitle:'每次抵站都可能轉風', speed:213, goal:6, width:48,
      stops:[1.98,4.61,7.25,9.84,12.34,14.88,17.50], loads:'TMBGTFX',
      priority:[2,4,7], limit:20, rush:16, combo:7,
      winds:[-70,70,84,-84,72,-80,90] },

    // 06–10 • travel counterclockwise, then reintroduce moving targets and wind.
    { name:'倒行初雪', subtitle:'認清逆向的金色車尾', reverse:true, speed:178, goal:4, width:61,
      stops:[1.24,3.68,6.17,8.57,11.01], loads:'NNNNN',
      priority:[1,4], limit:25, rush:14, combo:5 },
    { name:'浮冰郵差', subtitle:'向左追上浮冰月台', reverse:true, speed:188, goal:5, width:56,
      stops:[-.45,2.29,4.94,7.57,10.12,12.71], loads:'NTTNTT',
      priority:[2,5], limit:24, rush:16, precision:3 },
    { name:'藍冰磁場', subtitle:'磁軌也會逆向牽引', reverse:true, speed:194, goal:5, width:51,
      stops:[2.06,4.79,7.25,9.93,12.41,15.13], loads:'MMTBMB',
      priority:[1,3,6], limit:23, rush:16, combo:6 },
    { name:'碎冰航道', subtitle:'穿過側風送達玻璃', reverse:true, speed:197, goal:5, width:50,
      stops:[.62,3.11,5.83,8.42,11.12,13.72], loads:'NGTNFG',
      priority:[2,4,6], limit:23, rush:16, precision:4,
      winds:[50,60,60,-55,-65,-65] },
    { name:'北極星號', subtitle:'逆向穿越交錯磁場', reverse:true, speed:202, goal:6, width:48,
      stops:[-1.89,.83,3.49,6.09,8.73,11.36,14.03], loads:'BMTGFBX',
      priority:[1,4,7], limit:23, rush:17, combo:7,
      winds:[-54,60,-64,72,-72,66,-60] },

    // 11–15 • learn the difference between an open gate now and on arrival.
    { name:'開閘信號', subtitle:'看抵達時的閘燈', speed:181, goal:4, width:62,
      stops:[-.53,2.05,4.66,7.29,9.92], loads:'NNNNN',
      gates:[[1,45],[3,150],[5,14]], priority:[1,5], limit:26, rush:15, precision:3 },
    { name:'潮間夜渡', subtitle:'移動閘門對準白線', speed:188, goal:5, width:56,
      stops:[1.62,4.3,7.03,9.74,12.29,14.92], loads:'NTNTTN',
      gates:[[2,94],[3,110],[4,203],[6,186]], priority:[2,4,6], limit:25, rush:17, combo:6 },
    { name:'赤鐵船塢', subtitle:'磁力軌道接上閘口', speed:197, goal:5, width:50,
      stops:[2.47,5.24,7.84,10.37,13.05,15.64], loads:'MMNBMB',
      gates:[[1,211],[2,52],[4,119],[5,112],[6,134]], priority:[1,3,5], limit:23, rush:16, precision:4 },
    { name:'逆潮排程', subtitle:'逆向追逐開閘時機', speed:195, reverse:true, goal:5, width:53,
      stops:[.9,3.49,6.11,8.84,11.46,14.01], loads:'NTGNTF',
      gates:[[1,23],[2,48],[3,93],[5,156]], priority:[2,3,6], limit:24, rush:16, combo:6 },
    { name:'六座水閘', subtitle:'風向與閘燈輪流變換', speed:202, goal:6, width:49,
      stops:[-1.21,1.56,4.32,7.11,9.74,12.52,15.23], loads:'NTMBGFX',
      gates:[[1,234],[2,34],[3,164],[4,138],[6,184],[7,136]], priority:[1,4,6], limit:24, rush:18, precision:5,
      winds:[48,54,-60,-65,54,-48,60] },

    // 16–20 • paired blue sections smoothly accelerate the train by up to 24%.
    { name:'電光起跑', subtitle:'車頭進藍軌會加速', speed:170, boost:.3, goal:4, width:61,
      stops:[.4,3.09,5.66,8.33,10.99], loads:'NNNNN',
      priority:[2,4], limit:23, rush:14, combo:5 },
    { name:'雲層穿梭', subtitle:'加速追上移動月台', speed:178, boost:1.52, goal:5, width:56,
      stops:[-.84,1.89,4.62,7.28,10,12.67], loads:'TMTNTM',
      priority:[2,3,5], limit:23, rush:16, precision:4 },
    { name:'雷雨快遞', subtitle:'加速區外仍有側風', speed:183, boost:2.2, goal:5, width:52,
      stops:[2.4,5.17,7.98,10.53,13.23,15.96], loads:'NMBNMT',
      priority:[1,4,6], limit:23, rush:16, combo:6,
      winds:[50,-50,65,65,-55,-50] },
    { name:'高空折返', subtitle:'逆向加速運送易碎貨', speed:187, reverse:true, boost:.85, goal:5, width:51,
      stops:[1.56,4.28,7.01,9.74,12.52,15.14], loads:'GNTMGF',
      priority:[1,4,5], limit:22, rush:15, precision:4 },
    { name:'奔雷車站', subtitle:'高速通過磁力閘門', speed:191, boost:2.54, goal:6, width:49,
      stops:[-2.28,.53,3.37,6.14,8.88,11.56,14.31], loads:'NMTBGMX',
      gates:[[2,58],[3,95],[5,149],[7,118]], priority:[1,3,4,7], limit:23, rush:17, combo:7 },

    // 21–25 • two valid destinations compete for the same car.
    { name:'一車兩站', subtitle:'試著改送金色月台', speed:177, goal:4, width:63,
      stops:[1.76,4.56,7.45,10.33,13.16], loads:'NNNNN',
      gold:[1,3,5], priority:[1,5], limit:26, rush:17, treasures:2 },
    { name:'搶先靠岸', subtitle:'金色月台也會在前方', speed:184, goal:5, width:58,
      stops:[-.73,2.14,5.21,8.03,11.22,14.08], loads:'NNTNTN',
      gold:[1,2,-4,-5,6], priority:[1,3,6], limit:26, rush:19, treasures:3 },
    { name:'翡翠玻璃', subtitle:'玻璃也可送往金站', speed:191, goal:5, width:53,
      stops:[2.16,5.04,8.08,10.92,13.99,16.95], loads:'GNGTNG',
      gold:[1,2,3,4,-6], priority:[1,3,6], limit:25, rush:18, treasures:3,
      winds:[44,48,-46,45,-52,-48] },
    { name:'月影雙灣', subtitle:'逆向追逐雙月台', speed:188, reverse:true, boost:1.45, goal:5, width:52,
      stops:[1.06,3.98,6.93,9.79,12.84,15.66], loads:'TNNGTN',
      gold:[1,2,3,4,5,6], priority:[2,4,5], limit:24, rush:17, treasures:4 },
    { name:'星砂寶庫', subtitle:'雙月台共用同一道閘', speed:198, goal:6, width:51,
      stops:[-.31,2.63,5.68,8.6,11.62,14.63,17.51], loads:'NTNMNGT',
      gates:[[1,5],[4,228],[5,5],[7,86]], gold:[1,2,3,-5,-6,7],
      priority:[2,4,7], limit:26, rush:20, treasures:4 },

    // 26–30 • the morning mail combines the mechanics of the previous ports.
    { name:'晨曦逆流', subtitle:'逆向側風與水閘', speed:196, reverse:true, goal:6, width:51,
      stops:[-.44,2.37,5.12,7.9,10.66,13.46,16.29], loads:'GTNBMFG',
      gates:[[1,6],[3,94],[5,25],[7,197]], priority:[1,2,5,7], limit:25, rush:18, precision:5,
      winds:[60,-52,64,-72,-55,52,60] },
    { name:'黃金快線', subtitle:'高速切換兩座月台', speed:187, boost:.1, goal:6, width:50,
      stops:[1.41,4.31,7.37,10.29,13.23,16.27,19.22], loads:'NTGNTNG',
      gold:[1,2,3,4,5,6,7], priority:[1,3,5,7], limit:24, rush:18, treasures:5 },
    { name:'天際信號', subtitle:'逆向加速穿過閘門', speed:194, reverse:true, boost:2.33, goal:6, width:49,
      stops:[2.02,4.78,7.59,10.4,13.29,16.02,18.78], loads:'MTGBNMX',
      gates:[[1,191],[2,56],[3,49],[5,151],[7,151]], priority:[1,4,6,7], limit:23, rush:17, combo:7,
      winds:[-50,60,-60,55,64,-64,60] },
    { name:'曙光航班', subtitle:'閘門只在抵站時判定', speed:201, goal:7, width:50,
      stops:[-.91,1.99,4.93,7.88,10.94,13.88,16.81,19.72], loads:'NMTGNBFT',
      gold:[1,3,4,5,7,8], gates:[[1,230],[2,118],[4,0],[5,49],[6,11],[8,73]],
      priority:[2,3,6,8], limit:26, rush:20, treasures:4,
      winds:[60,65,-56,62,-58,-70,60,-72] },
    { name:'太陽升起', subtitle:'最後一班逆向特快車', speed:191, reverse:true, boost:1.15, goal:7, width:49,
      stops:[1.58,4.47,7.54,10.45,13.42,16.46,19.4,22.39], loads:'NTMGNTBX',
      gold:[1,2,4,5,6], gates:[[1,46],[3,192],[4,211],[6,46],[7,19],[8,29]],
      priority:[1,3,5,8], limit:25, rush:19, treasures:4,
      winds:[50,-62,66,-52,64,-74,58,-68] },
];

export function skill(route) {
    if(route.treasures)return ['金站',route.treasures,'送到金色月台 '+route.treasures+' 節'];
    if(route.combo)return ['連擊',route.combo,'連續送達 '+route.combo+' 節'];
    return ['正中',route.precision,'至少 '+route.precision+' 節正中'];
}

export function objectives(route) {
    return [
        route.limit+' 秒內甩完，送達 '+route.goal+' 節含所有急件',
        skill(route)[2],
        route.rush+' 秒內甩完全部車廂',
    ];
}

export function assess(run) {
    const {route,total,results,hits,longest,perfects}=run;
    const missing=route.priority.filter(n=>!results[n-1]?.hit);
    const pending=total-results.length;
    const shortage=Math.max(0,route.goal-hits);
    const passed=run.state==='done' && !run.practice && !pending && !missing.length && !shortage;
    const count=route.treasures?run.goldHits:route.combo?longest:perfects;
    const stars=[passed,passed && count>=skill(route)[1],passed && run.sentAt<=route.rush];
    return {missing,pending,shortage,stars};
}
