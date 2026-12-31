import {cities,missions,pad,art} from './cities.js';
import {Camera,exposure,evaluate,LEAD} from './engine.js';
import {Archive,CAPACITY} from './archive.js';
import {loadPlate,photograph,printPhoto,Viewfinder} from './renderer.js';
import * as score from './score.js';

const $=id=>document.getElementById(id);
const el=(name,value,cls)=>{
    const n=document.createElement(name);
    if(value)n.textContent=value;
    if(cls)n.className=cls;
    return n;
};
const text=(n,s)=>{if(n.textContent!==s)n.textContent=s;};
const icon=id=>{
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#'+id);svg.append(use);svg.setAttribute('aria-hidden','true');return svg;
};
const button=(copy,fn,cls)=>{
    const n=el('button',copy,cls);n.onclick=fn;return n;
};
const archive=new Archive(),still=matchMedia('(prefers-reduced-motion: reduce)');
const modal=$('modal'),panel=$('panel'),actions=$('actions'),field=$('field'),sky=$('sky');
const action=(copy,fn,cls)=>{const n=button(copy,fn,cls);actions.append(n);return n;};
const para=(copy,cls)=>panel.append(el('p',copy,cls));
const notice=()=>{if(archive.warning)para(archive.warning,'notice');};
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const sound=globalThis.CashArcadeAudio?.create({
    storageKey:'casharcade-thunder-sound-muted',toggleButton:$('effect'),musicMix:true,outputLevel:.28,
});
const music=globalThis.CashArcadeMusic?.create({
    storagePrefix:'casharcade-thunder-music',score,volumeInput:$('volume'),toggleButton:$('music'),
    volumeLabel:$('percent'),trackLabel:$('track'),audioOutput:sound?.musicOutput,fills:false,
});
const cue=(name,delay)=>sound?.play(name,delay);
let game=null,view=null,raf=0,last=0,lastPaint=0,announced=-1,feedback=null;
let back=null,busy=false,preview=false,restartMusic=false,sceneId=0,drag=null;
const held=new Set();
const current=()=>missions[archive.data.current];

function updateAudio(){
    const off=!music||$('music').getAttribute('aria-pressed')==='false'||$('volume').value==='0'||$('track').textContent.includes('無法');
    if(preview&&off){preview=false;music?.pause();}
    $('listen').disabled=off;
    $('listen').textContent=preview?'停止試聽':'試聽';
    $('listen').setAttribute('aria-pressed',String(preview));
    if(!music)$('track').textContent='配樂無法載入';
    else if(!$('track').textContent.includes('無法'))$('track').textContent=current().subject.city+' · '+score.profile(current().city+1).label;
    $('effect').textContent=sound&&!sound.isMuted()?'音效開':'音效關';
}
$('effect').disabled=!sound;
$('volume').disabled=$('music').disabled=!music;
$('listen').onclick=()=>{
    preview=!preview;
    if(preview){restartMusic=true;music?.start(current().city+1);}
    else music?.pause();
    updateAudio();
};
$('music').addEventListener('click',updateAudio);
$('effect').addEventListener('click',updateAudio);
$('volume').addEventListener('input',updateAudio);

