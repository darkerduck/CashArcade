import * as T from '../vendor/three-r186/build/three.module.js';

const pi = Math.PI;
const neon = (color, power = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });

function part(group, geometry, material, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x, y, z);
    group.add(obj);
    return obj;
}

function box(group, mat, x, y, z, w, h, l) {
    return part(group, new T.BoxGeometry(w,h,l), mat, x,y,z);
}

// Weld rigid painted pieces into one draw per material. Wheels, brake lights
// and exhaust still move independently from the sprung chassis.
function batch(group) {
    const shapes = new Map();
    for (const piece of [...group.children]) {
        if (!piece.isMesh || piece.material.map) continue;
        if (!shapes.has(piece.material)) shapes.set(piece.material, { position: [], normal: [] });
        const arrays = shapes.get(piece.material);
        piece.updateMatrix();
        const g = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry;
        g.applyMatrix4(piece.matrix);
        for (const name of Object.keys(arrays)) {
            for (const v of g.attributes[name].array) arrays[name].push(v);
        }
        g.dispose();
        if (piece.geometry !== g) piece.geometry.dispose();
        group.remove(piece);
    }
    for (const [mat, attrs] of shapes) {
        const geo = new T.BufferGeometry();
        for (const [name, values] of Object.entries(attrs)) geo.setAttribute(name, new T.Float32BufferAttribute(values,3));
        part(group, geo, mat);
    }
}

// Closed, flared sections along local -Z. Smooth the curved shoulder but
// split the end caps for a clean break between the glass and the rear fascia.
function shell(group, paint, rows) {
    const v = [], triangles = [];
    for (const [z,w,low,top,crown] of rows) {
        for (const [x,y] of [[-.80*w,low],[-.97*w,low+.075],[-w,top-.16],
            [-.969*w,top-.092],[-w*crown,top-.024],[-w*crown*.87,top],
            [0,top+.012],[w*crown*.87,top],[w*crown,top-.024],[.969*w,top-.092],
            [w,top-.16],[.97*w,low+.075],[.80*w,low]]) v.push(x,y,z);
    }
    const n=13;
    for (let i=0; i<rows.length-1; i++) for (let j=0;j<n;j++) {
        const a=i*n+j, b=i*n+(j+1)%n;
        triangles.push(a,a+n,b,b,a+n,b+n);
    }
    const last = v.length / 3;
    v.push(...v.slice(0,n*3),...v.slice(-n*3));
    for (let i=1;i<n-1;i++) triangles.push(last,last+i,last+i+1,last+n,last+n+i+1,last+n+i);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geo.setIndex(triangles);
    geo.computeVertexNormals();
    part(group,geo,paint);
}

