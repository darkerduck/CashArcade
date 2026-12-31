import { LIMIT, awaken, check, key, options, possible, toggle } from './engine.js';
import { stories } from './cases.js';
import { letters, rooms } from './rooms.js';
import { Records } from './records.js';
import * as score from './score.js';

const $ = id => document.getElementById(id);
const records = new Records();
const audio = globalThis.CashArcadeAudio?.create({storageKey:'casharcade-witness-sound-muted',
    toggleButton:$('sfx'), musicMix:true, outputLevel:.31});
const music = globalThis.CashArcadeMusic?.create({storagePrefix:'casharcade-witness-music',
    score, audioOutput:audio?.musicOutput, toggleButton:$('bgm'), volumeInput:$('gain'),
    volumeLabel:$('percent'), trackLabel:$('track'), fills:false});
const play = name => audio?.play('witness' + name);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const modal = $('modal'), body = $('content');
let file, book, leave, listening = false;

const num = i => String(i).padStart(2, '0');
const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const room = () => rooms[file.region];
const slot = () => file.index == null ? '隨機案件' : '案件 ' + num(file.index + 1);
const portrait = p => '<span class="portrait" style="--x:' + p.face%4*100/3 + '%;--y:' + Math.floor(p.face/4)*100/3 + '%"></span>';
const stars = n => '<span class="stars" aria-label="' + n + ' 星">' + '★'.repeat(n) + '<i>' + '★'.repeat(3-n) + '</i></span>';
function make(tag, cls, html) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.innerHTML = html;
    return el;
}
function button(parent, label, action, cls) {
    const b = make('button', cls, label);
    b.onclick = action;
    parent.append(b);
    return b;
}
function choose(b, on) { b.setAttribute('aria-pressed', String(on)); }
function action(label, go, cls = 'primary') { return button($('actions'), label, go, cls); }
function save() {
    records.save();
    $('warning').hidden = !records.warning;
}
function close() {
    if (listening) music?.pause();
    listening = false;
    modal.close();
    leave = null;
}
function show(view, label, title, back = close) {
    leave = back;
    modal.dataset.view = view;
    $('dismiss').hidden = !back;
    $('mix').hidden = view !== 'audio';
    $('kicker').textContent = label;
    $('heading').textContent = title;
    body.replaceChildren();
    $('actions').replaceChildren();
    if (!modal.open) modal.showModal();
    $('heading').focus({ preventScroll:true });
    modal.scrollTop = 0;
}
$('dismiss').onclick = () => leave?.();
modal.oncancel = e => { e.preventDefault(); leave?.(); };
modal.onclick = e => {
    if (e.target === modal && leave) {
        const r = modal.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) leave();
    }
};
function home() {
    close();
    file = book = null;
    music?.pause();
    $('home').hidden = false;
    $('desk').hidden = true;
    $('story').querySelector('b').textContent = records.drafts[records.latest] ? '繼續調查'
        : records.solved === stories.length ? '重訪現場' : records.solved ? '調查下一案' : '開始調查';
    $('tally').innerHTML = '已破案 <b>' + records.solved + ' / 30</b><i></i>星級 <b>' + records.total + ' / 90</b>';
    $('warning').hidden = !records.warning;
    window.scrollTo(0,0);
}
function files() {
    show('files', '六區 · ' + records.total + ' / 90 ★', '案件簿');
    for (const [n, area] of rooms.entries()) {
        const section = make('section','chapter','<h3><small>' + num(n+1) + '</small>' + area.name + '</h3>');
        const row = make('div', 'row', '');
        for (let i = n*5; i < n*5+5; i++) {
            const available = records.unlocked(i);
            const b = button(row, num(i+1) + (available ? stars(records.stars[i]) : icon('lock')),
                () => start(stories[i]), i === records.latest ? 'active' : '');
            b.title = b.ariaLabel = stories[i].title + (available ? ' · ' + records.stars[i] + ' 星' : '，尚未解鎖');
            b.disabled = !available;
            if (records.drafts[i]) b.classList.add('pending');
        }
        section.append(row);
        body.append(section);
    }
    body.append(make('p','muted','依序破案開放下一案。亮點代表尚未結案的調查。'));
    action((records.drafts[records.latest] ? '續查' : '進入') + ' · ' + stories[records.latest].title, () => start(stories[records.latest]));
}
function newMystery() {
    let seed = Math.floor(Math.random() * 4294967296);
    if (seed === records.random?.seed) seed = (seed+1) >>> 0;
    start(records.newRandom(seed));
}
function randomMenu() {
    show('random', '已破案 ' + records.count + '　·　三星 ' + records.perfect, '隨機案件');
    body.append(make('p','', '六區隨機抽案。找出兩項能交叉辨認人物的特徵，再找一項指出手法的線索。每案都只有三次喚醒。'));
    if (records.random) {
        body.append(make('p','box','待查 · ' + rooms[records.random.region].name + '　' + records.random.title));
        action('繼續調查', () => start(records.random));
        action('另抽一案', () => {
            show('replace','未結案件','要放棄這件隨機案件嗎？',randomMenu);
            body.append(make('p','','目前的隨機案件會被取代，故事進度和破案紀錄都會保留。'));
            action('保留原案',randomMenu);
            action('放棄並抽案',newMystery,'');
        },'');
    } else action('抽一件新案',newMystery);
}

