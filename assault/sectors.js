import * as T from '../vendor/three-r186/build/three.module.js';
import { texture } from '../aurora/optics.js?v=1';

export function random(seed) {
    return () => {
        seed = (Math.imul(seed,1664525)+1013904223)>>>0;
        return seed/4294967296;
    };
}
const tau=Math.PI*2;
const flat=(color,power=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power)});
const solid=color=>new T.MeshPhongMaterial({color,specular:0x252653,shininess:12,flatShading:true});
const mod=(x,m)=>((x%m)+m)%m;

// The wisp texture is baked once. Slow far-field motion is independent of
// the foreground strips, which scroll at their actual depth in the scene.
function nebula(tint,rng) {
    const map=texture(768,1024,c=>{
        const w=768,h=1024,table=Float32Array.from({length:65536},rng);
        const pick=(x,y)=>table[(x&255)+((y&255)<<8)];
        function noise(x,y){
            const i=Math.floor(x),j=Math.floor(y);
            let u=x-i,v=y-j;
            u=u*u*(3-2*u);v=v*v*(3-2*v);
            return (pick(i,j)*(1-u)+pick(i+1,j)*u)*(1-v)+(pick(i,j+1)*(1-u)+pick(i+1,j+1)*u)*v;
        }
        const data=c.createImageData(w,h), pixels=data.data;
        for(let y=0,k=0;y<h;y++) for(let x=0;x<w;x++) {
            const u=x/w,v=y/h;
            const a=x*.002+noise(7*u,4*v)*.21;
            const b=y*.002+noise(5*u,6*v)*.15;
            let f=0;
            for(let scale=1;scale<=64;scale*=2)f+=(noise(a*scale*4,b*scale*4)-.44)/scale**.66;
            const ridge=Math.abs((u-.5)*.65+v-.41+f*.31);
            const gas=Math.max(0,.44-ridge)*(.75+f);
            const veil=Math.max(0,f)*(.62+.38*Math.sin(u*5-v*3));
            pixels[k++]=6+gas*tint[0]+veil*35;
            pixels[k++]=9+gas*tint[1]+veil*17;
            pixels[k++]=29+gas*tint[2]+veil*65;
            pixels[k++]=255;
        }
        c.putImageData(data,0,0);
        for(let i=0;i<2600;i++){
            const x=rng()*w,y=rng()*h,k=rng()**8;
            c.fillStyle='rgba(196,222,255,'+(.09+.7*k)+')';c.fillRect(x,y,.74+k,.74+k);
            if(k>.935){
                const g=c.createRadialGradient(x,y,0,x,y,11);
                g.addColorStop(0,'#addbffb0');g.addColorStop(.18,'#518bff60');g.addColorStop(1,'#609cff00');
                c.fillStyle=g;c.fillRect(x-11,y-11,22,22);
                c.fillStyle='#ecfbffad';c.fillRect(x-4,y,9,1);c.fillRect(x,y-4,1,9);
            }
        }
    });
    return map;
}
function facade(rng,accent) {
    const map=texture(128,256,c=>{
        c.fillStyle='#080e27';c.fillRect(0,0,128,256);
        for(let y=0;y<24;y++)for(let x=0;x<9;x++){
            c.globalAlpha=rng()<.36 ? .28+rng()*.68:.085;
            c.fillStyle=rng()>.72?accent:'#589aff';
            c.fillRect(3+x*14,y*10.6,10.2,5);
        }
    });
    return new T.MeshBasicMaterial({map});
}

