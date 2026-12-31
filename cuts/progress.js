import {sites} from './sites.js';
export const KEY='casharcade-cuts-v1';
export const validId=id=>Number.isInteger(id)&&id>=0&&id<sites.length;
function available(data,id){return validId(id)&&(id===0||data.stars[id-1]>0);}
function valid(data){
    if(data?.version!==1||!Array.isArray(data.stars)||data.stars.length!==sites.length||!available(data,data.current))return false;
    return data.stars.every((s,i)=>Number.isInteger(s)&&s>=0&&s<=3&&(!s||available(data,i)));
}
export class Progress{
    constructor(store){
        this.warning='';
        this.data={version:1,current:0,stars:sites.map(()=>0)};
        try{
            this.store=store??globalThis.localStorage;
            const raw=this.store.getItem(KEY);
            if(raw===null)return;
            const saved=JSON.parse(raw);
            if(!valid(saved))throw Error('Invalid score');
            this.data=saved;
        }catch{
            this.warning='無法讀取進度，已保留原檔。新紀錄暫存於此分頁。';
        }
    }
    get total(){return this.data.stars.reduce((a,b)=>a+b,0);}
    get current(){return this.data.current;}
    available(id){return available(this.data,id);}
    select(id){
        if(!this.available(id))return false;
        this.data.current=id;this.save();return true;
    }
    complete(run){
        const {spec,result}=run;
        if(run.phase!=='end'||!result?.won||!this.available(spec.id)||sites[spec.id]!==spec)return false;
        this.data.stars[spec.id]=Math.max(this.data.stars[spec.id],result.stars);
        this.data.current=Math.min(sites.length-1,spec.id+1);
        this.save();return true;
    }
    save(){
        if(this.warning)return;
        try{this.store.setItem(KEY,JSON.stringify(this.data));}
        catch{this.warning='無法寫入進度，新紀錄暫存於此分頁。';}
    }
}
