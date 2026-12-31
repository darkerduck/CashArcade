import * as T from '../vendor/three-r186/build/three.module.js';
import {N,minerals,openTop,row,width} from './kiln.js';
import {vertex,fragment} from './optics.js';

const TAU=2*Math.PI;
const point=(x,y,z)=>new T.Vector3(x,y,z);
const gold=0xe8aa51,ink=0x16122d;
const stops=96;
const extents=[[.5,.5],[.54,.5],[.72,.52],[1.23,.52],[.56,1.43],[.57,.59]];
export function framing(g,w,h,preview=false){
    const [up,down]=extents[g.form];
    const side=[1,1,1.45,1.68,1.06,1.05][g.form];
    const length=g.h*(up+down);
    const space=preview?.75:.78;
    const scale=Math.min(w*(preview?.8:.83)/Math.max(width(g)*side,preview?0:86*side),
        h*space/Math.max(length,preview?0:[86,99,86,134,120,79][g.form]));
    return {scale,cx:w/2,cy:h*.493+(up-down)*g.h*.5*scale,bottom:h*.493+length*.5*scale};
}
function surface(){
    const geo=new T.BufferGeometry();
    const count=(N-1)*3+1;
    const pos=new T.BufferAttribute(new Float32Array(stops*count*3),3);
    const heat=new T.BufferAttribute(new Float32Array(stops*count),1);
    const index=[];
    for(let i=1;i<count;i++){
        for(let j=0;j<stops;j++){
            const a=(i-1)*stops+j,b=(i-1)*stops+(j+1)%stops;
            index.push(a,a+stops,b,b,a+stops,b+stops);
        }
    }
    geo.setAttribute('position',pos);geo.setAttribute('warmth',heat);geo.setIndex(index);
    function update(g){
        const curve=new T.CatmullRomCurve3(g.r.map((r,i)=>point(r,(.5-row(i))*g.h,0)),false,'catmullrom',.45);
        const points=curve.getPoints(count-1);
        for(let i=0;i<count;i++){
            const u=i/(count-1),q=points[i],t=i/3,lo=Math.floor(t);
            const v=g.temp[lo]+((g.temp[lo+1]??g.temp[lo])-g.temp[lo])*(t-lo);
            // Close each pole with a horizontal tangent. The ring spacing is
            // uniform along the axis, not along the surface of the glass.
            const top=i<6&&!openTop(g.form);
            const bottom=count-1-i<6&&![1,4,5].includes(g.form);
            if(top||bottom){
                const f=top?i:count-1-i,k=top?0:N-1,dir=top?1:-1;
                const p=f/6,z=p*p*(2-p),radius=g.r[k+dir*2];
                q.y=dir*(.5-2*z/(N-1))*g.h;
                q.x=radius*Math.sqrt(z*(1-z/(N-1))/(1-1/(N-1)));
            }
            for(let j=0;j<stops;j++){
                const a=j*TAU/stops,idx=i*stops+j;
                let r=q.x,y=q.y;
                if(g.form===5){r*=1+Math.cos(a*8)*.065*(1-u);y+=Math.cos(a*8)*g.h*.057*(1-u)**6;}
                if(g.form===4){r*=1+Math.cos(a*12)*.04*u;y+=Math.cos(a*12)*g.h*.04*u**4;}
                if((i===0&&!openTop(g.form))||(i===count-1&&![1,4,5].includes(g.form)))r=0;
                pos.setXYZ(idx,Math.sin(a)*r,y,Math.cos(a)*r);
                heat.setX(idx,v/1000);
            }
        }
        pos.needsUpdate=heat.needsUpdate=true;geo.computeVertexNormals();
        geo.computeBoundingSphere();
    }
    return {geo,update};
}
function props(group,glass){
    const goldMat=new T.MeshStandardMaterial({color:gold,metalness:.48,roughness:.24});
    const dark=new T.MeshStandardMaterial({color:ink,roughness:.25});
    const pearl=new T.MeshStandardMaterial({color:0xffdb8d,emissive:0xf48131,emissiveIntensity:.59});
    function part(geo,mat,x=0,y=0,z=0){
        const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh);return mesh;
    }
    function bead(x,y,z,w,h,d,mat=glass){
        const obj=part(new T.SphereGeometry(1,36,22),mat,x,y,z);
        obj.scale.set(w,h,d);return obj;
    }
    function loop(y,r,b,mat=goldMat){
        const circle=part(new T.TorusGeometry(r,b,10,96),mat,0,y);circle.rotation.x=Math.PI/2;return circle;
    }
    function line(points,r,mat=goldMat){
        return part(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>point(...p))),36,r,9,false),mat);
    }
    function taper(points,radii){
        const arc=new T.CatmullRomCurve3(points.map(p=>point(...p)));
        const g=new T.TubeGeometry(arc,48,1,28,false),p=g.attributes.position;
        for(let i=0;i<=48;i++){
            const u=i/48,c=arc.getPointAt(u),t=u*(radii.length-1),lo=Math.floor(t);
            const r=radii[lo]+((radii[lo+1]??radii[lo])-radii[lo])*(t-lo);
            for(let j=0;j<=28;j++){
                const k=i*29+j,v=point().fromBufferAttribute(p,k).sub(c).multiplyScalar(r).add(c);
                p.setXYZ(k,v.x,v.y,v.z);
            }
        }
        g.computeVertexNormals();return part(g,glass);
    }
    function build(form){
        for(const o of group.children)o.geometry.dispose();
        group.clear();
        let lip,foot,belt;
        if(form===1){
            lip=loop(.497,.5,.028,glass);loop(.495,.5,.012).name='gilt';
            foot=loop(-.492,.5,.024,glass);
            part(new T.CylinderGeometry(.5,.49,.023,72),glass,0,-.489).name='floor';
        }
        if(form===2){
            bead(0,.484,0,.116,.079,.116,goldMat);
            loop(.509,.104,.014);loop(.556,.064,.014);
            part(new T.TorusGeometry(.069,.013,10,40),goldMat,0,.628);
            belt=loop(0,.69,.009);belt.rotation.z=.35;belt.rotation.x=1.85;
            for(let i=0;i<5;i++){
                const a=1.4*i+.7;
                const star=bead(0,0,0,.025,.025,.025,i%2?pearl:goldMat);
                belt.add(star);star.position.set(Math.cos(a)*.69,Math.sin(a)*.69,0);
            }
        }
        if(form===3){
            // Tail, paws and a little sleeping fox mask on a blown glass body.
            taper([[.02,-.37,-.12],[.58,-.34,-.2],[.83,.06,-.31],[.76,.52,-.31],[.97,.86,-.22]],
                [.018,.165,.24,.22,.13,.056,.002]);
            bead(0,.62,.04,.467,.38,.389);
            for(const d of [-1,1]){
                taper([[d*.23,.75,.034],[d*.32,.978,.047],[d*.41,1.235,.035]],[.176,.142,.084,.002]);
                line([[d*.165,.937,.138],[d*.32,1.087,.128],[d*.415,.82,.162]],.009);
                bead(d*.22,-.378,.21,.135,.114,.22);
                bead(d*.118,.484,.359,.175,.12,.101);
                line([[d*.102,.63,.417],[d*.218,.596,.385],[d*.319,.663,.332]],.019,dark);
                line([[d*.32,.555,.323],[d*.443,.59,.207],[d*.52,.63,.142]],.007);
                bead(d*.28,.535,.36,.019,.019,.019,pearl);
            }
            bead(0,.514,.476,.054,.036,.04,dark);
            loop(.318,.286,.018);bead(0,.288,.279,.056,.078,.04,pearl);
        }
        if(form===4){
            bead(0,.477,0,.071,.061,.071,goldMat);
            for(let j=0;j<9;j++){
                const a=j*TAU/9,r=.368,dy=-.83-(j*2%5)*.11,x=r*Math.cos(a),z=r*Math.sin(a);
                const cord=line([[x,-.38,z],[x+.06,-.64,z],[x,dy,z]],.006);
                const drop=bead(x,dy-.06,z,.033,.09,.033,j%2?glass:pearl);
                const link=bead(x,dy,z,.034,.023,.034,goldMat);
                for(const o of [cord,drop,link])o.name='cord';
            }
        }
        if(form===5){
            foot=loop(-.5,.5,.023);
            part(new T.CylinderGeometry(.5,.54,.055,72),glass,0,-.523).name='floor';
        }
        return g=>{
            group.scale.set(width(g),g.h,width(g));
            const fit=(o,i)=>{if(o)o.scale.setScalar(g.r[i]*2/width(g));};
            fit(lip,0);fit(group.getObjectByName('gilt'),0);
            fit(foot,N-1);fit(group.getObjectByName('floor'),N-1);
            if(belt)belt.scale.setScalar(Math.max(1,.88*g.h/width(g)));
        };
    }
    return build;
}
export function studio(canvas,room){
    if(!canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true}))return null;
    const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true});
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,1000);
    camera.position.set(0,0,360);
    const texture=new T.Texture(room);texture.needsUpdate=true;
    const backdrop=texture.clone();backdrop.colorSpace=T.SRGBColorSpace;backdrop.needsUpdate=true;
    scene.background=backdrop;
    const sculpture=new T.Group(),trim=new T.Group(),base=new T.Group();
    scene.add(sculpture,base);
    const sky=new T.HemisphereLight(0xfef5fc,0xc0a5ff,1.42);scene.add(sky);
    for(const [x,y,color] of [[-1,1,0xffe3b7],[.8,.4,0x95e5ff],[0,-.6,0xffb45c]]){
        const lamp=new T.DirectionalLight(color,2.4);lamp.position.set(x,y,1);scene.add(lamp);
    }
    const uniforms={};
    for(const [name,value] of Object.entries({
        room:texture,screenSize:new T.Vector2(),crop:new T.Vector2(),height:60,seed:0,pattern:0,flow:0,spin:0,
        count:0,brush:Array.from({length:16},()=>new T.Vector4()),pigment:Array.from({length:16},()=>new T.Vector3())
    }))uniforms[name]={value};
    const shader=accent=>new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
        side:T.DoubleSide,uniforms:{...uniforms,accent:{value:accent}},defaultAttributeValues:{warmth:[.08]}});
    const shell=surface();
    const main=new T.Mesh(shell.geo,shader(0));
    sculpture.add(main,trim);
    const build=props(trim,shader(1));
    const bronze=new T.MeshStandardMaterial({color:0xecad53,metalness:.5,roughness:.27});
    const slate=new T.MeshStandardMaterial({color:0x172639,metalness:.42,roughness:.26});
    for(const [y,r,d,material] of [[-2,1,4,slate],[-.3,1.005,.51,bronze],[-3.2,1.01,.79,bronze],[-5,.94,2,slate]]){
        const disc=new T.Mesh(new T.CylinderGeometry(r,r,d,88),material);
        disc.position.y=y;base.add(disc);
    }
    const metal=new T.MeshStandardMaterial({color:0xffd48c,emissive:0x4e240e,metalness:.4});
    for(const r of [.57,.81,.92,.96]){
        const trace=new T.Mesh(new T.TorusGeometry(r,.005,6,96),metal);
        trace.rotation.x=Math.PI/2;trace.position.y=.14;trace.scale.z=.001;base.add(trace);
    }
    const halo=document.createElement('canvas');halo.width=halo.height=256;
    const pen=halo.getContext('2d'),gradient=pen.createRadialGradient(128,128,0,128,128,127);
    gradient.addColorStop(0,'#ffffff');gradient.addColorStop(.56,'#ffffff55');gradient.addColorStop(1,'#ffffff00');
    pen.fillStyle=gradient;pen.fillRect(0,0,256,256);
    const lum=new T.Mesh(new T.PlaneGeometry(1.9,1.9),new T.MeshBasicMaterial({
        map:new T.CanvasTexture(halo),transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    lum.rotation.x=-Math.PI/2;lum.position.y=.24;base.add(lum);
    let kind=-1,adjust,frame;
    function draw(g,view,w,h,preview=false,flow=g.flow){
        w=Math.round(w);h=Math.round(h);
        if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
        if(kind!==g.form){kind=g.form;adjust=build(kind);}
        frame=framing(g,w,h,preview);
        const {scale,cy,bottom}=frame;
        camera.left=-w*.5/scale;camera.right=-camera.left;
        camera.top=h*.5/scale;camera.bottom=-camera.top;camera.updateProjectionMatrix();
        sculpture.position.y=(h*.5-cy)/scale;
        sculpture.rotation.set(view.tilt,view.yaw,0,'XYZ');
        lum.material.color.set(g.temp[12]>480?0xff641d:minerals[g.dyes.at(-1)?.ore??0][1]);
        lum.material.opacity=g.temp[12]>480?.67:.37;
        const radius=Math.max(width(g)*.62,31);
        base.scale.set(radius,.86,radius);base.position.y=(h*.5-bottom)/scale-(g.form===5?5:2.4);
        base.rotation.x=.145;
        const ratio=(w/h)/(room.naturalWidth/room.naturalHeight);
        const crop=uniforms.crop.value.set(Math.min(ratio,1),Math.min(1/ratio,1));
        backdrop.repeat.copy(crop);backdrop.offset.set((1-crop.x)/2,(1-crop.y)/2);
        uniforms.screenSize.value.set(w,h);
        uniforms.spin.value=view.yaw;uniforms.seed.value=g.seed;
        uniforms.flow.value=flow;uniforms.height.value=g.h;
        uniforms.pattern.value=g.pattern;uniforms.count.value=g.dyes.length;
        g.dyes.forEach(({ore,at,angle},i)=>{
            uniforms.brush.value[i].set(at,angle,0,0);
            const color=parseInt(minerals[ore][1].slice(1),16);
            uniforms.pigment.value[i].set(color>>16,(color>>8)&255,color&255).divideScalar(255);
        });
        shell.update(g);adjust(g);renderer.render(scene,camera);
    }
    return {draw};
}
