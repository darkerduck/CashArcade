import * as T from '../vendor/three-r186/build/three.module.js';

// Local +Y points up the screen, +Z towards the pilot. Pack rigid pieces
// together by surface type. Enemy formations share these vertex buffers.
const pi = Math.PI;
const cube = new T.BoxGeometry();
const gem = new T.OctahedronGeometry();
const drum = new T.CylinderGeometry(1,1,1,12).rotateX(pi/2);
const navy = 0x14224e, gun = 0x293263, edge = 0x879dd2, frost = 0xe3fcff;
const jet = 0x0076e8, ice = 0x24eaff, lilac = 0x8d5eff, violet = 0x7821d9;
const black = 0x07091b, plum = 0x351450, rose = 0xff1886, hot = 0xff3122, gold = 0xffac22;
const sides = [-1,1];
const point = (x,y,z) => new T.Vector3(x,y,z);

export function materials(env=null) {
    const metal = new T.MeshPhongMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,
        specular:0x999cd9,shininess:21,envMap:env,combine:T.MixOperation,reflectivity:.17});
    const neon = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    return [metal,neon];
}

class Forge {
    constructor() {
        this.data = [{p:[],c:[]},{p:[],c:[]}];
        this.matrix = new T.Matrix4();
    }
    emit(color,power) {
        const group=this.data[power>0?1:0];
        const rgb=new T.Color(color).multiplyScalar(power||1);
        return p=>{
            group.p.push(p.x,p.y,p.z);
            group.c.push(rgb.r,rgb.g,rgb.b);
        };
    }
    part(geo,color,x,y,z,w,h,d,angle=0,power=0,pitch=0,bank=0) {
        const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,bank,angle,'ZXY'));
        this.matrix.compose(point(x,y,z),q,point(w,h,d));
        const write=this.emit(color,power), pos=geo.attributes.position, v=new T.Vector3();
        const n=geo.index?.count ?? pos.count;
        for(let i=0;i<n;i++) {
            const idx=geo.index?geo.index.getX(i):i;
            write(v.fromBufferAttribute(pos,idx).applyMatrix4(this.matrix));
        }
    }
    box(...args) { this.part(cube,...args); }
    crystal(...args) { this.part(gem,...args); }
    disc(color,x,y,z,r,h,power=0) {
        this.part(drum,color,x,y,z,r,r,h,0,power);
    }
    band(color,x,y,z,r,w,power=0,count=36,arc=2*pi,start=0) {
        const n=Math.ceil(count*arc/(2*pi));
        const write=this.emit(color,power);
        const p=(i,radius)=>point(x+Math.cos(start+arc*i/n)*radius,y+Math.sin(start+arc*i/n)*radius,z);
        for(let j=0;j<n;j++) {
            const a=p(j,r), b=p(j+1,r), c=p(j,r-w), d=p(j+1,r-w);
            write(a);write(b);write(c);write(b);write(d);write(c);
        }
    }
    // Fold a solid plate from an outer rim to a raised spine. Its edges
    // have thickness, with alternating reflective facets along the ridge.
    plate(color,rim,spine,depth=1,light=0) {
        const write=this.emit(color,light);
        const a=point(...spine), b=point(spine[0],spine[1],spine[2]-depth*2);
        rim.forEach((v,i)=>{
            const s=point(...v), t=point(...rim[(i+1)%rim.length]);
            const u=point(s.x,s.y,s.z-depth), w=point(t.x,t.y,t.z-depth);
            write(a);write(s);write(t);
            write(s);write(u);write(t);write(u);write(w);write(t);
            write(b);write(w);write(u);
        });
    }
    blade(side,color,rim,spine,depth,light) {
        const flip=([x,y,z])=>[x*side,y,z];
        this.plate(color,rim.map(flip),flip(spine),depth,light);
    }
    line(color,a,b,w,power=2) {
        const from=point(...a),to=point(...b), v=to.clone().sub(from);
        const mid=from.lerp(to,.5);
        this.box(color,mid.x,mid.y,mid.z,w,v.length(),w,Math.atan2(-v.x,v.y),power,
            Math.atan2(v.z,Math.hypot(v.x,v.y)));
    }
    finish(mats) {
        const result=new T.Group();
        this.data.forEach(({p,c},i)=>{
            if(!p.length)return;
            const g=new T.BufferGeometry();
            g.setAttribute('position',new T.Float32BufferAttribute(p,3));
            g.setAttribute('color',new T.Float32BufferAttribute(c,3));
            if(!i)g.computeVertexNormals();
            result.add(new T.Mesh(g,mats[i]));
        });
        return result;
    }
}

