import {clamp,N,neckIndex,SOFT,minerals,thin,mean} from './kiln.js';
import {framing} from './renderer.js';
export function overlay(canvas,g,view,order,tool,at,held,ore,time,focus){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,2);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const c=canvas.getContext('2d');
    c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
    if(g.phase==='done')return;
    const {scale,cx,cy}=framing(g,w,h);
    const half=x=>cx+x*scale;
    const y=t=>cy+(t-.5)*g.h*scale;
    function line(x1,y1,x2,y2,color,size=1,dash=[]){
        c.strokeStyle=color;c.lineWidth=size;c.setLineDash(dash);c.beginPath();
        c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.setLineDash([]);
    }
    function dot(x,y,r,color){
        c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    }
    if(g.phase==='cool'){
        for(let i=0;i<18;i++){
            const v=(i*.127+time*(.21+g.speed*.25))%1;
            const x=cx+Math.cos(i*2.68)*Math.min(w*.39,h*.36);
            line(x,y(0)-.12*h+v*h*.86,x+6,y(0)-.12*h+v*h*.86-18,'#b8ebff47',1.4);
        }
        return;
    }
    const r=thin(g);
    const x=half(Math.max(...g.r)+7);
    const left=clamp(w-x,12,w*.19);
    const band=neckIndex/(N-1);
    const cyAt=y(at),idx=Math.round(at*(N-1));
    const heat=g.temp[idx];
    if(tool!=='turn'){
        for(let i=0;i<N;i++){
            const temp=g.temp[i];
            const col=temp<SOFT?'#61acde':temp<670?'#fc8d55':'#ffca78';
            line(left,y(i/N),left,y((i+1)/N)-.8,col,4);
        }
        if(order){
            const color='#a5f8eda1';
            for(const side of [-1,1]){
                const x=half(side*order.w*.5);
                line(x,y(.18),x,y(.82),color,1.3,[5,5]);
                if(order.h!==null){
                    const yy=cy+side*order.h*.5*scale;
                    line(half(-order.w*.29),yy,half(order.w*.29),yy,color,1.2,[5,5]);
                }
                if(order.n!==null){
                    const target=half(side*order.n*.5);
                    line(target-7,y(band),target+7,y(band),'#ffe6a7',2);
                    dot(target,y(band),3,'#ffe6a7');
                }
            }
        }
    }
    if(tool==='blow'){
        if(held){
            for(let i=0;i<12;i++){
                const p=(time*1.4+i/12)%1;
                const a=i*2.4;
                dot(cx+Math.cos(a)*.32*g.h*scale*p,cy+Math.sin(a)*.36*g.h*scale*p,2,'#fff1c4bd');
            }
            const end=y(1);
            const pipe=c.createLinearGradient(cx-8,0,cx+8,0);
            for(const [t,col] of [[0,'#61331b'],[.4,'#fff5ba'],[.7,'#c57730'],[1,'#352314']])pipe.addColorStop(t,col);
            line(cx,end,cx,h,pipe,16);line(cx-10,end,cx+10,end,'#fadc86',5);
        }
        if(r<1.22||mean(g)<SOFT)line(left-6,cyAt,left+6,cyAt,'#ff7c65',3);
        return;
    }
    if(tool==='turn')return;
    line(left-5,cyAt,w-left+5,cyAt,'#ffedb88a',1,[3,5]);
    dot(left,cyAt,4,'#fff4d9');
    const rr=g.r[idx]*scale;
    if(tool==='jaw'){
        for(const d of [-1,1]){
            const x=cx+rr*d;
            line(x,cyAt,x+d*26,cyAt,'#deaf65',3);
            line(x+d*2,cyAt-10,x+d*2,cyAt+10,'#fff2c1',3);
            dot(x+d*26,cyAt,4,'#ffcf81');
        }
    }
    if(tool==='ore'){
        for(const i of [1/3,2/3])line(left,y(i),w-left,y(i),'#bbd8ff80',1,[2,6]);
        const center=cx+Math.sin(view.yaw)*rr*.2;
        dot(center,cyAt,9,'#fff7df');dot(center,cyAt,7,minerals[ore][1]);
    }
    if(tool==='fire'){
        const tx=cx+rr+8;
        line(tx+14,cyAt+6,tx+48,cyAt+22,'#532817',13);
        line(tx+14,cyAt+5,tx+48,cyAt+21,'#e8b65a',7);
        for(let i=0;i<15;i++){
            const p=i/15;
            dot(tx+12-p*(held?42:22),cyAt+4-16*p+Math.sin(p*7+time*19)*2,7*(1-p)+1,'#4ffaffbc');
            dot(tx+13-23*p,cyAt+5-11*p,4*(1-p)+1,'#fff7ba');
        }
    }
    if(focus||held||tool==='fire'){
        const label=Math.round(heat)+'°';
        c.fillStyle='#080f20e8';c.fillRect(left+7,cyAt-12,48,23);
        c.fillStyle=heat<SOFT?'#6edeff':'#ffca78';c.font='bold 12px system-ui';
        c.fillText(label,left+10,cyAt+4);
    }
}
