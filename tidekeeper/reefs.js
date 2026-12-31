// Coordinates describe a 1000 × 480 lagoon. The renderer rotates the map on phones.
export const species = {
    jelly:  {name:'水母',  color:'#ff96ea', home:'月光珊瑚', habit:'順著水流漂'},
    turtle: {name:'幼龜',  color:'#8ff6ad', home:'海草床',   habit:'迎著水流游'},
    fish:   {name:'光魚',  color:'#ffda72', home:'金羽礁',   habit:'跟著領頭魚'},
    horse:  {name:'海馬',  color:'#75ecff', home:'海扇林',   habit:'順流前進，遇到強流會抓緊海草停下'},
};
const node=(x,y,kind)=>({x,y,kind});
const fork=(x,y,first,second,out=0)=>({x,y,kind:'gate',arms:[first,second],out});
const group=(start,kind,count,first,gap,delay=0)=>({start,kind,count,first,gap,delay});
const source=(x,y,to)=>({x,y,kind:'spring',to});
export const BAY_SIZE=6;
export const bays=['月光灣','迴潮灣','海扇林','雙生礁','時鐘海'];
export const bayGuides=[
    '看箭頭，帶水母順流、幼龜逆流回家。',
    '留意月牙換潮，避開海膽，合作開貝。',
    '強流讓海馬停下，緩流讓牠們出發。',
    '金色鏈環連接兩道閘，轉一次就能一起換向。',
    '橙色閘打開後會自己彈回，算好過閘時間。',
];

