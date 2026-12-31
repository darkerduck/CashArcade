// Dimensions in workshop millimetres. Each ring owns the glass it started with.
// Local surface stretch determines wall thickness and hence further compliance.
export const N=25, SOFT=470, LIMIT=.86;
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const row=i=>i/(N-1);
const rings=fn=>Array.from({length:N},(_,i)=>fn(row(i),i));
export const wave=(x,center,width)=>Math.exp(-(((x-center)/width)**2));
export const minerals=[
    ['海藍石','#38e7ff'],['紫晶','#b58aff'],['薔薇石','#ff648f'],
    ['琥珀','#ffb43c'],['孔雀石','#27f6aa'],['月長石','#eef4ff']
];
export const patterns=['星河','螺旋','潮汐','花羽'];
export const forms=['星雲球','海底花瓶','星球吊燈','水晶狐狸','水母風鈴','花冠盞'];
export const speeds=['慢退火','送風','急冷'];
export const base=[
// total height, radius as a function of distance down from the top
    [58,t=>29*bulb(t)],
    [76,t=>12+17*wave(t,.65,.255)+5*wave(t,0,.05)+7*wave(t,1,.06)],
    [53,t=>32*bulb(t)],
    [61,t=>26*bulb(t)*(1+.46*(t-.5))],
    [41,t=>34*Math.sqrt(Math.max(.00008,t*(2-t)))*(1-.09*wave(t,.95,.18))],
    [48,t=>15+18*(1-t)**.72-2*wave(t,.86,.11)]
];
const bulb=t=>Math.sqrt(Math.max(.00008,4*t*(1-t)));
export const openTop=form=>form===1||form===5;
export const neckIndex=4;
export const width=g=>Math.max(...g.r)*2;
export const neck=g=>g.r[neckIndex]*2;
export const mean=g=>g.temp.reduce((a,b)=>a+b,0)/N;
const pliable=temp=>clamp((temp-SOFT)/270,0,1);
function spacing(r,h,i){
    const lo=Math.max(i-1,0),hi=Math.min(i+1,N-1);
    return Math.hypot(h*(hi-lo)/(N-1),r[hi]-r[lo]);
}
export function blank(form=0,seed=Math.random()){
    const [h,profile]=base[form],r=rings(t=>profile(t));
    return {form,h,r,temp:rings(()=>925),pattern:0,dyes:[],flow:0,seed,stress:0,peak:0,
        phase:'work',speed:0,fault:'',elapsed:0};
}
const stock=base.map((_,i)=>blank(i,0));
export function walls(g){
    const s=stock[g.form];
    return rings((t,i)=>{
        const hoop=g.r[i]/s.r[i],along=spacing(g.r,g.h,i)/spacing(s.r,s.h,i);
        // Caps are small curved patches, not vanishing cylinders.
        return 3.05/(hoop**.91*along**.78);
    });
}
export const thin=g=>Math.min(...walls(g));
function fail(g,why){g.fault=why;g.phase='broken';}
export function check(g){
    if(thin(g)<LIMIT||width(g)>121)fail(g,'薄壁破裂');
}
export function pinch(g,at,radial,vertical){
    if(g.phase!=='work')return;
    const hot=pliable(g.temp[Math.round(at*(N-1))]);
    if(!hot)return;
    const height=clamp(g.h+vertical*hot,32,112);
    const stretch=height/g.h;
    // Soften the edges of the jaws. A vertical pull borrows glass from the girth.
    const s=stock[g.form];
    g.r=g.r.map((r,i)=>{
        const k=pliable(g.temp[i])*hot;
        const next=r/Math.pow(stretch,.28*k)+radial*k*wave(row(i),at,.132)*Math.min(1,s.r[i]/11);
        return Math.max(s.r[i]*.35,next);
    });
    g.h=height;
    check(g);
}
export function dye(g,at,angle,ore){
    if(g.phase!=='work'||g.temp[Math.round(at*(N-1))]<=SOFT)return false;
    const last=g.dyes.at(-1);
    if(last?.ore===ore&&Math.abs(last.at-at)<.055&&Math.abs(last.angle-angle)<.24)return false;
    g.dyes.push({ore,at,angle});
    if(g.dyes.length>16)g.dyes.shift();
    return true;
}
export function anneal(g){
    if(g.phase!=='work')return;
    g.phase='cool';g.speed=0;g.elapsed=0;
}
export function load(g,level=g.speed){
    const wall=thin(g),temp=mean(g);
    const diff=Math.max(...g.temp)-Math.min(...g.temp);
    return [0,.29,1.65][level]*Math.max(0,(temp-180)/650)*(1+diff/420)*2.4/Math.max(.86,wall);
}
// Fixed substeps keep long presses equivalent on 30 Hz and 120 Hz displays.
export function step(g,seconds,tool='',at=.5){
    for(let left=seconds;left>1e-8;left-=1/60){
        const dt=Math.min(left,1/60);
        const cooling=g.phase==='cool';
        if(!cooling&&g.phase!=='work')break;
        const t=g.temp;
        if(cooling){
            const stress=load(g);
            g.stress=clamp(g.stress+dt*(stress-.13),0,1);
            g.peak=Math.max(g.peak,g.stress);
            if(g.stress>=1){fail(g,'急冷碎裂');break;}
        }
        g.temp=t.map((v,i)=>{
            const adjacent=(t[i-1]??v)+(t[i+1]??v)-2*v;
            const fire=tool==='fire'&&!cooling?560*wave(row(i),at,.17):0;
            const loss=cooling?[147,268,445][g.speed]:Math.max(0,(v-280)*.028);
            return clamp(v+dt*(adjacent*1.65+fire-loss),25,1080);
        });
        if(cooling){
            g.elapsed+=dt;
            if(Math.max(...g.temp)<=60){g.phase='done';g.temp.fill(25);}
        }else if(tool==='blow'){
            const wall=walls(g);
            let vertical=0;
            const s=stock[g.form];
            g.r=g.r.map((r,i)=>{
                const change=dt*pliable(g.temp[i])*Math.pow(3.05/wall[i],.63);
                vertical+=change;
                return r+change*.115*s.r[i];
            });
            g.h=Math.min(112,g.h+vertical/N*3.6);
            check(g);
        }
    }
}
export function valid(g){
    return g&&Number.isInteger(g.form)&&!!base[g.form]&&between(g.h,32,112)&&
        Array.isArray(g.r)&&g.r.length===N&&g.r.every(v=>between(v,.01,61))&&
        Array.isArray(g.temp)&&g.temp.length===N&&g.temp.every(v=>between(v,25,1080))&&
        Array.isArray(g.dyes)&&g.dyes.length<=16&&g.dyes.every(z=>z&&Number.isInteger(z.ore)&&!!minerals[z.ore]&&
            between(z.at,0,1)&&between(z.angle,-100,100))&&between(g.seed,0,1)&&between(g.flow,0,2*Math.PI)&&
        Number.isInteger(g.pattern)&&!!patterns[g.pattern]&&['work','cool','done'].includes(g.phase)&&
        between(g.stress,0,1)&&between(g.peak,g.stress,1)&&between(g.elapsed,0,10)&&
        Number.isInteger(g.speed)&&!!speeds[g.speed]&&!g.fault&&thin(g)>=LIMIT&&width(g)<=121;
}
function between(x,min,max){return Number.isFinite(x)&&x>=min&&x<=max;}
