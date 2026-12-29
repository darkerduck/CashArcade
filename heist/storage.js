import { levels } from './levels.js';
import { HZ, LIMIT, Session } from './engine.js';
import { pack, unpack } from './timeline.js';

export const KEY='casharcade-heist-v1';
const VERSION=1;
export const starsOf=mask=>(mask&1)+((mask>>1)&1)+((mask>>2)&1);
const clean=()=>({stars:0, fastest:null, fewest:null});
const valid=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max;

export function earned(take) {
    if (!take.won || take.alarm || take.trial || take.edit>=0) return 0;
    const {level,events,tapes,tick}=take;
    const special={
        unseen:!take.last('seen'),breaks:events.filter(e=>e.type==='hidden'&&!e.who).length>=2,
        once:events.filter(e=>e.type==='pull').length===level.devices?.filter(l=>l.lever).length,
        steady:!events.some(e=>e.type==='close' && level.devices?.[e.link]?.relay),
        erase:!!take.last('erase'),duo:tapes.length<=2, clean:!take.last('blocked',0),
    };
    const goal=level.challenge ? special[level.challenge] : level.id===2 ? events.some(e=>e.type==='on' && e.who===1 && e.tick<=HZ) :
        level.id===3 ? events.filter(e=>e.type==='pull' && e.who===1).length===1 :
        level.id===4 ? tapes.length<=1 : !take.last('blocked',0);
    return 1 | (goal?2:0) | (tick<=level.target*HZ?4:0);
}

// Progress does not depend on successful decoding of the larger recordings.
export class Campaign {
    constructor(store) {
        this.progress=levels.map(clean);
        this.drafts={};
        this.films={};
        this.current=1;
        this.notice='';
        this.committed=new WeakMap();
        try {
            this.store=store ?? globalThis.localStorage;
            const data=JSON.parse(this.store.getItem(KEY)||'null');
            if (!data) return;
            if (data.version!==VERSION) {
                this.store=null;
                this.notice='存檔版本不相容。保留原檔，本次進度只留在分頁中。';
                return;
            }
            for (const level of levels) {
                const {id,maxEchoes}=level;
                const item=data.progress?.[id-1];
                if (id>this.unlocked) break;
                if (valid(item?.stars,7) && (item.stars&1)) {
                    this.progress[id-1]={
                        stars:item.stars,fastest:valid(item.fastest,LIMIT)?item.fastest:null,
                        fewest:valid(item.fewest,maxEchoes) || (item.fewest===0 && level.devices) ? item.fewest:null,
                    };
                    if (data.films?.[id] && unpack(level,data.films[id],true)) this.films[id]=data.films[id];
                }
                if (data.drafts?.[id] && unpack(level,data.drafts[id])) this.drafts[id]=data.drafts[id];
                if ((data.drafts?.[id]&&!this.drafts[id]) || (data.films?.[id]&&!this.films[id])) {
                    this.notice='部分錄影已不適用，星星和解鎖進度已保留。';
                }
            }
            if (valid(data.current,this.unlocked)) this.current=data.current;
        } catch {
            this.store=null;
            this.notice='無法讀取本機存檔，本次進度只留在分頁中。';
        }
    }
    get unlocked() {
        const first=this.progress.findIndex(p=>!(p.stars&1));
        return first<0 ? levels.length : first+1;
    }
    get total() { return this.progress.reduce((sum,p)=>sum+starsOf(p.stars),0); }
    session(id=this.current) {
        if (!valid(id,this.unlocked)) return null;
        const level=levels[id-1];
        const session=new Session(level,unpack(level,this.drafts[id]) ?? []);
        if (id!==this.current) { this.current=id; this.persist(); }
        return session;
    }
    film(id=this.current) {
        return levels[id-1] && unpack(levels[id-1],this.films[id],true);
    }
    checkpoint(session) {
        const {id}=session.level;
        if (session.editing || session.review || id!==this.current) return;
        if (session.saved) this.drafts[id]=pack(session.level,session.tapes);
        else delete this.drafts[id];
        this.persist();
    }
    finish(session) {
        const {take,level,mode}=session;
        if (level.id!==this.current || mode!=='won' || session.review || session.editing || !earned(take)) return 0;
        if (this.committed.has(take)) return this.committed.get(take);
        const item=this.progress[level.id-1];
        const added=earned(take)&~item.stars;
        item.stars|=added;
        item.fastest=Math.min(item.fastest??LIMIT,take.tick);
        item.fewest=Math.min(item.fewest??level.maxEchoes,take.tapes.length);
        this.films[level.id]=pack(level,take.tapes,take);
        this.committed.set(take,added);
        this.checkpoint(session);
        return added;
    }
    persist() {
        if (!this.store) return;
        const core={version:VERSION,current:this.current,progress:this.progress};
        const options=[
            [{...core,drafts:this.drafts,films:this.films},''],
            [{...core,drafts:this.drafts},'空間不足，成功回放只留在本分頁。'],
            [core,'空間不足，只保存星星、紀錄與解鎖進度。'],
        ];
        for (const [candidate,notice] of options) {
            try {
                this.store.setItem(KEY,JSON.stringify(candidate));
                this.notice=notice;
                return;
            } catch { /* Retry without optional recordings. */ }
        }
        this.notice='儲存空間不足或寫入受限，本次進度只留在分頁中。';
    }
}
