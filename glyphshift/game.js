import {words,glyphs,structure,splitWord} from './glyphs.js';
import {levels,chapters} from './chapters.js';
import {Scroll,solve,describe,movable,tile,shift,targets} from './engine.js';
import {Archive} from './archive.js';
import {Landscape} from './renderer.js';
import * as score from './score.js';

const $=id=>document.getElementById(id);
const all=q=>document.querySelectorAll(q);
const node=(tag,copy,cls)=>{
    const n=document.createElement(tag);
    if(copy!=null)n.textContent=copy;
    if(cls)n.className=cls;
    return n;
};
function button(title,fn,cls){const b=node('button',title,cls);b.onclick=fn;return b;}
const tag=n=>String(n).padStart(2,'0');
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const same=(a,b)=>!!a&&!!b&&a[0]===b[0]&&a[1]===b[1];
const book=new Archive(),land=new Landscape($('world'));
const dialog=$('dialog'),body=$('body'),actions=$('actions'),rack=$('rack');
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
const sfx=globalThis.CashArcadeAudio?.create({storageKey:'casharcade-glyphshift-sound-muted',toggleButton:$('sfx'),musicMix:true,outputLevel:.31});
const music=globalThis.CashArcadeMusic?.create({
    storagePrefix:'casharcade-glyphshift-music',score,audioOutput:sfx?.musicOutput,fills:false,
    volumeInput:$('gain'),volumeLabel:$('percent'),trackLabel:$('track'),toggleButton:$('bgm')
});
const sound=event=>sfx?.play('glyph'+event);
let game=null,pick=null,drag=null,tip=null,walk=null,changed=null,back=null,listen=false;
let raf=0,time=0,last=0,painted=-1;
const level=()=>game?.level??levels[book.data.current];
const song=()=>level().chapter+1;
const fields=()=>all('.piece');
const piece=([i,j])=>rack.querySelector('[data-slot="'+i+'-'+j+'"]');
const read=n=>n?.dataset.slot?.split('-').map(Number);
const glyph=([i,j])=>tile(level(),game.state[i]).parts[j];
function partLabel([i,j]){
    const {shape,parts}=tile(level(),game.state[i]);
    const position={side:['左','右'],stack:['上','下'],nested:['左','中','右'],crown:['上','左下','右下']};
    return position[shape][j]+'邊的'+parts[j];
}
function message(s,kind=''){
    $('message').textContent=s;$('message').dataset.kind=kind;
}
function clearDrag(){
    drag=null;$('ghost').hidden=true;
    for(const n of all('.piece.over'))n.classList.remove('over');
}
function cancel(){clearDrag();pick=null;tip=null;}
function stop(){
    clearDrag();cancelAnimationFrame(raf);raf=0;last=0;
    listen=false;music?.pause();
}
function close(){
    if(listen)stop();
    if(dialog.open)dialog.close();back=null;
}
function open(mode,kicker,title,onBack){
    stop();back=onBack;
    $('close').hidden=!back;$('kicker').textContent=kicker;$('heading').textContent=title;
    body.replaceChildren();actions.replaceChildren();$('mix').hidden=mode!=='sound';
    dialog.dataset.mode=mode;
    if(!dialog.open)dialog.showModal();
    else if(back)$('close').focus({preventScroll:true});
    dialog.scrollTop=0;
}
function action(title,fn,cls){const b=button(title,fn,cls);actions.append(b);return b;}
function line(s,cls){body.append(node('p',s,cls));}
function home(){
    stop();close();cancel();game=walk=changed=null;
    $('field').hidden=true;$('title').hidden=false;
    const {data:d,total}=book;
    $('begin').querySelector('span').textContent=total||d.draft.length>1?'續寫畫卷':'展開畫卷';
    $('begin').querySelector('small').textContent=tag(d.current+1)+' · '+level().name;
    $('map').querySelector('small').textContent='★ '+total+'/90';
    $('collection').querySelector('small').textContent=d.seen.length+'/'+words.length;
    $('warning').textContent=book.warning;
}
function start(id=book.data.current,resumeDraft=false){
    if(!book.unlocked(id))return;
    stop();close();cancel();walk=changed=null;time=0;
    const s=levels[id];
    game=new Scroll(s);
    if(resumeDraft&&book.data.current===id&&book.data.draft.length)game.history=book.data.draft.slice();
    $('title').hidden=true;$('field').hidden=false;
    $('level').querySelector('small').textContent=tag(id+1)+' · '+chapters[s.chapter].name;
    $('level').querySelector('b').textContent=s.name;
    $('mission').textContent=s.story;
    $('par').textContent='三星 '+s.par+' 步';
    $('seal').hidden=!s.secret;
    book.record(game);sfx?.resume();music?.start(song(),0);
    render(book.warning||(game.history.length>1?'已接續上次的字盤，可按「復原」回到前一步。':''));
    animate();
}
function resume(){
    close();if(!game)return home();
    music?.resume();paint();animate();
}
function paint(){
    if(!game)return;
    const pos=walk?Math.min(walk.end,-1+walk.progress):null;
    land.draw(level(),game.state,game.result,time,{flight:pos,change:changed,quiet:quiet.matches});
    painted=time;
}
function animate(){
    if(!raf&&game&&!dialog.open&&(!quiet.matches||walk||changed))raf=requestAnimationFrame(tick);
}
function tick(now){
    raf=0;
    if(!game||dialog.open)return;
    const dt=last?Math.min(.09,(now-last)*.001):0;
    last=now;time+=dt;
    if(changed){
        changed.fraction+=dt/.69;
        if(changed.fraction>=1||quiet.matches)changed=null;
    }
    if(walk){
        walk.progress+=quiet.matches?20:dt/.46;
        if(walk.progress>=walk.end+1){
            paint();finishWalk();return;
        }
    }
    if(time-painted>1/(walk||changed?50:23))paint();
    animate();
}
land.refresh=paint;
new ResizeObserver(()=>{if(game){clearDrag();paint();}}).observe($('world'));
quiet.addEventListener('change',()=>{paint();animate();});
function mark(){
    for(const n of fields()){
        n.classList.remove('dest','picked','over','recommend');
        n.setAttribute('aria-pressed','false');
    }
    if(tip){for(const pos of [tip.a,tip.b])piece(pos)?.classList.add('recommend');}
    if(!pick)return;
    const origin=piece(pick);origin.classList.add('picked');origin.setAttribute('aria-pressed','true');
    for(const {b} of targets(level(),game.state,pick))piece(b).classList.add('dest');
}
function intro(){
    if(game.result.won)return '道路已通，按「啟程」陪紙鶴走完畫卷。';
    if(level().id===0)return '把「池」的氵拖到「坡」的土，也可以依序點兩塊。';
    if(level().id%5===0)return chapters[level().chapter].lesson;
    return '交換亮色部件。點地點名稱可查看過關條件。';
}
function render(note='',kind=''){
    const s=level(),r=game.result;
    rack.dataset.count=game.state.length;
    rack.replaceChildren();
    r.flags.forEach(({word,pass,title,via},i)=>{
        const row=node('div',null,'card'+(pass?' solved':''));
        const goal=button('',()=>message('第 '+(i+1)+' 處 · '+describe(s,i),'tip'),'goal');
        goal.append(node('em',pass?'✓':i+1),document.createTextNode(title));
        goal.title=describe(s,i);
        goal.setAttribute('aria-label','第 '+(i+1)+' 處 '+word+'，'+title+(pass?'已達成':'未達成')+(via?'，受到'+via+'影響':''));
        const {shape,parts}=tile(s,word),card=node('div',null,'glyph '+shape);
        card.setAttribute('role','group');card.setAttribute('aria-label',word+'，'+structure[shape]);
        parts.forEach((part,j)=>{
            const n=node('button',null,'piece');n.dataset.slot=i+'-'+j;
            n.disabled=!movable(s,i,j)||!!walk;
            n.setAttribute('aria-label','第 '+(i+1)+' 處「'+word+'」'+partLabel([i,j])+(n.disabled?'，固定':''));
            n.append(node('b',part));card.append(n);
        });
        row.append(goal,card);rack.append(row);
    });
    $('world').setAttribute('aria-label','紙鶴向右行。'+r.flags.map(f=>f.word+'，'+f.title+(f.pass?'已完成':'待解')).join('。'));
    $('steps').textContent=r.steps+' 步';
    $('field').classList.toggle('busy',!!walk);
    $('undo').disabled=!!walk||!r.steps;
    $('reset').disabled=!!walk;
    $('hint').disabled=!!walk;
    $('seal').disabled=!!walk;
    $('go').disabled=!!walk;
    $('go').classList.toggle('ready',r.won);
    $('go').querySelector('span').textContent=walk?'行進中':r.won?'啟程':'試走';
    if(s.secret){
        const found=book.data.seals.includes(s.id);
        $('seal').classList.toggle('found',found||r.secret);
        $('seal').textContent=r.secret?'隱印亮起':found?'已得隱印':'尋找隱印';
    }
    mark();message(note||intro(),kind||(r.won?'good':''));paint();
}
function alter(a,b,focus=false){
    const before=game.state,wasReady=game.result.won;
    if(!game.swap(a,b)){
        cancel();mark();message('這兩塊無法同時組成圖鑑裡的字，沒有扣步。','tip');sound('Miss');return;
    }
    cancel();
    const r=game.result,now=game.state,indices=[a[0],b[0]];
    changed=quiet.matches?null:{indices,fraction:0};
    const fresh=book.record(game);
    const title=indices.map(i=>before[i]+' → '+now[i]).join('　');
    const tail=r.secret?'隱印亮起！按「啟程」收下。':r.won?'道路已通，按「啟程」。':fresh?'新收錄「'+fresh+'」':'繼續交換部件。';
    render(title+'　'+tail,r.won?'good':'');
    if(focus)piece(b).focus({preventScroll:true});
    sound('Swap');
    if(indices.some(i=>'波湧霖淋'.includes(now[i])))sound('Wave');
    if(r.secret)sound('Seal');
    if(r.won)music?.phase('walk');
    else if(wasReady)music?.start(song());
    animate();
}
function select(pos,focus=false){
    if(!pos||walk)return;
    if(tip&&!same(tip.a,pos)&&!same(tip.b,pos))tip=null;
    if(same(pick,pos)){pick=null;mark();message(intro());return;}
    if(pick&&pick[0]!==pos[0]&&shift(level(),game.state,pick,pos))return alter(pick,pos,focus);
    pick=pos;mark();
    const list=targets(level(),game.state,pos);
    const example=tip?list.find(m=>m.next===tip.next):list[0];
    const hint=example?'可換成「'+example.next[pos[0]]+'、'+example.next[example.b[0]]+'」。點綠色部件完成交換。':'目前找不到配對，換一塊試試。';
    message('已選「'+glyph(pos)+'」　'+hint,'tip');sound('Pick');
}
function undo(reset=false){
    if(walk)return;
    if(reset)game.restart();else if(!game.undo())return;
    cancel();changed=null;book.record(game);sound('Undo');render();music?.start(song());
}
function hint(secret=false){
    if(walk)return;
    cancel();
    const path=solve(level(),game.state,secret);
    if(!path?.length){mark();message(path?'已經準備好了，按「啟程」完成本關。':'請復原上一步。','tip');return;}
    tip=path[0];mark();
    const [a,b]=[tip.a,tip.b];
    const say=p=>'「'+game.state[p[0]]+'」'+partLabel(p);
    message('交換'+say(a)+'與'+say(b)+'，得到「'+tip.next[a[0]]+'、'+tip.next[b[0]]+'」。','tip');sound('Pick');
}
function go(){
    if(!game||walk)return;
    cancel();const r=game.result;
    walk={progress:0,end:r.won?game.state.length:r.first};
    sound('Fly');music?.phase('walk');render('紙鶴正沿著畫卷前進。');animate();
}
function finishWalk(){
    walk=null;
    if(!game.result.won){
        const i=game.result.first;
        sound('Miss');render('第 '+(i+1)+' 處還沒通。'+describe(level(),i),'tip');
        rack.children[i].querySelector('.goal').focus({preventScroll:true});
        music?.start(song());animate();return;
    }
    book.finish(game);sound('Win');report();
}

