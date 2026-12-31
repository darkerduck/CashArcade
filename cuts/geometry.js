// Coordinates are in metres on the vertical centre plane of the roadway.
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export const point=(x,y)=>({x,y});
export const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const segment=(x,y,u,v)=>[point(x,y),point(u,v)];
export const edges=poly=>poly.map((p,i)=>[p,poly[(i+1)%poly.length]]);
const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function meets([a,b],[c,d]){
    const p=cross(a,b,c),q=cross(a,b,d);
    return p*q<=0 && Math.abs(p-q)>1e-7 && cross(c,d,a)*cross(c,d,b)<=0;
}
export function distance(p,[a,b]){
    const x=b.x-a.x,y=b.y-a.y;
    const f=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
    return length(p,point(a.x+f*x,a.y+f*y));
}
export function contains(poly,p){
    return edges(poly).every(([a,b])=>cross(a,b,p)>=-1e-6);
}
export const rectangle=(x,y,r,t)=>[point(x,y),point(r,y),point(r,t),point(x,t)];
export const area=poly=>edges(poly).reduce((sum,[a,b])=>sum+a.x*b.y-a.y*b.x,0)/2;
export const centre=poly=>point(poly.reduce((s,p)=>s+p.x,0)/poly.length,poly.reduce((s,p)=>s+p.y,0)/poly.length);

// A blade must pass through two distinct edges. Only split convex pieces;
// discard grazing cuts to keep the fixture vertices separated.
export function split(poly,[a,b]){
    if(length(a,b)<.12)return null;
    const sides=[[],[]];
    for(const [c,d] of edges(poly)){
        const u=cross(a,b,c),v=cross(a,b,d);
        if(u>=-1e-7)sides[0].push(c);
        if(u<=1e-7)sides[1].push(c);
        if(u*v>=0||Math.min(Math.abs(u),Math.abs(v))<1e-7)continue;
        const f=u/(u-v);
        const p=point(c.x+f*(d.x-c.x),c.y+f*(d.y-c.y));
        sides.forEach(s=>s.push(p));
    }
    if(sides.some(s=>s.length<3||s.length>8||area(s)<.045||edges(s).some(([c,d])=>length(c,d)<.025)))return null;
    const ends=sides[0].filter(p=>sides[1].includes(p));
    if(ends.length!==2||ends.some(p=>distance(p,[a,b])>.035))return null;
    return sides;
}