function stop(){
    cancelAnimationFrame(raf);raf=0;
    held.clear();drag=null;
    game?.pause();music?.pause();
    preview=false;
    if(!$('soundPanel').hidden)updateAudio();
}
function close(){
    if(preview)stop();
    if(modal.open)modal.close();
    back=null;
}
function open(type,kicker,title,dismiss){
    stop();sceneId++;
    back=dismiss;
    modal.dataset.mode=type; $('close').hidden=!dismiss;
    $('soundPanel').hidden=type!=='sound';
    $('kicker').textContent=kicker;$('heading').textContent=title;
    panel.replaceChildren();actions.replaceChildren();
    if(!modal.open)modal.showModal();
    else if(dismiss)$('close').focus({preventScroll:true});
    modal.scrollTop=0;
}
function studio(){
    stop();close();sceneId++;game=null;view=null;
    field.hidden=true;$('studio').hidden=false;
    const m=current();
    text($('begin').querySelector('span'),archive.stars?'繼續拍攝':'開始拍攝');
    text($('begin').querySelector('small'),m.subject.city+' · '+m.name);
    text($('map').querySelector('small'),'★ '+archive.stars+' / '+missions.length*3);
    text($('album').querySelector('small'),archive.data.album.length+' 張收藏');
    text($('guide').querySelector('small'),archive.discovered+' / '+cities.length+' 種');
    text($('warning'),archive.warning);
}
function resume(){
    close();
    if(!game||game.state==='developed')return studio();
    game.resume();
    sky.focus({preventScroll:true});
    if(restartMusic)music?.start(game.mission.city+1,game.result.found?'image':0);
    else music?.resume();
    restartMusic=false;
    last=performance.now();lastPaint=0;
    redraw();raf=requestAnimationFrame(frame);
}
function homeOrResume(){if(game?.state==='paused')resume();else studio();}
function pauseMenu(){
    open('pause',game.mission.subject.city,'拍攝暫停',resume);
    para('雷擊倒數已停止。回照相館或更換任務會捨棄這張未沖洗的底片。');
    action('繼續拍攝',resume,'gold wide');
    action('換新底片',()=>start(game.mission.id));action('選擇城市',()=>cityMap(pauseMenu));
    action('回照相館',studio);
}
function discard(fn,title){
    if(!game.shots.length)return fn();
    open('confirm','底片尚未沖洗',title,resume);
    para('目前這張底片將會捨棄。已收藏的照片和通關紀錄會保留。');
    action('繼續拍攝',resume,'gold');action('捨棄底片',fn);
}
function setupSound(){
    open('sound','THUNDER EXPOSURE','聲音設定',homeOrResume);
    updateAudio();action('完成',homeOrResume,'gold');
}
function help(){
    open('help','FIELD NOTES','攝影手冊',homeOrResume);
    for(const [title,desc] of [
        ['01　移動相機','點擊或拖曳夜空，讓金色取景框跟著你。也能用方向鍵或 WASD 移動，按住 Shift 微調。'],
        ['02　等閃電','白圈代表生物部位。亮起時讓白圈靠近框中心，框變綠後按快門或空白鍵。亮度條到頂時最清楚。每道閃電可拍一次，等待不扣底片。'],
        ['03　疊在同一張底片','一次只記最靠近中心的部位。點底片可暫停查看。每按一次快門就多一次曝光，拍空或重拍也算。要拍三處時，第四次會泛白、第五次全白。要拍四處時，各多一次機會。'],
        ['04　沖洗與收藏','集齊所有部位後按「沖洗照片」或 Enter。完整度占 50 分，對焦和時機各占 25 分，每次多餘曝光扣 8 分。全收集就過關，75 分二星，90 分且沒浪費曝光得三星。'],
        ['05　進階任務','追光只會照亮指定部位。定焦在閃電時鎖定取景框，先記住位置，等下次輪到它再拍。P 或 Esc 暫停，R 換底片。'],
    ]){
        const p=el('p');p.append(el('strong',title),el('br'),desc);panel.append(p);
    }
    action('知道了',homeOrResume,'gold');
}
async function start(id){
    if(busy||!archive.available(id))return;
    const mission=missions[id];
    busy=true;stop();close();$('loading').hidden=false;
    // Request audio inside the original click/key gesture, before waiting on art.
    sound?.resume();
    let image;
    try{image=await loadPlate(mission.city);}
    catch{
        open('error','THUNDER EXPOSURE','無法載入場景',studio);
        para('請檢查連線後再試一次。');
        action('重新載入',()=>start(id),'gold');action('回照相館',studio);return;
    }finally{busy=false;$('loading').hidden=true;}
    archive.select(id);
    game=new Camera(id);
    view=new Viewfinder(sky,image,mission);
    $('studio').hidden=true;field.hidden=false;
    text($('place').querySelector('span'),pad(id+1)+'  '+mission.subject.city);
    text($('place').querySelector('b'),mission.subject.name+' · '+mission.name);
    $('marks').replaceChildren(...mission.marks.map(([name])=>el('span',name)));
    feedback=null;announced=-1;restartMusic=true;
    previewFilm();
    if(document.hidden){redraw();pauseMenu();return;}
    cue('studioFilm');resume();
}
function exposureStrip(strip){
    const {mission,shots}=game;
    strip.replaceChildren();
    const seen=new Set();
    for(let i=0;i<game.result.limit-1;i++){
        const shot=shots[i],frame=el('div','','negative');
        const reserve=i===mission.marks.length;
        if(reserve)frame.classList.add('reserve');
        if(!shot){
            frame.append(el('span',pad(i+1)),el('small',reserve?'泛白':'待曝光'));
        }else{
            const image=el('canvas'),repeated=seen.has(shot.hit);
            image.width=144;image.height=92;view.crop(image,shot);
            const name=shot.hit<0?(shot.light?'拍空':'太暗'):mission.marks[shot.hit][0];
            frame.classList.add(shot.hit<0||repeated?'missed':'kept');
            frame.append(image,el('small',shot.hit>=0&&repeated?'重拍':name));
            seen.add(shot.hit);
        }
        strip.append(frame);
    }
}
function previewFilm(){
    exposureStrip($('strip'));
    printPhoto($('film'),view.image,game.mission,game.shots);
    const {limit,complete}=game.result;
    const danger=game.shots.length===limit-1;
    field.classList.toggle('danger',danger);
    text($('used'),danger?'再拍會全白':game.shots.length+' / '+(limit-1)+' 次曝光');
    $('print').disabled=!game.shots.length;
    $('print').classList.toggle('done',complete);
    text($('print'),complete?'沖洗照片':'提前沖洗');
}
function redraw(){
    const light=game.sky,{mission,result}=game;
    view.draw(game,still.matches);
    const hit=exposure(mission,game.aim,light).hit;
    field.classList.toggle('lit',light.bright);
    const name=light.target===null?'':mission.marks[light.target][0];
    text($('signal'),light.bright?(game.lastStrike===light.strike?'已曝光':game.locked?'定焦 · '+name:name?'快門 · '+name:'閃電亮起'):name?'下次 · '+name:'閃電倒數');
    text($('timer'),(Math.ceil(light.left*10)/10).toFixed(1)+'s');
    const power=light.bright?light.intensity:1-light.left/(light.strike<0?LEAD:mission.period-mission.lit);
    document.querySelector('.meter i').style.transform='scaleX('+Math.max(0,power)+')';
    for(const [i,n] of [...$('marks').children].entries()){
        n.classList.toggle('caught',!!result.best[i]);n.classList.toggle('aimed',i===hit);
    }
    $('snap').disabled=!game.ready;
    let status=mission.rank===0?'拖曳或點擊夜空移動取景框，等閃電照出白圈。':mission.rule;
    if(light.bright){
        if(hit>=0)status=result.best[hit]?'已拍到'+mission.marks[hit][0]+'，換下一處。':'已對準'+mission.marks[hit][0]+'！按快門或空白鍵。';
        else status=game.locked?'記住白圈的位置，在下次雷擊前移過去。':'將白圈移入框內，框變綠就能拍。';
    }
    if(light.bright&&game.lastStrike===light.strike)status='這道閃電已拍過，等下一道再拍。';
    if(feedback&&game.time<feedback.until)status=feedback.message;
    if(result.complete)status='部位已集齊！按「沖洗照片」完成作品。';
    else if(game.shots.length===result.limit-1)status='再拍會洗白。可以先沖洗查看，或換一張新底片。';
    text($('message'),status);
}
function advance(now){
    if(!game||game.state!=='running')return;
    const dt=Math.max(0,(now-last)/1000);
    last=Math.max(last,now);
    if(held.size){
        const h=k=>Number(held.has(k));
        const dx=h('ArrowRight')+h('KeyD')-h('ArrowLeft')-h('KeyA');
        const dy=h('ArrowDown')+h('KeyS')-h('ArrowUp')-h('KeyW');
        const speed=(held.has('ShiftLeft')||held.has('ShiftRight')?16:53)*Math.min(dt,.1);
        game.point(game.aim.x+dx*speed,game.aim.y+dy*speed*16/9);
    }
    game.tick(dt);
    if(game.sky.bright&&announced!==game.sky.strike){
        announced=game.sky.strike;cue('studioStorm');
    }
}
function frame(now){
    if(game?.state!=='running')return;
    advance(now);
    if(now-lastPaint>=30||held.size){redraw();lastPaint=now;}
    raf=requestAnimationFrame(frame);
}
function point(e){
    if(game?.state!=='running')return;
    advance(performance.now());
    const rect=sky.getBoundingClientRect();
    game.point(100*(e.clientX-rect.x)/rect.width,100*(e.clientY-rect.y)/rect.height);
    redraw();
}
function shutter(){
    if(game?.state!=='running')return;
    advance(performance.now());
    const event=game.shoot();
    if(!event)return;
    const {shot,duplicate}=event;
    cue('studioClick');music?.duck();
    if(game.result.burnt)return showResult();
    const good=shot.hit>=0;
    cue(good&&!duplicate?'studioFocus':'studioMiss',.11);
    if(good)music?.phase('image');
    feedback={until:game.time+1.18,message:good?(duplicate?'重複曝光 · ':'拍到了 · ')+game.mission.marks[shot.hit][0]+
        '　對焦 '+shot.focus+'　時機 '+shot.light:shot.light?'沒有對準白圈，這次只拍到雲層。':'太暗了，等閃電亮起再拍。'};
    previewFilm();redraw();
}
function develop(){
    if(game?.state!=='running'||!game.shots.length)return;
    if(game.result.complete){game.develop();showResult();return;}
    open('confirm','DARKROOM','還沒拍齊，要沖洗嗎？',resume);
    para('少了部位就無法過關。你可以繼續疊曝，或現在沖洗並下載這張照片。');
    action('繼續拍攝',resume,'gold');action('現在沖洗',()=>{game.resume();game.develop();showResult();});
}
function inspect(){
    open('film','MULTIPLE EXPOSURE','底片預覽',resume);
    const image=photograph(view.image,game.mission,game.shots);
    image.className='print';panel.append(image);
    const strip=el('div','','strip');exposureStrip(strip);panel.append(strip);
    const {result,mission}=game;
    para('已拍到 '+result.found+' / '+mission.marks.length+' 處　·　曝光 '+game.shots.length+' 次');
    const missing=mission.marks.filter((_,i)=>!result.best[i]).map(m=>m[0]);
    if(missing.length)para('還缺 '+missing.join('、'));
    para('第 '+(result.limit-1)+' 次會泛白，第 '+result.limit+' 次全白。','notice');
    action('回到相機',resume,'gold');
}

