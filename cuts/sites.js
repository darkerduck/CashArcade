import {rectangle,point,clamp} from './geometry.js';

export const materials={
    steel:{name:'鋼骨',density:1.75,tint:0x178cae},
    wood:{name:'木構',density:.88,tint:0xcd7532},
    stone:{name:'混凝土',density:2.45,tint:0x667fa5},
};
export const districts=[
    ['港灣工區','潮汐港',0x39d9f0,0x344977],
    ['杉林峽谷','林場',0x78e6ac,0x235567],
    ['雲端貨站','貨運港',0xffbd52,0x924656],
    ['雙塔河谷','雙塔',0xc3aaff,0x564588],
    ['風力海岸','海岸',0x9acbff,0x295786],
    ['震央都會','市中心',0xff9272,0x814566],
];
export const thickness=.8;
const light=[1],pair=[1,1.35],heavy=[1,1.25,2.6];
export const sites=[];
function add(zone,name,span,layout,opts={}){
    const spec={id:sites.length,zone,name,span,layout,material:'steel',loads:pair,wind:0,par:1,...opts};
    sites.push(spec);
}
// Each district introduces a new interaction. The cutting budget is always three.
add(0,'第一道橋',7,'left',{loads:light});
add(0,'反向起重',7.9,'right',{loads:light});
add(0,'港口纜繩',8.4,'left',{cable:true});
add(0,'舊倉庫',6.7,'right',{cable:true,material:'stone'});
add(0,'高出一層',7.6,'left',{excess:1.9,par:2});

add(1,'杉木棧道',7.5,'right',{material:'wood',excess:2.4,par:2});
add(1,'林場吊運',8.8,'drop',{material:'wood'});
add(1,'斷木谷',8.2,'left',{material:'wood',charge:true,par:2});
add(1,'過長的吊板',8.6,'drop',{material:'wood',excess:1.8,par:2});
add(1,'山頂伐木場',7.2,'right',{material:'wood',charge:true,excess:1.65,par:3});

add(2,'千斤吊架',9.6,'drop',{material:'stone',loads:heavy});
add(2,'紅色卡榫',8.6,'right',{charge:true,material:'stone',par:2});
add(2,'鐵道吊車',8.1,'drop',{charge:true,par:2});
add(2,'卸貨棧台',8.9,'left',{material:'stone',excess:2.2,cable:true,par:2,loads:heavy});
add(2,'貨櫃轉運站',10,'drop',{excess:1.5,charge:true,par:3,loads:heavy});

add(3,'河心相會',11,'twin',{par:2});
add(3,'錯位橋墩',13,'twin',{offset:-1.25,material:'wood',par:2});
add(3,'兩岸鋼索',12.4,'twin',{cable:true,offset:.85,par:2});
add(3,'修短一翼',12,'twin',{excess:1.9,par:3});
add(3,'半島工程',13.2,'twin',{offset:-.8,charge:true,par:3,loads:heavy});

add(4,'迎風上岸',7.9,'left',{wind:-1.65,material:'wood'});
add(4,'下風處',8.5,'right',{wind:2.3,cable:true,material:'stone'});
add(4,'搖晃的貨台',7.6,'drop',{wind:1.8,excess:1.45,par:2});
add(4,'海岬高樓',9.2,'right',{wind:1.4,excess:2.4,charge:true,par:3});
add(4,'海峽合龍',13.4,'twin',{wind:-2,offset:.9,material:'stone',par:2,loads:heavy});

add(5,'加固工程',8.6,'drop',{loads:heavy,weak:true,par:2});
add(5,'最後一輛',9.1,'left',{loads:heavy,weak:true,cable:true,par:2});
add(5,'救援走廊',12.7,'twin',{loads:heavy,offset:-.95,excess:1.55,par:3,wind:1.5});
add(5,'醫院急件',8,'drop',{loads:heavy,weak:true,excess:2.1,par:3});
add(5,'重建之夜',13.8,'twin',{loads:heavy,weak:true,wind:2,offset:.7,charge:true,par:3,cable:true});

