import {sites,blueprint,defaults,sandbox,materials,districts} from './sites.js';
import {Run,prepare,preview,budget,DT,HZ} from './engine.js';
import {clamp,point,distance} from './geometry.js';
import {Scene} from './renderer.js';
import {hints} from './tips.js';
import {Progress} from './progress.js';
import * as score from './score.js';

const $=id=>document.getElementById(id);
const el=(tag,copy,cls)=>{
    const n=document.createElement(tag);
    if(copy!==undefined)n.textContent=copy;
    if(cls)n.className=cls;
    return n;
};
const pad=n=>String(n).padStart(2,'0');
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const setText=(n,s)=>{if(n.textContent!==s)n.textContent=s;};
const press=(n,on)=>n.setAttribute('aria-pressed',String(on));
const canvas=$('sky'),scene=new Scene(canvas),progress=new Progress();
const quiet=matchMedia('(prefers-reduced-motion: reduce)');
const dialog=$('dialog'),body=$('body'),actions=$('actions');
function button(s,cb,cls){
    const b=el('button',s,cls);b.onclick=cb;return b;
}
function action(s,cb,cls){const b=button(s,cb,cls);actions.append(b);return b;}
const para=(s,cls)=>body.append(el('p',s,cls));
const sound=globalThis.CashArcadeAudio?.create({storageKey:'casharcade-cuts-sound-muted',toggleButton:$('sfx'),musicMix:true,outputLevel:.28});
const music=globalThis.CashArcadeMusic?.create({
    storagePrefix:'casharcade-cuts-music',score,audioOutput:sound?.musicOutput,fills:false,
    volumeInput:$('gain'),volumeLabel:$('percent'),trackLabel:$('track'),toggleButton:$('bgm')
});
let plan=null,run=null,guide=false,rotating=false,drag=null,cursor=null,origin=null,active=null;
let dismiss=null,listen=false,tape=null,raf=0,clock=0,carry=0,speed=1,options={...defaults};
const spec=()=>plan?.site.spec||sites[progress.current];
const song=()=>spec().id===-1?7:spec().zone+1;
const phase=()=>tape?'replay':run?.phase||'plan';
const phaseName={plan:'劃線',fall:'拆除中',ready:'可通車',drive:'通車中',end:'完工',replay:'回放'};
const animating=()=>tape?tape.playing:['fall','drive'].includes(phase());
function cue(name){
    sound?.play('cut'+name[0].toUpperCase()+name.slice(1));
}
function clearInput(){
    active=null;cursor=null;origin=null;drag=null;
}
function halt(){
    cancelAnimationFrame(raf);raf=0;
    clearInput();music?.pause();
    if(listen){listen=false;updateMix();}
}
function close(){
    if(listen)halt();
    if(dialog.open)dialog.close();
    dismiss=null;
}
function open(type,kicker,title,back){
    halt();dismiss=back;
    $('close').hidden=!back;
    $('kicker').textContent=kicker;$('heading').textContent=title;
    body.replaceChildren();actions.replaceChildren();$('mix').hidden=type!=='sound';
    dialog.dataset.mode=type;
    if(!dialog.open)dialog.showModal();
    else if(back)$('close').focus({preventScroll:true});
    dialog.scrollTop=0;
}
function home(){
    halt();close();plan=run=tape=null;
    $('field').hidden=true;$('title').hidden=false;
    const s=sites[progress.current];
    $('begin').querySelector('span').textContent=progress.total?'繼續工程':'開始工程';
    $('begin').querySelector('small').textContent=pad(s.id+1)+' · '+s.name;
    $('map').querySelector('small').textContent='★ '+progress.total+' / '+sites.length*3;
    $('warning').textContent=progress.warning;
}
function draw(){
    if(!plan)return;
    const pose=tape?run.frames[Math.round(tape.index)]:run?.pose();
    scene.draw(plan,pose,{drag,guide:guide&&!run,cursor,quiet:quiet.matches});
    const p=phase();
    setText($('phase'),phaseName[p]+(p==='drive'?' '+run.arrived+' / '+spec().loads.length:''));
    if(tape){
        $('seek').value=String(Math.round(tape.index));
        setText($('stamp'),(pose.step/HZ).toFixed(1)+' s');
        setText($('play'),tape.playing?'暫停':tape.index>=run.frames.length-1?'重播':'繼續');
    }
}
function instruction(){
    const s=spec(),n=plan.cuts.length;
    if(rotating)return '拖曳工地旋轉視角，按「切割」回到劃線模式。';
    if(guide)return '沿虛線劃過，或點虛線放入該刀。可按「提示」隱藏。';
    if(n)return plan.cuts.map((c,i)=>(i+1)+' '+c.hits.join('＋')).join('　')+'。按「拆除」查看結果。';
    if(s.weak)return '紅色驚嘆號是弱接縫。切過河裡的綠線，升起橋墩。';
    if(s.charge)return '切過紅色爆破點解除鎖定，再切開固定樓體的支撐。';
    if(s.excess)return '橋面太長了。沿淺藍虛線修短樓體，保留多餘部分的吊扣。';
    if(s.layout==='drop')return '橫劃一刀，切斷橋板上方的兩條黃索。';
    if(s.layout==='twin')return '分別切開兩岸的黃黑斜撐，讓兩塔在河心接合。';
    if(s.cable)return '斜撐外還有一條黃索。試試一刀劃過兩者。';
    return '劃過'+(s.layout==='right'?'右岸':'左岸')+'黃黑斜撐，保留樓體，再按「拆除」。';
}
function update(message){
    const p=phase(),edit=p==='plan',s=spec();
    $('dock').hidden=!!tape;$('tape').hidden=!tape;
    $('tip').hidden=!edit;
    $('undo').hidden=!edit&&p!=='ready';
    $('undo').lastChild.textContent=edit?'復原':'修改';
    $('tip').disabled=s.id<0;$('undo').disabled=!plan.cuts.length;
    $('speed').hidden=edit||p==='ready';
    $('speed').textContent=speed+'×';
    $('go').textContent=edit?'拆除':p==='ready'?'通車':p==='drive'?'行駛中':'倒塌中';
    $('go').disabled=edit?!plan.cuts.length:p!=='ready';
    $('orbit').lastChild.textContent=edit?(rotating?'切割':'轉視角'):'正面';
    $('rotate').lastChild.textContent='正面';
    press($('orbit'),rotating);press($('tip'),guide);
    canvas.classList.toggle('orbit',rotating||!edit);
    const max=budget(s);
    $('limit').textContent=edit?'剩 '+(max-plan.cuts.length)+' 刀':p==='drive'?'已抵達 '+run.arrived+' / '+s.loads.length:'共 '+plan.cuts.length+' 刀';
    $('slots').replaceChildren(...Array.from({length:max},(_,i)=>el('i','',i<plan.cuts.length?'used':'')));
    $('slots').hidden=!edit;
    const note={fall:'等樓體落定，檢查橋面是否接到對岸。',ready:'按「通車」派車，或按「修改」調整切線。',drive:'所有車輛都要通過綠旗。拖動場景可轉動鏡頭。'};
    setText($('info'),message||(edit?instruction():note[p]||''));
    if(tape)$('rate').textContent=tape.rate+'×';
    draw();
}
function animate(){
    if(!raf&&animating()&&!dialog.open){
        clock=performance.now();raf=requestAnimationFrame(frame);
    }
}
function resume(){
    close();if(!plan)return home();
    if(!tape)music?.resume();
    update();animate();
}
function start(s){
    if(s.id>=0&&!progress.select(s.id))return;
    halt();close();
    run=tape=null;guide=rotating=false;speed=1;carry=0;
    scene.look(-.18,.18);
    plan=prepare(blueprint(s));
    $('title').hidden=true;$('field').hidden=false;
    const title=s.id<0?'沙盒設定':pad(s.id+1)+'　'+districts[s.zone][0];
    $('level').querySelector('small').textContent=title;
    $('level').querySelector('b').textContent=s.name;
    $('facts').replaceChildren(...[materials[s.material].name,s.loads.length+' 輛',s.wind?(s.wind>0?'風 → ':'風 ← ')+Math.abs(s.wind):'無風',
        s.id>=0?'目標 '+s.par+' 刀':'沙盒'].map(t=>el('span',t)));
    sound?.resume();music?.start(song());update();
}
function edit(){
    halt();close();run=tape=null;rotating=false;carry=0;
    music?.start(song());update('已保留切線，可以復原最後一刀或直接拆除。');
}
function undo(){
    if(run){edit();return;}
    if(!plan.cuts.length)return;
    clearInput();
    plan=prepare(plan.site,plan.cuts.slice(0,-1).map(c=>c.line));cue('undo');update();
}
function submit(line){
    const current=plan.cuts.map(c=>c.line);
    if(current.length>=budget(spec()))return update('刀數已用完。請拆除或復原。');
    const next=prepare(plan.site,[...current,line]);
    if(next.cuts.length===current.length)return update('沒有切穿目標，這刀不扣。請從目標一側劃到另一側。');
    plan=next;cue('slice');update('切到'+plan.cuts.at(-1).hits.join('、')+'。可繼續劃線，或按「拆除」。');
}
function go(){
    if(!run&&plan.cuts.length){
        clearInput();rotating=guide=false;
        run=new Run(plan);carry=0;cue('blast');run.drain();music?.duck();
    }else if(run?.launch())music?.phase('convoy');
    else return;
    update();animate();
}
function frame(now){
    raf=0;
    if(!plan||dialog.open)return;
    const elapsed=clamp((now-clock)/1000,0,.12);clock=now;
    if(tape&&tape.playing){
        tape.index=Math.min(run.frames.length-1,tape.index+elapsed*(HZ/3)*tape.rate);
        if(tape.index>=run.frames.length-1)tape.playing=false;
    }else if(!tape&&run){
        carry+=elapsed*speed;
        while(carry>=DT){
            carry-=DT;
            if(!run.tick()){carry=0;break;}
        }
        for(const event of run.drain()){
            cue(event);
            if(event==='crack')update('接縫斷裂！留意橋面是否還能支撐車輪。');
            if(event==='land'||event==='pass')update();
        }
        if(run.phase==='end'){
            draw();progress.complete(run);return report();
        }
    }
    draw();animate();
}
function report(){
    tape=null;
    const r=run.result,s=spec(),lab=s.id<0;
    open('report',s.name+'  /  '+r.count+' 輛抵達',r.reason,null);
    if(r.won&&!lab)para(stars(r.stars),'stars');
    para('使用 '+r.cuts+' 刀　·　車程 '+r.time.toFixed(1)+' 秒');
    if(!r.won)para(run.seams.some(j=>j.broken)?'接縫受力斷裂。試著劃過綠色升墩線，支撐橋板中段。':
        r.reason==='道路受阻'?'檢查兩端高度、固定索與路上的碎塊。':'回放車輪離開橋面的瞬間，找出缺口或太陡的接縫。');
    else if(!lab)para((r.efficient?'✓':'○')+' '+s.par+' 刀內完成　'+(r.damaged?'○':'✓')+' 平穩通行','small');
    if(!lab&&progress.warning)para(progress.warning,'warning');
    if(r.won&&!lab&&s.id<sites.length-1)action('下一關',()=>start(sites[s.id+1]),'gold wide');
    else if(r.won&&!lab){para('六區工程完工！已獲得 '+progress.total+' / 90 星。');action('選擇工區',()=>map(report),'gold wide');}
    action('慢動作回放',replay);
    action('修改切線',edit,r.won?'':'gold');
    action('重新開始',()=>start(s));
    if(lab)action('調整沙盒',()=>labSetup(report));
    action('主選單',home);
}
function replay(){
    close();
    tape={index:0,rate:.5,playing:true};
    $('seek').max=String(run.frames.length-1);
    update();animate();
}
function toggleTape(){
    if(tape.index>=run.frames.length-1)tape.index=0;
    tape.playing=!tape.playing;draw();animate();
}
$('play').onclick=toggleTape;
$('seek').oninput=()=>{tape.playing=false;tape.index=Number($('seek').value);draw();};
$('rate').onclick=()=>{tape.rate=tape.rate===.25 ? .5 : tape.rate===.5?1:tape.rate===1?2:.25;update();};
$('finish').onclick=report;
$('speed').onclick=()=>{speed=speed===1?2:1;update();};