function proof(image,m,shots){
    const photo=photograph(image,m,shots),r=evaluate(m,shots);
    photo.className='print';photo.setAttribute('role','img');
    photo.setAttribute('aria-label',m.subject.city+' · '+m.subject.name+'，'+r.found+' 處入鏡');
    panel.append(photo);
    para(stars(r.stars)+'　'+r.score+' / 100 分　·　曝光 '+shots.length+' 次','stats');
    if(!r.burnt)para('拍到 '+r.found+' / '+m.marks.length+' 處　對焦 '+r.focus+'　時機 '+r.light+
        (r.waste?'　多餘曝光 −'+8*r.waste:''),'fine');
    const download=action('下載 PNG',()=>{
        const link=el('a');
        link.href=photo.toDataURL('image/png');
        link.download='雷雨照相館-'+pad(m.id+1)+'-'+m.subject.name+'-'+r.score+'.png';
        link.click();
    });
    download.prepend(icon('down'));
}
function rating(entry){
    const row=el('div','','rate');
    row.append('我的評分');
    function refresh(){
        for(const [i,b] of [...row.children].entries()){
            b.setAttribute('aria-pressed',String(i<entry.rating));
            b.textContent=i<entry.rating?'★':'☆';
        }
    }
    for(let i=1;i<=5;i++){
        const b=button('',()=>{
            archive.rate(entry.uid,entry.rating===i?0:i);refresh();
            if(archive.warning&&!panel.querySelector('.notice'))notice();
        });
        b.setAttribute('aria-label','評為 '+i+' 星');row.append(b);
    }
    refresh();panel.append(row);
}
function collection(id,shots){
    const existing=archive.find(id,shots);
    if(existing){rating(existing);return;}
    const save=action('收藏照片',()=>{
        const entry=archive.collect(id,shots);
        if(!entry)return;
        save.textContent='已收藏';save.disabled=true;
        rating(entry);notice();
    });
    save.prepend(icon('heart'));actions.prepend(save);
    if(archive.data.album.length>=CAPACITY){
        save.disabled=true;save.textContent='相簿已滿';
        para('可先下載照片。刪除舊收藏後，可從圖鑑補收藏各關最佳作品。','notice');
    }
}
function showResult(){
    const {result:r,mission:m,shots}=game;
    const best=archive.record(game);
    open('result',m.subject.city+'  /  '+m.name,r.complete?m.subject.name+' · '+(best?'最佳作品':'沖洗完成'):
        r.burnt?'底片洗白了':'還少了幾處',null);
    cue(r.burnt?'studioBurn':'studioPrint');
    proof(view.image,m,shots);
    if(r.complete){
        collection(m.id,shots);
        const last=m.id===missions.length-1;
        action(last?'選擇城市':'下一關',last?()=>cityMap(studio):()=>start(m.id+1),'gold');
        if(archive.data.records.every(Boolean))para('十八關全部完成！各關最佳照片都能從生物圖鑑重新沖印。','notice');
    }else if(r.burnt)para('第 '+r.limit+' 次曝光讓底片全白。下次拍齊後，記得馬上沖洗。','missing');
    else para('還缺 '+m.marks.filter((_,i)=>!r.best[i]).map(v=>v[0]).join('、')+'，換新底片再試一次。','missing');
    action('再拍一次',()=>start(m.id),r.complete?'':'gold');
    action('回照相館',studio);notice();
}
function cityImage(i,cls){
    const image=el('img','',cls);
    image.src=art(i);image.alt='';
    return image;
}
function cityMap(dismiss){
    open('map',archive.stars+' / '+missions.length*3+'  ★','選擇城市',dismiss);
    const grid=el('div','','grid');panel.append(grid);
    cities.forEach((c,i)=>{
        const tile=button('',()=>levels(i,dismiss),'tile');
        if(i===current().city)tile.dataset.current='';
        const count=[0,1,2].reduce((n,j)=>n+(archive.best(i*3+j)?.stars||0),0);
        tile.append(cityImage(i),el('b',pad(i+1)+'　'+c.city),el('small',c.name+'　★ '+count+' / 9'));
        grid.append(tile);
    });
    action('返回',dismiss);
}
function levels(i,dismiss){
    const c=cities[i],returnMap=()=>cityMap(dismiss);
    open('levels',c.name,c.city,returnMap);
    panel.append(cityImage(i,'cityBanner'));
    for(const m of missions.filter(m=>m.city===i)){
        const level=button(pad(m.id+1)+'　'+m.name,()=>{
            if(game?.state==='paused'&&game.shots.length)discard(()=>start(m.id),'切換任務並換新底片？');
            else start(m.id);
        },'level');
        const best=archive.best(m.id);
        level.disabled=!archive.available(m.id);
        if(m===current())level.dataset.current='';
        level.append(el('span',level.disabled?'通過上一關解鎖':stars(best?.stars||0)),el('small',m.rule));
        panel.append(level);
    }
    action('返回城市',returnMap);
}
function guide(){
    open('guide',archive.discovered+' / '+cities.length+'  SPECIES','生物圖鑑',studio);
    const grid=el('div','','grid');panel.append(grid);
    cities.forEach((c,i)=>{
        const found=!!archive.best(i*3);
        const tile=button('',found?()=>species(i):()=>start(i*3),'tile');
        const image=found?cityImage(i):el('div','','placeholder');
        if(!found)image.append(icon('lock'));
        tile.append(image,el('b',found?c.name:'未發現'),el('small',c.city+(found?'　查看紀錄':'　前往拍攝')));
        grid.append(tile);
    });
    action('回照相館',studio);
}
function species(i){
    const c=cities[i];
    open('archive',c.city,c.name,guide);
    panel.append(cityImage(i,'cityBanner'));
    para(c.story);para('點選已完成的任務，可重新沖印最佳作品。','fine');
    for(const m of missions.filter(m=>m.city===i)){
        const best=archive.best(m.id);
        const b=button(pad(m.id+1)+'　'+m.name,best?()=>showPhoto(m.id,archive.data.records[m.id],()=>species(i)):()=>start(m.id),'level');
        b.disabled=!archive.available(m.id);
        b.append(el('span',best?best.score+' 分　'+stars(best.stars):b.disabled?'未解鎖':'前往拍攝'));
        panel.append(b);
    }
    action('返回圖鑑',guide);
}
function album(){
    const entries=archive.data.album;
    open('album',entries.length+' / '+CAPACITY+'  PRINTS','我的相簿',studio);
    if(!entries.length){
        para('還沒有收藏。拍齊部位並沖洗後，按「收藏照片」就能在這裡為作品評分。','empty');
        if(archive.discovered)action('從圖鑑挑選',guide);
        action('前往拍攝',()=>start(current().id),'gold');
    }else{
        const grid=el('div','','grid'),images=new Map(),token=sceneId;
        panel.append(grid);
        for(const entry of entries){
            const {id,shots,rating}=entry,m=missions[id];
            const tile=button('',()=>showPhoto(id,shots,album,entry),'tile'),thumb=el('canvas');
            thumb.width=320;thumb.height=180;
            tile.append(thumb,el('b',m.subject.name+' · '+m.name),el('small',evaluate(m,shots).score+' 分　'+
                (rating?'★'.repeat(rating):'未評分'),'rating'));
            grid.append(tile);
            if(!images.has(m.city))images.set(m.city,loadPlate(m.city));
            images.get(m.city).then(image=>{
                if(token===sceneId)printPhoto(thumb,image,m,shots);
            }).catch(()=>thumb.replaceWith(el('div','無法載入','placeholder')));
        }
    }
    notice();action('回照相館',studio);
}
async function showPhoto(id,shots,returnTo,entry){
    const m=missions[id];
    open('photo',m.subject.city+'  /  '+m.name,m.subject.name+(entry?'':' · 最佳作品'),returnTo);
    const token=sceneId;
    para('沖印中…');
    let image;
    try{image=await loadPlate(m.city);}
    catch{
        if(token===sceneId){
            panel.replaceChildren();para('無法載入照片。請檢查網路後再試一次。');
            action('重試',()=>showPhoto(id,shots,returnTo,entry));
        }
        return;
    }
    if(token!==sceneId)return;
    panel.replaceChildren();proof(image,m,shots);collection(id,shots);notice();
    if(entry)action('刪除收藏',()=>{
        open('confirm','ALBUM','刪除這張收藏？',()=>showPhoto(id,shots,returnTo,entry));
        para('這張照片和個人評分將從相簿移除，圖鑑與最佳紀錄會保留。');
        action('取消',back,'gold');action('確認刪除',()=>{archive.remove(entry.uid);album();},'remove');
    },'remove');
    action('返回',returnTo,'gold');
}

