import {creature, line, oval, star} from './creatures.js';
import {species,BAY_SIZE} from './reefs.js';
import {HZ,REEF_POSITION} from './engine.js';
import {drawShell,drawUrchin} from './hazards.js';

const TAU=2*Math.PI;
const clamp=(a,b,x)=>Math.max(a,Math.min(b,x));
const frac=x=>x-Math.floor(x);
const plankton=Array.from({length:95},(_,i)=>({
    x:frac(i*.61233),y:frac(i*.754877),size:i%4*.38+.55,
}));
function glow(c,x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    oval(c,x,y,r,r,g);
}
function tag(c,x,y,text,color,size) {
    c.save();c.font='bold '+size+'px "Segoe UI","Microsoft JhengHei",sans-serif';
    const w=Math.ceil(c.measureText(text).width/2)+9,h=size*.5+5;
    x=clamp(w+1,c.canvas.clientWidth-w-1,x);y=clamp(h+1,c.canvas.clientHeight-h-1,y);
    c.fillStyle='#021329d9';c.beginPath();c.roundRect(x-w,y-h,2*w,2*h,h);c.fill();
    line(c,color+'70',1);
    c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y+.4);
    c.restore();
}
function coral(c,kind,t) {
    const color=species[kind].color;
    c.save();c.lineCap='round';
    if(kind==='jelly'){
        for(let i=-2;i<=2;i++) {
            const h=i%2?11:18-6*Math.abs(i), x=i*8+Math.cos(t+i);
            c.beginPath();c.moveTo(0,17);c.bezierCurveTo(x*.6,7,x*1.32,7,x,-h);
            c.moveTo(x,4);c.quadraticCurveTo(x-6,1,x-5,-h*.6);
            c.moveTo(x,-h+9);c.quadraticCurveTo(x+7,-h+8,x+6,-h+4);
            line(c,'#ed73cf',3.7);oval(c,x,-h,2.5,2.5,'#ffe3ff');
        }
    } else if(kind==='horse'){
        for(let i=-3;i<=3;i++){
            const x=i*6.6+Math.sin(t+i),y=-20+Math.abs(i)*3;
            c.beginPath();c.moveTo(0,17);c.quadraticCurveTo(x*.38,0,x,y);
            c.moveTo(x*.54,-1);c.lineTo(x-4,y-2);
            line(c,'#54d9ff',2.3);
            oval(c,x,y,2,2,'#e9ffff');
        }
    } else if(kind==='turtle'){
        for(let i=-3;i<=3;i++) {
            const x=i*6,sway=Math.cos(t+i)*4,y=-19+Math.abs(i)*4;
            c.beginPath();c.moveTo(i*3,18);c.bezierCurveTo(x+9,0,x-8,1,x+sway,y);
            c.quadraticCurveTo(x+13,-3,i*3,18);
            c.fillStyle=i%2?'#35c8a6':'#bbff87';c.fill();line(c,color,1);
        }
    } else {
        for(let i=0;i<7;i++) {
            c.save();c.rotate(i*TAU/7+t*.1);oval(c,0,10,4.5,10,'#ffad38',0,color);c.restore();
        }
        star(c,0,0,11,'#fffaaa');
    }
    oval(c,0,18,19,3.5,color+'b0');c.restore();
}
function whirlpool(c,t){
    c.save();c.rotate(-t*1.4);
    for(let j=0;j<5;j++){
        c.rotate(TAU/5);
        c.beginPath();c.moveTo(0,-27);c.bezierCurveTo(-28,-3,-5,15,3,5);
        c.bezierCurveTo(-11,8,-12,-13,0,-27);c.fillStyle=j%2?'#ff706b':'#fa4173';c.fill();
    }
    oval(c,0,0,7,7,'#190c2b');c.restore();
}
function habitat(c,p,kind,t,unit,vertical,full) {
    const hazard=kind==='vortex';
    const color=hazard?'#ff868e':species[kind].color;
    const r=unit*33;
    glow(c,p.x,p.y,2.3*r,color+'52');
    c.save();
    c.translate(p.x,p.y);
    c.lineWidth=2;oval(c,0,0,r,r,hazard?'#371730ec':'#07273ff5',0,color);
    c.setLineDash([4,6]);c.lineWidth=1.2;c.lineDashOffset=t*-11;
    oval(c,0,0,r+5,r+5,null,0,color+'c9');c.setLineDash([]);
    c.scale(unit,unit);
    if(hazard)whirlpool(c,t);else coral(c,kind,t);
    if(full) {
        oval(c,24,-22,12,12,'#52ffcf');
        c.beginPath();c.moveTo(18,-23);c.lineTo(23,-18);c.lineTo(30,-26);line(c,'#053449',3);
    }
    c.restore();
    const label=hazard?'漩渦':species[kind].home;
    const font=clamp(11,16,unit*14);
    if(vertical)tag(c,p.x,p.y+r+font*.5+12,label,color,font);
    else tag(c,p.x+r+font*label.length*.5+19,p.y,label,color,font);
}

