import {missions,cities} from './cities.js';
import {evaluate,exposure} from './engine.js';

export const KEY='casharcade-thunder-v1';
export const CAPACITY=36;
const fresh=()=>({version:1,current:0,records:missions.map(()=>null),album:[],next:1});
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function validShot(m,s){
    if(!s || !Number.isFinite(s.x)||!Number.isFinite(s.y)||s.x<0||s.x>100||s.y<0||s.y>100)return false;
    if(s.light!==0&&!int(s.light,48,100))return false;
    if(!s.light || m.rank===0){
        if(s.target!==null)return false;
    }else if(!int(s.target,0,m.marks.length-1))return false;
    const real=exposure(m,s,{bright:!!s.light,intensity:s.light/100,target:s.target});
    return real.hit===s.hit && real.focus===s.focus;
}
function validPrint(id,shots){
    const m=missions[id];
    return !!m && Array.isArray(shots) && shots.length>=m.marks.length && shots.length<=m.marks.length+1 &&
        shots.every(s=>validShot(m,s)) && evaluate(m,shots).complete;
}
function available(data,id){
    return int(id,0,missions.length-1) && (id%3===0 || !!data.records[id-1]);
}
function valid(data){
    if(data?.version!==1 || !Array.isArray(data.records) || data.records.length!==missions.length ||
        !Array.isArray(data.album) || data.album.length>CAPACITY || !int(data.next,1,Number.MAX_SAFE_INTEGER-1))return false;
    if(!available(data,data.current) || !data.records.every((r,id)=>r===null || (available(data,id)&&validPrint(id,r))))return false;
    const ids=new Set();
    for(const p of data.album){
        if(!p || !int(p.uid,1,data.next-1) || ids.has(p.uid) || !int(p.id,0,missions.length-1) || !data.records[p.id] ||
            !int(p.rating,0,5) || !validPrint(p.id,p.shots))return false;
        ids.add(p.uid);
    }
    return true;
}
const copy=shots=>shots.map(s=>({...s}));

export class Archive{
    constructor(storage){
        this.data=fresh();this.warning='';
        try{
            this.store=storage??globalThis.localStorage;
            const raw=this.store.getItem(KEY);
            if(raw===null)return;
            const saved=JSON.parse(raw);
            if(!valid(saved))throw new Error('Unsupported archive');
            this.data=saved;
        }catch{
            this.warning='無法讀取存檔，原有資料會保留。本次進度只留在這個分頁。';
        }
    }
    save(){
        if(this.warning)return;
        try{this.store.setItem(KEY,JSON.stringify(this.data));}
        catch{this.warning='無法寫入存檔。本次進度只留在這個分頁，請下載想保留的照片。';}
    }
    available(id){return available(this.data,id);}
    select(id){
        if(!this.available(id))return false;
        this.data.current=id;this.save();return true;
    }
    best(id){
        const shots=this.data.records[id];
        return shots?evaluate(missions[id],shots):null;
    }
    get stars(){return missions.reduce((sum,m)=>sum+(this.best(m.id)?.stars??0),0);}
    get discovered(){return cities.filter((_,i)=>this.data.records[i*3]).length;}
    record(camera){
        const {id}=camera.mission;
        if(camera.state!=='developed'||!this.available(id)||!validPrint(id,camera.shots))return false;
        const prior=this.best(id),now=evaluate(missions[id],camera.shots);
        if(prior && (prior.stars>now.stars || (prior.stars===now.stars && prior.score>=now.score)))return false;
        this.data.records[id]=copy(camera.shots);this.save();return true;
    }
    find(id,shots){
        return this.data.album.find(p=>p.id===id && JSON.stringify(p.shots)===JSON.stringify(shots));
    }
    collect(id,shots){
        if(!this.data.records[id]||!validPrint(id,shots))return null;
        const existing=this.find(id,shots);
        if(existing)return existing;
        if(this.data.album.length>=CAPACITY)return null;
        const print={uid:this.data.next++,id,shots:copy(shots),rating:0};
        this.data.album.unshift(print);this.save();return print;
    }
    rate(uid,rating){
        const p=this.data.album.find(entry=>entry.uid===uid);
        if(!p||!int(rating,0,5))return false;
        p.rating=rating;this.save();return true;
    }
    remove(uid){
        const index=this.data.album.findIndex(p=>p.uid===uid);
        if(index<0)return false;
        this.data.album.splice(index,1);this.save();return true;
    }
}