$('begin').onclick=()=>start(current().id);
$('map').onclick=()=>cityMap(studio);
$('album').onclick=album;
$('guide').onclick=guide;
$('close').onclick=()=>back?.();
modal.oncancel=e=>{e.preventDefault();back?.();};
$('preview').onclick=inspect;
$('leave').onclick=()=>discard(studio,'回到照相館？');
$('retry').onclick=()=>discard(()=>start(game.mission.id),'換一張新底片？');
$('place').onclick=()=>cityMap(resume);
$('snap').onclick=shutter;
$('pause').onclick=pauseMenu;
$('print').onclick=develop;
for(const node of document.querySelectorAll('.audio'))node.onclick=setupSound;
for(const node of document.querySelectorAll('.help'))node.onclick=help;

sky.onpointerdown=e=>{
    if(e.button||drag!==null||modal.open)return;
    drag=e.pointerId;sky.setPointerCapture(drag);point(e);
};
sky.onpointermove=e=>{if(drag===e.pointerId)point(e);};
sky.onlostpointercapture=e=>{if(drag===e.pointerId)drag=null;};

const movement=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight'];
window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||busy||modal.open)return;
    if(!game){
        if(e.code==='Space'&&!e.repeat&&e.target===document.body){e.preventDefault();start(current().id);}
        return;
    }
    if(game.state!=='running')return;
    if(movement.includes(e.code)){
        if(!e.code.startsWith('Shift'))e.preventDefault();
        if(!e.repeat){advance(performance.now());held.add(e.code);}
        return;
    }
    if(e.code==='Enter'&&e.target.closest('button')&&e.target.matches(':focus-visible')&&e.target!==$('snap'))return;
    const fn={Space:shutter,KeyP:pauseMenu,Escape:pauseMenu,Enter:develop,KeyR:$('retry').onclick}[e.code];
    if(fn){e.preventDefault();if(!e.repeat)fn();}
});
window.addEventListener('keyup',e=>{
    if(held.has(e.code)){advance(performance.now());held.delete(e.code);redraw();}
});
function suspend(){
    if(busy)return;
    if(game?.state==='running')pauseMenu();
    else if(preview)stop();
}
window.addEventListener('blur',suspend);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
studio();
