import * as T from '../vendor/three-r186/build/three.module.js';
import { texture } from '../aurora/optics.js?v=1';

export function makeMaps(random) {
    const plate = texture(192,64,c=>{
        c.fillStyle='#020421';c.fillRect(0,0,192,64);
        c.fillStyle='#edfbff';c.font='bold italic 42px Arial';c.textAlign='center';c.fillText('DRIFT',96,46);
    });
    const halo = texture(128,128,c=>{
        const g=c.createRadialGradient(64,64,0,64,64,64);
        g.addColorStop(0,'white');g.addColorStop(.53,'#fffb');g.addColorStop(1,'#fff0');
        c.fillStyle=g;c.fillRect(0,0,128,128);
    });
    const noise=texture(256,256,c=>{
        const data=c.createImageData(256,256);
        for(let i=0;i<data.data.length;i+=4) {
            for(let j=0;j<3;j++)data.data[i+j]=random()*255;
            data.data[i+3]=255;
        }
        c.putImageData(data,0,0);
    });
    noise.wrapS=noise.wrapT=T.RepeatWrapping;
    noise.colorSpace=T.NoColorSpace;
    return {plate,halo,noise};
}

export function wetRoad(mirror, grain) {
    // Planar reflection is projected with the mirror camera, then perturbed
    // in world space so the asphalt grain stays put while the chase cam turns.
    return new T.ShaderMaterial({
        uniforms:{
            glass:{value:mirror.texture}, noise:{value:grain}, mirrorVP:{value:new T.Matrix4()},
            overview:{value:false}, lengthM:{value:1}, left:{value:new T.Color()},right:{value:new T.Color()},
            car:{value:new T.Vector4()}, power:{value:0}, horizon:{value:new T.Color()}
        },
        vertexShader:`
        varying vec4 ref;
        varying vec2 loc, road;
        varying float depth;
        uniform mat4 mirrorVP;
        void main(){
            vec4 p = modelMatrix * vec4(position,1.);
            ref = mirrorVP * p;
            loc = p.xz;
            road = uv;
            vec4 mv = viewMatrix*p;
            depth = -mv.z;
            gl_Position = projectionMatrix*mv;
        }`,
        fragmentShader:`
        varying vec4 ref;
        varying vec2 loc, road;
        varying float depth;
        uniform sampler2D glass, noise;
        uniform vec4 car;
        uniform vec3 left,right,horizon;
        uniform float lengthM, power;
        uniform bool overview;
        float ink(float d,float width) {
            float f=max(.04,.6*fwidth(d));
            return 1.-smoothstep(width-f,width+f,abs(d));
        }
        void main(){
            float x=road.x,s=road.y;
            float k = 1. - smoothstep(26.,430.,depth);
            float pool=texture2D(noise,loc*.00053).g;
            vec3 grit=texture2D(noise,loc*.019).rgb-.5;
            float wet=.019+.027*smoothstep(.13,.8,pool);
            vec2 uv=ref.xy/ref.w*.5+.5+vec2(grit.x*.018,grit.y*wet)*k;
            vec2 delta=vec2(.001,.29*wet)*k;
            vec3 lit=texture2D(glass,uv).rgb*.32+
                (texture2D(glass,uv-delta).rgb+texture2D(glass,uv+delta).rgb)*.23+
                (texture2D(glass,uv-delta*2.5).rgb+texture2D(glass,uv+delta*2.5).rgb)*.11;
            float sparkle=1.+grit.z*.72;
            vec3 edge=x<0.?left:right;
            vec3 c=vec3(.011,.015,.039)+edge*(.146*exp(-abs(abs(x)-54.)*.13)+.018);
            c+=min(vec3(2.4),lit)*(.175+pool*.17+grit.x*.21);
            // Painted curbs, side dashes and a broken center stripe.
            float kerb=ink(abs(x)-51.6,2.78)*(.26+.68*step(.5,fract(s/14.)));
            float side=ink(abs(x)-47.8,.55)+ink(abs(x)-54.45,.23);
            float dash=ink(abs(x)-17.3,.43)*(1.-smoothstep(.34,.38,fract(s/40.)));
            c+=mix(edge,vec3(1.),.19)*kerb*.46+edge*side*.69;
            c+=vec3(.54,.65,.86)*dash*.37;
            float ds=min(s,lengthM-s);
            float check=mod(floor((s>lengthM*.5?s-lengthM:s)/2.91)+floor(x/2.91),2.);
            c=mix(c,mix(vec3(.01),vec3(.84),check),.88*step(ds,5.82)*step(abs(x),47.2));
            // Accelerating cyan arrow pairs painted at intervals along the racing line.
            float arrow=ink(mod(s+abs(x)+30.,76.)-38.,1.22)*step(abs(x),7.);
            c+=vec3(.17,.48,.6)*arrow*.64;
            vec2 off=loc-car.xy;
            float fore=dot(off,car.zw), across=dot(off,vec2(-car.w,car.z));
            float tail=exp(-abs(abs(across)-5.)*.6)*exp(-abs(fore+17.)*.165);
            c+=mix(vec3(.8,.0,.08),vec3(.0,.86,1.54),power)*tail;
            c+=vec3(.0,.92,1.4)*exp(-abs(abs(across)-7.35)*.54)*exp(-abs(fore)*.076)*.58;
            c+=vec3(.18,.45,.86)*exp(-abs(abs(across)-5.6)*.129)*exp(-abs(fore-26.)*.099)*.51;
            c*=sparkle;
            gl_FragColor=vec4(mix(c,horizon,overview?0.:smoothstep(220.,820.,depth)),1.);
        }`
    });
}

