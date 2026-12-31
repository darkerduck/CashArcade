import {keys,card,price,tally,gain,sets,missing} from './loot.js';
import {rivals,reason} from './rivals.js';
import {stages,chapters} from './deals.js';
import {titles,divider,chooser,seat,complete,move,submit,take,advance,start,ladder,nextMatch,outcome} from './engine.js';
import {Archive,finished} from './archive.js';
import {dust,animateDeal} from './renderer.js?v=2';
import * as score from './score.js';

const $=id=>document.getElementById(id);
const all=q=>document.querySelectorAll(q);
const tag=n=>String(n).padStart(2,'0');
const signed=n=>n>0?'+'+n:String(n);
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const seed=()=>Math.floor(Math.random()*4294967296);
function node(name,text,cls){
    const n=document.createElement(name);
    if(text!=null)n.textContent=text;
    if(cls)n.className=cls;
    return n;
}
function icon(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#i-'+name);svg.append(use);svg.setAttribute('aria-hidden','true');return svg;
}
function treasure(k){
    const {art}=card(k),img=node('i',null,'item');
    img.style.backgroundPosition=(art%4)*100/3+'% '+Math.floor(art/4)*50+'%';
    img.setAttribute('aria-hidden','true');
    return img;
}
function portrait(type){
    const face=node('i',null,'face');
    if(type==null)face.append(icon('crown'));
    else face.style.backgroundPosition=type%3*50+'% '+Math.floor(type/3)*100+'%';
    return face;
}
for(const n of all('[data-icon]')){
    n.classList.add('icon');n.setAttribute('aria-label',n.title);n.append(icon(n.dataset.icon));
}
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
const fx=dust($('sparks'),quiet);
const audio=globalThis.CashArcadeAudio?.create({storageKey:'casharcade-dragon-sound-muted',toggleButton:$('sfx'),musicMix:true,outputLevel:.34});
const music=globalThis.CashArcadeMusic?.create({storagePrefix:'casharcade-dragon-music',score,audioOutput:audio?.musicOutput,
    toggleButton:$('bgm'),volumeInput:$('gain'),volumeLabel:$('percent'),trackLabel:$('track'),fills:false});
const sound=key=>audio?.play('dragon'+key);
const book=new Archive(),dialog=$('modal'),body=$('content'),buttons=$('buttons');
const rack=$('rack'),piles=$('piles'),primary=$('primary'),hint=$('hint');
let g=null,back=null,drag=null,choice=0,history=[],listen=false,selected=new Set(),fill=0;
const track=()=>1+(g?.rival??0);
const names=i=>g.mode==='duo'?'玩家 '+(i+1):i===0?'你':rivals[g.rival].name;
const sideName=n=>n===1?'A 堆':'B 堆';
const phase=()=>g.phase;
const round=()=>g.log.length-Number(['reveal','end'].includes(g.phase));
const cards=()=>g.deals[round()];
const entries=side=>[...cards()].filter((_,i)=>g.layout[i]===side).join('');
const isEnd=()=>round()+1===g.deals.length;
const stage=()=>stages[g.id];

