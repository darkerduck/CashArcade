import * as T from '../vendor/three-r186/build/three.module.js';
import { texture } from '../aurora/optics.js?v=1';

const pi = Math.PI;
const light = (color,power) => new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power)});
function metal(color) {
    return new T.MeshPhongMaterial({color,specular:0x465080,shininess:32});
}
export function randomSource(seed) {
    return () => {
        seed = (Math.imul(seed,1664525)+1013904223)>>>0;
        return seed/4294967296;
    };
}
function panel(text, tint, side='06') {
    const map = texture(768,160,c=>{
        c.fillStyle='#0c0823';c.fillRect(0,0,768,160);
        c.fillStyle=tint;c.fillRect(0,4,768,6);c.fillRect(0,150,768,6);
        c.save();c.transform(1,0,-.23,1,0,0);
        for(let i=0;i<4;i++)c.fillRect(48+i*19,36,11,88);
        c.font='900 78px Arial, sans-serif';c.fillStyle='#effbff';c.textAlign='center';
        c.shadowColor=tint;c.shadowBlur=14;c.fillText(text,390,108,483);
        c.restore();c.font='italic 900 65px Arial';c.fillStyle=tint;c.fillText(side,632,105,110);
    });
    return new T.MeshBasicMaterial({map,color:new T.Color(1.6,1.6,1.6)});
}
function windows(rng, tint) {
    const map=texture(256,512,c=>{
        c.fillStyle='#080d25';c.fillRect(0,0,256,512);
        for(let y=0;y<34;y++) {
            const row=rng()>.72 ? tint : '#8bbaff';
            for(let x=0;x<11;x++) {
                c.fillStyle=rng()>.92?'#ffb879':row;
                c.globalAlpha=rng()>.61 ? .34+rng()*.64:rng()*.12;
                c.fillRect(5+x*23,9+y*14.63,19,7.32);
            }
        }
        c.globalAlpha=.7;c.fillStyle=tint;c.fillRect(1,2,2,511);
        c.fillRect(0,5,256,2.6);
    });
    return new T.MeshBasicMaterial({map});
}

