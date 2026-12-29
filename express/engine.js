import { contracts, assess, GOLD_BONUS } from './contracts.js';

// All distances live in the plane of the track. The renderer projects this
// plane into screen space. Angles run clockwise from the east rail.
export const HZ = 120;
export const RAIL = 226, DOCK = 316, PITCH = 54, TAU = 2 * Math.PI;
export const GAP = PITCH / RAIL;
const DRAG = .22;
const STEP = 1 / HZ;
const ARC = Math.acos(RAIL / DOCK);
const DISTANCE = Math.sqrt(DOCK ** 2 - RAIL ** 2);
const wrap = radians => Math.atan2(Math.sin(radians), Math.cos(radians));
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const direction=route=>route.reverse?-1:1;
export const BOOST_HALF=.66;
export const GATE_PERIOD=2*HZ, OPEN_TICKS=HZ;

// The locomotive's position, not the last car's position, controls traction.
// Smooth transitions prevent speed jumps at the ends of the power strips.
export function traction(route,head) {
    if(route.boost===undefined)return 0;
    const offset=Math.abs(wrap(2*(head-route.boost)))/2;
    const phase=clamp((BOOST_HALF-offset)/.28,0,1);
    return .24*phase*phase*(3-2*phase);
}

export const routes = [
    { name:'星港環線', subtitle:'看準車尾的切線', speed:176, goal:3, width:60,
      stops:[-.83, 1.49, 3.94, 6.48], loads:'NNNN' },
    { name:'潮汐碼頭', subtitle:'預判移動月台', speed:190, goal:4, width:53,
      stops:[1.29, 3.87, 6.36, 9.04, 11.09], loads:'NTTTT' },
    { name:'極光磁道', subtitle:'讓磁軌拉回落點', speed:209, goal:4, width:45,
      stops:[2.24, 4.26, 6.74, 9.33, 11.73], loads:'MMMBM' },
    { name:'琉璃灣', subtitle:'易碎貨要落在軟墊', speed:193, goal:5, width:51,
      stops:[1.53, 3.69, 5.94, 8.55, 10.81, 13.49], loads:'GNGGFG' },
    { name:'零點快線', subtitle:'混合貨運挑戰', speed:221, goal:6, width:46,
      stops:[1.82, 4.57, 7.03, 9.40, 11.84, 14.39, 17.08], loads:'TMBGFBX' },
];

export function cargo(route,index) {
    // N regular, T moving, M magnetic, B both. G, F and X add glass
    // to regular, moving and combined platforms respectively.
    const type=route.loads[index];
    const moving='TBFX'.includes(type), magnetic='MBX'.includes(type), glass='GFX'.includes(type);
    const width=glass ? 34 : route.width;
    const priority=route.priority?.includes(index+1)??false;
    const wind=route.winds?.[index]??0;
    const gate=route.gates?.find(([car])=>car===index+1)?.[1];
    const gold=route.gold?.find(car=>Math.abs(car)===index+1)??0;
    return {moving,magnetic,glass,width,perfect:glass?14:22,priority,wind,
        dir:direction(route),gate,gold:Math.sign(gold)};
}

export function point(angle,radius=RAIL) {
    return {x:Math.cos(angle)*radius, y:Math.sin(angle)*radius};
}

export function platform(route,index,time,dock=cargo(route,index)) {
    const swing=dock.moving ? .215*Math.sin(time*1.64+index*2.3) : 0;
    const angle=dock.dir*(route.stops[index]+ARC+swing);
    const phase=dock.gate===undefined?0:((Math.round(time*HZ)-dock.gate)%GATE_PERIOD+GATE_PERIOD)%GATE_PERIOD;
    const open=phase<OPEN_TICKS;
    const primary={...dock,angle,...point(angle,DOCK),open};
    if(dock.gold) {
        const second=angle+dock.dir*dock.gold*.56;
        primary.bonus={...primary,angle:second,...point(second,DOCK),width:Math.min(38,dock.width),perfect:14};
    }
    return primary;
}

export function launch(tail,speed) {
    return {...point(tail),vx:-Math.sin(tail)*speed,vy:Math.cos(tail)*speed,age:0};
}

