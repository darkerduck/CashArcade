import { HZ, routes } from './engine.js';
import { contracts, assess, GOLD_BONUS } from './contracts.js';
import { fresh, MAX_HP, MULTIPLIER, CHAIN_CAP } from './relay.js';

export const KEY='casharcade-express-v1';
const valid=(n,max)=>Number.isInteger(n) && n>=0 && n<=max ? n : 0;
const maxScore=route=>100*route.loads.length+5*route.loads.length*(route.loads.length-1)+(route.gold?.length??0)*GOLD_BONUS;
const blank=()=>({score:0,stars:[false,false,false],fastest:0});
const maxCars=Math.max(...contracts.map(c=>c.loads.length));
const topValue=(100+CHAIN_CAP*10+GOLD_BONUS)*MULTIPLIER;
const maxLegs=Math.floor(Number.MAX_SAFE_INTEGER/(maxCars*topValue));

function readStop(saved) {
    const stop=fresh();
    for(const key of Object.keys(stop)) {
        const n=saved?.[key];
        if(!Number.isSafeInteger(n) || n<0)return null;
        stop[key]=n;
    }
    const {hp,legs,hits,perfects,goldHits,score,combo,longest}=stop;
    if(!hp || hp>MAX_HP || !legs || legs>maxLegs || hits<legs || hits>legs*maxCars ||
        perfects>hits || goldHits>hits || !longest || combo>longest || longest>hits ||
        score<hits*60 || score>hits*topValue)return null;
    return stop;
}

// A record keeps the best score and badge independently. An unfinished
// shipment or a retry can never erase a higher result.
export class Logbook {
    constructor(storage) {
        this.records=routes.map(()=>({score:0,stars:0}));
        this.shifts=contracts.map(blank);
        this.relay={score:0,legs:0,hits:0,longest:0,perfects:0,goldHits:0};
        this.stop=null;
        this.night=false;
        this.shift=0;
        this.selected=0;
        this.message='';
        try {
            this.store=storage??globalThis.localStorage;
            const saved=JSON.parse(this.store.getItem(KEY) || 'null');
            if (!saved) return;
            if (saved.version!==1) {
                this.store=null;
                this.message='舊紀錄已保留，這次進度只留在分頁中。';
                return;
            }
            for (const [i,record] of this.records.entries()) {
                const data=saved.records?.[i];
                record.score=valid(data?.score,maxScore(routes[i]));
                record.stars=valid(data?.stars,3);
            }
            this.selected=valid(saved.selected,routes.length-1);
            for(const [i,record] of this.shifts.entries()) {
                const data=saved.shifts?.[i];
                if(data?.stars?.[0]!==true)break;
                record.stars=record.stars.map((_,j)=>data.stars[j]===true);
                record.score=valid(data.score,maxScore(contracts[i]));
                record.fastest=valid(data.fastest,contracts[i].limit*HZ);
            }
            this.night=saved.night===true;
            this.shift=valid(saved.shift,this.unlocked);
            this.stop=readStop(saved.stop);
            for(const key of Object.keys(this.relay)) {
                this.relay[key]=valid(saved.relay?.[key],Number.MAX_SAFE_INTEGER);
            }
        } catch {
            this.store=null;
            this.message='無法讀取本機紀錄，這次進度只留在分頁中。';
        }
    }
    get unlocked() {
        const first=this.shifts.findIndex(record=>!record.stars[0]);
        return first<0?this.shifts.length-1:first;
    }
    get earned() { return this.shifts.reduce((sum,r)=>sum+r.stars.filter(Boolean).length,0); }
    select(id,night=false) {
        if(!Number.isInteger(id) || !(night?contracts:routes)[id] || (night && id>this.unlocked))return false;
        this.night=night;
        if(night)this.shift=id;
        else this.selected=id;
        this.save();
        return true;
    }
    finish(train) {
        if(train.state!=='done' || train.practice || train.trial)return;
        if(train.relay) {
            const totals=train.totals;
            this.stop=train.passed?totals:null;
            for(const key of Object.keys(this.relay))this.relay[key]=Math.max(this.relay[key],totals[key]);
            this.save();
            return;
        }
        const record=(train.night?this.shifts:this.records)[train.id];
        if(train.night) {
            if(!train.passed || train.id>this.unlocked)return;
            const {stars}=assess(train);
            record.stars=record.stars.map((earned,i)=>earned || stars[i]);
            const ticks=Math.round(train.sentAt*HZ);
            if(!record.fastest || ticks<record.fastest)record.fastest=ticks;
        } else {
            record.stars=Math.max(record.stars,train.medals);
        }
        record.score=Math.max(record.score,train.score);
        this.save();
    }
    clearStop() {
        if(!this.stop)return;
        this.stop=null;
        this.save();
    }
    save() {
        if(!this.store)return;
        try {
            const {records,selected,shifts,shift,night,relay,stop}=this;
            this.store.setItem(KEY,JSON.stringify({version:1,records,selected,shifts,shift,night,relay,stop}));
        } catch {
            this.message='無法儲存紀錄，這次進度只留在分頁中。';
        }
    }
}
