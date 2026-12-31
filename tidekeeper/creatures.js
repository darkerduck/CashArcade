// Local drawings face right unless the animal drifts upright. All fins and
// tentacles are articulated from the body, independent of the route logic.
export function oval(c,x,y,w,h,color,rotation=0,stroke=null) {
    c.beginPath(); c.ellipse(x,y,w,h,rotation,0,Math.PI*2);
    if(color){c.fillStyle=color;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.stroke();}
}
export function line(c,color,width) {
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function coat(c,x,y,r,colors) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
}
function eye(c,x,y,r) {
    oval(c,x,y,r+1,r+1,'#ffffffde');
    oval(c,x+.2,y,r,r,'#0b2046');
    oval(c,x+r*.27,y-r*.38,r*.33,r*.33,'white');
}
export function star(c,x,y,size,color='#fff3a4') {
    c.beginPath();
    for(let i=0;i<10;i++){
        const r=i%2?size*.52:size, a=i*Math.PI/5-Math.PI/2;
        c.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));
    }
    c.closePath();
    c.fillStyle=color;c.fill();
}
function jelly(c,t) {
    const pulse=Math.cos(t*3);
    c.lineCap='round';
    for(let i=-3;i<=3;i++){
        const x=4.4*i, y=29-4*Math.abs(i)+2*Math.cos(i+t*4);
        const sway=6*Math.cos(t*3+i*.8);
        c.beginPath();c.moveTo(x*.85,1);c.bezierCurveTo(x-sway,9,x+sway*1.7,16,x+sway*.55,y);
        line(c,i%2?'#ffa1eac7':'#ffd5ff',i%2?1.85:2.55);
        oval(c,x+sway*.55,y,1.5,1.5,'#ffbfff');
    }
    c.save();c.scale(1+pulse*.055,1-pulse*.055);
    c.beginPath();c.moveTo(-21,1);c.bezierCurveTo(-21,-28,20,-29,21,1);
    for(let x=21;x>-21;x-=8.4)c.quadraticCurveTo(x-4.2,8,x-8.4,1);
    c.fillStyle=coat(c,-6,-15,27,['#fff3ff','#ff97e9ed','#e44cafc7','#9c43fbaf']);c.fill();
    line(c,'#ffceff',1.35);
    oval(c,-7,-14,5.2,2.5,'#ffffffc0',-.4);
    oval(c,1,-17,2,1.4,'white');
    for(const x of [-10,0,10])oval(c,x,2,3.6,1.75,'#ffdafc98');
    eye(c,-7,-5.5,2.35);eye(c,7,-5.5,2.35);
    c.beginPath();c.moveTo(-2.7,-3);c.quadraticCurveTo(0,0,2.7,-3);line(c,'#66235d',1.5);
    c.restore();
}
function turtle(c,t) {
    for(const side of [1,-1]) {
        c.save();c.scale(1,side);c.translate(5,6);c.rotate(.45*Math.sin(t*4));
        c.beginPath();c.moveTo(-5,0);c.quadraticCurveTo(-5,15,-12,20);
        c.bezierCurveTo(4,17,13,1,5,-3);c.fillStyle='#60d9a8';c.fill();line(c,'#aeffd4',1.5);
        oval(c,2,5,2,3,'#a7f580',.2);c.restore();
        oval(c,-14,side*10,8,3.4,'#71dfa3',side*-.8,'#ceffc5');
    }
    oval(c,15,0,10.5,9,coat(c,18,-5,13,['#eaffae','#91ed89','#1e947b']),0,'#c4ffca');
    eye(c,20,-4,2.1);eye(c,20,4,2.1);
    oval(c,-4,0,17,14.6,'#288377',0,'#defba6');
    oval(c,-4,0,14,12,coat(c,-5,-8,19,['#cafc6a','#56d884','#179591']),0,'#b6ff9d');
    c.beginPath();
    for(let i=0;i<=6;i++){
        let a=i*Math.PI/3,x=-4+8*Math.cos(a),y=7*Math.sin(a);
        c.lineTo(x,y);c.lineTo(-4+14*Math.cos(a),12*Math.sin(a));c.lineTo(x,y);
    }
    line(c,'#137466aa',1.8);
}
function fish(c,t,lead) {
    const fin=Math.sin(t*6)*3;
    c.beginPath();c.moveTo(-7,0);c.lineTo(-26+fin,-11);c.quadraticCurveTo(-23,1,-26+fin,11);
    c.closePath();c.fillStyle='#ffa953';c.fill();line(c,'#fff194',1.3);
    oval(c,-1,-6,8,5,'#f88441',.45);
    oval(c,2,0,18,10.5,coat(c,6,-6,20,['#fffbb0','#ffce45','#e56928']),0,'#fff8b4');
    c.beginPath();c.moveTo(-13,1);c.quadraticCurveTo(-4,4,4,4);line(c,'#fffaaf',2.5);
    oval(c,-3,0,7,3,'#ff9534',-.25+fin*.1,'#ffe898');
    eye(c,12,-1,3);
    if(lead){
        c.save();c.shadowColor='#ffcc30';c.shadowBlur=10;star(c,2,-21,8);c.restore();
    }
}
function puffer(c,t) {
    const fin=4*Math.sin(t*4);
    oval(c,-19,0,5,10,'#ffa561',fin*.1,'#ffe3b7');
    for(let i=0;i<15;i++) {
        c.save();c.rotate(i*Math.PI*2/15+.1);
        c.beginPath();c.moveTo(-3,-14);c.lineTo(1,-22);c.lineTo(4,-14);c.fillStyle='#ffcd72';c.fill();c.restore();
    }
    oval(c,0,0,17.9,17.5,coat(c,2,-9,27,['#ffcf66','#fb833e','#fa573e']),0,'#ffdf9f');
    oval(c,0,6,15,10,'#fff2c0');
    for(let i=-1;i<2;i++)oval(c,i*7,-10+Math.abs(i)*2,2.1,1.9,'#c34937');
    oval(c,-14,3,5,3,'#ffae4a',fin*.17,'#fff488');
    eye(c,-4,-2,3.4);eye(c,10,-2,3.4);
    oval(c,3,5,3.1,2.6,'#8d3246',0,'#fc9969');
}
function seahorse(c,t) {
    const flap=Math.sin(t*6);
    c.translate(0,1.4*flap);
    c.beginPath();c.moveTo(-9,-8);
    c.quadraticCurveTo(-26,-12+flap*4,-18,2);
    c.lineTo(-13,8);c.lineTo(-6,6);c.closePath();
    c.fillStyle='#9e77f9';c.fill();line(c,'#a6f6ff',1.5);
    c.beginPath();c.moveTo(1,-9);
    c.bezierCurveTo(-11,-10,-17,0,-7,10);
    c.bezierCurveTo(0,17,11,12,9,7);
    c.bezierCurveTo(7,2,1,8,5,9);
    for(const [color,width] of [['#c6ffff',7],['#28bfe7',4]]){
        line(c,color,width);
    }
    oval(c,-3,1,9.5,11,coat(c,-9,-4,18,['#72faff','#129ccb','#5251b7']),-.38,'#cef7ff');
    oval(c,1,2,5,8,'#ffdf93',-.36);
    c.beginPath();c.moveTo(-11,-13);c.lineTo(-13,-23);c.lineTo(-6,-20);c.lineTo(-1,-25);c.lineTo(4,-16);
    c.fillStyle='#eb99ff';c.fill();line(c,'#ffe1ff',1.4);
    oval(c,10,-8,10,3.5,'#6ee9ff',.18,'#caffff');
    oval(c,19,-6,2.2,4.2,'#3561ad',.18,'#defbff');
    oval(c,0,-12,12,10.8,coat(c,-2,-21,18,['#edffff','#46eeff','#287ada']),0,'#e6ffff');
    for(let i=0;i<3;i++)oval(c,-7+i*2,-14-i*2,1.3,1.3,'#ffdd96');
    eye(c,5,-13,3.5);
    oval(c,-9,0,5,2.6,'#7de8ff',-.7+flap*.22,'#d3ffff');
}
export function creature(c,kind,x,y,size,angle,t,leader=false) {
    c.save();
    c.translate(x,y);c.scale(size/47,size/47);
    c.lineCap='round';c.lineJoin='round';c.lineWidth=1.25;
    if(kind==='jelly'){
        c.rotate(Math.sin(t*2)*.1);jelly(c,t);
    } else if(kind==='puffer')puffer(c,t);
    else if(kind==='horse'){
        c.rotate(Math.sin(angle)*.24);
        seahorse(c,t);
    }
    else {
        c.rotate(angle);
        if(kind==='turtle')turtle(c,t);
        else fish(c,t,leader);
    }
    c.restore();
}
