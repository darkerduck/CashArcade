import { HZ, RAIL, DOCK, GAP, TAU, point, marker, BOOST_HALF } from './engine.js';
import { region } from './contracts.js';
import { landscape, skylines, portLife } from './scenery.js';
import { alignment } from './feedback.js';

const cyan='#68f9ff', mint='#6affbf', gold='#ffd46b', white='#fcf5e5';
const palettes=[
    ['#131a3b','#3b406c','#d67d70','#193358','#091c34','#39cdff'],
    ['#0a1c38','#284e70','#5dbec2','#153d57','#091e34','#4af7d4'],
    ['#190f3c','#4e3375','#da6196','#252657','#0e1538','#c285ff'],
    ['#0d1734','#384b80','#80bafb','#172c52','#071730','#84b5ff'],
    ['#170d29','#5a2747','#ed7958','#372245','#130f28','#ff9f55'],
];
function seeded(seed) {
    return ()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
}

function brush(c) {
    function rect(x,y,w,h,color,r=0) {
        c.fillStyle=color;
        if (!r) c.fillRect(x,y,w,h);
        else { c.beginPath();c.roundRect(x,y,w,h,r);c.fill(); }
    }
    function poly(vertices,color) {
        c.beginPath();
        for(let i=0;i<vertices.length;i+=2)c.lineTo(vertices[i],vertices[i+1]);
        c.closePath();c.fillStyle=color;c.fill();
    }
    function line(x,y,u,v,color,width=1) {
        c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function circle(x,y,r,color) {
        c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill();
    }
    function arc(r,color,width=1,from=0,to=TAU) {
        c.beginPath();c.arc(0,0,r,from,to);c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    function gradient(y,h,...colors) {
        const g=c.createLinearGradient(0,y,0,y+h);
        colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
        return g;
    }
    function light(x,y,r,color,power=.5) {
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,color);g.addColorStop(1,color+'00');
        c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=power;
        rect(x-r,y-r,2*r,2*r,g);c.restore();
    }
    return {rect,poly,line,circle,arc,gradient,light};
}

// A seeded waterfront, cranes, warehouses and track supports. Rebuild the
// static layer only after a resize or a route change.
function harbor(c,w,h,id) {
    const rand=seeded(238+id*193);
    const {rect,line,poly,circle,light,gradient}=brush(c);
    const [sky,haze,dusk,water,deep,tint]=palettes[id];
    const horizon=-Math.min(174,h*.26);
    rect(-w/2,-h/2,w,h,gradient(-h/2,h/2+horizon,sky,sky,haze,dusk));
    for(let i=0;i<w*.085;i++){
        const x=rand()*w-w/2,y=-h/2+rand()*(h/2+horizon);
        circle(x,y,rand()*1.22+.24,'#d4ecff9c');
    }
    const mx=-Math.min(w*.325,366),my=horizon-79;
    light(mx,my,107,'#ffdab0',.28);
    circle(mx,my,24,white);
    circle(mx,my,27,'#ffe8b22a');
    for(let i=0;i<24;i++){
        const x=rand()*w-w/2,y=horizon-105+rand()*72;
        rect(x,y,rand()*100+15,rand()*3+1,'#f8b8a51f');
    }
    rect(-w/2,horizon,w,h/2-horizon,gradient(horizon,h/2-horizon,water,deep,deep,'#060f20'));
    // Distant hills and a layered skyline with broken reflections.
    for(let layer=0;layer<3;layer++) {
        let x=-w/2-5;
        while(x<w/2){
            const wide=rand()*24+10+5*layer;
            const tall=6+rand()*(layer===1?91:layer===0?63:39);
            const y=horizon-tall;
            const shade=['#323155','#171f42','#101d37'][layer];
            rect(x,y,wide,tall+1,shade);
            if (rand()<.35) {
                rect(x+4,y-6,wide*.48,6,shade);
                line(x+7,y-5,x+7,y-17,shade,1.6);
                circle(x+7,y-17,1.15,'#ff8376');
            }
            if(layer) {
                const tone=rand()<.4?'#ffc379':tint;
                for(let k=x+3;k<x+wide-3;k+=5)for(let yy=y+4;yy<horizon-4;yy+=6){
                    if(rand()<.29)rect(k,yy,2.5,2,rand()<.28?tone:'#709dd782');
                }
                if(rand()<.7){
                    rect(x,horizon-2,wide*.95,1.8,tone);
                    for(let j=1;j<34;j++) {
                        const length=rand()*wide*.52;
                        rect(x+rand()*wide-length*.5,horizon+4+j*(1.1+rand()*2.2),length,1.35,tone+(j<11?'54':'23'));
                    }
                }
            }
            x+=wide+rand()*6;
        }
    }
    // The bridge crosses behind the elevated loop.
    for(const x of [-204,204]){
        for(const dx of [-6,6])rect(x+dx-2,horizon-102,5,110,'#101a34');
        rect(x-8,horizon-104,18,7,'#202c50');
        for(let k=0;k<24;k++){
            const xx=x-153+k*13;
            line(x,horizon-95,xx,horizon-14,'#7bb6d454',1);
        }
        circle(x-5,horizon-105,2,'#ff655c');
        light(x-5,horizon-105,9,'#ff5d51');
    }
    rect(-364,horizon-13,730,7,'#0c152e');
    for(let i=-360;i<360;i+=12)rect(i,horizon-13,5,1.7,'#ffe2aa');
    for(let i=0;i<w*.8;i++){
        const x=(rand()-.5)*w,y=horizon+rand()*(h*.5-horizon);
        rect(x,y,rand()*27+2,rand()*1.8+.3,rand()<.68?'#4976a31f':'#060d1d4b');
    }
    function crane(x,y,dir,scale){
        c.save();c.translate(x,y);c.scale(dir*scale,scale);
        const paint='#744356',rim='#e3885d',foot='#152439';
        for(const a of [-26,16]){
            poly([a-7,0,a+13,0,a+6,-58,a-2,-58],foot);
            rect(a-10,-6,23,7,'#426180');
        }
        rect(-32,-64,62,12,paint);
        rect(-31,-64,60,2,rim);
        line(-18,-64,0,-125,paint,6);
        line(15,-64,0,-125,paint,6);
        line(0,-125,91,-90,'#cb7f6b',1.6);
        line(0,-125,-38,-90,'#cb7f6b',1.6);
        for(let k=-38;k<93;k+=12){
            line(k,-90,k+6,-80,paint,2);line(k+6,-80,k+12,-90,paint,2);
        }
        rect(-41,-91,141,4,rim);rect(-41,-81,141,4,paint);
        rect(-41,-91,33,18,'#273b59');rect(-34,-88,21,5,'#7689a3');
        rect(16,-77,19,17,'#bf6a4b');rect(20,-75,14,8,'#ffce8d');
        line(83,-78,83,-42,'#9fa6b6',1.5);rect(78,-45,10,5,gold);
        for(const [xx,yy] of [[0,-126],[100,-90]]){circle(xx,yy,2.5,'#ff7464');light(xx,yy,11,'#f74444');}
        c.restore();
    }
    function containers(x,y,dir){
        c.save();c.translate(x,y);c.scale(dir,1);
        rect(-191,0,282,122,'#050e20');
        rect(-191,0,282,111,'#20324b');rect(-191,1,282,3,'#53668b');
        for(let k=-140;k<80;k+=34)rect(k,6,15,2,gold);
        for(let j=0;j<3;j++)for(let k=0;k<4;k++){
            const xx=69-k*51,yy=15+j*29;
            const tone=['#285674','#b65253','#c98940','#614665','#2e6370'][Math.floor(rand()*5)];
            rect(xx-43,yy+5,45,21,'#0a1a2e',2);
            rect(xx-43,yy,45,19,tone,2);
            for(let t=4;t<43;t+=5)rect(xx-t,yy+1,2,16,'#0a142947');
            rect(xx-42,yy+1,42,2,'#ffffff33');
        }
        for(let i=0;i<3;i++){
            circle(90,-1+i*51,2.5,'#ffb85a');light(90,i*51,24,'#ff9d42',.3);
        }
        c.restore();
    }
    for(const side of [-1,1]){
        const dock=Math.min(w*.47,529);
        crane(side*dock,horizon+112,-side,.95);
        containers(side*(dock+26),horizon+106,-side);
        containers(side*(dock-15),h/2-122,-side);
        for(let k=0;k<5;k++){
            const x=side*(dock-51)-rand()*28,y=h/2-143-rand()*64;
            line(x,y,x,y+20,'#70c6fa33',1.5);
            circle(x,y,2,'#ffc277');light(x,y,16,'#f37532',.52);
        }
    }
    const shade=c.createRadialGradient(0,0,154,0,0,w*.64);
    shade.addColorStop(0,'#06132699');shade.addColorStop(.65,'#040b1d0f');shade.addColorStop(1,'#010717bd');
    rect(-w/2,-h/2,w,h,shade);
    rect(-w/2,-h/2,w,130,gradient(-h/2,130,'#040b1ef7','#040b1e00'));
    rect(-w/2,h/2-117,w,117,gradient(h/2-117,117,'#040b1e00','#040b1ef5'));
}

const TILT=.78;
function structure(c,tint,dir,boost) {
    const {rect,line,poly,circle,arc,light,gradient}=brush(c);
    c.save();c.scale(1,TILT);
    const level=(height,fn)=>{c.save();c.translate(0,height);fn();c.restore();};
    // Blue light buoys trace the perimeter. Ticket marks point clockwise.
    arc(DOCK,'#5786ae80',1);
    for(let i=0;i<96;i++){
        const a=i*TAU/96;
        c.save();c.rotate(a);
        const major=i%8===0;
        rect(DOCK-1,-.8,major?10:4,major?2.4:1.6,major?'#80e5ff':'#6ca6c988');
        if(major){circle(DOCK+10,0,2,cyan);light(DOCK+10,0,10,tint);}
        c.restore();
    }
    level(31,()=>arc(RAIL,'#03091998',54));
    for(let i=0;i<24;i++){
        const a=i*TAU/24,{x,y}=point(a);
        rect(x-12,y+11,24,28,'#091629',2);
        rect(x-12,y+11,6,26,'#25415c');
        rect(x+8,y+10,4,26,'#132540');
        rect(x-17,y+34,34,7,'#132742',2);
        rect(x-15,y+35,28,1.4,'#336180');
        if(i%2===0){circle(x,y+32,2.2,'#fba256');light(x,y+32,13,'#e9692d');}
    }
    level(16,()=>arc(RAIL,'#061123',51));
    level(12,()=>arc(RAIL,'#253c56',51));
    level(8,()=>arc(RAIL,'#0e233d',51));
    level(5,()=>arc(RAIL,tint+'88',51));
    arc(RAIL,'#0c1b30',53);
    arc(RAIL,'#334c65',47);
    arc(RAIL,'#122337',39);
    for(let n=0;n<144;n++){
        c.save();c.rotate(n*TAU/144);
        rect(RAIL-16,-2.7,32,5.4,'#405366',1.3);
        rect(RAIL-16,-2.7,32,1.2,'#617180');
        if(n%3===0)rect(RAIL-23,-2.6,3.4,5.2,'#7190ac');
        if(n%6===0)rect(RAIL+20,-6,2.8,12,tint);
        if(n%18===9){
            c.scale(1,dir);
            poly([RAIL-6,-6,RAIL,0,RAIL+6,-6,RAIL+6,-1,RAIL,5,RAIL-6,-1],'#b6d6dfbb');
        }
        c.restore();
    }
    for(const r of [RAIL-10,RAIL+10]){
        arc(r,'#081526',6.4);
        arc(r,'#b1c8d8',3.4);
        arc(r-1,'#f4ffe2',1);
    }
    arc(RAIL+24,'#7a95ad',1.8);
    arc(RAIL-24,tint+'a0',1.6);
    if(boost!==undefined) {
        for(const center of [boost,boost+Math.PI]) {
            const start=center-BOOST_HALF,end=center+BOOST_HALF;
            arc(RAIL,'#007dff6b',43,start,end);
            for(const r of [RAIL-20,RAIL+20])arc(r,'#65eaff',4,start,end);
            for(let a=start+.08;a<end;a+=.115){
                c.save();c.rotate(a);c.scale(1,dir);
                poly([RAIL-9,-6,RAIL,0,RAIL+9,-6,RAIL+9,-1,RAIL,6,RAIL-9,-1],'#adffff');
                c.restore();
            }
        }
    }
    for(let i=0;i<8;i++){
        const a=i*TAU/8;
        c.save();c.rotate(a);rect(120,-8,71,16,'#172e48');rect(120,-7,71,2,'#42637d');
        for(let j=0;j<5;j++)rect(148+j*9,-7,4,14,'#0a1d33');
        rect(184,-3,8,6,tint);c.restore();
    }
    level(10,()=>circle(0,0,143,'#020915bb'));
    circle(0,0,143,gradient(-150,300,'#436b8a','#1b314c','#3b5570'));
    circle(0,0,140,'#08162a');
    arc(133,'#426482',1.6);
    circle(0,0,126,gradient(-135,280,'#163857','#0b1b33','#071427'));
    for(let n=0;n<72;n++){
        c.save();c.rotate(n*TAU/72);
        rect(129,-1.4,n%6?5:10,2.8,n%6?'#335571':tint);
        c.restore();
    }
    arc(121,tint+'85',1.5);
    for(const a of [0,Math.PI])arc(142,tint,3.4,a-.32,a+.32);
    c.restore();
}

function diamond(c,x,y,size) {
    const {poly,light}=brush(c);
    light(x,y,size*2.2,'#ffaa33',.45);
    for(const [r,color] of [[size+3,'#25172b'],[size,gold],[size*.48,'#7b3519']]) {
        poly([x-r,y,x,y-r,x+r,y,x,y+r],color);
    }
}

function wagon(c,p,angle,role,fragile=false,priority=false) {
    const {rect,line,poly,circle,light,gradient}=brush(c);
    const head=role==='engine', tail=role==='tail'||role==='free';
    const [top,mid,side,dark]=head ? ['#fff8df','#ffe0bd','#ea482a','#48182c'] :
        tail ? ['#fff5bc','#ffbb36','#ff7920','#833424'] : ['#b2efff','#47bce0','#2387bc','#1e3860'];
    // Elevation always faces the viewer, independently of track angle.
    function layer(z,fn) {
        c.save();c.translate(p.x,p.y-z);c.rotate(angle);fn();c.restore();
    }
    layer(0,()=>{
        rect(-24,-16,48,34,'#040815b8',6);
        rect(-27,-4,54,8,'#192539');
        for(const x of [-16,11])rect(x,-17,9,34,'#040c18',3);
        if(head) {
            const g=c.createLinearGradient(20,0,100,0);
            g.addColorStop(0,'#ffedafb0');g.addColorStop(1,'#ffdc6800');
            poly([18,-10,100,-30,101,30,18,10],g);
        }
        if (tail) light(0,0,45,'#fd980f',.55);
    });
    layer(3,()=>rect(-24,-16,48,32,'#05111c',6));
    for(const z of [6,10,14]){
        layer(z,()=>{
            if(head){
                rect(-24,-17,44,34,side,7);
                rect(2,-14,22,28,mid,9);
                rect(-18,-17,4,34,top);
            } else {
                rect(-23,-15,46,30,dark,3);
                rect(-22,-15,44,30,side,3);
                for(let k=-18;k<22;k+=7)rect(k,-15,2,30,dark);
            }
        });
    }
    layer(16,()=>{
        if(head){
            rect(-24,-16,42,32,top,6);
            rect(-23,-15,37,30,gradient(-15,30,top,mid,side),5);
            rect(0,-14,24,28,top,10);
            for(const sign of [-1,1]){
                poly([-24,sign*11,2,sign*11,19,sign*5,15,sign*10,3,sign*15,-24,sign*15],side);
            }
            rect(-3,-13,15,26,'#0c2235',5);
            rect(-1,-11,10,22,gradient(-11,22,'#6df5fa','#215776','#0f2038'),4);
            line(-1,4,8,-5,'#93ffff88',1.8);
            line(4,5,8,1,'#83edff66',1.2);
            rect(-19,-10,11,20,'#712839',2);
            for(let k=-7;k<10;k+=4)rect(-18,k,9,1.5,'#ff8b6e');
            rect(-23,-15,3,30,'#f6c54f',2);
            for(const sign of [-1,1]){
                circle(20,sign*8,3.7,white);light(21,sign*8,19,'#ffd26c',.9);
            }
        } else {
            rect(-23,-15,46,30,top,3);
            rect(-21.5,-13.5,43,27,gradient(-14,28,top,mid,mid,side),2);
            for(let k=-17;k<22;k+=6) {
                rect(k,-11,2,22,dark+'88',1);
                rect(k-1,-11,1,22,top+'bb');
            }
            rect(-21,-15,3.3,30,side);
            rect(17,-15,3.3,30,side);
            if(tail) {
                rect(-12,-12,24,24,'#472634',5);
                if(fragile) {
                    poly([-8,-6,6,-6,7,-1,3,2,0,2,0,6,5,6,5,8,-6,8,-6,6,-2,6,-2,2,-6,1],white);
                    line(0,-6,-2,-1,'#472634',2);
                } else {
                    for(const x of [-6,1])poly([x-2,-7,x+2,-7,x+7,0,x+2,7,x-2,7,x+3,0],gold);
                }
                for(const sign of [-1,1]){
                    circle(-23,sign*10,2.15,'#ff776d');
                    light(-23,sign*10,8,'#ff2929',.8);
                }
            }
        }
    });
    if(priority) {
        c.save();c.translate(p.x,p.y-(tail?32:16));c.scale(1,1/TILT);
        diamond(c,0,0,tail?10:8);
        c.restore();
    }
}

function landing(c,dock,time,active,label,bonus,open) {
    const {arc,rect,poly,circle,light,line}=brush(c);
    const half=dock.width/DOCK,soft=dock.perfect/DOCK;
    const tint=active?mint:bonus?gold:dock.glass?'#ffafdf':dock.magnetic?'#c986ff':cyan;
    c.save();c.rotate(dock.angle);
    function strip(r,w,color,extra=0){arc(r,color,w,-half-extra,half+extra);}
    strip(DOCK+8,46,'#041124',.024);
    strip(DOCK+6,42,'#2a526b',.02);
    strip(DOCK,40,tint,.02);
    strip(DOCK,35,'#0d233a',.014);
    strip(DOCK,31,tint+'2f');
    for(let a=-half+.018;a<half-.01;a+=.03){
        c.save();c.rotate(a);rect(DOCK-15,-1.6,31,3,'#0e2942');c.restore();
    }
    arc(DOCK,tint,30,-soft,soft);
    arc(DOCK+1,'#103b47',24,-soft*.78,soft*.78);
    for(const k of [-1,1]){
        c.save();c.rotate(k*half);
        rect(DOCK-22,-4,47,8,'#294d5d',2);
        rect(DOCK-22,-3,45,4,tint,2);
        circle(DOCK-21,0,4.5,white);light(DOCK-21,0,18,tint,.8);
        c.restore();
    }
    if (dock.magnetic) {
        for(let k=0;k<3;k++) {
            const r=DOCK-34-(k*14+time*19)%42;
            arc(r,'#c388fc88',2.8,-half-.08,half+.08);
        }
    }
    const pulse=Math.sin(time*4);
    for(const dx of [0,10]){
        c.save();c.translate(pulse*2.5,0);
        poly([DOCK-49+dx,-9,DOCK-45+dx,-9,DOCK-36+dx,0,DOCK-45+dx,9,DOCK-49+dx,9,DOCK-40+dx,0],tint);c.restore();
    }
    if(dock.gate!==undefined) {
        const signal=open?mint:'#ff665c';
        for(const sign of [-1,1]){
            c.save();c.rotate(sign*half);
            circle(DOCK+29,0,10,'#270e26');circle(DOCK+29,0,7,signal);
            light(DOCK+29,0,23,signal,.72);c.restore();
        }
        if(!open) {
            arc(DOCK+25,'#251222',10,-half,half);
            c.save();c.setLineDash([9,7]);arc(DOCK+25,signal,8,-half,half);c.restore();
        }
    }
    light(DOCK,0,50,tint,active?.65:.28);
    c.restore();
    // Counter-rotate and cancel rail foreshortening for the station number.
    c.save();c.translate(dock.x,dock.y);c.scale(1,1/TILT);
    circle(0,0,15.8,'#092136');
    c.strokeStyle=tint;c.lineWidth=2.7;c.beginPath();c.arc(0,0,15,0,TAU);c.stroke();
    if(bonus) {
        const vertices=[];
        for(let i=0;i<10;i++) {
            const p=point(i*TAU/10-Math.PI/2,i%2?5.8:12);
            vertices.push(p.x,p.y);
        }
        poly(vertices,gold);
    } else {
        c.fillStyle=white;c.font='900 19px Consolas, monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(label,0,1);
    }
    if(!open) {
        for(const k of [-1,1]){
            line(-9,k*9,9,-k*9,'#211026',9);
            line(-9,k*9,9,-k*9,'#ff736b',5);
        }
    }
    if(dock.priority)diamond(c,-24*Math.cos(dock.angle),-24*Math.sin(dock.angle),9);
    c.restore();
}

// A shrinking dial keeps the timer visible to players looking at the rails.
function nightSignals(c,train,dock,t) {
    const {arc,line,poly}=brush(c);
    if(!train.practice) {
        const start=-Math.PI/2;
        const ratio=train.remaining/train.limit;
        const tint=train.sentAt!==null?mint:train.remaining<=5?'#ff7d74':gold;
        arc(151,'#061323',10);
        arc(151,'#38425b',5);
        arc(151,tint,5,start,start+TAU*ratio);
        c.save();
        c.rotate(start+TAU*ratio);
        line(145,0,157,0,white,3.6);
        c.restore();
    }
    if(!dock.wind)return;
    c.save();
    c.scale(Math.sign(dock.wind),1);
    for(let i=0;i<24;i++) {
        const x=(i*79+t*Math.abs(dock.wind)*1.4)%1140-570;
        const y=i*187%560-280;
        if(Math.hypot(x,y)<350)continue;
        const len=16+i%5*7;
        line(x-len,y,x,y,'#a8f1ff65',2);
        if(i%3===0)poly([x-4,y-5,x+5,y,x-4,y+5],'#b4edfeaa');
    }
    c.restore();
}

function guidance(c,train,aim,t) {
    const {arc,line,circle,light,poly}=brush(c);
    const color=aim.hit?mint:aim.blocked?'#ff7970':gold;
    const dock=aim.alternate?train.dock.bonus:train.dock;
    const target=aim.alternate?aim.dock.bonus:aim.dock;
    if (aim.dock.moving) {
        for(const bay of [aim.dock,aim.dock.bonus].filter(Boolean)){
            const a=bay.angle,w=bay.width/DOCK;
            c.save();
            c.setLineDash([6,5]);arc(DOCK+29,'#fff4de',2.6,a-w,a+w);c.restore();
            const future=point(a,DOCK+29);
            circle(future.x,future.y,4.6,white);
        }
    }
    c.save();
    c.rotate(marker(train,aim.alternate));
    const w=target.width/DOCK;
    arc(RAIL-37,color,4,-w,w);
    arc(RAIL-37,white,5,-target.perfect/DOCK,target.perfect/DOCK);
    for(const sign of [-1,1]){
        c.save();c.rotate(sign*w);
        line(RAIL-45,0,RAIL-29,0,color,3);c.restore();
    }
    poly([RAIL-57,-7,RAIL-47,0,RAIL-57,7],color);
    c.restore();
    const last=aim.path.at(-1);
    c.save();
    c.lineWidth=3.8;c.strokeStyle=color;c.lineCap='round';c.lineJoin='round';
    c.setLineDash([6,10]);c.lineDashOffset=-t*29;
    c.beginPath();
    for (const p of aim.path) {
        if(Math.hypot(p.x-dock.x,p.y-dock.y)<18)break;
        c.lineTo(p.x,p.y);
    }
    c.stroke();c.restore();
    c.save();c.translate(last.x,last.y);c.scale(1,1/TILT);
    light(0,0,25,color,.5);
    arc(aim.hit?21:11,'#061322',5.5);arc(aim.hit?21:11,color,3.3);
    if (!aim.hit)circle(0,0,3.7,color);
    c.restore();
}

// A left-to-right instrument under the hub. Error is already signed for
// travel direction, so reverse routes read exactly like outbound routes.
function sight(c,aim) {
    const {rect,poly,line,light}=brush(c);
    const measure=alignment(aim);
    const offset=measure.offset*43,center=measure.center*43;
    const ink=aim.blocked?'#ff7c76':aim.perfect?white:aim.hit?mint:gold;
    c.save();c.translate(0,90);
    rect(-81,-5,162,10,'#050d1c',5);
    rect(-79,-2,158,4,'#4e6481',2);
    rect(-43,-4,86,8,aim.blocked?'#a44453':'#20937d',2);
    rect(-center,-4,2*center,8,aim.blocked?'#ff8379':'#89ffde',2);
    for(const x of [-43,0,43])line(x,-7,x,7,white,2);
    for(const s of [-1,1])for(const x of [55,67])line(s*x,-3,s*x,3,'#7793af',2);
    light(offset,0,15,ink,.66);
    c.translate(offset,0);c.lineWidth=2;c.strokeStyle='#061223';
    poly([-6,-14,6,-14,3,-6,0,-3,-3,-6],ink);c.stroke();
    line(0,-4,0,6,'#061422',7);line(0,-4,0,6,ink,3);
    c.restore();
}

function slipstream(c,train,t,pen) {
    const {line,arc}=pen;
    c.save();
    c.rotate(train.head);
    c.scale(1,train.dir);
    const boost=train.boost/.24;
    for(const side of [-1,1]){
        const radius=RAIL+side*18;
        const length=.11+boost*.17+(train.speed-170)*.00045;
        if(boost)arc(radius,'#63fbff95',4,-length-.07,-.05);
        for(let i=0;i<6;i++){
            const f=(i/6+t*2.4)%1;
            const a=-.05-f*length;
            const p=point(a,radius+side*f*8),q=point(a-.033,radius+side*f*12);
            c.globalAlpha=(1-f)*.9;
            line(p.x,p.y,q.x,q.y,boost?cyan:i%2?'#ff8634':'#ffe4a0',2.1);
        }
        c.globalAlpha=1;
    }
    c.restore();
}

export function mount(canvas) {
    const c=canvas.getContext('2d',{alpha:false});
    const bg=document.createElement('canvas'),bridge=document.createElement('canvas');
    let width=0,height=0,scale=1,current=-1;
    const pen=brush(c),{line,light,arc,circle}=pen;
    const economical=navigator.hardwareConcurrency<=2 || navigator.deviceMemory<=2;
    function resize(train) {
        const {id,route,dir}=train;
        const ratio=Math.min(window.devicePixelRatio||1,economical?1.25:2);
        const w=Math.max(1,Math.round(canvas.clientWidth*ratio));
        const h=Math.max(1,Math.round(canvas.clientHeight*ratio));
        if (width===w && height===h && current===id) return;
        width=canvas.width=bg.width=w;height=canvas.height=bg.height=h;
        current=id;
        // On compact, nearly square screens reserve the top and bottom
        // strips for the manifest and gate indicator.
        const safeHeight=w/ratio<540 && w/h>.97 && w/h<2 ? Math.max(h*.74,h-94*ratio) : h;
        scale=Math.min(w/742,h/584,safeHeight/554);
        const g=bg.getContext('2d');
        g.setTransform(scale,0,0,scale,w/2,h/2);
        const port=region(id);
        if(!port)harbor(g,w/scale,h/scale,id);
        else landscape(g,w/scale,h/scale,port,brush(g),seeded(629+id*131));
        // Center on whole pixels so the cached rails stay crisp on odd viewports.
        bridge.width=Math.ceil(scale*355)*2+w%2;bridge.height=Math.ceil(scale*280)*2+h%2;
        const rail=bridge.getContext('2d');
        rail.setTransform(scale,0,0,scale,bridge.width/2,bridge.height/2);
        structure(rail,port?skylines[port].tint:palettes[id][5],dir,route.boost);
    }
    return (train,aim,clock,still)=>{
        resize(train);
        const t=still?0:clock;
        c.setTransform(1,0,0,1,0,0);c.drawImage(bg,0,0);
        c.save();c.setTransform(scale,0,0,scale,width/2,height/2);
        portLife(c,width/scale,height/scale,region(train.id),t,pen);
        c.restore();
        c.drawImage(bridge,(width-bridge.width)/2,(height-bridge.height)/2);
        c.save();c.setTransform(scale,0,0,scale*TILT,width/2,height/2);
        const dock=train.dock;
        if (dock) {
            if(train.night)nightSignals(c,train,dock,t);
            const open=aim?.dock.open??train.flight?.gateOpen??dock.open;
            landing(c,dock,t,aim?.hit&&!aim.alternate,train.index+1,false,open);
            if(dock.bonus)landing(c,dock.bonus,t,aim?.bonus,train.index+1,true,open);
            if(aim)guidance(c,train,aim,t);
            if(aim && train.state!=='ready')sight(c,aim);
        }
        const last=train.results.at(-1);
        if(last && !still && train.time-last.tick/HZ<.75){
            const age=train.time-last.tick/HZ;
            const power=1-age/.75, color=last.bonus?gold:last.hit?mint:'#ff7866';
            c.save();
            c.globalAlpha=Math.min(1,power*1.65);
            const bay=last.dock;
            if(last.hit) {
                // Settle the car into the bay, then leave its score in the manifest.
                const f=Math.min(1,age/.22);
                c.save();
                c.rotate(bay.angle);
                arc(DOCK,'#198c7b',39,-bay.width/DOCK,bay.width/DOCK);
                arc(DOCK-17,mint,3,-bay.width/DOCK,bay.width/DOCK);
                c.restore();
                const landed={x:last.x+(bay.x-last.x)*f,y:last.y+(bay.y-last.y)*f};
                wagon(c,landed,bay.angle+train.dir*Math.PI/2,'wagon');
            }
            c.translate(last.x,last.y);
            c.globalAlpha=power;
            arc(15+age*70,color,3);
            for(let i=0;i<20;i++){
                const a=i*2.4;
                const r=10+age*(40+(i%5)*23);
                const q=point(a,r),u=point(a,r+4+power*11);
                line(q.x,q.y,u.x,u.y,color,2.6);
            }
            c.scale(1,1/TILT);
            c.font='900 23px Consolas, monospace';c.textAlign='center';c.lineWidth=5;
            c.strokeStyle='#071125';c.fillStyle=color;
            const amount=last.hit?'+'+last.points:train.relay?'−'+(last.dock.priority?2:1):'×';
            const lift=last.y<-192?40+age*21:-31-age*30;
            c.strokeText(amount,0,lift);c.fillText(amount,0,lift);
            c.restore();
        }
        if(train.flight) {
            const car=train.flight;
            if(!still && car.path.length>1) {
                const color=dock.magnetic?'#c5a3ff':gold;
                for(let i=1;i<car.path.length;i++){
                    const p=car.path[i-1],q=car.path[i],f=i/car.path.length;
                    line(p.x,p.y,q.x,q.y,color+'70',f*7);
                    line(p.x,p.y,q.x,q.y,'#fffad5bb',f*2);
                }
            }
            if(!still)car.path.forEach(({x,y},i)=>{
                const intensity=(i+1)/car.path.length;
                light(x,y,14*intensity,'#ff971c',intensity*.24);
                circle(x,y,2*intensity,'#ffdf8277');
            });
            wagon(c,car,Math.atan2(car.vy,car.vx),'free',dock.glass,dock.priority);
        }
        if(!still && train.state!=='ready')slipstream(c,train,t,pen);
        const cars=[];
        for(let i=0;i<=train.left;i++) {
            const a=train.head-train.dir*i*GAP;
            const p=point(a);
            if(i>0)line(p.x,p.y,cars[i-1].p.x,cars[i-1].p.y,'#aac0c7',6);
            const role=!i?'engine':i===train.left&&!train.flight?'tail':'wagon';
            const priority=i>0 && train.route.priority?.includes(train.total-i+1);
            cars.push({p,a,role,priority});
        }
        cars.sort((a,b)=>a.p.y-b.p.y);
        for(const {p,a,role,priority} of cars) {
            wagon(c,p,a+train.dir*Math.PI/2,role,role==='tail'&&dock?.glass,priority);
        }
        c.restore();
        globalThis.CashArcadeNeon?.apply(canvas,{strength:.48,threshold:.59,spread:.68});
    };
}
