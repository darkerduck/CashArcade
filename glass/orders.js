import {forms,width,neck,thin,minerals,patterns} from './kiln.js';
export const chapters=['初火習作','潮間花器','軌道燈節','狐之森','深海樂室','星辰宴會'];
// Dimensions describe only the working glass body. Fittings don't contribute.
// A mineral can be requested anywhere, or at the upper, middle or lower band.
const briefs=[
    ['掌心的星',0,72,null,null,[],null,'守夜人想把第一顆星裝進口袋。'],
    ['一汪晴空',0,78,null,null,['0'],null,'替飛行員留一片無雲的晴空。'],
    ['杏色日輪',2,84,null,null,['3'],null,'讓一枚暖色的太陽照亮閣樓。'],
    ['薔薇旋舞',0,68,null,null,['2'],1,'舞者要用粉紅旋紋記住一支華爾滋。'],
    ['銀河慢車',0,88,null,null,['1','5'],0,'把月光和暮色封進最後一班車。'],
    ['海鹽風信',1,72,94,null,['0'],null,'漁人帶來的風信子，花莖特別長。'],
    ['松林小徑',1,68,80,null,['4'],2,'用潮汐般的紋路描一片綠蔭。'],
    ['薄暮的信',1,76,92,22,['1'],null,'收窄瓶肩，留住一縷晚風。'],
    ['琥珀落潮',1,82,97,27,['3下','0上'],2,'海岸的沙要沉在清亮的水底。'],
    ['月沉珊瑚海',1,74,90,19,['5上','2下'],3,'月光落在粉紅色的珊瑚上。'],
    ['小行星來信',2,77,53,null,['1上'],0,'替遠行的孩子掛一顆扁圓星球。'],
    ['北極星的家',2,90,66,null,['0','5'],3,'極地的郵局想要一盞引路燈。'],
    ['風暴之眼',2,80,70,46,['2中'],1,'紅色氣旋正掠過赤道。'],
    ['黎明的邊界',2,85,59,null,['3上','1下'],2,'清晨與夜晚在這裡相遇。'],
    ['環星巡遊',2,94,69,57,['4下','3中','5上'],0,'讓三層光帶沿著星環巡遊。'],
    ['雪地足音',3,66,77,null,['5'],0,'雪地裡的狐狸輕得沒有腳印。'],
    ['楓糖尾巴',3,73,71,null,['3下','2上'],3,'秋天的糖果鋪想找一隻小守衛。'],
    ['夜行者',3,70,81,32,['1中','0下'],1,'披上藍紫色的夜行斗篷。'],
    ['小樹精',3,76,78,41,['4上','3下'],2,'樹冠染綠，樹根藏著金色的蜜。'],
    ['極光守門狐',3,79,84,39,['0上','1中','2下'],0,'極光穿過小狐狸胸前的星海。'],
    ['沉睡的潮音',4,80,53,null,['0'],2,'第一聲鈴響，要像漲潮一樣輕。'],
    ['浮光之傘',4,88,48,null,['5上','3下'],1,'為漂浮的水母撐起一把金邊傘。'],
    ['翡翠水母',4,83,58,41,['4中','0下'],3,'波光從翡翠色的傘面垂落。'],
    ['珊瑚夜曲',4,90,59,49,['2下','1上'],2,'海床上的珊瑚也會唱歌。'],
    ['深藍迴聲',4,94,61,46,['0下','5中','1上'],0,'把三段潮聲封入同一片玻璃。'],
    ['迎賓花',5,81,58,null,['2上','4下'],3,'讓花瓣在晚宴開始前綻放。'],
    ['蜂蜜與海',5,88,51,72,['3中','0下'],2,'這是一道讓人想念夏天的甜點。'],
    ['繁星入盞',5,83,62,66,['5上','1下'],0,'把天文台的夜空盛進一只杯盞。'],
    ['孔雀開屏',5,91,62,75,['4上','0中','3下'],3,'讓藍綠色的羽毛從金色底座生長。'],
    ['第七道星光',0,86,80,52,['2下','1中','0上'],0,'為工坊留下屬於你的銀河。']
];
export const orders=briefs.map(([name,form,w,h,n,palette,pattern,story],id)=>({
    id,name,form,w,h,n,pattern,story,chapter:Math.floor(id/5),
    colors:palette.map(s=>({ore:Number(s[0]),zone:s[1]||''}))
}));
export function zone(at){return at<1/3?'上':at>2/3?'下':'中';}
export const tag=id=>String(id+1).padStart(2,'0');
export function assess(g,o){
    const rows=[];
    function dimension(label,value,goal,slack){
        if(goal===null)return;
        const v=Math.round(value),ok=Math.abs(v-goal)<=slack;
        rows.push({label,target:goal+' ± '+slack+' mm',value:v+' mm',ok,
            help:ok?'':label+(v<goal?'還差':'多了')+Math.abs(goal-v)+' mm'});
    }
    dimension('寬度',width(g),o.w,o.id<5?5:4);
    dimension('高度',g.h,o.h,4);
    dimension('上段寬',neck(g),o.n,4);
    for(const {ore,zone:z} of o.colors){
        const ok=g.dyes.some(d=>d.ore===ore&&(!z||zone(d.at)===z));
        const target=minerals[ore][0];
        rows.push({label:z?z+'段':'礦色',target,ore,ok,help:(z?z+'段':'')+'點上'+target});
    }
    if(o.pattern!==null)rows.push({label:'紋路',target:patterns[o.pattern],ok:g.pattern===o.pattern,
        help:'改用'+patterns[o.pattern]+'紋'});
    const ready=g.form===o.form&&rows.every(r=>r.ok);
    const wall=thin(g)>=1.18,safe=g.peak<.35;
    return {rows,ready,wall,safe,stars:ready&&g.phase==='done'?1+Number(wall)+Number(safe):0,
        tip:rows.find(r=>!r.ok)?.help??'條件已達成，可以退火了'};
}
export function summary(o){
    return [forms[o.form], '寬 '+o.w,...(o.h?['高 '+o.h]:[]),...(o.n?['上段寬 '+o.n]:[])].join(' · ')+' mm';
}