function btn(title,fn,cls){
    const e=node('button',title,cls);e.onclick=fn;return e;
}
function action(title,fn,cls){
    const b=btn(title,fn,cls);buttons.append(b);return b;
}
function line(copy,cls){body.append(node('p',copy,cls));}
function clearDrag(){
    drag=null;$('ghost').hidden=true;
    for(const el of all('.over,.dragging'))el.classList.remove('over','dragging');
}
function close(){
    if(listen)music?.pause();
    listen=false;back=null;
    if(dialog.open)dialog.close();
    if(g&&phase()!=='end')music?.resume();
    fx.show(!!g);
}
function open(kind,kicker,title,onBack=close){
    clearDrag();music?.pause();fx.show(false);listen=false;back=onBack;
    dialog.dataset.mode=kind;$('close').hidden=!onBack;$('mix').hidden=kind!=='audio';
    $('kicker').textContent=kicker;$('heading').textContent=title;
    body.replaceChildren();buttons.replaceChildren();
    if(!dialog.open)dialog.showModal();
    else if(onBack)$('close').focus({preventScroll:true});
    dialog.scrollTop=0;
}
function warning(){if(book.warning)line(book.warning,'warn');}
function home(){
    clearDrag();g=null;close();music?.pause();
    $('title').hidden=false;$('game').hidden=true;
    const d=book.data,save=d.runs.story,id=save?.opts.id??book.next;
    $('story').querySelector('small').textContent=(save?'續玩 ':'')+tag(id+1)+' · '+stages[id].name;
    $('map').querySelector('small').textContent='★ '+book.total+'/90';
    $('cup').querySelector('small').textContent=d.runs.cup?'續賽 · 第 '+(d.runs.cup.previous.length+1)+' 場':'四人循環賽';
    $('duo').querySelector('small').textContent=d.runs.duo?'繼續對局':'輪流分寶';
    $('warning').textContent=book.warning;
}
function begin(game,restored=false){
    g=game;resetInput();
    if(phase()==='split'&&g.layout.includes(0)){
        const side=g.layout.find(Boolean);
        if(side&&!g.layout.includes(3-side))fill=3-side;
    }
    close();
    book.record(g);
    $('title').hidden=true;$('game').hidden=false;
    audio?.resume();sound('Deal');
    music?.start(track(),isEnd()?'final':0);
    if(g.phase==='end')return report();
    render(true);
    if(g.mode==='duo'&&g.phase==='choose')handoff();
    else if(restored&&g.phase!=='reveal')hint.textContent='接續上次的牌桌。'+hint.textContent;
}
function story(id){
    if(!book.open(id))return;
    const save=book.load('story');
    if(save?.id===id)return begin(save,true);
    if(save)return overwrite(()=>begin(start('story',{id})),map);
    begin(start('story',{id}));
}
function overwrite(confirm,cancel){
    open('replace','保留戰績','另開新局？',cancel);
    line('這會取代此模式尚未完成的牌桌，其他模式、星數與戰績都會保留。');
    action('另開新局',confirm,'gold');action('返回',cancel);
}
function map(){
    open('map','六章三十桌　·　★ '+book.total+' / 90','冒險戰役',home);
    for(const [i,r] of rivals.entries()){
        const row=node('section',null,'chapter'),label=node('div');
        label.append(node('b',chapters[i]),node('small',r.title));
        row.append(portrait(i),label);
        for(let id=i*5;id<i*5+5;id++){
            const n=book.data.stars[id],b=btn(tag(id+1),()=>story(id));
            b.title=stages[id].name;b.disabled=!book.open(id);b.dataset.id=id;
            const saved=book.data.runs.story?.opts.id===id;
            b.append(node('small',b.disabled?'未開放':saved?'續玩':stars(n)));
            b.classList.toggle('current',saved||id===book.next);
            b.setAttribute('aria-label',tag(id+1)+' '+b.title+' '+(saved?'續玩 ':'' )+n+' 星');
            row.append(b);
        }
        body.append(row);
    }
    line('勝出就能前進。領先 4 分得兩星，領先 8 分得三星。','note');
    action('返回',home);
}
function modeMenu(mode){
    const cup=mode==='cup',d=book.data,saved=book.load(mode);
    open(mode,cup?'四人循環賽':'兩人共用一台裝置',titles[mode],home);
    let length=4,first=0;
    if(cup){
        line('隨機抽出三位對手，每人交手一次。每場四輪，同輪另一桌也會用相同的牌。');
        line('勝 3 分，和 1 分，負 0 分。同分先比累計分差，再比總得分，完全相同就並列。','note');
        line('完賽 '+d.cups+' 次　奪冠 '+d.champions+' 次　最佳 '+d.best+' 分','highlight');
    }else{
        line('每輪分成兩堆，把裝置交給另一位玩家挑選。下一輪由剛才選牌的人分寶。');
        const options=(label,values,labels,initial,change)=>{
            const row=node('div',null,'options');row.append(node('b',label));
            values.forEach((v,i)=>{
                const b=btn(labels[i],()=>{
                    change(v);
                    for(const el of row.querySelectorAll('button'))el.setAttribute('aria-pressed',String(b===el));
                });
                b.setAttribute('aria-pressed',String(v===initial));row.append(b);
            });body.append(row);
        };
        options('新局輪數',[2,4,6],['2 輪','4 輪','6 輪'],length,v=>length=v);
        options('先分寶',[0,1],['玩家 1','玩家 2'],first,v=>first=v);
        line('玩家 1　'+d.duo[0]+' 勝　 ·　玩家 2　'+d.duo[1]+' 勝　 ·　平手 '+d.duo[2],'highlight');
    }
    const fresh=()=>begin(start(mode,{length,first,seed:seed()}));
    if(saved)action(cup?'繼續錦標賽':'繼續對局',()=>begin(saved,true),'gold wide');
    action(cup?'抽籤開賽':'開始新局',()=>saved?overwrite(fresh,()=>modeMenu(mode)):fresh(),saved?'':'gold');
    action('返回',home);
}
function handoff(){
    open('handoff','第 '+(round()+1)+' 輪　·　分寶完成','請交給'+names(chooser(g)),null);
    line('輪到你先選。拿走其中一堆，另一堆就歸'+names(divider(g))+'。');
    action('我來選牌',close,'gold wide');
}
function resetInput(){clearDrag();selected.clear();choice=0;history=[];fill=0;}
function updateSeats(){
    const duo=g.mode==='duo',r=rivals[g.rival],reveal=phase()==='reveal';
    $('location').replaceChildren(node('small',titles[g.mode]),
        node('b',g.mode==='story'?tag(g.id+1)+' · '+stage().name:g.mode==='cup'?'第 '+(g.results.length+1)+' / 3 場':'雙人對局'));
    $('location').title=g.mode==='cup'?'查看排名':'查看本桌規則';
    for(const i of [0,1]){
        const box=$('p'+i),name=node('span',null,'name'),points=tally(g.hands[i]).total;
        const type=i===1&&!duo?g.rival:null;
        box.style.setProperty('--rim',type===null?'#dbba77':r.color);
        name.append(node('b',names(i)),node('small',duo?'冒險者':i?r.title:'冒險者'));
        box.replaceChildren(portrait(type),name,node('strong',String(points)));
        box.title='查看'+names(i)+'的收藏';
        const holds=node('span',null,'holds');
        const wants=missing(g.hands[i]);
        if(wants.length){
            holds.append('缺');
            for(const k of wants.slice(0,3))holds.append(treasure(k));
        }else holds.append(icon('chest'),g.hands[i].length+' 件');
        box.append(holds);
        box.classList.toggle('active',!reveal&&seat(g)===i);
    }
    const num=round()+1,progress=$('round').lastElementChild;
    $('round').querySelector('small').textContent=isEnd()?'最後一輪':'回合';
    $('round').querySelector('b').textContent=num+' / '+g.deals.length;
    progress.replaceChildren(...g.deals.map((_,i)=>node('i',null,i<num?'lit':'')));
    const actor=names(seat(g)),title=reveal?'分寶揭曉':phase()==='split'?actor+'分寶，'+names(chooser(g))+'先選':actor+'先選一堆';
    const tip=reveal?revealText():duo?'兩堆都要有寶物，分完換手。':g.mode==='story'&&round()===0?stage().tip:r.tell;
    $('tell').replaceChildren(node('b',title),node('span',tip));
}
function revealText(){
    const {seat:i,pick,gains}=g.log.at(-1);
    const combos=gains.flatMap((x,j)=>x.combos.map(s=>names(j)+' · '+s.name+' +'+s.bonus));
    return names(i)+'選了 '+sideName(pick+1)+'。'+(combos.length?combos.join('　'):g.mode==='duo'?'兩堆已入庫。':rivals[g.rival].quote);
}
function render(fresh=false){
    updateSeats();const split=phase()==='split';
    $('board').dataset.phase=phase();
    rack.replaceChildren();rack.dataset.count=cards().length;
    [...cards()].forEach((k,i)=>{
        const item=card(k),b=node('button',null,'card');
        b.classList.toggle('negative',price(k)<0);b.dataset.i=i;b.style.setProperty('--color',item.ink);b.style.setProperty('--i',i);
        b.title=item.tip;
        const seal=node('small',null,'seal');
        b.append(node('span',signed(price(k)),'price'),treasure(k),node('b',item.name),seal);
        if(k==='m')b.append(node('em','×2','double'));
        b.setAttribute('aria-label',item.name+' '+signed(price(k))+' 分。'+item.tip);
        rack.append(b);
    });
    primary.disabled=false;
    for(const id of ['undo','clear'])$(id).hidden=!split;
    paint();if(fresh)animateDeal(rack,quiet.matches);
}
function paint(){
    const split=phase()==='split',reveal=phase()==='reveal',available=g.layout.filter(v=>!v).length;
    for(const [i,b] of Array.from(rack.children).entries()){
        const side=g.layout[i];
        b.dataset.side=side;
        b.setAttribute('aria-pressed',String(selected.has(i)));
        b.classList.toggle('marked',selected.has(i));
        b.classList.toggle('chosen',!split&&choice===side);
        b.querySelector('.seal').textContent=side?sideName(side):selected.has(i)?'已選':'待分';
    }
    for(const side of [1,2]){
        const b=$('pile'+side),items=entries(side),label=node('span',null,'pile-label');
        const who=reveal?g.log.at(-1).seat^Number(g.log.at(-1).pick!==side-1):null;
        label.append(node('b',sideName(side)),node('span',reveal?names(who)+'取得':items.length+' 件'));
        const contents=node('span',null,'pile-items');
        if(!items)contents.append(selected.size?'點這裡放入':'拖曳到這裡');
        for(const k of items)contents.append(treasure(k));
        const values=node('span',null,'values');
        if(reveal){
            const delta=g.log.at(-1).gains[who];
            values.append(node('b',signed(delta.points)+' 分'));
            if(delta.combos.length)values.append(node('small',delta.combos.length+' 組加成'));
        }else{
            for(const i of [0,1]){
                const delta=gain(g.hands[i],items);
                const v=node('span',names(i)+' ');
                v.append(node('b',signed(delta.points)));
                if(delta.combos.length)v.append(node('small',' ✦'));
                values.append(v);
            }
        }
        b.replaceChildren(label,contents,values);
        b.disabled=reveal;
        b.classList.toggle('selected',choice===side);
        b.classList.toggle('target',split&&selected.size>0);
        b.setAttribute('aria-pressed',String(side===choice));
        b.setAttribute('aria-label',sideName(side)+' '+([...items].map(k=>card(k).name).join('、')||'空')+' '+values.textContent);
    }
    $('undo').disabled=history.length===0;
    $('clear').disabled=available===cards().length&&!selected.size;
    primary.disabled=split?selected.size>0||(!complete(g)&&!fill):!reveal&&!choice;
    let msg='';
    if(reveal){
        primary.textContent=isEnd()?'查看戰果':'下一輪';
        msg=isEnd()?'寶物已分完，查看雙方的套裝與總分。':'下一輪換'+names(g.log.at(-1).seat)+'分寶。';
    }else if(split){
        primary.textContent=selected.size?'請指定牌堆':fill?'其餘放 '+sideName(fill):complete(g)?'確認分寶':available?'還有 '+available+' 件':'請分成兩堆';
        msg=!available&&!complete(g)?'每堆至少一件。選一張牌移到空的那一堆。':selected.size?'已選 '+selected.size+' 件，點 A 堆或 B 堆放入。':complete(g)?'兩堆已備妥。確認後由'+names(chooser(g))+'先選。':
            '拖曳寶物或先點選多張，再點 A 堆或 B 堆。';
    }else{
        primary.textContent=choice?'拿走 '+sideName(choice):'選擇一堆';
        if(choice){
            const i=seat(g),x=gain(g.hands[i],entries(choice)),y=gain(g.hands[1-i],entries(3-choice));
            msg=names(i)+' '+signed(x.points)+' 分'+(x.combos.length?'（'+x.combos.map(c=>c.name).join('、')+'）':'')+
                '，'+names(1-i)+' '+signed(y.points)+' 分。';
        }else msg='先點 A 堆或 B 堆比較，再確認拿走。✦ 代表湊成套裝。';
    }
    hint.textContent=msg;
}
function inspectCard(i){
    const k=cards()[i];if(!k)return;
    hint.textContent=card(k).name+' '+signed(price(k))+'　'+card(k).tip;
}
function select(i){
    if(!cards()[i])return;
    if(phase()==='split'){
        if(selected.has(i))selected.delete(i);else selected.add(i);
        fill=0;paint();sound('Pick');
        if(selected.has(i))hint.textContent='已選 '+selected.size+' 件，點牌堆放入。'+card(cards()[i]).tip;
    }else if(phase()==='choose')pickSide(g.layout[i]);
    else inspectCard(i);
}
function remember(){history.push(g.layout.slice());if(history.length>50)history.shift();}
function assign(indices,side){
    if(phase()!=='split'||!indices.length)return;
    if(indices.some(i=>g.layout[i]!==side)){
        remember();
        for(const i of indices)move(g,i,side);
        book.record(g);sound(side===1?'Left':'Right');
    }
    selected.clear();
    fill=side&&g.layout.includes(0)&&!g.layout.includes(3-side)?3-side:0;
    paint();
}
function pickSide(side){
    if(phase()==='split'){
        if(selected.size)assign([...selected],side);
        else hint.textContent='先點上方寶物，再點 '+sideName(side)+' 放入。';
    }else if(phase()==='choose'){
        choice=side;paint();sound('Pick');
    }
}
function commit(){
    if(dialog.open||!g||phase()==='end'||primary.disabled||drag)return;
    if(phase()==='split'&&fill){
        assign(g.layout.flatMap((n,i)=>!n?[i]:[]),fill);return;
    }
    if(phase()==='split'){
        if(!submit(g))return;
    }else if(phase()==='choose'){
        if(!choice||!take(g,choice-1))return;
    }else if(!advance(g))return;
    resetInput();book.record(g);
    if(phase()==='end'){
        sound(outcome(g).margin>0||g.mode==='duo'?'Win':'Loss');report();return;
    }
    const reveal=phase()==='reveal';
    render(!reveal);
    if(reveal){
        const special=g.log.at(-1).gains.some(a=>a.combos.length);
        sound(special?'Combo':'Claim');fx.burst(special);
    }else{
        sound('Deal');
        if(isEnd())music?.phase('final');
        if(phase()==='choose'&&g.mode==='duo')handoff();
    }
}
function undo(clear=false){
    if(phase()!=='split')return;
    clearDrag();selected.clear();fill=0;
    if(clear){
        if(g.layout.some(Boolean)){remember();g.layout.fill(0);}
    }else if(history.length)g.layout=history.pop();
    book.record(g);paint();sound('Undo');
}
$('undo').onclick=()=>undo();
$('clear').onclick=()=>undo(true);
primary.onclick=commit;
for(const n of [1,2])$('pile'+n).onclick=()=>{if(!drag)pickSide(n);};
rack.addEventListener('click',e=>{
    const b=e.target.closest('.card');if(e.detail===0&&b&&!drag)select(+b.dataset.i);
});
rack.addEventListener('touchstart',e=>{if(e.target.closest('.card')&&e.cancelable)e.preventDefault();},{passive:false});
function dropTarget(e){return document.elementFromPoint(e.clientX,e.clientY)?.closest('#piles button');}
rack.onpointerdown=e=>{
    const b=e.target.closest('.card');
    if(e.button||!b||drag||dialog.open)return;
    drag={id:e.pointerId,index:+b.dataset.i,x:e.clientX,y:e.clientY,active:false};
    rack.setPointerCapture(e.pointerId);e.preventDefault();
};
rack.onpointermove=e=>{
    if(drag?.id!==e.pointerId||phase()!=='split')return;
    if(!drag.active&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<6)return;
    const ghost=$('ghost');
    if(!drag.active){
        drag.active=true;
        rack.children[drag.index].classList.add('dragging');
        ghost.replaceChildren(treasure(cards()[drag.index]));ghost.hidden=false;sound('Pick');
    }
    ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';
    const target=dropTarget(e);
    for(const el of piles.children)el.classList.toggle('over',el===target);
};
rack.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const {index,active}=drag,side=dropTarget(e)?.dataset.side;
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.card');
    clearDrag();
    if(active&&side)assign(selected.has(index)?[...selected]:[index],+side);
    else if(!active&&hit&&+hit.dataset.i===index)select(index);
};
rack.onlostpointercapture=rack.onpointercancel=e=>{if(drag?.id===e.pointerId)clearDrag();};
function ledgerContent(){
    const duo=node('div',null,'totals');
    for(const i of [0,1]){
        const hand=g.hands[i],t=tally(hand),col=node('div'),icons=node('div',null,'collection');
        col.append(node('h3',names(i)+'　'+t.total+' 分'));
        if(!hand)icons.append('尚未分寶');
        for(const k of keys){
            const n=t.counts[k];if(!n)continue;
            const entry=node('span');entry.append(treasure(k),'×'+n);entry.title=card(k).name;
            icons.append(entry);
        }
        col.append(icons,node('small','牌面 '+t.base+'　加成 +'+t.bonus));
        t.groups.forEach((v,j)=>{if(v)col.append(node('p',sets[j].name+' ×'+v+'　+'+(v*sets[j].bonus),'good'));});
        if(t.curse)col.append(node('p','未解咒 '+t.curse+' 只（已扣分）','warn'));
        if(phase()!=='end'&&missing(hand).length)col.append(node('p','還缺 '+missing(hand).map(k=>card(k).name).join('、'),'note'));
        duo.append(col);
    }
    body.append(duo);
}
function ledger(from=close){
    open('ledger','收藏與紀錄','分寶帳本',from);
    ledgerContent();
    const before=['',''];
    g.log.forEach(({seat:i,pick,gains,won},j)=>{
        const row=node('div',null,'log');
        row.append(node('small','第 '+(j+1)+' 輪 · '+names(i)+'先選 '+sideName(pick+1)));
        won.forEach((s,n)=>{
            const items=node('div');items.append(names(n)+' ');
            for(const k of s)items.append(treasure(k));
            items.append(node('b',signed(gains[n].points)));
            row.append(items);
        });
        const alt=won.map((_,seat)=>gain(before[seat],won[1-seat]).points);
        const why=g.mode!=='duo'&&i===1?names(i)+'最看重「'+reason(g.rival,before[1],before[0],won[1],won[0],j===g.deals.length-1)+'」。':'';
        row.append(node('small',why+'若改選另一堆，'+names(0)+' '+signed(alt[0])+'、'+names(1)+' '+signed(alt[1])+'。','compare'));
        for(const seat of [0,1])before[seat]+=won[seat];
        body.append(row);
    });
    if(g.mode!=='duo')line(rivals[g.rival].title+' · '+rivals[g.rival].tell,'note');
    action('返回',from);
}
function standings(){
    const rows=ladder(g);
    const board=node('div',null,'ladder');
    for(const text of ['名次','參賽者','積分','分差','總分'])board.append(node('small',text));
    for(const entry of rows){
        const r=entry.i===0;
        for(const value of [entry.rank,r?'你':rivals[entry.rival].name,entry.points,signed(entry.diff),entry.total]){
            board.append(node('b',value,r?'good':''));
        }
    }
    body.append(board);
    return rows.find(r=>r.i===0);
}
function ranking(from=close){
    open('rank','第 '+(g.results.length+1)+' 場　·　隨機錦標賽','循環賽排名',from);
    standings();line('每場結算後更新。勝 3 分、和 1 分、負 0 分。同分依序比較分差和總分。','note');
    line('出賽順序　'+g.roster.map(i=>rivals[i].name).join(' → '));
    action('返回',from);
}
function report(){
    const {totals:[a,b],margin,stars:n}=outcome(g);
    const storyMode=g.mode==='story',cup=g.mode==='cup',over=finished(g);
    const result=!margin?'平分秋色':g.mode==='duo'?names(margin>0?0:1)+'勝出':margin>0?'寶藏到手':'惜敗一局';
    const champ=cup&&over&&ladder(g).find(r=>r.i===0).rank===1;
    open('report',titles[g.mode]+'　·　'+(storyMode?stage().name:cup?'第 '+(g.results.length+1)+' 場':'結算'),
        champ?'錦標賽冠軍':cup&&over?'錦標賽落幕':result,null);
    if(storyMode&&n>0)line(stars(n),'stars');
    line(names(0)+'　'+a+' ︰ '+b+'　'+names(1),'scoreline');
    if(storyMode){
        line(!n?'換個分法，贏過對手即可過關。':n===3?'領先 '+margin+' 分，三星達成！':'領先 '+margin+' 分。再多 '+((n===1?4:8)-margin)+' 分可多得一星。','note');
        if(g.id===stages.length-1&&n)line('六章全破！累計 '+book.total+' / 90 星。','highlight');
    }
    if(cup){
        const row=standings();
        line((over?'最終排名':'目前排名')+'第 '+row.rank+' 名　·　積分 '+row.points+(over?'':'　·　下一位 '+rivals[g.roster[g.results.length+1]].name),'highlight');
    }else ledgerContent();
    warning();
    if(storyMode){
        if(n&&g.id<stages.length-1)action('下一桌',()=>begin(start('story',{id:g.id+1})),'gold wide');
        action('再戰一局',()=>begin(start('story',{id:g.id})),n?'':'gold wide');
        action('戰役地圖',map);
    }else if(cup){
        if(!over)action('下一場',()=>{if(nextMatch(g))begin(g);},'gold wide');
        else action('重新抽籤',()=>modeMenu('cup'),'gold wide');
    }else{
        action('再來一局 · 交換先手',()=>begin(start('duo',{length:g.length,first:1-g.first,seed:seed()})),'gold wide');
    }
    action('分寶帳本',()=>ledger(report));action('主畫面',home);
}
function help(){
    open('help','DRAGON’S SHARE','分寶規則');
    for(const [n,c] of [
        ['分寶','每輪一人把所有牌分成 A、B 兩堆，每堆至少一件。點選一張或多張再點牌堆，也能直接拖入。確認前可改分或復原。'],
        ['先選','另一人先挑一堆，剩下的歸分寶者。下一輪角色互換。牌堆下方是兩人各自拿到它能增加的分數，✦ 表示湊套。'],
        ['湊套','不同輪拿的寶物可以配對。例如龍蛋和火焰寶石額外加 10 分。詛咒寶箱扣 6 分，配聖水再加 15 分。末輪新發的月晶牌面翻倍。'],
        ['勝負','最後總分高者獲勝。戰役領先 1／4／8 分得一／二／三星，勝出開放下一桌。所有模式皆能免費重玩。'],
        ['鍵盤','按 1 到 6 選牌，A 或 B 指定牌堆，空白鍵在牌桌空白處確認，Z 復原，P 或 Esc 暫停。Tab 可移動焦點，Enter 操作按鈕。']
    ]){const p=node('p');p.append(node('b',n+'　'),c);body.append(p);}
    if(g?.mode==='story')line(stage().tip,'highlight');
    action('寶物圖鑑',()=>guide(help));action('知道了',close,'gold');
}
function guide(from=close){
    open('guide','12 件寶物　·　6 種套裝','寶物圖鑑',from);
    line('同一局可跨輪配對。每件只用一次，同種套裝可以重複計分。','note');
    const list=node('div',null,'codex');
    for(const k of keys){
        const row=node('div'),label=node('span'),item=card(k);
        label.append(node('b',item.name+'　'+signed(item.value)),node('small',item.tip));
        row.append(treasure(k),label);list.append(row);
    }
    body.append(list);action('返回',from);
}
function pause(){
    if(!g||phase()==='end'||dialog.open)return;
    open('pause',titles[g.mode],'暫停分寶');
    line('第 '+(round()+1)+' / '+g.deals.length+' 輪　·　此局已保留');
    warning();
    action('繼續',close,'gold wide');
    if(g.mode==='story')action('重新挑戰',()=>overwrite(()=>begin(start('story',{id:g.id})),()=>{close();pause();}));
    if(g.mode==='cup')action('查看排名',()=>ranking(()=>{close();pause();}));
    action('主畫面',home);
}
function mixUI(){
    const off=!music||$('bgm').getAttribute('aria-pressed')==='false'||$('gain').value==='0'||$('track').textContent.includes('無法');
    if(off&&listen){listen=false;music?.pause();}
    $('listen').disabled=off;$('listen').textContent=listen?'停止試聽':'試聽';
    $('listen').setAttribute('aria-pressed',String(listen));
    $('sfx').textContent=audio&&!audio.isMuted()?'音效開':'音效關';
    if(!music)$('track').textContent='瀏覽器無法載入配樂';
    else if(!$('track').textContent.includes('無法'))$('track').textContent=score.profile(track()).label;
}
function audioMenu(){
    const done=()=>{close();if(g)music?.start(track(),isEnd()?'final':0);};
    open('audio','酒館樂手','聲音設定',done);
    mixUI();action('完成',done,'gold');
}
$('bgm').disabled=$('gain').disabled=!music;$('sfx').disabled=!audio;
for(const key of ['sfx','bgm'])$(key).addEventListener('click',mixUI);
$('gain').addEventListener('input',mixUI);
$('listen').onclick=()=>{listen=!listen;if(listen)music?.start(track());else music?.pause();mixUI();};
$('story').onclick=()=>story(book.data.runs.story?.opts.id??book.next);
$('map').onclick=map;
for(const mode of ['cup','duo'])$(mode).onclick=()=>modeMenu(mode);
for(const n of all('.book'))n.onclick=()=>guide();
for(const n of all('.help'))n.onclick=help;
for(const n of all('.audio'))n.onclick=audioMenu;
for(const id of ['p0','p1','ledger'])$(id).onclick=()=>ledger();
$('location').onclick=()=>g.mode==='cup'?ranking():help();
$('home').onclick=home;$('pause').onclick=pause;
$('close').onclick=()=>back?.();
dialog.oncancel=e=>{e.preventDefault();back?.();};
window.addEventListener('keydown',e=>{
    if(!g||dialog.open||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Escape'||e.code==='KeyP'){
        e.preventDefault();
        if(e.code==='Escape'&&(drag||selected.size||choice)){
            clearDrag();selected.clear();choice=0;paint();
        }else pause();
        return;
    }
    if(drag)return;
    if(/^Digit[1-6]$/.test(e.code))select(Number(e.code.at(-1))-1);
    if(e.code==='KeyA'||e.code==='KeyB')pickSide(e.code==='KeyA'?1:2);
    if(e.code==='KeyZ')undo();
    if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();commit();}
});
function sleep(){
    if(listen){listen=false;music?.pause();mixUI();}
    if(g&&!dialog.open)pause();
}
window.addEventListener('blur',sleep);
document.addEventListener('visibilitychange',()=>{if(document.hidden)sleep();});
home();