function planet(map,level){
    const shell=new T.ShaderMaterial({
        uniforms:{storm:{value:map},rim:{value:new T.Color(level===3?0xff9841:0x4cbcff)}},
        vertexShader:`
            varying vec3 n;
            varying vec2 loc;
            void main(){
                loc=uv;
                n=normalMatrix*normal;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:`
            varying vec3 n;
            varying vec2 loc;
            uniform sampler2D storm;
            uniform vec3 rim;
            void main(){
                vec3 v=normalize(n);
                float sun=max(0.,dot(v,normalize(vec3(-.65,.72,-.25))));
                float gas=texture2D(storm,loc*vec2(.82,.88)+.05).b;
                vec3 color=vec3(.005,.01,.049)+gas*vec3(.043,.06,.24);
                color+=rim*sun*(.09+gas*1.7);
                float edge=pow(max(0.,1.-abs(v.z)),3.4);
                gl_FragColor=vec4(color+rim*(edge*.96+edge*edge*1.87)*(.36+sun),1.);
            }`
    });
    return new T.Mesh(new T.SphereGeometry(1,72,40),shell);
}

// Repeat a single long strip twice. Materials and geometries are shared
// between both copies; only the strip transforms change every frame.
const STRIP=2420;
export function scrollOffset(time,rate) { return mod(time*rate+STRIP/2,STRIP)-STRIP/2; }
function scenery(level,rng) {
    const cube=new T.BoxGeometry(),oct=new T.OctahedronGeometry(), rock=new T.DodecahedronGeometry(1);
    const ring=new T.TorusGeometry(1,.027,5,52);
    const steel=solid(0x161e40), night=solid(0x090f26), carbon=solid(0x111431);
    const cyan=flat(0x0b9cff,1.03), pink=flat(0xff1488,.76), ice=flat(0x29efff,1.18);
    const gold=flat(0xff962b,1.38), violet=flat(0x9524ff,1.35);
    const entry=new T.Object3D(), batches=new Map();
    function part(geometry,material,x,y,z,a,b,d,rz=0,rx=0,ry=0) {
        entry.position.set(x,y,z);entry.scale.set(a,b,d);
        entry.rotation.set(rx,ry,rz,'ZXY');entry.updateMatrix();
        const k=geometry.id+'/'+material.id;
        if(!batches.has(k))batches.set(k,{geometry,material,instances:[]});
        batches.get(k).instances.push(entry.matrix.clone());
    }
    const box=(...args)=>part(cube,...args);
    if(level===1){
        const walls=[facade(rng,'#ff26ac'),facade(rng,'#32ffe7')];
        const body=new T.BoxGeometry();
        // Map the windows up the wall, not along the depth axis.
        body.rotateX(Math.PI/2);
        for(const sign of [-1,1]){
            for(let i=0;i<35;i++){
                const x=sign*(155+rng()*175), y=STRIP*(i/35-.5);
                box(night,x,y,-522,39+rng()*95,45+rng()*37,70);
                box(steel,x,y,-485,33,27,5);
                box(i%3?cyan:pink,x,y,-482,2,22,2);
            }
            for(let i=0;i<21;i++){
                const x=sign*(284+rng()*86), y=STRIP*(i/21-.5);
                const w=56+rng()*58,h=74+rng()*47,top=-58-rng()*252;
                const accent=i%6===3?pink:i%3?cyan:ice;
                part(body,walls[i%2],x,y,(top-650)/2,w,650+top,h);
                box(steel,x,y,top,w+3,h+4,11);
                box(night,x,y,top+6,w*.89,h*.86,8);
                box(carbon,x+sign*10,y-5,top+12,w*.55,h*.5,7);
                for(const s of [-1,1]){
                    box(accent,x+s*w*.462,y,top+6,1.7,h*.94,2.5);
                    box(i%2?accent:steel,x,y+s*h*.46,top+6,w*.94,1.8,2.5);
                    box(accent,x-sign*w*.501,y+s*h*.37,top-170,1.8,3,330);
                }
                for(let v=-2;v<=2;v++)box(steel,x,y+v*8,top+15,w*.38,4,6);
                if(i%3===2){
                    box(carbon,x-sign*w*.31,y+28,top+20,5,5,36);
                    box(pink,x-sign*w*.31,y+28,top+39,3.4,3.4,5);
                }
            }
            // Twin elevated traffic lanes, distant lights and crossings.
            for(let i=0;i<4;i++){
                const x=sign*(103+i*20);
                box(night,x,0,-438,16,STRIP,8);
                box(i%2?cyan:steel,x,0,-433,1.13,STRIP,1);
                for(let j=0;j<37;j++){
                    const y=(rng()-.5)*STRIP;
                    box(j%3?cyan:gold,x+5,y,-432,1.8,4+rng()*12,1);
                }
            }
        }
        for(let j=0;j<5;j++){
            const y=(j/5-.5)*STRIP;
            box(carbon,0,y,-388,940,35,7);
            for(const s of [-1,1])box(steel,0,y+15*s,-382,940,2,8);
            for(let i=-14;i<=14;i++)box(i%3?steel:cyan,i*29,y,-380,13,1.6,2);
        }
    }
    if(level===2){
        const basalt=solid(0x30134f), glint=solid(0x6d22af);
        for(const sign of [-1,1]) {
            for(let i=0;i<55;i++){
                const y=(i/55-.5)*STRIP;
                const x=sign*(350+Math.cos(i*.8)*57+rng()*59);
                part(rock,basalt,x,y,-330,93+rng()*99,99,80+rng()*138,rng()*5,rng(),rng());
                part(oct,glint,x-sign*62,y,-230,21,20,82,sign*.62,.51,sign*.61);
                part(oct,i%4?glint:violet,x-sign*80,y,-199,9,12,72,sign*.67,.48,sign*.45);
                if(i%3===0)part(oct,pink,x-sign*69,y,-183,4,5,61,sign*.67,.48,sign*.45);
                if(i%3===1)part(rock,carbon,x*.57,y,-230-rng()*283,13+rng()*24,21,28,i,.87,i*.23);
            }
            for(let i=0;i<15;i++){
                const x=sign*(301+rng()*78),y=STRIP*(i/15-.5);
                part(rock,night,x,y,-141,60,64,82,rng()*7,.49,i*.77);
                for (let j=0;j<3;j++)part(oct,j?glint:violet,x-sign*26,y+j*14,-127,
                    j?14:5,13,48,sign*.81,.47,sign*.87);
            }
        }
    }
    if(level===3){
        for (const s of [-1,1]) {
            const x=s*335;
            box(night,x,0,-211,103,STRIP,152);
            for(let i=0;i<22;i++){
                const y=(i/22-.5)*STRIP;
                box(steel,x,y,-130,115,95,18);
                box(carbon,x-s*39,y,-115,23,93,26);
                box(gold,x-s*48,y,-101,2.6,81,4);
                for(let j=0;j<5;j++)box(i%2?night:carbon,x,y-31+j*15,-104,42,9,26);
                if(i%4===1){
                    box(steel,x-s*43,y,-288,191,14,16);
                    for(let j=0;j<5;j++){
                        box(night,x-s*101,y-80+j*39,-270,65,37,7);
                        box(steel,x-s*101,y-80+j*39,-265,61,32,6);
                        for(let k=-2;k<=2;k++)box(k?carbon:cyan,x-s*101+k*12,y-80+j*39,-261,k?10:2,31,2);
                    }
                }
            }
            box(ice,x-s*66,0,-165,2.1,STRIP,4);
            for(let j=0;j<4;j++){
                const y=(j/4-.5)*STRIP;
                part(ring,steel,x,y,-85,80,80,55);
                part(ring,gold,x,y,-80,74,74,28);
                for(let i=0;i<10;i++){
                    const a=i*tau/10;
                    box(carbon,x+67*Math.cos(a),y+67*Math.sin(a),-76,28,16,22,a);
                    box(i%2?ice:gold,x+67*Math.cos(a),y+67*Math.sin(a),-64,19,4,3,a);
                }
            }
        }
    }
    const strip=new T.Group();
    for(const {material,geometry,instances} of batches.values()){
        const mesh=new T.InstancedMesh(geometry,material,instances.length);
        instances.forEach((m,i)=>mesh.setMatrixAt(i,m));
        strip.add(mesh);
    }
    return strip;
}

export function sector(level) {
    const root=new T.Group(),rng=random(9000+level);
    const tint=[[27,63,165],[136,28,240],[63,60,155]][level-1];
    const sky=nebula(tint,rng);
    const haze=new T.Mesh(new T.PlaneGeometry(2190,2800),
        new T.MeshBasicMaterial({map:sky,color:new T.Color().setScalar(level===1 ? .45:.88),fog:false}));
    haze.position.z=-1130;root.add(haze);
    const world=level===1?null:planet(sky,level);
    if(world) {
        world.scale.setScalar(level===2?222:373);
        world.position.set(level===2?260:-96,level===2?464:490,-709);
        root.add(world);
    }
    const strip=scenery(level,rng),other=strip.clone();
    root.add(strip,other);
    const stars=new T.BufferGeometry(), xyz=[],colors=[];
    for(let i=0;i<374;i++){
        xyz.push((rng()-.5)*928,(rng()-.5)*2050,-77-rng()*630);
        const k=.09+rng()**5*.94;
        colors.push(k*.43,k*.74,k);
    }
    stars.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    stars.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const dust=new T.Points(stars,new T.PointsMaterial({size:2.4,vertexColors:true,fog:false}));
    const pair=dust.clone();
    root.add(dust,pair);
    function update(g,low,standbyTime=0){
        const t=low?0:g.state==='ready'?standbyTime*.23:g.time, steer=low?0:(g.player.x-270)/270;
        const speed=[145,118,167][level-1];
        const u=mod(scrollOffset(t,speed),STRIP);
        strip.position.set(-steer*14,-u,0);
        other.position.set(strip.position.x,STRIP-u,0);
        dust.position.y=-mod(t*287,2050);pair.position.y=dust.position.y+2050;
        haze.position.set(-steer*7,Math.cos(t*.078)*68,-1130);
        if(world) {
            world.position.y=(level===2?430:352)+Math.cos(t*.052)*144;
            world.rotation.y=-t*.017;
        }
    }
    return {root,update};
}

export function disposeScene(root) {
    const shared=new Set();
    root.traverse(obj=>{
        if(obj.isInstancedMesh)obj.dispose();
        if(obj.geometry)shared.add(obj.geometry);
        if(obj.material) {
            shared.add(obj.material);
            if(obj.material.map)shared.add(obj.material.map);
        }
    });
    for(const part of shared)part.dispose();
    root.removeFromParent();
}
