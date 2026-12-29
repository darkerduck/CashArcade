/* Night market crew. Each frame uses a 22 by 32 pixel grid, anchored at the feet. */
(function (root) {
    'use strict';

    const inks = {
        '#': '#201635', '~': '#492647', '*': '#fffdf6', W: '#fff0cc', V: '#adc5ea',
        R: '#ff504d', r: '#ba2148', Y: '#ffdb64', y: '#f59042', M: '#f57165',
        X: '#4a477c', x: '#322952', T: '#abfff8', t: '#46b6d3',
    };
    // Base, shadow and reflected light for skin, hair and clothing.
    const skin = [
        ['#ffbf83', '#d77362', '#ffe0a1'],
        ['#e99a67', '#b45551', '#ffbf78'],
        ['#ffd09b', '#e58671', '#ffe3b1'],
    ];
    const hair = {
        cocoa: ['#6e3a40','#422345','#c87051'],
        midnight: ['#38305b','#292042','#776491'],
        lilac: ['#8958ac','#573475','#dd95c0'],
        honey: ['#ee9942','#a44932','#ffe38a'],
        copper: ['#c25d3e','#743143','#ffa851'],
        blue: ['#3c557f','#293258','#51a1b8'],
        silver: ['#d2cde0','#807699','#fff9e3'],
    };
    const shirts = {
        cream: ['#fff3cf','#a1b5df','#ffffff'],
        cyan: ['#32c6c2','#246098','#95ffdf'],
        coral: ['#ff6374','#af3157','#ffac90'],
        lime: ['#97c753','#397859','#e1f674'],
        lapis: ['#547ad6','#394690','#91dffd'],
        violet: ['#a073df','#6041ac','#ebb2ff'],
        gold: ['#ffbc3d','#c65b33','#ffef96'],
        mint: ['#4dba98','#2d746f','#9aefc5'],
        rose: ['#ea76b9','#974673','#ffd1dd'],
    };
    function palette(tone, haircut, coat) {
        const [s,d,l] = skin[tone], [H,h,L] = hair[haircut], [J,j,K] = shirts[coat];
        return { ...inks, s,d,l,H,h,L,J,j,K };
    }
    const costumes = [
        palette(0,'midnight','cyan'), palette(2,'copper','coral'),
        palette(1,'blue','gold'), palette(2,'midnight','violet'),
        palette(0,'honey','lapis'), palette(2,'lilac','mint'),
        palette(0,'silver','lime'), palette(1,'cocoa','rose'),
        palette(0,'cocoa','cream'),
    ];
    const CHEF = 8;
    const face = [
        '...############.',
        '..#dssssssssssl#',
        '..#dlllllllllll#',
        '..#dssssssssssl#',
        '.##dssssssssssl#',
        '#lsdssssssssssl#',
        '#sddssMMsssssMM#',
        '.##dsssssssssss#',
        '...##dsssssssd#.',
        '.....#########..',
    ];
    const fringe = [
        // Swept fringe
        '.....##..###',
        '...##HH##HLH###',
        '..#HHHHHHHHHHLH##',
        '.#hHHHLLHHHHHHHLH#',
        '.#hHHHHHHHhhHHHHH#',
        '#hHHHHHHhhd#hhHH#',
        '#hHHHhhhddssdd##',
        '#hhHH#ddssssss',
        '.#hhH#',
        '..###',
    ];
    const bangs = [
        '.....########',
        '...##HHHHHLLL##',
        '..#hHHHHHHHHHHL#',
        '.#hHHHHLLHHLLHHL#',
        '.#hHHLHHHHHHHHHH#',
        '#hHHHHHHHHHHHHHHH#',
        '#hHHHHHhHHHhHHhHH#',
        '#hhHHH#d#hh#d#d##',
        '#hhHH#ssd##ssssd',
        '.#hHH#',
        '..#hH#',
        '...##',
    ];
    const part = [
        '........##',
        '....####HH###',
        '..##HHHHHHHLL##',
        '.#hHHHLLHHHHHHL#',
        '.#HHLLHHHHHHHHHL#',
        '#hHHHHHHHHhHHHHHH#',
        '#hHHHHHHHhd#HHHHH#',
        '#hHHHHHhhdssd#hhh#',
        '.#HHH##dssssssd##',
        '.#hHH#',
        '..#hH#',
        '...##',
    ];
    const toque = [
        '........######',
        '...#####******####',
        '..#****W**********#',
        '.#*****************#',
        '.#V***W*******W****#',
        '.#VV**W**W***W****W#',
        '..##VVW**W***W***##',
        '....#VWWWWWWWWWW*#',
        '....#rrRRRYYRRRRR#',
        '..###rRRRRRRRRRRR#',
        '.#RRr#########rr##',
        '#Rr#hhHHhh#dss##',
        '.##.#hHH#',
        '.#R#.#hh#',
        '#rR#..##',
        '.##',
    ];
    const tee = [
        '..###ddd###',
        '.#JJ#sss#JK#',
        '#jJJJ###JJJK#',
        '#jJJJJJJJJJK#',
        '#jJJJJJJJJJK#',
        '#jJJJJJJJJJJ#',
        '#jjJJJJJJJJj#',
        '.#jjjjjjjjj#',
        '..#########',
    ];
    const apron = [
        '#rRRRRRRR#',
        '.#rR##RR#',
        '.R#RYR#R',
        '.R.#r#.R',
        '.RRRRRRR',
        '.rRRWWRR',
        'rrRRRRRRR',
        'rrRRRRRRR',
        'rrrRRRRRr',
        '#########',
    ];

    function paint(ctx, kind, stride, angry, carrying, blink) {
        const colors = costumes[kind];
        function stamp(x, y, rows) {
            for (let j = 0; j < rows.length; j++) {
                const row = rows[j];
                for (let i = 0; i < row.length;) {
                    const key = row[i], start = i++;
                    while (row[i] === key) i++;
                    if (key === '.') continue;
                    ctx.fillStyle = colors[key];
                    ctx.fillRect(x + start, y + j, i - start, 1);
                }
            }
        }
        const lift = Math.abs(stride);
        // Shoes stay on the deck while the upper body moves.
        for (const side of [-1, 1]) {
            const step = stride * side;
            stamp(8 + side * 3 + step * 2, step < 0 ? 25 : 26,
                ['#####','#xXX#','#xxX#','#xxx##','#xXVV#','######']);
        }
        ctx.save();
        ctx.translate(0, -lift);
        if (kind === 1 || kind === 3 || kind === 5) {
            stamp(2, 9, [
                '.#hhhhhhhhhhhhhh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hHHHHHHHHHHHHhHh#',
                '#hhHHhhhhhhhhhhHh#',
                '.#hhhhhhhhhhhhhh#',
                '..##############',
            ]);
        }
        if (stride) stamp(5, 24, ['#xxxx#xxXxx#','#xxXx##xXxx#','#xXX#..#xXX#']);
        stamp(5, 18, tee);
        if (kind === CHEF) stamp(7, 18, apron);
        else if (kind === 1 || kind === 5 || kind === 7) {
            stamp(8, 19, ['W..#..W','WW#.#WW','.W...W.','...Y...','...W...','...Y...']);
            stamp(5, 25, ['.jJJJJJJJJJj.','#jjJjJJJjJjj#','#############']);
        } else if (kind === 0 || kind === 6) {
            stamp(7, 22, ['KKKKKKKKK','.........','jKKKKKKKK']);
        } else {
            stamp(7, 19, ['VK.....KV','.VK...KV.','..VKKKV..','...VVV...','....Y....']);
        }
        if (carrying) {
            stamp(15, 19, ['.###.', '#JJK#','#JJK#','#jKK##','.#ssl#','.###.']);
            stamp(4, 20, ['.###','#JJK#','#JJK#####','#jJJK#ssl#','.jjJV#dss#','..#######']);
        } else {
            stamp(14 - stride, 20, ['.###','#JJK#','#JJK#','#jjj#','#dsl#','#dss#','.###']);
            stamp(3 + stride, 20, ['..###','.#JJK#','#jJJK#','#jJJ#','#jjj#','#dsl#','#dss#','.###']);
        }
        stamp(3, 9, face);
        if (kind === CHEF) {
            stamp(0, 0, toque);
        } else {
            if (kind === 3) {
                const bun = ['.####.','#HHLL#','#hHHH#','#hhhH#','.####.'];
                stamp(1, 3, bun);
                stamp(14, 3, bun);
            }
            stamp(2, 3, [0,2,4].includes(kind) ? fringe : [1,3].includes(kind) ? bangs : part);
            if (kind === 1) stamp(2, 7, ['##..##','#RR#R#','#RYRR#','#rr#r#','##..##']);
            if (kind === 2) stamp(2, 2, [
                '.....#######','...##JJKKKKJ##','..#jJJJJJJJJJK#',
                '.#jJJJJJJJWWJJK#','.#jJJJJJJWJJWJK#','#jJJJJJJJJWWJJJK#',
                '#jjjjj############','######JJJJJJJJJJJJJ#','......#############',
            ]);
            if (kind === 3) stamp(3, 7, ['..Y', '.YYY', '..Y']);
            if (kind === 4) stamp(2, 7, ['....######','..##JTTTTJ#','.#jJJJTWWTJ#####','#jjjjj#ttt#JJJJJ#','######.###.#####']);
            if (kind === 5) stamp(1, 6, ['.###.','#KKT#','.#TK###','..#KTT#','..#KTK#','...###']);
            if (kind === 7) stamp(1, 2, [
                '......######','....##JJJKKK##','..##jJJJJJJJJJ##','.#jJJJJJJJJJJJJK#',
                '.#JJJJJJJJJJJJJJK#','###################','#jJJJKJJKJJKJJKJJK#',
                '#jjJJJJJJJJJJJJJJJ#','###################',
            ]);
        }
        if (blink) stamp(9, 14, ['###...###']);
        else {
            for (const x of [9,15]) stamp(x, 13, ['*#','##','~#']);
        }
        if (angry) {
            stamp(8, 11, ['##......##','.##....##.']);
            stamp(11, 16, ['.~~.','~..~']);
            stamp(0, 4, ['.R.R.','RR.RR','.....','RR.RR','.R.R.']);
        } else {
            stamp(11, 16, [kind === 2 || kind === 7 ? '~RR~' : '.~~.']);
        }
        if (kind === 0 || kind === 6) {
            stamp(6, 12, ['.#####..#####','~#...#~~#...#','.#...#..#...#','..###....###']);
            if (kind === 6) stamp(9, 16, ['.LLH.HLL', 'HHh...hHH']);
        }
        ctx.restore();
    }

    // Cache the tiny source frames, not their display scale or screen positions.
    const cache = new Map();
    function draw(ctx, x, y, kind, time, options = {}) {
        const id = kind === 'chef' ? CHEF : kind & 7;
        const { walk, carrying, angry, reduced } = options;
        const t = reduced ? 0 : time;
        const stride = walk && !reduced ? [0, 1, 0, -1][Math.floor(t * 10) % 4] : 0;
        const blink = !reduced && (t + id * 0.47) % 3.7 > 3.55;
        const bob = !reduced && !walk && !carrying && Math.sin(t * (angry ? 9 : 3.4) + id) > 0.55;
        const key = [id, stride, +!!angry, +!!carrying, +blink].join('/');
        let frame = cache.get(key);
        if (!frame) {
            frame = document.createElement('canvas');
            frame.width = 22;
            frame.height = 34;
            const buffer = frame.getContext('2d');
            buffer.translate(0, 2);
            paint(buffer, id, stride, angry, carrying, blink);
            cache.set(key, frame);
        }
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(x), Math.round(y));
        if (options.face === -1) ctx.scale(-1, 1);
        if (!reduced && options.pumping) {
            const stroke = (1 + Math.sin(t * 14)) * .5;
            ctx.rotate(.04 + stroke * .11);
            ctx.scale(1, 1 - stroke * .08);
        } else if (options.reach) ctx.rotate(.105);
        ctx.drawImage(frame, -22, bob ? -70 : -68, 44, bob ? 70 : 68);
        ctx.restore();
    }
    root.FerryCast = { draw };
})(typeof window === 'undefined' ? globalThis : window);