export function mount(ocean,shoal,buttons) {
    const c=ocean.getContext('2d'),f=shoal.getContext('2d');
    let w,h,unit,scaleX,scaleY,vertical,offset,bay;
    const flashes=[];
    const colors={gate:'#71ffe7',pair:'#ffda72',return:'#ffa665',tide:'#dea2ff',open:'#fff2ab'};
    // Keep feedback independent of the simulation clock: a switch made while
    // paused should still ripple. Store map anchors so rotations reproject it.
    function flash(event){
        if(flashes.length>=20)flashes.shift();
        flashes.push({...event,time:performance.now()});
    }
    const proj=({x,y,angle=0})=>{
        // Portrait swaps axes. Never mirror the glyphs or the animal art.
        const a=Math.atan2(Math.sin(angle)*scaleY,Math.cos(angle)*scaleX);
        return vertical?{x:y*scaleY,y:x*scaleX+offset,angle:Math.PI/2-a}:{x:x*scaleX+offset,y:y*scaleY,angle:a};
    };
    function resize(game) {
        bay=game.id<0?5:Math.floor(game.id/BAY_SIZE);
        w=ocean.clientWidth;h=ocean.clientHeight;
        vertical=h>w*.76;
        const ratio=Math.min(navigator.hardwareConcurrency<=2?1.25:2,window.devicePixelRatio||1);
        for(const ctx of [c,f]){
            ctx.canvas.width=Math.round(w*ratio);
            ctx.canvas.height=Math.round(h*ratio);
            ctx.setTransform(ratio,0,0,ratio,0,0);
            ctx.lineCap='round';ctx.lineJoin='round';
        }
        const length=vertical?h:w;
        // Reserve space past each endpoint for the destination's own label.
        offset=Math.max(0,26-length*.06);
        const inset=vertical?Math.max(0,55-length*.1):Math.max(0,108-length*.1);
        scaleX=(length-inset-offset)/1000;scaleY=(vertical?w:h)/480;
        const min=Math.min(scaleX,scaleY);
        unit=clamp(.54,1.4,Math.min(min*1.17,scaleX*1.37,scaleY*1.27));
        if(vertical)unit=Math.max(.49,Math.min(unit,scaleX*1.13));
        else if(w<400)unit=Math.min(unit,scaleX*1.85);
        for(const g of game.gates){
            const p=proj(game.reef.nodes[g]), btn=buttons.querySelector('[data-id="'+g+'"]');
            btn.style.left=p.x+'px';btn.style.top=p.y+'px';
            btn.style.setProperty('--size',clamp(40,80,59*unit)+'px');
        }
    }
    function channel(game,edge,t) {
        const dir=game.direction(edge),rise=dir===1, spring=game.springs[edge.from];
        const jet=game.reef.current===edge.id;
        const color=jet?'#65c6ff':spring?species[spring].color:rise?'#5effe2':'#86c8ff';
        const points=edge.points,width=clamp(17,53,40*unit);
        const first=proj(points[0]),last=proj(points.at(-1));
        c.beginPath();
        for(let i=0;i<points.length;i+=2) {const p=proj(points[i]);c.lineTo(p.x,p.y);}
        if(jet){
            c.save();
            c.shadowColor='#12bfff';c.shadowBlur=15;
            line(c,'#6adaff',width+6);c.restore();
        }
        line(c,'#00152d83',width+7);
        line(c,jet?'#82e6ff':color+'90',width+2.6);line(c,jet?'#08498a':'#072d47',width);
        line(c,color+'29',width-1);line(c,color+'12',width*.56);
        const length=Math.hypot(first.x-last.x,first.y-last.y);
        const n=Math.max(2,Math.floor(length/(54*unit)));
        const rate=64*game.flow(edge)/edge.length;
        for(let i=0;i<n;i++){
            const d=frac(i/n+dir*t*rate);
            const space=Math.min(d,1-d)*length;
            if(space<unit*24)continue;
            const p=proj(edge.at(edge.length*d));
            c.save();c.translate(p.x,p.y);c.rotate(p.angle+(rise?0:Math.PI));c.scale(unit,unit);
            c.globalAlpha=clamp(.1,1,(space/unit-24)/24);
            c.beginPath();c.moveTo(-4,-6);c.lineTo(3,0);c.lineTo(-4,6);
            if(jet && game.strong){c.moveTo(4,-6);c.lineTo(11,0);c.lineTo(4,6);}
            line(c,jet?'#dcffff':color,2.9);
            c.restore();
        }
        for(let i=0;i<n*4;i++){
            const d=frac(i*.3371+t*rate*dir*(.9+i%3*.18));
            const p=proj(edge.at(edge.length*d));
            const rise=(i%2?1:-1)*width*(.21+frac(i*.618)*.19);
            const x=p.x-Math.sin(p.angle)*rise,y=p.y+Math.cos(p.angle)*rise;
            oval(c,x,y,1.5*unit,unit,color+'a0',p.angle);
        }
    }
    function draw(game,t,still) {
        if(still)t=0;
        c.clearRect(0,0,w,h);f.clearRect(0,0,w,h);
        const motes=['#6bdfff','#ddb2ff','#9cfff1','#ffcc68','#ffa285','#56ffde'][bay];
        for(const p of plankton){
            const x=p.x*w+7*Math.sin(p.x*70+t),y=frac(p.y-t*.014*p.size)*h;
            c.lineWidth=.7;
            oval(c,x,y,p.size,p.size,p.size>1.5?motes+'55':motes+'99',0,p.size>1.5?'#e0ffff77':null);
        }
        const {nodes,urchin,shell}=game.reef;
        for(const edge of Object.values(game.channels))channel(game,edge,t);
        for(const [id,node] of Object.entries(nodes)){
            const p=proj(node);
            if(node.kind==='spring'){
                const color=species[game.springs[id]].color;
                glow(c,p.x,p.y,44*unit,color+'5e');
                c.lineWidth=1.7;
                oval(c,p.x,p.y,21*unit,21*unit,'#012444c0',0,color);
                for(let i=0;i<3;i++){
                    const a=i*TAU/3+t;
                    oval(c,p.x+Math.cos(a)*10*unit,p.y+Math.sin(a)*10*unit,3*unit,3*unit,color);
                }
                const waiting=game.agents.find(a=>a.delay>game.ticks && game.reef.groups[a.group].start===id);
                if(waiting && bay && (vertical||w>=450)){
                    const seconds=(Math.ceil((waiting.delay-game.ticks)*10/HZ)/10).toFixed(1);
                    const dx=vertical?(p.x>w*.55?-1:1)*(27*unit+29):0;
                    tag(c,p.x+dx,p.y-(vertical?0:34*unit+10),'等 '+seconds+'s',color,clamp(11,14,13*unit));
                }
            } else if(node.kind!=='gate'){
                const full=game.agents.some(a=>a.kind===node.kind)&&game.agents.every(a=>a.kind!==node.kind||a.arrived);
                habitat(c,p,node.kind,t,unit,vertical,full);
            }
        }
        if(game.block){
            const edge=game.channels[game.block],p=proj(edge.at(edge.length*REEF_POSITION));
            const inflation=game.inflation,offset=(1-inflation)*43*unit;
            const x=p.x+Math.sin(p.angle)*offset,y=p.y-Math.cos(p.angle)*offset;
            glow(c,x,y,55*unit,'#ff6f4866');creature(c,'puffer',x,y,(32+35*inflation)*unit,0,t);
            if(game.swollen)tag(c,x,y+unit*47,'堵住了','#ffb587',clamp(10,15,unit*13));
        }
        if(urchin){
            const edge=game.channels[urchin.edge];
            drawUrchin(c,proj(edge.at(edge.length*urchin.position)),game.patrol,unit);
        }
        if(shell){
            const edge=game.channels[shell.edge],p=proj(edge.at(edge.length*shell.position));
            const margin=vertical?Math.min(p.x,w-p.x):Math.min(p.y,h-p.y);
            drawShell(c,p,game.shellOpen,Math.min(unit,margin/(game.shellOpen?49:33)));
        }
        for(const a of [...game.agents].reverse()){
            if(a.arrived)continue;
            const edge=game.channels[a.edge],p=proj(edge.at(a.d));
            const lead=a.leader===a.id,kind=a.kind;
            const s=clamp(23,73,(lead?55:kind==='fish'?39:52)*unit);
            const y=p.y+Math.sin(t*2+a.id*2)*unit*2.5;
            glow(f,p.x,y,s*.85,species[kind].color+'82');
            if(game.held(a)){
                f.save();f.translate(p.x,y);f.scale(s/48,s/48);
                f.beginPath();f.moveTo(7,14);f.quadraticCurveTo(17,15,20,1);f.quadraticCurveTo(21,22,6,21);
                f.quadraticCurveTo(-14,26,-21,12);f.quadraticCurveTo(-7,18,7,14);
                f.fillStyle='#34c884';f.fill();line(f,'#a8ff89',1.6);
                f.restore();
            }
            creature(f,kind,p.x,y,s,p.angle,t+a.id*.72,lead);
        }
        if(still)flashes.length=0;
        const now=performance.now();
        for(let i=flashes.length-1;i>=0;i--){
            const fx=flashes[i],stars=fx.type==='home'||fx.type==='open';
            const age=(now-fx.time)/(stars?740:460);
            if(age>=1 || age<0){flashes.splice(i,1);continue;}
            const edge=fx.type==='open' && game.channels[shell.edge];
            const p=proj(edge?edge.at(shell.position*edge.length):nodes[fx.at]);
            const color=colors[fx.type]||species[fx.kind].color;
            const size=unit*(31+38*age*(2-age));
            f.save();f.globalAlpha=(1-age)*.88;
            f.lineWidth=2.5-age*2;
            oval(f,p.x,p.y,size,size,null,0,color);
            const count=stars?14:9;
            for(let j=0;j<count;j++){
                const a=TAU*j/count+age*.45,r=size+unit*age*(j%4*7-10);
                const x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r-age*age*18*unit;
                if(stars)star(f,x,y,unit*(3+j%3),color);
                else {
                    f.lineWidth=1;
                    const b=(1.5+j%3)*unit;
                    oval(f,x,y,b,b,color+'55',0,color);
                }
            }
            f.restore();
        }
        // The shoal is a transparent layer. A zero threshold avoids filling
        // clear pixels with the bloom filter's grey threshold colour.
        globalThis.CashArcadeNeon?.apply(shoal,{threshold:0,gain:0,strength:.31,spread:.8,scale:5,
            enabled:!still && navigator.hardwareConcurrency>2});
    }
    return {draw,resize,flash,animating:()=>flashes.length>0,clear:()=>{flashes.length=0;}};
}
