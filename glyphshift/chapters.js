// The required effects are deliberately independent of particular swap sequences.
export const chapters=[
    {name:'一水生波',place:'青苔渡',sky:['#10183c','#517f98','#e9bc89'],ink:'#69e5de',leaf:'#d85a36',lesson:'交換亮起的左旁，讓天地變樣。'},
    {name:'木行千里',place:'松煙驛',sky:['#081f32','#458087','#e1cf98'],ink:'#9de5ae',leaf:'#218d76',lesson:'右邊的部件也能交換。留意物件所在的位置。'},
    {name:'日月入書',place:'落照城',sky:['#331b48','#b36472','#ffc477'],ink:'#ffc97a',leaf:'#cc493b',lesson:'晴日能照亮整卷，有些任務能靠遠方的字完成。'},
    {name:'雨落心田',place:'霜溪谷',sky:['#141938','#5671aa','#d9def0'],ink:'#aadfff',leaf:'#b1cfda',lesson:'上下也能拆。把一個字的上部換到另一個字的下方。'},
    {name:'百獸夜行',place:'丹桂嶺',sky:['#200f3e','#805091','#f5a578'],ink:'#eca0ff',leaf:'#e3a637',lesson:'動物也會施法。有些山谷能靠獸足和橋木兩種方法越過。'},
    {name:'萬象歸卷',place:'天書閣',sky:['#0d1742','#4860a7','#f6bf93'],ink:'#ffcf74',leaf:'#e74f49',lesson:'相與林還能再拆。試著只移動最右邊的一小塊。'},
];
export const levels=[];
function page(name,start,goals,story,opts={}){
    const id=levels.length,chapter=Math.floor(id/5);
    const {seal,deep=chapter===5,locks={},left=false,par=1}=opts;
    levels.push({name,start,goals:goals.split(' '),story,id,chapter,par,deep,
        locked:left?Object.fromEntries([...start].map((_,i)=>[i,[0]])):locks,
        secret:seal?{name:seal[0],clue:seal[1],test:seal[2]}:null});
}

page('一池春水','池坡','dry push','把池水化成平地，再讓波浪把寶箱推上岸。',{left:true});
page('渡口無人','池伯','guide bank','岸邊需要旅人，遠處要有一艘停泊的小舟。',{left:true});
page('借水澆田','池柱伯','guide water tree','請旅人帶路，讓水流進田裡，再留下柏樹。',{left:true,par:2});
page('兩岸拾珍','泊伯抱招','guide bell recover signal','讓老伯引路，拍掌、撈珠，最後向船家招手。',{left:true,par:2});
page('借一葉舟','池坡伯','path free free','讓第一處能通行，紙鶴就能取回殘頁。',{seal:['不踏平地','讓第一處水面停一艘船。',s=>s[0]==='泊']});

page('橋邊小憩','林僑','plank rest','橋要搭在左邊，遠客才能在右邊歇腳。',{locks:{0:[1],1:[1]}});
page('樹下人家','柏住','tie guide','以木柱繫船，請右岸的老伯帶路。');
page('三岔泉','池桶住','tie push guide','第一處繫舟，中段推箱，最後請旅人接應。',{par:2});
page('銅鈴換渡','泊桐鈴','water tree toll','把溪水引到岸邊，留下一株柏樹，帶上船資。',{par:2});
page('一舟兩用','泊桶柱','push free free','設法把最左邊的箱子推上岸。',{seal:['柏影繫舟','讓中間留下木柱，柏樹守在最右邊。',s=>s==='湧柱柏']});

page('轉晴','清晾','sky free','把太陽安在第一處，讓雲散開。');
page('書院來信','晴詩','invite bell','以請帖邀客，日晷報時開門。');
page('天光照卷','清晾詩','invite free bell','首處送出請帖，末處敲響晨鐘。',{par:2});
page('回信寄晚風','晴詩諒','scroll reply sky','詩卷在前，回信居中，晴日收尾。',{par:3});
page('書頁怕潮','清晾詩招','book invite tie free','在第二座亭備妥請帖、第三處繫舟，也要曬乾第一處的書頁。',{par:3,seal:['霧中曬書','把晾移到第一處，讓霧留在末端的沼澤。',s=>s[0]==='晾'&&s[3]==='沼']});

page('心上初霜','雷想','frost heart','把「想」上面的相，換給「雷」下面的田。');
page('冰封的珠子','霜思苞','recover mist seed','用冰雹敲開封冰，在夢裡等田地長出嫩苗。',{par:2});
page('一夜過江','池想雷苞','path heart free free','想起故鄉的那一刻，水池會在霜夜裡結冰。',{locks:{0:[]}});
page('笛聲入箱','笛湘雷想','chest lamp frost heart','竹下藏相，燈下有油。讓初霜喚起往日的回憶。',{par:2});
page('踏水無痕','池伯雷想','ferry free free free','第一處的河面要能通行。試找另一條不靠船的路。',{seal:['無舟渡','池水留在原處，讓整卷結霜。',s=>s[0]==='池'&&s.includes('霜')]});

page('桂月蛟影','校林蛙','flower dragon rest','左岸金桂開，中間蛟龍游，右岸留樹供歇腳。',{par:3});
page('花豹繫舟','貓釣','anchor beast','留下鐵錨穩住渡船，讓花豹跳過山谷。');
page('書院夜巡','蛟桂錨豹','frog scholar protect recover','先聽蛙鳴，再找書院，讓貓守書，最後釣起書匣。',{par:2});
page('渡口候客','油抱招伯持','recover signal recover bell guide','兩處水底都藏了寶物。招船後，拍掌請嚮導出來。',{par:3});
page('飛越丹桂嶺','林僑校蛙','beast free flower free','越過第一道山谷，在第三處等一樹花開。',{par:2,seal:['龍行千里','請蛟龍飛到第一處，讓花照舊開在第三處。',s=>s[0]==='蛟']});

page('木中藏目','林霜苗','light rain grow','拆出霜底的一隻目，讓林能看穿霧、雨能澆到苗。',{locks:{2:[]}});
page('湘水有情','湘林苗','rain light grow','江水化雨，用中間的一雙眼尋找發芽的田。',{locks:{2:[]}});
page('雙泉映月','霜淋苗池坡','rain still grow dry push','雨落第一處，江水照月，幼苗長大，再修路把箱子推回來。',{par:2});
page('千里同春','湘林苗貓釣','rain light grow recover protect','細雨催芽，慧眼破霧。釣回最後一頁，讓靈貓守護天書。',{par:3});
page('天書歸位','林霜湘校蛙','dragon water free flower light','請蛟龍送書，引雨灌溉，讓桂花開，令末處迷霧散去。',{par:4,seal:['湘江雨','保留霜字，改讓第三處的江水落成細雨。',s=>s[1]==='霜'&&s[2]==='淋']});
