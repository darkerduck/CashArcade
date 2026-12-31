import {reefs, species} from './reefs.js';

export const HZ=60;
export const REEF_POSITION=.62;
export const URCHIN_REACH=.62;
const SHELL_GAP=50;
const speed={jelly:78, turtle:85, fish:92, horse:82};
const key=(a,b)=>a+'-'+b;
const sign=kind=>kind==='turtle'?-1:1;

// Sample a smooth channel once. Travel, previews and particles use the same
// arc length instead of moving faster through the middle of a steep bend.
function channel(from,to,nodes) {
    const a=nodes[from], b=nodes[to], dx=b.x-a.x, dy=b.y-a.y;
    const bend=(from.charCodeAt(0)%2?1:-1)*Math.min(32, Math.abs(dx)*.1);
    const points=[];
    let length=0;
    for(let i=0;i<=60;i++) {
        const t=i/60;
        const x=a.x+dx*t;
        const y=a.y+dy*t*t*(3-2*t)+bend*Math.sin(t*Math.PI);
        if(i)length+=Math.hypot(x-points[i-1].x,y-points[i-1].y);
        points.push({x,y,d:length});
    }
    function at(d) {
        let lo=0,hi=points.length-1;
        while(hi-lo>1) {
            const k=(lo+hi)>>1;
            if(points[k].d<d)lo=k;else hi=k;
        }
        const p=points[lo],q=points[hi],v=(d-p.d)/(q.d-p.d);
        return {x:p.x+(q.x-p.x)*v,y:p.y+(q.y-p.y)*v,angle:Math.atan2(q.y-p.y,q.x-p.x)};
    }
    return {from,to,length,points,at,id:key(from,to)};
}

