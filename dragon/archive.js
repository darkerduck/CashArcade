import {modes,outcome,ladder,snapshot,restore} from './engine.js';
import {stages} from './deals.js';
export const KEY='casharcade-dragon-v1';
const blank=()=>({version:1,stars:stages.map(()=>0),runs:{},cups:0,champions:0,best:0,duo:[0,0,0]});
const open=(d,id)=>Number.isInteger(id)&&id>=0&&id<stages.length&&(id===0||d.stars[id-1]>0);
const nat=n=>Number.isSafeInteger(n)&&n>=0;
function valid(d){
    if(d?.version!==1||!Array.isArray(d.stars)||d.stars.length!==stages.length||
       !d.stars.every((n,i)=>nat(n)&&n<=3&&(!n||open(d,i))))return false;
    if(!Array.isArray(d.duo)||d.duo.length!==3||![...d.duo,d.best,d.champions,d.cups].every(nat)||
       d.champions>d.cups||d.best>9||!d.runs||typeof d.runs!=='object'||Array.isArray(d.runs))return false;
    return Object.entries(d.runs).every(([mode,run])=>{
        if(!modes.includes(mode)||run.mode!==mode)return false;
        const g=restore(run);
        return (mode!=='story'||open(d,g.id))&&(!finished(g));
    });
}
export const finished=g=>g.phase==='end'&&(g.mode!=='cup'||g.results.length===2);
export class Archive{
    constructor(store){
        this.data=blank();
        this.warning='';
        try{
            this.store=store??globalThis.localStorage;
            const raw=this.store.getItem(KEY);
            if(raw!==null){
                const d=JSON.parse(raw);
                if(!valid(d))throw Error('Invalid save');
                this.data=d;
            }
        }catch{
            this.warning='無法讀取進度，已保留原檔。新進度暫存於本分頁。';
        }
    }
    save(){
        if(this.warning)return;
        try{this.store.setItem(KEY,JSON.stringify(this.data));}
        catch{this.warning='無法寫入進度，新進度暫存於本分頁。';}
    }
    open(id){return open(this.data,id);}
    get total(){return this.data.stars.reduce((a,b)=>a+b,0);}
    get next(){const i=this.data.stars.indexOf(0);return i===-1?stages.length-1:i;}
    load(mode){return this.data.runs[mode]?restore(this.data.runs[mode]):null;}
    record(g){
        const {mode,id}=g,d=this.data;
        if(mode==='story'&&!this.open(id))return;
        if(!finished(g))d.runs[mode]=snapshot(g);
        else{
            if(!d.runs[mode])return;
            const {margin,stars}=outcome(g);
            if(mode==='story')d.stars[id]=Math.max(stars,d.stars[id]);
            if(mode==='cup'){
                const row=ladder(g).find(r=>r.i===0);
                d.cups++;
                if(row.rank===1)d.champions++;
                d.best=Math.max(d.best,row.points);
            }
            if(mode==='duo')d.duo[margin>0?0:margin<0?1:2]++;
            delete d.runs[mode];
        }
        this.save();
    }
}
