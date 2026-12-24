import { DIRECTIONS, laserState, pointKey } from './engine.mjs';

export const WIDTH=850, HEIGHT=700, TILE=44, LEFT=51, TOP=58;
const center=p=>({x:LEFT+(p.x+.5)*TILE,y:TOP+(p.y+.5)*TILE});
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);

// Board-edge bus traces (left and right) that live light pulses travel along.
const EDGE_TRACES=Array.from({length:6},(_,i)=>{
  const y=120+i*72;
  return [
    [[0,y],[17,y],[30,y+13],[30,y+34],[46,y+50]],
    [[WIDTH,y+25],[WIDTH-17,y+25],[WIDTH-31,y+39],[WIDTH-31,y+64]],
  ];
}).flat();

function hexRgb(hex){
  const m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex||''));
  return m?[parseInt(m[1],16),parseInt(m[2],16),parseInt(m[3],16)]:[67,230,255];
}
function rgba(hex,a){
  const [r,g,b]=hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function radialGlow(ctx,x,y,r0,r1,hex,a0,a1=0){
  const g=ctx.createRadialGradient(x,y,r0,x,y,r1);
  g.addColorStop(0,rgba(hex,a0));
  g.addColorStop(.55,rgba(hex,a0*.38));
  g.addColorStop(1,rgba(hex,a1));
  ctx.fillStyle=g;
  ctx.beginPath();ctx.arc(x,y,r1,0,Math.PI*2);ctx.fill();
}
function along(points,t){
  const segs=[];let total=0;
  for(let i=1;i<points.length;i++){
    const l=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    segs.push(l);total+=l;
  }
  let d=((t%1)+1)%1*total;
  for(let i=0;i<segs.length;i++){
    if(d<=segs[i]){
      const k=segs[i]?d/segs[i]:0;
      return [mix(points[i][0],points[i+1][0],k),mix(points[i][1],points[i+1][1],k)];
    }
    d-=segs[i];
  }
  return points.at(-1);
}
function rounded(ctx,x,y,w,h,r=7){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function diamond(ctx,x,y,r){ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();}
function hex(ctx,x,y,r,angle=0){
  ctx.beginPath();
  for(let i=0;i<6;i++){
    const a=angle+i*Math.PI/3;
    const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;
    i?ctx.lineTo(px,py):ctx.moveTo(px,py);
  }
  ctx.closePath();
}

export class Renderer {
  constructor(canvas){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.cache=null;
    this.cacheKey='';
    this.ratio=1;
    this.fx=globalThis.CashArcadeFX?.createFx({maxParticles:300})??null;
    this.clock=0;
    this.last=0;
    this.afterimages=[];
    this.switchAt=-9;
    this.exitAt=-9;
  }
  get busy(){return Boolean(this.fx?.busy)||this.clock-this.switchAt<.65||this.clock-this.exitAt<1.1;}

  // Game events become on-board feedback: bursts, score popups, phase sweep and exit beam.
  event(event,game){
    const fx=this.fx,at=event.position?center(event.position):center(game.player);
    if(event.type==='switch')this.switchAt=this.clock;
    if(event.type==='exitOpen')this.exitAt=this.clock;
    if(!fx)return;
    if(event.type==='node'){
      fx.burst(at.x,at.y,{kind:'spark',color:'#78f3ff',count:16,speed:220,life:.48});
      fx.burst(at.x,at.y,{kind:'ring',color:'#78f3ff',size:54,life:.38});
      fx.popup(at.x,at.y-22,'+100',{color:'#a8f8ff',size:14});
    }else if(event.type==='shard'){
      fx.burst(at.x,at.y,{kind:'shard',color:'#ffd67f',count:16,speed:240,life:.65});
      fx.burst(at.x,at.y,{kind:'ring',color:'#ffd67f',size:72,life:.48});
      fx.popup(at.x,at.y-24,'+250',{color:'#ffe8a8',size:16});
      fx.shake(.14);
    }else if(event.type==='charge'){
      fx.burst(at.x,at.y,{kind:'ring',color:'#91ffd0',size:58,life:.42});
      fx.burst(at.x,at.y,{kind:'spark',color:'#91ffd0',count:10,speed:160,life:.4});
      fx.popup(at.x,at.y-22,'CLOAK +1',{color:'#b5ffdb',size:13});
    }else if(event.type==='cloak'){
      fx.burst(at.x,at.y,{kind:'ring',color:'#9fffcc',size:92,life:.52});
      fx.burst(at.x,at.y,{kind:'spark',color:'#9fffcc',count:14,speed:160,life:.52});
    }else if(event.type==='switch'){
      const col=game.phase===0?'#ffba63':'#b68aff';
      fx.burst(at.x,at.y,{kind:'ring',color:col,size:86,life:.48});
      fx.burst(at.x,at.y,{kind:'spark',color:col,count:12,speed:180,life:.42});
    }else if(event.type==='exitOpen'){
      const e=center(game.level.exit);
      fx.burst(e.x,e.y,{kind:'ring',color:'#8cffbf',size:140,life:.75});
      fx.burst(e.x,e.y,{kind:'spark',color:'#b8ffe0',count:20,speed:240,life:.7});
      fx.banner('EXIT OPEN','能量已收齊',{color:'#8cffbf',duration:1});
    }else if(event.type==='death'){
      fx.burst(at.x,at.y,{kind:'shard',color:'#ff9bae',count:26,speed:320,life:.92});
      fx.burst(at.x,at.y,{kind:'ring',color:'#ff5b89',size:130,life:.62});
      fx.flash('#ff3d6a',.25,.3);
      fx.shake(.72);
      fx.hitStop(.1);
    }else if(event.type==='win'){
      const e=center(game.level.exit);
      fx.burst(e.x,e.y,{kind:'spark',color:'#8cffbf',count:34,speed:400,life:.95});
      fx.flash('#8cffbf',.16,.32);
    }else if(event.type==='start'){
      fx.banner(`CIRCUIT ${String(game.level.id+1).padStart(2,'0')}`,game.level.zone,{color:game.level.accent||'#57edff',duration:1});
    }
  }

  base(ctx,level,light){
    const accent=level.accent||'#43e6ff';
    // Volumetric cybernetic substrate backdrop tinted subtly by sector accent
    const bg=ctx.createRadialGradient(WIDTH*.48,HEIGHT*.42,20,WIDTH*.48,HEIGHT*.48,660);
    bg.addColorStop(0,light?'#eef5fc':'#0d1830');
    bg.addColorStop(.55,light?'#dfebf7':'#070f20');
    bg.addColorStop(1,light?'#cedfee':'#030712');
    ctx.fillStyle=bg;ctx.fillRect(0,0,WIDTH,HEIGHT);

    if(!light){
      radialGlow(ctx,WIDTH*.18,HEIGHT*.16,0,280,accent,.10);
      radialGlow(ctx,WIDTH*.84,HEIGHT*.82,0,300,'#9d6dff',.09);
    }else{
      radialGlow(ctx,WIDTH*.18,HEIGHT*.16,0,260,accent,.08);
    }

    // Dual-scale PCB grid lines
    ctx.lineWidth=1;
    ctx.strokeStyle=light?'rgba(45,92,140,.08)':'rgba(90,140,210,.06)';
    for(let x=7;x<WIDTH;x+=22){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,HEIGHT);ctx.stroke();}
    for(let y=14;y<HEIGHT;y+=22){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(WIDTH,y);ctx.stroke();}

    // Board-edge bus traces + solder pad vias
    ctx.strokeStyle=light?'rgba(74,120,164,.42)':rgba(accent,.28);
    ctx.lineWidth=1.5;
    for(let i=0;i<6;i++){
      const y=120+i*72;
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(17,y);ctx.lineTo(30,y+13);ctx.lineTo(30,y+34);ctx.lineTo(46,y+50);ctx.stroke();
      ctx.beginPath();ctx.arc(17,y,3,0,Math.PI*2);ctx.stroke();
      ctx.fillStyle=light?'rgba(74,120,164,.5)':rgba(accent,.42);
      ctx.beginPath();ctx.arc(30,y+24,1.8,0,Math.PI*2);ctx.fill();

      ctx.beginPath();ctx.moveTo(WIDTH,y+25);ctx.lineTo(WIDTH-17,y+25);ctx.lineTo(WIDTH-31,y+39);ctx.lineTo(WIDTH-31,y+64);ctx.stroke();
      ctx.beginPath();ctx.arc(WIDTH-17,y+25,3,0,Math.PI*2);ctx.stroke();
    }

    // Outer recessed chassis frame
    const bx=LEFT-10,by=TOP-10,bw=level.width*TILE+20,bh=level.height*TILE+20;
    rounded(ctx,bx,by,bw,bh,14);
    ctx.fillStyle=light?'#c9dced':'#040b18';ctx.fill();
    ctx.strokeStyle=light?'#6d95b9':rgba(accent,.36);ctx.lineWidth=1.5;ctx.stroke();

    // Glowing corner L-brackets around board chassis
    const brk=22;
    ctx.strokeStyle=light?'#0a7a9b':accent;
    ctx.lineWidth=2.5;
    ctx.beginPath();
    ctx.moveTo(bx+2,by+brk);ctx.lineTo(bx+2,by+2);ctx.lineTo(bx+brk,by+2);
    ctx.moveTo(bx+bw-brk,by+2);ctx.lineTo(bx+bw-2,by+2);ctx.lineTo(bx+bw-2,by+brk);
    ctx.moveTo(bx+2,by+bh-brk);ctx.lineTo(bx+2,by+bh-2);ctx.lineTo(bx+brk,by+bh-2);
    ctx.moveTo(bx+bw-brk,by+bh-2);ctx.lineTo(bx+bw-2,by+bh-2);ctx.lineTo(bx+bw-2,by+bh-brk);
    ctx.stroke();

    const isOpen=(x,y)=>x>=0&&y>=0&&x<level.width&&y<level.height&&level.rows[y][x]!=='#';

    // Maze floor corridors & beveled micro-chip walls
    for(let y=0;y<level.height;y++)for(let x=0;x<level.width;x++){
      const px=LEFT+x*TILE,py=TOP+y*TILE,tile=level.rows[y][x];
      if(tile==='#'){
        // Raised obsidian/ceramic IC monolith block
        rounded(ctx,px+2,py+2,TILE-4,TILE-4,6);
        const wg=ctx.createLinearGradient(px,py+2,px,py+TILE-2);
        if(light){
          wg.addColorStop(0,'#b4cbe0');wg.addColorStop(1,'#96b1cc');
        }else{
          wg.addColorStop(0,'#1a2d4f');wg.addColorStop(1,'#0d192f');
        }
        ctx.fillStyle=wg;ctx.fill();
        ctx.strokeStyle=light?'#6a90b5':rgba(accent,.42);
        ctx.lineWidth=1.2;ctx.stroke();

        // Recessed inner silicon die
        rounded(ctx,px+7,py+7,TILE-14,TILE-14,3.5);
        ctx.fillStyle=light?'rgba(255,255,255,.16)':'rgba(4,10,22,.46)';
        ctx.fill();

        // Specular top bevel rim
        ctx.strokeStyle=light?'rgba(240,249,255,.85)':rgba(accent,.62);
        ctx.lineWidth=1.3;
        ctx.beginPath();ctx.moveTo(px+8,py+4.5);ctx.lineTo(px+TILE-8,py+4.5);ctx.stroke();

        // Decorative IC pins / capacitor vias on select wall blocks
        const h=(x*7+y*13)%9;
        if(h===0||h===4){
          ctx.fillStyle=light?'#6f93b4':rgba(accent,.36);
          ctx.fillRect(px+12,py+17,4,10);
          ctx.fillRect(px+20,py+17,4,10);
          ctx.fillRect(px+28,py+17,4,10);
        }else if(h===2){
          ctx.fillStyle=light?'#7b9ec0':rgba(accent,.46);
          ctx.beginPath();ctx.arc(px+TILE/2,py+TILE/2,2.4,0,Math.PI*2);ctx.fill();
        }
      }else{
        // Recessed conductive corridor tile
        ctx.fillStyle=light?'#edf4fb':'#071225';
        ctx.fillRect(px+1,py+1,TILE-2,TILE-2);
        ctx.strokeStyle=light?'rgba(130,166,198,.20)':'rgba(44,86,132,.18)';
        ctx.lineWidth=1;
        ctx.strokeRect(px+1.5,py+1.5,TILE-3,TILE-3);

        // Etched circuit bus connecting adjacent walkable corridors
        const cx=px+TILE/2,cy=py+TILE/2;
        ctx.strokeStyle=light?'rgba(12,126,158,.14)':rgba(accent,.11);
        ctx.lineWidth=1.5;
        ctx.beginPath();
        if(isOpen(x+1,y)){ctx.moveTo(cx,cy);ctx.lineTo(px+TILE,cy);}
        if(isOpen(x-1,y)){ctx.moveTo(cx,cy);ctx.lineTo(px,cy);}
        if(isOpen(x,y+1)){ctx.moveTo(cx,cy);ctx.lineTo(cx,py+TILE);}
        if(isOpen(x,y-1)){ctx.moveTo(cx,cy);ctx.lineTo(cx,py);}
        ctx.stroke();

        // Subtle alignment via node
        ctx.fillStyle=light?'rgba(100,145,184,.48)':rgba(accent,.24);
        ctx.beginPath();ctx.arc(cx,cy,1.6,0,Math.PI*2);ctx.fill();
      }
    }

    // Crisp monospace sector headers & telemetry
    ctx.font='600 12px ui-monospace, monospace';
    ctx.textAlign='left';ctx.fillStyle=light?'#345977':'#86afd4';
    ctx.fillText(`CIRCUIT ${String(level.id+1).padStart(2,'0')} / ${level.zone}`,LEFT,31);
    ctx.textAlign='right';ctx.fillText('SECURE LINK  •  17 × 13',WIDTH-LEFT,31);
    ctx.textAlign='left';ctx.font='600 11px ui-monospace, monospace';
    ctx.fillStyle=light?'#4c6f8c':'#6c8fb4';
    ctx.fillText('ROUTE / COLLECT / ESCAPE',LEFT,HEIGHT-25);
    ctx.textAlign='right';ctx.fillText('CASHARCADE LABS',WIDTH-LEFT,HEIGHT-25);
  }

  background(level,light){
    const r=this.ratio,key=level.id+':'+light+':'+r;
    if(key!==this.cacheKey){
      const create=this.canvas.ownerDocument?.createElement.bind(this.canvas.ownerDocument);
      this.cache=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(WIDTH*r,HEIGHT*r):create?create('canvas'):null;
      if(this.cache){
        this.cache.width=WIDTH*r;this.cache.height=HEIGHT*r;
        const c=this.cache.getContext('2d');
        c.setTransform?.(r,0,0,r,0,0);
        this.base(c,level,light);
      }
      this.cacheKey=key;
    }
    if(this.cache)this.ctx.drawImage(this.cache,0,0,WIDTH,HEIGHT);
    else this.base(this.ctx,level,light);
  }

  // Live ambient pulses on edge traces + phase-switch scan wave.
  ambience(game,light,reducedMotion){
    const ctx=this.ctx,color=light?'#0a7ea0':(game.level.accent||'#57edff');
    if(!reducedMotion){
      ctx.save();
      ctx.globalCompositeOperation=light?'source-over':'lighter';
      EDGE_TRACES.forEach((trace,i)=>{
        const [x,y]=along(trace,this.clock*.46+i*.17);
        radialGlow(ctx,x,y,0,light?8:13,color,light?.28:.42);
        ctx.fillStyle=light?color:'#eaffff';
        ctx.beginPath();ctx.arc(x,y,2.1,0,Math.PI*2);ctx.fill();
      });
      ctx.restore();
    }
    const sweep=this.clock-this.switchAt;
    if(sweep>=0&&sweep<.62&&!reducedMotion){
      const k=sweep/.62,col=game.phase===0?'#ffba63':'#b68aff';
      ctx.save();
      ctx.globalCompositeOperation=light?'source-over':'lighter';
      const y=TOP+k*game.level.height*TILE;
      ctx.globalAlpha=(1-k)*.42;
      ctx.strokeStyle=col;ctx.lineWidth=12;
      ctx.beginPath();ctx.moveTo(LEFT-6,y);ctx.lineTo(LEFT+game.level.width*TILE+6,y);ctx.stroke();
      ctx.globalAlpha=(1-k)*.75;
      ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;
      ctx.beginPath();ctx.moveTo(LEFT-6,y);ctx.lineTo(LEFT+game.level.width*TILE+6,y);ctx.stroke();
      ctx.restore();
    }
  }

  render(game,{theme='dark',reducedMotion=false}={}){
    const ctx=this.ctx,level=game.level,light=theme==='light',time=reducedMotion?0:game.elapsed;
    const now=globalThis.performance?.now?.()??0,dt=this.last?Math.min(.05,Math.max(0,(now-this.last)/1000)):0;
    this.last=now;this.clock+=dt;
    this.fx?.setReduced(reducedMotion);this.fx?.update(dt);
    this.ratio=globalThis.CashArcadeFX?.fitCanvas(this.canvas,WIDTH,HEIGHT)??1;
    ctx.setTransform?.(this.ratio,0,0,this.ratio,0,0);

    const alpha=game.state==='running'&&!reducedMotion?smooth(Math.max(0,Math.min(1,game.interpolation))):1;
    this.background(level,light);
    ctx.save();
    this.fx?.apply(ctx);
    this.ambience(game,light,reducedMotion);
    ctx.lineCap='round';ctx.lineJoin='round';

    const exit=center(level.exit);
    const playerPos=center({x:mix(game.previous.x,game.player.x,alpha),y:mix(game.previous.y,game.player.y,alpha)});
    const playerColor=game.cloaked?'#9fffcc':(level.accent||'#43e6ff');

    // Dynamic additive floor light pools (dark mode) replacing expensive shadowBlur
    if(!light){
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      radialGlow(ctx,playerPos.x,playerPos.y,0,78,playerColor,game.cloaked?.24:.32);
      for(const p0 of level.nodes){
        if(!game.nodes.has(pointKey(p0)))continue;
        const p=center(p0),pulse=1+Math.sin(time*4+p0.x+p0.y)*.08;
        radialGlow(ctx,p.x,p.y,0,38*pulse,'#43e6ff',.25);
      }
      for(const p0 of level.shards){
        if(!game.shards.has(pointKey(p0)))continue;
        const p=center(p0);
        radialGlow(ctx,p.x,p.y,0,42,'#ffd37b',.28);
      }
      for(const p0 of level.cloaks){
        if(!game.cloaks.has(pointKey(p0)))continue;
        const p=center(p0);
        radialGlow(ctx,p.x,p.y,0,38,'#8cffbf',.24);
      }
      if(game.exitOpen){
        const pulse=1+Math.sin(this.clock*5)*.1;
        radialGlow(ctx,exit.x,exit.y,0,76*pulse,'#8cffbf',.34);
      }
      ctx.restore();
    }

    // Phase Gates (A / B)
    for(const gate of level.gates){
      const p=center(gate),open=gate.phase===game.phase,color=gate.phase===0?'#ffba63':'#b68aff';
      ctx.save();
      if(!open&&!light){ctx.globalCompositeOperation='lighter';radialGlow(ctx,p.x,p.y,0,34,color,.22);ctx.globalCompositeOperation='source-over';}
      rounded(ctx,p.x-18,p.y-18,36,36,7);
      ctx.fillStyle=light?(open?'rgba(255,255,255,.55)':'#ffffff'):(open?'rgba(18,32,56,.42)':rgba(color,.14));
      ctx.fill();
      ctx.strokeStyle=color;ctx.lineWidth=open?1.5:2.5;
      ctx.setLineDash(open?[3,4]:[]);ctx.stroke();ctx.setLineDash([]);
      if(!open){
        ctx.strokeStyle=rgba(color,.42);ctx.lineWidth=6;
        for(let i=-10;i<=10;i+=10){
          ctx.beginPath();ctx.moveTo(p.x+i-6,p.y-13);ctx.lineTo(p.x+i+6,p.y+13);ctx.stroke();
        }
        ctx.strokeStyle=color;ctx.lineWidth=2.6;
        for(let i=-10;i<=10;i+=10){
          ctx.beginPath();ctx.moveTo(p.x+i-6,p.y-13);ctx.lineTo(p.x+i+6,p.y+13);ctx.stroke();
        }
        ctx.strokeStyle=light?'rgba(255,255,255,.7)':'rgba(255,255,255,.72)';ctx.lineWidth=1;
        for(let i=-10;i<=10;i+=10){
          ctx.beginPath();ctx.moveTo(p.x+i-6,p.y-13);ctx.lineTo(p.x+i+6,p.y+13);ctx.stroke();
        }
      }
      ctx.font='700 10px ui-monospace, monospace';ctx.textAlign='center';
      ctx.fillStyle=light?'#354b68':'#f5f2ff';
      ctx.fillText(gate.phase===0?'A':'B',p.x,p.y+3.5);
      ctx.restore();
    }

    // Phase Switches (counter-rotating holo rings)
    for(const sw of level.switches){
      const p=center(sw),color=game.phase===0?'#ffba63':'#b68aff';
      ctx.save();
      if(!light){ctx.globalCompositeOperation='lighter';radialGlow(ctx,p.x,p.y,0,34,color,.24);ctx.globalCompositeOperation='source-over';}
      ctx.strokeStyle=color;ctx.lineWidth=2.2;
      ctx.beginPath();ctx.arc(p.x,p.y,14,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.arc(p.x,p.y,9.5,time*1.6,time*1.6+Math.PI*1.45);ctx.stroke();
      ctx.beginPath();ctx.arc(p.x,p.y,6,-time*2.2,-time*2.2+Math.PI*1.2);ctx.stroke();
      ctx.fillStyle=light?color:'#fff6ea';
      diamond(ctx,p.x,p.y,3.8);ctx.fill();
      ctx.restore();
    }

    // Pulse Lasers (dormant / warning / scorching plasma active)
    for(const laser of level.lasers){
      const p=center(laser),state=laserState(game.tickCount,laser.offset),active=state==='active';
      ctx.save();
      if((active||state==='warning')&&!light){
        ctx.globalCompositeOperation='lighter';
        radialGlow(ctx,p.x,p.y,0,active?50:32,active?'#ff5e4d':'#ffbd70',active?.38:.18);
        ctx.globalCompositeOperation='source-over';
      }
      ctx.fillStyle=active?(light?'rgba(255,108,82,.26)':'rgba(255,86,64,.20)'):(light?'rgba(207,150,80,.18)':'rgba(255,129,77,.09)');
      rounded(ctx,p.x-18,p.y-18,36,36,5);ctx.fill();
      const stroke=active?'#ff624d':state==='warning'?'#ffbd70':light?'#c49a74':'#845242';
      if(state==='warning'&&!reducedMotion){ctx.globalAlpha=.5+Math.sin(this.clock*30)*.45;}
      if(active&&!reducedMotion){
        const j=Math.sin(this.clock*80)*1.1;ctx.translate(j,-j);
        if(this.fx&&Math.sin(this.clock*13+laser.x)>.92)this.fx.burst(p.x,p.y,{kind:'spark',color:'#ffb48e',count:1,speed:170,life:.25,size:1.7});
      }
      if(!active)ctx.setLineDash([3,5]);
      if(active){
        ctx.strokeStyle='rgba(255,98,77,.35)';ctx.lineWidth=11;
        ctx.beginPath();ctx.moveTo(p.x-17,p.y-15);ctx.lineTo(p.x+17,p.y+15);ctx.moveTo(p.x+17,p.y-15);ctx.lineTo(p.x-17,p.y+15);ctx.stroke();
      }
      ctx.strokeStyle=stroke;ctx.lineWidth=active?5:state==='warning'?3:2;
      ctx.beginPath();ctx.moveTo(p.x-17,p.y-15);ctx.lineTo(p.x+17,p.y+15);ctx.moveTo(p.x+17,p.y-15);ctx.lineTo(p.x-17,p.y+15);ctx.stroke();
      ctx.setLineDash([]);
      if(active){
        ctx.strokeStyle='#fff4dd';ctx.lineWidth=1.9;
        ctx.beginPath();ctx.moveTo(p.x-16,p.y-14);ctx.lineTo(p.x+16,p.y+14);ctx.moveTo(p.x+16,p.y-14);ctx.lineTo(p.x-16,p.y+14);ctx.stroke();
      }
      ctx.fillStyle=active?'#ffebb8':'#b97953';
      for(const kx of [-1,1])for(const ky of [-1,1])ctx.fillRect(p.x+kx*16-2.5,p.y+ky*15-2.5,5,5);
      ctx.restore();
    }

    // Exit Portal & Volumetric Extraction Beam
    if(game.exitOpen&&!reducedMotion){
      const k=Math.min(1,Math.max(0,(this.clock-this.exitAt)/.42)),h=exit.y*k;
      ctx.save();
      ctx.globalCompositeOperation=light?'source-over':'lighter';
      const beam=ctx.createLinearGradient(exit.x,exit.y,exit.x,exit.y-h);
      beam.addColorStop(0,'rgba(140,255,191,.30)');
      beam.addColorStop(1,'rgba(140,255,191,0)');
      ctx.fillStyle=beam;ctx.fillRect(exit.x-16,exit.y-h,32,h);
      ctx.fillStyle='rgba(195,255,224,.36)';ctx.fillRect(exit.x-3,exit.y-h,6,h);
      ctx.restore();
    }
    ctx.save();
    const exitColor=game.exitOpen?'#8cffbf':light?'#8696ad':'#4d6280';
    rounded(ctx,exit.x-17,exit.y-17,34,34,8);
    ctx.fillStyle=game.exitOpen?(light?'#b8f3d2':'#0e3e32'):(light?'#d2deea':'#162439');ctx.fill();
    ctx.strokeStyle=exitColor;ctx.lineWidth=game.exitOpen?2.4:1.8;ctx.stroke();
    if(game.exitOpen){
      ctx.strokeStyle=light?'rgba(255,255,255,.65)':'rgba(220,255,238,.65)';ctx.lineWidth=1;
      rounded(ctx,exit.x-12,exit.y-12,24,24,5);ctx.stroke();
    }
    ctx.strokeStyle=game.exitOpen?(light?'#0d6b44':'#e6fff2'):exitColor;ctx.lineWidth=2.2;
    ctx.beginPath();ctx.moveTo(exit.x-7,exit.y);ctx.lineTo(exit.x+7,exit.y);ctx.lineTo(exit.x+1,exit.y-6);ctx.moveTo(exit.x+7,exit.y);ctx.lineTo(exit.x+1,exit.y+6);ctx.stroke();
    ctx.restore();

    // Energy Nodes (holo-diamond + radiant white core)
    for(const p0 of level.nodes){
      if(!game.nodes.has(pointKey(p0)))continue;
      const p=center(p0),pulse=1+Math.sin(time*4.5+p0.x+p0.y)*.09;
      ctx.save();
      ctx.strokeStyle=light?'#1490ab':'#47d8f5';ctx.lineWidth=1.4;
      diamond(ctx,p.x,p.y,12.5*pulse);ctx.stroke();
      diamond(ctx,p.x,p.y,7.5*pulse);ctx.fillStyle=light?'#077c9c':'#6df0ff';ctx.fill();
      diamond(ctx,p.x,p.y,3.4*pulse);ctx.fillStyle='#ffffff';ctx.fill();
      ctx.restore();
    }

    // Optional Gold Data Shards (faceted gem + star glint)
    for(const p0 of level.shards){
      if(!game.shards.has(pointKey(p0)))continue;
      const p=center(p0),glint=1+Math.sin(time*5.5+p0.x)*.12;
      ctx.save();
      ctx.fillStyle=light?'#b97709':'#ffd478';diamond(ctx,p.x,p.y,10.5*glint);ctx.fill();
      ctx.fillStyle=light?'#ffebad':'#fff6d6';diamond(ctx,p.x,p.y-1,4.8*glint);ctx.fill();
      ctx.strokeStyle=light?'rgba(255,244,200,.8)':'rgba(255,250,230,.78)';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(p.x-13*glint,p.y);ctx.lineTo(p.x+13*glint,p.y);ctx.moveTo(p.x,p.y-13*glint);ctx.lineTo(p.x,p.y+13*glint);ctx.stroke();
      ctx.restore();
    }

    // Cloak Charges (emerald hex capsule)
    for(const p0 of level.cloaks){
      if(!game.cloaks.has(pointKey(p0)))continue;
      const p=center(p0);
      ctx.save();
      hex(ctx,p.x,p.y,12.5,Math.PI/6);
      ctx.fillStyle=light?'rgba(24,149,94,.16)':'rgba(14,68,48,.52)';ctx.fill();
      ctx.strokeStyle=light?'#168a58':'#91ffd0';ctx.lineWidth=2.1;ctx.stroke();
      ctx.fillStyle=light?'#127d4e':'#dcffec';
      ctx.fillRect(p.x-6,p.y-2,12,4);ctx.fillRect(p.x-2,p.y-6,4,12);
      ctx.restore();
    }

    // Patrol Drones (faceted armored hex + volumetric crimson scanner cone)
    for(const patrol of game.patrols){
      const p=center({x:mix(patrol.previous.x,patrol.x,alpha),y:mix(patrol.previous.y,patrol.y,alpha)});
      const target=patrol.path[Math.max(0,Math.min(patrol.path.length-1,patrol.index+patrol.step))];
      const dx=Math.sign(target.x-patrol.x),dy=Math.sign(target.y-patrol.y);
      ctx.save();
      ctx.translate(p.x,p.y);
      if(!light){ctx.globalCompositeOperation='lighter';radialGlow(ctx,0,0,0,34,'#ff5d8d',.26);ctx.globalCompositeOperation='source-over';}
      ctx.rotate(Math.atan2(dy,dx));

      // Directional scanner cone
      const cone=ctx.createLinearGradient(8,0,46,0);
      cone.addColorStop(0,light?'rgba(205,46,96,.28)':'rgba(255,78,128,.36)');
      cone.addColorStop(1,'rgba(255,78,128,0)');
      ctx.fillStyle=cone;
      ctx.beginPath();ctx.moveTo(8,-4);ctx.lineTo(44,-16);ctx.lineTo(44,16);ctx.lineTo(8,4);ctx.closePath();ctx.fill();

      hex(ctx,0,0,15);
      const hull=ctx.createRadialGradient(-3,-3,2,0,0,16);
      if(light){hull.addColorStop(0,'#df4874');hull.addColorStop(1,'#9e1f48');}
      else{hull.addColorStop(0,'#7b234e');hull.addColorStop(1,'#2d0d24');}
      ctx.fillStyle=hull;ctx.fill();
      ctx.strokeStyle=light?'#a81e48':'#ff7aa8';ctx.lineWidth=2.1;ctx.stroke();

      // Visor lens & hot optic slit
      ctx.fillStyle=light?'#fff5f8':'#ffeaf4';rounded(ctx,-3,-6,9.5,12,3);ctx.fill();
      ctx.fillStyle='#ff3c7b';ctx.fillRect(2,-3.5,4.2,7);
      ctx.fillStyle='#ffffff';ctx.fillRect(3.2,-2,1.6,4);

      // Travel direction chevron
      ctx.strokeStyle=light?'rgba(188,73,100,.6)':'rgba(255,112,150,.55)';ctx.lineWidth=1.8;
      ctx.beginPath();ctx.moveTo(19,-6);ctx.lineTo(25,0);ctx.lineTo(19,6);ctx.stroke();
      ctx.restore();
    }

    // Player Signal Core (tapered light trail + stealth halo + radiant chassis)
    const before=center(game.previous);
    ctx.save();
    if(!reducedMotion&&game.state==='running'){
      ctx.lineWidth=12;ctx.strokeStyle=rgba(playerColor,.30);
      ctx.beginPath();ctx.moveTo(before.x,before.y);ctx.lineTo(playerPos.x,playerPos.y);ctx.stroke();
      this.afterimages.push({x:playerPos.x,y:playerPos.y});
      if(this.afterimages.length>7)this.afterimages.shift();
      this.afterimages.forEach((a,i)=>{
        const k=(i+1)/this.afterimages.length;
        ctx.globalAlpha=k*.20;
        const s=16+k*8;
        rounded(ctx,a.x-s/2,a.y-s/2,s,s,6);
        ctx.fillStyle=playerColor;ctx.fill();
      });
      ctx.globalAlpha=1;
    }else if(game.state!=='running'){
      this.afterimages.length=0;
    }

    ctx.translate(playerPos.x,playerPos.y);
    const breathe=reducedMotion?0:Math.sin(this.clock*5)*1.6;
    ctx.strokeStyle=rgba(playerColor,.36);ctx.lineWidth=1.5;
    ctx.beginPath();ctx.arc(0,0,20.5+breathe,0,Math.PI*2);ctx.stroke();

    if(game.cloaked){
      const spin=reducedMotion?0:this.clock*3.2;
      ctx.globalAlpha=.62+(reducedMotion?0:Math.sin(this.clock*22)*.2);
      ctx.strokeStyle=playerColor;ctx.lineWidth=1.8;ctx.setLineDash([4,4]);
      ctx.beginPath();ctx.arc(0,0,24,spin,spin+Math.PI*2);ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.scale(1.15,1.15);
    rounded(ctx,-12,-12,24,24,6);
    const coreGrad=ctx.createRadialGradient(-3,-3,2,0,0,16);
    if(game.state==='dead'){coreGrad.addColorStop(0,'#b8486c');coreGrad.addColorStop(1,'#581c31');}
    else if(light){coreGrad.addColorStop(0,'#17a6c8');coreGrad.addColorStop(1,'#076582');}
    else{coreGrad.addColorStop(0,'#2494b8');coreGrad.addColorStop(1,'#0c3a54');}
    ctx.fillStyle=coreGrad;ctx.fill();
    ctx.strokeStyle=game.state==='dead'?'#ff9bae':playerColor;ctx.lineWidth=2.1;ctx.stroke();

    // Inner glowing crystal heart
    diamond(ctx,0,0,7.2);ctx.fillStyle=game.state==='dead'?'#ffd6e1':'#ffffff';ctx.fill();

    // Active direction pip + buffered turn indicator
    const dir=DIRECTIONS[game.direction];
    if(dir){
      ctx.fillStyle=game.state==='dead'?'#ff9bae':'#ffffff';
      ctx.beginPath();ctx.arc(dir.x*16,dir.y*16,2.6,0,Math.PI*2);ctx.fill();
    }
    const qdir=game.queued&&game.queued!==game.direction?DIRECTIONS[game.queued]:null;
    if(qdir){
      ctx.fillStyle=rgba('#ffd277',.9);
      ctx.beginPath();ctx.arc(qdir.x*18,qdir.y*18,2.1,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();

    this.fx?.draw(ctx,WIDTH,HEIGHT);
    ctx.restore();
    if(!light)globalThis.CashArcadeFX?.crt(ctx,WIDTH,HEIGHT,.04);
  }

  destroy(){this.cache=null;}
}
