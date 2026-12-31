// Each entry describes a playable decomposition, not an etymology.
// Components keep their printed form when moved. Scripts never infer parts from font metrics.
export const glyphs={};
const forms=new Map();
function group(shape,rows){
    for(const [word,parts,art,caption] of rows){
        const key=shape+parts;
        if(forms.has(key)||glyphs[word])throw Error('Duplicate glyph '+word);
        glyphs[word]={word,shape,parts:[...parts],art,caption};
        forms.set(key,word);
    }
}
group('side',[
    ['池','氵也','pool','一池深水，霜降時會結成冰面。'],
    ['地','土也','land','水退成平地，紙鶴能步行通過。'],
    ['他','亻也','sage','旅人提燈，在山徑為你引路。'],
    ['坡','土皮','hill','陡坡攔住了木箱。'],
    ['波','氵皮','wave','捲起一重浪，把木箱推上岸。'],
    ['泊','氵白','boat','小舟停泊，能渡水也能接船。'],
    ['柏','木白','pine','常青的柏木，給紙鶴落腳。'],
    ['伯','亻白','sage','老船伯熟悉山路，願意帶路。'],
    ['拍','扌白','clap','拍掌的響聲能喚醒守門人。'],
    ['林','木木','grove','雙木成林，林蔭可供歇腳。'],
    ['相','木目','eye','一雙慧眼，能看穿山霧。'],
    ['休','亻木','rest','旅人倚著樹歇腳。'],
    ['橋','木喬','bridge','拱橋跨過深澗與河水。'],
    ['僑','亻喬','sage','遠方旅人，熟悉異鄉的方向。'],
    ['住','亻主','house','住人的小屋，能遮風避雨。'],
    ['柱','木主','post','木柱托起屋簷，也能繫船。'],
    ['注','氵主','stream','水注入乾涸的田地。'],
    ['桶','木甬','bucket','木桶接水，留給幼苗。'],
    ['湧','氵甬','wave','湧泉抬高水位，把木箱送上岸。'],
    ['洞','氵同','cave','石洞能避雨，卻照不亮山路。'],
    ['桐','木同','bloom','開花的梧桐，能引來棲鳥。'],
    ['銅','金同','coin','古銅錢，能當渡船的船資。'],
    ['鈴','金令','bell','鈴聲清脆，能喚醒守門人。'],
    ['泠','氵令','stream','清涼的溪水，能灌溉田地。'],
    ['泡','氵包','bubble','輕盈的水泡，能托起沉物。'],
    ['抱','扌包','rest','伸手抱住幼鳥，給牠安穩的歇處。'],
    ['清','氵青','pool','水色澄清，能照見水底的字。'],
    ['晴','日青','sun','陽光照亮整卷山路，驅散迷霧。'],
    ['請','言青','letter','寫下請帖，邀來遠客。'],
    ['詩','言寺','script','詩句傳到書院，點亮書燈。'],
    ['時','日寺','clock','日晷報時，讓沉睡的城門開啟。'],
    ['侍','亻寺','sage','侍者在驛站提燈引路。'],
    ['持','扌寺','hand','握住繫繩，讓小舟停穩。'],
    ['沼','氵召','marsh','濕軟泥沼，降霜後可以通行。'],
    ['昭','日召','sun','一輪明日照亮山霧中的路。'],
    ['招','扌召','hand','揮手招呼，引來渡口小舟。'],
    ['涼','氵京','stream','山谷清涼，適合休息。'],
    ['晾','日京','cloth','暖日曬乾濕漉漉的書頁。'],
    ['諒','言京','letter','一封回信，為旅人解開誤會。'],
    ['校','木交','school','書院大門敞開，能收下詩卷。'],
    ['蛟','虫交','dragon','蛟龍騰起，能載你渡過河澗。'],
    ['桂','木圭','bloom','金桂開花，為山野添香。'],
    ['蛙','虫圭','frog','青蛙鳴叫，喚醒守門人。'],
    ['油','氵由','oil','燈油備妥，能點亮書燈。'],
    ['抽','扌由','rod','抽起繩索，將寶物提上岸。'],
    ['貓','豸苗','cat','靈貓輕巧無聲，能守護書卷。'],
    ['豹','豸勺','leopard','花豹有力，能躍過峽谷。'],
    ['錨','金苗','anchor','鐵錨沉入水底，穩住渡船。'],
    ['釣','金勺','rod','釣竿垂下，鉤起水底的沉物。'],
]);
group('stack',[
    ['雷','雨田','storm','雷聲響遍整卷，喚醒所有守門人。'],
    ['雹','雨包','hail','冰雹砸開封在冰裡的寶物。'],
    ['苗','艹田','sprout','田裡冒出嫩苗，遇雨就會長大。'],
    ['苞','艹包','bud','含苞的花朵，見到陽光就盛開。'],
    ['思','田心','heart','靜心思索，找回散落的記憶。'],
    ['想','相心','dream','心裡浮起遠方的夢境。'],
    ['霜','雨相','frost','霜覆整卷，水池與泥沼都能結冰。'],
    ['霖','雨林','rain','甘霖落滿整卷，滋養田裡的幼苗。'],
    ['箱','竹相','chest','裝著失落字頁的木箱。'],
    ['笛','竹由','flute','笛聲悠揚，能喚醒守門人。'],
]);
group('nested',[
    ['湘','氵木目','river','湘江水路，降霜後可踏冰而行。'],
    ['淋','氵木木','rain','細雨落下，滋養整卷的幼苗。'],
]);
// A compound may move intact or expose its two smaller components in the last chapter.
forms.set('side氵相','湘');forms.set('side氵林','淋');
const compounds={相:'木目',林:'木木'};
export function splitWord(word,deep=false){
    const g=glyphs[word];
    if(!deep&&g.shape==='nested')return {shape:'side',parts:['氵',word==='湘'?'相':'林']};
    if(deep&&g.shape==='stack'&&compounds[g.parts[1]]){
        return {shape:'crown',parts:[g.parts[0],...compounds[g.parts[1]]]};
    }
    return {shape:g.shape,parts:[...g.parts]};
}
export function compose(shape,parts){
    if(shape==='crown'){
        const base=Object.keys(compounds).find(k=>compounds[k]===parts.slice(1).join(''));
        return base&&forms.get('stack'+parts[0]+base);
    }
    return forms.get(shape+parts.join(''));
}
export const words=Object.keys(glyphs);
export const structure={side:'左右',stack:'上下',nested:'左中右',crown:'上、左下、右下'};
