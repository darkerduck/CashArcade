import {levels} from './chapters.js';
import {glyphs} from './glyphs.js';
import {moves,grade} from './engine.js';

export const KEY='casharcade-glyphshift-v1';
const blank=()=>({version:1,current:0,stars:levels.map(()=>0),seals:[],seen:'',draft:[]});
const validIndex=id=>Number.isInteger(id)&&id>=0&&id<levels.length;
function open(data,id){return validIndex(id)&&(id===0||data.stars[id-1]>0);}
function valid(data){
    if(data?.version!==1||!Array.isArray(data.stars)||data.stars.length!==levels.length||
        !open(data,data.current)||!data.stars.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=3&&(!n||open(data,i))))return false;
    if(typeof data.seen!=='string'||[...data.seen].some(c=>!Object.hasOwn(glyphs,c))||
        !Array.isArray(data.seals)||!data.seals.every(id=>validIndex(id)&&levels[id].secret&&data.stars[id])||
        new Set(data.seals).size!==data.seals.length||new Set(data.seen).size!==data.seen.length)return false;
    if(!Array.isArray(data.draft))return false;
    const page=levels[data.current],legal=new Map();
    return data.draft.every((state,i)=>{
        if(i===0)return state===page.start;
        const prev=data.draft[i-1];
        if(!legal.has(prev))legal.set(prev,new Set([...moves(page,prev)].map(m=>m.next)));
        return legal.get(prev).has(state);
    });
}
export class Archive{
    constructor(store){
        this.data=blank();
        this.warning='';
        try{
            this.store=store??globalThis.localStorage;
            const raw=this.store.getItem(KEY);
            if(raw!==null){
                const data=JSON.parse(raw);
                if(!valid(data))throw Error('Invalid progress');
                this.data=data;
            }
        }catch{
            this.warning='讀取進度失敗，已保留原檔。新進度暫存於本分頁。';
        }
    }
    save(){
        if(this.warning)return;
        try{this.store.setItem(KEY,JSON.stringify(this.data));}
        catch{this.warning='無法寫入存檔，新進度暫存於本分頁。';}
    }
    get total(){return this.data.stars.reduce((a,b)=>a+b,0);}
    unlocked(id){return open(this.data,id);}
    record(scroll){
        const {level,state,history}=scroll;
        if(levels[level.id]!==level||!this.unlocked(level.id))return;
        const d=this.data;
        d.current=level.id;
        d.draft=history.slice();
        const fresh=[...new Set([...state].filter(w=>!d.seen.includes(w)))].join('');
        d.seen+=fresh;
        this.save();
        return fresh;
    }
    finish(scroll){
        const {level,history}=scroll,id=level.id;
        if(levels[id]!==level||!this.unlocked(id))return;
        const result=grade(level,history);
        if(!result.won)return;
        const d=this.data;
        d.stars[id]=Math.max(d.stars[id],result.stars);
        if(result.secret&&!d.seals.includes(id))d.seals.push(id);
        d.current=Math.min(levels.length-1,id+1);
        d.draft=[];
        this.save();
        return result;
    }
}