export function falcon(mats) {
    const f=new Forge();
    const hull=[[0,37,0],[5,12,1],[8,-7,1],[6,-19,0],[-6,-19,0],[-8,-7,1],[-5,12,1]];
    f.plate(jet,hull,[0,-5,8],4.8);
    for(const s of sides){
        f.blade(s,navy,[[4,14,0],[31,-12,-2],[35,-22,-3],[17,-15,-1],[5,-17,1]],[15,-6,4],2.2);
        f.blade(s,jet,[[7,10,1],[30,-12,-1],[33,-19,-1],[15,-11,3],[6,-11,4]],[15,-5,5],1.3);
        f.blade(s,edge,[[12,4,3],[30,-12,0],[16,-6,5]],[19,-5,4.8],.55);
        f.line(ice,[s*15,-10,3.4],[s*33,-18,-.4],.81,2.5);
        f.line(ice,[s*18,-.6,3],[s*30,-12,.35],.48,1.8);
        f.blade(s,navy,[[7,13,1],[11,8,4],[14,-6,3],[12,-19,2],[7,-16,3]],[10,-5,7],4);
        f.blade(s,0x478bff,[[9,11,3.7],[12,4,4],[13,-11,4],[10,-9,7]],[11,-3,7.2],1);
        f.line(ice,[s*9.1,9,5.2],[s*10.3,-10,7.2],.92,2.55);
        f.box(gun,s*10,-15,3.25,5.8,6,5.6,0,0,.08);
        f.box(black,s*10,-18.1,3.1,5.8,1.4,5.2);
        f.box(ice,s*10,-18.82,3.1,4.5,1,4.3,0,4.5);
        for(let i=0;i<3;i++) f.box(edge,s*10,-11-i*1.6,6,3.8,.54,.42);
        f.blade(s,gun,[[13,-7,3],[17,-3,4],[22,-25,0],[16,-18,1]],[17,-12,10],1.2);
        f.line(lilac,[s*16,-7,6.1],[s*19.5,-18,5.9],.7,3);
        f.line(0xffba45,[s*21,-7,4.2],[s*24,-10,3.3],1,.93);
        f.line(0xffba45,[s*23,-7.5,3.7],[s*26,-10.5,2.4],.9,.93);
        f.box(black, s*17,-2,2.7,2.6,13,2.7);
        f.box(edge,s*17,6,2.7,1.34,7,1.34);
        f.box(ice,s*17,9.6,2.7,1.25,1.58,1.3,0,3);
        f.line(ice,[s*.76,32,1.35],[s*4.6,11.3,2.4],.58,2);
        f.line(frost,[s*5.3,11,2.5],[s*6.8,-5,3.25],.58,.94);
        f.blade(s,edge,[[0,35,1],[4.3,14,2],[0,11,5.6]],[1.55,18,5.6],.5);
    }
    f.plate(black,[[0,18,5],[4.3,7,6],[4,-4,5],[0,-8,6],[-4,-4,5],[-4.3,7,6]],[0,5,10.8],1.5);
    f.plate(0x006bce,[[0,15.8,6.4],[3.45,6.5,7.45],[0,-3,9],[-3.45,6.5,7.45]],[0,7,11.1],1.4);
    f.line(ice,[0,14,8.7],[2.8,7.5,9.2],.7,2.8);
    f.plate(gun,[[0,-5,9.3],[4,-9,5.9],[5,-17,4],[0,-20,4],[-5,-17,4],[-4,-9,5.9]],[0,-12,8.7],3);
    f.box(black,0,-19,1.1,10.6,4.1,7,0,0,.13);
    for (let i=-2;i<=2;i++)f.box(edge,i*2,-18,5,.9,3.3,1,0,0,.26);
    f.box(ice,0,-21,1,8.2,1.6,5.8,0,4.6);
    f.box(frost,0,-21.5,1,6.5,1.2,3,0,4.5);
    return f.finish(mats);
}

export function drone(mats,type) {
    const f=new Forge();
    const small=type==='scout', heavy=type==='gunship';
    const accent=heavy?gold:small?hot:rose, metal=small?0xbf174f:heavy?0x593489:violet;
    for(const s of sides){
        if(heavy) {
            f.blade(s,gun,[[5,17,0],[22,23,0],[34,5,1],[29,-16,0],[7,-21,0]],[21,3,11],6);
            f.blade(s,metal,[[10,18,3],[22,21,1],[31,5,4],[26,-3,9],[11,2,9]],[19,10,13],2);
            f.box(black,s*22,-10,6,9,21,7);
            f.box(edge,s*22,-19,7,6,5,6);
            f.box(hot,s*22,-21,9,5,3,6,0,3);
            f.line(gold,[s*12,11,12],[s*23,15,8],1.9,2.2);
        }else{
            const tip=small?15:-17;
            f.blade(s,metal,[[2,9,0],[18,tip,2],[21,tip-5,2],[9,-7,2],[3,-12,0]],[10,1,7],2);
            f.line(accent,[s*6,-8,3],[s*19,tip-3,3.3],1.52,3.1);
            f.line(0xffc0f5,[s*9,-4,6],[s*16,tip*.75,4],.81,1.5);
            f.box(plum,s*12,6,3,4.6,12,5,.14*s);
            f.box(accent,s*12,12,3,3,3,4,0,3);
        }
    }
    const a=heavy?1.42:1;
    f.plate(plum,[[0,-19*a,0],[9*a,-5,4],[6*a,13,3],[-6*a,13,3],[-9*a,-5,4]],[0,1,10*a],4);
    f.crystal(metal,0,1,8*a,7*a,14*a,4);
    f.line(accent,[-6*a,2,10*a],[0,-5,10*a],1.6,3.1);
    f.line(accent,[6*a,2,10*a],[0,-5,10*a],1.6,3.1);
    f.crystal(0xffed83,0,1,12*a,2.6*a,4*a,2.8,0,3);
    f.crystal(accent,0,15,0,2.2*a,8,2,0,3);
    return f.finish(mats);
}

