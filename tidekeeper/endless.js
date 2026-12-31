import {Tide} from './engine.js';
import {makeWave} from './waves.js';

export const RESCUE_KEY='casharcade-tidekeeper-endless-v1';
export const LIVES=3;
function fresh(seed){
    return {seed,wave:1,lives:LIVES,saved:0,streak:0};
}
const empty=()=>({version:1,active:null,best:{saved:0,waves:0,streak:0}});
const count=n=>Number.isSafeInteger(n) && n>=0;
function valid(data){
    if(data?.version!==1 || !data.best)return false;
    const {best,active}=data;
    if(![best.waves,best.saved,best.streak].every(count) || best.streak>best.waves
        ||best.saved<2*best.waves || best.saved>12*best.waves)return false;
    if(active===null)return true;
    return !!active && [active.seed,active.wave,active.lives,active.saved,active.streak].every(count)
        && active.seed<=0xffffffff && active.lives>=1 && active.lives<=LIVES
        && active.wave>=1 && active.wave<=best.waves+1
        && active.saved>=2*(active.wave-1) && active.saved<=12*(active.wave-1) && active.saved<=best.saved
        && active.streak<active.wave && active.streak<=best.streak;
}

// The only durable boundary is the start of a wave. A result is committed
// once, before showing its dialog. A retry never advances the random stream.
export class Rescue {
    constructor(storage){
        this.data=empty();
        this.message='';
        this.round=null;
        try{
            this.store=storage??globalThis.localStorage;
            const raw=this.store.getItem(RESCUE_KEY);
            if(raw===null)return;
            const data=JSON.parse(raw);
            if(!valid(data)){
                this.message='無盡紀錄格式無法讀取，原檔已保留。這次進度只存於本頁。';
                return;
            }
            this.data=data;
        }catch{
            this.message='無法讀取無盡紀錄，這次進度只存於本頁。';
        }
    }
    get active(){return this.data.active;}
    get best(){return this.data.best;}
    save(){
        if(this.message)return;
        try{this.store.setItem(RESCUE_KEY,JSON.stringify(this.data));}
        catch{this.message='無法儲存無盡紀錄，這次進度只存於本頁。';}
    }
    start(seed=Math.floor(Math.random()*4294967296)){
        this.data.active=fresh(seed>>>0);
        this.save();
        return this.resume();
    }
    resume(){
        if(!this.active)return null;
        const run={...this.active};
        const wave=makeWave(run.seed,run.wave);
        const game=new Tide(-1,wave.reef);
        this.round={run,wave,game,result:null};
        return this.round;
    }
    finish(game){
        const round=this.round;
        if(!round || game!==round.game || !game.done || round.result)return false;
        const {run}=round,won=game.state==='won';
        const score={...run};
        if(won){
            score.wave++;
            score.saved+=game.saved;
            score.streak++;
        }else{
            score.lives--;
            score.streak=0;
        }
        const record=score.saved>this.best.saved;
        this.best.saved=Math.max(this.best.saved,score.saved);
        this.best.waves=Math.max(this.best.waves,score.wave-1);
        this.best.streak=Math.max(this.best.streak,score.streak);
        this.data.active=score.lives?score:null;
        round.result={...score,record,won};
        this.save();
        return true;
    }
}