function start(next, reset = false) {
    close();
    file = next;
    book = records.play(file, reset);
    $('warning').hidden = !records.warning;
    $('home').hidden = true;
    $('desk').hidden = false;
    $('caseNumber').textContent = slot() + '　/　' + room().name;
    $('name').textContent = file.title;
    $('place').innerHTML = icon('pin') + room().place;
    $('brief').textContent = file.brief;
    $('scene').style.backgroundImage = 'url("' + room().image + '")';
    $('spots').replaceChildren();
    room().spots.forEach(({name, x, y, sense},i) => {
        const marker = button($('spots'), '<i></i><b>' + name + '</b>', () => inspect(i), 'spot');
        marker.style.left = x + '%';
        marker.style.top = y + '%';
        marker.title = (i+1) + ' · ' + sense + ' · ' + file.traces[i].ask;
    });
    $('people').replaceChildren();
    $('methods').replaceChildren();
    file.people.forEach((p,i) => {
        button($('people'), portrait(p) + '<span><strong>' + p.name + '</strong><em>' + p.role + '</em><small>' + p.note + '</small></span>' + icon('check'),
            () => select('person',i), 'person');
    });
    file.methods.forEach((m,i) => {
        button($('methods'), '<i>' + 'ABC'[i] + '</i><span>' + m + '</span>' + icon('check'), () => select('method',i), 'method');
    });
    window.scrollTo(0,0);
    audio?.resume();
    music?.start(file.region + 1, book.heard.length ? 'listen' : 0);
    play('Open');
    update();
}
function select(which,i) {
    book[which] = book[which] === i ? null : i;
    play('Pin');
    update();
    save();
}
function update() {
    const left = LIMIT - book.heard.length;
    $('power').innerHTML = '可喚醒 <b>' + left + ' / 3</b>' + '<i></i>'.repeat(left) + '<i class="out"></i>'.repeat(3-left);
    Array.from($('spots').children).forEach((b,i) => {
        const heard = book.heard.includes(i);
        b.classList.toggle('awake',heard);
        b.classList.toggle('asleep',!heard && !left);
        b.ariaLabel = room().spots[i].name + (heard ? '，重讀證詞' : '，查看感官');
    });
    const list = $('witnesses');
    list.replaceChildren();
    for (let n=0; n<LIMIT; n++) {
        const i = book.heard[n];
        if (i == null) {
            list.append(make('div','empty',icon('spark') + '等待喚醒'));
        } else {
            button(list, '<strong>' + room().spots[i].name + '</strong>' + file.traces[i].say, () => inspect(i), 'testimony');
        }
    }
    for (const [id, name] of [['people','person'],['methods','method']])
        Array.from($(id).children).forEach((b,i) => choose(b,i === book[name]));
    $('tip').textContent = left ? (file.index === 0 && !book.heard.length ?
        '先看看誰的鞋跟與眾不同，再查離開的樓層。點光點預覽，確認喚醒才扣次數。' :
        '點現場光點查看物品，確認喚醒才會消耗次數。')
        : '已喚醒三件。可以整理指控，或按上方的迴轉箭頭重查。';
}
function inspect(i) {
    const spot = room().spots[i], trace = file.traces[i];
    const heard = book.heard.includes(i);
    show('inspect', (heard ? '物品證詞' : '尚未喚醒') + '　/　' + spot.sense, spot.name);
    const witness = make('div','closeup' + (heard ? ' lit' : ''),heard ? '<i></i>' : '');
    witness.style.backgroundImage = 'url("' + room().image + '")';
    // Keep the centre of each object in a circular crop of the wide room.
    witness.style.backgroundPosition = (spot.x - 8) / .84 + '% ' + (spot.y - 14) / .72 + '%';
    body.append(witness, make('h3','question',trace.ask));
    if (heard) {
        body.append(make('p','quote','「' + trace.say + '」'));
        const left = LIMIT-book.heard.length;
        action(left ? '回到現場 · 還能喚醒 ' + left + ' 件' : '回到現場',close);
        if (!left) action('整理指控',accuse,'');
    } else if (book.heard.length < LIMIT) {
        body.append(make('p','muted','確認後消耗一次喚醒。重讀證詞不扣次數。'));
        action(icon('spark') + '喚醒' + spot.name, () => {
            if (!awaken(file,book,i)) return;
            play('Wake');
            music?.phase('listen');
            save(); update(); inspect(i);
        });
        action('再看看',close,'');
    } else {
        body.append(make('p','muted','三次機會都已用完。你可以先比對現有證詞，或重新調查。'));
        action('回到現場',close);
        action('重新調查',restart,'');
    }
}
function notebook() {
    show('grid','自由標記 · 不影響評分','推理筆記');
    body.append(make('p','muted','點格子劃掉不可能的組合，再點一次取消。'));
    body.append(make('div','evidence',book.heard.map(i=>'<p><b>'+room().spots[i].name+'　</b>'+file.traces[i].say+'</p>').join('')));
    file.methods.forEach((m,i) => body.append(make('p','legend','<b>'+'ABC'[i]+'</b>'+m)));
    const grid = make('div','grid','<small>人物與特徵</small><b>A</b><b>B</b><b>C</b>');
    file.people.forEach((p,i) => {
        grid.append(make('div','', '<b>'+p.name+'</b><small>'+p.note+'</small>'));
        file.methods.forEach((m,j) => {
            const k = key(i,j);
            const b = button(grid,'', () => {
                toggle(book.crossed,k);
                mark(); play('Pen'); save();
            });
            function mark() {
                const crossed = book.crossed.includes(k);
                b.ariaLabel = p.name + '，' + m;
                b.textContent = crossed ? '×' : '·';
                choose(b,crossed);
            }
            mark();
        });
    });
    body.append(grid);
    action('回到現場',close);
    action('清除標記', () => { book.crossed=[]; save(); notebook(); },'');
}
function restart() {
    show('restart','免費重試','要重新調查嗎？');
    body.append(make('p','','本案的證詞、筆記、提示與指控會重設。可以重新喚醒三件物品，最高星數不變。'));
    action('重新調查',() => start(file,true));
    action('保留進度',close,'');
}
function hint() {
    if (!book.hinted) {
        show('hint','偵探助手','需要一點線索嗎？');
        body.append(make('p','','助手會建議下一件值得喚醒的物品，或提醒你現有證詞是否足夠。接受提示後，這次最高兩星。'));
        action('接受提示',() => { book.hinted=true; save(); hint(); });
        action('自己想想',close,'');
        return;
    }
    const next = options(file,book)[0];
    show('hint','偵探助手','偵查方向');
    if (!next) {
        body.append(make('p','','剩下的喚醒次數已經不足以排除其他可能。重新調查時，可以先從' + room().spots[file.proofs[0][0]].name + '開始。'));
        action('重新調查',restart);
        action('看筆記',notebook,'');
    } else if (next.length) {
        const i = next[0];
        body.append(make('p','','去問問' + room().spots[i].name + '，留意「' + file.traces[i].ask + '」。把它和案情裡的條件比對看看。'));
        action('查看' + room().spots[i].name,() => inspect(i));
    } else {
        body.append(make('p','','已經有足夠證詞。試著劃掉牴觸證詞的組合，再挑出能把可能性縮到一組的最少證詞。'));
        action('打開推理筆記',notebook);
    }
}
function accuse() {
    show('accuse',slot() + '　/　' + file.title,'整理指控');
    function group(label, entries, type, selected, click) {
        body.append(make('h3','',label));
        const list = make('div',type,'');
        entries.forEach((v,i) => {
            const btn = button(list,v + icon('check'),() => {
                click(i); play('Pin'); save(); update();
                for(const [j,b] of Array.from(list.children).entries()) choose(b,selected(j));
                $('feedback').textContent = '';
                ready();
            });
            choose(btn, selected(i));
        });
        body.append(list);
    }
    for (const [which,label,entries] of [
        ['person','誰動的手？',file.people.map(p => portrait(p) + '<span><b>' + p.name + '</b><small>' + p.note + '</small></span>')],
        ['method','用了什麼手法？',file.methods.map(m=>'<span>'+m+'</span>')]
    ]) group(label,entries,'picks '+which+'List',i=>book[which]===i,i=>{book[which]=i;});
    body.append(make('p','muted','選出足以鎖定唯一組合的關鍵證詞，不要多選。'));
    group('哪些物品能作證？',book.heard.map(i =>
        '<span><b>' + room().spots[i].name + '</b>　' + file.traces[i].say + '</span>'),
        'picks cite',n=>book.cited.includes(book.heard[n]),n=>toggle(book.cited,book.heard[n]));
    const feedback = make('p','feedback','');
    feedback.id='feedback'; feedback.setAttribute('role','status');
    body.append(feedback);
    const send = action('提交指控', () => {
        const result = check(file,book);
        if (result.stars) { solved(result.stars); return; }
        play('Doubt'); save();
        const left = options(file,book).length;
        const message = {
            wrong:'這組人選或手法和證詞衝突，請重新比對。',
            short:'這些證詞仍有 ' + result.count + ' 組可能。' + (left ? '請再找一份關鍵證詞。' : '這次的喚醒不足以破案，請重新調查。'),
            extra:'其中有多餘的證詞，請只保留破案所需的部分。',
            missing:'請先選擇人物、手法與證詞。'
        }[result.reason];
        feedback.textContent = message;
        if (!left) {
            $('actions').replaceChildren();
            action('重新調查',restart);
            action('回到現場',close,'');
        }
        feedback.scrollIntoView({block:'nearest'});
    });
    action('再調查',close,'');
    function ready() {
        send.disabled = book.person == null || book.method == null || !book.cited.length;
        if (!book.heard.length) feedback.textContent = '先回現場喚醒物品，取得證詞。';
    }
    ready();
}
function solved(n) {
    const i = file.index, title = file.title;
    const p = file.people[book.person];
    records.finish(file,n);
    $('warning').hidden = !records.warning;
    play('Solve'); music?.pause();
    show('solved',slot() + '　/　' + title,'真相大白',home);
    body.append(make('div','award',stars(n) + '<p>成功破案　' + (book.mistakes?'':'首次答對　') + (book.hinted?'':'未用提示') + '</p>'));
    body.append(make('div','answer',portrait(p) + '<span><strong>' + p.name + '</strong><br>' + file.methods[book.method] + '</span>'));
    body.append(make('p','ending',file.ending));
    body.append(make('h3','','推理還原'));
    const chain = [];
    let count = possible(file).length;
    for (const t of book.cited) {
        chain.push(t);
        const trace = file.traces[t];
        const left = possible(file,chain);
        const summary = file.people.flatMap((person,a) => {
            const choices = file.methods.filter((_,b) => left.includes(key(a,b)));
            if (!choices.length) return [];
            return [person.name + ' · ' + (choices.length === file.methods.length ? '三種手法皆可能' : choices.join(' 或 '))];
        });
        body.append(make('p','proof','<b>' + room().spots[t].name + '　</b>' + trace.say +
            '<small>' + count + ' 組 → ' + left.length + ' 組<br>' + summary.join('<br>') + '</small>'));
        count = left.length;
    }
    if (i == null) {
        body.append(make('p','muted','隨機案件共破 ' + records.count + ' 件 · ' + records.perfect + ' 件三星'));
        action('再抽一案',newMystery);
    } else {
        if (i%5 === 4) body.append(make('div','letter','<h3>午夜來信 · ' + room().name + '</h3>' + letters[file.region]));
        if (i+1 < stories.length) action('下一案 ' + icon('arrow'), () => start(stories[i+1]));
        else action('全部結案 · ' + records.total + ' / 90 ★', () => {home(); files();});
        action('再查一次',() => start(file,true),'');
    }
    action('回物證社',home,'');
}
function help() {
    show('help','THE MIDNIGHT WITNESS','偵探手冊');
    body.innerHTML = '<h3>一、先讀案情</h3><p>每案只有一名犯人和一種手法。人物旁的資料已經核對過，物品只會說自己感受到的真話。</p>' +
        '<h3>二、最多喚醒三件物品</h3><p>點場景光點或按 1–6 預覽問題。確認喚醒才扣一次，最多三次。重讀免費，也可以提前破案。</p>' +
        '<h3>三、比對證詞</h3><p>按 N 開啟推理筆記，手動劃掉不可能的組合。選人和手法，再按「整理指控」或 A，勾選能排除其餘可能的必要證詞。即使答案正確，多選無關證詞也會退回。</p>' +
        '<h3>四、結案與重查</h3><p>破案得一星，第一次指控就正確、沒用提示各加一星。故事每案保留最高星，依序解鎖。按 H 看提示選項，R 免費重查，Esc 返回。每次重查都重設本案的喚醒和評分。</p>' +
        '<p class="muted">隨時離開都會在這個瀏覽器保留調查進度。隨機案件另計破案和三星次數。</p>';
    action('知道了',close);
}
function mix() {
    $('sfx').textContent = audio && !audio.isMuted() ? '音效開' : '音效關';
    $('listen').textContent = listening ? '停止試聽' : '試聽';
    $('listen').disabled = !music || $('bgm').getAttribute('aria-pressed') === 'false' || $('gain').value === '0';
    if (listening && $('listen').disabled) { music.pause(); listening = false; $('listen').textContent = '試聽'; }
}
function soundPanel() {
    show('audio','午夜電台','聲音設定');
    $('listen').hidden = Boolean(file);
    $('sfx').disabled = !audio;
    $('gain').disabled = $('bgm').disabled = !music;
    if (!music) $('track').textContent = '無法播放音樂';
    mix();
    action('完成',close);
}
$('sfx').onclick = mix;
$('gain').oninput = mix;
$('bgm').onclick = mix;
$('listen').onclick = () => {
    listening = !listening;
    if (listening) music?.start(stories[records.latest].region+1);
    else music?.pause();
    mix();
};
$('story').onclick = () => start(stories[records.latest]);
$('files').onclick = files;
$('random').onclick = randomMenu;
$('accuse').onclick = accuse;
$('gridBtn').onclick = notebook;
for (const b of document.querySelectorAll('[data-do]')) {
    const name = b.dataset.do;
    b.innerHTML = icon(name);
    b.classList.add('round');
    b.title = b.ariaLabel;
    b.onclick = {back:home,sound:soundPanel,help,hint,restart}[name];
}
document.addEventListener('keydown', e => {
    if (modal.open || !file || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const k = e.key.toLowerCase();
    if (/^[1-6]$/.test(k)) inspect(+k-1);
    else ({escape:home,n:notebook,a:accuse,h:hint,r:restart})[k]?.();
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden) { music?.pause(); if (file) save(); }
    else if (listening || (file && (!modal.open || modal.dataset.view!=='solved'))) music?.resume();
});
if (!reduced.matches) {
    for (const layer of document.querySelectorAll('.motes')) {
        for (let i=0; i<25; i++) {
            const dot = make('i','','');
            dot.style.cssText = 'left:'+(Math.random()*100)+'%;top:'+(Math.random()*100)+'%;animation-delay:-'+(i*.84)+'s';
            layer.append(dot);
        }
    }
}
home();