// The magnetic rail applies a sideways force over a limited capture area.
// A late platform can move out of range even after the car has detached.
function slide(car,dock) {
    const radius=Math.hypot(car.x,car.y);
    let force=0;
    if (dock.magnetic && radius>RAIL+7) {
        const error=wrap(dock.angle-Math.atan2(car.y,car.x)-dock.dir*(ARC-Math.acos(RAIL/radius)));
        const envelope=clamp((.48-Math.abs(error))/.19,0,1);
        force=clamp(error*1250,-270,270)*envelope;
    }
    // The gust crosses the elevated rail. Limit exposure to the first
    // half-second to keep even headwinds from stalling a detached car.
    const gust=dock.wind && car.age<HZ/2 ? dock.wind : 0;
    car.age++;
    car.vx+=(gust-car.vx*DRAG-force*car.y/radius)*STEP;
    car.vy+=(-car.vy*DRAG+force*car.x/radius)*STEP;
    const x=car.x, y=car.y;
    car.x+=car.vx*STEP;
    car.y+=car.vy*STEP;
    const distance=Math.hypot(car.x,car.y);
    if (distance<DOCK) return false;
    // Interpolate to the dock radius so high speeds don't bias the score.
    const dx=car.x-x, dy=car.y-y;
    const a=dx*dx+dy*dy, b=x*dx+y*dy;
    const f=(Math.sqrt(b*b+a*(DOCK*DOCK-radius*radius))-b)/a;
    car.x=x+(car.x-x)*f;
    car.y=y+(car.y-y)*f;
    return true;
}

function evaluate(car,dock) {
    const angle=Math.atan2(car.y,car.x);
    const offset=bay=>wrap(angle-bay.angle)*DOCK*bay.dir;
    const alternate=!!dock.bonus && Math.abs(offset(dock.bonus))<Math.abs(offset(dock));
    const target=alternate?dock.bonus:dock;
    const error=offset(target);
    const off=Math.abs(error);
    const blocked=off<=target.width && !dock.open;
    const hit=off<=target.width && dock.open;
    const perfect=hit && off<=target.perfect;
    const broken=!hit && !blocked && dock.glass && off<=62;
    const reason=perfect?'perfect':hit?'hit':blocked?'closed':broken?'broken':error<0?'early':'late';
    return {error,hit,perfect,broken,blocked,alternate,bonus:hit && alternate,reason};
}

// The dotted line forecasts precisely the same steps as the released car.
// Its endpoint on the perimeter is compared to the dock at arrival time.
export function forecast(train) {
    const {route,index,tail,speed,time}=train;
    if (train.flight || train.state==='done' || index>=route.stops.length) return null;
    const load=cargo(route,index);
    const car=launch(tail,speed*load.dir), path=[{x:car.x,y:car.y}];
    // Match Run.step's time expression even at a moving platform's edge.
    // A standalone marker probe can also supply a continuous time.
    const clocked=Number.isInteger(train.ticks);
    for (let i=1;i<=HZ*3;i++) {
        const dock=platform(route,index,clocked?(train.ticks+i)*STEP:time+i*STEP,load);
        const arrived=slide(car,dock);
        if (arrived || i%6===0) path.push({x:car.x,y:car.y});
        if (arrived) return {...evaluate(car,dock),dock,path,duration:i*STEP};
    }
    throw new Error('Unreachable platform radius');
}

