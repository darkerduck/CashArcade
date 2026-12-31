import {rivals} from './rivals.js';
export const chapters=['金尾酒館','紫晶寶庫','暗巷密會','熔爐長廳','星月高塔','赤龍王座'];
// Deals are public once revealed. Each challenge fixes the draw so different plans are comparable.
const rows=[
    ['第一桶金','GECF CGEF', '把金幣、王冠放同一堆，讓洛可留下龍蛋和火焰寶石。'],
    ['珠光寶氣','GCFC CEGE GFCG','金幣很耀眼，湊齊三頂王冠更值錢。'],
    ['搶先一步','EEGG CFGE CFFG','輪到你先選。留意後面能孵化的龍蛋。'],
    ['開箱有喜','GHEX FGXH EGHC','一瓶聖水剛好能解開一只寶箱的詛咒。'],
    ['最後一杯','CXEG CHFG GCGX HFEC','看好對面還缺什麼，再決定給多少金幣。'],
    ['王冠成癮','CGEC FGCG CFGE','薇拉捨不得王冠。別讓她湊成三頂。'],
    ['龍穴尋寶','ECCG FGFE CEGF CEGG','試著分兩輪湊出一對龍蛋與火焰寶石。'],
    ['紅寶石宴','HFECG FGCEX CXHGG GHCFC','寶箱與聖水分開拿，也能在同一局解咒。'],
    ['失竊的寶庫','CCXGE HCEGF GEXHC XHGFC','對手有了兩頂王冠，第三頂就很值錢。'],
    ['女王的晚宴','CCEFG HHGFX CGEXC FCHXG','別只看單張分數。想想誰能靠這堆湊套。'],
    ['暗巷交易','EXHG GEHF GFCX HCEG','奇奇常拿走你缺的牌，試著利用這一點。'],
    ['暗藏玄機','EGGHC CFXXG HFEHC XCGFH','把兩件你想要的東西分開放。'],
    ['借月還債','EMFG HEGX CGMC FMGH','末輪發出的月晶價值翻倍。'],
    ['口袋深處','CXHMG GFGCE XHFEC CFXHM','看穿對手想阻止的組合。'],
    ['聲東擊西','HCXEMF MTGCEF GEHXCC XMFEGH','兩邊都想拿的牌，往往是最好的誘餌。'],
    ['第一塊龍鱗','STGE FGTS GGST ESMT','龍牙與龍鱗可鑄成龍甲。布隆不會錯過它們。'],
    ['一爐雙刃','TTSGC SGCEG STFCE EMGGT','先把龍鱗藏進誘餌，讓他替你留下好牌。'],
    ['鍛造試煉','TECGX FSHCG GETXC HFSGM','布隆不喜歡帶著未淨化的寶箱回家。'],
    ['熔金之夜','TECTGF HHGSXC ESMGCT STCEFM','只差一件的套裝可以讓分差瞬間翻轉。'],
    ['百鍊成甲','TXEHC SGSFG CMTES XHSTG HCGFM','末輪雙倍月晶與龍甲，選哪一邊？'],
    ['月光航線','AMGC GCEE ACFG GMMA','星盤與月晶能湊成星月交輝。'],
    ['第二次日落','CAMGS THGGX AEMFC AMHFG','月晶加倍時，星月組合的額外分數不變。'],
    ['夜空裂縫','XHGATE GSMEFC CGEFAH MXCAGM','把月晶送給觀星師，換你最想要的牌。'],
    ['沉睡的星辰','HCGXA FFEMG CEHAF TSGGC AMMSE','同時比較自己得分與對方得分。'],
    ['群星歸位','AGXTHC CFSEGM MHGEAC GXTFES AMXHCG','最後一輪前，先為月晶留下星盤。'],
    ['鳳凰之羽','WPEG FSGT EPWG SMPWF','銀聖杯和火羽能組成鳳凰祭器。'],
    ['兩族盟約','CPAEG WGFST MXGHP CECFW PSTGM','男爵會精算兩堆的分差，試著跨輪布局。'],
    ['破碎王座','HCTGWX SEAMFG CEPWHG FHGXCS MPATWG','同時保留兩種湊套機會。'],
    ['騎士的誓約','GWAET PCXSH ECCFG WAHTS GCEFP AMPWG','一次讓利，換下一輪先選時的優勢。'],
    ['巨龍分贓大會','WCGAXF HTGEPS MCFXGH SWEAGC THGXCE PAFMWM','六種套裝全部登場。贏下最後一桌！']
];
export const moon=(s,last)=>last?s.replaceAll('M','m'):s;
export const stages=rows.map(([name,cards,tip],id)=>{
    const raw=cards.split(' '),rival=Math.floor(id/5);
    const deals=raw.map((s,i)=>moon(s,i===raw.length-1));
    return {id,name,tip,deals,rival,first:[2,6,8,11,13,16,18,21,23,26,28].includes(id)?1:0};
});

export function random(seed){
    let x=seed>>>0;
    return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}
function shuffle(a,rng){
    for(let i=a.length-1;i>0;i--){
        const j=Math.floor(rng()*(i+1));
        [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
}
export function contestants(seed){
    return shuffle(rivals.map((_,i)=>i),random(seed)).slice(0,3);
}
export function draw(seed,rounds=4){
    const rng=random(seed^0x746176);
    const bag=shuffle([...'GGGCCCEEFFXHMMATSWPG'],rng);
    if(rounds===6)bag.push(...shuffle([...'GGEFXHAMWP'],rng));
    if(rounds===2)bag.splice(0,bag.length,...shuffle([...'GGCEFXHMTS'],rng));
    // Guarantee a late moon for both players to plan around.
    const i=bag.indexOf('M');
    [bag[i],bag[bag.length-1]]=[bag[bag.length-1],bag[i]];
    return Array.from({length:rounds},(_,n)=>moon(bag.slice(n*5,n*5+5).join(''),n===rounds-1));
}
export function cupDeals(seed,match){return draw((seed+Math.imul(0x9e3779b9,match+1))>>>0);}
