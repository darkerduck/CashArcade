import {centre,rectangle,point,clamp} from './geometry.js';
import {materials,districts} from './sites.js';
import {HZ,preview} from './engine.js';
import {hints} from './tips.js';

const tau=2*Math.PI,depth=1.28;
const ink='#091734',mint='#72ffe6',gold='#ffce65',coral='#ff6e55';
const hex=n=>'#'+n.toString(16).padStart(6,'0');
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const transform=([x,y,a],p,c={x:0,y:0})=>point(x+(p.x-c.x)*Math.cos(a)-(p.y-c.y)*Math.sin(a),y+(p.x-c.x)*Math.sin(a)+(p.y-c.y)*Math.cos(a));

// Orthographic projection. All inputs are unprojected onto the visible cutting plane.
// The Z axis is depth, Y is vertical. Dimensions of the bridge never change with orbit.
export class Lens{
    constructor(site,width,height,yaw=0,pitch=.17){
        this.cx=site.spec.span/2;this.cy=(site.limit-2.45)/2;
        this.width=width;this.height=height;this.yaw=yaw;this.pitch=pitch;
        this.co=Math.cos(yaw);this.si=Math.sin(yaw);this.up=Math.sin(pitch);this.front=Math.cos(pitch);
        this.unit=Math.min(width/(site.spec.span+10),height/(site.limit+4.65+this.up*Math.abs(this.si)*site.spec.span));
    }
    screen(x,y,z=depth){
        const u=x-this.cx,w=y-this.cy;
        return point(this.width/2+this.unit*(u*this.co-z*this.si),
            this.height/2+this.unit*(-w*this.front+(u*this.si+z*this.co)*this.up));
    }
    world(x,y,z=depth){
        const u=((x-this.width/2)/this.unit+z*this.si)/this.co;
        const w=((this.height/2-y)/this.unit+(u*this.si+z*this.co)*this.up)/this.front;
        return point(this.cx+u,this.cy+w);
    }
}
function path(c,ps,fill,stroke,width=1,close=true){
    c.beginPath();
    ps.forEach(({x,y},i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(close)c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function line(c,a,b,color,width=1){path(c,[a,b],null,color,width,false);}
function dot(c,p,r,fill,border,w=1){
    c.beginPath();c.arc(p.x,p.y,r,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(border){c.strokeStyle=border;c.lineWidth=w;c.stroke();}
}
function label(c,p,t,color='#fff',size=12){
    c.font='bold '+size+'px "Segoe UI", "Microsoft JhengHei", sans-serif';
    c.textBaseline='middle';c.textAlign='center';c.fillStyle=color;c.fillText(t,p.x,p.y);
}
function ramp(c,top,bottom,a,b){
    const g=c.createLinearGradient(0,top,0,bottom);g.addColorStop(0,a);g.addColorStop(1,b);return g;
}
function glow(c,p,r,color){
    const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');dot(c,p,r,g);
}
function prism(c,lens,poly,back,front,face,side,top,border){
    const project=z=>poly.map(p=>lens.screen(p.x,p.y,z));
    const a=project(back),b=project(front);
    for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        const dx=poly[j].x-poly[i].x,dy=poly[j].y-poly[i].y;
        if(dy*lens.si*lens.front-dx*lens.up < -1e-6)continue;
        path(c,[a[i],a[j],b[j],b[i]],dx<-.01?top:side,border,.7);
    }
    path(c,b,face,border,.9);
}
// Silhouettes stay on the horizon. Lower contrast keeps them out of the cutting plane.
function skyline(c,w,h,zone,accent){
    const size=Math.min(h,w*.74),r=rng(190+zone);
    c.save();
    c.translate(0,h);c.scale(size,size);
    const width=w/size,night='#102441',edge='#35516f',lamp='#ff925b';
    const beam=(a,b,d=.006,t=night)=>line(c,point(...a),point(...b),t,d);
    const light=(x,y,color=lamp)=>{glow(c,point(x,y),.014,color+'80');dot(c,point(x,y),.0035,color);};
    if(zone===1){
        for(let i=0;i<3;i++){
            const col=['#1e475c','#163b50','#0d273d'][i];
            c.fillStyle=col;
            for(let x=-.04;x<width+.05;x+=.009+.022*r()){
                const hill=.23+.07*Math.cos(x*7+i*.75)+.1*Math.abs(x/width-.5)-i*.056;
                const y=-hill-.08*r(),k=.011+.014*r();
                c.fillRect(x-k,y+.074,2*k,.32);
                for(let j=0;j<3;j++)path(c,[point(x,y+j*.023),point(x-k*(1+.22*j),y+.068+j*.023),point(x+k*(1+.22*j),y+.068+j*.023)],col);
            }
        }
    }else if(zone===4){
        for(let x=.08;x<width;x+=.28+.16*r()){
            const y=-.38-r()*.21,base=r()*Math.PI;
            path(c,[point(x-.016,0),point(x-.004,y),point(x+.004,y),point(x+.016,0)],night);
            for(let i=0;i<3;i++){
                const a=base+tau*i/3;
                const rotor=(u,v)=>point(x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a));
                path(c,[rotor(0,0),rotor(.043,-.013),rotor(.131,-.008),rotor(.062,.003)],night,edge,.001);
            }
            dot(c,point(x,y),.012,edge);light(x,y);
        }
    }else if(zone===3){
        // Distant viaduct.
        const left=width*.15,right=width*.85;
        beam([0,-.24],[width,-.24],.03);
        for(const x of [left,right]){
            for(const d of [-1,1])beam([x+.035*d,0],[x+.016*d,-.54],.018);
            for(const y of [-.39,-.49])beam([x-.026,y],[x+.026,y],.01);
            light(x,-.55);
        }
        for(let x=.02;x<width;x+=.039){
            const f=(x-left)/(right-left),y=-.315-.19*(2*f-1)**2;
            if(f>=0&&f<=1)beam([x,y],[x,-.24],.0035);
            light(x,-.257,accent);
        }
        c.beginPath();c.moveTo(0,-.24);c.lineTo(left,-.505);c.quadraticCurveTo(width*.5,-.125,right,-.505);c.lineTo(width,-.24);
        c.strokeStyle=night;c.lineWidth=.009;c.stroke();
    }else if(zone===5){
        for(const [f,y] of [[.14,-.52],[.53,-.42],[.86,-.6]]){
            const x=width*f;
            beam([x,0],[x,y-.12],.009);
            for(let i=0;i<7;i++){
                const b=.066-i*.005;
                c.fillStyle=night;c.fillRect(x-b,y*i/7-.08,b*2,.087);
                c.fillStyle=accent+'88';c.fillRect(x-b,y*i/7-.08,b*2,.003);
                beam([x-b+.009,y*i/7],[x-b+.009,y*i/7-.076],.003,edge);
            }
            light(x,y-.12);
        }
    }else{
        for(const [f,d,y] of [[.12,1,-.45],[.87,-1,-.36],...(zone===2?[[.48,1,-.53]]:[])]){
            c.save();c.translate(width*f,0);c.scale(d,1);
            for(const k of [-.015,.015])beam([k,0],[k,y-.037],.011);
            for(let a=0;a>y;a-=.046){
                beam([-.015,a],[.015,a-.046]);beam([.015,a],[-.015,a-.046],.003,edge);
            }
            beam([-.08,y],[.242,y],.016);beam([-.08,y],[-.01,y-.082]);beam([-.01,y-.082],[.2,y],.005);
            beam([-.01,y],[-.01,y-.082],.01);light(-.01,y-.082);light(.242,y);
            for(const x of [.166,.183])beam([x,y],[x,y+.104],.003);
            c.fillStyle=night;c.fillRect(.134,y+.1,.082,.04);c.fillRect(-.071,y,.048,.036);
            c.fillStyle='#ffc97ba6';c.fillRect(-.066,y+.007,.03,.009);c.restore();
        }
    }
    c.restore();
}
function overhead(c,l,site){
    const pins=site.links.filter(t=>t.a.y>2).map(t=>t.a);
    if(!pins.length)return;
    const y=pins[0].y,lo=Math.min(...pins.map(p=>p.x))-.44,hi=Math.max(...pins.map(p=>p.x))+.44;
    const p=(x,h,z=depth)=>l.screen(x,h,z);
    const u=l.unit;
    // Dark truss and pulleys remain visible when a rope is severed.
    for(const h of [0,.25]){
        line(c,p(lo,y+h),p(hi,y+h),'#11253c',.14*u);
        line(c,p(lo,y+h),p(hi,y+h),'#627fa0',.063*u);
    }
    for(let x=lo;x<hi;x+=.58){
        const mid=Math.min(x+.29,hi);
        line(c,p(x,y),p(mid,y+.25),'#557390',.067*u);
        line(c,p(mid,y+.25),p(Math.min(hi,x+.58),y),'#557390',.067*u);
    }
    for(const x of [lo,hi])line(c,p(x,y),p(x,y+5),'#7085a590',Math.max(1,u*.042));
    for(const pin of pins)dot(c,p(pin.x,y),Math.max(5,.17*u),'#24344e','#9abbdb',1.5);
}
function sky(c,l,site){
    const {width:w,height:h}=l;
    const r=rng(3103+site.spec.zone);
    const accent=hex(districts[site.spec.zone][2]),haze=hex(districts[site.spec.zone][3]);
    const y=l.screen(l.cx,0,0).y;
    const horizon=Math.min(h*.74,y);
    const bg=ramp(c,0,horizon,'#071431',haze);
    bg.addColorStop(.53,'#183765');
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    const sun=point(.74*w,horizon*.44);
    glow(c,sun,w*.24,accent+'50');
    dot(c,sun,Math.min(h*.08,w*.045),'#f6f8fae5');
    for(let j=0;j<110;j++)dot(c,point(r()*w,r()*horizon*.66),.3+r(),r()>.6?'#d3eeff99':'#d3eeff4d');
    for(let i=0;i<2;i++){
        const pts=[point(0,horizon)];
        for(let x=0;x<=w+60;x+=34)pts.push(point(x,horizon*(.56+i*.12+.21*r())));
        pts.push(point(w+60,horizon));path(c,pts,i?'#142951':'#263e68');
    }
    for(let i=0;i<2;i++){
        for(let x=-10;x<w;){
            const b=12+31*r(),height=(.14+r()*.43)*horizon*[.73,.33,.64,.49,.45,.97][site.spec.zone]*(.67+Math.abs(x/w-.5)*.7)*(1-i*.3);
            const top=horizon-height;
            c.fillStyle=i?'#0c2043':'#19315a';c.fillRect(x,top,b,height+2);
            c.fillRect(x+b*.36,top-6,b*.3,7);
            if(r()>.69){
                c.fillRect(x+b/2,top-21,1.2,19);dot(c,point(x+b/2,top-21),1.6,coral);
            }
            for(let k=x+4;k<x+b-4;k+=5)for(let t=top+5;t<horizon-1;t+=7){
                if(r()<.38){c.fillStyle=r()>.62?'#ffc46f9e':accent+'6c';c.fillRect(k,t,2.3,2.7);}
            }
            x+=b+r()*5;
        }
    }
    skyline(c,w,horizon,site.spec.zone,accent);
    c.fillStyle=ramp(c,horizon*.65,horizon,'#394b7800',haze+'99');c.fillRect(0,horizon*.65,w,horizon*.35);
    c.fillStyle=ramp(c,horizon,h,'#236686','#061d39');c.fillRect(0,horizon,w,h-horizon);
    for(let i=0;i<260;i++){
        const x=r()*w;
        c.fillStyle=Math.abs(x-sun.x)<w*.05?'#9ff7fe80':r()>.4?accent+'50':'#a3cbe535';
        c.fillRect(x,horizon+r()*(h-horizon),2+29*r(),.5+r());
    }
    // Receding construction grid and reflected light on the water.
    c.fillStyle='#0616363b';c.fillRect(0,0,w,h);
    c.save();
    c.globalAlpha=.18;
    for(let x=-18;x<site.spec.span+18;x++)line(c,l.screen(x,-4),l.screen(x,site.limit+5),'#93cafa70');
    for(let t=-4;t<site.limit+5;t++)line(c,l.screen(-18,t),l.screen(site.spec.span+18,t),'#93cafa70');
    c.restore();
}
function shore(c,l,site){
    const rand=rng(414),s=site.spec.span;
    const p=(x,y,z)=>l.screen(x,y,z),u=l.unit;
    for(const [left,right,y] of site.ground){
        const bank=y===0;
        const z=bank?1.95:1.42;
        const shape=rectangle(left,-17,right,y);
        prism(c,l,shape,-z,z,bank?'#253c5b':'#495670','#0d2038','#3e526e','#17253e');
        c.save();c.clip();
        for(let i=0;i<((right-left)*2);i++){
            const x=left+i*.57;
            const h=1+rand()*2.4,dy=-.28-rand()*.36+y;
            const col=['#1d3351','#17304d','#263e5b','#142640'][i%4];
            path(c,[p(x,dy,z),p(x+.48,dy,z),p(x+.46,dy-h,z),p(x+.23,dy-h-.33,z),p(x,dy-h,z)],col);
            line(c,p(x,dy-.24,z),p(x,dy-h,z),'#7798b23d',1.5);
        }
        c.restore();
        if(bank){
            prism(c,l,rectangle(left,-.36,right,.015),-z,z,'#1a243e','#35506c','#34435a','#819bb0');
            for(let x=left+.22;x<right-.3;x+=.91)line(c,p(x,0,0),p(x+.52,0,0),'#ffe2a0',Math.max(1.5,u*.08));
            for(let x=left+.1;x<right-.18;x+=.48){
                line(c,p(x,-.29,z),p(x+.18,-.055,z),gold,Math.max(2,u*.18));
            }
            for(const d of [-1.6,1.6])line(c,p(left,0,d),p(right,0,d),'#b9e7ff',1.6);
        }else{
            prism(c,l,rectangle(left,y-.3,right,y),-z,z,'#52647a','#425476','#7189a2','#b2cadd');
            line(c,p(left,y-.1,z),p(right,y-.1,z),mint,2.5);
        }
    }
    const a=p(s+1.24,.06,-1.4),b=p(s+1.24,1.62,-1.4);
    line(c,a,b,'#a8dde4',2.4);
    const w=Math.max(18,.85*u);
    path(c,[b,point(b.x+w,b.y+w*.2),point(b.x,b.y+w*.58)],mint);
    glow(c,b,24,'#67ffdf72');
    for(let i=0;i<2;i++){
        const x=s+1.67+i*.65;
        const col=i?'#d14d2e':'#ff852e';
        path(c,[p(x,0,1),p(x+.17,.56,1),p(x+.34,0,1)],col);
        line(c,p(x+.08,.22,1),p(x+.26,.22,1),'#fff4d1',Math.max(2,.085*u));
    }
}

function tower(c,l,piece,pose){
    const {mat,poly}=piece,cent=centre(poly),s=l.unit;
    const project=(x,y,z=depth)=>{
        const p=transform(pose,point(x,y),cent);
        return l.screen(p.x,p.y,z);
    };
    const points=poly.map(p=>transform(pose,p,cent));
    const base=hex(materials[mat].tint);
    prism(c,l,points,-depth,depth,base,'#375675','#5c7793','#bbdefa');
    c.save();c.clip();
    const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y);
    const a=Math.min(...xs),b=Math.max(...xs),d=Math.min(...ys),e=Math.max(...ys);
    const horizontal=b-a>e-d;
    const xy=(u,v)=>horizontal?project(u,d+v):project(a+v,u);
    const start=horizontal?a:d,end=horizontal?b:e;
    const frame=mat==='wood'?'#613527':mat==='stone'?'#405677':'#163558';
    const tint=mat==='wood'?'#ffdf87':mat==='stone'?'#d5e3f6':'#83f5ff';
    const rand=rng(9+piece.id);
    for(let u=start;u<end;u+=.84){
        if(mat==='steel'){
            path(c,[xy(u,.1),xy(u+.77,.1),xy(u+.77,.71),xy(u,.71)],'#164575');
            for(let i=0;i<3;i++)for(let j=0;j<2;j++){
                const v=.14+i*.195,q=u+.04+j*.37;
                path(c,[xy(q,v),xy(q+.298,v),xy(q+.298,v+.15),xy(q,v+.15)],rand()>.15?'#4fc9ed':'#ffeea4');
            }
        }else if(mat==='wood'){
            line(c,xy(u,.17),xy(u+.7,.17),'#ffcf7999',.04*s);
            line(c,xy(u,.58),xy(u+.82,.58),'#6b3b2d88',.035*s);
        }else{
            line(c,xy(u+.1,.35),xy(u+.23,.22),'#d8dee8a6',.047*s);
            line(c,xy(u+.23,.22),xy(u+.48,.31),'#d8dee8a6',.047*s);
        }
        line(c,xy(u,.02),xy(u,.8),frame,.08*s);
        line(c,xy(u,.08),xy(u+.84,.72),frame,.075*s);
        line(c,xy(u,.08),xy(u+.84,.72),tint,.026*s);
    }
    for(const j of [.05,.75]){
        line(c,xy(start,j),xy(end,j),frame,.11*s);
        line(c,xy(start,j),xy(end,j),tint,.032*s);
    }
    c.restore();
    path(c,points.map(p=>l.screen(p.x,p.y)),null,tint,1.45);
}
function truck(c,l,pose,index,heavy){
    const [body,...wheels]=pose;
    const p=(x,y,z=.6)=>{
        const pt=transform(body,point(x,y));
        return l.screen(pt.x,pt.y,z);
    };
    const box=(x,y,w,h,d,front,side,top)=>{
        const poly=rectangle(x,y,x+w,y+h).map(pt=>transform(body,pt));
        prism(c,l,poly,-d,d,front,side,top,'#0a182b');
    };
    const u=l.unit;
    const paint=heavy?'#ff6a38':index===1?'#c1e3e9':'#ffbc2d';
    for(const [x,y] of wheels){
        dot(c,l.screen(x,y,-.58),u*.32,'#081425','#293a54',1.1);
        line(c,l.screen(x,y,-.58),l.screen(x,y,.58),'#12253a',u*.27);
    }
    box(-1,-.28,2,.28,.59,'#15243a','#263651','#526279');
    box(-.95,-.04,1.08,heavy ? .82 : .56,.57,heavy?'#b44a32':'#4e6e84','#30475b','#7f9bb2');
    box(.16,-.11,.79,.8,.59,paint,'#b76e15','#ffdf82');
    path(c,[p(.32,.24),p(.32,.59),p(.84,.59),p(.91,.24)],'#183447','#62879b',1);
    line(c,p(.34,.52),p(.75,.52),'#a4e8ff',.052*u);
    for(let i=0;i<4;i++){
        const x=-.86+i*.24;
        line(c,p(x,.01),p(x,heavy ? .68 : .43),heavy?'#ffae69':'#96bed0',.065*u);
    }
    box(.3,.7,.28,.11,.27,'#ff6e2d','#ff9f4a','#ffeba0');
    const lamp=p(.45,.76,.27);
    glow(c,lamp,u*.46,'#ff8e328f');
    dot(c,lamp,u*.058,'#fff4aa');
    path(c,[p(.92,.06),p(2.45,-.35),p(2.45,-.66)],'#ffe88a40');
    if(l.si>0){
        path(c,[p(.96,.25,-.47),p(.96,.6,-.47),p(.96,.6,.5),p(.96,.25,.5)],'#112b40','#4d718d',1);
        line(c,p(.96,.52,-.45),p(.96,.52,.48),'#83cede',u*.041);
        for(const h of [-.05,.04,.13])line(c,p(.96,h,-.3),p(.96,h,.3),'#273043',.05*u);
        dot(c,p(.96,.05,-.49),u*.07,'#fff9ba');
    }
    line(c,p(.2,.12),p(.33,.12),'#243956',.05*u);
    line(c,p(-1,-.15),p(-.92,-.15),'#ff664a',.09*u);
    dot(c,p(.93,.05),u*.08,'#fffdd8');
    for(const wheel of wheels){
        const [x,y,a]=wheel;
        const q=l.screen(x,y,.7);
        c.save();c.translate(q.x,q.y);
        c.transform(l.co,l.si*l.up,0,l.front,0,0);c.translate(-q.x,-q.y);
        dot(c,q,u*.32,'#09172a','#475c74',1.5);
        dot(c,q,u*.193,'#4d596a','#c8d6de',1);
        line(c,q,point(q.x+u*.14*Math.cos(a),q.y-u*.14*Math.sin(a)),paint,u*.055);
        dot(c,q,u*.064,paint);c.restore();
    }
}
function bonds(c,l,plan,pose,ghost){
    const {site,broken,raised,detonated}=plan;
    const project=p=>l.screen(p.x,p.y);
    const u=l.unit;
    site.links.forEach(({a,b,kind},i)=>{
        if(!ghost&&broken.has(i))return;
        const x=project(a),y=project(pose?.lines.find(r=>r[0]===i)?.[1]||b);
        const tint=kind==='tie'?'#89d9ff':gold;
        const width=kind==='brace'?Math.max(4,.16*u):Math.max(2,.07*u);
        line(c,x,y,'#081930',width+3);line(c,x,y,tint,width);
        if(kind==='brace'){
            c.save();c.setLineDash([Math.max(3,.12*u),Math.max(4,.17*u)]);
            line(c,x,y,'#754529',width*.74);c.restore();
        }
        for(const q of [x,y]){
            dot(c,q,Math.max(4,u*.13),ink,tint,1.8);dot(c,q,Math.max(1.5,u*.047),tint);
        }
        if(ghost&&broken.has(i))crossOut(c,x,y);
    });
    site.charges.forEach(({p,mount},i)=>{
        if(!ghost&&detonated.has(i))return;
        const a=project(p),r=Math.max(7,u*.29);
        line(c,a,project(mount),'#fac0a9',2);
        glow(c,a,r*2.7,'#ff543982');
        dot(c,a,r,'#b43832','#ff9075',2);label(c,a,'✹','#fff5b5',r*1.65);
        if(ghost&&detonated.has(i))crossOut(c,a,a);
    });
    site.props.forEach(({a,b,x},i)=>{
        if(raised.has(i)){
            prism(c,l,rectangle(x-.52,-8,x+.52,-.795),-1.24,1.24,'#337381','#29495d','#6bafb6','#81edeb');
            for(let y=-1;y>-5;y-=.4)line(c,l.screen(x-.38,y),l.screen(x+.38,y),mint,1.6);
        }else if(ghost){
            const aa=project(a),bb=project(b);
            line(c,aa,bb,'#073543',9);line(c,aa,bb,mint,4);
            dot(c,bb,Math.max(7,.23*u),'#183842',mint,1.5);
            label(c,bb,'↑',mint,Math.max(12,.4*u));
        }
    });
    if(ghost)site.seams.forEach(({p})=>{
        const a=project(p);
        dot(c,a,Math.max(5,.18*u),ink,coral,1.6);
        label(c,a,'!',coral,Math.max(10,.29*u));
    });
}
function crossOut(c,x,y){
    const p=point((x.x+y.x)/2,(x.y+y.y)/2);
    dot(c,p,9,ink,mint,1.2);label(c,p,'×',mint,16);
}
function stroke(c,l,[a,b],type,index){
    const q=l.screen(a.x,a.y),p=l.screen(b.x,b.y);
    const color={hint:'#fff1a8',valid:mint,invalid:coral,cut:gold,mark:'#91dfff'}[type];
    c.save();
    if(type==='hint'||type==='mark')c.setLineDash([6,5]);
    line(c,q,p,'#071b2d',5);line(c,q,p,color,2.6);
    c.restore();
    dot(c,p,4,color,ink,1.1);dot(c,q,index?9:5,ink,color,1.6);
    if(index)label(c,q,String(index),color,11);
}
function particles(c,l,plan,step){
    const t=step/HZ,rand=rng(193);
    if(t>.95)return;
    const sources=plan.cuts.map(({line:[a,b]})=>point((a.x+b.x)/2,(a.y+b.y)/2));
    for(const p of sources){
        const a=l.screen(p.x,p.y);
        glow(c,a,46*(1-t),'#ffac326a');
        for(let i=0;i<24;i++){
            const v=(rand()-.5)*6,h=rand()*6;
            const q=l.screen(p.x+v*t,p.y+h*t-t*t*8);
            const b=1+rand()*3;
            c.fillStyle=i%3?'#ffce5c':'#c6d1d5';
            c.fillRect(q.x,q.y,b*(1-t),b*(1-t));
        }
    }
}

export class Scene{
    constructor(canvas){
        this.canvas=canvas;this.ctx=canvas.getContext('2d');
        this.bg=document.createElement('canvas');
        this.yaw=-.18;this.pitch=.18;
    }
    look(yaw,pitch){
        this.yaw=clamp(yaw,-.7,.7);this.pitch=clamp(pitch,0,.56);
    }
    point(x,y){
        const r=this.canvas.getBoundingClientRect();
        return this.lens.world(x-r.left,y-r.top);
    }
    draw(plan,pose,{guide=false,drag=null,cursor=null,quiet=false}={}){
        const {canvas,ctx:c,bg}=this,{site}=plan;
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(!w||!h)return;
        const dpr=Math.min(2,devicePixelRatio||1);
        const l=new Lens(site,w,h,this.yaw,this.pitch);
        const key=[w,h,dpr,this.yaw,this.pitch].join(':');
        if(this.bgKey!==key||site!==this.site){
            this.bgKey=key;this.site=site;
            canvas.width=bg.width=Math.round(w*dpr);canvas.height=bg.height=Math.round(h*dpr);
            const layer=bg.getContext('2d');
            layer.scale(dpr,dpr);sky(layer,l,site);overhead(layer,l,site);shore(layer,l,site);
        }
        this.lens=l;
        c.setTransform(1,0,0,1,0,0);c.drawImage(bg,0,0);
        c.scale(dpr,dpr);c.lineJoin='round';c.lineCap='round';
        const s=site.spec.span;
        if(!pose){
            const a=l.screen(0,0),b=l.screen(s,0);
            c.save();c.setLineDash([7,6]);line(c,a,b,'#6fffea9e',1.7);c.restore();
            const p=l.screen(s/2,-.64);
            const tag=s.toFixed(1)+' m';
            c.fillStyle='#07142abf';c.fillRect(p.x-27,p.y-10,54,20);
            label(c,p,tag,mint,12);
        }
        plan.pieces.forEach((block,i)=>{
            const t=centre(block.poly);
            const coords=pose?.blocks[i]||[t.x,t.y,0];
            if(coords[1]>-12)tower(c,l,block,coords);
        });
        bonds(c,l,plan,pose,!pose);
        if(!pose){
            site.supports.forEach(({p,d})=>{
                const a=l.screen(p.x,p.y);
                dot(c,a,Math.max(6,l.unit*.18),ink,mint,2);
                dot(c,a,2.3,mint);
                const b=l.screen(p.x+d*1.72,site.limit*.68);
                c.save();c.translate(b.x,b.y);c.scale(d,1);
                for(const j of [-7,1])path(c,[point(j,-7),point(j+6,0),point(j,7)],null,mint,2.7,false);
                c.restore();
            });
            if(site.spec.excess){
                const drop=site.spec.layout==='drop',right=site.spec.layout==='right';
                const reach=site.spec.layout==='twin'?site.mid-.08:s-.13;
                const mark=drop?[point(s-.08,site.blocks[0].poly[0].y-.29),point(s-.08,site.blocks[0].poly[2].y+.29)]:
                    right?[point(s-1.07,reach),point(s+.27,reach)]:[point(-.27,reach),point(1.07,reach)];
                stroke(c,l,mark,'mark');
            }
            if(guide)hints(site.spec).forEach((ln,i)=>stroke(c,l,ln,'hint',i+1));
            plan.cuts.forEach(({line},i)=>stroke(c,l,line,'cut',i+1));
            if(drag)stroke(c,l,drag,preview(plan,drag)?'valid':'invalid');
            if(cursor){
                const p=l.screen(cursor.x,cursor.y);
                dot(c,p,8,'#15244077','#fff',1.8);
                line(c,point(p.x-13,p.y),point(p.x+13,p.y),'#fff',1.4);
                line(c,point(p.x,p.y-13),point(p.x,p.y+13),'#fff',1.4);
            }
        }
        if(!pose?.cars.length)truck(c,l,[[-3.15,.84,0],[-3.735,.337,0],[-2.565,.337,0]],0,false);
        else pose.cars.forEach((car,i)=>{
            if(car[0][1]>-7)truck(c,l,car,i,site.spec.loads[i]>2);
        });
        if(pose&&!quiet)particles(c,l,plan,pose.step);
        if(pose?.cracks.some(Boolean)){
            pose.cracks.forEach((broken,i)=>{
                if(!broken)return;
                const m=site.seams[i];
                const idx=plan.pieces.findIndex(p=>p.id===m.a);
                const p=transform(pose.blocks[idx],m.p,centre(plan.pieces[idx].poly));
                const q=l.screen(p.x,p.y);
                glow(c,q,29,'#ff663ca1');label(c,q,'✷',gold,24);
            });
        }
        if(!quiet&&(!pose||pose.step<75)&&navigator.hardwareConcurrency>2)
            globalThis.CashArcadeNeon?.apply(canvas,{strength:.18,scale:5,spread:.6,threshold:.65});
    }
}
