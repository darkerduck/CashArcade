// Static port plates. Painted once when the route or viewport changes.
export const skylines=[
    null,
    { sky:['#081632','#263e76','#62c6d5'],sea:'#1c507a',tint:'#79ffe7',rim:'#a8edff' },
    { sky:['#241128','#953653','#ff9266'],sea:'#4f2342',tint:'#ff906b',rim:'#ffb25b' },
    { sky:['#100e35','#34388b','#c789ee'],sea:'#222656',tint:'#a38aff',rim:'#84e4ff' },
    { sky:['#180d37','#743778','#ff978b'],sea:'#2f225c',tint:'#ffbc67',rim:'#f5bdff' },
    { sky:['#191c42','#b14b66','#ffca7a'],sea:'#393054',tint:'#ffba63',rim:'#ffefae' },
];

export function landscape(c,w,h,port,brush,rand) {
    const {line,rect,poly,circle,gradient,light,arc}=brush;
    const {sky,sea,tint,rim}=skylines[port];
    const top=-h/2, left=-w/2, horizon=-Math.min(157,h*.235);
    const night=port!==5;
    const depth=horizon-top;
    const moonX=(port===3?1:-1)*Math.min(w*.317,330),moonY=horizon-Math.min(97,depth*.65);
    const radius=[0,24,32,16,38,53][port];
    rect(left,top,w,depth+1,gradient(top,depth,sky[0],sky[0],sky[1],sky[2]));
    for(let i=0;i<w*depth/1500;i++){
        const x=left+w*rand(),y=top+depth*rand(),size=.36+rand()*1.1;
        circle(x,y,size,night?'#efffffab':'#fff6dd75');
        if(i%17===0){line(x-4,y,x+4,y,rim,1);line(x,y-4,x,y+4,rim,1);light(x,y,11,rim);}
    }
    if(port===1) {
        // Two ribbons of boreal light above the snow line.
        for(const [dy,color] of [[0,'#3bffc5'],[15,'#85d7ff']]){
            for(let x=left;x<-left;x+=3){
                const y=horizon-96+Math.sin(x*.013+dy)*25+Math.cos(x*.023)*7+dy;
                const size=57+26*rand();
                rect(x,y-size,3.2,size,gradient(y-size,size,color+'00',color+'37',color+'80',color+'00'));
            }
        }
    }
    light(moonX,moonY,radius*3.6,rim,.52);
    circle(moonX,moonY,radius,gradient(moonY-radius,radius*2,'#fffbe5',rim,sky[2]));
    if(port===4){
        c.save();c.translate(moonX,moonY);c.rotate(-.4);c.scale(1,.23);
        arc(63,'#ffc773',8,-.48,Math.PI+.48);
        arc(73,'#fff5c095',2,-.48,Math.PI+.48);c.restore();
    }
    if(port===5)for(let i=1;i<=6;i++){
        const x=moonX-radius,y=moonY+i*7;
        rect(x,y,radius*2,i*.65,sky[1]+'a3');
    }
    for(let i=0;i<w/16;i++){
        const x=left+rand()*w,y=horizon-25-rand()*108;
        rect(x,y,12+rand()*87,1+rand()*4,port===3?'#100f3b66':'#ffe6cd22',2);
    }
    if(port===3) {
        for(const side of [-1,1]){
            const x=side*Math.min(338,w*.38),y=horizon-163;
            const path=[[x,y],[x-side*32,y+43],[x-side*12,y+42],[x-side*65,y+111],[x-side*49,y+110],[x-side*83,y+159]];
            for(let i=1;i<path.length;i++){
                line(...path[i-1],...path[i],'#9e74fa55',8);
                line(...path[i-1],...path[i],'#e2e7ff',2);
            }
            light(x,y+73,138,'#956cfb',.36);
        }
    }
    rect(left,horizon,w,-top-horizon,gradient(horizon,-top-horizon,sea,'#101a39','#09122c','#060c1d'));
    for(let i=0;i<w*1.4;i++) {
        const x=left+w*rand(),y=horizon+(rand()**2)*(-top-horizon);
        rect(x,y,4+rand()*29,1.3,i%5===0?tint+'2b':'#7ebaff13');
    }
    for(let i=0;i<154;i++){
        const y=horizon+rand()*158;
        rect(moonX+(rand()-.65)*radius*1.75,y,rand()*radius*.64,.5+rand()*1.7,rim+'65');
    }
    for(let layer=0;layer<3;layer++) {
        const shade=['#34355ea6','#192949','#0c1c38'][layer];
        for(let x=left-110;x<-left;){
            const span=62+rand()*128;
            const peak=x+span*(.28+rand()*.44);
            const floor=horizon+layer*5;
            const tall=(1-layer*.28)*(26+rand()*(port===1?84:45));
            const y=floor-tall;
            poly([x,floor,peak,y,x+span,floor],shade);
            poly([peak,y,x+span,floor,peak+span*.07,floor],layer?'#07172b55':'#59648a77');
            if(port===1)poly([peak,y,peak+(x+span-peak)*.41,y+tall*.41,peak+2,y+tall*.23,
                peak-5,y+tall*.36,peak+(x-peak)*.29,y+tall*.29],layer?'#8cc6db':'#d5faff');
            x+=span*.74;
        }
    }
    const steel='#0b162e', metal='#334063';
    for(let x=left;x<-left;x+=14+rand()*12) {
        const y=horizon+14,hgt=5+rand()*(port===1?10:34);
        rect(x,y-hgt,18,hgt,steel);
        if(port===1)poly([x-3,y-hgt,x+9,y-hgt-9,x+21,y-hgt],rim);
        const tone=rand()<.5?rim:tint;
        for(let row=4;row<hgt;row+=6)for(let dx=2;dx<=13;dx+=5) {
            if(rand()<.45)rect(x+dx,y-row,2.6,2,tone);
        }
        line(x,y,x+10,y,tone,1.5);
        for(let i=0;i<12;i++)rect(x+rand()*8,y+2+rand()*60,2+rand()*9,1.8,tone+'55');
    }

    function beacon(x,y) {
        circle(x,y,3.7,'#ff7553');circle(x,y,1.7,'#fff2c0');light(x,y,16,'#ff6d33',.94);
    }
    function lighthouse() {
        poly([-37,0,-25,-17,15,-28,42,0],steel);
        poly([-15,-8,-8,-96,8,-96,15,-8],'#b4d9ed');
        for(let i=0;i<3;i++)rect(-10-i*2,-88+i*31,20+i*4,13,'#bc4361');
        rect(-15,-101,30,7,metal);rect(-8,-116,16,15,'#fff1ad');
        poly([-13,-116,0,-127,13,-116],steel);
        poly([-4,-110,-191,-154,-191,-125,-4,-104],'#fffbba33');
        light(0,-107,47,'#fff68c',.85);
    }
    function floodgate() {
        for(let i=0;i<3;i++) {
            const x=i*42-91;
            rect(x,-60,44,65,metal);
            rect(x+5,-52,32,54,steel);
            for(let j=0;j<8;j++)rect(x+5,-51+j*5,32,2,'#cb5b4e');
            rect(x+6,-13,30,18,gradient(-13,18,'#62ccff55','#57c9ffab','#fff9e6'));
            rect(x,-62,44,3,rim);beacon(x+4,-68);
        }
        rect(-45,-110,25,111,steel);
        rect(-50,-100,35,16,'#e57654');rect(-47,-98,30,7,'#ffdfa1');
        rect(-34,-134,2,39,metal);beacon(-33,-134);
        for(const dx of [-71,3])line(-33,-109,dx,-62,steel,3);
    }
    function tower() {
        for(const sign of [-1,1]) {
            line(sign*29,0,0,-162,steel,5);
            for(let i=0;i<6;i++)line(sign*(26-i*4),-i*24,-sign*(22-i*4),-(i+1)*24,metal,2.4);
            for(let i=0;i<3;i++){
                const y=-117+i*21,w=40+i*6;
                line(0,y-11,sign*w,y,steel,3);
                line(0,y,sign*w,y,steel,4);
                rect(sign*w-2,y,4,8,rim);
                c.beginPath();c.moveTo(sign*w,y+7);c.quadraticCurveTo(sign*(w+98),y+68,sign*(w+196),y);
                c.lineWidth=1.5;c.strokeStyle='#99a2dbb8';c.stroke();
            }
        }
        beacon(0,-162);
    }
    function palms() {
        poly([-104,2,-84,-14,-31,-25,24,-27,106,1],steel);
        for(const [x,y,dx] of [[-15,-127,16],[26,-90,-12],[-56,-80,11]]){
            line(x+dx,-14,x,y,steel,6);
            for(let i=0;i<7;i++) {
                c.save();c.translate(x,y);c.rotate(i*.82-2.6);
                poly([0,1,13,-8,28,-6,44,6,28,0,26,5,17,-2],steel);c.restore();
            }
            for(let i=0;i<7;i++)circle(x+dx*i/6,y+10+i*8,1.8,rim);
        }
        for(let i=0;i<17;i++)circle(-66+8*i,-11+Math.sin(i)*3,1.7,gold);
    }
    function turbines() {
        for(const [x,h] of rotors) {
            poly([x-5,0,x-2,-h,x+2,-h,x+5,0],steel);
        }
    }
    const gold='#ffcf75';
    for(const side of [-1,1]) {
        const x=Math.min(436,w*.431), y=horizon+94;
        c.save();c.scale(side,1);c.translate(x,y);
        rect(-70,0,208,10,steel);rect(-70,0,208,2,tint);
        [null,lighthouse,floodgate,tower,palms,turbines][port]();
        for(let i=0;i<65;i++)rect(rand()*102-52,rand()*68+12,rand()*18,1.5,tint+'47');
        c.restore();
        const dockX=Math.min(w*.45,451);
        for(let i=0;i<6;i++){
            const dx=side*(dockX+rand()*58-38),dy=-top-64-rand()*105;
            if(port===1){
                poly([dx-24,dy,dx-9,dy-14,dx+2,dy-21,dx+23,dy,dx+11,dy+4],metal);
                poly([dx-24,dy,dx-9,dy-14,dx+2,dy-21,dx,dy-5],rim+'76');
            }else {
                rect(dx-13,dy,28,9,steel,2);rect(dx-11,dy,22,1.5,tint);
                line(dx,dy-19,dx,dy,metal,3);beacon(dx,dy-19);
            }
        }
    }
    const shade=c.createRadialGradient(0,0,96,0,0,Math.max(w*.6,420));
    shade.addColorStop(0,'#050b29a3');shade.addColorStop(.64,'#04092310');shade.addColorStop(1,'#04092395');
    rect(left,top,w,h,shade);
    rect(left,top,w,140,gradient(top,140,'#050c22fd','#060f2885','#050c2200'));
    rect(left,-top-121,w,121,gradient(-top-121,121,'#050c2200','#050c22ee'));
}

