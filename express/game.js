import { Run, HZ, forecast, routes } from './engine.js';
import { contracts, objectives, assess, ports, region, PER_PORT, skill, GOLD_BONUS } from './contracts.js';
import { mount } from './renderer.js';
import { Logbook } from './storage.js';
import { RelayLeg, timetable, MAX_HP, MULTIPLIER } from './relay.js';
import { alignment, guides } from './feedback.js';
import { soundtrack } from './soundtrack.js';

const $=id=>document.getElementById(id);
const text=(id,value)=>{ if($(id).textContent!==String(value)) $(id).textContent=value; };
const icon=(id,key)=>$(id).querySelector('use').setAttribute('href','#i-'+key);
const count=n=>String(n).padStart(2,'0');
const points=n=>String(n).padStart(6,'0');
const element=(tag,copy,cls)=>{
    const el=document.createElement(tag);
    if(copy)el.textContent=copy;
    if(cls)el.className=cls;
    return el;
};
const canvas=$('rail'),menu=$('menu'),action=$('action');
const draw=mount(canvas),logbook=new Logbook();
const still=matchMedia('(prefers-reduced-motion: reduce)');
const sound=globalThis.CashArcadeAudio?.create({
    toggleButton:$('sound'),storageKey:'casharcade-express-sound-muted',outputLevel:.36,musicMix:true,
});
const radio=soundtrack($,sound);
const play=type=>sound?.play(type);
let train=new Run(logbook.night?logbook.shift:logbook.selected,logbook.night);
let last=performance.now(), previousPaint=0, dirty=true;
let mode='',returnMode='';
let response=null,backgrounded=false,original=null;
let relayReport=null;
const badge=stars=>stars.map(s=>s?'★':'☆').join('');
const best=()=>train.relay?logbook.relay:train.night?logbook.shifts[train.id]:logbook.records[train.id];
const lineNumber=index=>count(index+1);
const priorityList=route=>route.priority.join('、');
const lineLabel=()=>(train.trial?'試跑 ':train.night?ports[region(train.id)].name+' ':'LINE ')+lineNumber(train.id)+'  /  '+train.route.name;
const loads=d=>[d.moving?'移動月台':'',d.magnetic?'磁力軌道':'',d.glass?'易碎貨':''].filter(Boolean).join(' · ')||'標準貨物';
function select(id,go=false,night=train.night,trial=false) {
    if(!trial && !logbook.select(id,night))return;
    original=null;
    load(new Run(id,night,trial),go);
}
const retry=()=>select(train.id,true,train.night,train.trial);
function practice(index) {
    const source=original??train;
    const trial=source.drill(index);
    if(!trial)return;
    original=source;
    load(trial,false);
}
function returnToReport() {
    load(original,false);
    original=null;
    result();
}
function load(run,go) {
    close();
    relayReport=null;
    if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
    radio.pause();
    train=run;
    backgrounded=false;
    response=null;
    setup();
    if(go)depart();
}
function setup() {
    const {route,night,practice,index}=train;
    radio.select(train);
    text('location',train.relay?ports[train.plan.port].name:route.name);
    text('line',train.relay?'∞':lineNumber(train.id));
    text('mission',train.relay?'第 '+(train.previous.legs+1)+' 站 · '+(train.express?'快遞 ×'+MULTIPLIER:'整備班'):
        practice?'單節練習 · 不計分':night?(train.trial?'試跑 · ':'')+'送達 '+route.goal+' 節含急件':'目標送達 '+route.goal+' 節');
    $('health').hidden=!train.relay;
    $('cab').classList.toggle('relay',!!train.relay);
    text('relay-name',logbook.stop?'接續挑戰':'無盡接力');
    $('cab').dataset.port=night?region(train.id):0;
    $('rail').setAttribute('aria-label','列車'+(route.reverse?'逆':'')+'順時針繞行。看車尾的虛線，對準發光月台後點一下。');
    text('notice',logbook.message);
    text('ticket-name',practice?'返回結算':night?'合約目標':'夜班合約');
    icon('ticket',practice?'back':'ticket');
    $('slots').replaceChildren(...route.stops.map((_,i)=>{
        const slot=element('i');
        if(route.priority?.includes(i+1))slot.dataset.priority='true';
        if(practice && i!==index)slot.hidden=true;
        return slot;
    }));
    $('pause').disabled=true;
    dirty=true;
    refresh(performance.now());
}
function depart() {
    if(!train.start())return;
    if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
    last=performance.now();
    $('pause').disabled=false;
    radio.start(train);
    dispatch();
    refresh(last);
}
function close() {
    radio.stopPreview();
    if(menu.open)menu.close();
    mode='';
    last=performance.now();
    dirty=true;
}
function resume() {
    close();
    if(backgrounded && train.state==='paused') {pause();return;}
    if(train.state==='paused') {
        train.resume();
        play('resume');
        radio.resume();
    }
    if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
}
function back() {
    if(mode==='result' || mode==='stop')return;
    if(returnMode==='result'){result();return;}
    if(returnMode==='pause'){pause();return;}
    resume();
}
function show(kind,title,subtitle,copy,glyph,choices) {
    if(train.state==='running') {
        advance(performance.now());
        if(train.state==='done')return;
        train.pause();
    }
    radio.pause();
    // Switching ports redraws the same sheet. Keep its original return page.
    if(kind!==mode)returnMode=mode;
    mode=kind;
    text('heading',title);text('tag',subtitle);text('copy',copy);
    icon('emblem',glyph);
    $('close').hidden=kind==='result'||kind==='pause'||kind==='stop';
    $('mix').hidden=kind!=='music';
    $('extra').replaceChildren();
    $('review').replaceChildren();
    $('choices').replaceChildren();
    for(const [name,fn] of choices.filter(Boolean)) {
        const b=element('button',name);
        if(!$('choices').childElementCount)b.className='primary';
        b.onclick=fn;
        $('choices').append(b);
    }
    if(!menu.open)menu.showModal();
    menu.scrollTop=0;
    ($('choices').firstChild??$('close')).focus({preventScroll:true});
    dirty=true;
}
function pause() {
    if(train.state==='done' || train.state==='ready')return;
    backgrounded=false;
    play('pause');
    if(train.relay) {
        show('pause','接力暫停',lineLabel(),$('mission').textContent+'。◆ 第 '+priorityList(train.route)+' 節失手各扣 2 格。','pause',[
            ['繼續行駛',resume],['從頭挑戰',()=>beginRelay()],['換路線',routeList],
        ]);
        if(mode==='pause') {
            relayStats([['耐久',train.hp+'/'+MAX_HP],['連擊',train.combo],['已過站',train.previous.legs],['總分',train.score]]);
            $('extra').append(element('p','重新挑戰或換線會結束本局。','port-tip'));
        }
        returnMode='';
        return;
    }
    const copy=train.night && !train.practice?'計時已暫停。◆ 急件為第 '+priorityList(train.route)+' 節。':'列車和已甩出的貨車都停在原位。';
    show('pause','運行暫停',lineLabel(),copy,'pause',train.practice?[
            ['繼續練習',resume],['重練這節',()=>practice(train.index)],['返回結算',returnToReport],
        ]:[
            ['繼續行駛',resume],['重新發車',retry],['換路線',routeList],
        ]);
    if(mode==='pause' && train.night && !train.practice)showGoals();
    returnMode='';
}
function routeList() {
    listLines(train.night,undefined,!!train.relay || !!relayReport);
}
function listLines(night,port=region(train.night&&!train.relay?train.id:logbook.unlocked),relayTab=false) {
    const saved=logbook.stop;
    const choices=relayTab?[saved?['回到靠站點',()=>layover()]:['從星港出發',()=>beginRelay()]]:[];
    show('routes',relayTab?'無盡接力':'選擇路線','MIDNIGHT EXPRESS','',relayTab?'loop':'map',choices);
    if(mode!=='routes')return;
    const change=(isNight,district,focus,relay=false)=>{
        listLines(isNight,district,relay);
        $('extra').querySelector(focus).focus({preventScroll:true});
    };
    const tabs=element('div','','tabs');
    for(const [i,label] of ['自由路線','夜班合約','無盡接力'].entries()) {
        const tab=element('button',label);
        tab.setAttribute('aria-pressed',String(i===(relayTab?2:Number(night))));
        tab.onclick=()=>change(i===1,port,'.tabs [aria-pressed=true]',i===2);
        tabs.append(tab);
    }
    $('extra').append(tabs);
    if(relayTab){relayIntro(saved);return;}
    text('copy',night?'★ '+logbook.earned+' / '+contracts.length*3+'　通關解鎖下一份，試跑不存成績。':'不限時，五條路線都能直接試玩。換線會重新發車。');
    if(night){
        const map=element('div','','ports');
        map.setAttribute('role','group');
        map.setAttribute('aria-label','選擇港區');
        ports.forEach(({name},i)=>{
            const start=i*PER_PORT;
            const earned=logbook.shifts.slice(start,start+PER_PORT).reduce((n,r)=>n+r.stars.filter(Boolean).length,0);
            const b=element('button');
            b.dataset.port=i;
            b.setAttribute('aria-pressed',String(port===i));
            b.append(element('span',name),element('small',start>logbook.unlocked?'試跑':'★ '+earned+' / '+3*PER_PORT));
            b.onclick=()=>change(true,i,'.ports [aria-pressed=true]');
            map.append(b);
        });
        $('extra').append(map,element('p',ports[port].tip,'port-tip'));
    }
    const list=element('div','','route-list');
    (night?contracts:routes).forEach((route,id)=>{
        if(night && region(id)!==port)return;
        const b=element('button'),r=night?logbook.shifts[id]:logbook.records[id];
        const info=element('div');
        const locked=night && id>logbook.unlocked;
        if(locked)b.className='trial';
        const note=night?route.limit+' 秒 · '+route.subtitle:route.subtitle+' · '+route.goal+' / '+route.stops.length+' 節';
        info.append(element('b',lineNumber(id)+'　'+route.name),element('small',note));
        const stars=night?badge(r.stars):'★'.repeat(r.stars)+'☆'.repeat(3-r.stars);
        b.append(info,element('strong',locked?'試跑 ›':stars));
        b.setAttribute('aria-current',String(!train.relay && train.night===night && train.id===id));
        b.onclick=()=>select(id,false,night,locked);
        list.append(b);
    });
    $('extra').append(list);
}
function beginRelay(stop,express=false) {
    const next=new RelayLeg(stop,express);
    logbook.clearStop();
    original=null;
    load(next,true);
}
function relayStats(values) {
    const row=element('div','','report relay-stats');
    for(const [label,value] of values) {
        const cell=element('span',label);
        cell.append(element('b',String(value)));
        row.append(cell);
    }
    $('extra').append(row);
}
function relayLine(plan) {
    const line=element('ol','','relay-line');
    line.setAttribute('aria-label','第 '+plan.lap+' 圈');
    ports.forEach(({name},i)=>{
        const stop=element('li',name.slice(0,2),i<plan.port?'visited':'');
        if(i===plan.port)stop.setAttribute('aria-current','step');
        line.append(stop);
    });
    $('extra').append(line);
}
function relayIntro(saved) {
    const plan=timetable(saved?.legs??0);
    text('copy',saved?'已停靠 '+saved.legs+' 站，下一站是'+ports[plan.port].name+'。':
        train.relay && train.state==='paused'?'重新出發會放棄目前這局。':'六區一圈，跨站累積連擊，挑戰最高總分。');
    relayLine(plan);
    const rules=element('div','','rules');
    for(const [title,desc] of [
        ['耐久 '+MAX_HP+' 格','失手或逾時未甩，每節扣 1 格，◆ 急件扣 2 格。耐久歸零就收班。'],
        ['靠站選班','停靠時自動存檔。選整備補 1 格，或選快遞少 3 秒、得分 ×'+MULTIPLIER+'。'],
    ]) {
        const row=element('p',desc);
        row.prepend(element('b',title));
        rules.append(row);
    }
    $('extra').append(rules);
    const r=saved??logbook.relay;
    relayStats(saved?[['已過站',r.legs],['耐久',r.hp+'/'+MAX_HP],['連擊',r.combo],['本局總分',r.score]]:
        [['最遠站數',r.legs],['最多送達',r.hits],['最長連擊',r.longest],['最高總分',r.score]]);
}
function layover(arrival='') {
    const stop=logbook.stop;
    const plan=timetable(stop.legs);
    const port=ports[plan.port];
    const title=plan.port===0?'第 '+(plan.lap-1)+' 圈完成':'已停靠 '+stop.legs+' 站';
    const mark=plan.port===0?'累計 '+stop.legs+' 站':'第 '+plan.lap+' 圈';
    show('stop',title,'無盡接力   /   '+mark,arrival||'已回到上次的靠站點。選好班次就發車。','loop',[
        ['整備',()=>beginRelay(stop)],['限時快遞',()=>beginRelay(stop,true)],
        ['稍後續跑',()=>select(logbook.night?logbook.shift:logbook.selected,false,logbook.night)],
        ['收班結算',()=>{
            logbook.clearStop();
            relayReport={totals:stop,reason:'列車安全停靠，這趟接力已收班。'};
            result();
        }],
    ]);
    returnMode='';
    relayStats([['耐久',stop.hp+'/'+MAX_HP],['連擊',stop.combo],['送達',stop.hits],['總分',stop.score]]);
    relayLine(plan);
    const next=element('div','','onward');
    next.append(element('b','下一站　'+port.name+' · '+plan.route.name),
        element('p',plan.route.subtitle+'，共 '+plan.route.loads.length+' 節。'));
    $('extra').append(next);
    const buttons=$('choices').children;
    for(const [i,title,note,glyph] of [
        [0,'整備班',plan.standard+' 秒 · '+(stop.hp<MAX_HP?'耐久 +1':'耐久已滿'),'fix'],
        [1,'限時快遞',plan.express+' 秒 · 得分 ×'+MULTIPLIER,'bolt'],
    ]){
        const b=buttons[i],symbol=$('emblem').firstElementChild.cloneNode(true);
        symbol.querySelector('use').setAttribute('href','#i-'+glyph);
        const label=element('b',title);
        label.prepend(symbol);
        b.className='fare';
        b.replaceChildren(label,element('small',note));
    }
    if(logbook.message)$('extra').append(element('p',logbook.message,'banked'));
}
function relayEnd() {
    const {totals:r,reason}=relayReport;
    const record=logbook.relay;
    show('result',r.hp?'接力收班':'列車停駛','無盡接力   /   完成 '+r.legs+' 站',reason,r.hp?'cup':'loop',[
        ['再來一次',()=>beginRelay()],['選擇路線',routeList],
    ]);
    returnMode='';
    const board=element('div','','relay-final');
    board.append(element('small','本局總分'),element('b',String(r.score)),
        element('span',r.score && r.score===record.score?'★ 個人最高分':'最高分 '+record.score));
    $('extra').append(board);
    relayStats([['送達',r.hits],['正中',r.perfects],['金站',r.goldHits],['最長連擊',r.longest]]);
    $('extra').append(element('p','最遠 '+record.legs+' 站　·　最長連擊 '+record.longest+' 節','port-tip'));
    if(logbook.message)$('extra').append(element('p',logbook.message,'banked'));
}
function showGoals(earned=best().stars) {
    const list=element('ul','','goals');
    objectives(train.route).forEach((goal,i)=>{
        const item=element('li',goal);
        item.prepend(element('b',earned[i]?'★':'☆'));
        list.append(item);
    });
    $('extra').append(list);
}
function ticket() {
    if(train.practice){returnToReport();return;}
    if(!train.night){listLines(true);return;}
    const {route}=train;
    const record=best();
    const previous=train.trial?'試跑不存星星與分數。':record.fastest?'最快 '+(record.fastest/HZ).toFixed(2)+' 秒 · 最高 '+record.score+' 分':'通關後，星星可分次補齊。';
    show('ticket',route.name,ports[region(train.id)].name+'  /  '+lineNumber(train.id),'◆ 第 '+priorityList(route)+' 節必須送達。'+previous,'ticket',[
        ['發車',()=>{close();depart();}],['選擇路線',()=>{routeList();returnMode='';}],
    ]);
    showGoals();
    $('extra').append(element('p',ports[region(train.id)].tip,'port-tip'));
}
function help() {
    show('help','如何甩掛','FIELD GUIDE','','help',[['知道了',back]]);
    if(mode!=='help')return;
    const tabs=element('div','','tabs');
    const instructions=element('ol','','guide');
    for(const [name,lines] of guides) {
        const tab=element('button',name);
        tab.onclick=()=>{
            for(const b of tabs.children)b.setAttribute('aria-pressed',String(b===tab));
            instructions.replaceChildren(...lines.map(line=>element('li',line)));
        };
        tabs.append(tab);
    }
    $('extra').append(tabs,instructions);
    tabs.firstChild.onclick();
}
function result() {
    if(relayReport){relayEnd();return;}
    const {id,route,total,hits,perfects,longest,score:sum,medals,passed}=train;
    if(train.practice) {
        const event=train.results[0];
        const tip=event.perfect?'已抓到正中的時機。':event.hit?'送達！再試著對準中心。':correction(event);
        show('result',verbs[event.reason],'單節練習  /  第 '+train.index+' 節',tip+' 練習不會改變原成績。','aim',[
            ['再練一次',()=>practice(train.index-1)],['返回結算',returnToReport],
        ]);
        returnMode='';
        return;
    }
    if(train.night){shiftResult();return;}
    const lastLine=id===routes.length-1;
    const next=passed&&!lastLine;
    const summary=passed ? (medals===3?'每一節都正中月台！':medals===2?'全數送達！下一班挑戰全部正中。':'這班貨已達標，下一班試試全數送達。') :
        '還差 '+(route.goal-hits)+' 節。看車尾的落點，錯過就等下一圈。';
    const last=train.results.at(-1);
    const feedback=last.hit?'':'最後一節'+verbs[last.reason]+'。';
    show('result',passed?medals===3?'完美送達':'貨運達標':'再試一班','LINE '+count(id+1)+'  /  '+route.name,feedback+summary,'cup',[
        next&&['下一條路線',()=>select(id+1)],
        ['再來一次',()=>select(id,true)],['選擇路線',routeList],
    ]);
    returnMode='';
    const stars=element('div','★'.repeat(medals),'stars');
    stars.append(element('i','☆'.repeat(3-medals)));
    const report=element('div','','report');
    for(const [name,val] of [['送達',hits+'/'+total],['正中',perfects],['最長連擊',longest],['得分',sum]]){
        const item=element('span',name);
        item.append(element('b',String(val)));
        report.append(item);
    }
    $('extra').append(stars,report);
    manifest();
}
function correction(event) {
    if(!event)return '時間到了，試著早一圈出手。';
    if(event.blocked)return '抵站時閘門關閉，等落點變綠再甩。';
    if(event.perfect)return '正中月台。';
    const tip=event.error<0?'下次晚一點甩。':'下次早一點甩。';
    return (event.hit?'已送達，':event.broken?'貨物破損，':'')+tip;
}
function manifest() {
    const {results,route,total}=train;
    const slip=element('div','','slip');
    const row=element('div','','cargo-row');
    const first=results.findIndex(event=>!event.hit);
    const tip=first>=0?'第 '+(first+1)+' 節'+(results[first].blocked?'碰到閘門':results[first].error<0?'太早':'太晚')+'，':'';
    slip.append(element('p',tip+'點貨件重練 · 左早右晚'));
    for(let i=0;i<total;i++){
        const event=results[i],priority=route.priority?.includes(i+1);
        const label=!event?'未甩':event.bonus?'金站':{perfect:'正中',hit:'送達',closed:'關閘',broken:'破損',early:'太早',late:'太晚'}[event.reason];
        const b=element('button',null,event?.bonus?'gold':event?.perfect?'perfect':event?.hit?'hit':'miss');
        b.append(element('b',(priority?'◆':'')+(i+1)),element('small',label));
        let detail=label;
        if(event){
            const mark=alignment(event),meter=element('i','','offset');
            meter.style.setProperty('--offset',mark.offset);
            meter.style.setProperty('--center',mark.center);
            b.append(meter);
            if(!event.blocked && mark.label!==label)detail+='，'+mark.label;
            b.title=detail+'　'+correction(event);
        }
        b.setAttribute('aria-label','練習第 '+(i+1)+' 節'+(priority?'急件':'')+'，'+detail);
        b.disabled=i>results.length;
        b.onclick=()=>practice(i);
        row.append(b);
    }
    slip.append(row);
    $('review').append(slip);
}
function shiftResult() {
    const {id,route,total,passed,hits,score,sentAt,perfects,longest,trial,goldHits}=train;
    const {stars,pending,shortage,missing}=assess(train);
    const next=passed && !trial && id<contracts.length-1;
    const cross=next && region(id+1)!==region(id);
    const title=passed?trial?'試跑成功':next?'合約完成':'夜班全線完成':pending?'收班時間到':'合約未達標';
    const copy=passed?trial?'依序完成前面的合約，就能正式接單。':cross?'下一站，'+ports[region(id+1)].name+'！':
        next?'可接下一份合約，也能重跑補星。':'六區全數完成，累計 '+logbook.earned+' / '+contracts.length*3+' 星。':
        pending?'還有 '+pending+' 節未甩出。可先練習下一節。':
        missing.length?'漏送第 '+missing.join('、')+' 節急件。':'還差 '+shortage+' 節送達。';
    show('result',title,lineLabel(),copy,passed?'cup':'clock',[
        next&&['下一份合約',()=>select(id+1)],
        trial&&['回到正式合約',()=>select(logbook.unlocked)],
        ['再來一次',retry],['選擇路線',routeList],
    ]);
    returnMode='';
    const row=element('div','','report');
    for(const [label,value] of [
        ['送達',hits+'/'+total], [skill(route)[0],route.treasures?goldHits:route.combo?longest:perfects],
        ['甩完秒數',sentAt===null?'—':sentAt.toFixed(2)],['得分',score],
    ]) {
        const cell=element('span',label);
        cell.append(element('b',String(value)));
        row.append(cell);
    }
    $('extra').append(row);
    showGoals(stars);
    $('extra').append(element('p',trial?'本次為試跑，不存紀錄':'本關累計　'+badge(best().stars),'banked'));
    manifest();
}
function dispatch() {
    for (const e of train.drain()) {
        radio.cue(e,train);
        if(e.type==='release')response=null;
        if(e.type==='arrive')response=e;
        if(e.type==='finish') {
            if(!train.practice)logbook.finish(train);
            text('notice',logbook.message);
            $('pause').disabled=true;
            if(train.relay) {
                if(train.passed) {
                    const missed=train.index-train.hits;
                    const note=train.expired?'逾時 '+train.expired+' 節':missed?'失手 '+missed+' 節':'全數送達';
                    const sum=train.score-train.previous.score;
                    layover(train.route.name+' · '+note+'　+'+sum+' 分');
                    continue;
                }
                const last=train.results.at(-1);
                const cargo='第 '+train.index+' 節'+(last?.dock.priority?'急件':'貨車');
                const why=train.expired?'還有 '+train.expired+' 節未甩出':
                    cargo+(last.blocked?'撞上關閉的閘門':last.broken?'破損':last.error<0?'甩得太早':'甩得太晚');
                relayReport={totals:train.totals,reason:ports[train.plan.port].name+' · '+why+'，耐久耗盡。'};
            }
            result();
        }
    }
}
function advance(now) {
    const dt=(now-last)/1000;
    last=now;
    if(train.state!=='running'||menu.open||dt<=0)return;
    train.advance(dt);
    dispatch();
    radio.tick(train);
    dirty=true;
}
function input(){
    if(menu.open)return;
    if(train.state==='ready') {depart();return;}
    advance(performance.now());
    if(train.release()) {
        dispatch();
        refresh(last);
    }
}
const verbs={perfect:'正中靶心',hit:'順利送達',broken:'貨物破損',early:'太早甩了',late:'太晚甩了',closed:'閘門關閉'};
function prompt(aim) {
    const {index,total,route,flight,state,results,night,practice}=train;
    const dock=train.dock;
    const order=(dock?.priority?'◆ 急件 ':'第 ')+(index+1)+' / '+total+(dock?.priority?'':' 節');
    const extra=GOLD_BONUS*(train.express?MULTIPLIER:1);
    const hint=dock?.gate!==undefined?'看抵站閘燈，落點變綠再甩。':dock?.bonus?'金站多 '+extra+' 分，兩站都能送急件。':
        dock?.glass?'易碎貨要對準月台中央的軟墊。':dock?.moving?'白色虛線是月台即將抵達的位置。':
        dock?.magnetic?'進入紫色磁軌，落點會往月台靠攏。':'虛線落點變綠時，點一下甩出車尾。';
    if(state==='ready') {
        if(practice) {
            const previous=original.results[index];
            return ['ready','單節練習','第 '+(index+1)+' 節',previous?verbs[previous.reason]:'尚未甩出',
                '練習不計分',previous?correction(previous):hint];
        }
        if(night)return ['ready',train.trial?'試跑不存檔':ports[region(train.id)].name,route.name,route.limit+' 秒內甩完','◆ 急件在第 '+priorityList(route)+' 節',route.subtitle+'。'];
        return ['ready','準備發車',route.name,'共 '+total+' 節',route.subtitle,hint];
    }
    if(state==='done')return ['ready','本班結束',train.relay?(train.passed?'安全停靠':'列車停駛'):train.passed?'運送達標':'未達目標',train.score+' 分','本班完成','查看結算或再試一次。'];
    if(flight)return ['air',order,'滑行中',train.combo?'連中 '+train.combo+' 節':'等待進站','車廂已脫離',practice?'即將結束單節練習。':index+1===total?'最後一節即將抵達月台。':'車尾往前移了，留意下一個落點。'];
    if(aim.blocked)return ['miss','抵站時','閘門關閉',order,'先別甩','預測落點變綠再甩。'];
    if(aim.hit){
        const target=aim.bonus?'★ 金站 +'+extra:aim.perfect?'對準中心':'進入範圍';
        const tip=dock.bonus&&!aim.bonus?'普通站可收貨，金站另加 '+extra+' 分。':dock.priority?'◆ 這節是急件，務必準時送達。':'點鐵道或按空白鍵，送出金色車尾。';
        return ['good',target,'現在甩',order,aim.bonus?'金色月台！':'現在點一下！',tip];
    }
    if(response && train.ticks-response.tick<.6*HZ) {
        const r=response;
        if(train.relay&&!r.hit)return ['miss','第 '+results.length+' 節',verbs[r.reason],'耐久 −'+(r.dock.priority?2:1),'連擊中斷',correction(r)];
        return [r.hit?'delivered':'miss','第 '+results.length+' 節',r.bonus?'金站送達':verbs[r.reason],r.hit?'+'+r.points+' 分':'連擊中斷',r.hit?'連中 '+train.combo+' 節':'下一節再試',hint];
    }
    const missed=aim.error>0 && (!dock.bonus || aim.alternate===(dock.gold>0));
    const timed=night&&!practice;
    const clue=missed?(timed?'留意時間':'等下一圈'):'準備甩掛';
    const tip=missed?(timed?'時間足夠再等下一圈。':'下一圈還能甩掛，不會扣分。'):hint;
    return ['wait',order,clue,train.combo?'連中 '+train.combo+' 節':'看金色車尾',dock.priority?(train.relay?'◆ 失手扣 2 格':'◆ 這節必須送達'):missed?'錯過了？別急':'看準落點',tip];
}
function refresh(now) {
    const {index,total,flight,score:sum,results,state,route,night,practice}=train;
    const aim=flight?null:forecast(train);
    const [tone,signal,call,detail,order,tip]=prompt(aim);
    if($('cab').dataset.tone!==tone)$('cab').dataset.tone=tone;
    text('call',call);text('signal',signal);text('detail',detail);
    text('order',order);text('tip',tip);
    text('delivered',train.hits+' / '+(practice?1:total));
    text('score',points(sum));
    text('best',points(best().score));
    if(train.relay && $('health').getAttribute('aria-valuenow')!==String(train.hp)) {
        $('health').setAttribute('aria-valuenow',train.hp);
        $('health').querySelectorAll('i').forEach((cell,i)=>cell.classList.toggle('spent',i>=train.hp));
    }
    const dock=train.dock;
    const status=[];
    if(route.reverse)status.push('↺ 逆向');
    if(train.boost>0)status.push('加速');
    if(dock?.gate!==undefined)status.push((aim?.dock.open??flight?.gateOpen)?'開閘':'關閘');
    text('gold-count',route.treasures&&!practice?'★ '+train.goldHits+(train.relay?'':'/'+route.treasures):'');
    text('conditions',status.join('  '));
    $('conditions').classList.toggle('closed',aim?.blocked===true);
    $('wind').hidden=!dock?.wind;
    if(dock?.wind)text('wind',dock.wind>0?'海風 →':'← 海風');
    const label=dock?loads(dock):'本班結束';
    if($('load').dataset.kind!==label){
        $('load').dataset.kind=label;
        $('load').replaceChildren(...label.split(' · ').map(name=>element('span',name)));
    }
    text('velocity',Math.round(train.speed*.5));
    for(let i=0;i<total;i++) {
        const r=practice?(i===index-1?results[0]:null):results[i];
        const type=r?(r.perfect?'perfect':r.hit?'hit':'miss'):i===index && state!=='done'?'next':'';
        const el=$('slots').children[i];
        if(el.className!==type)el.className=type;
    }
    const ready=state==='ready';
    $('ticket').hidden=!ready;
    $('relay').hidden=!ready || practice || !!train.relay;
    $('timer').hidden=ready || !night || practice || state==='done';
    if(!$('timer').hidden) {
        const remain=train.remaining;
        text('seconds',train.sentAt!==null?'已甩完':(Math.ceil(remain*10)/10).toFixed(1)+' s');
        $('timer').classList.toggle('urgent',remain<=5 && train.sentAt===null);
    }
    const verb=ready?'發車':flight?'滑行中':'甩掛';
    if($('verb').textContent!==verb){
        text('verb',verb);
        icon('action',ready?'next':flight?'train':'bolt');
    }
    action.disabled=!!flight || state==='done';
    draw(train,aim,state==='ready'?now/1000:train.time,still.matches);
    previousPaint=now;dirty=false;
}
function loop() {
    const now=performance.now();
    advance(now);
    if(dirty || (!still.matches && !menu.open && train.state==='ready' && now-previousPaint>=50))refresh(now);
    requestAnimationFrame(loop);
}
function lost(){
    radio.stopPreview();
    if(menu.open && train.state==='paused' && mode!=='pause')backgrounded=true;
    if(!menu.open && train.state==='running')pause();
}
async function fullscreen() {
    try {
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch {text('notice','目前的瀏覽器不支援全螢幕。');}
}
function key(e) {
    if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
    const key=e.code;
    if(menu.open){
        if(mode==='pause' && key==='KeyP' && !e.repeat)resume();
        return;
    }
    if(key==='KeyF'){if(!e.repeat)fullscreen();return;}
    if(key==='KeyP'||key==='Escape'){if(!e.repeat)pause();return;}
    if(key!=='Space'&&key!=='Enter')return;
    if(e.target.closest?.('a,button:not(#action)') && e.target.matches(':focus-visible'))return;
    e.preventDefault();
    if(!e.repeat)input();
}
function tap(e){
    if(e.button!==0 || !e.isPrimary)return;
    e.preventDefault();
    input();
}
function wire() {
    canvas.addEventListener('pointerdown',tap);
    action.addEventListener('pointerdown',tap);
    action.addEventListener('click',e=>{if(!e.detail)input();});
    document.addEventListener('keydown',key);
    window.addEventListener('blur',lost);
    window.addEventListener('pagehide',lost);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)lost();});
    menu.addEventListener('cancel',e=>{
        e.preventDefault();
        if(mode==='pause')resume();else back();
    });
    $('close').onclick=back;
    $('routes').onclick=routeList;
    $('relay').onclick=()=>listLines(false,undefined,true);
    $('ticket').onclick=ticket;
    $('help').onclick=help;
    $('pause').onclick=pause;
    $('full').onclick=e=>{
        if(e.detail)$('full').blur();
        fullscreen();
    };
    $('sound').disabled=!sound;
    const updateAudio=()=>icon('sound',sound?.isMuted()?'mute':'vol');
    $('sound').addEventListener('click',e=>{
        updateAudio();
        if(e.detail)$('sound').blur();
    });
    $('music').onclick=()=>{
        show('music','夜班電台','NIGHT RADIO','切換港區試聽。開車時自動播放路線主題。','music',[['完成',back]]);
        if(mode==='music')radio.open();
    };
    updateAudio();
    still.addEventListener('change',()=>{dirty=true;});
    new ResizeObserver(()=>{dirty=true;}).observe(canvas);
}
wire();
setup();
loop();