function map(back=home){
    open('map',progress.total+' / 90 ★','選擇工區',back);
    districts.forEach(([name],zone)=>{
        const row=el('div','','district');row.append(el('b',name));
        for(let i=zone*5;i<zone*5+5;i++){
            const b=button(pad(i+1),()=>start(sites[i]),(plan?spec().id:progress.current)===i?'current':'');
            b.title=sites[i].name;b.disabled=!progress.available(i);
            b.setAttribute('aria-label',pad(i+1)+' '+b.title);
            b.append(el('small',b.disabled?'未開放':stars(progress.data.stars[i])));
            row.append(b);
        }
        body.append(row);
    });
    para('將所有車輛送到對岸，開啟下一關。','small');action('返回',back);
}
function labSetup(back=home){
    open('lab','SANDBOX  /  09','自由拆除',back);
    const o={...options};
    const option=(name,input)=>{
        const row=el('label',name,'option');row.append(input);body.append(row);return row;
    };
    function select(name,key,choices){
        const n=el('select');
        for(const [v,label] of choices)n.append(new Option(label,v,false,v===o[key]));
        n.onchange=()=>{o[key]=key==='loads'?Number(n.value):n.value;};
        n.id='lab-'+key;option(name,n);
    }
    select('樓體配置','layout',[['left','左岸高樓'],['right','右岸高樓'],['drop','懸吊橋板'],['twin','河心雙塔']]);
    select('建築材料','material',Object.entries(materials).map(([k,v])=>[k,v.name]));
    select('車隊規模','loads',[[1,'輕型車'],[2,'雙車'],[3,'三車含重卡']]);
    for(const [key,label,min,max,step] of [['span','河寬',6,14,.5],['excess','加長',0,3,.5],['wind','橫風',-3,3,.5]]){
        const n=el('input'),v=el('output');
        n.type='range';n.min=min;n.max=max;n.step=step;n.value=o[key];n.id='lab-'+key;
        n.oninput=()=>{o[key]=Number(n.value);v.textContent=key==='wind'?(o[key]<0?'← ':o[key]>0?'→ ':'')+Math.abs(o[key]):n.value+' m';};
        option(label,n).append(v);n.oninput();
    }
    const flags=el('div','','flags');
    for(const [key,label] of [['cable','加鋼索'],['charge','爆破鎖'],['weak','弱接縫']]){
        const n=el('input'),row=el('label');n.type='checkbox';n.id='lab-'+key;n.checked=o[key];
        n.onchange=()=>{o[key]=n.checked;};row.append(n,label);flags.append(row);
    }
    body.append(flags);
    para('最多九刀，可只拆除不通車。自由組合未必能搭成橋，不影響關卡星數。','small');
    action('重設',()=>{options={...defaults};labSetup(back);});
    action('進入工地',()=>{options=o;start(sandbox(o));},'gold');
}
function leave(){
    if(!plan.cuts.length&&!tape)return home();
    open('confirm','THREE CUTS','回主選單？',resume);
    para('未完成的施工與本次回放將會清除，已取得的星數會保留。');
    action('繼續',resume,'gold');action('回主選單',home);
}
function pause(){
    open('pause',spec().name,'工程暫停',resume);
    action('繼續',resume,'gold wide');
    if(run)action('修改切線',edit);
    action('重新開始',()=>start(spec()));
    action(spec().id<0?'調整沙盒':'選擇工區',()=>spec().id<0?labSetup(pause):map(pause));
    action('主選單',home);
}
function help(){
    open('help','FIELD NOTES','工程手冊',resume);
    for(const [header,detail] of [
        ['第一刀','從黃黑斜撐的一側劃到另一側。線變綠代表有效。可按「提示」看建議切線，點虛線直接採用。'],
        ['放倒大樓','保留圓形支點，切斷固定用的斜撐和鋼索。劃穿樓體會真的切開。藍色短虛線指示修短位置。'],
        ['機關','劃過紅色爆破點解除鎖定。劃過河裡的綠色直線升起橋墩，支撐帶驚嘆號的接縫。'],
        ['通車','按「拆除」後等橋面落定，再按「通車」。全員過關得一星，目標刀數內及平穩通行各加一星。翻覆、落水或受阻可免費重來。'],
        ['鏡頭與回放','按「轉視角」後拖動工地，點「切割」繼續劃線。回放中直接拖動場景轉視角，拖動時間軸查看過程。'],
        ['鍵盤','方向鍵移動，空白鍵標記起點和終點，Enter 拆除與通車。H 顯示提示，數字 1–3 套用對應提示。Z 復原或修改切線，R 重來，P 或 Esc 暫停。'],
    ]){
        const p=el('p');p.append(el('strong',header+'　'),detail);body.append(p);
    }
    action('知道了',resume,'gold');
}
function updateMix(){
    const off=!music||$('bgm').getAttribute('aria-pressed')==='false'||$('gain').value==='0'||$('track').textContent.includes('無法');
    if(listen&&off){listen=false;music?.pause();}
    $('listen').disabled=off;
    press($('listen'),listen);
    $('listen').textContent=listen?'停止試聽':'試聽';
    if(!music)$('track').textContent='無法載入配樂';
    else if(!$('track').textContent.includes('無法'))$('track').textContent=score.profile(song()).label;
    $('sfx').textContent=sound&&!sound.isMuted()?'音效開':'音效關';
}
function audioMenu(){
    open('sound','MIXER','聲音設定',()=>{
        close();
        if(plan&&!tape)music?.start(song(),run?.phase==='drive'?'convoy':0);
        resume();
    });
    updateMix();action('完成',dismiss,'gold');
}
$('sfx').disabled=!sound;
$('bgm').disabled=$('gain').disabled=!music;
$('sfx').addEventListener('click',updateMix);
$('bgm').addEventListener('click',updateMix);
$('gain').addEventListener('input',updateMix);
$('listen').onclick=()=>{
    listen=!listen;
    if(listen)music?.start(song());else music?.pause();
    updateMix();
};
$('close').onclick=()=>dismiss?.();
dialog.oncancel=e=>{e.preventDefault();dismiss?.();};
$('begin').onclick=()=>start(spec());
$('map').onclick=()=>map();
$('lab').onclick=()=>labSetup();
$('level').onclick=()=>spec().id<0?labSetup(resume):map(resume);
$('home').onclick=leave;
$('undo').onclick=undo;
$('reset').onclick=()=>start(spec());
$('pause').onclick=pause;
$('go').onclick=go;
$('tip').onclick=()=>{guide=!guide;rotating=false;clearInput();update();};
$('orbit').onclick=()=>{
    if(!run){rotating=!rotating;clearInput();}
    else scene.look(0,0);
    update();
};
$('rotate').onclick=()=>{scene.look(0,0);draw();};
for(const n of document.querySelectorAll('.help'))n.onclick=help;
for(const n of document.querySelectorAll('.sound'))n.onclick=audioMenu;
function snapToHint(a,b){
    const match=guide&&hints(spec()).find(ln=>distance(a,ln)*scene.lens.unit<=14&&
        distance(b,ln)*scene.lens.unit<=14&&preview(plan,ln));
    return match||[a,b];
}
function pointer(e){
    const a=active;
    if(!a||e.pointerId!==a.id)return;
    if(a.rotate){
        scene.look(a.yaw+(e.clientX-a.x)*.006,a.pitch+(e.clientY-a.y)*.005);
    }else{
        drag=snapToHint(a.start,scene.point(e.clientX,e.clientY));
        const hit=preview(plan,drag);
        setText($('info'),hit?'放開切斷　'+hit.hits.join(' ＋ '):'拖過目標，讓切線穿過兩側。');
    }
    draw();
}
// A fast swipe on the canvas must not suppress the next toolbar tap as a scroll stop.
// Pointer events still handle the actual stroke, including simple taps on guide lines.
canvas.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault();},{passive:false});
canvas.onpointerdown=e=>{
    if(e.button||active||!plan||dialog.open)return;
    clearInput();canvas.setPointerCapture(e.pointerId);
    active={id:e.pointerId,x:e.clientX,y:e.clientY,start:scene.point(e.clientX,e.clientY),
        yaw:scene.yaw,pitch:scene.pitch,rotate:run||rotating};
    pointer(e);
};
canvas.onpointermove=pointer;
canvas.onpointerup=e=>{
    if(!active||active.id!==e.pointerId)return;
    pointer(e);const stroke=drag;
    clearInput();
    if(stroke)submit(stroke);
};
canvas.onlostpointercapture=e=>{if(active?.id===e.pointerId){clearInput();update();}};
window.addEventListener('keydown',e=>{
    if(dialog.open||e.altKey||e.ctrlKey||e.metaKey||!plan||active)return;
    const key=e.code;
    if(e.target.tagName==='INPUT'&&key!=='Escape')return;
    if(key==='Enter'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&e.target!==$('tip'))return;
    if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(key)){
        e.preventDefault();
        const x=Number(key==='ArrowRight')-Number(key==='ArrowLeft'),y=Number(key==='ArrowUp')-Number(key==='ArrowDown');
        if(run||rotating)scene.look(scene.yaw+x*.05,scene.pitch+y*.04);
        else{
            const p=cursor||point(spec().span/2,1.24),step=e.shiftKey ? .05 : .28;
            cursor=point(clamp(p.x+step*x,-4,spec().span+4),clamp(p.y+step*y,-3,plan.site.limit+1));
            if(origin)drag=[origin,cursor];
        }
        draw();return;
    }
    if(e.repeat)return;
    if(key==='Escape'||key==='KeyP'){e.preventDefault();pause();return;}
    if(key==='KeyR'){start(spec());return;}
    if(key==='KeyZ'&&!tape){undo();return;}
    if(key==='Space'||key==='Enter'){
        e.preventDefault();
        if(tape)return toggleTape();
        if(key==='Enter')return go();
        if(run||rotating)return;
        cursor??=point(spec().span/2,1.24);
        if(!origin){origin=cursor;update('移動到切線終點，再按空白鍵。');}
        else{const ln=snapToHint(origin,cursor);origin=drag=null;submit(ln);}
    }
    if(run||spec().id<0)return;
    if(key==='KeyH')$('tip').click();
    if(guide&&/^Digit[123]$/.test(key)){
        const line=hints(spec())[Number(key.at(-1))-1];
        if(line)submit(line);
    }
});
function sleep(){
    if(listen)halt();
    if(plan&&!dialog.open)pause();
}
window.addEventListener('blur',sleep);
document.addEventListener('visibilitychange',()=>{if(document.hidden)sleep();});
new ResizeObserver(()=>{if(plan){clearInput();draw();}}).observe(canvas);
home();
