import {SOFT,N,blank,pinch,dye,step,anneal,thin,mean,clamp,width,neck,minerals,patterns,forms,speeds} from './kiln.js';
import {orders,chapters,tag,summary,assess,zone} from './orders.js';
import {Archive,CAP} from './archive.js';
import {studio,framing} from './renderer.js';
import {overlay} from './guide.js';
import * as score from './score.js';

const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const audio=globalThis.CashArcadeAudio?.create({storageKey:'casharcade-glass-sound-muted',toggleButton:$('sfx'),musicMix:true,outputLevel:.33});
const music=globalThis.CashArcadeMusic?.create({storagePrefix:'casharcade-glass-music',score,audioOutput:audio?.musicOutput,
    toggleButton:$('bgm'),volumeInput:$('gain'),volumeLabel:$('percent'),trackLabel:$('track'),fills:false});
const sound=key=>audio?.play('glass'+key);
const book=new Archive(),dialog=$('modal'),body=$('content'),buttons=$('buttons');
const canvas=$('glass'),room=new Image();
room.src='./atelier.jpg';
const decoded=room.decode();
let engine,roomReady=false;
decoded.then(()=>{roomReady=true;}).catch(()=>{});
const tools=['blow','fire','jaw','ore','turn'];
const labels=['吹氣','回火','夾具','礦色','旋轉'];
const current=()=>order?.id??null;
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const initial=()=>({yaw:-.22,tilt:.105});
const track=()=>g?g.form+1:1;
const selector={order:'客製委託',free:'自由創作'};
let g=null,order=null,view=initial(),history=[],saved=-1,lastGood=null;
let tool='blow',ore=0,at=.5,held=null,hover=false;
let goBack=null,listening=false,lastTick=0,paintAt=0,persistAt=0,dirty=true;
let noticeTimer,prevTip='',galleryPage=0;
function node(tag,text,cls){
    const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;
}
function icon(id){
    const ns='http://www.w3.org/2000/svg',el=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use');
    el.setAttribute('aria-hidden','true');use.setAttribute('href','#i-'+id);el.append(use);return el;
}
function button(parent,text,click,cls){
    const b=node('button',text,cls);b.type='button';b.onclick=click;parent.append(b);return b;
}
const action=(text,click,cls)=>button(buttons,text,click,cls);
function note(text){
    clearTimeout(noticeTimer);$('notice').textContent=text;$('notice').hidden=false;
    noticeTimer=setTimeout(()=>$('notice').hidden=true,2200);
}
function storage(){
    $('warning').hidden=!book.warning;$('warning').textContent=book.warning;
}
function save(){
    if(g&&['work','cool'].includes(g.phase))book.draft(current(),g,lastGood);
    storage();
}
function close(){
    if(dialog.open)dialog.close();
    if(listening){music?.pause();listening=false;}
    goBack=null;lastTick=0;dirty=true;
    if(g&&g.phase!=='broken')music?.resume();
}
function pop(kind,kicker,title,back=close){
    stop();save();music?.pause();listening=false;goBack=back;
    $('kicker').textContent=kicker;$('heading').textContent=title;
    body.replaceChildren();buttons.replaceChildren();
    dialog.dataset.view=kind;$('mix').hidden=kind!=='audio';$('close').hidden=!back;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    if(back)$('close').focus({preventScroll:true});
}
$('close').onclick=()=>goBack?.();
dialog.oncancel=e=>{e.preventDefault();goBack?.();};
dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)goBack?.();
};
function home(){
    stop();save();g=null;order=null;saved=-1;close();
    $('home').hidden=false;$('work').hidden=true;music?.pause();
    document.querySelector('#story small').textContent=book.data.drafts.order?'繼續製作':book.total?book.total+' / 90 ★':'30 件委託';
    document.querySelector('#free small').textContent=book.data.drafts.free?'繼續創作':'6 款玻璃胚';
    document.querySelector('#gallery small').textContent=book.data.gallery.length+' 件收藏';
    $('notice').hidden=true;window.scrollTo(0,0);
}
async function ensure(){
    if(engine)return true;
    try{
        if(!roomReady)await decoded;
        engine=studio(canvas,room);
        if(!engine)throw new Error('WebGL2');
        return true;
    }catch(e){
        pop('error','玻璃工坊','工作台無法啟動');
        body.append(node('p',roomReady?'請使用支援 WebGL 2 的瀏覽器，並啟用硬體加速。原有作品仍保存在本機。':'工坊背景無法讀取。請檢查連線並重新整理。'));
        action('返回',home);return false;
    }
}
function launch(id,glass,slot=-1,before=null){
    if(slot<0&&saved>=0&&book.data.drafts[id===null?'free':'order']){
        pop('replace','已有草稿','取代進行中的作品？');
        body.append(node('p','這個模式還有一份草稿。開始新作品後會取代該草稿，展覽館的收藏不受影響。'));
        action('保留草稿',close);
        action('取代草稿',()=>{saved=-1;launch(id,glass);},'primary');
        return;
    }
    stop();g=glass;order=id===null?null:orders[id];history=[];saved=slot;view=initial();
    if(slot>=0){const p=book.data.gallery[slot];view={yaw:p.yaw,tilt:p.tilt};}
    at=.5;ore=order?.colors[0]?.ore??0;lastGood=before;prevTip='';
    if(g.phase==='cool'&&before)history.push(structuredClone(before));
    $('home').hidden=true;$('work').hidden=false;
    $('inspector').scrollTop=0;window.scrollTo(0,0);
    $('type').textContent=slot>=0?'我的展覽館':order?'委託 '+tag(id):'自由創作';
    $('title').textContent=slot>=0?book.data.gallery[slot].name:order?.name??forms[g.form];
    $('name').value=$('title').textContent;
    close();audio?.resume();music?.start(track(),g.phase==='cool'?'cool':0);
    setTool(g.phase==='work'?'blow':'turn');
    if(g.phase==='done')exhibit();
    else if(g.phase==='cool')makeSpeeds();
    else sound('Chime');
    save();render(performance.now());
}
async function openMode(mode){
    if(!await ensure())return;
    const item=book.data.drafts[mode];
    const choose=mode==='order'?orderList:blanks;
    if(!item){choose();return;}
    pop('resume',selector[mode],'繼續上次的作品？');
    const piece=item.glass;
    body.append(node('p',(item.id===null?forms[piece.form]:tag(item.id)+' · '+orders[item.id].name)+'　'+
        (piece.phase==='cool'?'退火中':'塑形中')+'　寬 '+Math.round(width(piece))+' mm'));
    body.append(node('p','同一模式開始新作品時，會替換這份草稿。'));
    action('繼續製作',()=>launch(item.id,structuredClone(piece),-1,item.before),'primary');
    action(mode==='order'?'委託一覽':'挑選新胚',choose);
}
function orderList(){
    pop('orders','六章 · '+book.total+' / 90 ★','客製委託');
    chapters.forEach((title,i)=>{
        const section=node('section',null,'chapter'),row=node('div',null,'row');
        section.append(node('h3',tag(i)+'　'+title),row);
        for(let j=i*5;j<i*5+5;j++){
            const b=button(row,tag(j),()=>brief(j),j===book.next?'current':'');
            b.disabled=!book.unlocked(j);b.title=orders[j].name;
            b.append(node('small',b.disabled?'鎖定':stars(book.data.stars[j])));
        }
        body.append(section);
    });
    action('第 '+tag(book.next)+' 件 · '+orders[book.next].name,()=>brief(book.next),'primary');
}
function spec(parent,o,piece){
    parent.append(node('p',o.story));
    parent.append(node('strong',summary(o)));
    const r=assess(piece,o);
    const b=node('div');
    for(const d of r.rows){
        const e=node('div',null,'need');e.append(node('span',d.label),node('strong',d.target));b.append(e);
    }
    parent.append(b,node('p',o.id===0?'按住吹氣，等寬度接近 72 mm 時放開，再按「開始退火」。':'所有條件符合後退火。壁厚至少 1.18 mm、最高熱應力低於 35% 可各多得一星。'));
}
function brief(id,back=orderList){
    const o=orders[id];
    pop('brief','委託 '+tag(id)+' / 30',o.name,back);
    spec(body,o,blank(o.form));
    action('開始製作',()=>launch(id,blank(o.form)),'primary');
    action('返回',back);
}
function photo(piece,pose,w,h){
    engine.draw(piece,pose,w,h,true);
    const url=canvas.toDataURL('image/png');
    dirty=true;return url;
}
function tile(name,piece,pose,click){
    const b=button(body,null,click,'tile');
    const art=new Image();art.alt='';art.src=photo(piece,pose,438,286);
    b.append(art,node('b',name));return b;
}
function blanks(){
    pop('blanks','自由創作 · 沒有尺寸限制','選擇玻璃胚');
    forms.forEach((name,i)=>{
        const demo=blank(i,.27+i*.065);
        demo.temp.fill(25);demo.pattern=i%4;
        demo.dyes=[{ore:[1,0,3,2,0,4][i],at:.34,angle:0},{ore:[2,4,2,1,1,3][i],at:.75,angle:1}];
        tile(name,demo,initial(),()=>launch(null,blank(i)));
    });
}
function gallery(page=0,moving=-1){
    const list=book.data.gallery;
    galleryPage=clamp(page,0,Math.max(0,Math.ceil(list.length/6)-1));
    const back=moving<0?close:()=>gallery(galleryPage);
    pop('gallery','展位 '+list.length+' / '+CAP,moving<0?'我的展覽館':'選一件作品交換位置',back);
    if(!list.length){
        body.append(node('p','展台還空著。完成退火後，替作品取名，按「收入展覽館」就能在這裡旋轉欣賞。','wide'));
        action('自由創作',()=>openMode('free'),'primary');action('客製委託',()=>openMode('order'));return;
    }
    const base=galleryPage*6;
    list.slice(base,base+6).forEach((item,i)=>{
        const index=base+i;
        const b=tile(item.name,item.glass,item,()=>{
            if(moving<0)launch(item.id,structuredClone(item.glass),index);
            else{book.swap(moving,index);storage();gallery(galleryPage);}
        });
        b.disabled=moving===index;
    });
    if(list.length>6){
        action('上一頁',()=>gallery(galleryPage-1,moving)).disabled=galleryPage===0;
        action('下一頁',()=>gallery(galleryPage+1,moving)).disabled=base+6>=list.length;
    }
    if(moving>=0)action('取消',back);
}
function returnShelf(moving=-1){
    const page=Math.floor(Math.max(saved,0)/6);home();gallery(page,moving);
}
function confirmLeave(callback){
    if(g.phase==='done'&&saved<0){
        pop('leave','作品尚未收藏','要先收藏這件作品嗎？');
        body.append(node('p','離開後會保留委託星數，未收藏的作品將不會留在展覽館。'));
        action('先收藏',()=>{if(storePiece())callback();else close();},'primary');
        action('直接離開',callback);
    }else callback();
}
function storePiece(){
    const name=$('name').value.trim();
    if(!name){note('請先替作品命名');$('name').focus();return false;}
    const success=saved>=0?book.rename(saved,name,view):book.add(g,current(),name,view);
    if(!success){note('展位已滿，請先下載圖片或整理展覽館');return false;}
    saved=Math.max(0,saved);$('title').textContent=name;storage();
    note(book.warning?'已暫存至本分頁':'已存入展覽館');sound('Chime');exhibit();return true;
}
function download(){
    const link=node('a');
    link.download=($('name').value.trim()||forms[g.form]).replace(/[\\/:*?"<>|]/g,'-')+'.png';
    link.href=photo(g,view,1800,1800);link.click();render(performance.now());
}
function exhibit(){
    const actions=$('actions'),result=order&&assess(g,order);
    $('result').textContent=saved>=0?'展品 '+tag(saved):order?stars(result.stars)+'　委託完成':'退火完成';
    $('review').textContent=forms[g.form]+' · '+patterns[g.pattern]+'紋　'+Math.round(width(g))+' × '+Math.round(g.h)+' mm\n'+
        '壁厚 '+thin(g).toFixed(2)+' mm · 最高熱應力 '+Math.round(g.peak*100)+'%'+
        (result&&result.stars<3?'\n'+(!result.wall?'保留至少 1.18 mm 厚度。':'')+(!result.safe?'讓應力保持在 35% 以下。':''):'');
    actions.replaceChildren();
    const add=(name,fn,cls)=>button(actions,name,fn,cls);
    add(saved>=0?'儲存名稱與角度':'收入展覽館',storePiece,'primary').prepend(icon('shelf'));
    add('下載圖片',download).prepend(icon('save'));
    if(saved>=0){
        add('展覽館',()=>returnShelf());
        if(book.data.gallery.length>1)add('交換展位',()=>returnShelf(saved));
        add('移除收藏',()=>{
            pop('remove','移除收藏','移除這件作品？');
            body.append(node('p','移除後無法找回這件作品。委託星數會保留。'));
            action('取消',close,'primary');
            action('確認移除',()=>{book.remove(saved);storage();returnShelf();});
        },'danger');
    }
    if(order&&order.id+1<orders.length)add('下一件委託',()=>confirmLeave(()=>brief(order.id+1,close)));
    add('再做一件',()=>confirmLeave(()=>launch(current(),blank(g.form))));
    dirty=true;
}

function updateControls(){
    const work=g.phase==='work',cool=g.phase==='cool',done=g.phase==='done';
    $('work').dataset.phase=g.phase;
    $('tools').hidden=!work;$('cooling').hidden=!cool;
    $('palette').hidden=!work;$('ticket').hidden=done;$('finish').hidden=!work;
    $('exhibit').hidden=!done;$('vitals').hidden=done;$('sizes').hidden=done;
    $('pause').hidden=$('undo').hidden=done;
    $('undo').disabled=!history.length;
    for(const [i,b] of Array.from($('tools').children).entries())b.setAttribute('aria-pressed',String(tool===tools[i]));
    for(const [i,b] of Array.from($('ores').children).entries())b.setAttribute('aria-pressed',String(ore===i));
    for(const [i,b] of Array.from($('patterns').children).entries())b.setAttribute('aria-pressed',String(g.pattern===i));
    $('mineral').textContent=minerals[ore][0];
    $('pattern').textContent=patterns[g.pattern];
    canvas.dataset.tool=tool;
    dirty=true;
}
function setTool(next){
    if(!g||g.phase==='broken'||g.phase!=='work'&&next!=='turn')return;
    stop();tool=next;
    if(tool!=='turn')view.tilt=.05;
    if(tool==='jaw'&&order?.n)at=4/24;
    updateControls();
}
function makeSpeeds(){
    for(const [i,b] of Array.from($('speeds').children).entries())b.setAttribute('aria-pressed',String(g.speed===i));
}
function makeUI(){
    for(const [id,key] of [['story','brief'],['free','star'],['gallery','shelf']]){
        $(id).prepend(icon(key));$(id).append(icon('arrow'));
    }
    for(const id of ['undo','back','pause','close'])$(id).append(icon(id));
    for(const b of document.querySelectorAll('.sound,.help.round'))b.append(icon(b.classList.contains('help')?'help':'sound'));
    $('cool').prepend(icon('snow'));
    tools.forEach((key,i)=>{
        const b=button($('tools'),labels[i],()=>setTool(key));b.prepend(icon(key));b.id=key;
        b.title=(i+1)+' · '+labels[i];
        if(key==='blow'){
            b.onpointerdown=e=>{
                if(e.button!==0||held||!g)return;
                setTool('blow');begin(e,b,.5);
            };
            b.onlostpointercapture=stop;
        }
    });
    minerals.forEach(([name,color],i)=>{
        const b=button($('ores'),null,()=>{ore=i;setTool('ore');});
        b.title=name;b.setAttribute('aria-label',name);
        const stone=node('i',null,'stone');stone.style.setProperty('--color',color);b.append(stone);
    });
    patterns.forEach((name,i)=>button($('patterns'),name,()=>{
        stop();if(!g||g.phase!=='work'||g.pattern===i)return;
        remember();g.pattern=i;updateControls();sound('Ore');save();
    }));
    speeds.forEach((name,i)=>button($('speeds'),name,()=>{
        if(g?.phase!=='cool')return;
        g.speed=i;makeSpeeds();sound('Cool');dirty=true;
    }));
}
function showTicket(){
    const result=order&&assess(g,order);
    const rows=result?.rows??[
        {label:'胚形',target:forms[g.form]},
        {label:'寬 × 高',target:Math.round(width(g))+' × '+Math.round(g.h)+' mm'},
        {label:'上段寬',target:Math.round(neck(g))+' mm'},
        {label:'礦色',target:new Set(g.dyes.map(d=>d.ore)).size+' 種'}
    ];
    $('goal').textContent=order?'委託單':'作品資料';
    const nodes=$('needs').children;
    while(nodes.length>rows.length)$('needs').lastChild.remove();
    rows.forEach((row,i)=>{
        const entry=nodes[i]??node('div');
        if(!entry.parentElement){entry.append(node('span'),node('strong'),node('span',null,'check'));$('needs').append(entry);}
        entry.className='need'+(row.ok?' yes':'');
        entry.children[0].textContent=row.label;
        entry.children[1].textContent=row.target;
        entry.children[2].textContent=row.value?row.value.replace(' mm','')+(row.ok?' ✓':''):row.ok?'✓':order?'○':'';
    });
    const help=g.phase==='cool'?'退火到 60° 即完成。急冷時請留意熱應力。':
        result?(result.ready?'符合委託，可以退火了。':result.tip+'。'):'自由調整外形、礦色與紋路。滿意後開始退火。';
    $('advice').textContent=help;$('advice').classList.toggle('ok',g.phase==='work'&&!!result?.ready);
    $('cool').disabled=!!result&&!result.ready;
}
function hint(){
    if(g.phase==='done')return '拖曳旋轉作品，選擇收藏角度';
    if(g.phase==='cool')return g.stress>.6?'熱應力過高！快換慢退火':g.speed===2?'高溫急冷可能碎裂':'降溫中 · 切換風速控制熱應力';
    const t=g.temp[Math.round(at*(N-1))];
    if(tool==='turn')return '左右旋轉，上下調整視角';
    if(tool==='fire')return '按住拖曳火焰，讓冷卻的部位回溫';
    if(t<=SOFT)return '玻璃已變硬，先用「回火」加熱至 470° 以上';
    if(thin(g)<1.18&&tool!=='ore')return '玻璃過薄，小心破裂 · 可復原';
    if(tool==='jaw')return '左右拖動調寬窄，上下拖動拉長或壓扁';
    if(tool==='ore')return zone(at)+'段 · 點選玻璃上色，旋轉後可再疊色';
    if(order&&assess(g,order).ready)return held?'已符合委託 · 放開吹氣，開始退火':'已符合委託 · 可以開始退火';
    if(held)return '持續吹氣中 · 放開就停';
    return order?.id===0?'按住玻璃吹氣，寬度接近 72 mm 時放開':'按住玻璃或吹氣鍵，放開就停';
}
function draw(now){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(2,devicePixelRatio,1720/Math.max(w,h));
    engine.draw(g,view,w*ratio,h*ratio,g.phase==='done',g.flow);
    overlay($('overlay'),g,view,order,tool,at,!!held,ore,reduced.matches?0:now/1000,hover);
    dirty=false;paintAt=now;
}
function render(now){
    if(!g||dialog.open)return;
    if(g.phase!=='done'){
        $('temp').textContent='均溫 '+Math.round(mean(g))+'°';
        $('temp').classList.toggle('danger',mean(g)<=SOFT);
        $('wall').textContent='最薄 '+thin(g).toFixed(2)+' mm';
        $('wall').classList.toggle('danger',thin(g)<1.18);
        $('sizes').textContent='寬 '+Math.round(width(g))+' · 高 '+Math.round(g.h)+' mm';
        if(g.phase==='cool'){
            $('stress').value=g.stress;$('risk').textContent=Math.round(g.stress*100)+'%';
        }
        showTicket();
    }
    const tip=hint();
    if(tip!==prevTip){$('tip').textContent=tip;prevTip=tip;}
    $('undo').disabled=!history.length;
    draw(now);
}
function remember(){
    if(g?.phase!=='work')return;
    history.push(structuredClone(g));
    if(history.length>40)history.shift();
}
function undo(){
    stop();if(!g||!history.length)return;
    g=history.pop();lastGood=null;close();setTool(g.phase==='cool'?'turn':'blow');save();
    music?.start(track());sound('Chime');render(performance.now());
}
function failure(){
    stop();music?.pause();sound('Break');
    pop('break','玻璃碎裂',g.fault,null);
    body.append(node('p',g.fault==='急冷碎裂'?'降溫太快，熱應力達到 100%。先以慢速退火，等溫度下降再加速。':'膨脹超過玻璃能承受的範圍。使用短吹，並留意最薄處的數字。'));
    if(history.length){
        book.draft(current(),history.at(-1));
        action('復原上一步',undo,'primary');
    }
    action('重新製作',()=>launch(current(),blank(g.form)));action('回工坊',home);
}
function cool(){
    if(!g||g.phase!=='work'||dialog.open)return;
    stop();
    if(order&&!assess(g,order).ready){note(assess(g,order).tip);return;}
    remember();lastGood=structuredClone(g);anneal(g);setTool('turn');
    makeSpeeds();sound('Cool');music?.phase('cool');save();render(performance.now());
}
function complete(){
    stop();
    if(!book.complete(current(),g)){
        if(history.length)undo();return;
    }
    storage();tool='turn';view.tilt=.135;history=[];sound('Done');
    updateControls();exhibit();$('inspector').scrollTop=0;
}
function tick(now){
    requestAnimationFrame(tick);
    if(!g||dialog.open||document.hidden){lastTick=0;return;}
    const dt=lastTick?Math.min(.11,(now-lastTick)/1000):0;
    lastTick=now;
    if(g.phase==='work'||g.phase==='cool'){
        const before=g.phase;
        step(g,dt,held?tool:'',at);
        if(g.phase==='broken'){failure();return;}
        if(g.phase==='done')complete();
        else if(!reduced.matches)g.flow=(g.flow+dt*clamp((mean(g)-SOFT)/540,0,1)*.34)%(Math.PI*2);
        if(now-persistAt>1800&&!held){save();persistAt=now;}
        if(before==='cool'||held||now-paintAt>(reduced.matches?300:72))dirty=true;
        if(held&&now-held.soundAt>410&&['fire','blow'].includes(tool)){
            sound(tool==='fire'?'Fire':'Blow');held.soundAt=now;
        }
    }
    if(dirty&&now-paintAt>=14)render(now);
}

function target(e){
    const rect=canvas.getBoundingClientRect(),f=framing(g,rect.width,rect.height);
    return clamp(.5+(e.clientY-rect.top-f.cy)/(f.scale*g.h),0,1);
}
function spin(dx,dy){
    view.yaw=(view.yaw+dx)%(2*Math.PI);
    view.tilt=clamp(view.tilt+dy,-.5,.58);
}
function applyDye(){
    if(dye(g,at,-view.yaw,ore))sound('Ore');
    else if(g.temp[Math.round(at*(N-1))]<=SOFT)note('這裡已冷卻，請先回火');
}
function begin(e,el,loc){
    if(!g||held||dialog.open||g.phase==='broken'||g.phase!=='work'&&tool!=='turn')return;
    if(tool!=='turn')remember();
    at=loc;
    held={id:e?.pointerId??'key',x:e?.clientX,y:e?.clientY,el,soundAt:performance.now(),
        scale:framing(g,canvas.clientWidth,canvas.clientHeight).scale};
    if(e)el.setPointerCapture(e.pointerId);
    audio?.resume();
    if(tool==='ore')applyDye();
    if(tool==='blow')sound('Blow');
    if(tool==='fire')sound('Fire');
    if(tool==='jaw')sound('Jaw');
    dirty=true;
}
function stop(e){
    if(!held||e?.pointerId!==undefined&&e.pointerId!==held.id)return;
    const h=held;held=null;
    if(h.el&&h.el.hasPointerCapture(h.id))h.el.releasePointerCapture(h.id);
    save();dirty=true;
}
canvas.onpointerdown=e=>{
    if(e.button!==0||!g||held)return;
    canvas.focus({preventScroll:true});
    begin(e,canvas,target(e));
};
canvas.onpointermove=e=>{
    if(!g||dialog.open||held&&held.id!==e.pointerId)return;
    hover=true;
    if(!held){
        if(g.phase==='work'&&tool!=='turn'){at=target(e);dirty=true;}
        return;
    }
    const dx=e.clientX-held.x,dy=e.clientY-held.y;
    if(tool==='turn')spin(dx*.014,dy*.008);
    else if(tool==='jaw'){
        const dir=held.side??=held.x<canvas.getBoundingClientRect().left+canvas.clientWidth/2?-1:1;
        const radial=(Math.abs(dx)>.35*Math.abs(dy)?dir*dx:0)/held.scale;
        const pull=(Math.abs(dy)>.35*Math.abs(dx)?-dy:0)/held.scale;
        pinch(g,at,radial,pull);
        if(g.phase==='broken'){failure();return;}
    }else{
        at=target(e);
        if(tool==='ore')applyDye();
    }
    held.x=e.clientX;held.y=e.clientY;dirty=true;
};
canvas.onpointerleave=()=>{hover=false;dirty=true;};
canvas.onlostpointercapture=stop;
canvas.oncontextmenu=e=>e.preventDefault();
for(const event of ['pointerup','pointercancel'])window.addEventListener(event,stop);
document.addEventListener('keydown',e=>{
    if(dialog.open||!g||e.target.tagName==='INPUT'||e.ctrlKey||e.metaKey||e.altKey)return;
    const key=e.key.toLowerCase();
    if(key==='p'||key==='escape'){e.preventDefault();if(!e.repeat)pause();return;}
    if(key==='z'&&g.phase!=='done'&&!held){e.preventDefault();if(!e.repeat)undo();return;}
    if(key===' '&&e.target.tagName==='BUTTON')return;
    if(g.phase==='work'&&/^[1-5]$/.test(key)){
        setTool(tools[Number(key)-1]);canvas.focus({preventScroll:true});return;
    }
    if(g.phase==='cool'&&/^[123]$/.test(key)){$('speeds').children[Number(key)-1].click();return;}
    if(g.phase==='work'&&key===' '){
        e.preventDefault();if(!e.repeat)begin(null,null,at);return;
    }
    if(g.phase==='work'&&key==='c'&&!e.repeat){cool();return;}
    if(!['arrowleft','arrowright','arrowdown','arrowup','w','s','a','d'].includes(key))return;
    e.preventDefault();
    const x=Number(key==='arrowright'||key==='d')-Number(key==='arrowleft'||key==='a');
    const y=Number(key==='arrowdown'||key==='s')-Number(key==='arrowup'||key==='w');
    if(tool==='turn')spin(x*.14,y*.06);
    else if(tool==='jaw'&&(x||e.shiftKey||key==='w'||key==='s')){
        if(!e.repeat)remember();
        pinch(g,at,x,-y);
        if(g.phase==='broken'){failure();return;}
        if(!e.repeat)sound('Jaw');
    }else{
        at=clamp((Math.round(at*(N-1))+y)/(N-1),0,1);
        if(x)spin(x*.14,0);
    }
    dirty=true;
});
document.addEventListener('keyup',e=>{
    if(e.code==='Space'&&held?.id==='key')stop();
});
function pause(){
    if(!g||dialog.open||g.phase==='broken')return;
    if(g.phase==='done'){if(!document.hidden)confirmLeave(home);return;}
    pop('pause','草稿已保留','工坊暫停');
    body.append(node('p','玻璃不再降溫。繼續後可以接著操作，或回工坊稍後再做。'));
    action('繼續製作',close,'primary');
    action('重做',()=>launch(current(),blank(g.form)));
    action('回工坊',home);
}
function outside(){
    stop();save();
    if(!dialog.open&&g&&g.phase!=='done')pause();
    if(listening){listening=false;music?.pause();mixUI();}
    music?.pause();
}
window.addEventListener('blur',outside);
window.addEventListener('focus',()=>{if(g&&!dialog.open)music?.resume();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)outside();});
window.addEventListener('pagehide',save);
new ResizeObserver(()=>{dirty=true;}).observe(canvas);
function help(){
    pop('help','GLASSBREATH','工坊手冊');
    const rows=[
        ['吹氣','按住玻璃或吹氣鍵，放開就停。左右虛線是目標寬度，上下虛線是高度。以寬度 72 為例，初始玻璃吹約兩秒就能達到。'],
        ['回火','左邊色帶顯示各段溫度。低於 470° 會凝固，按住火焰在需要的區域慢慢掃過。薄壁會比厚壁膨脹得快。'],
        ['夾具','在玻璃上左右拖向中心收窄、向外加寬。向上拉長，向下壓扁。上段寬取頂端往下六分之一處，請對準金色小點。'],
        ['礦色','選一顆礦石，再點在玻璃上。兩條虛線分隔上中下三段。可疊加 16 筆，超過時會替換最舊一筆。選紋路可改變色帶。'],
        ['旋轉','左右轉動、上下傾斜。轉到另一側再加礦石，能做出不對稱花紋。切換工具時會扶正玻璃。'],
        ['退火','委託全部打勾才可退火。慢退火最穩，送風比較快，急冷可能碎裂。最低厚度 1.18 mm 以上且最高熱應力低於 35% 得三星。'],
        ['收藏','退火完成後可改名、儲存角度與下載圖片。草稿、星數、展品只存在本機瀏覽器中。'],
        ['鍵盤','1–5 切換工具，空白鍵使用，↑ ↓ 移動工具。夾具用 ← → 微調寬窄，W 拉高、S 壓低。Z 復原，C 退火，1–3 換風速，P 暫停。']
    ];
    for(const [name,text] of rows){
        const p=node('p');p.append(node('strong',name),text);body.append(p);
    }
    action('知道了',close,'primary');
}
function mixUI(){
    const off=!music||$('bgm').getAttribute('aria-pressed')==='false'||$('gain').value==='0'||$('track').textContent.includes('無法');
    if(off&&listening){listening=false;music?.pause();}
    $('listen').disabled=off;$('listen').textContent=listening?'停止試聽':'試聽';
    $('listen').setAttribute('aria-pressed',String(listening));
    $('sfx').textContent=audio&&!audio.isMuted()?'音效開':'音效關';
    if(!music)$('track').textContent='瀏覽器無法載入配樂';
    else if(!$('track').textContent.includes('無法'))$('track').textContent=score.profile(track()).label;
}
function soundMenu(){
    pop('audio','星光樂室','聲音設定');
    mixUI();action('完成',close,'primary');
}
makeUI();
$('bgm').disabled=$('gain').disabled=!music;$('sfx').disabled=!audio;
for(const key of ['sfx','bgm'])$(key).addEventListener('click',mixUI);
$('gain').addEventListener('input',mixUI);
$('listen').onclick=()=>{listening=!listening;if(listening)music?.start(track());else music?.pause();mixUI();};
$('story').onclick=()=>openMode('order');
$('free').onclick=()=>openMode('free');
$('gallery').onclick=async()=>{if(await ensure())gallery();};
$('cool').onclick=cool;
$('pause').onclick=pause;
$('undo').onclick=undo;
$('back').onclick=()=>confirmLeave(home);
for(const b of document.querySelectorAll('.help'))b.onclick=help;
for(const b of document.querySelectorAll('.sound'))b.onclick=soundMenu;
storage();home();requestAnimationFrame(tick);