export class Tide {
    constructor(id=0,reef=reefs[id]) {
        this.id=id;
        this.reef=reef;
        const {nodes,groups,puffer,surge,tide,shell}=this.reef;
        this.period=tide?tide.seconds*HZ:0;
        this.helpers=shell?groups.filter(g=>g.kind===shell.helper).reduce((sum,g)=>sum+g.count,0):0;
        this.gates=Object.keys(nodes).filter(k=>nodes[k].arms);
        this.channels={};
        this.out={};
        this.springs={};
        for(const [from,n] of Object.entries(nodes)) {
            if(n.arms)this.out[from]=n.out;
            for(const to of n.arms||[n.to]) {
                if(to)this.channels[key(from,to)]=channel(from,to,nodes);
            }
        }
        this.block=puffer?key(...puffer):null;
        this.hasPower=!!(this.block || this.reef.current);
        this.strong=!!surge;
        this.inflation=this.block && this.strong?1:0;
        this.agents=[];
        for(const [i,g] of groups.entries()) {
            this.springs[g.start]=g.kind;
            const edge=key(g.start,nodes[g.start].to);
            const leader=this.agents.length;
            for(let j=0;j<g.count;j++) {
                this.agents.push({
                    id:this.agents.length, group:i, kind:g.kind, edge, d:g.first-j*g.gap,
                    delay:Math.round(g.delay*HZ), path:{}, arrived:false, caught:false,
                    leader:g.kind==='fish'?leader:null,
                });
            }
        }
        this.state='ready';
        this.ticks=0;
        this.returnAt=0;
        this.moves=0;
        this.partial=0;
        this.history=[];
        this.events=[];
        this.failure=null;
        this.waiting=0;
        this.saved=0;
    }
    get time(){return this.ticks/HZ;}
    get remaining(){return (this.reef.limit||Infinity)-this.time;}
    get stars(){
        return this.state!=='won'?0:this.moves<=this.reef.par?3:this.moves<=this.reef.par+2?2:1;
    }
    get done(){return this.state==='won'||this.state==='lost';}
    get tideLeft(){return this.period?(this.period-this.ticks%this.period)/HZ:Infinity;}
    get ebb(){return !!(this.period&&Math.floor(this.ticks/this.period)%2);}
    get returnLeft(){return Math.max(0,this.returnAt-this.ticks)/HZ;}
    held(a){return a.kind==='horse' && !a.arrived && a.edge===this.reef.current && this.strong;}
    get helped(){
        return this.helpers?this.agents.filter(a=>a.kind===this.reef.shell.helper && a.arrived).length:0;
    }
    get shellOpen(){return this.helpers===this.helped;}
    // Position across the channel, in units of the length of a patrol arm.
    // Only crossing its marked line while the urchin is inside the lane hits.
    get patrol(){
        const u=this.reef.urchin;
        if(!u)return null;
        const angle=(this.ticks/HZ-u.clearAt)*Math.PI/u.halfCycle;
        const offset=Math.cos(angle);
        const blocked=Math.abs(offset)<=URCHIN_REACH;
        const phase=((angle/Math.PI)%1+1)%1;
        const start=Math.acos(URCHIN_REACH)/Math.PI;
        const boundary=blocked?1-start:phase<start?start:1+start;
        return {offset,blocked,seconds:(boundary-phase)*u.halfCycle};
    }
    flow(edge){
        if(this.reef.current)return this.reef.current===edge.id?(this.strong?1.7:.72):1;
        return this.strong?1.62:1;
    }
    arm(id){
        return this.reef.tide?.gate===id && this.ebb?1-this.out[id]:this.out[id];
    }
    get swollen(){return this.inflation>=.6;}
    get canUndo(){return this.history.length>0;}
    outlet(id,kind) {
        const n=this.reef.nodes[id];
        return n.arms[sign(kind)===1?this.arm(id):1-this.arm(id)];
    }
    direction(edge) {
        return this.springs[edge.from]?sign(this.springs[edge.from]):
            this.outlet(edge.from,'jelly')===edge.to?1:-1;
    }
    // A snapshot at each decision lets players correct the cause of a wrong
    // turn, even when they don't notice until the animal reaches the whirlpool.
    remember() {
        const {ticks,moves,strong,inflation,saved,waiting,returnAt}=this;
        this.history.push({ticks,moves,strong,inflation,saved,waiting,returnAt,out:{...this.out},
            agents:this.agents.map(a=>({...a,path:{...a.path}}))});
        if(this.history.length>64)this.history.shift();
    }
    undo() {
        if(!this.canUndo||this.state==='won')return false;
        Object.assign(this,this.history.pop());
        this.state=this.ticks?'paused':'ready';
        this.failure=null;
        this.partial=0;
        this.events=[];
        return true;
    }
    switch(id) {
        if(this.done || !(this.gates.includes(id)||(id==='power'&&this.hasPower)))return false;
        this.remember();
        if(id==='power') {
            this.strong=!this.strong;
            if(this.block && this.state==='ready')this.inflation=Number(this.strong);
        } else {
            const {link,spring}=this.reef;
            for(const gate of link?.includes(id)?link:[id])this.out[gate]=1-this.out[gate];
            if(spring?.gate===id){
                this.returnAt=this.returnAt?0:this.ticks+Math.round(spring.seconds*HZ);
            }
        }
        this.moves++;
        return true;
    }
    play() {
        if(this.state!=='ready'&&this.state!=='paused')return false;
        this.state='running';
        return true;
    }
    pause() {
        if(this.state!=='running')return false;
        this.state='paused';
        return true;
    }
    drain(){return this.events.splice(0);}
    advance(seconds) {
        if(this.state!=='running'||!(seconds>0)||!Number.isFinite(seconds))return;
        this.partial+=seconds*HZ;
        const steps=Math.floor(this.partial+1e-8);
        this.partial-=steps;
        for(let i=0;i<steps && this.state==='running';i++)this.step();
    }
    fail(reason) {
        this.failure=reason;
        this.state='lost';
        this.events.push({type:'lost'});
    }
    branch(a,id) {
        const follower=a.leader!==null && a.id!==a.leader;
        return follower?this.agents[a.leader].path[id]:this.outlet(id,a.kind);
    }
    reach(a,edge) {
        const id=edge.to,n=this.reef.nodes[id];
        if(n.arms) {
            // A school remembers each junction separately, including after
            // its leader arrives. A new setting only affects new decisions.
            const next=this.branch(a,id);
            if(!next){a.d=edge.length;return;}
            a.path[id]=next;
            a.edge=key(id,next);
            a.d-=edge.length;
            this.events.push({type:'turn',at:id,kind:a.kind,leader:a.leader===a.id});
            return;
        }
        a.d=edge.length;
        if(n.kind!==a.kind) {
            a.caught=true;
            const target=n.kind==='vortex'?'漩渦':species[n.kind].home;
            this.fail(species[a.kind].name+'被帶到'+target+'了。牠的家在'+species[a.kind].home+'。');
            return;
        }
        a.arrived=true;
        this.saved++;
        this.events.push({type:'home',at:id,kind:a.kind});
        if(this.reef.shell?.helper===a.kind && this.shellOpen)this.events.push({type:'open'});
        if(this.saved===this.agents.length){
            this.state='won';
            this.events.push({type:'won'});
        }
    }
    // Stop before the junction if the passage is full. The player can still
    // redirect animals waiting upstream. Reserve the next entry for only one
    // animal at a time so two groups cannot merge into the same spot.
    narrowPassage(queue,inlets,advance) {
        const lane=this.channels[this.block];
        const obstacle=lane.length*REEF_POSITION;
        let stop=Infinity;
        for(const a of queue.sort((a,b)=>b.d-a.d)) {
            if(this.swollen && a.d<obstacle)stop=Math.min(stop,obstacle-61);
            const next=a.d+advance(a);
            if(this.swollen && next>stop)this.waiting++;
            a.d=Math.max(a.d,Math.min(next,stop));
            stop=a.d-52;
        }
        const gap=a=>this.channels[a.edge].length-a.d;
        const spacing={};
        let reserved=this.swollen && obstacle-61-52*queue.length<55;
        for(const a of inlets.sort((a,b)=>gap(a)-gap(b))){
            const edge=this.channels[a.edge];
            const entering=this.branch(a,lane.from)===lane.to;
            let end=spacing[edge.id]??Infinity;
            if(entering){
                if(reserved)end=Math.min(end,edge.length-83);
                else end=Math.min(end,edge.length+stop);
                if(gap(a)<84)reserved=true;
            }
            const next=a.d+advance(a);
            if(this.swollen && next>end)this.waiting++;
            a.d=Math.max(a.d,Math.min(next,end));
            spacing[edge.id]=a.d-53;
            if(a.d>=edge.length)this.reach(a,edge);
        }
    }
    // A closed shell holds arrivals in order. Only the last helper frees them.
    // Evaluate it after other lanes so simultaneous arrivals resolve identically.
    shellPassage(queue,advance) {
        const shell=this.reef.shell, edge=this.channels[shell.edge];
        let stop=this.shellOpen?Infinity:edge.length*shell.position-SHELL_GAP;
        for(const a of queue.sort((a,b)=>b.d-a.d)) {
            const next=a.d+advance(a);
            if(!this.shellOpen && next>=stop)this.waiting++;
            a.d=Math.min(next,stop);
            stop=a.d-(a.kind==='fish'?42:54);
            if(a.d>=edge.length)this.reach(a,edge);
            if(this.done)return;
        }
    }
    step() {
        this.ticks++;
        const {tide,urchin,shell}=this.reef;
        if(this.returnAt===this.ticks){
            const gate=this.reef.spring.gate;
            this.returnAt=0;
            this.out[gate]=this.reef.nodes[gate].out;
            this.events.push({type:'return',at:gate});
        }
        if(tide && this.ticks%this.period===0)this.events.push({type:'tide',at:tide.gate});
        if(this.block)this.inflation=Math.max(0,Math.min(1,this.inflation+(this.strong?1/24:-1/36)));
        this.waiting=0;
        const lane=this.channels[this.block];
        const advance=a=>speed[a.kind]*this.flow(this.channels[a.edge])/HZ;
        const queue=[], inlets=[],shellQueue=[];
        for(const a of this.agents) {
            if(a.arrived || a.delay>=this.ticks || this.held(a))continue;
            const edge=this.channels[a.edge];
            if(edge.id===shell?.edge){shellQueue.push(a);continue;}
            if(edge.to===lane?.from){inlets.push(a);continue;}
            if(edge===lane && a.d<edge.length*REEF_POSITION){queue.push(a);continue;}
            const prev=a.d;
            a.d+=advance(a);
            if(edge.id===urchin?.edge){
                const cross=edge.length*urchin.position;
                if(prev<cross && a.d>=cross && this.patrol.blocked){
                    a.d=cross;a.caught=true;
                    this.fail(species[a.kind].name+'碰到了海膽。'+(this.hasPower?'調整上游的流速，讓牠在綠燈時通過虛線。':'要讓牠在綠燈時通過虛線。'));
                    return;
                }
            }
            if(a.d>=edge.length)this.reach(a,edge);
            if(this.done)return;
        }
        if(lane)this.narrowPassage(queue,inlets,advance);
        if(shellQueue.length)this.shellPassage(shellQueue,advance);
        if(!this.done && this.time>=this.reef.limit)this.fail('潮汐結束了。還有 '+(this.agents.length-this.saved)+' 隻沒到家。');
    }
}
