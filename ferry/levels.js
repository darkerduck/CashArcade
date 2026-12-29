/* A signed order encodes side (− left, + right) and dish (1 or 2 on the local menu).
   Each wave starts with seconds since opening, then lists passengers in order. */
(function (root) {
    'use strict';
    const soup = Object.freeze({ id: 'soup', method: 'boil', name: '魚丸湯', price: 50, seconds: 2.8, bonus: 0 });
    const agei = Object.freeze({ id: 'agei', method: 'steam', name: '阿給', price: 70, seconds: 3.6, bonus: 20, window: 1.6 });
    const local = Object.freeze([soup, agei]);
    const levels = [
        {
            id: 1, name: '第一碗湯', lesson: '在中央煮湯，煮好再按一次端湯。先往左送，讓較重的一側減重。',
            target: 400, extra: 620, dry: 30, patience: 25, water: 0,
            menu: [soup], opening: [-1,-1,-1,1],
            waves: [[12,1],[18,-1],[24,-1],[30,1],[36,1],[42,-1],[48,1],[54,-1],[60,-1],[66,1],[72,1],[78,-1],[84,1]],
        },
        {
            id: 2, name: '誰先下船', lesson: '左鍋煮湯，右籠蒸阿給。先送左邊的阿給，避免右邊客人下船後左舷進水。',
            target: 470, extra: 730, dry: 25, patience: 23, water: 0,
            menu: local, opening: [-2,-2,-2,1],
            waves: [[10,1],[15,-1],[21,2],[27,-2],[33,-1,2],[42,1],[47,2],[52,-2],[58,-1],[64,1],[70,-2],[76,2],[82,-1]],
        },
        {
            id: 3, name: '冰桶壓艙', lesson: '左舷一開攤就進水。趁煮湯時把冰桶搬到右舷，等左側人少了再搬回中央。',
            target: 550, extra: 820, dry: 20, patience: 22, water: 0,
            menu: local, opening: [-1,-2,-1,-2],
            waves: [[8,2],[13,-1],[18,-2],[23,-1],[29,2,1],[35,2],[40,1],[45,-1],[50,2],[55,-2],[60,-1,-2],[67,1],[73,2],[80,-1]],
        },
        {
            id: 4, name: '趁熱抽水', lesson: '開攤時船艙有 55% 積水。下料後往右走到幫浦，按住抽水。回正只會止住進水。',
            target: 640, extra: 910, dry: 15, patience: 20, water: .55,
            menu: local, opening: [-1,2,1,-2],
            waves: [[8,2],[13,1],[18,1],[24,-1,-2],[30,-2],[36,1],[40,-1],[45,2,1],[52,-2],[57,-1],[63,-2],[68,2],[73,1,-1],[81,2]],
        },
        {
            id: 5, name: '兩舷滿座', lesson: '客人會分批從兩側登船。兩座爐台可以一起煮，留意下一批登船的方向，提早配重。',
            target: 750, extra: 1050, dry: 10, patience: 18, water: 0,
            menu: local, opening: [-1,2,-2,1],
            waves: [[7,-2,-1,-2],[16,1,2,1],[25,-1,-2],[34,2,1,2],[43,-2,-1,-1],[52,1,2],[61,-1,-2,-1],[70,2,1,2],[80,-2,-1]],
        },
    ];
    function region(name, short, theme, color, menu) {
        return Object.freeze({ name, short, theme, color, menu: Object.freeze(menu.map(Object.freeze)) });
    }
    function dish(id, name, price, seconds, method, bonus = 20, window = 1.5) {
        return { id, name, price, seconds, method, bonus, window };
    }
    const regions = Object.freeze([
        region('淡水漁人碼頭', '淡水', '平衡', '#ffb76d', local),
        region('基隆廟口', '基隆', '暴雨', '#75dfff', [
            dish('tempura', '天婦羅', 75, 3.1, 'fry'),
            dish('snow', '泡泡冰', 90, 1.4, 'ice', 20, 2),
        ]),
        region('台中梧棲', '梧棲', '強風', '#91efd3', [
            dish('squid', '烤魷魚', 90, 3.8, 'grill'),
            dish('tea', '珍珠奶茶', 75, 2.5, 'mix'),
        ]),
        region('台南安平', '安平', '船浪', '#ff9e80', [
            dish('shrimp', '蝦捲', 85, 3.2, 'fry'),
            dish('beef', '牛肉湯', 80, 3.8, 'batch', 10, 2),
        ]),
        region('高雄愛河', '高雄', '團客', '#ff9ed6', [
            dish('papaya', '木瓜牛奶', 80, 2.4, 'mix'),
            dish('sausage', '烤香腸', 80, 3.5, 'grill'),
        ]),
        region('澎湖花火節', '澎湖', '花火', '#ccb5ff', [
            dish('cactus', '仙人掌冰', 95, 1.5, 'ice', 20, 2),
            dish('cake', '黑糖糕', 75, 2.7, 'steam'),
        ]),
    ]);
    const recipes = Object.freeze(regions.flatMap(r => r.menu));
    const descriptions = Object.freeze({
        fry: '油炸完成後趁綠條未退按起鍋，直接端餐。',
        ice: '在冰攤按備冰，去冰桶取冰，再回攤放冰。做好後趁綠條未退取餐。',
        grill: '下料後等提示翻面，再取餐。錯過翻面仍可送餐。',
        mix: '調好基底後按組合，趁綠條未退可加價。再按一次取餐。',
        batch: '每鍋可分兩碗，有人點單就能取用第二碗。',
        steam: '蒸好後趁綠條未退取餐可加價。',
        boil: '下料後可以離開，煮好再回來取餐。',
    });

    // The first five nights retain their original schedules. Later departures
    // have hand-authored party sizes, local menus, weather and crowd cues.
    const traffic = {
        pier: [[7,-1],[12,2],[17,1],[21,-2],[26,-1,2],[33,1],[37,-2],[42,1],[47,-1,-2],[54,2],[60,-1],[65,1],[70,-2,1],[77,2],[82,-1]],
        rush: [[6,2,1],[13,-1,-2],[19,-1],[24,2],[29,1,2],[36,-2],[40,-1,-2],[46,1],[51,2,1],[58,-1],[62,-2,-1],[69,1,2],[76,-1],[82,2]],
        swap: [[6,-2,-1],[12,1],[17,1,2],[24,-2,-1],[30,2],[34,1],[39,-1,-2],[45,2,1],[51,-1],[56,-2],[61,1,2],[69,-2,-1],[76,1,2],[82,-2]],
        groups: [[7,-1,-2,-1],[16,2,1,2],[24,-2,-1],[32,1,2,1],[41,-2,-1,-2],[50,2,1],[58,-1,-2,-1],[68,1,2,1],[78,-2,-1]],
        festival: [[6,-2,1],[14,1,-1],[21,2,-2],[28,-1,-2],[36,1,2],[43,-1,2],[51,1,-2],[58,-2,-1],[65,2,1],[72,-1,2],[80,-2,1]],
    };
    const rain = (at, duration, power) => ({ type: 'rain', at, duration, power, side: 0 });
    const wind = (at, side, duration = 7) => ({ type: 'wind', at, duration, side, power: 2 });
    const swell = (at, side, power = 3) => ({ type: 'swell', at, duration: 3, side, power });
    const flare = (at, side, power = 2) => ({ type: 'flare', at, duration: 3, power, side });
    const lateOrder = (at, side, ...orders) => ({ type: 'tour', at, side, duration: 2, orders });

    function night(name, lesson, target, extra, dry, opening, schedule, events, water = 0) {
        const id = levels.length + 1;
        const port = regions[Math.floor((id - 1) / 5)];
        levels.push({ id, name, lesson, target, extra, dry, menu: port.menu, opening,
            waves: typeof schedule === 'string' ? traffic[schedule] : schedule,
            events, water, patience: 27 - Math.floor((id - 1) / 5) - ((id - 1) % 5) });
    }
    const even = [-1,2,-2,1];

    night('油鍋初開', '天婦羅炸好就按起鍋。泡泡冰先到攤位備冰，去冰桶取冰再回攤放冰。', 600, 900, 25,
        [-1,1,-1,2], 'pier', [rain(20,10,.018), rain(58,10,.02)]);
    night('雨打燈籠', '下雨時即使平衡也會積水。鍋子能自己煮，趁空檔去幫浦抽水。', 660, 950, 20,
        even, 'rush', [rain(9,16,.022), rain(38,14,.024), rain(65,12,.026)]);
    night('冰桶兩用', '冰桶在右舷。可先搬回中央縮短取冰路程，也可留在右側抵住左舷客人。', 690, 970, 18,
        [-2,-1,-2,1], 'swap', [rain(13,18,.025), rain(50,19,.024)]);
    night('雨停的空檔', '開局就有積水。留意三波陣雨，雨停時把水位降下來。', 720, 1000, 15,
        even, 'pier', [rain(6,12,.028),rain(33,14,.027),rain(62,16,.028)], .23);
    night('雨中包船', '旅行團輪流從兩側上船。先送重側的單，再趁雨歇排水。', 760, 1060, 12,
        [-1,2,-2,1], 'groups', [rain(10,15,.027),rain(35,20,.026),rain(63,14,.03)]);

    night('看旗辨風', '風旗指向受力的一側。側風相當於多兩人重，先搬桶到反方向。', 660, 940, 24,
        even, 'pier', [wind(13,1),wind(40,1),wind(68,1)]);
    night('炭火與海風', '等烤架提示翻面再按互動，烤好後取餐。錯過翻面仍能以原價出售。', 720, 990, 20,
        [-1,1,-1,1], 'swap', [wind(9,-1),wind(29,1),wind(52,-1),wind(73,1)]);
    night('珍珠加滿', '調好茶底後按組合加入珍珠，再取餐。可趁等茶時先顧烤架。', 750, 1040, 18,
        [2,-2,2,-1], 'rush', [wind(12,1,9),wind(32,-1,9),wind(56,1,8),wind(75,-1)]);
    night('風向急轉', '旗子預告下次風向。風一反轉，先前的配重可能讓船更斜。', 780, 1070, 15,
        even, 'pier', [wind(9,-1,8),wind(17,1),wind(37,1,8),wind(45,-1),wind(65,-1),wind(72,1)]);
    night('搶風出餐', '強風交替，利用兩陣風之間的空檔抽水。接近打烊仍有一波側風。', 820, 1120, 12,
        even, 'swap', [wind(6,1),wind(14,-1),wind(26,1),wind(38,-1),wind(49,1),wind(56,-1),wind(70,1),wind(80,-1)]);

    night('汽笛初響', '汽笛響起後留意船浪方向，短時間內船身會向該側下沉。', 690, 980, 22,
        even, 'pier', [swell(15,1),swell(41,-1),swell(68,1)]);
    night('一鍋兩碗', '牛肉湯每鍋兩碗。送完一份可回來取第二碗，不用再等烹煮。', 760, 1050, 20,
        [-2,2,-2,1], 'rush', [swell(9,-1),swell(30,1),swell(54,1),swell(77,-1)]);
    night('浪前配重', '浪從左側壓下時，先把冰桶搬到右舷。船浪過後記得重新配重。', 810, 1080, 17,
        [-1,1,-2,-1], 'swap', [swell(7,-1),swell(22,-1),swell(43,1),swell(60,-1),swell(78,1)]);
    night('金黃蝦捲', '蝦捲炸好就起鍋，留意船浪倒數，再決定先送餐或抽水。', 850, 1140, 15,
        [1,-1,1,-2], 'rush', [swell(8,1),swell(22,-1),swell(35,1),swell(49,1),swell(62,-1),swell(77,-1)]);
    night('兩船交會', '兩側船浪會接連抵達。別把冰桶忘在外側，第二道浪會從另一邊來。', 890, 1200, 12,
        even, 'swap', [swell(9,-1),swell(13,1),swell(31,1),swell(35,-1),swell(54,-1),swell(58,1),swell(75,1),swell(79,-1)]);

    night('愛河接團', '觀光團整批登船。先做木瓜牛奶和香腸，往客人多的一側送餐。', 740, 1030, 22,
        [-1,-2], 'groups', [lateOrder(4,1,1,2,1)]);
    night('烤架開張', '香腸要在火候條亮起時翻面。先處理現有訂單，團客一登船就能送下一份。', 780, 1070, 19,
        [-2,2,-2,2], 'rush', [lateOrder(9,-1,2,2),lateOrder(32,1,2,2),lateOrder(58,-1,2,2)]);
    night('分批點餐', '團客登船會先看菜單，再分批點餐。等候點餐的客人也有重量。', 810, 1110, 17,
        even, 'pier', [lateOrder(7,1,1,2,1),lateOrder(24,-1,2,1,2),lateOrder(43,1,2,1,1),lateOrder(67,-1,1,2,2)]);
    night('團客空檔', '船艙有積水，掌握兩批人之間的時間把水抽掉。', 850, 1140, 15,
        even, 'groups', [lateOrder(11,1,2,1),lateOrder(29,-1,1,1),lateOrder(54,1,2,2),lateOrder(72,-1,1,2)], .36);
    night('兩岸接力', '兩側團客交替出現。留意登船預告，先送重側的餐，再看新訂單。', 890, 1170, 12,
        even, 'swap', [lateOrder(6,1,1,2,2),lateOrder(19,-1,2,1,1),lateOrder(33,1,2,1,2),lateOrder(46,-1,1,2,1),lateOrder(59,1,2,1,2),lateOrder(72,-1,1,2,1)]);

    night('冰攤開張', '先在冰攤備冰，走到冰桶旁按取冰，再回冰攤放冰。搬近冰桶能省下腳程。', 740, 1020, 22,
        [-1,1,-2,2], 'pier', []);
    night('第一發煙火', '看客人指向哪側，煙火升空後他們會帶著訂單移動。可以先配重再出餐。', 780, 1050, 20,
        [-1,-2,-2,1], 'festival', [flare(10,1),flare(38,-1),flare(66,1)]);
    night('整團來訂冰', '右舷整團訂冰，左邊等黑糖糕。準備好餐點後留意客人跟著煙火移動。', 810, 1080, 17,
        [-2,-2,1,1], [[4,1,1],[11,-2,-2],[19,1,1],[27,-2,1],[36,-2,-2],[45,1,1,1],[55,-2,-2],[64,1,1],[73,-2,1],[81,-2,1]],
        [flare(15,1),flare(32,-1),flare(51,1),flare(72,-1)]);
    night('花火空檔', '帶著積水開攤。煙火停歇時把水抽乾，下一波人潮又會往另一側移動。', 850, 1120, 15,
        even, 'festival', [flare(8,-1),flare(23,1),flare(39,-1),flare(55,1),flare(73,-1)], .32);
    night('壓軸連發', '人群跟著煙火左右移動。先確認客人的新位置，再把料理送到正確的一側。', 900, 1180, 12,
        even, 'festival', [flare(7,1),flare(15,-1),flare(24,1),flare(34,-1),flare(43,1),flare(52,-1),flare(62,1),flare(71,-1),flare(81,1)]);

    for (const level of levels) {
        level.duration = 90;
        level.region = Math.floor((level.id - 1) / 5);
        level.port = regions[level.region];
        level.events ||= [];
        for (const event of level.events) {
            if (event.orders) Object.freeze(event.orders);
            Object.freeze(event);
        }
        Object.freeze(level.events);
        Object.freeze(level.menu);
        Object.freeze(level.opening);
        level.waves.forEach(Object.freeze);
        Object.freeze(level.waves);
        Object.freeze(level);
    }
    Object.freeze(levels);

    function unlockedDishes(unlocked) {
        return regions.slice(0, Math.ceil(unlocked / 5)).flatMap(r => r.menu);
    }
    function options(unlocked = local, id = 1) {
        const locals = levels[id - 1].port.menu;
        return unlocked.filter(d => !locals.some(item => item.id === d.id));
    }
    function prepare(id, special = null) {
        const level = levels[id - 1];
        if (!level || level.id !== id) throw new RangeError('Unknown ferry level');
        if (special && !options([special], id).length) throw new RangeError('Already a local dish');
        // The introductory soup tutorial becomes a full local menu on a return visit with a signature.
        const dishes = special ? [...level.port.menu, special] : level.menu;
        const positions = [[480], [430,530], [408,480,552]][dishes.length - 1];
        const menu = dishes.map((dish, i) => Object.freeze({ ...dish, x: positions[i] }));
        const fullIntro = !!special && level.menu.length === 1;
        let lesson = level.lesson;
        if (fullIntro) lesson = '左鍋煮魚丸湯，中間蒸阿給，右邊做招牌菜。先往左送，讓較重的一側減重。';
        if (special && id === 2) lesson = lesson.replace('右籠', '中間蒸籠');
        return Object.freeze({ level, menu: Object.freeze(menu), signature: special?.id || '', fullIntro, lesson });
    }
    const events = Object.freeze({ rain, wind, swell, flare, tour: lateOrder });
    const api = Object.freeze({ levels, local, regions, recipes, descriptions, unlockedDishes, options, prepare, events });
    root.FerryLevels = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
