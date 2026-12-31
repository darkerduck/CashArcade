import {reefs,BAY_SIZE} from './reefs.js';

export const SAVE_KEY='casharcade-tidekeeper-v1';
const empty=()=>({version:1,level:0,stars:reefs.map(()=>0)});
// The original two bays stay open. The first sea fan reef starts the campaign.
const firstNew=BAY_SIZE*2;
function frontier(stars){
    const next=stars.findIndex((score,id)=>id>=firstNew && score===0);
    return next<0?reefs.length-1:next;
}
function valid(save){
    if(save?.version!==1 || !Array.isArray(save.stars))return false;
    const {stars,level}=save;
    if(![BAY_SIZE,firstNew,reefs.length].includes(stars.length)
        || !stars.every(x=>Number.isInteger(x)&&x>=0&&x<=3)
        || !Number.isInteger(level) || level<0 || level>=stars.length)return false;
    const last=frontier(stars);
    return level<=last && !stars.slice(last+1).some(Boolean);
}
export class Journal {
    constructor(storage) {
        this.data=empty();
        this.message='';
        try {
            this.store=storage??globalThis.localStorage;
            const value=this.store.getItem(SAVE_KEY);
            if(value===null)return;
            const save=JSON.parse(value);
            if(!valid(save)){
                this.message='存檔格式無法讀取，已保留原檔。這次進度只存於本頁。';
                return;
            }
            // Extend a validated six- or twelve-level save. Keep unknown formats intact.
            this.data.level=save.level;
            this.data.stars.splice(0,save.stars.length,...save.stars);
        } catch {
            this.message='無法讀取紀錄，這次進度只存於本頁。';
        }
    }
    get total(){return this.data.stars.reduce((a,b)=>a+b,0);}
    get cleared(){return this.data.stars.filter(Boolean).length;}
    get unlocked(){return frontier(this.data.stars);}
    available(level){return Number.isInteger(level)&&level>=0&&level<=this.unlocked;}
    record(level,stars=0) {
        if(!this.available(level)||!Number.isInteger(stars)||stars<0||stars>3)return;
        this.data.level=level;
        this.data.stars[level]=Math.max(this.data.stars[level],stars);
        if(this.message)return;
        try {this.store.setItem(SAVE_KEY,JSON.stringify(this.data));}
        catch {this.message='無法儲存，這次進度只存於本頁。';}
    }
}
