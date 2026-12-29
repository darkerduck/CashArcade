import { Run } from './engine.js';
import { contracts, ports, PER_PORT } from './contracts.js';

export const MAX_HP=3;
export const MULTIPLIER=1.5;
export const CHAIN_CAP=10;
export const fresh=()=>({legs:0,hp:MAX_HP,score:0,hits:0,perfects:0,goldHits:0,combo:0,longest:0});

// One route per port per circuit. After all 30, rotate the three harder
// routes in each port. Even the tightest deadline allows the fast-star run.
export function timetable(legs) {
    const port=legs%ports.length,lap=Math.floor(legs/ports.length);
    const tier=lap<PER_PORT?lap:PER_PORT-3+(lap-PER_PORT)%3;
    const id=port*PER_PORT+tier,route=contracts[id];
    const standard=Math.max(route.rush+4,route.limit-lap);
    return {id,port,lap:lap+1,route,standard,express:standard-3};
}

// Keep the ordinary Run's trajectory, clock and event queue. Only compact
// counters cross a station boundary, never old trains or their flight paths.
export class RelayLeg extends Run {
    constructor(stop=fresh(),express=false) {
        const plan=timetable(stop.legs);
        super(plan.id,true);
        this.relay=true;
        this.plan=plan;
        this.previous=stop;
        this.express=express && stop.legs>0;
        this.hp=Math.min(MAX_HP,stop.hp+Number(!this.express));
        this.score=stop.score;
        this.combo=stop.combo;
        this.longest=stop.longest;
        this.expired=0;
    }
    get limit() {return this.express?this.plan.express:this.plan.standard;}
    get passed() {return this.state==='done' && this.hp>0;}
    get medals() {return 0;}
    drill() {return null;}
    deliveryPoints(outcome) {
        const base=super.deliveryPoints(outcome,Math.min(this.combo-1,CHAIN_CAP));
        return this.express?base*MULTIPLIER:base;
    }
    miss(priority) {
        this.combo=0;
        this.hp=Math.max(0,this.hp-(priority?2:1));
    }
    afterDelivery(result) {
        if(!result.hit)this.miss(result.dock.priority);
        if(!this.hp)this.finish();
        else super.afterDelivery();
    }
    finish() {
        if(this.state!=='running')return;
        // A fatal miss ends play immediately. A timeout charges only cars
        // still coupled after the final in-flight car has landed.
        if(this.hp>0) {
            this.expired=this.total-this.index;
            for(let n=this.index+1;n<=this.total;n++)this.miss(this.route.priority.includes(n));
        }
        super.finish();
    }
    get totals() {
        const {previous,hp,score,combo,longest}=this;
        return {legs:previous.legs+Number(this.passed),hp,score,combo,longest,
            hits:previous.hits+this.hits,perfects:previous.perfects+this.perfects,goldHits:previous.goldHits+this.goldHits};
    }
}
