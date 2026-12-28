/* Afterglow: level data builder. Coordinates use upward-positive height y; x is sign left edge, y is sign top edge. */
(function (root) {
    'use strict';

    const W = 420;
    const CHUNK_H = 500;
    const LAYER_H = 100;
    const JUNCTION_CX = 210;
    const JUNCTION_W = 190;
    const GLYPHS = Object.freeze(['circle', 'moon', 'cup', 'star']);
    const L = { dir: 'left' }, G = { dir: 'right' }, U = { dir: 'up' }, ON = { on: true };

    // 招牌：[種類, 中心 x, 寬, 層, 選項]；底片 films：[x, 層]；飛蛾 moths：[x, 層]
    const CHUNKS = {
        // ── 普通招牌
        p1: { signs: [['plain', 210, 170, 1], ['plain', 150, 150, 2], ['plain', 270, 150, 3], ['plain', 190, 150, 4]], films: [[375, 3.7]] },
        p2: { signs: [['plain', 120, 140, 1], ['plain', 280, 140, 2], ['plain', 130, 140, 3], ['plain', 290, 130, 4]], films: [[45, 3.7]] },
        p3: { signs: [['plain', 210, 240, 1], ['plain', 340, 110, 2], ['plain', 180, 200, 3], ['plain', 90, 110, 4]], films: [[340, 2.8]] },
        p4: { signs: [['plain', 90, 110, 1], ['plain', 330, 110, 1.5], ['plain', 210, 120, 2.6], ['plain', 80, 100, 3.7], ['plain', 340, 100, 3.7]], films: [[60, 4.6]] },
        p5: { signs: [['plain', 210, 280, 1], ['plain', 210, 90, 2], ['plain', 210, 280, 3], ['plain', 110, 90, 4], ['plain', 320, 90, 4]], films: [[370, 4.5]] },
        p6: { signs: [['plain', 320, 120, 1], ['plain', 110, 120, 1.8], ['plain', 310, 110, 2.7], ['plain', 100, 110, 3.6], ['plain', 250, 100, 4.3]], films: [[60, 2.7]] },
        // ── 紅色招牌：亮著才會傷人
        d1: { signs: [['plain', 130, 130, 1], ['danger', 320, 110, 1], ['plain', 300, 130, 2], ['danger', 110, 110, 2], ['plain', 130, 130, 3], ['danger', 320, 110, 3], ['plain', 290, 130, 4]] },
        d2: { signs: [['plain', 210, 200, 1], ['danger', 210, 90, 2], ['plain', 80, 100, 2], ['plain', 340, 100, 2], ['plain', 210, 170, 3.1], ['danger', 90, 90, 4.1], ['plain', 270, 120, 4.1]], films: [[50, 3]] },
        d3: { signs: [['plain', 100, 120, 1], ['danger', 225, 60, 1.1], ['plain', 330, 110, 1.9], ['danger', 215, 70, 2.7], ['plain', 90, 110, 2.9], ['plain', 320, 120, 3.8], ['danger', 180, 70, 4]], films: [[370, 4.5]] },
        // ── 變電箱：點亮一次就永遠亮，而且可以從下方穿過
        x1: { signs: [['plain', 130, 140, 1], ['transformer', 210, 120, 2], ['plain', 320, 120, 3], ['plain', 140, 130, 4]] },
        x2: { signs: [['danger', 110, 120, 1], ['plain', 310, 130, 1], ['transformer', 210, 110, 2], ['danger', 330, 110, 3], ['plain', 100, 120, 3], ['plain', 260, 120, 4]], films: [[375, 3.7]] },
        // ── 側向箭頭：落地時把你射向一邊
        a1: { signs: [['arrow', 90, 110, 1, G], ['plain', 325, 130, 2], ['arrow', 330, 110, 3, L], ['plain', 95, 130, 4]] },
        a2: { signs: [['plain', 210, 130, 1], ['arrow', 80, 100, 2, G], ['plain', 330, 110, 3], ['plain', 200, 120, 4]], films: [[45, 3.2]] },
        a3: { signs: [['arrow', 340, 110, 1.2, L], ['plain', 90, 120, 2.2], ['danger', 215, 80, 2.4], ['arrow', 90, 110, 3.3, G], ['plain', 325, 120, 4.2]], films: [[375, 3.2]] },
        // ── 向上箭頭：一次跳約 3.7 層，途中的招牌要保持暗的
        u1: { signs: [['arrow', 210, 120, 1, U], ['plain', 100, 110, 2.1], ['plain', 320, 110, 3.1], ['plain', 210, 150, 4.2]] },
        u2: { signs: [['plain', 110, 120, 1], ['arrow', 310, 110, 1.8, U], ['danger', 310, 120, 3], ['plain', 110, 120, 3], ['plain', 250, 150, 4.2]], films: [[375, 4.4]] },
        // ── 接觸不良：亮 0.42 秒、滅 0.26 秒、再亮 0.52 秒
        f1: { signs: [['flicker', 210, 170, 1], ['flicker', 140, 150, 2], ['plain', 280, 150, 3], ['flicker', 170, 150, 4]], films: [[375, 3.7]] },
        f2: { signs: [['flicker', 110, 130, 1], ['flicker', 300, 130, 2], ['flicker', 120, 130, 3], ['flicker', 300, 130, 4]], films: [[45, 2.6]] },
        f3: { signs: [['flicker', 320, 120, 1], ['danger', 180, 80, 1.3], ['flicker', 100, 120, 2.1], ['danger', 240, 70, 3], ['plain', 330, 110, 3.1], ['flicker', 150, 120, 4.1]], films: [[60, 3.3]] },
        // ── OPEN / CLOSED：每碰一次光就切換，不會自己熄滅
        t1: { signs: [['plain', 210, 180, 1], ['toggle', 210, 392, 2.9, ON], ['plain', 280, 140, 4]] },
        t2: { signs: [['toggle', 110, 130, 1], ['toggle', 310, 130, 2], ['toggle', 110, 130, 3], ['toggle', 310, 130, 4]], films: [[45, 4.2]] },
        t3: { signs: [['plain', 120, 150, 1], ['danger', 320, 100, 1], ['toggle', 210, 392, 2.9, ON], ['toggle', 120, 150, 4]], films: [[45, 3.6]] },
        t4: { signs: [['toggle', 210, 140, 1], ['danger', 60, 80, 1.2], ['danger', 360, 80, 1.2], ['plain', 100, 120, 2], ['toggle', 300, 200, 3, ON], ['plain', 100, 120, 3.2], ['plain', 280, 130, 4.1]], films: [[375, 3.8]] },
        // ── 飛蛾：飛向附近最亮的招牌，停上去後加速吃光
        m1: { signs: [['plain', 120, 140, 1], ['plain', 300, 140, 2], ['plain', 130, 140, 3], ['plain', 290, 140, 4]], moths: [[300, 2.06], [290, 4.06]] },
        m2: { signs: [['plain', 320, 120, 1], ['plain', 110, 120, 2], ['transformer', 310, 100, 3], ['plain', 130, 120, 4]], moths: [[110, 2.06], [130, 4.06]], films: [[375, 3.9]] },
        m3: { signs: [['arrow', 90, 110, 1, G], ['plain', 320, 120, 2], ['flicker', 130, 130, 3], ['plain', 300, 120, 4]], moths: [[320, 2.06]], films: [[45, 3.8]] },
    };

    const LEVEL_DEFS = [
        { id: 'n1', name: '第一盞燈', zone: '夜市口', tip: '越過招牌後輕點放光，它就會接住你。', chunks: ['p1', 'p2', 'p5'], dawnSpeed: 20, dawnGap: 760 },
        { id: 'n2', name: '騎樓之間', zone: '夜市口', tip: '順路收集底片，三張到齊多一顆星。', chunks: ['p2', 'p3', 'p5', 'p4'], dawnSpeed: 24, dawnGap: 720 },
        { id: 'n3', name: '紅燈區段', zone: '夜市口', tip: '紅色招牌亮著才會電人。點亮前先看腳下。', chunks: ['p1', 'd1', 'd2', '-d3', 'p5'], dawnSpeed: 26, dawnGap: 700 },
        { id: 'n4', name: '變電箱', zone: '夜市口', tip: '變電箱點亮後永遠亮著，是你的安全網。', chunks: ['x1', '-d2', 'x2', 'p4', '-d3'], dawnSpeed: 28, dawnGap: 680 },
        { id: 'b1', name: '單行道', zone: '霓虹大道', tip: '箭頭會把你射向一邊，落地前先想好下一站。', chunks: ['a1', '-p3', 'a2', '-a1', 'a3'], dawnSpeed: 28, dawnGap: 680 },
        { id: 'b2', name: '直達電梯', zone: '霓虹大道', tip: '向上箭頭一次跳過三層，途中別點亮任何東西。', chunks: ['u1', 'a2', '-u2', '-p4', 'u2'], dawnSpeed: 30, dawnGap: 660 },
        { id: 'b3', name: '接觸不良', zone: '霓虹大道', tip: '閃爍燈管會斷電一下。越晚點亮越安全。', chunks: ['f1', '-d1', 'f2', 'x1', '-f3'], dawnSpeed: 30, dawnGap: 660 },
        { id: 'b4', name: '大道盡頭', zone: '霓虹大道', tip: '箭頭、閃爍、紅燈一起來。', chunks: ['f2', 'u1', 'a3', '-f3', 'x2', 'u2'], dawnSpeed: 32, dawnGap: 650 },
        { id: 'r1', name: '營業中', zone: '天線區', tip: '長按能照到頭頂：先關掉擋路的招牌，再穿過去。', chunks: ['t2', '-p3', 't1', 'x1', 't3'], dawnSpeed: 26, dawnGap: 680 },
        { id: 'r2', name: '趨光', zone: '天線區', tip: '飛蛾會偷走最亮的光。落地要快，或用別的光引開牠。', chunks: ['m1', '-p6', 'm2', '-m1', 'm3'], dawnSpeed: 30, dawnGap: 660 },
        { id: 'r3', name: '打烊前夕', zone: '天線區', tip: '每一次放光都會改變招牌的狀態。', chunks: ['t4', 'm3', 't3', '-f3', '-t4', 'm2'], dawnSpeed: 30, dawnGap: 660 },
        { id: 'r4', name: '天亮之前', zone: '天線區', tip: '最後一棟樓。把整條街點亮，再離開。', chunks: ['p6', '-a3', 't1', 'f3', '-m2', 'u2', '-t4'], dawnSpeed: 32, dawnGap: 650 },
    ];

    const flip = opt => (opt?.dir === 'left' ? { ...opt, dir: 'right' } : opt?.dir === 'right' ? { ...opt, dir: 'left' } : opt);

    function buildLevel(def) {
        const signs = [], films = [], moths = [];
        def.chunks.forEach((spec, n) => {
            const mirrored = spec.startsWith('-');
            const source = CHUNKS[mirrored ? spec.slice(1) : spec];
            if (!source) throw new Error('Unknown Afterglow chunk: ' + spec);
            const base = n * CHUNK_H, mx = x => (mirrored ? W - x : x), y = layer => Math.round(base + layer * LAYER_H);
            for (const [kind, cx, w, layer, opt] of source.signs) signs.push({ kind, x: mx(cx) - w / 2, w, y: y(layer), ...(mirrored ? flip(opt) : opt) });
            for (const [x, layer] of source.films || []) films.push(Object.freeze({ x: mx(x), y: y(layer) }));
            for (const [x, layer] of source.moths || []) moths.push(Object.freeze({ x: mx(x), y: y(layer) }));
            if (n < def.chunks.length - 1) signs.push({ kind: 'plain', x: JUNCTION_CX - JUNCTION_W / 2, w: JUNCTION_W, y: base + CHUNK_H });
        });
        signs.sort((a, b) => a.y - b.y || a.x - b.x);
        // 每關最多三張底片：平均取前、中、後段。
        const pick = films.length <= 3 ? films : [films[0], films[Math.floor(films.length / 2)], films[films.length - 1]];
        return Object.freeze({
            id: def.id, name: def.name, zone: def.zone, tip: def.tip, goal: def.chunks.length * CHUNK_H,
            dawnSpeed: def.dawnSpeed, dawnGap: def.dawnGap,
            signs: Object.freeze(signs.map((s, id) => Object.freeze({ id, ...s, glyph: GLYPHS[id % GLYPHS.length] }))),
            films: Object.freeze(pick), moths: Object.freeze(moths),
        });
    }

    const LEVELS = Object.freeze(LEVEL_DEFS.map(buildLevel));
    const api = Object.freeze({ W, CHUNK_H, LAYER_H, CHUNKS, LEVEL_DEFS, GLYPHS, LEVELS, buildLevel });
    root.AfterglowLevels = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