// Distance across the road and cumulative arc distance go into UVs. Split at
// the seam so reflections are continuous, while the chequered paint wraps.
export function asphaltGeometry(track) {
    const v=[], uv=[], triangles=[];
    const n=track.points.length;
    for(let i=0;i<=n;i++){
        const p=track.points[i%n], a=track.points[(i+n-1)%n], b=track.points[(i+1)%n];
        const x=b.x-a.x, z=b.y-a.y, len=Math.hypot(x,z);
        for(const dx of [-1,1]) {
            const width=(track.width*.5+1.5)*dx;
            v.push(p.x-z/len*width,0,p.y+x/len*width);
            uv.push(width,i===n?track.length:track.segments[i].start);
        }
        const k=i*2;
        if(i>0)triangles.push(k-2,k-1,k,k,k-1,k+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(triangles);
    return g;
}

// Each static material has one draw call, including the luminous strips.
// The curved edge is the same self-intersection-trimmed path used in 2D.
export function buildCircuit(track, index, api, edges, road) {
    const root=new T.Group(), rng=randomSource(33+index*130);
    const {pointAt, nearestPoint, wrapAngle}=api;
    const surface=new T.Mesh(asphaltGeometry(track),road);
    surface.layers.set(1);root.add(surface);
    const cube=new T.BoxGeometry(), board=new T.PlaneGeometry(), cone=new T.ConeGeometry(1,1,8);
    const batch=new Map(), obj=new T.Object3D();
    const accent=track.color, second=['#ff237f','#38f8f4','#f13c84'][index];
    const dark=metal(0x111329), steel=metal(0x4f5980), black=metal(0x070a19);
    const cool=light(accent,2.55), hot=light(second,2.84), amber=light(0xff9220,2.6);
    const ice=light(0xc5fcff,3.4), laser=light(0x177bff,3.6), scarlet=light(0xff1640,3.5);
    const colors=[hot,cool], name=['NIGHT RUN','BAY AREA','SUMMIT'][index];
    const ads=[panel('NEON DRIFT',accent),panel(name,second,'»'),panel('SIDEWAYS',accent,'///'),panel('疾 走',second,'>>')];
    const screens=Array.from({length:3},(_,i)=>windows(rng,[accent,second,'#797dff'][i]));
    const sea = new T.Mesh(new T.PlaneGeometry(4100,4100),new T.MeshBasicMaterial({color:[0x090d25,0x10193c,0x100f24][index]}));
    sea.position.set(500,-12,380);sea.rotation.x=-pi/2;sea.layers.set(1);root.add(sea);

    function shape(geo,mat,x,y,z,w,h,d,rot=0,roll=0,paint=null) {
        obj.position.set(x,y,z);obj.rotation.set(0,rot,roll,'YXZ');
        obj.scale.set(w,h,d);obj.updateMatrix();
        const key=geo.id+'/'+mat.id;
        if(!batch.has(key)) batch.set(key,{geo,mat,instances:[]});
        batch.get(key).instances.push({matrix:obj.matrix.clone(),paint});
    }
    const box=(...args)=>shape(cube,...args);
    const sample=s=>pointAt(s/track.length,track);
    function prop(p,mat,cross,y,w,h,d,roll=0,ds=0,geo=cube) {
        const x=p.x+p.nx*cross+p.ny*ds, z=p.y+p.ny*cross-p.nx*ds;
        shape(geo,mat,x,y,z,w,h,d,-p.angle-pi/2,roll);
    }
    const rail=track.width*.5;
    for(const [i,path] of edges.entries()) {
        for(let j=0;j<path.length;j++) {
            const a=path[j], b=path[(j+1)%path.length];
            const dx=b.x-a.x, dz=b.y-a.y,len=Math.hypot(dx,dz),rot=-Math.atan2(dz,dx);
            const x=a.x+dx*.5,z=a.y+dz*.5;
            box(dark,x,-4,z,len+.36,15,2.66,rot);
            box(steel,x,3.83,z,len+.23,.67,2.92,rot);
            box(colors[i],x,3.08,z,len+.27,.86,2.84,rot);
            box(colors[i],x,.48,z,len+.28,.33,2.95,rot);
            if(j%2===0) {
                box(black,a.x,3.5,a.y,1.44,3.42,3.22,rot);
                box(j%6===0?ice:colors[i],a.x,4.88,a.y,1.32,.59,3.41,rot);
            }
        }
    }
    // Keep out of the chase camera's line of sight on double-back sections.
    for(let s=0;s<track.length-32;s+=38) {
        const p=sample(s), bend=wrapAngle(sample(s+22).angle-sample(s-22).angle);
        if(Math.abs(bend)>.143) {
            const d=Math.sign(bend),x=-d*(rail+1.6);
            prop(p,dark,x,9.4,1,10,26);
            for(const ds of [-8,0,8]) for(const h of [-1,1]) {
                const face=-p.angle+(d>0?-pi:0);
                const cx=p.x+p.nx*(x+d*.79)+p.ny*ds, cz=p.y+p.ny*(x+d*.79)-p.nx*ds;
                box(amber,cx,9.4+h*1.63,cz,5.63,1.42,.44,face,h*d*.768);
            }
        }
        if(s%76===0) for(const dir of [-1,1]) {
            const side=dir*(rail+5), c=dir<0?hot:cool;
            prop(p,steel,side,16,1.16,34,1.03);
            prop(p,c,side-dir*.64,23,.2,15,1.16);
            prop(p,steel,side-dir*4.2,34.4,10,1,1.6,-dir*.36);
            prop(p,ice,side-dir*9.22,36.14,5,.74,2.14);
            prop(p,c,side-dir*9.22,36.6,5.46,.6,2.48);
        }
    }

    function arch(p,finish) {
        for(const dir of [-1,1]) {
            const x=dir*(rail+3);
            prop(p,dark,x,21,4.5,46,5);
            prop(p,finish?ice:cool,x,22,.71,44,5.4);
            prop(p,steel,x-dir*6.2,38,18,2,3,-dir*.79);
            for(let k=0;k<3;k++)prop(p,k===1?ice:hot,x,17+k*4.6,5,1.3,5.64);
        }
        prop(p,dark,0,45,127,4,4);
        prop(p,finish?hot:cool,0,42.69,124,.79,5);
        if(finish) {
            prop(p,ads[0],0,46.5,70,14.6,1,0,-2.17,board);
            for (const dir of [-1,1]) for(let j=0;j<4;j++) {
                prop(p,j===0?ice:hot,dir*(39+j*5),46.33,2.24,7,4.4,-.27);
            }
        }
    }
    arch(sample(0),true);
    for(let i=1;i<8;i++) {
        const p=sample(track.length*i/8);
        if(i%2===0)arch(p,false);
        for(const d of [-1,1]) {
            prop(p,cool,d*54,.09,2.8,.16,7);
            prop(p,ice,d*54,.09,2.8,.16,2.1,0,5.6);
        }
    }
    // Open hoops make the racing line visible at a distance.
    const ringStart=[.102,.611,.868][index], hoops=[8,9,7][index];
    for(let j=0;j<hoops;j++){
        const p=sample(track.length*ringStart+j*19);
        for(const d of [-1,1]){
            prop(p,dark,d*61,6.5,4.3,15,3.54);
            prop(p,laser,d*58.64,6.8,.85,14.1,2.41);
        }
        for(let k=-8;k<=8;k++) {
            const a=k*pi/17, x=Math.sin(a), y=Math.cos(a);
            prop(p,dark,x*61,14+y*61,11.58,4,3.74,-a);
            prop(p,j%4===0?cool:laser,x*58.8,14+y*58.8,10.97,.83,2.9,-a);
            prop(p,ice,x*59.56,14+y*59.56,10.96,.48,4,-a);
        }
    }

    // The interior stays low. Higher structures beyond the outside barrier
    // leave room for the camera to swing around a hairpin without clipping.
    function free(x,z,radius) {
        return nearestPoint(x,z,track).distance > rail+radius;
    }
    function tower(x,z,w,height,depth) {
        const m=screens[Math.floor(rng()*3)];
        box(m,x,height/2-10,z,w,height,depth);
        box(dark,x,height-8,z,w*.7,5,depth*.7);
        box(rng()>.4?cool:hot,x,height-9,z,w*1.012,1.4,depth*1.014);
        if(rng()>.46) {
            box(steel,x,height+3,z,.86,18,.86);
            box(scarlet,x,height+12.3,z,1.49,1.6,1.49);
        }
        if(rng()>.53)for(const d of [-1,1])for(const f of [-1,1]) {
            box(d>0?hot:cool,x+d*w*.498,height*.48,z+depth*.496*f,.97,height*.87,1.04);
        }
    }
    for(let i=0;i<132;i++) {
        const a=(i+.5)*2*pi/132, r=635+rng()*383;
        const x=500+r*Math.cos(a),z=380+r*Math.sin(a);
        if(index!==2) tower(x,z,34+rng()*54,45+rng()*(index?155:294),40+rng()*40);
        else {
            const h=132+rng()*267;
            shape(cone,dark,x,h/2-17,z,137,h,152,a);
            shape(cone,steel,x,h*.893-17,z,33,h*.231,36,a);
        }
    }
    for (let s=0;s<track.length;s+=53) {
        const p=sample(s),side=-(126+rng()*28);
        const x=p.x+p.nx*side,z=p.y+p.ny*side;
        if(!free(x,z,54))continue;
        if(index===0) {
            tower(x,z,36+rng()*29,68+rng()*135,36+rng()*18);
            if(s%159===0) {
                prop(p,steel,-76,17,2,34,2);
                prop(p,ads[1+Math.floor(rng()*3)],-76,34,55,11.46,1,0,-1.6,board);
            }
        } else if(index===1) {
            const paint=[0xdc2956,0x168ad3,0x966eff,0xff8421];
            for(let k=0;k<2+rng()*2;k++)box(steel,x,k*15-2,z,41,14,43,-p.angle,0,paint[Math.floor(rng()*4)]);
            if(s%265===0) {
                const w=side-27;
                for(const d of [-1,1])prop(p,steel,w,62,6,135,7,0,d*14);
                prop(p,cool,w,110,7,2,48);
                prop(p,dark,w+7,102,143,7,8,.18);
                prop(p,amber,w+7,106,143,1,8.55,.18);
                prop(p,hot,w,129,6,5,10);
                prop(p,steel,w+61,84,1,58,1);
                prop(p,amber,w+61,55,6,6,6);
            }
        } else {
            for(let j=0;j<7;j++){
                const h=27+rng()*59, tx=x+rng()*60-30,tz=z+rng()*60-30;
                box(black,tx,h*.17-6,tz,2.4,h*.45+12,2.4);
                for(let k=0;k<3;k++)shape(cone,dark,tx,h*(.29+.216*k),tz,h*(.24-.049*k),h*.57,h*(.24-.049*k));
            }
            if(s%212===0) {
                for(const d of [-1,1]) {
                    prop(p,steel,d*70,9,1,18,1);
                    prop(p,amber,d*70,19,5,8,5);
                    prop(p,dark,d*70,23.35,7,1.5,7);
                }
            }
        }
    }
    // The infield beacons can be seen across the inside barrier on long turns.
    for(const [x,z,size] of [[510,321,1],[355,367,.59],[655,359,.54]]) {
        const mat=index===2?amber:cool;
        const stack=index===2?cone:cube;
        for(let j=0;j<4;j++) {
            const w=(90-12*j)*size,h=8*size;
            shape(stack,black,x,h*j-7,z,w,h,w,.3);
            shape(stack,j%2?hot:mat,x,h*j-7+h*.47,z,w+1,.58,w+1,.3);
        }
        if(size<1)continue;
        if(index===0) {
            const ring=new T.TorusGeometry(36,1.16,6,56);
            for(let i=0;i<3;i++)shape(ring,i===1?hot:cool,x,64,z,1,1,1,i*pi/3);
            shape(new T.OctahedronGeometry(21),laser,x,64,z,1,1.36,1);
        } else if(index===1) {
            box(steel,x,52,z,21,88,21);
            for(let i=0;i<5;i++)box(ice,x,26+i*15,z,21.6,1.24,21.6);
            box(amber,x,101,z,26,12,26);
            box(dark,x,109,z,33,4,33);
        } else {
            shape(cone,dark,x,22,z,70,89,65);
            shape(cone,steel,x,58,z,16,20,15);
        }
    }
    for(const {geo,mat,instances} of batch.values()) {
        const part=new T.InstancedMesh(geo,mat,instances.length);
        instances.forEach(({matrix,paint},i)=>{
            part.setMatrixAt(i,matrix);
            if (paint!==null) part.setColorAt(i,new T.Color(paint));
        });
        root.add(part);
    }
    // A material can be unused on a particular track, for example mountain
    // routes have no skyscraper windows. Include those maps in cleanup.
    return {root, dispose() {
        root.removeFromParent();
        const materials=new Set([...ads,...screens]), geometries=new Set([cube,cone,board]);
        root.traverse(o=>{
            if(o.isInstancedMesh)o.dispose();
            if(o.isMesh){
                geometries.add(o.geometry);
                if(o.material!==road)materials.add(o.material);
            }
        });
        for(const g of geometries)g.dispose();
        for(const m of materials){m.map?.dispose();m.dispose()}
    }};
}
