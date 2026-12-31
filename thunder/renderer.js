import {art} from './cities.js';
import {exposure,evaluate} from './engine.js';

const W=1600,H=900,TAU=Math.PI*2;
export async function loadPlate(city){
    const image=new Image();
    image.src=art(city);
    await image.decode();
    return image;
}
function canvas(w=W){
    const result=document.createElement('canvas');
    result.width=w;result.height=Math.round(w*H/W);
    return result;
}
function random(seed){
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}
// A separate opaque cloud layer conceals the entire animal between strikes.
// Keep the waterfront in register so the player can memorize landmarks.
function night(ctx,image,mission){
    const rand=random(910+mission.city);
    ctx.drawImage(image,0,0,W,H);
    ctx.fillStyle='#07122e4a';ctx.fillRect(0,0,W,H);
    const sky=ctx.createLinearGradient(0,0,0,H);
    for(const [p,c] of [[0,'#050e23'],[.4,'#10254a'],[.68,'#243960'],[.713,'#34456c'],[.805,'#24305b00']])sky.addColorStop(p,c);
    ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    ctx.save();
    ctx.scale(1,.44);
    for(let i=0;i<230;i++){
        const x=rand()*W,y=rand()*1300,r=35+rand()*540;
        const grad=ctx.createRadialGradient(x,y,0,x,y,r);
        const color=i%4?'#020921':mission.subject.color;
        grad.addColorStop(0,color+(i%4?'a0':'23'));grad.addColorStop(1,color+'00');
        ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    ctx.restore();
    const mist=ctx.createLinearGradient(0,530,0,760);
    mist.addColorStop(0,'#192e5200');mist.addColorStop(.49,'#243c5eac');mist.addColorStop(1,'#1a315400');
    ctx.fillStyle=mist;ctx.fillRect(0,530,W,230);
}
function lightMask(c,x,y,rx,ry,power,core){
    c.save();
    c.translate(x*W/100,y*H/100);c.scale(rx*W/100,ry*H/100);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'white');g.addColorStop(core,'#ffffffee');g.addColorStop(1,'#ffffff00');
    c.globalAlpha=power;c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
// Build one registered negative from the individual exposures. The only
// persistent information needed to reprint it is the original shutter data.
export function printPhoto(out,image,mission,shots){
    const result=evaluate(mission,shots);
    const ctx=out.getContext('2d'),s=out.width/W;
    ctx.save();ctx.scale(s,out.height/H);
    if(result.burnt){
        ctx.fillStyle='#fffefb';ctx.fillRect(0,0,W,H);ctx.restore();return;
    }
    night(ctx,image,mission);
    if(shots.length){
        const mask=canvas(out.width),c=mask.getContext('2d');
        c.scale(s,out.height/H);
        if(result.complete){
            // Once all marks are present the remaining dim silhouette resolves.
            c.fillStyle='rgba(255,255,255,'+(.14+result.score*.004)+')';
            c.fillRect(0,0,W,H);
        }
        for(const shot of shots){
            if(!shot.light||shot.hit<0)continue;
            const strength=(shot.light/100)*(.58+.0042*shot.focus);
            lightMask(c,shot.x,shot.y,mission.rx*2.08,mission.ry*2.2,strength,.56);
        }
        c.globalCompositeOperation='source-in';
        c.drawImage(image,0,0,W,H);
        ctx.drawImage(mask,0,0,W,H);
        ctx.globalCompositeOperation='screen';
        for(const shot of shots){
            const power=shot.light/100;
            lightMask(ctx,shot.x,shot.y,mission.rx*1.5,mission.ry*1.65,.018+.052*power,.22);
        }
        ctx.globalCompositeOperation='source-over';
        if(result.fog){
            ctx.fillStyle='rgba(255,250,239,'+result.fog+')';ctx.fillRect(0,0,W,H);
        }
    }
    ctx.restore();
}
export function photograph(image,mission,shots){
    const out=canvas();
    printPhoto(out,image,mission,shots);
    return out;
}
function rain(ctx,t,amount){
    ctx.lineWidth=1.6;ctx.strokeStyle='#cae7ff46';
    ctx.beginPath();
    for(let i=0;i<amount;i++){
        const speed=360+i%7*75;
        const y=(i*89.3+t*speed)%980-35;
        const x=(i*413.8+1000-y*.28)%1700-30;
        const d=9+i%6*3;
        ctx.moveTo(x,y);ctx.lineTo(x-d*.28,y+d);
    }
    ctx.stroke();
}
function bolt(c,strike,brightness){
    const rand=random(strike+31);
    function path(x,y,length,width){
        c.lineWidth=width;
        c.beginPath();c.moveTo(x,y);
        for(let step=1;step<=length;step++){
            x+=rand()*75-40;y+=10+rand()*24;
            c.lineTo(x,y);
        }
        c.stroke();
    }
    c.save();
    c.globalAlpha=brightness*.8;c.strokeStyle='#dfeaff';
    c.shadowColor='#8eafff';c.shadowBlur=14;
    const x=100+rand()*1400;
    path(x,0,19,3);path(x,0,8,1.2);
    c.restore();
}
function target(c,x,y,hit,active,scale){
    c.save();c.translate(x*16,y*9);c.scale(scale,scale);
    c.strokeStyle=hit?'#73ffdc':active?'#fff8b8':'#fff';
    c.shadowColor='#060c1e';c.shadowBlur=5;c.lineWidth=3;
    c.beginPath();c.arc(0,0,17,0,TAU);c.stroke();
    c.beginPath();
    if(hit){c.moveTo(-8,0);c.lineTo(-2,6);c.lineTo(9,-6);c.stroke();}
    else {c.arc(0,0,5,0,TAU);c.fillStyle=c.strokeStyle;c.fill();}
    c.restore();
}
function reticle(c,mission,aim,good){
    const x=aim.x*16,y=aim.y*9,w=mission.rx*16,h=mission.ry*9;
    const accent=good?'#8affe0':'#ffe0a0';
    c.save();
    c.fillStyle=accent+'12';c.fillRect(x-w,y-h,2*w,2*h);
    c.strokeStyle=accent+'77';c.lineWidth=1.8;c.strokeRect(x-w,y-h,2*w,2*h);
    c.strokeStyle=accent;c.lineWidth=5;c.shadowColor='#080b18';c.shadowBlur=7;
    c.beginPath();
    for(const u of [-1,1])for(const v of [-1,1]){
        c.moveTo(x+u*(w-40),y+v*h);c.lineTo(x+u*w,y+v*h);c.lineTo(x+u*w,y+v*(h-40));
    }
    c.stroke();
    c.beginPath();c.moveTo(x-22,y);c.lineTo(x-8,y);c.moveTo(x+8,y);c.lineTo(x+22,y);
    c.moveTo(x,y-22);c.lineTo(x,y-8);c.moveTo(x,y+8);c.lineTo(x,y+22);c.stroke();
    c.restore();
}

export class Viewfinder{
    constructor(display,image,mission){
        this.display=display;this.image=image;this.mission=mission;
        this.dark=canvas();night(this.dark.getContext('2d'),image,mission);
        this.lit=canvas();this.lastTarget=-2;
    }
    illuminate(index){
        if(index===null)return this.image;
        if(index===this.lastTarget)return this.lit;
        this.lastTarget=index;
        const c=this.lit.getContext('2d');
        const [,x,y]=this.mission.marks[index];
        c.clearRect(0,0,W,H);
        lightMask(c,x,y,33,56,1,.53);
        c.globalCompositeOperation='source-in';c.drawImage(this.image,0,0,W,H);
        c.globalCompositeOperation='source-over';
        return this.lit;
    }
    // A contact sheet records the actual framing of each shot without exposing unlit parts.
    crop(frame,shot){
        const c=frame.getContext('2d');
        const w=this.mission.rx*32,h=w*frame.height/frame.width;
        const draw=image=>c.drawImage(image,shot.x*16-w/2,shot.y*9-h/2,w,h,0,0,frame.width,frame.height);
        draw(this.dark);
        if(shot.hit>=0){
            c.globalAlpha=shot.light/100;
            draw(this.illuminate(shot.target));
        }
    }
    draw(game,quiet){
        const {display,mission}=this,sky=game.sky;
        const c=display.getContext('2d');
        const w=Math.max(640,Math.min(navigator.hardwareConcurrency<=2?960:1600,Math.round(display.clientWidth*Math.min(2,devicePixelRatio))));
        if(display.width!==w){display.width=w;display.height=Math.round(w*9/16);}
        c.save();c.scale(display.width/W,display.height/H);
        c.drawImage(this.dark,0,0);
        if(sky.bright){
            // Always a single sustained reveal, never a strobing full-screen flash.
            c.globalAlpha=quiet ? .76 : .46+.54*sky.intensity;
            c.drawImage(this.illuminate(sky.target),0,0,W,H);c.globalAlpha=1;
            if(!quiet)bolt(c,sky.strike,Math.max(0,1-sky.phase*3));
        }
        if(!quiet)rain(c,game.time,display.width<1000?100:220);
        const viable=exposure(mission,game.aim,sky).hit;
        if(sky.bright)mission.marks.forEach(([,x,y],i)=>{
            if(sky.target===null||sky.target===i)target(c,x,y,!!game.result.best[i],viable===i,display.clientWidth<600?1.65:1);
        });
        reticle(c,mission,game.aim,viable!==-1);
        c.restore();
        if(!quiet && sky.bright && navigator.hardwareConcurrency>2)
            globalThis.CashArcadeNeon?.apply(display,{strength:.19,spread:.6,scale:5,threshold:.66});
    }
}
