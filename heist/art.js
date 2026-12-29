// Procedural surfaces for the workshop. These are textures only, never hit maps.
import * as T from 'three';

export function texture(w, h, paint) {
    const el = document.createElement('canvas');
    el.width = w; el.height = h;
    const ctx = el.getContext('2d');
    paint(ctx, w, h);
    const t = new T.CanvasTexture(el);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

function ring(c, x, y, r, color, width) {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
}

function shade(c, x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color); g.addColorStop(1, 'transparent');
    c.fillStyle = g; c.fillRect(x-radius, y-radius, radius*2, radius*2);
}

export const halo = () => texture(128, 128, c => shade(c, 64, 64, 64, '#fff'));
export const clockFace = () => texture(384, 384, c => {
    c.fillStyle = '#ffeec1'; c.fillRect(0, 0, 384, 384);
    ring(c,192,192,178,'#944814',10); ring(c,192,192,138,'#c47831',3);
    c.translate(192,192);
    for (let i = 0; i < 60; i++) {
        c.rotate(Math.PI / 30); c.fillStyle = '#42203a';
        if (i % 5) c.fillRect(-2,-166,4,12);
        else c.fillRect(-6,-168,12,29);
    }
    c.lineWidth = 15; c.lineCap = 'round'; c.strokeStyle = '#39213a';
    c.beginPath(); c.moveTo(-73,-46); c.lineTo(0,0); c.lineTo(74,-93); c.stroke();
    ring(c,0,0,11,'#ed6630',13);
});
export const floorMap = () => texture(1836,996,(c,w,h) => {
    c.fillStyle = '#0e132d'; c.fillRect(0,0,w,h);
    // Individual machined panels with edge highlights and corner rivets.
    for(let row=0; row<7; row++) for(let col=0; col<13; col++) {
        const x=col*w/13, y=row*h/7, a=w/13, b=h/7;
        const g=c.createLinearGradient(x,y,x+a,y+b);
        const k=(col*7+row*5)%9;
        g.addColorStop(0,'rgb('+ (43+k) +', '+ (54+k) +', '+ (90+k) +')');
        g.addColorStop(1,'#222946');
        c.fillStyle=g; c.beginPath(); c.roundRect(x+1.25,y+1.25,a-2.5,b-2.5,6); c.fill();
        c.fillStyle='#9eadd02b'; c.fillRect(x+6,y+2,a-12,1.6);
        c.fillStyle='#8791b551';
        for(const dx of [9,a-9])for(const dy of [9,b-9]) c.fillRect(x+dx,y+dy,3,3);
    }
    c.save();
    c.translate(710,543);
    for(const r of [261,246,207,120]) ring(c,0,0,r,'#a7b9f12c',r===207?4:2);
    for(let n=0;n<60;n++){
        c.rotate(Math.PI/30);c.fillStyle='#a4c2fd38';
        c.fillRect(-2,-240,4,n%5?12:27);
    }
    c.restore();
    c.fillStyle='#13193666'; c.fillRect(0,0,w,68);
    c.lineWidth=4; c.strokeStyle='#9fa2d358';c.strokeRect(22,22,w-44,h-44);
    for(let i=0;i<8;i++){
        c.fillStyle='#9aa8ff65'; c.fillRect(38+i*235,h-23,85,3);
    }
    shade(c,270,120,323,'#13fafe92'); shade(c,1570,607,290,'#ffaf4a70');
    shade(c,1670,24,350,'#16f6b166');shade(c,330,580,260,'#809ef841');
    shade(c,1010,570,250,'#c221573d');
    for(const [x,y] of [[75,35],[710,30],[1200,20],[1555,35],[1780,920],[63,921]]){
        shade(c,x,y,190,'#ff904166');
    }
    // Recessed ornamental floor vents, away from the playable route.
    for(const [x,y] of [[465,820],[1267,810],[685,100]]){
        c.fillStyle='#141831';c.fillRect(x,y,75,47);
        for(let i=0;i<6;i++) { c.fillStyle='#505577';c.fillRect(x+7+11*i,y+4,4,39); }
    }
});

export function gearGeometry(radius, teeth) {
    const shape = new T.Shape();
    for(let i=0;i<teeth;i++){
        for(const [offset,s] of [[0,.82],[.12,1],[.48,1],[.6,.82]]) {
            const a=(i+offset)*2*Math.PI/teeth;
            const x=radius*s*Math.cos(a), y=radius*s*Math.sin(a);
            if (!i && !offset) shape.moveTo(x,y); else shape.lineTo(x,y);
        }
    }
    shape.closePath();
    for(let i=0;i<6;i++){
        const h=new T.Path(),a=(i+.5)*Math.PI/3;
        h.absarc(radius*.5*Math.cos(a),radius*.5*Math.sin(a),radius*.171,0,Math.PI*2,true);
        shape.holes.push(h);
    }
    return new T.ExtrudeGeometry(shape,{depth:.07,bevelThickness:.014,bevelSize:.012,bevelSegments:1,curveSegments:6});
}
