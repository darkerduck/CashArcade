import {Tide,HZ} from './engine.js';
import {reefs,species,bays,bayGuides,BAY_SIZE} from './reefs.js';
import {guidance} from './guidance.js';
import {creature} from './creatures.js';
import {mount} from './renderer.js?v=5';
import {soundtrack} from './soundtrack.js';
import {Journal} from './storage.js';
import {Rescue,LIVES} from './endless.js';
import {currents,STRETCH} from './waves.js';

const $=id=>document.getElementById(id);
const text=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
const icon=(id,name)=>$(id).querySelector('use').setAttribute('href','#'+name);
const pad=n=>String(n).padStart(2,'0');
const el=(tag,copy,cls)=>{
    const node=document.createElement(tag);
    if(copy)node.textContent=copy;
    if(cls)node.className=cls;
    return node;
};
const journal=new Journal();
const rescue=new Rescue();
const menu=$('menu'),panel=$('panel'),choices=$('choices'),gates=$('gates');
const still=matchMedia('(prefers-reduced-motion: reduce)');
const view=mount($('ocean'),$('shoal'),gates);
const audio=soundtrack($);
const {play}=audio;
const board=document.querySelector('main');
const bayIndex=level=>Math.floor(level/BAY_SIZE);
const counter=s=>(Math.ceil(s*10-1e-8)/10).toFixed(1)+'s';
const indicators=Object.fromEntries(['tide','urchin','shell','spring'].map(id=>{
    const node=$(id);
    return [id,{node,label:node.querySelector('span'),value:node.querySelector('b')}];
}));
let game,mode='',fast=false,dirty=true,notice=null,openedNext=false;
let round=null;
let last=performance.now(),painted=0,ambient=0,animation=0;

