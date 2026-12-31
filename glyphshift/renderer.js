import {glyphs} from './glyphs.js';
import {chapters} from './chapters.js';

const ink='#142841',jade='#52dbbf',lime='#b3eb99',gold='#ffca62',cream='#fff3d2',red='#e95339',aqua='#87f4ff';
const tau=2*Math.PI;
const brush='"DFKai-SB","STKaiti","KaiTi","BiauKai","Songti TC","PMingLiU",serif';
const clamp=x=>Math.min(1,Math.max(x,0));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const rnd=n=>Math.abs(Math.sin(971*n+7)*9827)%1;
function paint(c,p,fill,edge,w=1){
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke(p);}
}
const paths=new Map();
function path(c,s,fill,edge,w){
    if(!paths.has(s))paths.set(s,new Path2D(s));
    paint(c,paths.get(s),fill,edge,w);
}
function oval(c,x,y,w,h,fill,edge,d,angle=0){
    const p=new Path2D();p.ellipse(x,y,w,h,angle,0,tau);paint(c,p,fill,edge,d);
}
function box(c,x,y,w,h,fill,edge,d,r=2){
    const p=new Path2D();p.roundRect(x,y,w,h,r);paint(c,p,fill,edge,d);
}
function line(c,x,y,a,b,col,d=1.8){
    c.strokeStyle=col;c.lineWidth=d;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
}
function stamp(c,x,y,s,fn,angle=0){
    c.save();c.translate(x,y);c.scale(s,s);c.rotate(angle);fn();c.restore();
}
function glow(c,x,y,r,col){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');oval(c,x,y,r,r,g);
}
function label(c,x,y,word,color,size,font=brush){
    c.font='bold '+size+'px '+font;c.textAlign='center';c.textBaseline='middle';
    c.fillStyle=color;c.fillText(word,x,y);
}
function lantern(c,x,y,t){
    glow(c,x,y,18,'#ff923e88');
    stamp(c,x,y,1,()=>{
        line(c,0,-8,0,11,red,1.5);
        oval(c,0,0,5,7,red,ink,1);
        oval(c,-.5,0,2.8,6,gold);oval(c,-1,-1,1.2,3.5,cream);
        for(const j of [-7,7])box(c,-3,j-1,6,2,ink);
    },.06*Math.sin(t+x));
}
function gate(c,t,house=false){
    for(const x of [-21,21]){
        box(c,x-3,-36,6,39,'#a13927',ink,1);
        line(c,x-1,-34,x-1,1,'#f47838',1.6);box(c,x-5,-2,10,4,'#657278',ink);
    }
    if(house){
        box(c,-19,-29,38,27,'#f7bc68',ink,2);
        for(let j=-15;j<16;j+=6)line(c,j,-27,j,-3,'#894838',1.7);
        box(c,-6,-22,12,22,'#2e3143',red,1.5);
    }
    box(c,-28,-35,56,5,red,ink);
    path(c,'M-36 -42 Q-18 -37 0 -56 Q17 -38 36 -42 L26 -33 L-27 -33 Z','#245268',ink,2);
    path(c,'M-36 -42 Q-18 -37 0 -56 Q17 -38 36 -42',null,gold,1.7);
    path(c,'M-29 -36 Q0 -33 29 -36',null,cream,1.1);
    line(c,0,-53,0,-59,gold);oval(c,0,-58,2,2,gold);
    for(const x of [-15,15])lantern(c,x,-26,t);
}
function chest(c,x,y,opened=false){
    stamp(c,x,y,1,()=>{
        if(opened)glow(c,0,-15,22,'#ffed7dce');
        box(c,-13,-12,26,13,'#a64321',ink,1.6);
        box(c,-13,opened?-22:-17,26,7,red,ink,1.5,3);
        for(const k of [-9,9])line(c,k,-16,k,-1,gold,2.3);
        line(c,-12,-11,12,-11,gold,1.8);
        box(c,-3,-12,6,7,gold,ink,1);
        if(opened)oval(c,0,-16,6,3,cream,gold,2);
    });
}
function tree(c,x,y,s,leaf,flowers=false){
    stamp(c,x,y,s,()=>{
        path(c,'M-5 1 Q3 -10 -4 -24 L-11 -32 L-1 -27 L5 -42 L7 -24 L18 -32 L8 -19 Q4 -7 7 1Z','#614337',ink,1.6);
        line(c,-2,-1,2,-16,'#d48645',1.5);
        for(const [i,j,k] of [[-15,-26,15],[12,-31,16],[-4,-43,17],[6,-50,10]]){
            oval(c,i,j+2,k,k*.49,'#193951',ink,1.6);
            oval(c,i-1,j-2,k,k*.49,leaf,'#254658',1);
            oval(c,i-3,j-k*.5,k*.66,1.7,flowers?gold:'#8acda4');
            if(flowers)for(let n=0;n<6;n++)oval(c,i-11+4*n,j-4+4*Math.cos(n),1.65,1.65,n%2?'#ff9b80':cream);
        }
    });
}
function wave(c,t){
    const y=Math.sin(t*3)*2;
    stamp(c,0,y,1,()=>{
        path(c,'M-45 1 C-12 -14 -32 -54 7 -58 Q29 -60 35 -36 Q22 -46 14 -34 Q9 -10 44 0Z','#207bb1',ink,2);
        path(c,'M-42 1 C-7 -9 -20 -51 12 -48 C-13 -26 4 -7 32 1Z','#33d9db');
        path(c,'M-19 -33 Q-14 -62 12 -58 Q33 -56 36 -31 L27 -40 L23 -32 Q11 -49 3 -26 L5 -42 L-7 -31 L-5 -43Z',cream,aqua,1.5);
        path(c,'M-27 -9 Q-13 -18 -13 -32 M-9 -9 Q-1 -20 -4 -26 M-41 0 Q-11 -7 7 -2 T42 -1',null,cream,2);
        for(let i=0;i<6;i++)oval(c,19+4*i,-54+2*i+6*Math.sin(i+t*3),1.4,1.9,cream);
    });
}
function boat(c,t){
    stamp(c,0,Math.sin(t*2.3)*1.7,1,()=>{
        path(c,'M-35 -17 Q0 -6 35 -17 L25 -3 Q0 1 -24 -2Z','#9b4431',ink,2);
        path(c,'M-35 -17 Q0 -6 35 -17',null,gold,2.7);
        line(c,-4,-15,-4,-55,'#51333a',2.6);
        path(c,'M-1 -54 Q15 -43 21 -21 L-1 -18Z',cream,ink,1.4);
        path(c,'M-6 -48 L-24 -23 L-6 -20Z','#ff9457',ink,1.2);
        line(c,-4,-54,12,-52,red,3);lantern(c,-22,-17,t);
    },.05*Math.sin(2*t));
}
function bird(c,t,flying){
    // Head, folded feathers and scarf have distinct pivots.
    const flap=Math.sin(t*10);
    const y=flying?-25-4*Math.sin(t*5):Math.sin(t*3);
    if(!flying)for(const a of [-4,5]){
        line(c,a,-12,a+1,1,'#783134',2);line(c,a,1,a+6,1,ink,2);
    }
    stamp(c,0,y,1,()=>{
        path(c,'M-8 -21 L-31 -8 L-13 -8Z','#16263e',cream,1);
        oval(c,0,-15,16,9.5,cream,ink,1.5);
        path(c,'M5 -13 Q13 -17 7 -34 L15 -36 Q22 -12 9 -10Z',cream);
        oval(c,13,-32,10,10,cream,ink,1.4);
        path(c,'M21 -32 L36 -29 L21 -28Z',gold,ink,1.2);
        oval(c,16,-33,2,2,ink);oval(c,16.5,-34,.6,.6,cream);
        oval(c,12,-40,6,3,red);
        stamp(c,3,-17,1,()=>{
            path(c,'M5 0 Q-13 -18 -30 -9 L-24 -6 L-28 -4 L-23 -1 L-25 2 Q-8 7 5 0Z','#fffdf1',ink,1.4);
            path(c,'M-26 -7 L-10 -4 L-23 -2 L-8 1 L-24 1Z','#506081');
        },flying?.5+flap*.93:-.25);
        path(c,'M5 -26 L18 -23 L17 -18 L8 -21 Q-2 -28 -12 -22 L-25 -25 L-20 -30 L-12 -27 Q-2 -32 5 -26Z',red,'#8d2928',.7);
        line(c,7,-24,15,-22,'#ffa54c',1);
    });
}
function animal(c,art,t){
    if(art==='dragon'){
        const q='M-33 -3 C-1 8 -8 -38 -26 -20 S-3 0 2 -23 S18 -52 24 -34';
        path(c,q,null,ink,15);path(c,q,null,'#28b89e',11);path(c,q,null,'#9fe1aa',3);
        for(let i=-1;i<=1;i+=2)line(c,22,-38,17+9*i,-56,gold,2.5);
        oval(c,26,-36,11,9,jade,ink,1.5);
        oval(c,29,-38,2,2,ink);path(c,'M23 -31 Q43 -36 41 -22',null,gold,1.3);
        return;
    }
    const frog=art==='frog',cat=art==='cat',coat=frog?'#87c966':cat?'#fee6c0':'#eba645';
    stamp(c,0,-Math.sin(t*3)*1.5,1,()=>{
        if(!frog){
            path(c,'M-11 -10 Q-36 -5 -29 -29 T-36 -29',null,ink,7);
            path(c,'M-11 -10 Q-36 -5 -29 -29 T-36 -29',null,coat,4.6);
            path(c,'M-8 -28 L-9 -45 L4 -34 L14 -35 L25 -45 L24 -22Z',coat,ink,1.5);
        }
        oval(c,-4,-12,19,12,coat,ink,1.6);
        for(const x of [-14,8])oval(c,x,-2,7,3,coat,ink,1);
        oval(c,8,-23,17,13,coat,ink,1.4);
        oval(c,9,-19,10,5,'#fff0b4');
        for(const x of [1,15]){
            if(frog)oval(c,x,-32,7,7,coat,ink,1.2);
            oval(c,x,frog?-32:-26,2.2,2.7,ink);
        }
        path(c,'M5 -20 Q9 -16 13 -20',null,ink,1.6);
        if(!frog&&!cat)for(const [x,y] of [[-15,-14],[-10,-7],[-6,-14],[8,-32]])oval(c,x,y,2.4,2,ink);
    });
}

