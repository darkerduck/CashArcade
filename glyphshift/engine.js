import {glyphs,splitWord,compose} from './glyphs.js';

// Rules describe the world at each location. More than one glyph can satisfy a rule.
// A weather glyph affects the entire scroll, including locations on its left.
const rules={
    path:['通路','地橋泊蛟','霜','池沼湘'],
    dry:['平地','地'],
    push:['推箱','波湧'],
    ferry:['渡河','泊橋蛟','霜','池沼湘'],
    guide:['引路','他伯僑侍'],
    water:['灌溉','注泠','霖淋'],
    tree:['柏樹','柏'],
    bank:['停船','泊'],
    flower:['花開','桂桐','晴昭','苞'],
    plank:['搭橋','橋'],
    rest:['歇腳','休抱林柏'],
    tie:['繫舟','錨柱持'],
    light:['破霧','晴昭相','晴昭'],
    bell:['喚醒','鈴拍蛙時笛','雷'],
    scroll:['詩卷','詩'],
    invite:['請帖','請'],
    reply:['回信','諒'],
    book:['曬書','晾','晴昭'],
    anchor:['鐵錨','錨'],
    recover:['撈寶','釣泡抽','雹'],
    beast:['越谷','豹蛟橋'],
    scholar:['書院','校'],
    protect:['護書','貓'],
    dragon:['蛟龍','蛟'],
    frog:['蛙鳴','蛙'],
    grow:['育苗','','霖淋','苗'],
    seed:['嫩苗','苗'],
    frost:['結霜','霜'],
    heart:['回憶','思'],
    rain:['降雨','霖淋'],
    chest:['寶箱','箱'],
    mist:['夢境','想'],
    toll:['船資','銅'],
    signal:['招船','招'],
    still:['水鏡','池清湘'],
    lamp:['點燈','油詩'],
    sky:['放晴','晴昭'],
    free:['隨心','*'],
};
export const tile=(level,word)=>splitWord(word,level.deep);
export const movable=(level,index,part)=>Number.isInteger(index)&&index>=0&&index<level.start.length&&
    Number.isInteger(part)&&part>=0&&part<tile(level,level.start[index]).parts.length&&
    (level.locked[index]==null||level.locked[index].includes(part));
export function shift(level,state,a,b){
    if(!Array.isArray(a)||!Array.isArray(b))return null;
    const [i,j]=a,[m,n]=b;
    if(i===m||!movable(level,i,j)||!movable(level,m,n))return null;
    const left=tile(level,state[i]),right=tile(level,state[m]);
    if(left.parts[j]===right.parts[n])return null;
    [left.parts[j],right.parts[n]]=[right.parts[n],left.parts[j]];
    const x=compose(left.shape,left.parts),y=compose(right.shape,right.parts);
    if(!x||!y||tile(level,x).shape!==left.shape||tile(level,y).shape!==right.shape)return null;
    const next=[...state];
    next[i]=x;next[m]=y;
    return next.join('');
}
export function inspect(level,state){
    const flags=level.goals.map((key,i)=>{
        const [title,accept,global,base]=rules[key],w=state[i];
        const direct=accept==='*'||accept.includes(w);
        const via=!direct&&global&&(!base||base.includes(w))&&[...state].find(c=>global.includes(c));
        return {title,pass:direct||!!via,via:via||'',word:w};
    });
    const won=flags.every(f=>f.pass);
    const secret=!!(won&&level.secret&&level.secret.test(state));
    return {flags,won,secret,first:flags.findIndex(f=>!f.pass),weather:[...state].filter(w=>'霜雷雹霖淋晴昭'.includes(w))};
}
export function describe(level,index){
    const [title,accept,global,base]=rules[level.goals[index]];
    if(accept==='*')return '此處可自由借用部件。';
    const list=ws=>[...ws].join('、');
    const direct=accept?list(accept):'';
    const via=global?(base?list(base)+' 遇上 ':'全卷有 ')+list(global):'';
    return title+'條件為'+[direct,via].filter(Boolean).join('，或')+'。';
}
export function targets(level,state,a){
    const result=[];
    for(let i=0;i<state.length;i++){
        const parts=tile(level,state[i]).parts;
        for(let j=0;j<parts.length;j++){
            const b=[i,j],next=shift(level,state,a,b);
            if(next)result.push({a,b,next});
        }
    }
    return result;
}
export function* moves(level,state){
    const seen=new Set();
    for(let i=0;i<state.length;i++)for(const j of tile(level,state[i]).parts.keys()){
        if(!movable(level,i,j))continue;
        for(const move of targets(level,state,[i,j])){
            if(move.b[0]<=i||seen.has(move.next))continue;
            seen.add(move.next);yield move;
        }
    }
}
// Search from the player's actual position, including detours and already-solved locations.
export function solve(level,state=level.start,secret=false){
    const queue=[{state,path:[]}],seen=new Set([state]);
    for(let i=0;i<queue.length;i++){
        const node=queue[i],result=inspect(level,node.state);
        if(secret?result.secret:result.won)return node.path;
        for(const {a,b,next} of moves(level,node.state)){
            if(seen.has(next))continue;
            seen.add(next);queue.push({state:next,path:[...node.path,{a,b,next}]});
        }
    }
    return null;
}
export function grade(level,history){
    const result=inspect(level,history.at(-1));
    return {...result,steps:history.length-1,stars:result.won?1+Number(history.length<=level.par+2)+Number(history.length<=level.par+1):0};
}
export class Scroll{
    constructor(level,saved=[]){
        this.level=level;this.history=[level.start];
        for(const move of saved)if(!this.swap(move.a,move.b))break;
    }
    get state(){return this.history.at(-1);}
    get result(){return grade(this.level,this.history);}
    swap(a,b){
        const next=shift(this.level,this.state,a,b);
        if(!next)return false;
        this.history.push(next);return true;
    }
    undo(){return this.history.length>1&&!!this.history.pop();}
    restart(){this.history.length=1;}
}
export function validateLevel(level){
    const {start,goals,locked}=level;
    if(![...start].every(w=>Object.hasOwn(glyphs,w))||goals.length!==start.length||!goals.every(k=>Object.hasOwn(rules,k)))throw Error('Bad level '+level.name);
    if(!Object.keys(locked).every(i=>locked[i].every(j=>movable(level,Number(i),j))))throw Error('Bad lock '+level.name);
}
