import {valid} from './kiln.js';
import {orders,assess} from './orders.js';
export const KEY='casharcade-glass-v1',CAP=48;
const index=n=>Number.isInteger(n)&&n>=0&&n<orders.length;
const clone=g=>structuredClone(g);
const open=(data,n)=>index(n)&&(!n||data.stars[n-1]>0);
const title=s=>String(s).trim().slice(0,24);
function validData(d){
    if(d?.version!==1||!Array.isArray(d.stars)||d.stars.length!==orders.length||
        !d.stars.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=3&&(!v||open(d,i))))return false;
    if(!Array.isArray(d.gallery)||d.gallery.length>CAP||!d.drafts)return false;
    for(const mode of ['order','free']){
        const item=d.drafts[mode];
        if(item===null)continue;
        if(!valid(item?.glass)||item.glass.phase==='done')return false;
        if(item.before&&(!valid(item.before)||item.before.phase!=='work'||
            item.before.form!==item.glass.form||item.glass.phase!=='cool'))return false;
        if(mode==='free'?item.id!==null:!open(d,item.id)||orders[item.id].form!==item.glass.form)return false;
    }
    return d.gallery.every(p=>valid(p?.glass)&&p.glass.phase==='done'&&typeof p.name==='string'&&
        !!p.name&&title(p.name)===p.name&&(p.id===null||open(d,p.id))&&
        Number.isFinite(p.yaw)&&Math.abs(p.yaw)<=7&&Number.isFinite(p.tilt)&&Math.abs(p.tilt)<=.7);
}
export class Archive{
    constructor(storage){
        this.data={version:1,stars:orders.map(()=>0),drafts:{order:null,free:null},gallery:[]};
        this.warning='';
        try{
            this.store=storage??globalThis.localStorage;
            const raw=this.store.getItem(KEY);
            if(raw!==null){
                const d=JSON.parse(raw);
                if(!validData(d))throw new Error('Invalid glass archive');
                this.data=d;
            }
        }catch{this.warning='無法讀取存檔，原檔已保留。本次只在分頁內保存。';}
    }
    save(){
        if(this.warning)return;
        try{this.store.setItem(KEY,JSON.stringify(this.data));}
        catch{this.warning='無法寫入存檔，本次只在分頁內保存。請先下載作品。';}
    }
    unlocked(id){return open(this.data,id);}
    get next(){const i=this.data.stars.indexOf(0);return i<0?orders.length-1:i;}
    get total(){return this.data.stars.reduce((a,b)=>a+b,0);}
    draft(id,g,before=null){
        if(!valid(g)||g.phase==='done'||(id!==null&&(!this.unlocked(id)||orders[id].form!==g.form)))return;
        const item={id,glass:clone(g)};
        if(g.phase==='cool'&&before?.phase==='work'&&before.form===g.form&&valid(before))item.before=clone(before);
        this.data.drafts[id===null?'free':'order']=item;this.save();
    }
    complete(id,g){
        if(!valid(g)||g.phase!=='done')return false;
        if(id!==null){
            if(!this.unlocked(id))return false;
            const stars=assess(g,orders[id]).stars;
            if(!stars)return false;
            this.data.stars[id]=Math.max(stars,this.data.stars[id]);
        }
        const key=id===null?'free':'order';
        if(this.data.drafts[key]?.id===id)this.data.drafts[key]=null;
        this.save();return true;
    }
    add(g,id,name,view){
        if(!valid(g)||g.phase!=='done'||!title(name)||this.data.gallery.length>=CAP)return false;
        const p={glass:clone(g),id,name:title(name),yaw:view.yaw,tilt:view.tilt};
        this.data.gallery.unshift(p);this.save();return true;
    }
    rename(i,name,view){
        const item=this.data.gallery[i];
        if(!item||!title(name))return false;
        Object.assign(item,{name:title(name),yaw:view.yaw,tilt:view.tilt});
        this.save();return true;
    }
    swap(i,j){
        const list=this.data.gallery;
        if(!list[i]||!list[j])return;
        [list[i],list[j]]=[list[j],list[i]];this.save();
    }
    remove(i){
        if(!this.data.gallery[i])return;
        this.data.gallery.splice(i,1);this.save();
    }
}