function object(c,art,t,chapter,grown){
    const leaf=chapter.leaf;
    switch(art){
        case 'hill':
            path(c,'M-40 1 Q-14 -13 -6 -44 Q5 -45 18 -22 L39 1Z','#435c66',ink,2);
            path(c,'M-40 0 L-2 -42 L-15 -8 L15 -12 L33 0Z','#638579');
            path(c,'M-31 -7 L-5 -44 L15 -26 L1 -30 L-3 -25 L-7 -31Z',lime);
            tree(c,17,-8,.47,leaf);break;
        case 'pine':case 'grove':case 'bloom':
            if(art==='grove')tree(c,-13,0,.78,'#24916e');
            tree(c,art==='grove'?9:0,0,1,art==='bloom'?leaf:'#307b60',art==='bloom');break;
        case 'land':
            for(let i=-2;i<=2;i++)oval(c,i*10,-3,7,3,'#dcb080','#694e35');
            break;
        case 'pool':case 'river':case 'marsh':case 'stream':
            for(let i=0;i<3;i++)oval(c,0,-2,(12+i*10)+Math.sin(t*2)*2,2.5+i*2,null,art==='marsh'?lime:aqua,1.5);
            oval(c,-18,-7,10,4,'#59a36d',lime);
            for(const k of [-1,0,1])oval(c,-16+k*3,-13,2.8,5.7,k?'#f67e95':cream,null,1,k*.68);
            if(art==='stream')path(c,'M-28 -33 C5 -30 -28 -6 25 -2 L11 -7 Q-5 -9 2 -20 Q8 -39 -28 -33Z','#58dbea',cream);
            break;
        case 'wave':wave(c,t);break;
        case 'boat':boat(c,t);break;
        case 'bridge':
            for(const d of [14,5]){
                stamp(c,0,-d,1,()=>{path(c,'M-38 0 Q0 -33 38 0',null,ink,7);path(c,'M-38 0 Q0 -33 38 0',null,red,4.5);});
            }
            for(const x of [-36,-18,0,18,36]){
                const y=-20+15*(x/36)**2;
                line(c,x,y,x,y-16,'#af3928',3);oval(c,x,y-16,2.3,2.3,gold);
            }break;
        case 'post':case 'rod':case 'hand':
            line(c,-8,0,-18,-44,'#85422d',7);line(c,-7,0,-17,-43,gold,2);
            if(art==='rod')path(c,'M-17 -44 Q25 -76 21 -16 Q15 -10 15 -19',null,cream,2);
            else{
                path(c,'M-16 -27 Q-19 -10 6 -16 T29 -9',null,cream,2.5);
                if(art==='hand')path(c,'M-17 -42 Q7 -54 24 -42 L21 -25 Q3 -37 -14 -27Z',red,gold);
                else lantern(c,-16,-32,t);
            }break;
        case 'school':case 'house':gate(c,t,true);break;
        case 'bucket':case 'chest':case 'coin':case 'anchor':
            if(art==='coin'){
                oval(c,0,-19,18,18,'#bd6c31',gold,3);oval(c,0,-19,13,13,null,gold,1.5);
                box(c,-5,-24,10,10,ink,cream);
            }else if(art==='anchor'){
                path(c,'M0 -33 V-3 M-10 -26 H10 M-20 -15 Q0 9 20 -15 M-19 -9 L-21 -18 L-13 -15 M19 -9 L21 -18 L13 -15',null,ink,6);
                path(c,'M0 -33 V-3 M-10 -26 H10 M-20 -15 Q0 9 20 -15',null,'#a6c2d6',3);
                oval(c,0,-36,6,6,null,gold,3);
            }else if(art==='bucket'){
                oval(c,0,-26,14,16,null,ink,2);
                path(c,'M-15 -26 L-11 0 H11 L15 -26Z','#a25936',ink,2);
                oval(c,0,-26,15,4,'#37535f',gold,2);line(c,-11,-7,11,-7,gold,2);
            }else stamp(c,0,0,1.7,()=>chest(c,0,0));break;
        case 'sage':case 'rest':
            if(art==='rest')tree(c,-13,0,.83,'#427e50');
            stamp(c,art==='rest'?9:0,0,art==='rest'?.78:1,()=>{
                path(c,'M-6 -25 L-16 0 H14 L7 -25Z',red,ink,1.5);
                oval(c,0,-30,9,9,'#ffd897',ink,1.3);
                path(c,'M-20 -32 L0 -46 L20 -32Z',gold,ink,1.6);
                line(c,14,0,19,-30,ink,2.5);lantern(c,22,-22,t);oval(c,5,-30,1.5,1.5,ink);
            });break;
        case 'cave':
            path(c,'M-34 1 Q-34 -39 -9 -46 Q24 -55 34 0Z','#536875',ink,2);
            path(c,'M-18 0 Q-18 -46 9 -31 Q19 -27 19 0Z','#112438',cream);
            lantern(c,14,-16,t);break;
        case 'cat':case 'leopard':case 'dragon':case 'frog':animal(c,art,t);break;
        case 'bubble':
            for(let i=0;i<4;i++){
                const x=-18+i*12,y=-12-17*(i%2)-4*Math.sin(t*2+i);
                oval(c,x,y,10,10,'#54e4ee88',aqua,1.5);
                oval(c,x-3,y-3,3,1.8,cream);
            }break;
        case 'bud':case 'sprout':
            for(let k=-1;k<=1;k++){
                const x=k*17,y=-18-(grown?16:0)-4*Math.cos(k*2);
                line(c,x,0,x,y,'#448446',3.4);
                for(const d of [-1,1])oval(c,x+5*d,y+9,7,3,lime,'#265447',1,-.58*d);
                if(grown||art==='bud'){
                    oval(c,x,y-1,6,9,'#f97887',cream);oval(c,x,y-5,2.7,4,cream);
                }
            }break;
        case 'sun':
            glow(c,0,-32,56,'#ffd354e0');oval(c,0,-32,17,17,gold,cream,2.6);
            for(let i=0;i<10;i++)stamp(c,0,-32,1,()=>line(c,22,0,26,0,cream,2),tau*i/10+t*.08);
            break;
        case 'rain':case 'frost':case 'storm':case 'hail':
            for(const [x,y,s] of [[-15,-35,12],[14,-36,14],[0,-43,15]])oval(c,x,y,s,s*.83,art==='storm'?'#787399':'#daebf5',cream,1);
            if(art==='storm')path(c,'M5 -37 L-13 -15 L-3 -16 L-9 -3 L14 -24 L4 -23Z',gold,cream,1.5);
            else for(let i=-2;i<=2;i++){
                let y=-25+((t*16+10*(i+2))%23);
                if(art==='rain')line(c,i*8,y,i*8-3,y+6,aqua,2.8);
                else oval(c,8*i,y,art==='hail'?3:1.9,art==='hail'?3:1.9,cream,aqua);
            }break;
        case 'letter':case 'script':case 'cloth':
            stamp(c,0,-20,1,()=>{
                box(c,-22,-15,44,30,cream,'#643e32',2,1);
                if(art==='letter'){
                    path(c,'M-22 -15 L0 3 L22 -15',null,'#995731',1.8);
                    oval(c,0,2,5,5,red,gold);
                }else{
                    for(const x of [-21,21])line(c,x,-18,x,18,'#b95c34',5);
                    if(art==='script')for(let i=-12;i<16;i+=7)line(c,i,-9,i,8-(i%4),ink,2);
                    else path(c,'M-15 5 Q-5 -21 0 -2 T15 2',null,'#3f9c9d',2);
                }
            },.09*Math.sin(t*1.7));break;
        case 'clock':case 'eye':case 'dream':case 'heart':
            glow(c,0,-22,33,'#ffe4937a');
            if(art==='clock'){
                oval(c,0,-23,20,20,'#ffe7ae',ink,2.7);line(c,0,-23,-3,-36,ink,3);line(c,0,-23,11,-21,red,2.5);
            }else if(art==='eye'){
                path(c,'M-24 -24 Q0 -51 24 -24 Q0 3 -24 -24Z',cream,ink,2);oval(c,0,-24,9,10,jade,ink,2);oval(c,1,-24,4,4,ink);
            }else{
                path(c,'M0 -4 C-35 -25 -14 -49 0 -32 C14 -49 35 -25 0 -4Z',art==='dream'?'#ae90ee':red,cream,1.4);
                if(art==='dream')oval(c,14,-37,5,5,gold);
            }break;
        case 'bell':
            path(c,'M-20 -11 L-15 -18 Q-15 -44 0 -43 Q15 -43 15 -18 L20 -11Z',gold,ink,2);
            line(c,-15,-18,15,-18,'#ba4d30',2);oval(c,0,-8,5,5,red,ink);break;
        case 'flute':case 'clap':case 'oil':
            if(art==='oil'){line(c,0,-6,0,-45,ink,3);stamp(c,0,-25,2.25,()=>lantern(c,0,0,t));}
            else if(art==='flute'){
                line(c,-25,-8,24,-39,ink,11);line(c,-25,-8,24,-39,gold,8);
                for(let i=0;i<5;i++)oval(c,i*7-13,-16-i*4.4,1.9,1.9,ink);
            }else for(let j of [-1,1])stamp(c,j*8,-20,1,()=>{box(c,-5,-20,10,40,'#c26739',gold,2);line(c,-4,6,4,6,red,3);},j*(.3+.22*Math.sin(t*5)));
            break;
    }
}