// Sample tyre contact points in world space, independently of render rate.
// A fixed-size buffer bounds the amount of ribbon geometry, even for long combos.
const STEPS=112;
export function makeWake(halo,random) {
    const root=new T.Group();
    const stripes=[0x10eaff,0xff169c].map(color=>{
        const geo=new T.BufferGeometry(), count=STEPS*6;
        const pos=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
        const rgb=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
        geo.setAttribute('position',pos);geo.setAttribute('color',rgb);
        const strip=new T.Mesh(geo,new T.MeshBasicMaterial({
            transparent:true,vertexColors:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide
        }));
        strip.frustumCulled=false;strip.layers.set(1);root.add(strip);
        return {geo,pos,rgb,color:new T.Color(color)};
    });
    const smokeGeo=new T.BufferGeometry(), n=96;
    const smokePos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
    const smokeTint=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
    smokeGeo.setAttribute('position',smokePos);smokeGeo.setAttribute('color',smokeTint);
    const vapor=new T.Points(smokeGeo,new T.PointsMaterial({
        map:halo,vertexColors:true,transparent:true,blending:T.AdditiveBlending,
        size:15,depthWrite:false,opacity:.18
    }));
    vapor.frustumCulled=false;vapor.layers.set(1);root.add(vapor);
    const samples=[], smoke=[];
    let time=-1,sequence=0;
    function reset(){
        time=-1;samples.length=0;smoke.length=0;
        for(const stripe of stripes) stripe.geo.setDrawRange(0,0);
        smokeGeo.setDrawRange(0,0);
    }
    function update(g,low) {
        if(g.time<time || g.state==='ready' || low)reset();
        if(low || g.time===time)return;
        if(!g.drifting || time<0 || g.time-time>.1)sequence++;
        time=g.time;
        while(samples.length && (samples.length>=STEPS || samples[0].t<time-1.16))samples.shift();
        if(g.drifting) {
            const c=g.car, fx=Math.cos(c.angle),fz=Math.sin(c.angle);
            const x=c.x-9.7*fx,z=c.y-9.7*fz;
            if(!samples.length || time-samples.at(-1).t>=.010) {
                samples.push({x,z,nx:-fz,nz:fx,t:time,sequence});
                for(const d of [-1,1])smoke.push({x:x-d*6.8*fz,z:z+d*6.8*fx,
                    vx:(random()-.5)*14,vz:(random()-.5)*14,t:time,side:d});
            }
        }
        while(smoke.length && (smoke.length>n || smoke[0].t<time-.62))smoke.shift();
        for (const [i,pt] of smoke.entries()) {
            const life=(time-pt.t)/.62, k=(1-life)**2;
            smokePos.setXYZ(i,pt.x+pt.vx*life,1.7+life*10,pt.z+pt.vz*life);
            smokeTint.setXYZ(i,pt.side<0 ? .19*k:k,.42*k,k);
        }
        smokePos.needsUpdate=smokeTint.needsUpdate=true;
        smokeGeo.setDrawRange(0,smoke.length);
        for(const [i,{geo,pos,rgb,color}] of stripes.entries()) {
            let cursor=0;
            function vertex(p,side) {
                const k=1-(time-p.t)/1.16;
                const x=(i?1:-1)*6.8+side*(.29+k*.89);
                pos.setXYZ(cursor,p.x+p.nx*x,.17,p.z+p.nz*x);
                const strength=k*k*2.14;
                rgb.setXYZ(cursor++,color.r*strength,color.g*strength,color.b*strength);
            }
            for(let j=1;j<samples.length;j++) {
                const a=samples[j-1],b=samples[j];
                if(a.sequence!==b.sequence)continue;
                vertex(a,-1);vertex(b,-1);vertex(a,1);
                vertex(a,1);vertex(b,-1);vertex(b,1);
            }
            geo.setDrawRange(0,cursor);pos.needsUpdate=rgb.needsUpdate=true;
        }
    }
    return {root,reset,update};
}
