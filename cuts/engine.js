import {World,Vec2,Box,Polygon,Circle,WheelJoint,RevoluteJoint,WeldJoint,RopeJoint} from '../vendor/planck-1.4.2/dist/planck.js';
import {centre,contains,split,meets,distance,length} from './geometry.js';
import {blueprint,materials,thickness} from './sites.js';

export const HZ=90,DT=1/HZ,BUDGET=3;
const v=p=>Vec2(p.x,p.y);
const local=(body,p)=>body.getLocalPoint(v(p));
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.max(Math.abs(p.x),Math.abs(p.y))<=64;
export const budget=spec=>spec.id<0?9:BUDGET;
export function prepare(site,strokes=[]){
    const {blocks,links,charges,props}=site;
    let pieces=blocks.map((b,id)=>({...b,id}));
    const broken=new Set(),detonated=new Set(),raised=new Set(),cuts=[];
    for(const line of strokes){
        if(cuts.length===budget(site.spec))break;
        if(!Array.isArray(line)||line.length!==2||!line.every(finite)||length(...line)<.14)continue;
        const hits=[];
        links.forEach(({a,b,kind},i)=>{
            if(!broken.has(i)&&meets(line,[a,b])){
                broken.add(i);hits.push(kind==='brace'?'斜撐':kind==='tie'?'吊扣':'鋼索');
            }
        });
        charges.forEach(({p},i)=>{
            if(!detonated.has(i)&&distance(p,line)<=.38){detonated.add(i);hits.push('引爆');}
        });
        props.forEach(({a,b},i)=>{
            if(!raised.has(i)&&meets(line,[a,b])){raised.add(i);hits.push('升墩');}
        });
        pieces=pieces.flatMap(piece=>{
            const pair=split(piece.poly,line);
            if(!pair)return [piece];
            hits.push('樓體');
            return pair.map(poly=>({...piece,poly}));
        });
        if(hits.length)cuts.push({line,hits});
    }
    return {site,pieces,broken,detonated,raised,cuts};
}
export function preview(plan,line){
    if(plan.cuts.length===budget(plan.site.spec))return null;
    const next=prepare(plan.site,[...plan.cuts.map(c=>c.line),line]);
    return next.cuts[plan.cuts.length]||null;
}

