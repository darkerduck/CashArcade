import { LIMIT, eventText } from './engine.js';
import { intervals } from './timeline.js';

const $=id=>document.getElementById(id);
const marked=new Set(['blocked','miss','beam','cross','pull','release','watch','exit','caught','laser','seen','hidden','bell','handoff','latch','erase','delay','cancelDelay','exitLocked']);
const percent=tick=>tick/LIMIT*100+'%';
const labels=['echo-button','echo-button2','echo-button3','echo-button4'];
const lanes=['echo-lane','echo-lane2','echo-lane3','echo-lane4'];
let prior, length, displayed, stored;
function mark(parent,source,who) {
    for (const e of source.events) {
        const activated=e.type==='open' && source.links[e.link]?.delay;
        if ((e.who!==who && !(e.type==='handoff' && e.from===who)) || !(marked.has(e.type)||activated)) continue;
        const mark=document.createElement('i');
        mark.className=e.type;
        mark.title=eventText(source.level,e);
        mark.style.left='min(calc(100% - 3px),'+percent(e.tick)+')';
        parent.append(mark);
    }
}

export function tracks(game,team) {
    const r=game.review, frame=game.frame;
    const source=r?.source ?? game.take;
    const ready=game.mode==='ready';
    $('live-fill').style.width=percent(frame.trial ? 0 : frame.tick);
    $('cursor').style.left=percent(frame.tick);
    $('timeline').classList.toggle('reviewing',!!r);
    $('timeline').classList.toggle('pair',game.level.maxEchoes>=2);
    $('timeline').classList.toggle('triple',game.level.maxEchoes>=3);
    $('timeline').classList.toggle('quartet',game.level.maxEchoes===4);
    $('track-name').textContent=frame.trial?'試跑':game.editing && !r?'新錄':'本體';
    for (let i=0;i<labels.length;i++) {
        const button=$(labels[i]), lane=$(lanes[i]);
        lane.hidden=button.hidden=i>=game.level.maxEchoes;
        button.disabled=!!r || !ready || game.editing || !game.records[i];
        button.title=button.disabled ? '分身 '+(i+1) : '查看分身事件或重錄';
        button.classList.toggle('chosen',!r && game.editIndex===i);
        lane.classList.toggle('ghost',frame.edit>=0 && i>frame.edit && !!frame.previews[i-frame.edit-1]);
    }
    // A live lane shows the scheduled input simulated with today's doors.
    // A film instead owns its own events, including the previous winning team.
    const film=r ? source : team;
    if (film!==displayed || stored!==game.records.length || prior!==source) {
        displayed=film;
        stored=game.records.length;
        for(let i=0;i<labels.length;i++) {
            const lane=$(lanes[i]);
            lane.replaceChildren();
            const present=!!film?.tapes[i];
            lane.classList.toggle('empty',!present);
            lane.classList.toggle('filled',present);
            if (!present) continue;
            for(const [start,end] of intervals(film,i+1)) {
                const span=document.createElement('div');
                span.style.left=percent(start);
                span.style.width=percent(end-start);
                lane.append(span);
            }
            mark(lane,film,i+1);
        }
    }
    if (prior!==source || length!==source.events.length) {
        prior=source;
        length=source.events.length;
        $('events').replaceChildren();
        mark($('events'),source,0);
    }
}