const rotors=[[-65,67,1.9],[10,119,.25],[84,73,3.1]];

// Coordinates match the cached waterfront. No particles accumulate during
// long relays. Each position is a function of the visual clock alone.
export function portLife(c,w,h,port,t,{circle,light,rect,poly,line}) {
    const horizon=port?-Math.min(157,h*.235):-Math.min(174,h*.26);
    const rim=skylines[port]?.rim??'#96dbff';
    c.save();
    if(port===0) {
        // A pair of short local trains pass behind the elevated freight line.
        for(const dir of [-1,1]) {
            c.save();c.scale(dir,1);
            const x=(t*51+dir*163+420)%840-420;
            const y=horizon-21;
            for(let j=0;j<3;j++) {
                const left=x-j*24;
                if(left<-358 || left>337)continue;
                rect(left,y,23,8,'#172945',2);
                rect(left,y,23,1.5,rim);
                for(let k=0;k<4;k++)rect(left+2+k*5,y+3,3,2.5,'#ffe9ae');
                if(!j)light(left+23,y+5,10,'#fff5c2',.95);
            }
            c.restore();
        }
    }
    if(port===1) {
        for(let i=0;i<66;i++) {
            const x=Math.sin(i*5.75)*w*.48+Math.sin(t*.68+i)*15;
            const y=-h/2+(i*47+t*(11+i%5*3))%(h*.5+horizon+50);
            if(Math.hypot(x,y/.78)>338)circle(x,y,.8+i%3*.58,'#daf9ffb5');
        }
    }
    if(port===4) {
        for(let i=0;i<3;i++) {
            const u=(t*.51+i*2.31)%4;
            if(u>1)continue;
            const x=w*(.38-i*.25)-u*202,y=horizon-131+u*92;
            c.save();c.globalAlpha=Math.sin(u*Math.PI);
            const trail=c.createLinearGradient(x,y,x+75,y-34);
            trail.addColorStop(0,'#fff7cf');trail.addColorStop(1,'#ffbd7600');
            line(x,y,x+75,y-34,trail,2);circle(x,y,2.5,'#fffed5');
            light(x,y,18,'#ffc86b',.9);c.restore();
        }
    }
    for(const sign of [-1,1]) {
        c.save();c.scale(sign,1);c.translate(Math.min(436,w*.431),horizon+94);
        if(port===1) {
            const sweep=Math.sin(t*.94+sign*.7)*46;
            const glow=c.createLinearGradient(0,0,-209,0);
            glow.addColorStop(0,'#fff5b37a');glow.addColorStop(1,'#83fff000');
            poly([-4,-112,-209,-152+sweep,-209,-121+sweep,-4,-105],glow);
            light(0,-108,29,'#fff7c6',.59);
        }
        if(port===2) {
            for(let i=0;i<27;i++) {
                const u=(t*1.75+i*.39)%1,x=i%3*42-86+(i*7%29);
                rect(x,-10+u*15,1.5,4,'#adfcffaf');
                circle(x+6*u,7+20*u*u,2.7-u*2,'#baf6ff9c');
            }
        }
        if(port===3) {
            for(let i=0;i<3;i++) {
                const u=(t*.65+i*.23)%1;
                const x=40+i*6+196*u,y=-110+i*21+122*u*(1-u);
                light(x,y,15,rim,.87);circle(x,y,2.8,'#ecfdff');
            }
        }
        if(port===5) {
            for(const [x,height,angle] of rotors) {
                c.save();c.translate(x,-height);c.rotate(angle+t*68/height);
                for(let i=0;i<3;i++) {
                    c.rotate(2*Math.PI/3);
                    poly([-1,0,-4,-height*.19,-1,-height*.47,2,-height*.12,2,0],'#111831');
                    line(-1,-height*.47,1,-height*.39,rim,1.6);
                }
                circle(0,0,3.5,'#ff9859');light(0,0,14,'#ff782b',.64);c.restore();
            }
        }
        c.restore();
    }
    // Small bands of reflected light stay outside the launch path.
    for(let i=0;i<40;i++) {
        const x=w*.46*Math.sin(i*45.7)+5*Math.sin(t+i);
        const y=horizon+24+(h*.5-horizon-45)*(i*43%97)/97;
        if(Math.hypot(x,y/.78)<360 || (y<0 && Math.abs(x)>340))continue;
        c.globalAlpha=.19+.15*Math.sin(i*3+t*1.6);
        rect(x,y,8+6*Math.sin(i+t),1.6,rim);
    }
    c.restore();
}