export class Run {
    constructor(id=0,night=false,trial=false) {
        this.id=id;
        this.night=night;
        this.route=(night?contracts:routes)[id];
        this.trial=trial;
        this.practice=false;
        this.sentAt=null;
        this.total=this.route.stops.length;
        this.index=0;
        this.head=this.dir*(this.route.stops[0]-.85+this.total*GAP);
        this.time=0;
        this.ticks=0;
        this.remainder=0;
        this.state='ready';
        this.flight=null;
        this.results=[];
        this.hits=0;
        this.perfects=0;
        this.goldHits=0;
        this.combo=0;
        this.longest=0;
        this.score=0;
        this.events=[];
    }
    get left() { return this.total-this.index-Number(!!this.flight); }
    get dir() { return direction(this.route); }
    get tail() { return this.head-this.dir*this.left*GAP; }
    get boost() { return traction(this.route,this.head); }
    get speed() { return (this.route.speed+(this.total-this.left)*13)*(1+this.boost); }
    get dock() { return this.state!=='done' && this.index<this.total ? platform(this.route,this.index,this.time) : null; }
    get limit() { return this.practice || !this.night ? Infinity : this.route.limit; }
    get remaining() { return Math.max(0,this.limit-(this.sentAt??this.time)); }
    get passed() { return this.night ? assess(this).stars[0] : this.state==='done' && !this.practice && this.hits>=this.route.goal; }
    get medals() {
        if(this.night)return assess(this).stars.filter(Boolean).length;
        return !this.passed?0:this.hits<this.total?1:this.perfects<this.total?2:3;
    }
    // Restore exactly the train and moving dock at the previous delivery.
    // A drill has its own clock, events and results, and can never earn stars.
    drill(index) {
        if(this.state!=='done' || this.practice || !Number.isInteger(index) ||
            index<0 || index>=this.total || index>this.results.length)return null;
        const trial=new Run(this.id,this.night,this.trial);
        trial.practice=true;
        trial.index=index;
        if(index>0) {
            const previous=this.results[index-1];
            trial.ticks=previous.tick;
            trial.time=trial.ticks*STEP;
            trial.head=previous.head;
        }
        return trial;
    }
    start() {
        if (this.state!=='ready') return false;
        this.state='running';
        this.events.push({type:'depart'});
        return true;
    }
    release() {
        if (this.state!=='running' || this.flight || !this.left) return false;
        const gateOpen=this.dock.gate===undefined || forecast(this).dock.open;
        this.flight={...launch(this.tail,this.speed*this.dir),path:[],gateOpen};
        if(this.index===this.total-1)this.sentAt=this.time;
        this.events.push({type:'release',x:this.flight.x,y:this.flight.y});
        return true;
    }
    pause() {
        if (this.state==='running') this.state='paused';
    }
    resume() {
        if (this.state==='paused') this.state='running';
    }
    finish() {
        this.state='done';
        this.events.push({type:'finish'});
    }
    deliveryPoints({hit,perfect,bonus},chain=this.combo-1) {
        return hit?(perfect?100:60)+10*chain+(bonus?GOLD_BONUS:0):0;
    }
    afterDelivery() {
        if(this.practice || this.index===this.total || this.ticks>this.limit*HZ)this.finish();
    }
    step() {
        if (this.state!=='running') return;
        // The exact deadline counts. Let an in-flight car land before scoring.
        if(!this.flight && this.ticks>=this.limit*HZ) {
            this.finish();
            return;
        }
        this.ticks++;
        this.time=this.ticks*STEP;
        this.head+=this.dir*this.speed/RAIL*STEP;
        const car=this.flight;
        if (!car) return;
        const dock=this.dock;
        const arrived=slide(car,dock);
        if (this.ticks%3===0) {
            car.path.push({x:car.x,y:car.y});
            if (car.path.length>18) car.path.shift();
        }
        if (!arrived) return;
        const outcome=evaluate(car,dock);
        this.combo=outcome.hit?this.combo+1:0;
        this.longest=Math.max(this.combo,this.longest);
        const points=this.deliveryPoints(outcome);
        this.score+=points;
        if (outcome.hit) this.hits++;
        if (outcome.bonus) this.goldHits++;
        if (outcome.perfect) this.perfects++;
        const result={...outcome,points,x:car.x,y:car.y,dock:outcome.alternate?dock.bonus:dock,tick:this.ticks,head:this.head};
        this.results.push(result);
        this.events.push({type:'arrive',...result});
        this.flight=null;
        this.index++;
        this.afterDelivery(result);
    }
    advance(seconds) {
        if (this.state!=='running' || !Number.isFinite(seconds) || seconds<=0) return;
        this.remainder+=seconds*HZ;
        const count=Math.floor(this.remainder+1e-8);
        this.remainder-=count;
        for(let i=0;i<count && this.state==='running';i++) this.step();
    }
    drain() { return this.events.splice(0); }
}

// The inner approach mark is approximate. Correct it for wind using the
// same trajectory as the aiming line, which remains the exact prediction.
export function marker(train,alternate=false) {
    const duration=-Math.log(1-DRAG*DISTANCE/train.speed)/DRAG;
    const {route,index,time,speed}=train;
    const dock=platform(route,index,time+duration);
    let tail=(alternate?dock.bonus:dock).angle-dock.dir*ARC;
    if(dock.wind) {
        const correction=forecast({route,index,time,speed,tail});
        tail-=correction.error/DOCK*dock.dir;
    }
    return tail;
}
