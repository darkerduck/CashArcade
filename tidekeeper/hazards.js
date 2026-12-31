import {oval,line,star} from './creatures.js';

// Offset is sampled from the simulation clock, including in reduced motion.
export function drawUrchin(c,p,state,scale) {
    const light=state.blocked?'#ff8077':'#58ffb5';
    c.save();
    c.translate(p.x,p.y);c.rotate(p.angle);c.scale(scale,scale);
    c.setLineDash([4,5]);
    c.beginPath();c.moveTo(0,-71);c.lineTo(0,71);line(c,'#e8beff',2.2);
    c.setLineDash([]);
    for(const side of [-1,1]){
        oval(c,0,side*71,3,3,'#f6c1ff');
        oval(c,0,side*22,7,7,'#172446',0,'#230e3b');
        oval(c,0,side*22,4.5,4.5,light);
    }
    c.beginPath();c.moveTo(0,-15);c.lineTo(0,15);line(c,light,3);
    c.translate(0,state.offset*67);c.rotate(-p.angle);
    const glow=c.createRadialGradient(0,0,4,0,0,38);
    glow.addColorStop(0,'#ff75f3b5');glow.addColorStop(1,'#fa47ef00');
    oval(c,0,0,38,38,glow);
    c.beginPath();
    for(let i=0;i<32;i++) {
        const r=i%2?13:i%4?22:25,angle=i*Math.PI/16+state.offset*.38;
        c.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);
    }
    c.closePath();c.fillStyle='#9134cf';c.fill();line(c,'#ffb1ff',1.3);
    const body=c.createRadialGradient(-4,-10,1,0,0,16);
    body.addColorStop(0,'#fc90fa');body.addColorStop(.55,'#a23ce0');body.addColorStop(1,'#4c147d');
    oval(c,0,0,15,15,body);
    for(const x of [-5,5]){
        oval(c,x,1,3,3.7,'#fff3fd');
        oval(c,x+.2,1.5,1.9,2.8,'#201437');
        oval(c,x-.4,.6,.8,.8,'white');
    }
    oval(c,0,7,2.1,2.7,'#401469');
    c.restore();
}

export function drawShell(c,p,open,scale) {
    c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.scale(scale,scale);
    const light=open?'#66ffc3':'#ffbe94';
    for(const side of [-1,1]){
        c.save();c.scale(1,side);
        if(open){c.translate(0,25);c.scale(.8,.64);}
        c.beginPath();c.moveTo(-17,0);
        c.bezierCurveTo(-36,6,-26,23,-18,22);
        c.bezierCurveTo(-18,31,-7,33,0,29);
        c.bezierCurveTo(8,33,17,31,18,22);
        c.bezierCurveTo(28,23,34,6,17,0);c.closePath();
        const g=c.createLinearGradient(0,0,0,29);
        g.addColorStop(0,open?'#007d8e':'#ae436b');
        g.addColorStop(.73,open?'#60dec3':'#ff9c8d');
        g.addColorStop(1,'#fff0c6');
        c.fillStyle=g;c.fill();line(c,light,1.8);
        for(let i=-2;i<=2;i++){
            c.beginPath();c.moveTo(i*3,1);c.quadraticCurveTo(i*10,13,i*9,26-Math.abs(i)*2);
            line(c,'#fff9cdaf',1.8);
        }
        c.restore();
    }
    if(open)star(c,0,0,10,light);
    else {
        oval(c,0,0,11,11,'#471f4f',0,light);
        c.strokeStyle=light;c.beginPath();c.arc(0,-1,4,Math.PI,0);c.stroke();
        c.fillStyle=light;c.fillRect(-5,-1,10,7);
    }
    c.restore();
}
