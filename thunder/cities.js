// Coordinates are percentages of the uncropped 16:9 skyline.
export const cities=[
    {
        id:'whale',city:'霧汐港',name:'星角鯨',color:'#87dbff',
        story:'漁人說，牠的角記得所有沉船的名字。雨停後，偶爾能在碼頭的積水裡看見一整片星座。',
        marks:[['金瞳',28,28],['胸鰭',51,48],['尾鰭',85,23],['星紋',65,34]],
        sequence:[0,1,3,2],
    },
    {
        id:'moth',city:'月鐘庭園',name:'月蝕蛾',color:'#f5a4e8',
        story:'鐘樓敲到第十三響，溫室裡的花便會一起合攏。月蝕蛾把牠翅上的四輪月亮借給夜行的旅人。',
        marks:[['左月紋',32,21],['觸角',50,15],['右月紋',68,21],['拖尾',30,55]],
        sequence:[1,2,0,3],
    },
    {
        id:'fox',city:'燈火山城',name:'流燈狐',color:'#ffc480',
        story:'每一條尾巴都引著一盞迷路的紙燈。牠躍過屋脊時，街巷會短短一瞬間亮得像黃昏。',
        marks:[['狐面',84,25],['火紋',58,37],['焰尾',19,23],['後足',31,49]],
        sequence:[2,3,1,0],
    },
    {
        id:'ray',city:'翡翠船塢',name:'引潮魟',color:'#70efd3',
        story:'燈塔熄滅的夜裡，牠會頂著一顆綠星浮上雲層。船長只要跟著微光，就能找回潮汐裡的航線。',
        marks:[['左翼',23,29],['潮珠',50,11],['右翼',77,29],['長尾',61,60]],
        sequence:[1,0,3,2],
    },
    {
        id:'bird',city:'赤橋車站',name:'日輪鶴',color:'#ff988e',
        story:'末班列車駛上鐵橋時，牠會逆著風陪飛一站。有人曾在座位上撿到一根還帶著朝陽溫度的羽毛。',
        marks:[['日輪',17,30],['朱翼',56,22],['飄羽',83,43],['長足',45,57]],
        sequence:[2,0,1,3],
    },
    {
        id:'dragon',city:'天穹塔群',name:'鳴晶龍',color:'#c7abff',
        story:'雷聲穿過牠背上的晶簇，便成了一段低沉的旋律。等最後一班高架列車遠去，玻璃帷幕還會微微震動。',
        marks:[['龍首',18,27],['晶脊',54,27],['尾穗',90,32],['前爪',33,59]],
        sequence:[3,2,0,1],
    },
];
export const modes=[
    {name:'初見',rule:'閃電時可自由移動，每次拍一處。',period:3.55,lit:1.85,rx:13,ry:21},
    {name:'追光',rule:'每次只照亮一處。看下一個部位，提前移動。',period:2.95,lit:1.45,rx:11,ry:18},
    {name:'定焦',rule:'亮起時鎖定鏡頭。記住位置，在暗處預先取景。',period:2.75,lit:1.25,rx:10,ry:16},
];
export const missions=cities.flatMap((subject,city)=>modes.map((mode,rank)=>({
    ...mode,id:3*city+rank,city,subject,rank,marks:subject.marks.slice(0,rank===0?3:4),
    period:mode.period-city*.055,lit:mode.lit-city*.055,
})));
export const pad=n=>String(n).padStart(2,'0');
export const art=city=>'./art/'+cities[city].id+'.jpg';