// The two arms of a sluice form a pair. One leaves the fork and one runs
// towards it. Reservoirs at the forks decouple successive pairs.
export const reefs=[
    {
        name:'月光水徑', par:1,
        hint:'點一下 A 閘，讓水母順流漂向粉色珊瑚。',
        tip:'看箭頭指向哪裡。讓 A 閘的水流從岔口流向月光珊瑚，再按放流。',
        nodes:{
            s:source(105,239,'A'), A:fork(470,236,'j','x',1),
            j:node(857,122,'jelly'), x:node(850,362,'vortex'),
        },
        groups:[group('s','jelly',3,196,91)],
    },
    {
        name:'逆游的小龜', par:1,
        hint:'幼龜迎著水流游。讓水從海草床流向 A 閘。',
        tip:'水流箭頭要從綠色海草床指回 A 閘。幼龜會迎著箭頭游回去。',
        nodes:{
            s:source(106,269,'A'), A:fork(504,217,'x','t',1),
            x:node(847,105,'vortex'), t:node(848,358,'turtle'),
        },
        groups:[group('s','turtle',3,201,90)],
    },
    {
        name:'珊瑚十字路', par:2,
        hint:'水母順流，幼龜逆游。兩種生物要去不同的家。',
        tip:'讓 A 往 B 出水，B 往粉色珊瑚出水。C 的水要從海草床流入，幼龜才會逆游回家。',
        nodes:{
            s:source(74,112,'A'), u:source(74,367,'A'),
            A:fork(335,240,'B','C',1), B:fork(588,103,'j','x',0), C:fork(588,377,'x','t',1),
            j:node(877,73,'jelly'), x:node(830,240,'vortex'), t:node(877,404,'turtle'),
        },
        groups:[group('s','jelly',2,87,81),group('u','turtle',2,95,88)],
    },
    {
        name:'河豚的窄門', par:3, surge:true, limit:28,
        hint:'強流會讓河豚鼓起堵路。切到緩流讓牠消氣。',
        tip:'切到緩流，讓 A 往河豚出水，B 往粉色珊瑚出水。等最後一隻水母通過河豚後可以加速。',
        nodes:{
            s:source(74,216,'A'), A:fork(318,295,'B','x',1), B:fork(636,140,'j','y',1),
            j:node(871,88,'jelly'), x:node(543,383,'vortex'), y:node(852,330,'vortex'),
        },
        puffer:['A','B'],
        groups:[group('s','jelly',3,129,62)],
    },
    {
        name:'金色領航員', par:2, limit:28,
        hint:'讓領頭魚先過 A 閘，再切換水流送走水母。',
        tip:'先讓 A 往金羽礁出水。戴星星的領頭魚過 A 後就能切向粉色珊瑚。後面的光魚會跟著牠，不用等整群過閘。',
        nodes:{
            s:source(85,128,'A'), u:source(85,354,'A'),
            A:fork(488,233,'f','j',1), f:node(857,112,'fish'), j:node(857,360,'jelly'),
        },
        groups:[group('s','fish',5,239,56),group('u','jelly',2,97,85)],
    },
    {
        name:'潮汐大遷徙', par:4, surge:true, limit:32,
        hint:'先分開光魚與幼龜，再為水母切換水道。',
        tip:'先用緩流，讓 A 往 B，B 往金羽礁，C 往漩渦出水。星星過 B 後，只切 B 送水母。幼龜會逆游去海草床。',
        nodes:{
            s:source(68,78,'A'), u:source(63,244,'A'), v:source(68,403,'A'),
            A:fork(329,241,'B','C',0), B:fork(621,122,'f','j',1), C:fork(586,372,'x','t',1),
            f:node(893,54,'fish'), j:node(884,177,'jelly'), x:node(884,301,'vortex'), t:node(890,427,'turtle'),
        },
        puffer:['A','B'],
        groups:[group('s','fish',4,182,58),group('u','jelly',2,73,68,1.22),group('v','turtle',2,117,89)],
    },
    {
        name:'月移潮轉', par:1, limit:23,
        tide:{gate:'A',seconds:5},
        hint:'兩波水母共用 A 閘。月牙倒數歸零時，水流會反轉。',
        tip:'第一波先順流去珊瑚。等第一次換潮，轉一次 A 閘讓第二波也能回家。可以暫停再轉。',
        nodes:{
            s:source(78,120,'A'), u:source(78,361,'A'),
            A:fork(542,240,'j','x'), j:node(858,108,'jelly'), x:node(868,357,'vortex'),
        },
        groups:[group('s','jelly',2,300,101),group('u','jelly',2,122,93,1.6)],
    },
    {
        name:'藍光快線', par:1, limit:17,
        tide:{gate:'A',seconds:5}, current:'s-A',
        hint:'調快藍光水道，讓幼龜在第一次反轉前通過 A 閘。',
        tip:'放流前按「緩流」切到強流。只有藍光水道的生物加速。等三隻幼龜過閘後，潮水就無法改變牠們的去向。',
        nodes:{
            s:source(71,128,'A'), u:source(178,385,'A'),
            A:fork(577,254,'j','t'), j:node(862,104,'jelly'),t:node(862,360,'turtle'),
        },
        groups:[group('s','turtle',3,218,94),group('u','jelly',2,208,91)],
    },
    {
        name:'海膽巡道', par:2, limit:23, surge:true,
        current:'s-A', urchin:{edge:'A-j',position:.51,halfCycle:6,clearAt:7.6},
        hint:'海膽沿紫色虛線巡游。改變上游水速，趁綠燈穿過。',
        tip:'先讓 A 出水往月光珊瑚，再把強流切成緩流。慢一點，兩隻水母就能等到海膽讓路。',
        nodes:{
            s:source(68,222,'A'),A:fork(468,250,'j','x',1),
            j:node(870,138,'jelly'),x:node(846,369,'vortex'),
        },
        groups:[group('s','jelly',2,170,85)],
    },
    {
        name:'貝殼之約', par:2, limit:13,
        current:'u-A', shell:{edge:'A-j',position:.55,helper:'turtle'},
        hint:'水母會在貝殼前等候。兩隻幼龜回到海草床才能開貝。',
        tip:'轉 A 閘讓水母往珊瑚、幼龜逆游向海草床。調快幼龜的藍光水道，幫水母爭取時間。',
        nodes:{
            s:source(126,97,'A'), u:source(64,371,'A'), A:fork(476,230,'j','t',1),
            j:node(873,105,'jelly'), t:node(862,356,'turtle'),
        },
        groups:[group('s','jelly',2,226,76),group('u','turtle',2,112,82)],
    },
    {
        name:'星潮接棒', par:3, limit:24,
        current:'s-A',tide:{gate:'B',seconds:5},
        urchin:{edge:'A-B',position:.46,halfCycle:6,clearAt:3.1},
        hint:'讓領頭魚趕上第一波潮水，換潮後再送水母。',
        tip:'讓 A 往 B、B 往金羽礁出水，再調成強流。領頭魚要先過 B，讓水母趁換潮後通過。光魚會記住領頭魚的路。',
        nodes:{
            s:source(64,115,'A'),u:source(345,395,'B'),
            A:fork(327,151,'B','x',1),B:fork(640,233,'f','j',1),
            x:node(508,61,'vortex'),f:node(882,99,'fish'),j:node(882,369,'jelly'),
        },
        groups:[group('s','fish',3,150,65),group('u','jelly',2,127,91,5.6)],
    },
    {
        name:'三色共鳴', par:4, limit:24,
        current:'u-A',tide:{gate:'A',seconds:6},
        shell:{edge:'B-f',position:.62,helper:'turtle'},
        urchin:{edge:'A-C',position:.5,halfCycle:6,clearAt:4},
        hint:'讓幼龜先回家替光魚開貝，換潮後再送水母。',
        tip:'先把幼龜的水道調快，讓 C 往漩渦出水。等 A 第一次換潮後轉回原向，再讓 B 往珊瑚，幫水母回家。',
        nodes:{
            s:source(65,72,'A'), v:source(59,239,'A'), u:source(62,405,'A'),
            A:fork(354,239,'B','C'),B:fork(611,119,'f','j'),C:fork(625,371,'x','t',1),
            f:node(888,53,'fish'), j:node(878,176,'jelly'), x:node(877,303,'vortex'), t:node(888,426,'turtle'),
        },
        groups:[group('s','fish',3,197,69),group('u','turtle',2,127,79),group('v','jelly',2,96,80,5.38)],
    },
    // Sea fans. The blue inlet is a holding area for seahorses.
    {
        name:'海馬初醒', par:2, limit:22, surge:true, current:'s-A',
        hint:'海馬抓住了海草。切成緩流，帶牠們順流回海扇林。',
        tip:'強流時海馬會停在藍光水道。把 A 轉向藍色海扇林，再按「強流」切成緩流。',
        nodes:{
            s:source(80,308,'A'),A:fork(526,225,'x','h'),
            x:node(849,114,'vortex'),h:node(867,360,'horse'),
        },
        groups:[group('s','horse',3,254,92)],
    },
    {
        name:'先來後到', par:2, limit:19, surge:true, current:'u-A',
        hint:'讓水母全部先過 A，再把閘口留給海馬。',
        tip:'先維持強流。等最後一隻水母過 A，轉 A 往海扇林，再切緩流讓海馬出發。',
        nodes:{
            s:source(76,121,'A'),u:source(141,365,'A'),A:fork(508,216,'j','h'),
            j:node(872,132,'jelly'),h:node(860,364,'horse'),
        },
        groups:[group('s','jelly',3,245,94),group('u','horse',2,253,90)],
    },
    {
        name:'月下海扇', par:1, limit:17, surge:true, current:'s-A',tide:{gate:'A',seconds:5},
        hint:'水母先游向珊瑚。海馬要在換潮後才過閘。',
        tip:'不要轉閘。看 A 的倒數剩約 2 秒時改成緩流，海馬會在第一次換潮後抵達 A。',
        nodes:{
            s:source(89,106,'A'),u:source(164,364,'A'),A:fork(542,240,'j','h'),
            h:node(876,346,'horse'),j:node(866,112,'jelly'),
        },
        groups:[group('s','horse',2,270,92),group('u','jelly',2,180,79)],
    },
    {
        name:'穿針引線', par:3, limit:21, surge:true, current:'s-A',
        urchin:{edge:'A-B',position:.54,halfCycle:6,clearAt:7.3},
        hint:'先讓海馬停留。算上游泳的時間，讓牠們趕上下一次綠燈。',
        tip:'A 往 B，B 往海扇林。放流約 2 秒後切緩流，海馬就能趁綠燈穿過虛線。',
        nodes:{
            s:source(74,202,'A'),A:fork(374,312,'x','B'), B:fork(660,205,'y','h'),
            x:node(476,83,'vortex'),y:node(871,113,'vortex'),h:node(867,380,'horse'),
        },
        groups:[group('s','horse',2,185,85)],
    },
    {
        name:'貝後花園', par:3, limit:16, surge:true, current:'u-A',
        shell:{edge:'B-h',position:.56,helper:'turtle'},
        hint:'幼龜逆游回海草床，海馬穿過貝殼去海扇林。',
        tip:'放流前先切緩流，讓 A 往 B，B 往海扇林出水。兩隻幼龜會從 A 逆流回家開貝。',
        nodes:{
            s:source(80,380,'A'),u:source(68,99,'A'),A:fork(363,234,'B','t',1),
            B:fork(565,126,'h','x',1),h:node(887,79,'horse'),x:node(865,235,'vortex'),t:node(879,387,'turtle'),
        },
        groups:[group('u','horse',2,174,93),group('s','turtle',2,132,81)],
    },
    {
        name:'珊瑚圓舞', par:4, limit:21, surge:true, current:'u-A',
        urchin:{edge:'A-C',position:.54,halfCycle:6,clearAt:4.4},
        hint:'領頭魚先過 B，海馬再借道。別忘了幼龜會逆游。',
        tip:'讓 C 向漩渦出水、B 向金羽礁出水。等領頭魚過 B，再轉 B 並切緩流送海馬。',
        nodes:{
            s:source(74,80,'A'),u:source(76,240,'A'),v:source(96,401,'A'),
            A:fork(343,247,'B','C'),B:fork(631,103,'f','h',1),C:fork(612,360,'x','t',1),
            f:node(880,53,'fish'),h:node(886,176,'horse'),x:node(868,302,'vortex'),t:node(880,421,'turtle'),
        },
        groups:[group('s','fish',3,174,65),group('u','horse',2,120,84),group('v','turtle',2,129,91)],
    },
    // Twin reefs. Switch either member of a pair for the cost of one move.
    {
        name:'雙生之鎖', par:1, limit:18, link:['A','B'],
        hint:'金色鏈環的兩道閘會一起轉。點任一道就能調整兩個岔口。',
        tip:'放流前只轉一次 A 或 B，讓水母依序經過 A、B 到月光珊瑚。',
        nodes:{
            s:source(95,187,'A'),A:fork(364,147,'x','B'),B:fork(635,303,'y','j'),
            x:node(597,73,'vortex'),y:node(847,195,'vortex'),j:node(860,379,'jelly'),
        },
        groups:[group('s','jelly',3,190,87)],
    },
    {
        name:'交叉洋流', par:2, limit:17, link:['B','C'],
        hint:'A 先分流，連在一起的 B 與 C 剛好能同時引導兩邊。',
        tip:'讓 A 向 C 出水，海馬會去 C、幼龜會去 B。再轉一次 B，C 也會轉向海扇林。',
        nodes:{
            s:source(86,365,'A'),u:source(88,120,'A'),A:fork(353,237,'B','C'),
            B:fork(601,110,'t','x'),C:fork(600,368,'x','h'),
            t:node(877,78,'turtle'),x:node(856,242,'vortex'),h:node(877,406,'horse'),
        },
        groups:[group('s','horse',2,152,91),group('u','turtle',3,195,76)],
    },
    {
        name:'兩段接力', par:2, limit:18, link:['A','B'],
        hint:'先讓所有水母進到兩閘之間，再轉一次連動閘。',
        tip:'放流前轉 A，使水母游向 B。三隻都通過 A 時暫停，再轉 B，讓牠們到珊瑚。',
        nodes:{
            s:source(77,324,'A'),A:fork(342,311,'x','B'),B:fork(660,153,'j','y'),
            x:node(591,403,'vortex'),j:node(882,83,'jelly'),y:node(874,298,'vortex'),
        },
        groups:[group('s','jelly',3,186,71)],
    },
    {
        name:'金羽借道', par:2, limit:20, link:['A','B'],
        hint:'光魚記得兩個閘口的方向。抓準領頭魚的位置就能替幼龜讓路。',
        tip:'放流前轉 A 讓領頭魚前往 B。星星過 A 就轉回，讓幼龜逆游也進 B，這時 B 會向金羽礁出水。',
        nodes:{
            s:source(74,93,'A'),u:source(64,380,'A'),A:fork(357,174,'x','B'),B:fork(631,263,'f','t'),
            x:node(569,66,'vortex'),f:node(881,155,'fish'),t:node(864,369,'turtle'),
        },
        groups:[group('s','fish',4,197,64),group('u','turtle',2,117,90,1.4)],
    },
    {
        name:'扇林雙閘', par:3, limit:22, link:['B','C'],current:'v-A',surge:true,
        shell:{edge:'B-j',position:.62,helper:'turtle'},
        hint:'水母在貝殼前等幼龜回家。讓兩群先過金閘，海馬最後出發。',
        tip:'先轉 B 讓水母到珊瑚、幼龜去海草床。兩群都過金閘後轉回，切緩流讓海馬出發。',
        nodes:{
            s:source(72,90,'A'),u:source(62,396,'A'),v:source(60,243,'A'),
            A:fork(336,238,'B','C'),B:fork(584,125,'h','j'),C:fork(657,357,'t','x'),
            h:node(886,54,'horse'),j:node(878,178,'jelly'),x:node(877,295,'vortex'),t:node(887,418,'turtle'),
        },
        groups:[group('s','jelly',2,167,86),group('u','turtle',2,158,84),group('v','horse',2,118,85)],
    },
    {
        name:'潮中迴環', par:3, limit:23, link:['A','C'],tide:{gate:'B',seconds:6},
        urchin:{edge:'A-B',position:.47,halfCycle:6,clearAt:3.6},
        hint:'光魚和幼龜先過 A，再轉一次金閘。水母等換潮接棒。',
        tip:'放流前轉 A 與 B，讓領頭魚去金羽礁。等幼龜都過 A 但還沒到 C，轉一次 C，水母會在換潮後從 B 進珊瑚。',
        nodes:{
            s:source(63,120,'A'),u:source(67,388,'A'),v:source(382,73,'B'),
            A:fork(333,250,'C','B'),B:fork(630,163,'j','f'),C:fork(663,376,'x','t'),
            f:node(881,74,'fish'),j:node(875,203,'jelly'),x:node(880,311,'vortex'),t:node(887,425,'turtle'),
        },
        groups:[group('s','fish',3,150,68),group('u','turtle',2,133,91),group('v','jelly',2,127,85,5.35)],
    },
    // Clock sea. An amber gate automatically returns to its resting arm.
    {
        name:'橙光倒數', par:1, limit:17, spring:{gate:'A',seconds:3.5},
        hint:'橙色的 A 閘只會打開 3.5 秒。等水母接近再轉。',
        tip:'先放流，等第一隻水母快到 A 時才轉閘。三隻都能在閘門彈回前通過。',
        nodes:{
            s:source(91,144,'A'),A:fork(583,228,'x','j'),
            x:node(856,355,'vortex'),j:node(870,118,'jelly'),
        },
        groups:[group('s','jelly',3,260,87)],
    },
    {
        name:'逆流時刻', par:2, limit:20, spring:{gate:'B',seconds:3.8},
        hint:'先讓幼龜逆游過 A。等牠們接近橙閘，再轉 B。',
        tip:'先轉 A，讓水從 B 流向 A。第一隻幼龜游過 A、B 中間時轉 B，就能逆游到海草床。',
        nodes:{
            s:source(63,312,'A'),A:fork(377,218,'B','x'),B:fork(693,279,'t','y'),
            x:node(594,74,'vortex'),t:node(865,392,'turtle'),y:node(871,181,'vortex'),
        },
        groups:[group('s','turtle',3,176,73)],
    },
    {
        name:'一瞬領航', par:2, limit:19, spring:{gate:'B',seconds:2.5},
        tide:{gate:'A',seconds:5},
        hint:'只要領頭魚趕上橙閘，後面的光魚就能跟上。水母要等它彈回。',
        tip:'先轉 A 讓領頭魚游向 B。星星快到 B 時轉 B 往金羽礁，之後等 B 自己彈回送水母。',
        nodes:{
            s:source(62,146,'A'),u:source(291,382,'B'),
            A:fork(369,109,'x','B'),B:fork(651,252,'j','f'),
            x:node(562,63,'vortex'),f:node(882,117,'fish'),j:node(851,375,'jelly'),
        },
        groups:[group('s','fish',4,212,68),group('u','jelly',2,136,94,5.3)],
    },
    {
        name:'海馬候潮', par:3, limit:19, spring:{gate:'A',seconds:3.3}, current:'s-A',surge:true,
        urchin:{edge:'A-B',position:.52,halfCycle:6,clearAt:7},
        hint:'先用強流留住海馬。切回緩流後，看準時機打開橙閘。',
        tip:'先轉 B 朝海扇林出水。放流約 2 秒後切緩流，等第一隻海馬靠近 A 再轉 A。',
        nodes:{
            s:source(78,286,'A'),A:fork(394,191,'x','B'),B:fork(656,326,'y','h'),
            x:node(624,84,'vortex'),y:node(860,201,'vortex'),h:node(870,402,'horse'),
        },
        groups:[group('s','horse',2,177,92)],
    },
    {
        name:'金環潮汐', par:3, limit:22, spring:{gate:'A',seconds:3.7},link:['B','C'],
        shell:{edge:'C-j',position:.62,helper:'turtle'},
        hint:'幼龜幫水母開貝，等牠們都過金閘，才能換光魚通行。',
        tip:'先轉金閘和 A，讓水母往 C、幼龜往 B。等兩群都過金閘後轉回金閘，讓光魚直達金羽礁。',
        nodes:{
            s:source(69,282,'A'),u:source(78,78,'A'),v:source(282,419,'C'),
            A:fork(357,202,'B','C'),B:fork(629,94,'x','t',1),C:fork(596,335,'f','j'),
            x:node(881,53,'vortex'),t:node(879,176,'turtle'),f:node(876,303,'fish'),j:node(881,424,'jelly'),
        },
        groups:[group('s','jelly',2,181,79),group('u','turtle',2,162,80),group('v','fish',3,157,66,7.2)],
    },
    {
        name:'星海歸航', par:5, limit:22, spring:{gate:'A',seconds:3.8},link:['B','C'],
        current:'u-A',shell:{edge:'B-f',position:.62,helper:'turtle'},
        urchin:{edge:'A-C',position:.5,halfCycle:6,clearAt:4.1},
        hint:'第一輪讓光魚和幼龜過閘，第二輪再讓水母接上珊瑚。',
        tip:'先切強流、轉金閘和 A。讓幼龜逆游到海草床，光魚排隊等貝殼。等幼龜全過 C、水母開始動了，轉回金閘再開 A。',
        nodes:{
            s:source(62,86,'A'),u:source(77,404,'A'),v:source(65,250,'A'),
            A:fork(359,248,'C','B'),B:fork(580,114,'f','j',1),C:fork(647,362,'x','t',1),
            f:node(884,57,'fish'),j:node(873,185,'jelly'),x:node(862,304,'vortex'),t:node(882,419,'turtle'),
        },
        groups:[group('s','fish',3,181,68),group('u','turtle',2,137,86),group('v','jelly',2,104,79,5)],
    },
];