function island(c,w,water,ice){
    c.save();c.scale(w/100,1);
    // The raised lip and strata give each piece of the scroll a cut-paper edge.
    path(c,'M-51 0 L-41 15 L-26 18 L-14 26 L26 21 L41 10 L51 0Z','#14344b','#0b233e',1.5);
    path(c,'M-49 0 L-32 9 L-12 8 L-7 19 L14 13 L32 13 L48 0Z','#3c6470','#102c46',1.3);
    oval(c,0,1,51,9,ice?'#b4f5ff':water?'#2183a5':'#4c9f7d',ice?cream:water?aqua:'#afe4b2',1.4);
    if(ice)path(c,'M-30 1 L-19 -3 L-24 2 L3 0 L-1 5 M2 0 L11 -4 L21 0 L30 -3',null,cream,1.2);
    else if(!water){
        path(c,'M-50 0 Q-30 -4 0 -2 Q27 1 50 -1 Q20 4 0 2 Q-32 1 -50 0Z','#f0c593');
        for(const x of [-36,-26,24,32])oval(c,x,4,2,1,lime);
    }
    c.restore();
}
function background(c,w,h,image,level){
    const ch=chapters[level.chapter];
    const g=c.createLinearGradient(0,0,0,h);
    ch.sky.forEach((k,i)=>g.addColorStop(i*.29,k));g.addColorStop(1,'#0a243c');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    if(image.naturalWidth){
        c.save();c.globalAlpha=.87;
        const ww=Math.max(w,h*1.777),hh=ww*image.naturalHeight/image.naturalWidth;
        // Keep the moon round on portrait and ultrawide screens.
        c.drawImage(image,(w-ww)*.74,Math.min(0,h*.18-hh*.18),ww,hh);c.restore();
    }
    const wash=c.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,ch.sky[0]+'58');wash.addColorStop(.4,ch.sky[1]+'30');
    wash.addColorStop(.69,'#14385756');wash.addColorStop(1,'#071631dc');
    c.fillStyle=wash;c.fillRect(0,0,w,h);
    for(const end of [false,true]){
        const scale=Math.min(h/230,w/660);
        c.save();c.translate(end?w:0,h*.94);c.scale((end?-1:1)*scale,scale);
        path(c,'M0 -33 L12 -45 L49 -32 L75 20 L0 20Z','#0f2c3f');
        tree(c,8,-26,1.8,ch.leaf,true);
        c.restore();
    }
}
export class Landscape{
    constructor(canvas){
        this.canvas=canvas;this.c=canvas.getContext('2d');
        this.bg=document.createElement('canvas');
        this.image=new Image();this.image.onload=()=>{this.key='';this.refresh?.();};
        this.image.src=new URL('./lake.jpg',import.meta.url).href;
    }
    draw(level,state,result,time,{flight=null,change=null,quiet=false}={}){
        const {canvas,c,bg}=this,w=canvas.clientWidth,h=canvas.clientHeight;
        if(!w||!h)return;
        const dpr=Math.min(2,globalThis.devicePixelRatio||1);
        const key=[level.id,w,h,dpr].join('-');
        if(key!==this.key){
            this.key=key;
            canvas.width=bg.width=Math.round(w*dpr);canvas.height=bg.height=Math.round(h*dpr);
            const layer=bg.getContext('2d');layer.scale(dpr,dpr);background(layer,w,h,this.image,level);
        }
        c.setTransform(1,0,0,1,0,0);c.drawImage(bg,0,0);
        c.scale(dpr,dpr);c.lineJoin='round';c.lineCap='round';
        const n=state.length,step=Math.min(w/(n+1.03),w*.68/n,h*1.55);
        const start=(w-step*(n-1))/2,base=h*.69;
        const unit=Math.min(h/167,step/102,2.15),hill=Math.min(h*.08,step*.13);
        const at=i=>start+step*i,ground=i=>base+Math.sin(i*3.8+level.id*.4)*hill;
        const chapter=chapters[level.chapter],t=quiet?0:time;
        const rain=result.weather.some(x=>'霖淋雷'.includes(x)),snow=result.weather.some(x=>'霜雹'.includes(x));
        // Rain and frost can coexist on the last scroll. Each has its own speed and pattern.
        if(rain){
            c.fillStyle='#153c6670';c.fillRect(0,0,w,h);
            for(let i=0;i<w/8;i++){
                const x=rnd(i)*w,y=(rnd(i+43)*h+t*152)%h;
                line(c,x,y,x-3,y+10,'#aceffc88',1);
            }
        }
        if(snow){
            c.fillStyle='#93e1ff2d';c.fillRect(0,0,w,h);
            for(let i=0;i<w/8;i++){
                const x=rnd(i+131)*w,y=(rnd(i+67)*h+t*44)%h;
                oval(c,x+Math.sin(t+i)*6,y,i%3===0?2:1,1.5,'#fffdf3bf');
            }
        }
        if(result.weather.some(x=>'晴昭'.includes(x)))glow(c,w*.72,h*.14,h*.83,'#ffd66e97');
        if(!quiet)for(let i=0;i<24;i++){
            const x=rnd(i+39)*w+Math.cos(t*.7+i)*7,y=h*(.21+rnd(i)*.73)+Math.sin(t+i)*6;
            glow(c,x,y,6,'#ffbf4675');oval(c,x,y,1.2,1.2,cream);
        }
        const from=Math.max(19,start-step*.74),to=w-from;
        const pos=i=>i<0?from:i===n?to:at(i);
        const floor=i=>i<0||i===n?base:ground(i);
        const who=flight===null?-1:flight;
        for(let i=0;i<=n;i++){
            const ok=i===n?result.won:result.flags[i].pass;
            c.save();c.setLineDash(ok?[5,4]:[2,6]);
            line(c,pos(i-1),floor(i-1),pos(i),floor(i),ok?'#ffeead':'#b1ddee96',ok?2.5:1.5);
            c.restore();
        }
        const small=Math.min(h/145,Math.max(.55,from/37),Math.max(.5,step/80),1.8);
        for(const x of [from,to])stamp(c,x,base,small,()=>island(c,57,false));
        stamp(c,to,base-3,small*.78,()=>gate(c,t));
        for(let i=0;i<n;i++){
            const a=result.flags[i],x=at(i),y=ground(i),art=glyphs[state[i]].art;
            const water=['pool','marsh','wave','stream','river','boat','bridge','anchor','bubble'].includes(art);
            const ice=result.weather.includes('霜')&&'池沼湘'.includes(state[i]);
            const fx=change?.indices.includes(i)?clamp(change.fraction):1;
            const route=result.flags[i].pass;
            stamp(c,x,y,unit,()=>{
                island(c,Math.min(164,step*.88/unit),water,ice);
                if(route)glow(c,0,0,42,'#ffdf793c');
                if(!ice)stamp(c,0,-3-6*Math.sin(fx*Math.PI),.87+.13*smooth(fx),
                    ()=>object(c,art,t,chapter,art==='sprout'&&rain));
                if(level.goals[i]==='push'){
                    const dx=route?(-21+50*smooth(fx)): -20;
                    chest(c,dx,2-(route?10*Math.sin(Math.PI*fx):0),route&&who>i);
                }
                if(ice)for(const k of [-1,0,1])label(c,18*k,-14-3*Math.cos(k), '✧',cream,15);
                if(fx<1)for(let j=0;j<13;j++){
                    const a=j*2.4,r=fx*51;
                    oval(c,r*Math.cos(a),-16+r*Math.sin(a),1.5,3*(1-fx),j%2?gold:cream,null,1,a);
                }
            });
            const size=Math.max(24,Math.min(53,unit*34)),v=y+Math.max(8,unit*7);
            stamp(c,x,v,1,()=>{
                const col=route?'#bcfff0':'#ffe1a2';
                glow(c,0,size*.36,size*.9,route?'#63ffde55':'#ffc56340');
                box(c,-size*.54,-size*.11,size*1.08,size*1.12,route?'#10484aef':'#16233cf5',col,1.3,7);
                label(c,0,size*.47,state[i],col,size*.85);
            });
        }
        const idx=Math.floor(who),fraction=who-idx;
        const a=clamp(fraction),b=Math.min(n,idx+1);
        const x=pos(idx)*(1-a)+pos(b)*a;
        const y=floor(idx)*(1-a)+floor(b)*a-4-Math.sin(Math.PI*a)*Math.min(h*.24,45)
            -(flight===null?0:Math.min(h*.24,58)*Math.sin(Math.PI*(who+1)/(n+1)));
        oval(c,x,base,small*14,3,'#172b4888');
        stamp(c,x,y,small,()=>bird(c,t,flight!==null&&fraction>0));
        if(!quiet&&navigator.hardwareConcurrency>2)globalThis.CashArcadeNeon?.apply(canvas,{strength:.12,spread:.62,threshold:.72,scale:5});
    }
}