// Buttons remain usable by keyboard and screen readers. A pointer drag is resolved
// on the release position, never on the element that captured the pointer.
rack.addEventListener('touchstart',e=>{if(e.cancelable&&e.target.closest('.piece'))e.preventDefault();},{passive:false});
function under(e){
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.piece');
    return target&&!target.disabled&&rack.contains(target)?read(target):null;
}
rack.onpointerdown=e=>{
    const n=e.target.closest('.piece');
    if(e.button||drag||walk||dialog.open||!n||n.disabled)return;
    const a=read(n);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,a,moved:false};
    rack.setPointerCapture(e.pointerId);e.preventDefault();
};
rack.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {a,x,y}=drag;
    if(!drag.moved&&Math.hypot(e.clientX-x,e.clientY-y)<6)return;
    if(!drag.moved){
        drag.moved=true;pick=a;
        if(tip&&!same(tip.a,a)&&!same(tip.b,a))tip=null;
        mark();
        $('ghost').textContent=glyph(a);$('ghost').hidden=false;
        sound('Pick');
    }
    $('ghost').style.left=e.clientX+'px';$('ghost').style.top=e.clientY+'px';
    const b=under(e);
    const next=b&&shift(level(),game.state,a,b);
    for(const n of all('.over'))n.classList.remove('over');
    if(next){
        piece(b).classList.add('over');
        message('放開可組成「'+next[a[0]]+'、'+next[b[0]]+'」。','good');
    }else message('將「'+glyph(a)+'」拖到另一個字的綠色部件。','tip');
};
rack.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {a,moved}=drag,b=under(e);
    clearDrag();
    if(moved){
        if(b&&!same(a,b))alter(a,b);
        else{cancel();mark();message(intro());}
    }else if(same(a,b))select(a);
};
rack.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId){cancel();mark();message(intro());}
};
rack.addEventListener('click',e=>{
    if(e.detail!==0||walk)return;
    const n=e.target.closest('.piece');
    if(n&&!n.disabled)select(read(n),true);
});
function report(){
    const {id,name,secret,par}=level(),r=game.result;
    open('report','第 '+tag(id+1)+' 關　·　'+name,id===levels.length-1?'天書歸位':'紙鶴抵達',null);
    line(stars(r.stars),'stars');
    line('用了 '+r.steps+' 步　·　三星目標 '+par+' 步');
    line(game.state.split('').join('　'),'success');
    if(r.secret)line('取得隱印「'+secret.name+'」','warning');
    else if(secret&&!book.data.seals.includes(id))line('還有一枚隱印。'+secret.clue,'note');
    if(id===levels.length-1)line('六章走完，共 '+book.total+' 星、'+book.data.seals.length+' 枚隱印、'+book.data.seen.length+' 個字。');
    if(book.warning)line(book.warning,'warning');
    if(id<levels.length-1)action('下一關',()=>start(id+1),'gold wide');
    else action('選擇篇章',()=>map(report),'gold wide');
    if(secret&&!r.secret)action('尋找隱印',()=>{start(id);message(secret.clue,'tip');});
    action('再玩一次',()=>start(id));action('漢字圖鑑',()=>collection(report));action('主畫面',home);
}
function map(returnTo=home){
    open('map',book.total+' / 90 ★　·　隱印 '+book.data.seals.length+' / 6','六章山水',returnTo);
    chapters.forEach((ch,k)=>{
        const row=node('div',null,'chapter');
        row.append(node('b',ch.name));
        for(let i=k*5;i<k*5+5;i++){
            const s=levels[i],done=book.data.seals.includes(i);
            const b=button(tag(i+1),()=>start(i,i===book.data.current));
            b.title=s.name;b.disabled=!book.unlocked(i);
            b.classList.toggle('current',level().id===i);b.classList.toggle('secret',!!s.secret);b.classList.toggle('done',done);
            b.append(node('small',b.disabled?'未開放':stars(book.data.stars[i])));
            b.setAttribute('aria-label',tag(i+1)+' '+s.name+(b.disabled?'，未開放':'，'+book.data.stars[i]+' 星')+(done?'，隱印已取得':''));
            row.append(b);
        }
        body.append(row);
    });
    line('過關即開啟下一關。角落有菱形的關卡藏著另一種解法。','note');
    action('返回',returnTo);
}
function collection(returnTo=resume){
    const seen=book.data.seen;
    open('book',seen.length+' / '+words.length+' 字　·　隱印 '+book.data.seals.length+' / 6','漢字圖鑑',returnTo);
    const detail=node('div',null,'entry'),list=node('div',null,'folio');
    detail.setAttribute('role','status');body.append(detail,list);
    function show(w){
        const g=glyphs[w],basic=splitWord(w),deep=splitWord(w,true);
        const extra=deep.parts.length>2?' ＝ '+deep.parts.join(' + '):'';
        detail.replaceChildren(node('div',w+' ＝ '+basic.parts.join(' + ')+extra),node('p',g.caption));
        for(const b of list.children)b.classList.toggle('active',b.textContent===w);
    }
    for(const word of words){
        const have=seen.includes(word);
        const b=button(have?word:'？',()=>show(word));
        if(!have){
            b.disabled=true;
            b.setAttribute('aria-label','尚未收錄');
        }
        list.append(b);
    }
    if(seen)show(seen.at(-1));else detail.append(node('p','展開畫卷後，遇見和組出的字會收在這裡。'));
    const found=book.data.seals.map(id=>levels[id].secret.name);
    line(found.length?'已收隱印　'+found.join('、'):'每章藏著一枚隱印。','note');
    action('返回',returnTo);
}
function pause(){
    open('pause',chapters[level().chapter].place,'留步片刻',resume);
    action('繼續',resume,'gold wide');action('重新開始',()=>start(level().id));
    action('選擇篇章',()=>map(pause));action('主畫面',home);
}
function secret(){
    const {secret}=level();if(!secret)return;
    open('seal','隱藏解法',secret.name,resume);
    line(secret.clue);line('再走一次不同的路，星數與隱印可以分開取得。','note');
    action('提示下一步',()=>{resume();hint(true);},'gold');action('自己試試',resume);
}
function help(){
    open('help','GLYPHSHIFT','行卷指南',resume);
    for(const [head,desc] of [
        ['選字','拖一塊米色部件到另一字的綠色區域，也可依序點兩塊。灰藍色部件固定不動。'],
        ['造字','兩處都要拼成遊戲字庫裡的字。第一關交換氵與土，讓「池、坡」變成「地、波」。'],
        ['走卷','字盤從左到右對應沿路各處。點地點名稱可看條件。綠色勾號代表完成。按「試走」找阻礙，全通後按「啟程」。'],
        ['集星','達到目標步數得三星，多一步得兩星，再多也能過關。可復原，重玩免費。找出特殊解法可蓋隱印。'],
        ['鍵盤','以 Tab 或方向鍵選部件，空白鍵或 Enter 確認。G 試走，H 提示，Z 復原，R 重來，P 或 Esc 暫停。'],
    ]){
        const row=node('p');row.append(node('strong',head),desc);body.append(row);
    }
    if(game)line(chapters[level().chapter].lesson,'success');
    action('知道了',resume,'gold');
}
function mixUI(){
    const off=!music||$('bgm').getAttribute('aria-pressed')==='false'||$('gain').value==='0'||$('track').textContent.includes('無法');
    if(listen&&off){listen=false;music?.pause();}
    $('listen').disabled=off;
    $('listen').textContent=listen?'停止試聽':'試聽';
    $('listen').setAttribute('aria-pressed',String(listen));
    $('sfx').textContent=sfx&&!sfx.isMuted()?'音效開':'音效關';
    if(!music)$('track').textContent='此瀏覽器無法載入配樂';
    else if(!$('track').textContent.includes('無法'))$('track').textContent=score.profile(song()).label;
}
function soundMenu(){
    open('sound','山水樂譜','聲音設定',()=>{
        close();
        if(game)music?.start(song(),walk?'walk':0);
        resume();
    });
    mixUI();action('完成',back,'gold');
}
$('sfx').disabled=!sfx;$('bgm').disabled=$('gain').disabled=!music;
$('sfx').addEventListener('click',mixUI);$('bgm').addEventListener('click',mixUI);
$('gain').addEventListener('input',mixUI);
$('listen').onclick=()=>{listen=!listen;if(listen)music?.start(song());else music?.pause();mixUI();};
$('begin').onclick=()=>start(book.data.current,true);$('map').onclick=()=>map();
$('level').onclick=()=>map(resume);$('home').onclick=home;
$('undo').onclick=()=>undo();$('reset').onclick=()=>undo(true);
$('hint').onclick=()=>hint();$('go').onclick=go;$('seal').onclick=secret;
$('pause').onclick=pause;$('close').onclick=()=>back?.();
dialog.oncancel=e=>{e.preventDefault();back?.();};
for(const n of all('.book'))n.onclick=()=>collection();
for(const n of all('.help'))n.onclick=help;
for(const n of all('.audio'))n.onclick=soundMenu;
window.addEventListener('keydown',e=>{
    if(!game||dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
    const key=e.code;
    if(key==='Escape'||key==='KeyP'){
        e.preventDefault();
        if(key==='Escape'&&(pick||tip||drag)){cancel();mark();message(intro());}
        else pause();
        return;
    }
    if(walk||drag)return;
    if(key.startsWith('Arrow')){
        e.preventDefault();
        const buttons=Array.from(fields()).filter(n=>!n.disabled);
        const i=buttons.indexOf(document.activeElement),d=key==='ArrowUp'||key==='ArrowLeft'?-1:1;
        buttons[(i<0?0:(i+d+buttons.length)%buttons.length)]?.focus({preventScroll:true});
    }
    if(e.repeat)return;
    if(key==='KeyH')hint();
    if(key==='KeyZ')undo();
    if(key==='KeyR')undo(true);
    if(key==='KeyG'||(key==='Enter'&&e.target.tagName!=='BUTTON')){e.preventDefault();go();}
});
function sleep(){
    if(listen){stop();mixUI();}
    if(game&&!dialog.open)pause();
}
window.addEventListener('blur',sleep);
document.addEventListener('visibilitychange',()=>{if(document.hidden)sleep();});
home();
