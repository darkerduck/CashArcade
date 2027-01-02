(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const { levels, prepare, options, regions, unlockedDishes, descriptions } = FerryLevels;
    const { stations, waterPercent } = FerryEngine;
    const { goals, count, metrics } = FerryStorage;
    const progress = FerryStorage.create();
    function choices(id) {
        return options(unlockedDishes(progress.access.unlocked), id);
    }
    function menuFor(id, signature = progress.data.signature) {
        const choicesHere = choices(id);
        return prepare(id, choicesHere.find(d => d.id === signature) || choicesHere[0]);
    }
    let preferred = progress.data.signature;
    let selected = progress.access.selected;
    let game = new FerryEngine.Game(menuFor(selected));
    const route = $('route');
    const two = n => String(n).padStart(2, '0');
    const names = { clear: '通關', income: '營收', water: '水位' };
    const actionNames = {
        soup: { cook: '煮湯', wait: '煮湯中', take: '端湯' },
        agei: { cook: '蒸阿給', wait: '蒸製中', take: '取阿給' },
    };
    const machine = $('machine');
    const canvas = $('scene');
    const view = FerryRenderer.create(canvas);
    const audio = CashArcadeAudio.create({
        storageKey: 'casharcade-ferry-sound-muted', toggleButton: $('sound'), outputLevel: .28, musicMix: true,
    });
    const music = CashArcadeMusic.create({
        score: FerryScore, audioOutput: audio.musicOutput, storagePrefix: 'casharcade-ferry-music',
        toggleButton: $('music-toggle'), volumeInput: $('music-volume'), volumeLabel: $('music-volume-value'),
        trackLabel: $('music-track'), initialLevel: game.level.region + 1,
    });
    let playingPort = game.level.region;
    const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = false;
    const guide = $('guide');
    const settings = $('settings');
    const held = new Map();
    const keys = {
        ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
        Space: 'act', ArrowDown: 'pump', KeyS: 'pump',
    };
    const actions = {
        cook: '下料', wait: '料理中', take: '取餐', serve: '送餐', pickup: '搬冰桶', drop: '放冰桶',
        flip: '翻面', combine: '組合', lift: '起鍋', prepIce: '備冰', scoop: '取冰', addIce: '放冰', cancelIce: '取消備冰',
    };
    const weather = { rain: '暴雨', wind: '強風', swell: '船浪', tour: '團客', flare: '煙火' };
    function eventName(event) {
        return (event.side < 0 ? '左舷' : event.side > 0 ? '右舷' : '') + weather[event.type];
    }
    const effects = {
        late: 'ferryLate', cook: 'ferryCook', ready: 'ferryReady', serve: 'ferryServe', pickup: 'ferryLift',
        drop: 'ferryDrop', leak: 'ferryLeak', pump: 'ferryPump', won: 'win', lost: 'lose', flare: 'ferryFlare',
        flip: 'ferryFlip', turned: 'ferryTurn',
    };
    const stat = {
        money: $('money'), income: document.querySelector('#earnings .track span'),
        water: $('percent'), flood: document.querySelector('#water .track span'),
        tilt: document.querySelector('.scale i'), lean: $('lean'), hint: $('hint'),
        act: document.querySelector('#act span'), clock: $('clock'),
    };
    let prev = 0, ambient = 0, capsize = 0, resumeAfterDialog = false;

    function applyTheme() {
        let theme;
        try { theme = localStorage.getItem('casharcade-theme'); } catch { /* Default to dark. */ }
        document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
    }
    function themeLabel() {
        const isLight = document.documentElement.dataset.theme === 'light';
        setText($('theme-toggle'), isLight ? '◑ 淺色主題' : '◐ 深色主題');
        $('theme-toggle').setAttribute('aria-pressed', String(isLight));
    }
    applyTheme();
    themeLabel();
    $('theme-toggle').addEventListener('click', () => {
        const root = document.documentElement;
        root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
        try { localStorage.setItem('casharcade-theme', root.dataset.theme); } catch { /* Session only. */ }
        themeLabel();
        draw();
    });
    function applyMotion() {
        reduced = systemMotion.matches;
        machine.classList.toggle('reduced', reduced);
    }
    function draw() {
        view.render(game, ambient, reduced, !reduced && game.reason === 'flood' ? capsize : 0);
        globalThis.CashArcadeNeon?.apply(canvas, {
            theme: document.documentElement.dataset.theme, strength: .42, threshold: .62, spread: .74,
        });
    }
    applyMotion();
    systemMotion.addEventListener?.('change', () => { applyMotion(); draw(); });
    FerryRenderer.drawTitle($('title'));
    document.fonts?.ready.then(() => FerryRenderer.drawTitle($('title')));

    function setText(node, value) {
        if (node.textContent !== value) node.textContent = value;
    }
    function pressed(key) {
        for (const button of held.values()) if (key === button) return true;
        return false;
    }
    function release(key) {
        const button = held.get(key);
        if (!button) return;
        held.delete(key);
        if (!pressed(button)) $(button).classList.remove('pressed');
    }
    function clearInput() {
        for (const key of held.keys()) release(key);
    }

    const percent = () => game.water > 0 && waterPercent(game.water) === 0 ? '<1%' : waterPercent(game.water) + '%';
    function elapsed(seconds) {
        return Math.floor(seconds / 60) + ':' + two(Math.floor(seconds % 60));
    }
    function clock() {
        return game.endless ? elapsed(game.time) : elapsed(Math.max(0, Math.ceil(game.duration - game.time)));
    }

    function element(tag, css, value) {
        const el = document.createElement(tag);
        el.className = css;
        if (value != null) el.textContent = value;
        return el;
    }
    function showNote(id, message) {
        setText($(id), message);
        $(id).hidden = !message;
    }
    function renderStars(node, level, record, added = []) {
        const thresholds = { clear: '達 $' + level.target, income: '達 $' + level.extra, water: '低於 ' + level.dry + '%' };
        node.replaceChildren(...goals.map(k => {
            const item = element('div', record[k] ? 'earned' : '');
            if (added.includes(k)) item.classList.add('fresh');
            item.append(element('b', '', (record[k] ? '★ ' : '☆ ') + names[k]), element('span', '', thresholds[k]));
            return item;
        }));
    }
    function titleScreen() {
        const level = game.level;
        setText($('location'), level.port.name);
        // A return from endless or a replay may preview a different port.
        setText($('preview-track'), FerryScore.profile(level.region + 1).label + ' · 待命');
        $('endless').hidden = !progress.access.endless;
        setText($('high-score'), progress.data.best.revenue ? '最高 $' + progress.data.best.revenue : '挑戰最高營收');
        setText($('night'), '第 ' + two(level.id) + ' 晚・' + level.name);
        setText($('goal'), level.duration + ' 秒賺滿 $' + level.target);
        setText($('collected'), '★ ' + progress.access.total + '/' + levels.length * goals.length);
        setText($('start-text'), choices(level.id).length ? '第 ' + two(level.id) + ' 晚備餐' : progress.access.unlocked > 1 ? '挑戰第 ' + two(level.id) + ' 晚' : '開始營業');
    }
    function preview(id) {
        if (id > progress.access.unlocked || !levels[id - 1]) return;
        selected = id;
        const level = levels[id - 1];
        const record = progress.data.records[id - 1];
        for (const button of $('nights').children) button.setAttribute('aria-pressed', String(+button.dataset.id === id));
        setText($('night-title'), '第 ' + two(id) + ' 晚　' + level.name);
        const specials = choices(id);
        const local = specials.length ? level.port.menu : level.menu;
        setText($('menu'), local.map(d => d.name + ' $' + d.price).join('　'));
        const previewConfig = menuFor(id, preferred);
        setText($('lesson'), previewConfig.lesson);
        setText($('depart-text'), (needsUnlock() ? '付費解鎖 · ' : '') + '第 ' + two(id) + ' 晚開攤');
        renderStars($('goals'), level, record);
        $('signature').hidden = !specials.length;
        const conflict = level.port.menu.find(d => d.id === preferred);
        if (specials.length) {
            $('special').replaceChildren(...specials.map(d => {
                const option = element('option', '', d.name + ' $' + d.price);
                option.value = d.id;
                return option;
            }));
            $('special').value = previewConfig.signature;
            setText($('special-info'), conflict ? conflict.name + '是當地菜，請另選招牌' : '每 5 位客人有 1 位點招牌');
        }
    }
    $('special').addEventListener('change', () => {
        preferred = $('special').value;
        setText($('special-info'), '每 5 位客人有 1 位點招牌');
    });
    function showPort(id) {
        const { unlocked } = progress.access;
        if (id > unlocked || !levels[id - 1]) return;
        const { port, region } = levels[id - 1];
        setText($('route-title'), port.name + ' · ' + port.theme);
        for (const [i, tab] of Array.from($('ports').children).entries()) {
            tab.setAttribute('aria-pressed', String(i === region));
        }
        renderNights(region, unlocked);
        preview(id);
    }
    function choose(id) {
        if (payment.open || paying || route.open || guide.open || settings.open || game.state === 'playing') return;
        progress.reload();
        preferred = game.state === 'ready' ? progress.data.signature : game.config.signature || progress.data.signature;
        const { total, unlocked, endless } = progress.access;
        setText($('route-count'), '★ ' + total + ' / ' + levels.length * goals.length);
        setText($('route-note'), endless ? '各晚可分次補星 · 回標題可挑戰無盡' : '各晚可分次補星 · 通過第五晚取得無盡模式資格');
        showNote('route-warning', progress.warning);
        $('ports').replaceChildren(...regions.map((port, i) => {
            const first = i * 5 + 1;
            const tab = element('button', 'port-tab');
            const stars = progress.data.records.slice(first - 1, first + 4).reduce((n, r) => n + count(r), 0);
            tab.disabled = first > unlocked;
            tab.type = 'button';
            tab.style.color = tab.disabled ? '' : port.color;
            tab.append(element('b', '', port.short), element('span', '', tab.disabled ? '未開放' : '★ ' + stars + '/15'));
            tab.addEventListener('click', () => {
                if (!tab.disabled) showPort(unlocked < first + 5 ? unlocked : first);
            });
            return tab;
        }));
        showPort(id);
        route.showModal();
        route.scrollTop = 0;
        $('nights').children[(selected - 1) % 5].focus({ preventScroll: true });
    }
    function renderNights(region, unlocked) {
        $('nights').replaceChildren(...levels.filter(level => level.region === region).map(level => {
            const n = level.id;
            const locked = n > unlocked;
            const record = progress.data.records[n - 1];
            const button = element('button', 'pier-stop');
            button.type = 'button';
            button.dataset.id = n;
            button.disabled = locked;
            button.setAttribute('aria-label', '第 ' + n + ' 晚 ' + level.name + (locked ? ' 尚未解鎖' : ' 已得 ' + count(record) + ' 星'));
            button.append(element('b', '', two(n)), element('span', 'stop-name', level.name),
                element('span', 'stop-stars', locked ? '未解鎖' : goals.map(k => record[k] ? '★' : '☆').join('')));
            button.addEventListener('click', () => preview(n));
            return button;
        }));
    }
    $('choose').addEventListener('click', () => choose(game.level.id));
    $('select-night').addEventListener('click', () => choose(game.endless ? progress.access.selected : game.level.id));
    $('change').addEventListener('click', () => choose(game.level.id));
    $('route-close').addEventListener('click', () => route.close());
    $('depart').addEventListener('click', () => {
        if (!route.open) return;
        const config = menuFor(selected, $('special').value);
        route.close();
        start(config);
    });
    $('next').addEventListener('click', () => {
        if (game.state === 'won' && game.level.id < levels.length) choose(game.level.id + 1);
    });
    window.addEventListener('storage', e => {
        if (e.key === 'casharcade-theme') {
            applyTheme();
            themeLabel();
            draw();
        }
        if (e.key !== FerryStorage.KEY) return;
        progress.reload();
        if (game.state === 'ready') { titleScreen(); updateFee(); }
    });

    function dish(id) {
        return game.config.menu.find(d => d.id === id);
    }
    function actionLabel(action, stove) {
        return actionNames[stove?.dish.id]?.[action] || actions[action] || '互動';
    }
    const cookingTips = {
        boil: '下料後可離開，煮好取餐', steam: '蒸好趁綠條取餐', grill: '綠條亮起時翻面，烤好取餐',
        mix: '基底完成後組合，再取餐', fry: '綠條亮起時起鍋', ice: '備冰後去冰桶取冰，回攤放冰',
        batch: '一鍋兩碗，逐碗送餐',
    };
    function instruction(action, stove) {
        const lowSide = game.balance < 0 ? '左' : '右';
        const highSide = game.balance < 0 ? '右' : '左';
        const best = game.stoves.find(s => game.perfectLeft(s) > 0 && game.canCook(s));
        if (game.pumping && (game.warning?.backlog || game.current?.backlog)) return '久未出餐引來連續船浪，快送一份餐';
        if (game.pumping) return game.leak ? '仍在進水！先送重側的餐或調整冰桶' : '抽水中，鬆手就停';
        if (game.holding === 'bucket') {
            const drop = game.dropX();
            const weight = game.customers.reduce((sum, c) => sum + c.side, game.force);
            const target = weight < -1 ? stations.bucketRight : weight > 1 ? stations.bucketLeft : stations.bucketCenter;
            if (drop !== target) {
                const where = target === stations.bucketCenter ? '中央' : target === stations.bucketLeft ? '左舷' : '右舷';
                return '建議往' + (target < game.x ? '左' : '右') + '走，把冰桶放在' + where;
            }
            const place = drop === stations.bucketCenter ? '中央' : drop === stations.bucketLeft ? '左舷' : '右舷';
            return '按「放冰桶」放在' + place + '，冰桶抵兩人重';
        }
        if (game.holding === 'ice') {
            const dest = dish(game.iceFor);
            return action === 'addIce' ? '按「放冰」製作' + dest.name : '拿冰往' + (dest.x < game.x ? '左' : '右') + '走，回' + dest.name + '攤放冰';
        }
        if (game.holding) {
            const title = (game.perfect ? '完美' : '') + dish(game.holding).name;
            if (action === 'serve') return title + ' · 按「送餐」收款，客人下船';
            const matches = game.customers.filter(c => !c.pending && c.dish === game.holding);
            if (!matches.length) return '端好餐點，等下一位客人登船';
            const first = matches.find(p => p.side === Math.sign(game.balance)) || matches[0];
            return '端著' + title + '往' + (first.side < 0 ? '左' : '右') + '走，靠近客人送餐';
        }
        if (game.iceFor && (!action || ['cancelIce','scoop','wait'].includes(action))) {
            if (action === 'scoop') return '按「取冰」，再回' + dish(game.iceFor).name + '攤放冰';
            return '往' + (game.bucketX < game.x ? '左' : '右') + '到冰桶取冰' + (action === 'cancelIce' ? '，再按互動可取消備冰' : '');
        }
        if (action === 'pickup') {
            if (game.leak) return lowSide + '側進水！把冰桶搬到' + highSide + '側';
            return '按「搬冰桶」提起配重，移到較輕的一側';
        }
        if ((game.warning?.backlog || game.current?.backlog) && !action) return '送一份餐，阻止下一輪連續船浪';
        if (game.leak && !['take','lift','flip','combine'].includes(action)) {
            if (game.bucketX === stations.bucketCenter) return lowSide + '側進水！把冰桶搬到' + highSide + '側';
            return lowSide + '側進水！先送重側的餐或調整冰桶';
        }
        if (best && (!['take', 'lift', 'combine', 'flip'].includes(action) || best === stove)) {
            const left = (Math.ceil(game.perfectLeft(best) * 10) / 10).toFixed(1);
            const verb = { grill: '翻面', fry: '起鍋', mix: '組合' }[best.dish.method] || '取餐';
            return best.dish.name + ' ' + verb + '加 $' + best.dish.bonus + '，還有 ' + left + ' 秒！';
        }
        if (action === 'combine') return '按「組合」加入配料，再取餐';
        if (action === 'prepIce') return stove.dish.name + '先按「備冰」，再到冰桶取冰';
        if (game.tip?.first && game.tip.until > game.time && game.water < .5 &&
            !['take','lift'].includes(action) && game.customers.some(c => !c.pending && c.dish === game.tip.dish.id)) {
            return game.tip.dish.name + ' · ' + cookingTips[game.tip.dish.method];
        }
        if (game.canPump() && !['take','lift'].includes(action)) return '按住「抽水」降低水位，放開就停';
        if (!game.hasMoreGuests()) return '客人都下船了，穩住船撐到打烊！';
        if (action === 'take' || action === 'lift') {
            return stove.dish.name + '好了，按「' + actionLabel(action, stove) + '」取餐';
        }
        if (game.water >= .5 && action !== 'cook') return '水位偏高！到右側幫浦按住抽水';
        const ready = game.stoves.find(s => ['ready','mix'].includes(s.state) && game.canCook(s));
        if (ready) return ready.dish.name + '好了，回攤位' + (ready.state === 'mix' ? '組合配料' : '取餐');
        if (!game.endless && game.revenue >= game.target && !['wait','cook'].includes(action)) return '達標！撐到打烊，繼續送餐或抽水補星';
        if (action === 'cook') {
            if (game.endless) return '按「' + actionLabel(action, stove) + '」做' + stove.dish.name + ' · 每份 $' + stove.dish.price;
            const status = game.revenue < game.target ? '還差 $' + (game.target - game.revenue) : '已達標';
            return '按「' + actionLabel(action, stove) + '」做' + stove.dish.name + '，' + status;
        }
        if (action === 'wait' && stove.dish.method === 'grill' && !stove.flipped && stove.progress < .45) {
            return stove.dish.name + '烤到綠條亮起，按互動翻面';
        }
        if (game.stoves.some(s => s.state === 'cooking')) {
            if (game.water > 0) return '料理中，趁現在到右邊幫浦抽水';
            return game.stoves.some(s => s.state === 'empty' && game.canCook(s)) ?
                '自動烹煮中，另一座爐台也能下料' : '料理中，空檔可以搬冰桶穩船';
        }
        const order = game.customers.find(c => !c.pending);
        if (!order) return '等待下一批來客，趁空檔調整配重';
        if (game.stoves.length === 1) return '回中央的湯鍋旁，按「煮湯」下料';
        return '客人要' + dish(order.dish).name + '，' + (dish(order.dish).method === 'ice' ? '到攤位前備冰' : '到攤位前下料');
    }
    const orders = [$('port'), $('starboard')];
    function refreshOrders() {
        for (const [i, el] of orders.entries()) {
            const side = i ? 1 : -1;
            const queue = game.customers.filter(c => c.side === side);
            const key = queue.map(c => c.id + ':' + c.dish + ':' + (c.pending ? 'pending' : c.late ? 'late' : Math.floor(c.wait))).join('/') + game.holding;
            if (el.dataset.snapshot === key) continue;
            el.dataset.snapshot = key;
            const rows = [];
            for (const item of game.config.menu) {
                const matches = queue.filter(c => !c.pending && c.dish === item.id);
                if (!matches.length) continue;
                const first = game.firstOrder(side, item.id), left = Math.ceil(first.patience - first.wait);
                const row = element('div', 'order' + (item.id === game.holding ? ' match' : '') + (first.late ? ' late' : ''));
                row.append(element('span', '', item.name + ' ×' + matches.length),
                    element('b', left <= 5 ? 'soon' : '', first.late ? '催單' : left + 's'));
                rows.push(row);
            }
            el.replaceChildren(...rows);
        }
        const chain = game.combo ? game.combo + ' 連單' + (game.combo >= 2 ? ' +$' + FerryEngine.COMBO_BONUS : '') :
            game.customers.some(c => c.late) ? '催單中' : '等待出餐';
        const tip = game.tip;
        const changed = tip && tip.until > game.time;
        setText($('chain'), changed ? (tip.first ? '新菜 ' : '換菜 ') + tip.dish.name : chain);
        $('chain').classList.toggle('new-dish', !!changed);
        const wave = game.nextWave;
        let message = '';
        if (wave && wave[0] - game.time <= 5) {
            const side = wave.slice(1).every(n => n < 0) ? '左舷' : wave.slice(1).every(n => n > 0) ? '右舷' : '兩側';
            message = Math.ceil(wave[0] - game.time) + '秒後' + side + '登船';
        } else if (game.endless) message = '菜色 ' + game.unlocked + ' / ' + FerryLevels.recipes.length;
        else if (game.revenue >= game.target) message = '已達標';
        const event = game.warning || game.current;
        const pending = game.customers.filter(c => c.pending).length;
        if (pending) message = pending + ' 人看菜單';
        if (event?.backlog) message = game.warning ? Math.ceil(event.at - game.time) + '秒後' + eventName(event) : '出餐中止連浪';
        else if (event) message = game.warning ? Math.ceil(event.at - game.time) + '秒後' + eventName(event) :
            eventName(event) + ({ tour: '登船', rain: '積水', flare: '升空', wind: '吹襲', swell: '來襲' })[event.type];
        $('forecast').classList.toggle('alert', !!event);
        setText($('forecast'), message);
        const grill = game.stoves.find(s => game.canFlip(s));
        const cue = $('flip-cue');
        cue.hidden = !grill;
        if (grill) {
            const left = (Math.ceil(game.perfectLeft(grill) * 10) / 10).toFixed(1);
            const direction = game.nearby() === grill ? '' : grill.dish.x < game.x ? '← ' : '→ ';
            setText(cue, direction + '翻面 ' + left + ' 秒');
        }
    }
    function refresh() {
        const action = game.action();
        setText(stat.money, '$' + game.revenue);
        setText(stat.water, percent());
        setText(stat.clock, clock());
        setText(stat.lean, game.balance === 0 ? '船身平衡' :
            (game.balance < 0 ? '左舷' : '右舷') + (game.leak ? '進水！' : '偏重'));
        const stove = game.nearby();
        setText(stat.act, actionLabel(action, stove));
        setText(stat.hint, instruction(action, stove));
        refreshOrders();
        if (game.endless) {
            setText($('shift-name'), '無盡 · ' + game.level.port.short);
            setText($('quota'), game.served + ' 份');
        }
        const ratio = game.endless ? 100 * game.unlocked / FerryLevels.recipes.length :
            Math.min(100, 100 * game.revenue / game.target);
        stat.income.style.width = ratio + '%';
        stat.flood.style.width = waterPercent(game.water) + '%';
        stat.tilt.style.left = Math.min(100, Math.max(0, 50 + game.balance * 12.5)) + '%';
        stat.clock.classList.toggle('urgent', game.duration - game.time <= 10);
        $('balance').classList.toggle('danger', !!game.leak);
        $('water').classList.toggle('danger', !!game.leak || game.water >= .7);
        $('earnings').classList.toggle('done', ratio >= 100);
        $('act').classList.toggle('available', !!action && action !== 'wait');
        $('pump').classList.toggle('available', game.canPump());
    }
    const metricNames = { revenue: '總營收', served: '服務人數', time: '營業時間', bestCombo: '最高連單', perfects: '完美料理' };
    function scoreText(key, value) {
        if (key === 'time') return elapsed(value);
        if (key === 'revenue') return '$' + value;
        return value + ({ served: ' 人', bestCombo: ' 單', perfects: ' 次' })[key];
    }
    function floodCause() {
        if (game.current?.backlog) return '太久沒送餐，連續船浪灌滿船艙';
        if (!game.leak) return '暴雨讓船艙積水達 100%';
        const side = game.leak < 0 ? '左舷' : '右舷';
        return side + (game.rain ? '進水又遇暴雨' : '過重進水') + '，積水達 100%';
    }
    function endlessTicket(paused) {
        const best = paused ? progress.data.best : result.total;
        const added = paused ? [] : result.added;
        setText($('eyebrow'), '無盡模式　·　' + game.level.port.name);
        setText($('outcome'), paused ? '暫停營業' : '本局營收 $' + game.revenue);
        setText($('detail'), paused ? '本局已開放 ' + game.unlocked + ' / 12 道料理' :
            floodCause() + (added.includes('revenue') ? '。刷新最高營收！' : '。'));
        $('best-results').replaceChildren(...metrics.map(key => {
            const fresh = added.includes(key);
            const row = element('tr', fresh ? 'record' : '');
            const label = element('th', '', metricNames[key]);
            label.setAttribute('scope', 'row');
            if (fresh) label.append(element('span', '', '新紀錄'));
            row.append(label, element('td', '', scoreText(key, game[key])), element('td', '', scoreText(key, best[key])));
            return row;
        }));
        setText($('star-note'), paused ? '翻船才會結算。重開或回標題會放棄本局。' :
            added.length ? added.length + ' 項新紀錄 · 再來一次從淡水出發' : '個人最佳已保留 · 再來一次從淡水出發');
    }
    function nightTicket(paused) {
        const won = game.state === 'won';
        const title = paused ? '暫停營業' : won ? '今晚大豐收！' : game.reason === 'flood' ? '翻船了！' : '營收差一點';
        const detail = paused ? '距離打烊還有 ' + clock() :
            won ? '本局 ' + count(result.earned) + ' 星　·　本關累計 ' + count(result.total) + ' 星' :
                game.reason === 'flood' ? floodCause() + (game.leak ? '。先穩船，再抽水。' : '。下雨時也要抽水。') :
                    '打烊了，還差 $' + (game.target - game.revenue) + '。';
        setText($('eyebrow'), game.level.port.short + ' ' + two(game.level.id) + '　' + game.level.name);
        setText($('outcome'), title);
        setText($('detail'), detail);
        setText($('end-money'), '$' + game.revenue);
        setText($('end-served'), game.served + ' 份');
        setText($('end-chain'), game.bestCombo + ' 單');
        setText($('end-water'), percent());
        const record = paused ? progress.data.records[game.level.id - 1] : result.total;
        renderStars($('result-stars'), game.level, record, result?.added);
        const added = result?.added.map(k => names[k] + '星').join('、');
        setText($('star-note'), paused ? game.config.lesson : added ? '新獲得 ' + added :
            won ? '已保留歷來星星' : '本局未過關，已獲得的星星保留');
    }
    function ticket(paused) {
        const endless = !!game.endless;
        const won = game.state === 'won';
        const fifth = won && game.level.id === 5 && progress.access.endless;
        $('records').hidden = !endless;
        $('night-summary').hidden = $('result-stars').hidden = endless;
        if (endless) endlessTicket(paused);
        else nightTicket(paused);
        $('unlock').hidden = $('challenge').hidden = !fifth;
        setText($('next'), fifth ? '前往基隆' : '下一晚');
        showNote('save-warning', progress.warning);
        $('resume').hidden = !paused;
        $('next').hidden = !won || game.level.id >= levels.length;
        $('retry').classList.toggle('gold', !paused && $('next').hidden);
        $('change').hidden = endless || paused || !choices(game.level.id).length;
        setText($('announce'), $('outcome').textContent + '。' + $('detail').textContent);
        if (!guide.open && !settings.open) $(paused ? 'resume' : 'retry').focus({ preventScroll: true });
    }
    let result = null;
    function syncScreen() {
        const state = game.state;
        const running = state === 'playing';
        const paused = state === 'paused';
        const finished = state === 'won' || state === 'lost';
        machine.dataset.state = state;
        machine.dataset.mode = game.endless ? 'endless' : 'campaign';
        machine.classList.toggle('capsized', game.reason === 'flood');
        $('pause').hidden = !running;
        $('overlay').hidden = !paused && !finished;
        for (const sel of ['.hud', '.readout', '.orders']) document.querySelector(sel).hidden = !running;
        document.querySelectorAll('.control').forEach(btn => { btn.disabled = !running; });
        if (paused || finished) {
            clearInput();
            if (finished && !result) {
                finishShift();
                result = progress.finish(game);
            }
            ticket(paused);
        } else if (running) {
            canvas.focus({ preventScroll: true });
            refresh();
        } else {
            titleScreen();
        }
        updateFee();
        if (!running) {
            setText(stat.act, '互動');
            $('act').classList.remove('available');
            $('pump').classList.remove('available');
        }
        draw();
    }
    function playPort() {
        playingPort = game.level.region;
        music.start(playingPort + 1);
    }
    const shift = FerryShift.create();
    const payment = $('payment');
    let paying = false, restored = false, invalidSave = shift.blocked;
    let checkpointTime = 0;
    const phase = () => shift.record?.phase;
    const needsUnlock = () => ['lost','pending'].includes(phase());
    function checkout(url) {
        const a = $('checkout');
        a.hidden = !url;
        if (url) a.href = url;
        else a.removeAttribute('href');
    }
    const status = message => setText($('payment-status'), message);
    const gate = FerryPayment.create({ status: message => { if (paying) status(message); }, link: checkout });
    function describe(trip) {
        return trip.id ? '第 ' + two(trip.id) + ' 晚 · ' + levels[trip.id - 1].name : '無盡模式 · 淡水出發';
    }
    function paymentPanel(message, storageIssue = false) {
        const paid = phase() === 'paid';
        const blocked = invalidSave || shift.blocked;
        setText($('payment-title'), blocked || storageIssue ? '請確認存檔' : paid ? '已解鎖' : '失敗後再來一局');
        setText($('payment-trip'), !blocked && shift.record?.trip ? describe(shift.record.trip) : '');
        setText($('recover'), paid ? '繼續開攤' : '恢復付款');
        $('recover').hidden = blocked || paying || !['pending','paid'].includes(phase());
        setText($('payment-close'), paying ? '取消付款' : '返回遊戲');
        if (message) status(message);
        if (!payment.open) payment.showModal();
    }
    function storageError() {
        checkout('');
        paymentPanel(shift.blocked || invalidSave ? '無法確認本局或其他分頁已更新進度。請保留網站資料並重新載入。' :
            phase() === 'paid' ? '付款已確認，存檔失敗。請保留本頁並允許瀏覽器儲存，再繼續開攤，無須再次付款。' :
            '無法保存本局。請保留本頁並允許瀏覽器儲存後再試，請勿重複付款。', true);
    }
    function tripFor(config) {
        return config ? { id: config.level.id, signature: config.signature } :
            { id: 0, seed: Math.floor(Math.random() * 4294967296) };
    }
    function configFor(trip) {
        if (!trip.id) {
            if (!progress.access.endless) throw Error('Endless unavailable');
            return null;
        }
        const special = choices(trip.id).find(d => d.id === trip.signature);
        if (trip.id > progress.access.unlocked || (trip.signature && !special)) throw Error('Invalid menu');
        return prepare(trip.id, special);
    }
    function checkpoint() {
        if (phase() !== 'active') return true;
        checkpointTime = game.time;
        return shift.save('active', shift.record.trip, FerryShift.snapshot(game));
    }
    function updateFee() {
        $('retry-note').hidden = game.state !== 'lost';
        setText($('retry'), phase() === 'paid' ? '繼續開攤' : phase() === 'pending' ? '恢復付款' :
            needsUnlock() ? '付費再來一次' : '再來一次');
        if (game.state === 'ready') {
            if (needsUnlock()) setText($('high-score'), '須付費解鎖');
            if (needsUnlock() || phase() === 'paid') {
                setText($('goal'), phase() === 'paid' ? '已解鎖 · 繼續開攤' : '下局須 CashLink 付費解鎖');
                setText($('start-text'), phase() === 'paid' ? '繼續開攤' : phase() === 'pending' ? '恢復付款' : '選擇下一局');
            }
        }
    }
    function finishShift() {
        if (game.state === 'lost') {
            const trip = game.endless ? { id: 0, seed: game.config.seed } : tripFor(game.config);
            if (!shift.save('lost', trip)) storageError();
        } else if (phase() === 'active' && !shift.save('free')) storageError();
    }

    async function requestPayment(trip) {
        // Recheck the journal after acquiring the lock, before opening checkout.
        const request = async lock => {
            if (!lock) {
                status('另一個分頁正在付款。請回到該分頁完成，或關閉該分頁後重新載入。');
                return false;
            }
            if (!shift.save('pending', trip)) return null;
            paymentPanel('正在準備 CashLink 付款頁…');
            if (!await gate.unlock()) return false;
            checkout('');
            return shift.save('paid', trip) ? true : null;
        };
        paying = true;
        let unlocked;
        try {
            const locks = globalThis.navigator?.locks;
            unlocked = locks ? await locks.request(FerryShift.KEY, { ifAvailable: true }, request) : await request(true);
        } catch {
            status('暫時無法確認解鎖，請保留本頁再試。');
            unlocked = false;
        } finally {
            paying = false;
        }
        if (unlocked === null) storageError();
        else if (!unlocked) paymentPanel();
        return unlocked;
    }

    // Every way to begin a new shift goes through here. Resume never calls this.
    async function start(config = game.endless ? null : game.config, recovery = null) {
        if (paying || guide.open || settings.open || route.open || game.state === 'playing') return;
        if (invalidSave || !shift.synced()) return storageError();
        if (config === null ? !progress.access.endless : config.level.id > progress.access.unlocked) return;
        if (!needsUnlock() && phase() !== 'paid') {
            return begin(config, tripFor(config));
        }
        const trip = phase() === 'paid' ? shift.record.trip : recovery || tripFor(config);
        if (phase() === 'paid') {
            try { config = configFor(trip); }
            catch { invalidSave = true; return storageError(); }
        } else if (!await requestPayment(trip)) return;
        if (payment.open) payment.close();
        begin(config, trip);
    }
    function closePayment() {
        if (paying) { gate.cancel(); return; }
        checkout('');
        payment.close();
        updateFee();
    }
    $('payment-close').addEventListener('click', closePayment);
    payment.addEventListener('cancel', e => { e.preventDefault(); closePayment(); });
    function retry() {
        if (phase() !== 'pending') return start();
        try { return start(configFor(shift.record.trip), shift.record.trip); }
        catch { invalidSave = true; storageError(); }
    }
    $('recover').addEventListener('click', retry);

    function shiftHud() {
        for (const el of orders) el.dataset.snapshot = 'new';
        setText($('quota'), game.endless ? '0 份' : '/ $' + game.target);
        $('earnings').title = game.endless ? '進度條代表本局已開放的料理數' : '營收進度';
        if (!game.endless) setText($('shift-name'), game.level.port.short + ' ' + two(game.level.id));
    }
    function begin(config, trip) {
        clearInput();
        view.clear();
        prev = capsize = checkpointTime = 0;
        restored = false;
        result = null;
        if (!config) {
            game = new FerryEndless.EndlessGame(trip.seed);
            game.start();
        } else {
            progress.remember(config.signature);
            if (game.endless) game = new FerryEngine.Game(config);
            game.start(config);
        }
        shiftHud();
        if (!shift.save('active', trip, FerryShift.snapshot(game)) || document.hidden) {
            restored = true;
            pause(true);
            return;
        }
        setText($('announce'), game.config.lesson);
        audio.play('start');
        playPort();
        if (game.leak) {
            music.duck();
            audio.play('ferryLeak');
        }
        syncScreen();
    }
    function restoreShift() {
        const record = shift.record;
        if (!record || record.phase === 'free' || invalidSave) return;
        try {
            const config = configFor(record.trip);
            if (phase() === 'active') {
                game = FerryShift.restore(config ? new FerryEngine.Game(config) : new FerryEndless.EndlessGame(record.trip.seed), record.snapshot);
                restored = true;
                shiftHud();
            } else if (config) game = new FerryEngine.Game(config);
        } catch {
            invalidSave = true;
        }
    }
    function pause(auto = false) {
        if (game.state !== 'playing') return;
        game.pause();
        const saved = checkpoint();
        music.pause();
        if (!auto) audio.play('pause');
        syncScreen();
        if (!saved) storageError();
    }
    function resume() {
        if (payment.open || guide.open || settings.open || route.open || game.state !== 'paused') return;
        if (!checkpoint()) return storageError();
        clearInput();
        prev = 0;
        game.resume();
        if (restored) playPort();
        else music.resume();
        restored = false;
        audio.play('confirm');
        syncScreen();
    }
    function drainEvents() {
        if (game.state === 'playing' && game.level.region !== playingPort) playPort();
        for (const event of game.events) {
            const { type, side } = event;
            view.notice(event, game.time);
            if (type === 'leak' || type === 'flip' || type === 'warning') music.duck();
            if (effects[type]) audio.play(effects[type]);
            if (type === 'warning') {
                audio.play(event.event.type === 'swell' ? 'ferryHorn' : 'ferryWatch');
                setText($('announce'), '即將出現' + eventName(event.event));
            }
            if (type === 'menu') {
                const item = dish(event.dish);
                audio.play('confirm');
                setText($('announce'), item.name + '上架，' + cookingTips[item.method]);
            }
            if (type === 'flip') setText($('announce'), dish(event.dish).name + '現在可以翻面');
            if (type === 'ready') {
                const recipe = dish(event.dish);
                setText($('announce'), recipe.name + (recipe.method === 'mix' ? '可以組合了' : '做好了'));
            }
            if (type === 'late') setText($('announce'), '客人催單，連單中斷');
            if (type === 'serve') setText($('announce'), '送達，營收 ' + game.revenue + ' 元');
            if (type === 'leak') setText($('announce'), side < 0 ? '左舷進水' : '右舷進水');
        }
        game.events.length = 0;
    }
    function press(key, button) {
        if (game.state !== 'playing' || guide.open || settings.open || held.has(key)) return;
        held.set(key, button);
        $(button).classList.add('pressed');
        if (button === 'act') {
            const action = game.action();
            if (game.act()) {
                if (['scoop','prepIce'].includes(action)) audio.play('ferryIce');
                if (['take','lift','combine'].includes(action)) audio.play('confirm');
                drainEvents();
                refresh();
            }
        }
    }
    function frame(now) {
        const dt = prev ? Math.max(0, Math.min((now - prev) / 1000, .25)) : 0;
        prev = now;
        if (game.state === 'playing') {
            game.step(dt, { dir: Number(pressed('right')) - Number(pressed('left')), pump: pressed('pump') });
            drainEvents();
            if (game.state === 'playing') {
                if (phase() === 'active' && game.time - checkpointTime >= .5 && !checkpoint()) { pause(true); requestAnimationFrame(frame); return; }
                refresh();
                draw();
            } else {
                music.pause();
                syncScreen();
            }
        } else if (game.state === 'ready' && !reduced && !guide.open && !settings.open && !route.open) {
            ambient += dt;
            draw();
        } else if (game.reason === 'flood' && capsize < 1 && !reduced && !guide.open && !settings.open && !route.open) {
            // The shift is already over. Only the scenery moves behind the retry button.
            capsize = Math.min(1, capsize + dt / .8);
            draw();
        }
        requestAnimationFrame(frame);
    }

    function openShift() {
        if (game.state === 'ready' && (phase() === 'pending' || phase() === 'paid')) {
            paymentPanel(phase() === 'paid' ? '本局已解鎖，繼續開攤不會再次收費。' : '可恢復原訂單，請勿重複付款。');
        } else if (game.state === 'ready' && (choices(game.level.id).length || needsUnlock())) choose(game.level.id);
        else retry();
    }
    function challenge() {
        if (game.state === 'ready' || game.state === 'won' && game.level.id === 5) start(null);
    }
    $('endless').addEventListener('click', challenge);
    $('challenge').addEventListener('click', challenge);
    $('start').addEventListener('click', openShift);
    $('retry').addEventListener('click', retry);
    $('pause').addEventListener('click', () => pause());
    $('resume').addEventListener('click', resume);
    $('home').addEventListener('click', () => {
        if (paying || payment.open || game.state === 'playing') return;
        if (phase() === 'active' && (!shift.synced() || !shift.save('free'))) return storageError();
        clearInput();
        view.clear();
        result = null;
        progress.reload();
        const config = menuFor(progress.access.selected);
        if (game.endless) game = new FerryEngine.Game(config);
        else game.reset(config);
        syncScreen();
        $('start').focus({ preventScroll: true });
    });
    function openDialog(dialog) {
        if (paying || payment.open) return;
        resumeAfterDialog = game.state === 'playing';
        if (resumeAfterDialog) pause(true);
        if (!payment.open) dialog.showModal();
    }
    $('preferences').addEventListener('click', () => openDialog(settings));
    $('help').addEventListener('click', () => {
        $('campaign-rule').hidden = !!game.endless;
        $('endless-rule').hidden = !game.endless && !progress.access.endless;
        setText($('guide-port'), game.level.port.name + ' · ' + game.level.name);
        $('recipes').replaceChildren(...game.config.menu.map(d =>
            element('div', '', d.name + ' $' + d.price + (d.bonus ? '（完美 +$' + d.bonus + '）' : '　') + descriptions[d.method])));
        openDialog(guide);
    });
    for (const dialog of [guide, settings]) dialog.addEventListener('close', () => {
        if (resumeAfterDialog) resume();
        resumeAfterDialog = false;
    });
    function syncSize() {
        const full = !!document.fullscreenElement || machine.classList.contains('expanded');
        $('fullscreen').setAttribute('aria-pressed', String(full));
        $('fullscreen').setAttribute('aria-label', full ? '離開全螢幕' : '全螢幕');
        $('fullscreen').title = (full ? '離開全螢幕' : '全螢幕') + ' (F)';
    }
    async function fullscreen() {
        if (machine.classList.contains('expanded')) machine.classList.remove('expanded');
        else if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
        else {
            try { await machine.requestFullscreen(); }
            catch { machine.classList.add('expanded'); }
        }
        syncSize();
    }
    document.addEventListener('fullscreenchange', syncSize);
    $('fullscreen').addEventListener('click', fullscreen);
    // A mouse click on a toolbar button should not steal the next Space press.
    for (const id of ['sound', 'fullscreen']) {
        $(id).addEventListener('click', e => {
            if (e.detail && game.state === 'playing') canvas.focus({ preventScroll: true });
        });
    }

    // Keys and fingers share the same release path. One finger can keep moving while
    // another taps to deliver a bowl, without browser-generated click doubling it.
    for (const node of document.querySelectorAll('.control')) {
        node.addEventListener('pointerdown', e => {
            if (e.button !== 0 || node.disabled) return;
            e.preventDefault();
            node.setPointerCapture(e.pointerId);
            press(e.pointerId, node.id);
        });
        node.addEventListener('lostpointercapture', e => release(e.pointerId));
        node.addEventListener('contextmenu', e => e.preventDefault());
        node.addEventListener('click', e => {
            if (e.detail === 0 && node.id === 'act') {
                press('accessible', 'act');
                release('accessible');
            }
        });
    }
    for (const name of ['pointerup','pointercancel']) window.addEventListener(name, e => release(e.pointerId));
    window.addEventListener('keydown', e => {
        if (payment.open || paying || route.open || guide.open || settings.open || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.code === 'Escape' && machine.classList.contains('expanded')) {
            machine.classList.remove('expanded');
            syncSize();
            return;
        }
        if (e.code === 'Space' || e.code === 'Enter') {
            const usingUi = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
            if (usingUi && !e.target.classList.contains('control') &&
                (game.state !== 'playing' || e.code === 'Enter' || e.target.matches(':focus-visible'))) return;
            if (game.state !== 'playing') {
                e.preventDefault();
                if (!e.repeat) game.state === 'paused' ? resume() : openShift();
                return;
            }
        }
        if (keys[e.code]) {
            e.preventDefault();
            if (!e.repeat) press(e.code, keys[e.code]);
        } else if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) {
            e.preventDefault();
            game.state === 'paused' ? resume() : pause();
        } else if (!e.repeat && e.code === 'KeyF') {
            e.preventDefault();
            fullscreen();
        } else if (!e.repeat && e.code === 'KeyR' && ['won','lost'].includes(game.state)) retry();
    });
    window.addEventListener('keyup', e => release(e.code));
    function loseFocus() {
        clearInput();
        resumeAfterDialog = false;
        pause(true);
    }
    window.addEventListener('blur', loseFocus);
    document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); });
    window.addEventListener('pagehide', loseFocus);
    restoreShift();
    syncScreen();
    if (invalidSave) storageError();
    else if (phase() === 'pending' || phase() === 'paid') openShift();
    requestAnimationFrame(frame);
    if (window.CashLinkArcade || document.readyState === 'complete') void gate.initialize();
    else window.addEventListener('load', () => { void gate.initialize(); }, { once: true });
})();
