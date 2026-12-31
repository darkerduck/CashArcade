// The actual cards are native buttons. Only optical effects live on the canvas.
export function animateDeal(rack,reduced){
    if(reduced)return;
    const middle=rack.children.length/2-.5;
    Array.from(rack.children).forEach((el,i)=>{
        const dx=(middle-i)*el.clientWidth*.72;
        el.animate?.([
            {transform:'translate('+dx+'px,-30%) scale(.55) rotate(-18deg)',opacity:0},
            {transform:'translate(0,0) scale(1) rotate(0deg)',opacity:1}
        ],{duration:260,delay:i*38,easing:'cubic-bezier(.16,.74,.26,1)',fill:'backwards'});
    });
}
export function dust(canvas,quiet){
    const c=canvas.getContext('2d');
    let frame=0,visible=false,last=0,particles=[];
    function stop(){
        cancelAnimationFrame(frame);frame=0;last=0;particles=[];
        c.clearRect(0,0,canvas.width,canvas.height);
    }
    function draw(t){
        frame=0;
        if(!visible||quiet.matches||document.hidden)return stop();
        if(last&&t-last<(particles.length?20:50)){frame=requestAnimationFrame(draw);return;}
        const dt=last?Math.min(.065,(t-last)/1000):0;
        last=t;
        const w=canvas.clientWidth,h=canvas.clientHeight;
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
        c.clearRect(0,0,w,h);
        for(let i=0;i<22;i++){
            const y=h-(i*137+t*.018)%h,x=w*((i%2?0:.88)+.06+.054*Math.cos(i*5+t*.0005));
            c.fillStyle='rgba(255,189,84,'+(.33+.26*Math.sin(t*.002+i))+')';
            c.beginPath();c.arc(x,y,1+i%3*.25,0,Math.PI*2);c.fill();
        }
        for(const p of particles){
            p.vy+=dt*670;p.x+=p.vx*dt;p.y+=p.vy*dt;p.age+=dt;
            c.save();c.translate(p.x,p.y);c.rotate(p.age*5+p.x*.005);
            c.globalAlpha=Math.max(0,1-p.age**2);
            c.fillStyle=p.color;c.beginPath();c.ellipse(0,0,5,1+Math.abs(Math.sin(p.age*9))*2.5,0,0,Math.PI*2);c.fill();
            c.fillStyle='#fff6cc';c.fillRect(-2,-1,3,1);
            c.restore();
        }
        // A positive bloom threshold fills transparent pixels across the table.
        if(particles.length)globalThis.CashArcadeNeon?.apply(canvas,{threshold:0,gain:0,strength:.23,spread:.63,scale:5});
        particles=particles.filter(p=>p.age<1);
        frame=requestAnimationFrame(draw);
    }
    function refresh(){
        if(!visible||quiet.matches||document.hidden)stop();
        else if(!frame)frame=requestAnimationFrame(draw);
    }
    quiet.addEventListener('change',refresh);
    document.addEventListener('visibilitychange',refresh);
    return {
        show(on){visible=on;refresh();},
        burst(combo){
            if(quiet.matches)return;
            const w=canvas.clientWidth,h=canvas.clientHeight;
            for(let j=0;j<(combo?46:20);j++){
                particles.push({x:w*(j%2?.34:.66),y:h*.7,vx:(Math.random()-.5)*Math.min(390,w*.7),
                    vy:-160-Math.random()*235,age:0,color:combo?'#ffbe43':j%2?'#56e3bf':'#c890ff'});
            }
        }
    };
}