function destination(id) {
    const kind=game.reef.nodes[id].kind;
    return kind==='vortex'?'漩渦':kind==='gate'?id+' 閘':species[kind].home;
}
function gateLabel(id){
    return id+' 閘出水往'+destination(game.outlet(id,'jelly'))+'，進水來自'+destination(game.outlet(id,'turtle'));
}
function marker(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('aria-hidden','true');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#'+name);
    svg.append(use);
    return svg;
}
function updateGates() {
    for(const btn of gates.children){
        const id=btn.dataset.id;
        const label=gateLabel(id);
        btn.classList.toggle('flipped',!!game.arm(id));
        btn.classList.toggle('tidal',id===game.reef.tide?.gate);
        btn.classList.toggle('pulse',game.id===0&&!game.moves);
        const {link,spring,tide}=game.reef;
        const note=link?.includes(id)?'，與 '+link.find(g=>g!==id)+' 閘連動':
            spring?.gate===id?'，打開 '+spring.seconds+' 秒後彈回':
            tide?.gate===id?'，每 '+tide.seconds+' 秒自動換向':'';
        btn.classList.toggle('returning',spring?.gate===id && !!game.returnAt);
        btn.setAttribute('aria-label',label+note+'。按下切換流向');
        btn.title=label+note+'（'+id+'）';
    }
    $('description').textContent=game.reef.groups.map(g=>g.count+' 隻'+species[g.kind].name+'從 '+game.reef.nodes[g.start].to+' 閘出發。').join('');
    $('power').hidden=!game.hasPower;
    $('power').title=game.reef.current?'只改變藍光水道的速度（F）':'切換水流強度（F）';
    $('power').classList.toggle('strong',game.strong);
    $('power').querySelector('span').textContent=game.strong?'強流':'緩流';
    $('power').setAttribute('aria-label',game.strong?'強流，切換為緩流':'緩流，切換為強流');
    const committed=round && game.state!=='ready';
    $('undo').disabled=!game.canUndo||committed;
    $('reset').disabled=!!committed;
    $('reset').title=round?'放流前重排本波（R）':'重來（R）';
    $('undo').title=round?'放流前退一步（Z）':'退回上次調閘（Z）';
    const moves=$('moves');
    text(moves,round?String(round.run.saved):game.moves+' / '+game.reef.par);
    moves.classList.toggle('urgent',!round&&game.moves>game.reef.par);
    moves.parentElement.title=round?'本局已完成救援 '+round.run.saved+' 隻':'調閘 '+game.moves+' 次，三星目標 '+game.reef.par+' 次以內';
    dirty=true;
}
function conditions(){
    const {tide,urchin,shell,spring}=game.reef;
    if(spring){
        const info=indicators.spring;
        text(info.label,spring.gate+(game.returnAt?' 回彈':' 可開'));
        text(info.value,counter(game.returnLeft||spring.seconds));
        info.node.classList.toggle('armed',!!game.returnAt);
        info.node.style.setProperty('--left',game.returnLeft/spring.seconds);
    }
    if(tide){
        const info=indicators.tide;
        text(info.label,tide.gate+' 換潮');
        text(info.value,counter(game.tideLeft));
        info.node.classList.toggle('soon',game.tideLeft<=1.5);
        info.node.style.setProperty('--left',game.tideLeft/tide.seconds);
    }
    if(urchin){
        const info=indicators.urchin,p=game.patrol;
        text(info.label,p.blocked?'擋路':'可過');
        text(info.value,counter(p.seconds));
        info.node.classList.toggle('danger',p.blocked);
    }
    if(shell){
        const info=indicators.shell;
        text(info.label,game.shellOpen?'已開':'開貝');
        text(info.value,game.helped+'/'+game.helpers);
        info.node.classList.toggle('unlocked',game.shellOpen);
    }
}
function updateAction() {
    const running=game.state==='running';
    icon('play',running?'pause-icon':'play-icon');
    $('play').querySelector('span').textContent=running?'暫停':game.state==='paused'?'繼續':'放流';
    $('speed').textContent=fast?'2×':'1×';
    $('speed').setAttribute('aria-pressed',String(fast));
    dirty=true;
}
function message(){
    const paused=game.state==='paused',ready=game.state==='ready';
    let title=paused?'已暫停 · 可繼續調閘':ready?'準備放流':'放流中';
    let copy=game.reef.hint;
    const prompt=round?waveGuidance():game.id>=2*BAY_SIZE && guidance(game);
    const stray=game.agents.find(a=>{
        const target=game.reef.nodes[game.channels[a.edge].to].kind;
        return target!=='gate' && target!==a.kind;
    });
    if(stray){
        const target=destination(game.channels[stray.edge].to);
        copy=species[stray.kind].name+'已游向'+target+'。過閘後無法轉彎。'+(round?'下一次要提早分流。':game.canUndo?'試試退一步或重來。':'試試重來。');
    } else if(game.block && game.swollen){
        if(game.waiting)title=(paused?'已暫停 · ':'')+'河豚擋住了 '+game.waiting+' 隻';
        copy=game.strong?'強流讓河豚鼓起了。按「強流」換成緩流，水道就能暢通。':'等河豚消氣就可以通過了。';
    } else if(prompt){
        copy=prompt;
    } else if((game.id===6 || game.id===11) && game.ebb && game.arm('A')===1 &&
        game.agents.some(a=>a.kind==='jelly'&&!a.path.A)){
        copy='A 閘已換潮！轉回 A 閘，讓水母走原來的路。';
    } else if(game.reef.shell && game.waiting && !game.shellOpen){
        copy=game.waiting+' 隻正在等開貝。等所有幼龜到家就能通過。';
    } else if(notice && game.time<notice.until){
        copy=notice.copy;
    } else if(game.reef.shell && game.shellOpen){
        copy=game.id===11 && game.outlet('B','jelly')==='f' && game.agents.some(a=>a.kind==='jelly'&&!a.path.B)
            ?'光魚已通過 B 閘，現在可以轉 B 送水母去珊瑚。':'貝殼已開，水道暢通了。';
    } else if(game.reef.tide && game.agents.every(a=>a.path[game.reef.tide.gate])){
        copy='大家都通過月牙閘了，接下來換潮也不會改道。';
    } else if(game.id===6 && game.ebb){
        copy='A 閘已接回原路。等第二波水母通過。';
    } else if(game.id>=2*BAY_SIZE && !ready && game.agents.every(a=>game.reef.nodes[game.channels[a.edge].to].kind===a.kind)){
        copy='所有生物都在回家的水道上了。';
    } else if(game.id===0&&!game.out.A){
        copy=ready?'方向正確！按「放流」讓三隻水母漂回家。':fast?'水母正朝月光珊瑚前進。按 2× 回到原速。':'水母正朝月光珊瑚前進。可按 1× 加快時間。';
    } else if(game.id===0&&game.moves){
        copy='目前水母會漂往漩渦。再轉一次 A 閘，或按復原。';
    } else if(game.id===1){
        copy='找出箭頭從海草床指向 A 閘的路。幼龜會逆著箭頭游。';
    } else if(game.id===3){
        copy='水道暢通了。讓 A 閘往 B 出水，再從 B 流向月光珊瑚。';
    } else if(game.id===4||game.id===5){
        const leader=game.agents[0],id=game.id===4?'A':'B';
        if(leader.path[id]==='f' && game.agents.some(a=>a.kind==='jelly'&&!a.path[id])){
            const next=game.outlet(id,'jelly');
            copy=next==='f'?'領頭魚已過 '+id+' 閘！現在轉 '+id+' 閘引導水母。':'光魚記住了路，水母也能走另一邊。';
        } else if(leader.path[id]==='f')copy='水母已經過閘，光魚會跟著領頭魚游回金羽礁。';
    }
    if(game.reef.current && ready)title='藍光水道 · '+(game.strong?'強流':'緩流');
    if(game.saved&&!ready&&!paused&&!game.waiting)title='已回家 '+game.saved+' 隻';
    if(round)title=(paused?'已暫停':ready?'準備放流':game.time.toFixed(1)+' 秒')+' · '+waveName()+'水域';
    text($('status'),title);text($('advice'),copy);
}
function paint() {
    const saved=game.saved+' / '+game.agents.length;
    text($('saved'),saved);
    if(game.reef.limit) {
        text($('time'),Math.max(0,Math.ceil(game.remaining))+'s');
        $('clock').classList.toggle('urgent',game.remaining<=6);
    }
    conditions();message();
    view.draw(game,ambient,still.matches);
    dirty=false;
}
function titleScreen(){
    close();
    cancelAnimationFrame(animation);
    animation=0;
    board.hidden=true;
    $('titleScreen').hidden=false;
    document.body.className='at-title';
    delete document.body.dataset.bay;
    round=null;
    const {level}=journal.data;
    game=new Tide(level);
    audio.select(level);
    const resume=level!==0 || journal.cleared>0;
    text($('continue').querySelector('span'),resume?'繼續遊戲':'開始遊戲');
    text($('continue').querySelector('small'),pad(level+1)+' · '+game.reef.name);
    text($('map').querySelector('small'),'★ '+journal.total+' / '+reefs.length*3);
    text($('rescue').querySelector('small'),rescue.active?'繼續第 '+rescue.active.wave+' 波':
        rescue.best.saved?'最高 '+rescue.best.saved+' 隻':'挑戰救援');
}
function leave(){
    if(game.done || (!game.ticks && !game.moves))return titleScreen();
    if(!open('leave','TIDEKEEPER','回主選單？'))return;
    panel.append(el('p',round?'保留救援紀錄和愛心，下次從本波放流前重新開始。':
        '保留已獲得的星星，下次從這關的初始水道重新開始。'));
    option('留在水道',dismiss,true);
    option('回主選單',titleScreen);
}
function settings(){
    if(!open('settings','TIDEKEEPER','聲音設定'))return;
    audio.open();
    option('完成',dismiss,true);
}
function start(id) {
    if(!journal.available(id))return;
    round=null;
    game=new Tide(id);
    journal.record(id);
    text($('reef'),game.reef.name);
    text($('which'),pad(id+1));
    const bay=bayIndex(id);
    document.body.dataset.bay=bay;
    document.querySelector('h1 small').textContent=bay<2?'TIDEKEEPER':bays[bay]+' · '+pad(bay+1);
    $('levels').setAttribute('aria-label',bays[bay]+'，第 '+(id+1)+' 關，'+game.reef.name+'。選擇關卡');
    $('levels').title=bays[bay]+' · 選擇關卡';
    const first=bayIndex(id)*BAY_SIZE;
    $('progress').replaceChildren(...reefs.slice(first,first+BAY_SIZE).map((_,i)=>el('i','',i+first===id?'current':journal.data.stars[i+first]?'cleared':'')));
    setup();
}
function setup(){
    close();
    $('titleScreen').hidden=true;
    board.hidden=false;
    document.body.classList.remove('at-title');
    audio.select(game.id);
    fast=false;notice=null;openedNext=false;
    document.body.classList.toggle('outer',!!round || bayIndex(game.id)>0);
    document.body.classList.toggle('voyage',!!round);
    document.querySelector('.moves span').textContent=round?'救援':'調閘';
    document.querySelector('.moves i').hidden=!!round;
    document.querySelector('.moves svg').toggleAttribute('hidden',!round);
    $('clock').hidden=!game.reef.limit;
    $('conditions').hidden=!Object.keys(indicators).some(key=>game.reef[key]);
    for(const [key,info] of Object.entries(indicators))info.node.hidden=!game.reef[key];
    gates.replaceChildren();
    for(const name of game.gates){
        const btn=el('button',name,'gate');
        btn.insertAdjacentHTML('beforeend','<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M5 14A14 14 0 0 1 29 9m-5 0h5V4M31 22A14 14 0 0 1 7 27m5 0H7v5"/></svg>');
        btn.dataset.id=name;
        const badge=game.reef.link?.includes(name)?'link':game.reef.spring?.gate===name?'return':'';
        if(badge){
            btn.classList.add(badge);
            const pin=el('i');pin.append(marker(badge));btn.append(pin);
        }
        btn.onclick=()=>toggle(name);
        gates.append(btn);
    }
    updateAction();updateGates();view.clear();resize();
    if(!animation)animation=requestAnimationFrame(frame);
}
const compact=matchMedia('(max-height:560px) and (orientation:landscape)');
function resize(){
    if(board.hidden)return;
    const conditions=$('conditions'),hint=$('hint');
    if(compact.matches && (round || bayIndex(game.id)>0)){
        if(conditions.parentNode!==$('message'))$('message').prepend(conditions);
        if(hint.parentNode===$('message'))$('toTitle').after(hint);
    } else {
        if(conditions.parentNode!==$('hud'))$('levels').after(conditions);
        if(hint.parentNode!==$('message'))$('message').prepend(hint);
    }
    view.resize(game);paint();
}
function changeTime(now){
    const dt=Math.max(0,(now-last)/1000);
    last=now;
    if(board.hidden||menu.open||game.done||game.state==='paused')return;
    if(!still.matches)ambient+=dt*(game.state==='running'&&fast?2:1);
    if(game.state!=='running')return;
    game.advance(dt*(fast?2:1));
    audio.tick(game);
    for(const e of game.drain()) {
        if(!still.matches && (e.type==='home'||e.type==='return'||e.type==='tide'||e.type==='open'||e.leader))view.flash(e);
        if(e.type==='home'){
            play('tideHome');
        } else if(e.type==='return'){
            updateGates();play('tideSpring');
            notice={copy:e.at+' 閘已彈回原位，可以再開啟。',until:game.time+1.2};
        } else if(e.type==='tide'){
            updateGates();play('tideReverse');
            notice={copy:e.at+' 閘已換潮。已過閘的生物會繼續前進。',until:game.time+1.25};
        } else if(e.type==='open'){
            play('tideShell');
            notice={copy:'幼龜全都到家了，貝殼已開啟！',until:game.time+1.6};
        } else if(e.type==='turn'&&e.leader) {
            notice=null;play('tideLeader');
        }
    }
    if(game.done){
        paint();
        if(round)rescue.finish(game);
        else if(game.state==='won'){
            openedNext=game.id<reefs.length-1 && !journal.available(game.id+1);
            journal.record(game.id,game.stars);
        }
        result();
    }
}
function frame(now) {
    changeTime(Math.max(last,now));
    const running=game.state==='running';
    if(!menu.open&&(dirty||(running&&now-painted>=15)||((game.state==='ready'||view.animating())&&!still.matches&&now-painted>=33))){
        paint();painted=now;
    }
    animation=requestAnimationFrame(frame);
}
function toggle(id){
    changeTime(performance.now());
    if(menu.open||!game.switch(id))return;
    notice=null;
    if(id==='power'){
        play(game.strong?'tideSurge':'tideEase');
        if(game.reef.current)notice={copy:game.agents.some(a=>game.held(a))?'海馬抓住海草了，切回緩流就會出發。':
            '藍光水道已切成'+(game.strong?'強流':'緩流')+'，其他水道維持原速。',until:game.time+1.1};
    }
    else {
        const linked=game.reef.link?.includes(id);
        play(linked?'tidePair':'tideGate');
        if(!still.matches)for(const at of linked?game.reef.link:[id])view.flash({type:linked?'pair':'gate',at});
        if(linked)notice={copy:game.reef.link.join('、')+' 閘一起換向，合計一步。',until:game.time+1.2};
        else if(game.id>=2&&game.id!==4)notice={copy:gateLabel(id)+'。',until:game.time+1.2};
    }
    updateGates();paint();
}
function runPause(){
    changeTime(performance.now());
    if(game.done||menu.open)return;
    if(game.state==='running'){game.pause();audio.pause();}
    else {game.play();audio.flow(game);}
    updateAction();if(round)updateGates();paint();
}
function undo(){
    if(round&&game.state!=='ready')return;
    if(!game.undo())return;
    close();view.clear();notice=null;audio.rewind(game);
    updateAction();updateGates();paint();
}
function background(){
    audio.pause();
    if(game?.pause()){updateAction();paint();}
}
function open(which,kicker,title){
    if(!game.done){
        changeTime(performance.now());
        if(game.done)return false;
        background();
    }
    mode=which;
    text($('kicker'),kicker);
    text($('title'),title);
    $('close').hidden=which==='result';
    $('rescueArt').hidden=which!=='rescue';
    $('audioPanel').hidden=which!=='settings';
    $('bays').hidden=which!=='levels';
    $('bayGuide').hidden=which!=='levels';
    menu.dataset.mode=which;
    panel.replaceChildren();choices.replaceChildren();
    if(!menu.open)menu.showModal();
    menu.scrollTop=0;
    return true;
}
function close(){
    if(mode==='settings')audio.pause();
    if(menu.open)menu.close();
    mode='';last=performance.now();dirty=true;
}
function option(label,action,primary=false) {
    const btn=el('button',label,primary?'primary':'');
    btn.onclick=action;choices.append(btn);
    if(primary)btn.focus({preventScroll:true});
}
function lobby(){
    const link=el('a','← 返回大廳');
    link.href='../';
    choices.append(link);
}
function issue(){if(journal.message)panel.append(el('p',journal.message,'notice'));}
function dismiss(){if(game.done)result(false);else close();}
function select(index=bayIndex(game.id)){
    if(round)return rescueMenu();
    if(!open('levels','已過 '+journal.cleared+' / '+reefs.length+' 關　★ '+journal.total+' / '+reefs.length*3,'選擇關卡'))return;
    $('bays').replaceChildren(...bays.map((name,i)=>{
        const first=i*BAY_SIZE;
        const stars=journal.data.stars.slice(first,first+BAY_SIZE).reduce((sum,n)=>sum+n,0);
        const btn=el('button',name);
        btn.dataset.bay=i;
        const metric=el('small','★ '+stars+'/'+BAY_SIZE*3);
        if(!journal.available(first))metric.replaceChildren(marker('lock'),'未開');
        btn.append(metric);
        btn.onclick=()=>listBay(i);
        return btn;
    }));
    listBay(index);
    const next=journal.unlocked;
    if(!journal.data.stars[next] && next!==game.id)option('挑戰第 '+pad(next+1)+' 關',()=>start(next),true);
    option('返回',dismiss);
    if(!board.hidden)option('主選單',leave);
    else lobby();
}
function listBay(index){
    panel.replaceChildren();
    const first=index*BAY_SIZE;
    const locked=!journal.available(first);
    text($('bayGuide'),locked?'通過第 '+first+' 關開放'+bays[index]+'。'+bayGuides[index]:bayGuides[index]);
    for(const [i,btn] of [...$('bays').children].entries())btn.setAttribute('aria-pressed',String(i===index));
    for(const [id,r] of reefs.entries()){
        if(bayIndex(id)!==index)continue;
        const btn=el('button','','map'),stars=journal.data.stars[id];
        const score=el('span','★'.repeat(stars)+'☆'.repeat(3-stars));
        btn.disabled=!journal.available(id);
        if(btn.disabled){
            score.replaceChildren(marker('lock'),'先過 '+pad(id));
            btn.setAttribute('aria-label','第 '+(id+1)+' 關 '+r.name+'，通過第 '+id+' 關後開放');
        }else if(!stars&&id===journal.unlocked)score.textContent='新關卡';
        btn.append(el('small',pad(id+1)),el('b',r.name),score);
        if(game.id===id)btn.setAttribute('aria-current','true');
        btn.onclick=()=>start(id);
        panel.append(btn);
    }
    issue();
}
function help(){
    if(!open('help','TIDEKEEPER','潮汐手冊'))return;
    for(const [kind,s] of Object.entries({...species,puffer:{name:'河豚'}})){
        const row=el('div','','species'),canvas=el('canvas'),desc=el('div');
        canvas.width=canvas.height=104;
        creature(canvas.getContext('2d'),kind,52,52,88,0,0,kind==='fish');
        const title=el('strong',s.name);title.style.color=s.color||'#ffbc7c';
        desc.append(title,el('p',kind==='puffer'?'強流下會鼓起堵路，切回緩流就能通過。':
            kind==='fish'?'星星領頭魚順流，其他魚記住牠選的路，游向金羽礁。':s.habit+'，要回'+s.home+'。'));
        row.append(canvas,desc);panel.append(row);
    }
    panel.append(el('p','點字母閘交換兩條支流的方向。生物抵達岔口時選路，過閘後不會折返。','guide'),
        el('p',round?'全員到家才計入救援總數。失敗扣一顆心，還有心就能再試同一波。放流後可以暫停調閘，不能復原或重排。':
            '調閘與切換強弱各算一步。右上 ★ 是三星步數，超過仍能過關。可在暫停時調閘。2× 只加快時間，不會讓河豚鼓起。','guide'),
        el('p','空白鍵放流或暫停，A／B／C 轉閘，F 切強弱，E 無盡潮汐。'+(round?'放流前可用 Z 退一步、R 重排。':'Z 退一步，R 重來。'),'guide'));
    if(bayIndex(game.id)) {
        const guide=el('div','','new-guide');
        for(const [key,copy] of [
            ['link','有金色鏈環的兩道閘會一起換向。點哪一個都只算一步。'],
            ['spring','橙色閘打開後會自動彈回，不計步。倒數時再按一次可提前關閉。暫停會停止倒數。'],
            ['tide','月牙閘歸零時反轉，手動轉閘不會重設倒數。'],
            ['current','切換強弱只影響藍光水道。2× 會同步加快所有倒數。'],
            ['urchin','碰到海膽就失敗。看「可過」倒數，讓生物在綠燈時穿越紫色虛線。'],
            ['shell','「開貝」顯示已回家的幼龜數，全部到家就會開貝。'],
        ])if(game.reef[key])guide.append(el('p',copy));
        if(guide.childElementCount)panel.prepend(guide);
    }
    option('知道了',dismiss,true);
}
function hint(){
    if(!open('hint',round?'無盡潮汐 · 第 '+round.run.wave+' 波':'第 '+pad(game.id+1)+' 關','解題提示'))return;
    panel.append(el('p',game.reef.tip),el('p',round?'以上從本波初始設定起算。已放流 '+game.time.toFixed(1)+' 秒，可暫停調閘。':'三星目標為 '+game.reef.par+' 次以內。可以先暫停再切換水閘。'));
    option('返回水道',dismiss,true);
}
function reset(){
    if(round){
        if(game.state==='ready')beginWave(rescue.resume());
    }else start(game.id);
}
function waveName(){return round.wave.mixed?'深海':currents[round.wave.tier].name;}
function beginWave(next){
    if(!next)return;
    round=next;
    game=round.game;
    const {run}=round;
    const label='第 '+run.wave+' 波';
    document.body.dataset.bay='endless';
    document.querySelector('h1 small').textContent='無盡潮汐 · '+waveName();
    text($('reef'),label);
    text($('which'),'∞');
    $('levels').setAttribute('aria-label',label+'，剩 '+run.lives+' 顆心。無盡紀錄與選單');
    $('levels').title='查看本局與最高紀錄';
    $('progress').replaceChildren(...Array.from({length:LIVES},(_,i)=>{
        const heart=marker('heart');
        if(i>=run.lives)heart.classList.add('empty');
        return heart;
    }));
    setup();
}
function waveGuidance(){
    if(game.state==='ready')return '';
    const next=round.wave.steps.find(step=>step.tick>game.ticks);
    if(next && next.tick-game.ticks<=HZ*1.3)return '約 '+counter((next.tick-game.ticks)/HZ)+' 後可以調整水道。可暫停看流向。';
    if(game.agents.some(a=>game.held(a)))return '海馬抓著海草，切回緩流就能放行。';
    if(game.agents.every(a=>game.reef.nodes[game.channels[a.edge].to].kind===a.kind))return '';
    if(game.reef.spring && !game.returnAt)return '橙閘會自動回彈。等生物靠近，再開啟水道。';
    return '';
}
function showStats(summary,labels){
    const board=el('div','','rescue-stats');
    for(const [value,label] of [[summary.saved,labels[0]],[summary.waves,labels[1]],[summary.streak,labels[2]]]){
        const cell=el('div');
        cell.append(el('b',String(value)),el('small',label));board.append(cell);
    }
    panel.append(board);
}
function rescueIssue(){
    if(rescue.message)panel.append(el('p',rescue.message,'notice'));
}
function rescueMenu(){
    if(!open('rescue','TIDEKEEPER  /  ENDLESS','無盡潮汐'))return;
    const art=$('rescueArt').getContext('2d');
    art.clearRect(0,0,800,160);
    ['jelly','horse','turtle','fish','puffer'].forEach((kind,i)=>{
        creature(art,kind,115+i*144,i%2?92:69,112,(i-2)*.19,.45*i,kind==='fish');
    });
    const {active,best}=rescue;
    showStats(best,['最高救援','最多通過波數','最長連勝']);
    panel.append(el('p','每局 3 顆心。全員到家才計入救援數，失敗扣一顆心，重試同一波。每三波進入新水域，第 19 波起挑戰混合水道。','rules'));
    if(active){
        panel.append(el('p','第 '+active.wave+' 波　·　剩 '+active.lives+' 顆心　·　已救 '+active.saved+' 隻','reward'));
        panel.append(el('p','切換模式或重載後，從這一波放流前接續。','fine'));
    }
    rescueIssue();
    if(round&&!game.done)option('返回水道',dismiss,true);
    else if(active)option('繼續第 '+active.wave+' 波',()=>beginWave(rescue.resume()),true);
    if(active)option('重新開局',confirmNewRun);
    else option('開始救援',()=>beginWave(rescue.start()),true);
    if(round)option('回關卡模式',()=>start(journal.data.level));
    else option('返回',dismiss);
}
function confirmNewRun(){
    open('restart','無盡潮汐','重新開局？');
    panel.append(el('p','目前第 '+rescue.active.wave+' 波的進度會被取代，保留最佳紀錄與關卡星數。'));
    option('繼續原局',rescueMenu,true);
    option('從第 1 波開始',()=>beginWave(rescue.start()));
}
function waveResult(sound){
    const {run,result:r}=round;
    const over=!r.lives;
    if(sound)audio.finish(r.won);
    open('result','無盡潮汐  /  第 '+run.wave+' 波',r.won?'全員到家！':over?'本局結束':'少了一顆心');
    showStats({saved:r.saved,waves:r.wave-1,streak:r.streak},['累計救援','通過波數','當前連勝']);
    if(r.won){
        panel.append(el('p','本波救回 '+game.saved+' 隻　·　'+game.time.toFixed(1)+' 秒　·　剩 '+r.lives+' 顆心'));
        if(run.wave%STRETCH===0 && run.wave<=currents.length*STRETCH){
            const next=currents[run.wave/STRETCH];
            panel.append(el('p',next?'下一波進入'+next.name+'水域！':'下一波開始，各水域機關輪番登場。','reward'));
        }
    }else {
        panel.append(el('p',game.failure),el('p','本波未計分。'+(over?'三顆心已用完。':'還有 '+r.lives+' 顆心，可以再試同一波。')));
    }
    panel.append(el('p',(r.record?'刷新紀錄！':'')+'最高救援 '+rescue.best.saved+' 隻　·　最長連勝 '+rescue.best.streak+' 波','record'));
    rescueIssue();
    if(over)option('再來一次',()=>beginWave(rescue.start()),true);
    else option(r.won?'下一波':'重試本波',()=>beginWave(rescue.resume()),true);
    option('無盡紀錄',rescueMenu);
    option('回關卡模式',()=>start(journal.data.level));
    option('主選單',titleScreen);
}
function result(sound=true){
    if(round)return waveResult(sound);
    const won=game.state==='won',lastLevel=game.id===reefs.length-1;
    if(sound)audio.finish(won);
    open('result',pad(game.id+1)+'  /  '+game.reef.name,won?'全員到家！':'再試一次');
    if(won) {
        panel.append(el('div','★'.repeat(game.stars)+'☆'.repeat(3-game.stars),'star'),
            el('p',game.saved+' 隻回家　·　調閘 '+game.moves+' 次　·　'+game.time.toFixed(1)+' 秒'),
            el('p',(game.stars===3?'達成三星目標！':'試試在 '+game.reef.par+' 步內完成。')+'　累計 '+journal.total+' / '+reefs.length*3+' 星'));
        if(openedNext){
            const next=game.id+1;
            panel.append(el('p','已解鎖'+(next%BAY_SIZE===0?'新海域「'+bays[bayIndex(next)]+'」':'')+
                '第 '+pad(next+1)+' 關 · '+reefs[next].name,'reward'));
        }else if(lastLevel || journal.cleared===reefs.length){
            const ending=journal.total===reefs.length*3?'五海域滿星！所有生物都平安回家了。':
                journal.cleared===reefs.length?'五海域全數通關！可以回頭挑戰滿星。':'星海歸航！還有 '+(reefs.length-journal.cleared)+' 關尚未完成。';
            panel.append(el('p',ending,'reward'));
        }
        issue();
        if(!lastLevel)option('下一關',()=>start(game.id+1),true);
        else option('選擇關卡',()=>select(),true);
    } else {
        panel.append(el('p',game.failure),el('p','已回家 '+game.saved+' / '+game.agents.length+' 隻'));
        if(game.canUndo)option('退回上次調閘',undo,true);
        option('看提示',hint);
    }
    option('重新挑戰',()=>start(game.id),!won&&!game.canUndo);
    if(!won||!lastLevel)option('選擇關卡',()=>select());
    option('主選單',titleScreen);
    if(won&&lastLevel)lobby();
}