export function dreadnought(mats,level) {
    const f=new Forge(), arc=level===2, wide=level===3;
    const tip=wide?210:arc?162:180;
    for (const s of sides) {
        f.box(navy,s*tip*.52,5,-11,tip*.84,27,15,-s*.07);
        if (arc) {
            // A split crescent, built around the two gold sockets.
            const cyan=0x50edff;
            f.blade(s,navy,[[21,40,6],[97,42,1],[134,2,-4],[97,-40,3],[21,-36,4]],[64,7,21],6);
            f.line(cyan,[s*35,20,19],[s*101,14,16],3,2);
            f.line(violet,[s*34,-19,17],[s*118,-14,11],6,1.6);
            for (const d of [-1,1]) {
                f.blade(s,0x35418c,[[88,d*10,0],[145,d*8,7],[190,d*60,1],[181,d*70,0],[140,d*47,5]],
                    [151,d*34,23],5);
                f.blade(s,0x693cc2,[[60,d*33,7],[94,d*72,3],[154,d*79,1],[131,d*44,8],[104,d*43,12]],
                    [96,d*48,20],5);
                f.blade(s,edge,[[91,d*45,19],[94,d*71,5],[149,d*78,3]],[112,d*61,13],2);
                f.line(cyan,[s*98,d*70,6],[s*151,d*78,4],2,2.4);
                f.line(lilac,[s*150,d*32,23],[s*190,d*60,3],4,3.4);
                f.crystal(cyan,s*189,d*62,7,6,12,6,-d*s*.82,2.3);
            }
            f.band(0x2894ff,s*114,0,-8,72,2.7,2,48,pi,(s===1?-1:1)*pi/2);
            f.band(cyan,s*114,0,-7,66,1.6,1.6,48,pi*.87,(s===1?-.435:.565)*pi);
            f.blade(s,0x452476,[[8,38,1],[40,79,3],[62,34,7],[12,7,4]],[37,41,26],9);
            f.blade(s,0x452476,[[9,-27,7],[47,-28,9],[70,-106,1],[28,-64,10]],[39,-51,19],5);
            f.line(cyan,[s*39,-48,19],[s*68,-103,3],2.3,3);
            f.line(lilac,[s*31,38,21],[s*40,76,4],2.7,2.5);
        } else if (wide) {
            // Twin stern towers and forward-facing batteries on the final carrier.
            const red=0xff2343;
            f.blade(s,0x481941,[[18,42,0],[159,56,3],[211,15,4],[190,-48,1],[79,-61,5],[11,-17,0]],
                [118,9,22],11);
            f.blade(s,gun,[[4,38,9],[76,102,9],[162,64,3],[143,28,11],[39,22,6]],[83,46,26],7);
            f.blade(s,0x991444,[[15,-20,4],[100,-52,9],[203,-13,4],[147,-67,2],[53,-52,6]],[83,-37,23],6);
            for(let j=0;j<4;j++) {
                f.box(j%2?edge:gun,s*(46+j*13),64+j*3,19,11,42,7,-.31*s);
                f.box(red,s*(46+j*13),64+j*3,23,5,31,2,-.31*s,3);
            }
            f.line(red,[s*40,-30,17],[s*144,-63,9],3.5,2.3);
            f.line(red,[s*102,81,12],[s*160,61,9],4,2.5);
            f.box(black,s*123,-6,11,31,139,18);
            f.box(gun,s*123,-13,17,26,99,16);
            f.box(0xa12840,s*123,37,19,24,63,18);
            f.box(black,s*123,-11,26,17,63,3);
            f.box(red,s*123,-11,28,7,55,2,0,3);
            for(let i=0;i<5;i++) f.box(edge,s*123,24+i*7,29,19,3,2);
            for(let i=-1;i<=1;i+=2) {
                f.box(edge,s*123+i*7,-63,17,10,46,11);
                f.box(black,s*123+i*7,-80,17,11,21,14);
                f.box(hot,s*123+i*7,-90,17,7,3,10,0,3);
            }
            f.blade(s,gun,[[165,40,2],[187,72,1],[220,23,1],[210,-48,8],[177,-22,8]],
                [193,14,22],6);
            f.line(red,[s*193,15,23],[s*207,-47,12],3,2.4);
            f.line(rose,[s*187,69,4],[s*216,24,5],2.5,2.5);
        } else {
            f.blade(s,plum,[[27,53,1],[112,58,-4],[tip,-36,3],[147,-26,1],[52,-15,0]],[92,16,16],11);
            f.blade(s,0x7c35c6,[[39,36,7],[120,44,4],[tip,-36,4],[135,-7,9],[54,4,10]],[103,23,17],4);
            f.blade(s,0x372b6b,[[41,-4,10],[131,-12,6],[153,-47,3],[78,-33,4]],[104,-16,14],4);
            f.line(rose,[s*43,-14,12],[s*149,-37,6],2,2.5);
            f.line(lilac,[s*117,44,5],[s*tip,-36,5],2.4,2.4);
            f.line(rose,[s*39,32,12],[s*110,51,9],3,2.8);
            f.blade(s,gun,[[11,42,3],[45,84,1],[69,42,7],[50,0,12],[24,7,19]],[43,40,25],8);
            f.blade(s,edge,[[20,42,15],[45,84,1],[38,34,25]],[36,50,22],2);
            f.line(rose,[s*36,41,24],[s*45,78,4],2.5,2.6);
            f.blade(s,navy,[[18,-28,7],[64,-12,8],[49,-69,5],[39,-55,7]],[42,-29,20],5);
            f.line(rose,[s*44,-34,19],[s*49,-68,5],2.4,3.1);
            for(let i=0;i<4;i++)f.box(lilac,s*(139+i*6),4-i*6,11,3,13,3,.39*s,2.9);
        }
    }
    f.disc(black,0,0,7,55,18);
    f.disc(0x4a3a70,0,0,16,47,11);
    f.disc(black,0,0,22,40,7);
    f.band(rose,0,0,26,39,2.6,3);
    f.band(lilac,0,0,27,32,1.5,2);
    for(let i=0;i<12;i++) {
        const a=i*pi/6;
        f.box(i%3?gun:edge,46*Math.cos(a),46*Math.sin(a),22,11,17,8,a);
        f.box(i%3?lilac:rose,46*Math.cos(a),46*Math.sin(a),26.5,4,11,2,a,3.2);
    }
    return f.finish(mats);
}

