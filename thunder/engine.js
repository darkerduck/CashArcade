import {missions} from './cities.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
export const LEAD=1.65;

// Frame, scoring and export all use the same normalized image coordinates.
// Only the most central illuminated mark is recorded on each exposure.
export function storm(mission,time){
    const {period,lit,rank,subject}=mission;
    const strike=time<LEAD?-1:Math.floor((time-LEAD)/period+1e-9);
    const elapsed=Math.max(0,time-LEAD-period*strike);
    const bright=strike>=0 && elapsed<lit-1e-9;
    const next=bright?strike:strike+1;
    const target=rank===0?null:subject.sequence[next%subject.sequence.length];
    const phase=bright?clamp(elapsed/lit,0,1):0;
    const intensity=bright ? .48+.52*Math.sin(phase*Math.PI) : 0;
    return {strike,bright,phase,intensity,target,
        left:bright?lit-elapsed:Math.max(0,LEAD+next*period-time)};
}
export function framing(mission,aim,index){
    const [,x,y]=mission.marks[index];
    return Math.max(Math.abs(x-aim.x)/mission.rx,Math.abs(y-aim.y)/mission.ry);
}
export function exposure(mission,aim,light){
    let hit=-1,dist=Infinity;
    if(light.bright)mission.marks.forEach((_,i)=>{
        if(light.target!==null&&light.target!==i)return;
        const d=framing(mission,aim,i);
        if(d<=1 && d<dist){dist=d;hit=i;}
    });
    return {x:aim.x,y:aim.y,hit,focus:hit<0?0:Math.round(100-55*dist),
        light:Math.round(light.intensity*100),target:light.bright?light.target:null};
}
export function evaluate(mission,shots){
    const count=mission.marks.length;
    const best=mission.marks.map(()=>null);
    for(const shot of shots){
        if(shot.hit<0)continue;
        const last=best[shot.hit];
        if(!last||shot.light+shot.focus>last.light+last.focus)best[shot.hit]=shot;
    }
    const kept=best.filter(Boolean),found=kept.length;
    const limit=count+2,burnt=shots.length>=limit;
    const complete=found===count&&!burnt;
    const average=key=>Math.round(kept.reduce((sum,s)=>sum+s[key],0)/(found||1));
    const focus=average('focus'),light=average('light');
    const waste=shots.length-found;
    const score=burnt?0:Math.max(0,Math.round((50+.25*(focus+light))*found/count-8*waste));
    const stars=complete?(score>=90&&!waste?3:score>=75?2:1):0;
    return {best,found,focus,light,score,stars,complete,limit,burnt,waste,
        fog:burnt?1:Math.min(.78,Math.max(0,shots.length-count)*.27+waste*.10)};
}

export class Camera{
    constructor(id=0){
        this.mission=missions[id];
        if(!this.mission)throw new RangeError('Unknown mission');
        this.time=0;
        this.shots=[];
        this.aim={x:50,y:40};
        this.state='running';
        this.lastStrike=-1;
        this.lastShot=-Infinity;
        this.result=evaluate(this.mission,this.shots);
    }
    get sky(){return storm(this.mission,this.time);}
    get locked(){return this.mission.rank===2&&this.sky.bright;}
    get ready(){
        return this.state==='running' && this.time-this.lastShot>=.38 &&
            !(this.sky.bright && this.lastStrike===this.sky.strike);
    }
    tick(seconds){
        if(this.state==='running'&&Number.isFinite(seconds)&&seconds>0)this.time+=seconds;
    }
    point(x,y){
        if(this.state!=='running'||this.locked||!Number.isFinite(x)||!Number.isFinite(y))return false;
        this.aim={x:clamp(x,0,100),y:clamp(y,0,100)};
        return true;
    }
    pause(){if(this.state==='running')this.state='paused';}
    resume(){if(this.state==='paused')this.state='running';}
    shoot(){
        if(!this.ready)return null;
        const sky=this.sky;
        const shot=exposure(this.mission,this.aim,sky);
        this.lastShot=this.time;
        if(sky.bright)this.lastStrike=sky.strike;
        this.shots.push(shot);
        const duplicate=!!this.result.best[shot.hit];
        this.result=evaluate(this.mission,this.shots);
        if(this.result.burnt)this.develop();
        return {shot,duplicate};
    }
    develop(){
        if(this.state!=='running'||!this.shots.length)return false;
        this.state='developed';
        return true;
    }
}
