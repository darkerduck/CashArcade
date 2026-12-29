/* Six ports. Each picture pixel occupies two logical pixels on the 960 × 540 stage. */
(function (root) {
    'use strict';

    const W = 480, H = 270, TIDE = 139;
    const gold = '#ffdb88', amber = '#ff975f', ink = '#191a46', lilac = '#b5b8f6';
    let coast, water, frame, lastTick, port;

    function canvas(width, height) {
        const layer = document.createElement('canvas');
        layer.width = width;
        layer.height = height;
        const ctx = layer.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        return ctx;
    }

    // The sky, shore and water texture stay identical across restarts.
    function sequence(seed) {
        return n => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return Math.floor(n * (seed / 4294967296));
        };
    }

    function box(c, color, x, y, w = 1, h = 1) {
        c.fillStyle = color;
        c.fillRect(Math.round(x), Math.round(y), w, h);
    }

    function line(c, color, x, y, x2, y2) {
        const steps = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1);
        for (let i = 0; i <= steps; i++) {
            box(c, color, x + (x2 - x) * i / steps, y + (y2 - y) * i / steps);
        }
    }

    function glow(c, x, y, radius, color) {
        const g = c.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, color);
        g.addColorStop(1, color.slice(0, 7) + '00');
        box(c, g, x - radius, y - radius, radius * 2, radius * 2);
    }

    function fade(c, y, end, stops) {
        const g = c.createLinearGradient(0, y, 0, end);
        for (const [t, color] of stops) g.addColorStop(t, color);
        box(c, g, 0, y, c.canvas.width, end - y);
    }

    function moon(c) {
        const x = 77, y = 60;
        glow(c, x, y, 60, '#ff8d7048');
        glow(c, x, y, 28, '#ffc98087');
        for (let j = -15; j <= 15; j++) {
            const dx = Math.round(Math.sqrt(15.3 ** 2 - j * j));
            box(c, '#ffbd71', x - dx, y + j + 1, dx * 2 + 1);
            box(c, j < -8 ? '#fff9d5' : j < 6 ? '#fff1b3' : '#ffe19b', x - dx, y + j, dx * 2 + 1);
        }
        for (const [dx, dy, len] of [[-11, -6, 3], [-12, -5, 6], [-9, -4, 5], [-10, -3, 4],
            [-11, 5, 4], [-10, 6, 6], [-9, 7, 3], [-4, 10, 3], [6, -8, 3], [7, -7, 4], [10, 1, 2]]) {
            box(c, '#ffd687', x + dx, y + dy, len);
        }
    }

    // Offset, stepped cloud banks with illuminated undersides.
    function cloud(c, x, y, width, height, shade, edge, rnd) {
        const lobes = [];
        for (let i = 0; i < 8; i++) {
            const at = 0.13 + rnd(73) / 100;
            lobes.push([at, 0.12 + rnd(14) / 100, (0.45 + rnd(60) / 100) * Math.sin(at * Math.PI)]);
        }
        for (let i = 0; i < width; i++) {
            let k = 0;
            for (const [at, r, peak] of lobes) {
                k = Math.max(k, peak * (1 - ((i / width - at) / r) ** 2));
            }
            const size = Math.max(1, Math.round(k * height));
            const base = y - Math.floor(i / 44);
            box(c, shade, x + i, base - size, 1, size);
            if (size > 2) box(c, edge, x + i, base - 1);
        }
        for (let i = 0; i < 10; i++) {
            const dx = rnd(width);
            box(c, i % 3 ? shade : edge, x + dx - 8, y + rnd(5) - 3 - Math.floor(dx / 44), 3 + rnd(19));
        }
    }

    const brightStars = [[35, 44], [111, 35], [137, 67], [215, 45], [282, 76], [334, 51], [419, 36], [464, 59]];
    function sky(c, rnd) {
        fade(c, 0, TIDE, [[0, '#080e32'], [.31, '#1e235b'], [.52, '#523487'],
            [.68, '#b15a9e'], [.83, '#ff847a'], [.94, '#ffb775'], [1, '#ffcb8a']]);
        glow(c, 219, 129, 110, '#ffaf6e6b');
        for (let i = 0; i < 158; i++) {
            box(c, ['#bfe6ff7e', '#ffeeceac', '#bec0ff68', '#d498ec74'][rnd(4)], rnd(W), rnd(94));
        }
        for (const [x, y] of brightStars) {
            glow(c, x, y, 5, '#a8dcff50');
            box(c, '#ddd8ff', x, y);
        }
        moon(c);
        const purple = '#57347e', pink = '#ca659e';
        cloud(c, -18, 78, 79, 12, purple, '#ac508f', rnd);
        cloud(c, 47, 72, 40, 2, '#e7909990', '#ffc68e', rnd);
        cloud(c, 148, 63, 52, 4, '#553680', '#83488f', rnd);
        cloud(c, 196, 91, 116, 14, '#884185', pink, rnd);
        cloud(c, 422, 76, 79, 9, purple, '#a34b94', rnd);
        cloud(c, 98, 98, 66, 7, '#bc5a90', '#ff948b', rnd);
        cloud(c, 326, 104, 65, 6, '#bd6193', '#ff9e90', rnd);
        for (let i = 0; i < 43; i++) {
            box(c, '#ffc9a85c', rnd(W), 98 + rnd(27), 3 + rnd(30));
        }
    }

    function ridge(c, points, color, rnd) {
        for (let i = 1; i < points.length; i++) {
            const [x1, y1] = points[i - 1], [x2, y2] = points[i];
            for (let x = x1; x < x2; x++) {
                const y = Math.floor(y1 + (x - x1) * (y2 - y1) / (x2 - x1) + 1.3 * Math.sin(x / 5)) + rnd(2);
                box(c, color, x, y, 1, TIDE - y);
            }
        }
    }

    function town(c, rnd) {
        ridge(c, [[0, 94], [32, 105], [65, 98], [88, 108], [111, 110], [152, 118], [193, 108],
            [237, 120], [262, 113], [283, 116], [332, 109], [374, 123], [435, 107], [480, 97]], '#994977', rnd);
        ridge(c, [[0, 99], [42, 112], [79, 109], [108, 114], [166, 130], [222, 119], [302, 129],
            [324, 122], [366, 127], [417, 111], [465, 110], [480, 102]], '#602f68', rnd);
        for (let x = 0; x < W; x += 3 + rnd(6)) {
            const h = 5 + rnd(10);
            box(c, '#452961', x, 136 - h, 4 + rnd(8), h);
            for (let i = 0; i < 4; i++) box(c, rnd(3) ? '#dd7a93' : gold, x + rnd(6), 137 - rnd(h));
        }
        const trim = ['#ff7a72', '#8ee4ff', '#d47cf5', '#ffad68'];
        for (let x = -2; x < W;) {
            const w = 6 + rnd(13), h = 4 + rnd(6) + (x < 121 || x > 443 ? rnd(25) : rnd(5));
            const y = TIDE - h, light = trim[rnd(trim.length)];
            box(c, '#292050', x, y, w, h);
            box(c, '#42235b', x + 1, y + 1, w - 4, h - 1);
            box(c, ink, x + 2, y - 2, Math.floor(w / 2), 2);
            if (!rnd(4)) box(c, ink, x + w - 3, y - 6, 1, 6);
            for (let i = 2; i < h - 1; i += 4) {
                for (let j = 1; j < w - 2; j += 4) {
                    box(c, [ink, ink, amber, gold, light][rnd(5)], x + j, y + i, 2, 2);
                }
            }
            if (h > 12) {
                box(c, light, x + w - 3, y + 1, 2, 8);
                for (let j = 3; j < 9; j += 3) box(c, '#fff3cf', x + w - 3, y + j, 2);
                glow(c, x + w - 2, y + 5, 7, light + '45');
            }
            x += w + rnd(3);
        }
        box(c, ink, 0, 135, W, 4);
        for (let x = 0; x < W; x += 3 + rnd(6)) {
            box(c, rnd(2) ? gold : '#f7826f', x, 136 + rnd(2), 1 + rnd(3));
        }
    }

    function lighthouse(c) {
        const x = 39;
        for (let j = 0; j < 38; j++) {
            const half = 3 + Math.floor(j / 11);
            box(c, ink, x - half - 1, 96 + j, half * 2 + 3);
            box(c, j % 19 < 10 ? '#f9bfa7' : '#dc505b', x - half, 96 + j, half * 2);
            box(c, '#42245296', x - half, 96 + j, half);
        }
        box(c, ink, x - 5, 87, 11, 8);
        box(c, '#ffd377', x - 3, 88, 7, 5);
        box(c, '#fff3bf', x - 2, 88, 4, 5);
        box(c, ink, x - 7, 94, 15, 2);
        box(c, ink, x, 78, 1, 9);
        for (let j = 0; j <= 5; j++) box(c, '#36214e', x - j, 81 + j, j * 2 + 1);
        box(c, '#ff7172', x, 78);
        glow(c, x, 90, 12, '#ffae67a0');
        box(c, ink, x - 15, 132, 31, 7);
    }

    function bridge(c) {
        // Offset cable fans, tilted pylon and the rising curve of the footpath.
        const arch = x => 115 + Math.round(10 * ((x - 391) / 106) ** 2);
        for (let i = 0; i < 10; i++) {
            const x = 297 + i * 10, y = 470 - i * 6;
            line(c, '#f8cdedaa', 381 + i, 48 + 2 * i, x, arch(x));
            line(c, '#dce3ffae', 381 + i, 48 + 2 * i, y, arch(y));
        }
        for (let y = 46; y <= 136; y++) {
            const x = Math.round(381 + (y - 46) * .35);
            const n = 1 + Math.floor((y - 46) / 16);
            box(c, '#504590', x, y, n + 1);
            box(c, lilac, x - 1, y, Math.ceil(n * .8));
            box(c, '#fff3d6', x - 1, y, 1 + Math.floor(n / 3));
        }
        line(c, lilac, 404, 117, 381, 136);
        line(c, '#fff3d6', 403, 117, 380, 136);
        glow(c, 381, 46, 6, '#ff707799');
        box(c, '#ff847a', 380, 45, 2, 2);
        for (const x of [296, 324, 457]) {
            box(c, '#463773', x, arch(x), 4, TIDE - arch(x));
            box(c, lilac, x, arch(x), 1, TIDE - arch(x));
            box(c, ink, x - 2, 136, 9, 3);
        }
        for (let x = 283; x < W; x++) {
            const y = arch(x);
            box(c, '#322554', x, y, 1, 5);
            box(c, '#f3d7ec', x, y);
            box(c, '#9387e3', x, y + 3);
            if (x % 3 === 0) box(c, '#ffac6a', x, y + 1);
            if (x % 11 === 0) {
                box(c, '#786694', x, y - 4, 1, 4);
                box(c, '#fff6c9', x, y - 5, 2, 2);
                glow(c, x, y - 4, 4, '#ffb86876');
            }
        }
        box(c, ink, 407, 135, 17, 4);
    }

    function reflections(c, rnd) {
        const depth = H - TIDE;
        fade(c, 0, depth, [[0, '#6e3679'], [.1, '#462869'], [.43, '#1f2157'], [1, '#0a173d']]);
        for (let i = 0; i < 1040; i++) {
            box(c, ['#140e427a', '#2922628a', '#4965bd40'][rnd(3)], rnd(c.canvas.width),
                rnd(depth), 2 + rnd(17), 1 + rnd(2));
        }
        // Break long vertical highlights into reflected pixels. The bottom remains dark for prompts.
        const columns = [[4, 100, '#9d80ff'], [21, 85, '#49adff'], [39, 109, amber], [58, 42, '#f97987'],
            [77, 130, gold], [102, 57, '#80bcff'], [132, 35, amber], [159, 46, '#e26da5'], [200, 54, gold],
            [250, 41, amber], [299, 63, lilac], [325, 42, '#d666b1'], [361, 49, '#f08182'],
            [397, 101, lilac], [419, 38, gold], [446, 64, '#fa6997'], [465, 110, '#5edbff'], [479, 57, amber]];
        for (const [x, len, tint] of columns) {
            for (let i = 0; i < len; i++) {
                const f = i / len;
                c.globalAlpha = (.12 + rnd(65) / 100) * (1 - f) ** 1.5;
                const spread = 8 + f * 32;
                box(c, tint, x + 6 + rnd(spread) - spread / 2, i, 2 + rnd(6 + f * 14));
            }
        }
        c.globalAlpha = 1;
    }

    function temple(c, x, y) {
        for (let i = 0; i < 3; i++) {
            const w = 19 + i * 8, base = y + i * 16;
            box(c, '#692641', x - w + 5, base, w * 2 - 10, 18);
            for (let j = -w + 7; j < w - 6; j += 5) box(c, gold, x + j, base + 4, 2, 8);
            for (let j = -w; j <= w; j++) {
                const h = 4 + Math.round(9 * (1 - Math.abs(j / w)) + 5 * (j / w) ** 8);
                box(c, '#352553', x + j, base - h, 1, h);
                box(c, amber, x + j, base - h);
                box(c, '#da4d3d', x + j, base - 3, 1, 3);
                box(c, gold, x + j, base);
            }
            for (const dx of [-w, w]) box(c, gold, x + dx, base - 12, 1, 5);
        }
        box(c, gold, x, y - 19, 1, 8);
        glow(c, x, y - 16, 9, '#ffba6588');
    }
    function turbines(c, t) {
        for (const x of [46, 116, 385, 446]) {
            const y = x === 385 || x === 46 ? 80 : 62;
            box(c, '#8cbcc8', x, y, 3, 63);
            for (let j = 0; j < 3; j++) {
                const angle = j * Math.PI * 2 / 3 + x + t * .48;
                const dx = Math.cos(angle), dy = Math.sin(angle);
                for (let k = 2; k < 32; k++) {
                    const w = k < 20 ? 3 : 2;
                    box(c, '#ade6e4', x + dx * k, y + dy * k, w, w);
                }
            }
            box(c, gold, x - 1, y - 1, 5, 4);
        }
    }
    function portCranes(c) {
        for (const x of [68, 360, 413]) {
            box(c, ink, x, 83, 5, 55);
            box(c, ink, x - 9, 98, 50, 4);
            box(c, amber, x - 9, 98, 50);
            line(c, ink, x + 1, 84, x + 39, 97);
            line(c, ink, x + 3, 106, x + 14, 134);
            box(c, ink, x + 34, 102, 1, 12);
            box(c, amber, x + 29, 114, 11, 6);
            box(c, gold, x - 5, 93, 8, 4);
        }
    }
    function fort(c) {
        for (const x of [71, 418]) {
            box(c, '#713144', x - 40, 112, 80, 26);
            for (let j = -40; j <= 36; j += 9) box(c, '#ad5350', x + j, 107, 6, 8);
            box(c, '#ffd5ab', x - 11, 78, 22, 39);
            box(c, '#c57b70', x + 5, 78, 6, 39);
            box(c, '#ffedc7', x - 16, 75, 32, 9);
            for (let j = -12; j < 14; j += 5) box(c, ink, x + j, 75, 3, 6);
            for (let i = 0; i < 13; i++) box(c, i % 3 ? '#93343e' : '#d05746', x - 18 + i, 74 - i, 37 - 2 * i);
            box(c, ink, x - 1, 47, 2, 16);
            box(c, ink, x - 3, 91, 5, 10);
            box(c, gold, x - 2, 92, 3, 6);
        }
    }
    function city(c) {
        const blue = '#67eeee', pink = '#ff8ed2';
        for (const x of [58, 82, 106]) {
            const y = x === 82 ? 43 : 76;
            box(c, ink, x - 12, y, 24, 61);
            for (let i = 0; i < 6; i++) box(c, i % 2 ? '#644088' : '#203559', x - 11 + i * 4, y, 3, 61);
            for (let i = 0; i < 14; i++) box(c, i % 3 ? blue : pink, x - 9, y + i * 4, 18);
            box(c, blue, x - 12, y, 1, 61);
        }
        box(c, ink, 81, 30, 2, 15);
        box(c, pink, 81, 29, 2, 2);
        for (const dx of [-25,25]) line(c, blue, 397, 88, 397 + dx, 136);
    }
    function wheel(c, t) {
        const blue = '#67eeee', pink = '#ff8ed2';
        for (let j = 0; j < 36; j++) {
            const a = Math.PI * j / 18 + t * .097;
            const x = 397 + 39 * Math.cos(a), y = 88 + 39 * Math.sin(a);
            line(c, pink, x, y, 397 + 39 * Math.cos(a + .18), 88 + 39 * Math.sin(a + .18));
            if (j % 2) {
                line(c, '#e491dd', 397, 88, x, y);
                glow(c, x, y, 9, '#fb5da677');
                box(c, j % 4 === 1 ? blue : gold, x - 2, y - 2, 5, 5);
            }
        }
    }
    function arch(c) {
        for (const x of [78, 404]) {
            for (let i = -80; i <= 80; i++) {
                const h = Math.round(Math.sqrt(6400 - i * i) * .68);
                const color = ['#fd8197','#ffc555','#ffe693','#58e0c4','#7faaff','#cd92fe'][Math.floor((i + 80) / 27)];
                if (i % 6 === 0) box(c, color, x + i, 124 - h, 1, h);
                box(c, color, x + i, 121 - h, 1, 3);
                box(c, '#fff1d8', x + i, 121 - h);
                box(c, ink, x + i, 124, 1, 5);
                box(c, color, x + i, 124);
            }
        }
    }
    function landmark(c, region) {
        if (region === 0) {
            lighthouse(c);
            bridge(c);
            return;
        }
        const tints = ['', '#09497965', '#11677563', '#992e2859', '#6d195968', '#16154761'];
        box(c, tints[region], 0, 0, W, TIDE);
        if (region === 1) {
            temple(c, 72, 82);
            temple(c, 413, 77);
            for (let x = 1; x < W; x += 18) {
                const y = 68 + 9 * Math.cos(x * .04);
                box(c, ink, x, y, 1, 12);
                glow(c, x, y + 12, 12, '#ffb85594');
                box(c, '#ed5855', x - 3, y + 9, 7, 9);
                box(c, gold, x - 1, y + 9, 3, 8);
            }
        } else if (region === 2) portCranes(c);
        else if (region === 3) fort(c);
        else if (region === 4) city(c);
        else arch(c);
    }
    function init(region) {
        port = region;
        lastTick = -1;
        const rnd = sequence(614 + region);
        coast = canvas(W, TIDE);
        water = canvas(W + 16, H - TIDE);
        frame = canvas(W, H);
        sky(coast, rnd);
        town(coast, rnd);
        landmark(coast, region);
        reflections(water, rnd);
    }

    // Keep these small accents on the same eight-frame clock as the water.
    function harbourLights(c, t) {
        if (port === 0) {
            const reach = Math.cos(t * .72);
            for (let i = 1; i <= 80; i++) {
                const h = 1 + Math.floor(i / 9);
                box(c, '#ffe2a21a', 39 + i * reach, 90 - h, 1, 2 * h);
            }
            glow(c, 39, 90, 17, '#ffe1a79c');
        } else if (port === 1) {
            for (let x = 1; x < W; x += 18) {
                const y = 80 + 9 * Math.cos(x * .04);
                glow(c, x, y, 9 + 3 * Math.sin(t * 2 + x), '#ffc55085');
            }
        } else if (port === 2) turbines(c, t);
        else if (port === 3) {
            for (const x of [71, 418]) for (let i = 1; i <= 14; i++) {
                const y = 48 + Math.sin(i * .5 - t * 5) * i / 9;
                box(c, i % 6 < 3 ? amber : '#ef684e', x + i, y, 1, 6);
            }
        } else if (port === 4) wheel(c, t);
        else {
            for (const x of [78, 404]) for (let j = 0; j < 5; j++) {
                const dx = (t * 12 + 32 * j) % 160 - 80;
                const y = 121 - Math.sqrt(6400 - dx * dx) * .68;
                glow(c, x + dx, y, 8, '#ffeab5ad');
                box(c, '#fff5ce', x + dx, y, 2, 2);
            }
        }
    }
    function paint(t) {
        const c = frame;
        c.drawImage(coast.canvas, 0, 0);
        harbourLights(c, t);
        for (let i = 0; i < brightStars.length; i++) {
            const [x, y] = brightStars[i];
            if (Math.sin(t * 1.9 + i * 2.4) > .5) {
                box(c, '#c1cdff', x - 1, y, 3);
                box(c, '#c1cdff', x, y - 1, 1, 3);
                box(c, '#fff5d5', x, y);
            }
        }
        for (let y = 0; y < H - TIDE;) {
            const h = y < 15 ? 1 : y < 65 ? 2 : 3;
            const shift = Math.round(3 * Math.sin(y * 1.65 + t * 1.2) + 2 * Math.cos(y * .35 - t));
            c.drawImage(water.canvas, 8 + shift, y, W, h, 0, TIDE + y, W, h);
            y += h;
        }
        // Small fishing launch and its warm cabin light.
        const x = 104 + Math.round(7 * Math.cos(t / 8)), y = 150 + Math.round(Math.sin(t * 2));
        box(c, '#151738', x - 10, y, 24, 2);
        box(c, '#151738', x - 8, y + 2, 19, 2);
        box(c, '#d76f65', x - 6, y + 3, 15);
        box(c, '#151738', x - 7, y - 5, 10, 5);
        box(c, gold, x - 5, y - 4, 4, 2);
        box(c, gold, x, y - 4, 2, 2);
        box(c, '#151738', x - 8, y - 6, 12);
        box(c, '#151738', x + 6, y - 13, 1, 13);
        line(c, '#151738', x + 6, y - 10, x + 13, y);
        box(c, '#ff9475', x + 6, y - 13);
        box(c, '#f59a7ca0', x - 5, y + 6, 6);
        box(c, '#f59a7c80', x - 8, y + 8, 7);
    }

    root.drawHarbor = function drawHarbor(ctx, timeSeconds = 0, reducedMotion = false, region = 0) {
        if (!frame || port !== region) init(region);
        const tick = reducedMotion ? 0 : Math.floor(timeSeconds * 8);
        if (tick !== lastTick) {
            paint(tick / 8);
            lastTick = tick;
        }
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(frame.canvas, 0, 0, W * 2, H * 2);
        ctx.restore();
    };
})(window);