function flatPose(body){
    const p=body.getPosition();
    return [p.x,p.y,body.getAngle()];
}
export function grade(spec,used,arrived,damaged){
    const won=arrived===spec.loads.length;
    const efficient=used<=spec.par;
    return {won,efficient,damaged,stars:won?1+Number(efficient)+Number(!damaged):0};
}
export class Run{
    constructor(plan){
        this.plan=plan;
        this.site=plan.site;
        this.spec=this.site.spec;
        this.world=new World(Vec2(0,-16));
        this.anchor=this.world.createBody();
        this.phase='fall';
        this.steps=0;this.driveSteps=0;
        this.stable=0;this.arrived=0;this.damaged=false;this.events=[];
        this.fleet=[];this.frames=[];this.seams=[];this.ropes=[];
        this.build();
        this.record();
    }
    land(x1,x2,top){
        this.anchor.createFixture(Box((x2-x1)/2,5,Vec2((x1+x2)/2,top-5),0),{friction:1.3});
    }
    build(){
        const {site,plan,world,anchor}=this;
        for(const g of site.ground)this.land(...g);
        site.props.forEach(({x},i)=>{
            if(plan.raised.has(i))this.land(x-.52,x+.52,-thickness+.005);
        });
        this.parts=plan.pieces.map(({poly,mat,id})=>{
            const c=centre(poly);
            const body=world.createDynamicBody({position:v(c),angularDamping:.35,linearDamping:.24,bullet:true});
            body.createFixture(Polygon(poly.map(p=>Vec2((p.x-c.x)*.992,(p.y-c.y)*.994))),{
                density:materials[mat].density,friction:1.15,restitution:.006
            });
            return {body,c,id,poly,mat};
        });
        const find=(id,p)=>this.parts.find(t=>t.id===id&&contains(t.poly,p))?.body;
        for(const {id,p,d} of site.supports){
            const body=find(id,p);
            if(body){
                world.createJoint(RevoluteJoint({collideConnected:true},anchor,body,v(p)));
                const top=site.seams.find(j=>j.a===id)?.b??id;
                const free=site.links.every((l,i)=>l.kind==='tie'||(l.id!==id&&l.id!==top)||plan.broken.has(i));
                if(free)body.applyLinearImpulse(Vec2(body.getMass()*d*1.7,0),body.getPosition(),true);
            }
        }
        for(const seam of site.seams){
            const a=find(seam.a,seam.p),b=find(seam.b,seam.p);
            if(a&&b)this.seams.push({joint:world.createJoint(WeldJoint({},a,b,v(seam.p))),width:seam.width});
        }
        site.links.forEach(({a,b},i)=>{
            if(plan.broken.has(i))return;
            const body=find(site.links[i].id,b);
            if(!body)return;
            const joint=world.createJoint(RopeJoint({
                localAnchorA:v(a),localAnchorB:local(body,b),maxLength:length(a,b),collideConnected:true
            },anchor,body));
            this.ropes.push({i,joint});
        });
        site.charges.forEach(({mount,d},i)=>{
            const body=find(site.charges[i].id,mount);
            if(!body)return;
            if(!plan.detonated.has(i))world.createJoint(WeldJoint({collideConnected:true},anchor,body,v(mount)));
            else{
                const m=body.getMass();
                body.applyLinearImpulse(Vec2(d*m*2.75,0),v(mount),true);
                this.events.push('blast');
            }
        });
    }
    launch(){
        if(this.phase!=='ready')return false;
        this.phase='drive';this.events.push('drive');
        this.spawn();this.record();return true;
    }
    spawn(){
        const index=this.fleet.length,load=this.spec.loads[index],x=-3.15;
        const chassis=this.world.createDynamicBody({position:Vec2(x,.84),angularDamping:1.25});
        chassis.createFixture(Box(.88,.255),{density:load*4.2,friction:.32,filterGroupIndex:-1-index});
        const wheels=[-.585,.585].map(dx=>{
            const p=Vec2(x+dx,.337);
            const body=this.world.createDynamicBody({position:p});
            body.createFixture(Circle(.32),{density:1.45*load,friction:1.8,filterGroupIndex:-1-index});
            this.world.createJoint(WheelJoint({enableMotor:true,motorSpeed:-10.6,
                maxMotorTorque:load*11,frequencyHz:7,dampingRatio:.85},chassis,body,p,Vec2(0,1)));
            return body;
        });
        this.fleet.push({chassis,wheels,load,age:0,best:x,stuck:0});
    }
    drive(){
        for(const old of this.fleet.slice(0,this.arrived)){
            if(old.chassis.getPosition().x>=this.spec.span+6&&old.chassis.isActive()){
                old.chassis.setActive(false);
                old.wheels.forEach(w=>w.setActive(false));
            }
        }
        const car=this.fleet[this.arrived];
        const {chassis}=car,p=chassis.getPosition();
        car.age++;
        if(p.x>car.best+.15){car.stuck=0;car.best=p.x;}
        else car.stuck++;
        const angle=Math.abs(chassis.getAngle());
        if(angle>.32||p.y<.5||car.stuck>HZ*.6)this.damaged=true;
        if(p.y< -1.25)return this.end('車輛落水');
        if(angle>1.64)return this.end('車輛翻覆');
        if(car.stuck>=2.4*HZ||car.age>HZ*13)return this.end('道路受阻');
        if(p.x<this.spec.span+1.25)return;
        this.arrived++;this.events.push('pass');
        if(this.arrived===this.spec.loads.length)return this.end('全員抵達');
        this.spawn();
    }
    checkJoints(){
        for(const [i,seam] of this.seams.entries()){
            if(seam.broken)continue;
            const torque=Math.abs(seam.joint.getReactionTorque(HZ));
            // Smooth transient wheel impulses, then test the moment at the weld.
            seam.stress=(seam.stress||0)*.875+torque*.125;
            const {width:w}=seam;
            const cantilever=this.spec.layout==='drop'?1:1.78;
            // A raised pier clamps the split beam only if the seam rests on it.
            const foot=this.site.props[i],p=seam.joint.getAnchorA();
            const supported=this.plan.raised.has(i)&&Math.abs(p.x-foot.x)<.54&&Math.abs(p.y+.4)<.12;
            const capacity=16*w*(materials[this.spec.material].density*thickness*w/8+1.65)*cantilever*(supported?2.8:1);
            if(seam.stress>capacity&&this.driveSteps>HZ*.3){
                this.world.destroyJoint(seam.joint);seam.broken=true;this.events.push('crack');
                this.damaged=true;
            }
        }
    }
    tick(){
        if(this.phase!=='fall'&&this.phase!=='drive')return false;
        this.steps++;
        if(this.phase==='fall'&&this.steps<=HZ*2){
            for(const {body} of this.parts){
                const f=body.getMass()*this.spec.wind*(this.spec.layout==='drop' ? .065 : .44);
                if(f)body.applyForceToCenter(Vec2(f,0),true);
            }
        }
        this.world.step(DT,12,6);
        if(this.phase==='fall'){
            let moving=false;
            for(const {body} of this.parts){
                if(body.getPosition().y< -7)continue;
                if(this.steps>HZ*1.6&&body.getPosition().y>1.65&&this.ropes.some(r=>r.joint.getBodyB()===body))continue;
                if(body.getLinearVelocity().length()>.16||Math.abs(body.getAngularVelocity())>.06)moving=true;
            }
            this.stable=moving?0:this.stable+1;
            if(this.steps>=HZ*4||(this.steps>HZ*.85&&this.stable>HZ*.32)){
                this.phase='ready';this.events.push('land');
            }
        }else{
            this.driveSteps++;
            this.checkJoints();this.drive();
        }
        if(this.steps%3===0||this.phase==='ready'||this.phase==='end')this.record();
        return true;
    }
    end(reason){
        this.phase='end';
        this.result={...grade(this.spec,this.plan.cuts.length,this.arrived,this.damaged),reason,
            count:this.arrived,time:this.driveSteps/HZ,cuts:this.plan.cuts.length};
        this.events.push(this.result.won?'win':'fail');
    }
    pose(){
        return {step:this.steps,phase:this.phase,arrived:this.arrived,
            blocks:this.parts.map(({body})=>flatPose(body)),
            cars:this.fleet.map(({chassis,wheels})=>[flatPose(chassis),...wheels.map(flatPose)]),
            lines:this.ropes.map(({i,joint})=>[i,joint.getAnchorB()]),
            cracks:this.seams.map(s=>!!s.broken)};
    }
    record(){this.frames.push(this.pose());}
    drain(){return this.events.splice(0);}
}
export function simulate(spec,lines){
    const run=new Run(prepare(blueprint(spec),lines));
    while(run.phase!=='end'){
        if(run.phase==='ready')run.launch();
        run.tick();
    }
    return run;
}