export function buildCoupe(index, env, maps) {
    const root = new T.Group(), chassis = new T.Group();
    root.add(chassis);
    const hero = index === 0, wheels = [];
    const coat = (color, strength, shine) => new T.MeshPhongMaterial({
        color, envMap: env, combine: T.MixOperation, reflectivity: strength, shininess: shine, specular: 0x93caff
    });
    const lacquer = coat([0x009efa,0x9a29ed,0xff6d12][index],hero ? .28:.13,95);
    const carbon = coat(0x04071b,.12,39), glass = coat(0x03072a,.30,140), chrome=coat(0xa0cef2,.46,88);
    const rubber = new T.MeshStandardMaterial({color:0x080817,roughness:.83});
    const trim = neon([0x21efff,0xc363ff,0xff9a14][index],2.4), red = neon(0xff0931,3);
    const white=neon(0xc1f5ff,3), warm=neon(0xff6421,2.4);
    shell(chassis,lacquer,[
        [-2.14,.84,.17,.50,.85],[-2.08,.926,.145,.59,.88],[-1.81,.981,.14,.726,.81],
        [-1.36,1.012,.14,.804,.79],[-.77,.958,.141,.78,.84],[.48,.961,.143,.816,.83],
        [1.20,1.045,.14,.91,.77],[1.57,1.046,.156,.918,.80],[1.98,1.002,.183,.882,.89],[2.074,.938,.23,.823,.89]
    ]);
    shell(chassis,glass,[
        [-1.12,.88,.584,.78,.86],[-.405,.752,.712,1.236,.80],[-.23,.735,.732,1.297,.87],
        [.39,.735,.768,1.295,.84],[.65,.737,.77,1.228,.79],[1.413,.886,.715,.887,.84]
    ]);
    shell(chassis,lacquer,[[-.345,.629,1.10,1.291,.90],[-.18,.65,1.108,1.32,.95],
        [.31,.651,1.11,1.322,.94],[.57,.63,1.087,1.277,.88]]);
    const b=(...args)=>box(chassis,...args);
    b(carbon,0,.614,2.074,1.86,.336,.052);
    b(rubber,0,.329,2.065,1.78,.215,.1);
    b(carbon,0,.211,2.084,1.71,.061,.157);
    b(trim,0,.227,2.169,1.18,.013,.018);
    b(red,0,.723,2.112,.685,.029,.03);
    b(carbon,0,.35,-2.144,1.28,.227,.043);
    b(carbon,0,.167,-2.115,1.872,.069,.19);
    b(trim,0,.175,-2.214,1.8,.021,.015);
    b(carbon,0,.708,-1.72,.94,.034,.652).rotation.x=-.133;
    b(carbon,0,1.343,.094,.824,.018,.731);
    for (let k=0;k<4;k++) {
        b(carbon,0,1.193-k*.061,.816+k*.149,1.24+k*.041,.027,.058).rotation.x=.399;
    }
    b(carbon,0,.84,1.748,1.27,.141,.43);
    b(lacquer,0,.917,1.72,1.28,.021,.16);
    part(chassis,new T.PlaneGeometry(.465,.139),new T.MeshBasicMaterial({map:maps.plate}),0,.578,2.115);
    const jets=new T.Group();root.add(jets);jets.position.z=2.18;
    for (const side of [-1,1]) {
        // Paired circular tail lamps, deep-dish rims and vented rear diffuser.
        for (const x of [.456,.721]) {
            part(chassis,new T.TorusGeometry(.094,.024,6,24),red,x*side,.628,2.125);
            part(chassis,new T.TorusGeometry(.073,.007,5,24),warm,x*side,.628,2.134);
            b(red,x*side,.631,2.123,.105,.022,.016);
        }
        b(white,.689*side,.522,-2.144,.395,.067,.05).rotation.z=side*.12;
        b(trim,.727*side,.463,-2.156,.285,.014,.029);
        b(carbon,side*.713,.32,-2.112,.267,.136,.108);
        b(carbon,side*.968,.176,.0,.118,.096,2.93);
        b(trim,side*1.031,.178,-.045,.016,.031,2.31);
        b(lacquer,.834*side,.92,-.71,.454,.079,.119).rotation.z=.213*side;
        b(carbon,1.06*side,.973,-.72,.215,.121,.17);
        b(trim,1.072*side,.947,-.624,.136,.016,.021);
        b(lacquer,.76*side,1.045,.923,.133,.112,1.05).rotation.x=.401;
        b(lacquer,.764*side,1.031,-.727,.069,.079,.961).rotation.x=-.584;
        b(carbon,.48*side,1.057,1.794,.073,.323,.212).rotation.x=.25;
        b(carbon,1.071*side,1.20,1.904,.045,.203,.426);
        b(trim,1.074*side,1.30,1.904,.05,.018,.434);
        for(const x of [.12,.26,.41])b(chrome,x*side,.269,2.126,.018,.123,.174);
        for(const [mat,r,z] of [[chrome,.117,2.109],[rubber,.095,2.134],[trim,.073,2.145]]){
            part(chassis,new T.CylinderGeometry(r,r,.125,18),mat,.67*side,.355,z).rotation.x=pi/2;
        }
        for(let i=0;i<3;i++)b(carbon,side*.985,.599,.689+i*.081,.071,.273,.041).rotation.x=-.37;
        const flame = part(jets,new T.ConeGeometry(.137,1.23,12),trim,side*.67,.35,.615);
        flame.rotation.x=pi/2;
        for(const z of [-1.33,1.335]) {
            const knuckle=new T.Group(), wheel=new T.Group();
            root.add(knuckle);knuckle.add(wheel);knuckle.position.set(side*.922,.377,z);
            for (const [mat,r,w,d] of [[rubber,.377,.266,0],[chrome,.27,.028,.127],[carbon,.237,.029,.143],[chrome,.088,.044,.167]]) {
                part(wheel,new T.CylinderGeometry(r,r,w,24),mat,side*d,0,0).rotation.z=pi/2;
            }
            part(wheel,new T.TorusGeometry(.259,.012,6,24),trim,side*.154,0,0).rotation.y=pi/2;
            for (let k=0;k<5;k++)box(wheel,chrome,side*.172,0,0,.018,.025,.475).rotation.x=k*pi/5;
            batch(wheel);
            wheels.push({knuckle,wheel,front:z<0});
        }
    }
    b(carbon,0,1.215,1.927,2.14,.078,.315).rotation.x=-.15;
    b(trim,0,1.223,2.091,2.085,.017,.018);
    b(red,0,1.239,2.109,.64,.025,.015);
    batch(chassis);batch(jets);
    const shadow=part(root,new T.PlaneGeometry(3.95,6.38),new T.MeshBasicMaterial({
        transparent:true,opacity:.98,color:0x000013,depthWrite:false,map:maps.halo
    }),0,.02,0);
    shadow.rotation.x=-pi/2;shadow.layers.set(1);
    root.scale.setScalar(7.25);
    let distance=0;
    function update(g,dt,low) {
        const c=g.car;
        const boosting=g.boost>0 && !g._holdingDrift;
        root.position.set(c.x,0,c.y);
        root.rotation.y=-c.angle-pi/2;
        chassis.rotation.z=low?0:T.MathUtils.clamp(c.yaw*.018,-.085,.085);
        chassis.rotation.x=low?0:boosting ? .016:g.drifting?-.012:0;
        distance+=dt*Math.hypot(c.vx,c.vy);
        for (const w of wheels) {
            w.wheel.rotation.x=-distance/(.377*7.25);
            if (w.front) w.knuckle.rotation.y=-c.steerAngle;
        }
        jets.visible=boosting;
        jets.scale.z=low ? .7:1+Math.sin(g.time*70)*.12+g.boost*.8;
        red.color.set(0xff0732).multiplyScalar(g.drifting?7:3);
    }
    return {root,update};
}