export const defaults={span:8,layout:'left',material:'steel',wind:0,loads:2,excess:0,cable:false,charge:false,weak:false};
export function sandbox(options={}){
    const o={...defaults,...options};
    const number=(v,a,b,f)=>Number.isFinite(v)?clamp(v,a,b):f;
    return {id:-1,zone:0,name:'自由拆除',par:3,
        span:number(o.span,6,14,8),layout:['left','right','drop','twin'].includes(o.layout)?o.layout:'left',
        material:Object.hasOwn(materials,o.material)?o.material:'steel',wind:number(o.wind,-3,3,0),
        loads:[light,pair,heavy][o.loads-1]||pair,excess:number(o.excess,0,3,0),
        cable:!!o.cable,charge:!!o.charge,weak:!!o.weak};
}

export function blueprint(spec){
    const {span:s,layout,material,offset=0,weak=false}=spec,mid=s/2+offset;
    const blocks=[],links=[],supports=[],charges=[],seams=[];
    const ground=[[-18,0,0],[s,s+18,0],[s-.78,s,-thickness-.03],[0,.78,-thickness-.03]];
    const addBlock=(poly,mat=material)=>blocks.push({poly,mat})-1;
    function line(id,a,b,kind){
        links.push({id,a,b,kind});
    }
    function tower(right,reach,extra=0){
        const x=right?s:0,d=right?-1:1;
        const pos=(u,h)=>point(x+d*u,h);
        const panel=(lo,hi)=>rectangle(Math.min(x,x+d*thickness),lo,Math.max(x,x+d*thickness),hi);
        const h=reach+extra;
        let base,top;
        if(weak){
            base=addBlock(panel(0,reach*.5));top=addBlock(panel(reach*.5,h));
            seams.push({a:base,b:top,p:pos(.4,reach*.5),width:reach});
        }else base=top=addBlock(panel(0,h));
        supports.push({id:base,p:pos(0,0),d});
        line(base,pos(-1.45,.05),pos(.08,1.72),'brace');
        if(spec.cable)line(top,pos(-2.65,.06),pos(.1,reach*.83),'cable');
        if(extra)line(top,pos(.41,h+1.13),pos(.41,h-.4),'tie');
        if(spec.charge&&(!right||layout==='right'))charges.push({id:top,p:weak?pos(-1.65,1.24):pos(1.23,reach*.72),mount:weak?pos(.05,reach*.72):pos(.74,reach*.72),d});
    }
    if(layout==='drop'){
        const y=2.85+(s-6)*.19,extra=spec.excess||0;
        const left=.08,right=s-.08;
        const slab=(l,r)=>rectangle(l,y,r,y+thickness);
        const a=addBlock(slab(left,weak?mid:right+extra));
        const b=weak?addBlock(slab(mid,right+extra)):a;
        if(weak)seams.push({a,b,p:point(mid,y+.4),width:s});
        line(a,point(.86,y+3.6),point(.86,y+.65),'cable');
        line(b,point(s-.86,y+3.6),point(s-.86,y+.65),'cable');
        if(spec.cable)line(a,point(-.9,y+3.6),point(.16,y+.6),'cable');
        if(extra)line(b,point(s+extra-.35,y+3.6),point(s+extra-.35,y+.65),'tie');
        if(spec.charge)charges.push({id:a,p:point(mid-1.2,y-.47),mount:point(mid-1.2,y+.06),d:0});
    }else if(layout==='twin'){
        ground.push([mid-.9,mid+.9,-thickness-.03]);
        tower(false,mid-.08,spec.excess);
        tower(true,s-mid-.08);
    }else tower(layout==='right',s-.13,spec.excess);
    const limit=Math.max(4.3,...blocks.flatMap(b=>b.poly.map(p=>p.y)),...links.map(l=>l.a.y));
    const props=seams.map(j=>{
        const x=layout==='drop'?mid:j.p.x<mid?j.width/2:s-j.width/2;
        return {x,a:point(x,-2.56),b:point(x,-1.41)};
    });
    return {spec,ground,blocks,links,supports,charges,seams,props,mid,limit};
}