$('play').onclick=runPause;
$('power').onclick=()=>toggle('power');
$('speed').onclick=()=>{
    changeTime(performance.now());
    if(game.done)return;
    fast=!fast;updateAction();play('confirm');
};
$('undo').onclick=undo;
$('reset').onclick=reset;
$('endless').onclick=rescueMenu;
$('levels').onclick=()=>select();
$('close').onclick=dismiss;
$('help').onclick=help;
$('hint').onclick=hint;
$('continue').onclick=()=>start(journal.data.level);
$('map').onclick=()=>select();
$('rescue').onclick=rescueMenu;
$('titleHelp').onclick=help;
$('toTitle').onclick=leave;
$('settings').onclick=$('titleSettings').onclick=settings;
menu.addEventListener('cancel',e=>{e.preventDefault();if(mode!=='result')dismiss();});
document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||menu.open)return;
    const key=e.code;
    if(board.hidden){
        if(e.repeat)return;
        if(key==='KeyE')rescueMenu();
        if(key==='Space' && e.target===document.body){e.preventDefault();start(journal.data.level);}
        return;
    }
    // Space always controls the current, even after clicking a gate. Native
    // Enter still activates a focused control, and dialogs keep both keys.
    if(!['Space','Escape','KeyA','KeyB','KeyC','KeyF','KeyZ','KeyR','KeyP','KeyE'].includes(key))return;
    e.preventDefault();
    if(e.repeat)return;
    if(key==='Space'||key==='KeyP')runPause();
    else if(key==='Escape')background();
    else if(key==='KeyZ')undo();
    else if(key==='KeyR')reset();
    else if(key==='KeyE')rescueMenu();
    else toggle(key==='KeyF'?'power':key.slice(-1));
});
window.addEventListener('blur',background);
window.addEventListener('pagehide',background);
document.addEventListener('visibilitychange',()=>{if(document.hidden)background();});
// A link into a bay selects its level once. Reloads then use the last selection.
const entry=new URL(location.href);
const level=Number(entry.searchParams.get('level'));
if(entry.searchParams.get('mode')==='endless'){
    entry.searchParams.delete('mode');
    entry.searchParams.delete('level');
    history.replaceState(history.state,'',entry);
    titleScreen();
    rescueMenu();
}else if(Number.isInteger(level)&&level>0&&level<=reefs.length){
    entry.searchParams.delete('level');
    history.replaceState(history.state,'',entry);
    if(journal.available(level-1))start(level-1);
    else {
        titleScreen();
        select(bayIndex(level-1));
    }
} else titleScreen();
new ResizeObserver(resize).observe($('lagoon'));
window.addEventListener('resize',resize);
still.addEventListener('change',()=>{dirty=true;});
compact.addEventListener('change',resize);