export function ionField(mats) {
    const f=new Forge();
    for(let i=0;i<6;i++) {
        const a=i*pi/3;
        f.band(0x3884ff,0,0,0,98,2,1.8,72,pi*.28,a);
        f.band(lilac,0,0,0,92,3,1.5,72,pi*.13,a);
        f.crystal(ice,98*Math.cos(a),98*Math.sin(a),1,4,7,4,a,2.2);
    }
    return f.finish(mats);
}

export function armor(mats) {
    const f=new Forge();
    f.disc(black,0,0,6,29,16);
    for(const s of sides) {
        f.blade(s,0xbf5f07,[[0,29,9],[23,27,8],[32,6,12],[26,-23,12],[8,-28,10],[6,-2,14]],[18,2,25],6);
        f.blade(s,0xffc747,[[0,28,12],[26,37,11],[31,9,15],[13,10,23]],[20,20,26],3);
        f.line(0xffdf60,[s*7,21,21],[s*26,36,13],1.8,2.7);
        f.box(gun,s*11,-26,10,10,30,12,s*.14);
        f.box(gold,s*12,-24,16,6,23,5,s*.14,1.5);
        f.line(gold,[s*26,-22,13],[s*30,4,16],2,3);
    }
    f.disc(navy,0,0,22,16,6);
    f.band(gold,0,0,26,16,2,3);
    f.disc(0xff5d00,0,0,26,10,2,2.3);
    f.crystal(0xfff782,0,0,28,7,10,5,pi/4,3.5);
    return f.finish(mats);
}

export function rotor(mats,color=rose) {
    const f=new Forge();
    for(let j=0;j<6;j++){
        const a=j*pi/3;
        f.band(j%2?color:0xffcaff,0,0,0,31,2.3,3.6,36,.72,a);
        f.box(color,24*Math.cos(a),24*Math.sin(a),1,3,5,2,a,2.8);
    }
    f.crystal(color,0,0,1,19,22,16,pi*.12,2);
    f.crystal(0xffeaff,0,0,8,10,15,12,pi*.19,4);
    return f.finish(mats);
}
