/* A 960 × 540 stage. Boat coordinates stay local to the deck as it rolls. */
(() => {
    'use strict';
    const { stations: s } = FerryEngine;
    const ink = '#171532', gold = '#ffce72', ivory = '#fff1c1', light = '#8af4fc';
    const box = (c, color, x, y, w, h) => {
        c.fillStyle = color;
        c.fillRect(Math.round(x), Math.round(y), w, h);
    };
    function layer(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        return ctx;
    }
    function line(c, color, x, y, x2, y2, width = 2) {
        const n = Math.ceil(Math.max(Math.abs(x2 - x), Math.abs(y2 - y)) / 2);
        for (let i = 0; i <= n; i++) {
            box(c, color, x + (x2 - x) * i / n, y + (y2 - y) * i / n, width, width);
        }
    }
    function disc(c, color, x, y, r) {
        for (let j = -r; j < r; j += 2) {
            const dx = 2 * Math.round(Math.sqrt(r * r - (j + 1) ** 2) / 2);
            box(c, color, x - dx, y + j, 2 * dx, 2);
        }
    }
    function glow(c, color, x, y, r) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color);
        g.addColorStop(1, color.slice(0, 7) + '00');
        box(c, g, x - r, y - r, r * 2, r * 2);
    }
    function label(c, text, x, y, size, color = ivory, outline = ink) {
        c.font = '900 ' + size + 'px "Noto Sans TC","Microsoft JhengHei",sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        if (outline) {
            c.strokeStyle = outline;
            c.lineWidth = 5;
            c.strokeText(text, x, y);
        }
        c.fillStyle = color;
        c.fillText(text, x, y);
    }
    function sparkle(c, x, y, size, color) {
        box(c, color, x - size, y - 1, size * 2, 3);
        box(c, color, x - 1, y - size, 3, size * 2);
        disc(c, color, x, y, size / 2);
        box(c, '#fffce2', x - 2, y - 2, 4, 4);
    }

    // A chunky sign with a contrasting keyline between the lettering and shadow.
    function drawTitle(canvas) {
        const out = canvas.getContext('2d');
        out.clearRect(0, 0, canvas.width, canvas.height);
        out.save();
        out.scale(2, 2);
        out.textAlign = 'center';
        out.textBaseline = 'middle';
        out.font = '580 43px "Noto Sans TC","Microsoft JhengHei",sans-serif';
        out.lineJoin = 'round';
        for (const [i, char] of Array.from('夜市別翻船').entries()) {
            const x = 40 + i * 48;
            const y = [26, 24, 23, 24, 26][i];
            out.strokeStyle = '#180e32';
            out.lineWidth = 6;
            out.strokeText(char, x, y + 4);
            out.strokeText(char, x, y);
            out.fillStyle = '#ed6a38';
            out.fillText(char, x, y + 3);
            out.lineWidth = 1.75;
            out.strokeText(char, x, y);
            const grad = out.createLinearGradient(0, 5, 0, 42);
            grad.addColorStop(0, i < 2 ? '#fff6ae' : '#ffffff');
            grad.addColorStop(.48, i < 2 ? '#ffde61' : '#fffde3');
            grad.addColorStop(.49, i < 2 ? '#ffbc46' : '#ffe6ae');
            grad.addColorStop(1, i < 2 ? '#ff9f35' : '#ffcd7e');
            out.fillStyle = grad;
            out.fillText(char, x, y);
        }
        out.restore();
        for (const side of [-1,1]) {
            sparkle(out, 272 + side * 257, 40, 10, gold);
            sparkle(out, 272 + side * 250, 70, 5, ivory);
        }
    }

    function lantern(c, x, y, size = 1) {
        c.save();
        c.translate(x, y);
        c.scale(size, size);
        glow(c, '#ff633778', 0, 1, 46);
        box(c, '#9b284b', -2, 17, 5, 16);
        box(c, gold, 0, 21, 2, 11);
        box(c, ink, -8, -23, 16, 45);
        box(c, '#ffb545', -6, -21, 12, 41);
        for (let i = -18; i < 18; i += 2) {
            const w = i < -14 || i >= 14 ? 8 : i < -10 || i >= 10 ? 12 : 14;
            box(c, '#641738', -w - 2, i, w * 2 + 4, 2);
            box(c, '#ff4146', -w, i, w * 2, 2);
            box(c, i % 6 ? '#ff8740' : '#f55a37', -w + 3, i, w * 2 - 7, 2);
            box(c, i % 6 ? '#ffe075' : '#ffaf44', -w / 2, i, w - 1, 2);
        }
        c.restore();
    }

    function rigging(c) {
        for (const side of [-1,1]) {
            c.save();
            c.translate(480, 0);
            c.scale(side, 1);
            box(c, ink, 403, 205, 10, 142);
            box(c, '#b55941', 405, 208, 5, 138);
            box(c, gold, 406, 211, 2, 130);
            box(c, ink, 400, 202, 16, 9);
            box(c, gold, 402, 202, 12, 3);
            // A line of individual bulbs from the awning to the mooring post.
            const height = n => 215 - 9 * n + Math.sin(Math.PI * n) * 23;
            for (let i = 0; i <= 120; i++) box(c, ink, 168 + i * 2, height(i / 120), 3, 3);
            for (let i = 1; i <= 9; i++) {
                const x = 168 + i * 24, y = Math.round(height(i / 10)) + 6;
                box(c, ink, x - 2, y - 5, 5, 6);
                const tone = [gold,'#ff8371',ivory][i % 3];
                glow(c, tone + '70', x, y + 2, 15);
                disc(c, tone, x, y + 2, 5);
                box(c, ivory, x - 2, y, 4, 4);
            }
            for (let i = 0; i < 6; i++) {
                const x = 176 + i * 44;
                box(c, ink, x, 306, 9, 40);
                box(c, '#ac5252', x + 2, 310, 5, 26);
                box(c, '#ffd98a', x + 2, 312, 2, 16);
            }
            box(c, ink, 166, 305, 246, 9);
            box(c, '#eb9057', 169, 306, 243, 3);
            box(c, '#813854', 166, 310, 245, 2);
            box(c, ink, 407, 208, 25, 4);
            box(c, ink, 429, 208, 2, 21);
            lantern(c, 430, 247, .95);
            c.restore();
        }
    }

    function stall(c) {
        box(c, ink, 310, 230, 340, 114);
        box(c, '#83384b', 316, 241, 328, 92);
        for (let i = 0; i < 18; i++) {
            const x = 318 + 18 * i;
            box(c, i % 2 ? '#ae5052' : '#a1484c', x, 246, 16, 77);
            box(c, '#d06b51', x + 1, 246, 2, 77);
        }
        for (const x of [308,386,560,640]) {
            box(c, '#40213e', x, 246, 12, 92);
            box(c, '#de8050', x + 2, 246, 7, 92);
            box(c, '#ffb362', x + 2, 252, 2, 75);
        }
        box(c, '#392143', 400, 255, 158, 57);
        box(c, '#6d3543', 403, 258, 152, 45);
        // Bowls and condiments on the shelf.
        for (const x of [414, 433, 512, 532]) {
            const h = x === 433 || x === 532 ? 14 : 9;
            box(c, '#321c3c', x, 302 - h - 7, 12, h + 8);
            box(c, '#ffb762', x + 2, 302 - h, 8, h);
            box(c, '#d94847', x + 3, 302 - h - 6, 6, 6);
            box(c, ivory, x + 3, 302 - h + 2, 6, 4);
        }
        for (let j = 0; j < 3; j++) {
            box(c, '#fceccb', 329, 304 - j * 6, 26, 4);
            box(c, '#efa087', 332, 308 - j * 6, 20, 2);
        }
        for (const x of [372, 578]) {
            box(c, '#542342', x - 1, 248, 23, 50);
            box(c, '#ffda87', x + 1, 250, 19, 46);
            for (let j = 0; j < 4; j++) {
                box(c, '#ad423f', x + 5, 260 + 8 * j, 10, 3);
                box(c, '#ad423f', x + 9, 258 + 8 * j, 3, 7);
            }
        }
        box(c, '#391e38', 304, 304, 350, 40);
        for (let i = 0; i < 16; i++) {
            box(c, '#a04b38', 308 + i * 21, 313, 19, 25);
            box(c, '#c76e44', 309 + i * 21, 314, 3, 23);
        }
        box(c, '#ffb456', 306, 306, 346, 6);
        box(c, ivory, 306, 306, 346, 2);
        // Stepped striped canvas awning.
        for (let y = 0; y < 30; y += 2) {
            const half = 164 + y;
            box(c, ink, 480 - half - 4, 206 + y, half * 2 + 8, 2);
            for (let i = 0; i < 13; i++) {
                const x = 480 - half + Math.round(i * half * 2 / 13);
                box(c, i % 2 ? '#ffedb7' : '#ed4643', x, 206 + y, Math.ceil(half * 2 / 13), 2);
                if (i % 2 === 0) box(c, '#ff7760', x + 1, 206 + y, 4, 2);
            }
        }
        box(c, ink, 286, 234, 388, 9);
        for (let i = 0; i < 13; i++) {
            const x = 288 + Math.round(384 * i / 13);
            box(c, '#521a38', x + 2, 236, 26, 12);
            box(c, '#521a38', x + 6, 248, 18, 3);
            const color = i % 2 ? '#ffcc83' : '#c73047';
            box(c, color, x, 233, 29, 9);
            box(c, color, x + 3, 242, 23, 4);
            box(c, color, x + 7, 246, 15, 2);
            box(c, i % 2 ? ivory : '#ff8760', x, 232, 29, 3);
        }
        for (const x of [306,654]) {
            box(c, ink, x - 1, 235, 3, 28);
            lantern(c, x, 270, 1.16);
        }
        glow(c, '#ffba424a', 480, 239, 86);
        box(c, ink, 404, 197, 152, 52);
        box(c, '#9d4828', 408, 199, 144, 48);
        box(c, gold, 409, 199, 142, 44);
        box(c, '#472034', 412, 202, 136, 38);
        for (const x of [419,541]) for (const y of [211,222,233]) disc(c, ivory, x, y, 3);
    }

    function hull(c) {
        // Four layers of planks. The tapered bow and stern meet the waves at y=442.
        const bands = [[344,'#feae60'],[354,'#ef8151'],[366,'#b3533e'],[373,'#f69950'],
            [380,'#ad493e'],[386,'#381737'],[390,'#ffd477'],[394,'#c95541'],[398,'#1c2147'],
            [402,'#347485'],[408,'#235471'],[419,'#1d3d61'],[426,'#193252'],[430,'#f2824d'],
            [434,'#b83a40'],[440,'#422444'],[442,ink]];
        let k = 0;
        for (let y = 334; y <= 444; y += 2) {
            if (k < bands.length - 1 && y > bands[k][0]) k++;
            const dx = y < 388 ? 52 - Math.floor((y - 334) / 6) * 2 : 34 + Math.floor((y - 388) / 4) * 6;
            box(c, ink, dx - 4, y, 968 - dx * 2, 2);
            box(c, bands[k][1], dx, y, 960 - dx * 2, 2);
        }
        for (let i = 0; i < 18; i++) {
            const x = 48 + i * 48;
            line(c, '#a9443d', x + (480 - x) / 20, 339, x, 385);
            line(c, '#fbb263', x + 3 + (480 - x) / 20, 339, x + 3, 385);
            box(c, '#d66249', x + 6, 350 + i % 3 * 4, 24, 2);
            box(c, '#ffac62', x + 12, 375 - i % 4 * 2, 18, 2);
            box(c, '#833343', x + 8, 380, 3, 3);
        }
        box(c, '#ffd675', 48, 341, 864, 3);
        for (const x of [130, 280, 354, 606, 680, 830]) {
            disc(c, ink, x, 414, 14);
            disc(c, '#ffaf62', x, 414, 11);
            disc(c, '#793856', x, 414, 8);
            disc(c, '#ffdc81', x, 415, 6);
            box(c, '#fffdd6', x - 3, 410, 4, 7);
            glow(c, '#ffc96265', x, 414, 26);
        }
        for (const x of [200,760]) {
            for (const dx of [-7,7]) box(c, '#ffe5a3', x + dx, 384, 3, 22);
            disc(c, ink, x, 410, 24);
            disc(c, '#fa5a42', x, 409, 21);
            box(c, ivory, x - 5, 388, 10, 42);
            box(c, ivory, x - 21, 404, 42, 10);
            disc(c, '#592543', x, 409, 12);
            disc(c, '#244769', x, 411, 9);
        }
        for (let i = 0; i < 5; i++) {
            box(c, '#f2a459', 419 + i * 28, 404, 3, 3);
            box(c, '#f2a459', 419 + i * 28, 424, 3, 3);
        }
    }

    function bowl(c, x, y, scale = 1) {
        c.save();
        c.translate(x, y);
        c.scale(scale, scale);
        box(c, ink, -15, -13, 30, 7);
        box(c, ink, -12, -6, 24, 4);
        box(c, ink, -8, -2, 16, 4);
        box(c, '#cbe6fe', -12, -10, 24, 4);
        box(c, '#8f9dd1', -9, -6, 18, 3);
        box(c, '#fffbe0', -13, -12, 26, 3);
        box(c, '#dd7f3f', -11, -14, 22, 3);
        for (let j = -1; j < 2; j++) {
            disc(c, '#bf7641', 7 * j, j ? -15 : -18, 5);
            disc(c, ivory, 7 * j, j ? -15 : -18, 4);
        }
        box(c, '#55b643', 2, -14, 6, 2);
        c.restore();
    }
    function bucket(c, x, y, scale = 1) {
        c.save();
        c.translate(x, y);
        c.scale(scale, scale);
        box(c, ink, -23, -32, 46, 28);
        box(c, ink, -20, -5, 40, 6);
        box(c, '#3773ae', -20, -28, 40, 22);
        box(c, '#51b6dc', -18, -26, 32, 22);
        box(c, '#97eced', -14, -27, 4, 20);
        box(c, '#9df7ef', -20, -9, 40, 3);
        for (const dx of [-14, -2, 10]) {
            const dy = dx === -2 ? -42 : -39;
            box(c, ink, dx - 5, dy - 2, 14, 14);
            box(c, light, dx - 3, dy, 10, 10);
            box(c, '#fffdfa', dx - 3, dy, 8, 4);
        }
        box(c, ink, -25, -33, 50, 9);
        box(c, '#97faff', -23, -31, 46, 5);
        box(c, '#236093', -9, -21, 18, 10);
        box(c, ivory, -6, -18, 12, 4);
        c.restore();
    }
    function pump(c, pulling, t) {
        const x = s.pump;
        const up = pulling ? Math.round(Math.sin(t * 14) * 7) : 0;
        box(c, ink, x - 23, 331, 46, 12);
        box(c, '#429899', x - 20, 334, 40, 6);
        box(c, ink, x - 13, 293, 26, 44);
        box(c, '#247581', x - 10, 296, 20, 38);
        box(c, '#65ebce', x - 8, 296, 5, 37);
        for (const y of [300, 326]) box(c, '#b9edbb', x - 11, y, 21, 4);
        box(c, ink, x - 5, 282 + up, 10, 15 - up);
        box(c, '#a6caf1', x - 2, 282 + up, 4, 13 - up);
        box(c, ink, x - 20, 277 + up, 40, 10);
        box(c, '#ff8e52', x - 17, 279 + up, 34, 5);
        box(c, ink, x + 10, 303, 21, 10);
        box(c, ink, x + 21, 308, 10, 14);
        box(c, '#52c7c5', x + 10, 306, 18, 4);
        box(c, '#5ca9c3', x + 24, 309, 4, 10);
        if (pulling) {
            for (let i = 0; i < 6; i++) {
                const u = (t * 1.6 + i / 6) % 1;
                box(c, i % 2 ? light : '#328af1', x + 24 + u * 26, 321 + 25 * u * u, 5, 6);
            }
        }
    }
    function plate(c, id, x, y, scale = 1) {
        if (id === 'soup') return bowl(c, x, y, scale);
        c.save();
        c.translate(x, y);
        c.scale(scale, scale);
        if (id === 'ice') {
            box(c, '#397ab7', -11, -20, 22, 21);
            box(c, light, -9, -19, 18, 16);
            box(c, '#edffff', -8, -18, 14, 5);
            box(c, '#edffff', -8, -13, 4, 8);
        } else if (id === 'snow' || id === 'cactus') {
            disc(c, id === 'snow' ? '#209cbf' : '#ba206c', 0, -11, 11);
            disc(c, id === 'snow' ? '#7aeeff' : '#ff65b5', -2, -14, 9);
            box(c, ivory, -7, -19, 6, 4);
            box(c, '#3ab377', 4, -22, 6, 5);
            box(c, '#453266', -14, -9, 28, 6);
            box(c, '#564698', -10, -3, 20, 4);
            box(c, '#f0f7fe', -13, -8, 26, 3);
        } else if (id === 'tea' || id === 'papaya') {
            box(c, ink, -9, -19, 18, 21);
            box(c, id === 'tea' ? '#c08050' : '#ff9832', -7, -17, 14, 17);
            box(c, '#ff657b', 1, -24, 4, 8);
            box(c, '#f5c89c', -11, -19, 22, 4);
            box(c, ivory, -7, -15, 3, 9);
            if (id === 'tea') for (let i = 0; i < 3; i++) box(c, '#573547', -6 + i * 5, -4 - i % 2 * 3, 4, 4);
        } else if (id === 'sausage' || id === 'squid') {
            line(c, '#ab653b', -13, 1, 10, -19, 3);
            if (id === 'sausage') {
                line(c, '#853139', -8, -11, 4, -22, 10);
                line(c, '#f45842', -8, -11, 4, -22, 7);
                for (let i = -6; i < 5; i += 5) line(c, gold, i, -16 - i, i + 3, -13 - i);
            } else {
                for (let i = -1; i < 2; i++) line(c, '#bd5155', -11 + i * 3, -4 + i * 3, 1 + i * 3, -12 + i * 3, 3);
                line(c, '#e89077', -6, -17, 3, -24, 12);
                for (let i = 0; i < 3; i++) line(c, '#9c3933', -5 + i * 4, -15 - i * 3, 2 + i * 4, -8 - i * 3);
            }
        } else if (id === 'beef') {
            bowl(c, 0, 0);
            box(c, '#8b403a', -10, -17, 19, 9);
            box(c, '#e98d67', -7, -17, 6, 5);
            box(c, '#7ded71', 1, -18, 4, 5);
        } else {
            box(c, ink, -16, -7, 32, 5);
            box(c, ink, -11, -2, 22, 4);
            box(c, '#cde7ef', -14, -6, 28, 3);
            box(c, '#87b9e7', -9, -3, 18, 3);
            if (id === 'agei') {
                box(c, '#92452f', -11, -14, 22, 8);
                box(c, '#ea8b37', -9, -18, 18, 11);
                box(c, '#ffe28a', -7, -20, 12, 4);
                box(c, '#a83232', -7, -13, 17, 4);
                box(c, '#ee5344', -5, -15, 13, 4);
                box(c, '#ffe3a2', -7, -17, 4, 6);
                box(c, '#96e282', 0, -18, 6, 3);
            } else if (id === 'cake') {
                box(c, '#672e3d', -11, -18, 22, 12);
                box(c, '#a75a42', -11, -21, 22, 6);
                for (let i = 0; i < 4; i++) box(c, '#ffda9b', -9 + i * 5, -20 + i % 2 * 2, 3, 2);
            } else {
                for (let i = 0; i < 2; i++) {
                    const dx = -11 + 10 * i;
                    line(c, '#b85024', dx, -12, dx + 5, -22, 7);
                    line(c, '#ffb540', dx, -12, dx + 5, -22, 5);
                    box(c, id === 'shrimp' ? '#f35135' : gold, dx + 4, -22, 7, 5);
                }
            }
        }
        c.restore();
    }
    function counter(c, stove, t, turn) {
        const { dish, state } = stove;
        const { x, method } = dish;
        const cold = method === 'mix' || method === 'ice';
        box(c, ink, x - 32, 276, 64, 24);
        box(c, cold ? '#4284b6' : '#853747', x - 29, 280, 58, 17);
        box(c, cold ? light : '#ff9569', x - 29, 280, 58, 4);
        if (cold) {
            box(c, '#195080', x - 23, 286, 46, 7);
            for (let j = -1; j <= 1; j++) {
                const y = state === 'cooking' ? Math.sin(t * 12 + j) * 3 : 0;
                if (method === 'ice') plate(c, 'ice', x + j * 15, 278 + y, .63);
                else {
                    box(c, ['#f39241', '#ffcb8a', '#ef8177'][j + 1], x + j * 15 - 5, 263 + y, 11, 14);
                    box(c, ivory, x + j * 15 - 3, 259 + y, 7, 4);
                }
            }
        } else if (method === 'grill') {
            for (let j = -25; j <= 25; j += 8) box(c, '#ffc884', x + j, 272, 4, 16);
            if (state === 'cooking') {
                // Rotate around the skewer's centre as it rises above the grate.
                c.save();
                c.translate(x, 265 - 4 * turn * (1 - turn) * 44);
                c.rotate(turn * Math.PI * 2);
                plate(c, dish.id, 0, 14);
                c.restore();
            }
        } else {
            box(c, '#ffd059', x - 26, 273, 52, 6);
            box(c, '#c0d2da', x + 22, 259, 5, 16);
            for (let j = 0; j < 5; j++) box(c, ivory, x - 22 + j * 9, 273 - (state === 'cooking' ? (t * 24 + j * 5) % 10 : 0), 4, 3);
        }
        if (state === 'ready' || state === 'mix') plate(c, dish.id, x, 281, 1.12);
    }
    function steamer(c, x, done, id) {
        box(c, ink, x - 31, 270, 62, 31);
        for (const y of [272, 286]) {
            box(c, '#95492d', x - 29, y, 58, 12);
            box(c, '#f89945', x - 29, y, 58, 8);
            box(c, '#ffdd86', x - 27, y, 54, 3);
            for (let i = -22; i < 26; i += 10) box(c, '#b76036', x + i, y + 4, 2, 7);
        }
        if (done) plate(c, id, x, 279);
        else {
            box(c, ink, x - 33, 265, 66, 10);
            box(c, '#eda04d', x - 31, 267, 62, 6);
            box(c, '#ffe2a6', x - 29, 267, 57, 2);
            box(c, ink, x - 9, 260, 18, 7);
            box(c, '#faaf5d', x - 6, 262, 12, 3);
        }
    }
    function pot(c, game, stove, t, turn) {
        const { dish, state, progress } = stove;
        const x = dish.x, cooking = state === 'cooking', done = state === 'ready';
        c.save();
        if (game.endless || game.stoves.length > 2) {
            c.translate(x, 0);
            c.scale(.78, 1);
            c.translate(-x, 0);
        }
        box(c, ink, x - 38, 298, 76, 10);
        const cold = ['ice','mix'].includes(dish.method);
        if (cooking && !cold) for (let i = 0; i < 7; i++) {
            const h = 9 + Math.sin(i + t * 15) * 4;
            box(c, i % 2 ? '#ffbf33' : '#ff7445', x - 28 + i * 8, 305 - h, 6, h);
        }
        if (dish.method === 'steam') steamer(c, x, done, dish.id);
        else if (cold || ['fry','grill'].includes(dish.method)) counter(c, stove, t, turn);
        else {
            box(c, ink, x - 31, 271, 62, 29);
            box(c, ink, x - 38, 274, 76, 9);
            box(c, '#8997c6', x - 28, 275, 56, 22);
            box(c, '#d2e5ff', x - 24, 275, 35, 20);
            box(c, '#fff6d2', x - 18, 275, 5, 19);
            box(c, '#7884af', x + 17, 276, 4, 19);
            box(c, '#f5f2ec', x - 30, 272, 60, 4);
            if (done) {
                if (dish.method === 'batch') plate(c, 'beef', x, 278);
                else for (let j = -2; j <= 2; j++) disc(c, ivory, x + j * 9, 270 - j % 2 * 2, 5);
                sparkle(c, x + 31, 260, 6 + Math.round(2 * Math.sin(t * 4)), gold);
            } else {
                box(c, ink, x - 24, 264, 48, 8);
                box(c, '#a9cce6', x - 22, 266, 44, 5);
                box(c, ink, x - 6, 259, 12, 7);
                box(c, '#fd9248', x - 4, 260, 8, 4);
            }
        }
        if (!cold) for (let i = 0; i < 3; i++) {
            const u = (t * .85 + i / 3) % 1;
            c.globalAlpha = (.75 - u * .7) * (cooking ? 1 : .66);
            box(c, '#fffce6', x - 22 + i * 17 + Math.sin(t * 5 + i) * 4, 260 - u * 26, 6, 8);
        }
        c.globalAlpha = 1;
        if (game.state !== 'ready') {
            const perfect = game.isPerfect(stove);
            const fraction = game.perfectLeft(stove) > 0 ? game.perfectLeft(stove) / dish.window : progress;
            box(c, ink, x - 44, 249, 88, 11);
            box(c, '#574160', x - 42, 251, 84, 7);
            box(c, perfect ? '#8bffd6' : done ? light : gold, x - 42, 251, Math.round(84 * fraction), 7);
            if (perfect) sparkle(c, x + 27, 265, 8, gold);
        }
        c.restore();
    }

    function passengers(c, game, t, reduced, side, fx) {
        const queue = game.customers.filter(p => p.side === side);
        const firstX = side === -1 ? 227 : 733;
        const served = !reduced && fx.find(f => f.type === 'serve' && f.side === side && t - f.time < .58);
        const step = served ? (t - served.time) / .58 : 1;
        const atSide = side < 0 ? game.x <= s.serveLeft : game.x >= s.serveRight;
        const match = game.firstOrder(side, game.holding);
        const gap = Math.min(42, 151 / Math.max(1, queue.length - 1 + (served ? 1 - step : 0)));
        const pointing = game.warning?.type === 'flare' ? game.spectators(game.warning) : [];
        for (let i = queue.length - 1; i >= 0; i--) {
            const p = queue[i];
            const arrive = reduced || p.since === 0 ? 0 : Math.max(0, 1 - (game.time - p.since / 120) * 2);
            const advance = served && p.id > served.guest ? 1 - step : 0;
            const x = firstX + side * ((i + advance) * gap + 22 * arrive);
            const watching = pointing.includes(p);
            const moving = !reduced && game.time - p.crossed < .68;
            if (moving) {
                for (let j = 0; j < 3; j++) box(c, gold, x - side * (20 + j * 7) - 9, 307 + j * 9, 15, 3);
            }
            box(c, '#301b4196', x - 15, 343, 31, 4);
            c.globalAlpha = 1 - arrive;
            FerryCast.draw(c, x, 345 - 22 * Math.sin(Math.PI * arrive), p.id, t, {
                face: moving ? side : -side, angry: p.late, walk: moving || arrive > 0 || advance > 0, reduced,
            });
            if (watching) {
                line(c, ink, x - side * 9, 324, x - side * 25, 301, 8);
                line(c, '#ffd18f', x - side * 9 + 2, 324, x - side * 25 + 2, 301, 4);
                sparkle(c, x - side * 27, 294, 7, gold);
            }
            const y = 260 + Math.round(2 * Math.sin(t * 3 + i));
            c.save();
            c.translate(x, y);
            const size = Math.min(1, gap / 41);
            c.scale(size, size);
            c.translate(-x, -y);
            const border = p === match ? (atSide ? '#14ffe1' : gold) : watching || moving ? '#fe91e3' : ink;
            box(c, border, x - 20, y - 19, 40, 38);
            box(c, border, x - 6, y + 18, 12, 6);
            box(c, p.late ? '#ff977e' : '#fff9df', x - 17, y - 16, 34, 32);
            if (p.pending) label(c, '…', x, y - 4, 22, ink, null);
            else plate(c, p.dish, x, y + 8, .9);
            if (!p.pending && game.state !== 'ready') {
                const pct = Math.max(0, 1 - p.wait / p.patience);
                box(c, '#c99f83', x - 14, y + 11, 28, 3);
                box(c, pct < .25 ? '#dd5738' : '#15968f', x - 14, y + 11, Math.ceil(28 * pct), 3);
            }
            c.restore();
        }
        if (served) {
            const x = firstX + side * (served.index * gap - step * 95);
            const y = 345 - 38 * Math.sin(Math.PI * step);
            c.globalAlpha = 1 - step * step;
            FerryCast.draw(c, x, y, served.guest, t, { face: -side, carrying: true, walk: true });
            plate(c, served.dish, x - 10 * side, y - 16, .85);
        }
        c.globalAlpha = 1;
    }

    function foam(c, game, t) {
        for (const side of [-1,1]) {
            const edge = side === -1 ? 100 : 860;
            for (let i = 0; i < 23; i++) {
                const x = edge + side * (Math.sin(1.2 * t + i / 3) * 6 + i * 4 - 65);
                const y = 442 + Math.sin(t * 2 + i) * 3 - (i > 15 ? i - 15 : 0);
                box(c, i % 3 ? '#89e4ff' : '#4e78b8', x, y, 10, 3);
            }
            if (game.leak !== side) continue;
            glow(c, '#53c7ff88', edge, 377, 59);
            for (let i = 0; i < 32; i++) {
                const u = (t * 1.6 + i / 32) % 1;
                const x = edge + side * (50 - u * (96 + 14 * (i % 4)));
                const y = 411 - (65 + i % 5 * 7) * Math.sin(u * Math.PI) - 30 * u;
                box(c, ['#91faff','#fff5ee','#57c9ea','#4993fb'][i % 4], x, y, 6, 6 + i % 4);
            }
            box(c, '#370d26', edge - 43, 301, 86, 35);
            box(c, '#ff776a', edge - 43, 334, 86, 3);
            label(c, '進水！', edge, 319, 22, '#ffaf92');
        }
    }
    function stationMarkers(c, game, t) {
        const colors = { ready: '#8bffd6', cooking: gold, empty: ivory, ice: light, mix: '#8bffd6' };
        const hasBucket = game.holding === 'bucket';
        if (hasBucket) for (const dx of [s.bucketLeft, s.bucketCenter, s.bucketRight]) {
            const on = game.dropX() === dx;
            box(c, on ? light : gold, dx - 23, 372, 46, 5);
            label(c, on ? '可放桶' : '放桶', dx, 403, 17, on ? light : ivory);
        }
        function mark(x, name, color) {
            const close = Math.abs(game.x - x) < 47;
            label(c, name, x, close ? 399 : 364, 17, color);
        }
        if (!hasBucket) mark(game.bucketX, game.iceFor && !game.holding ? '取冰' : '冰桶', game.iceFor ? light : ivory);
        mark(s.pump, game.pumping ? '抽水中' : '幫浦', game.water > 0 ? light : ivory);
        for (const stove of game.stoves) {
            const { state, dish } = stove;
            const text = game.canFlip(stove) ? '翻面！' :
                state === 'ice' ? game.holding === 'ice' ? '放冰' : '等冰' :
                state === 'mix' ? '組合！' :
                state === 'ready' ? dish.method === 'fry' ? '起鍋！' :
                    dish.method === 'batch' && !game.canCook(stove) ? '等點餐' : stove.portions > 1 ? '剩兩碗' : '可取餐' :
                state === 'cooking' ? stove.flipped ? '已翻面' : '製作中' : dish.name;
            const focus = game.nearby() === stove && (!game.holding || game.holding === 'ice' && game.iceFor === dish.id);
            const near = Math.abs(game.x - dish.x) < 55;
            const width = game.endless || game.stoves.length > 2 ? 67 : 90;
            label(c, text, dish.x, near ? 177 : 322, Math.min(near ? 21 : 17, Math.floor(width / text.length)),
                game.perfectLeft(stove) > 0 ? '#8bffd6' : focus ? '#fff690' : colors[state]);
            if (focus) box(c, gold, dish.x - 26, 337, 52, 4);
        }
        // The red scarf and caret distinguish the moving player in the crowd.
        const y = 302 + Math.round(3 * Math.sin(t * 5));
        const x = Math.round(game.x);
        for (let i = 0; i < 5; i++) box(c, ink, x - 12 + i * 2, y + i * 2, 24 - i * 4, 5);
        for (let i = 0; i < 4; i++) box(c, '#ffec61', x - 8 + i * 2, y + 2 + i * 2, 16 - 4 * i, 3);
    }

    function weather(c, game, t, reduced) {
        // The next direction can appear before an active gust or swell has ended.
        const cue = game.warning || game.current;
        if (!cue) return;
        const x = cue.side < 0 ? 265 : 695;
        if (cue.type === 'wind') {
            box(c, ivory, x, 127, 4, 71);
            for (let j = 0; j < 14; j++) {
                const wave = Math.sin(t * 7 - j / 3) * j / 3;
                box(c, j % 5 < 3 ? '#ff644b' : ivory, x + cue.side * j * 4, 135 + j / 2 + wave, 5, 20 - j);
            }
        }
        if (cue.type === 'flare' && game.warning) {
            sparkle(c, x, 157, 12 + Math.round(Math.sin(t * 4) * 3), '#ff92dd');
        }
        if (cue.type === 'tour' || cue.type === 'swell') {
            const d = Math.max(0, cue.at - game.time) / 5;
            const sx = x + cue.side * (20 + (reduced ? 0 : 115 * d)), y = 204 + Math.sin(t * 2) * 3;
            box(c, ink, sx - 38, y, 76, 12);
            box(c, ivory, sx - 32, y - 17, 54, 18);
            box(c, '#f07445', sx - 34, y - 20, 59, 5);
            for (let i = 0; i < 5; i++) box(c, '#436289', sx - 29 + i * 10, y - 13, 7, 9);
            for (let j = 0; j < 16; j++) box(c, j % 2 ? light : ivory, sx - 48 + 6 * j, y + 13 + Math.sin(j * .8 + t * 7) * 4, 9, 4);
        }
        const event = game.current;
        if (!event) return;
        if (game.rain) {
            box(c, '#10214366', 0, 0, 960, 540);
            for (let j = 0; j < 135; j++) {
                const y = (j * 431 + t * (295 + j % 3 * 74)) % 560;
                const dx = ((j * 179 - y / 4) % 975 + 975) % 975;
                line(c, '#9cd6ff90', dx, y, dx - 3, y + 13);
            }
        } else if (event.type === 'wind') {
            for (let i = 0; i < 20; i++) {
                const u = ((t * .55 + i * .31) % 1) * 1060 - 50;
                box(c, '#a3fff8a6', event.side > 0 ? u : 960 - u, 110 + (i * 133) % 260, 36 + i % 4 * 16, 2);
            }
        } else if (event.type === 'swell') {
            for (let i = 0; i < 65; i++) {
                const y = 400 - 80 * Math.sin(i / 65 * Math.PI) + Math.sin(i * .4 - t * 6) * 8;
                const edge = event.side < 0 ? i * 4 : 960 - i * 4;
                box(c, '#3975b9', edge, y, 5, 420 - y);
                box(c, i % 3 ? light : ivory, edge, y, 6, 9);
            }
        } else if (event.type === 'flare') {
            for (let j = 0; j < 3; j++) {
                const u = reduced ? .67 : ((t - event.at + 1.5 - j * .4) % 1.5) / 1.5;
                const size = Math.round(74 * Math.sqrt(u));
                const px = 480 + event.side * (185 + j * 93), py = 115 + j % 2 * 66 + u * u * 40;
                const hue = ['#ff90bf', gold, light][j];
                for (let i = 0; i < 21; i++) {
                    const a = i * 2 * Math.PI / 21;
                    for (let k = 0; k < 3; k++) {
                        const r = size * (1 - k / 8);
                        box(c, k === 0 ? ivory : hue, px + Math.cos(a) * r, py + Math.sin(a) * r, 4 - k, 4 - k);
                    }
                }
            }
        }
    }

    function create(canvas) {
        const c = canvas.getContext('2d', { alpha: false });
        const ferry = layer(960, 540);
        rigging(ferry);
        stall(ferry);
        hull(ferry);
        const fx = [];
        function notice(event, now) {
            const { type, side } = event;
            if (type === 'turned') {
                fx.push({ ...event, time: now });
                return;
            }
            if (type !== 'serve' && type !== 'arrive' && type !== 'late') return;
            if (type === 'late' && fx.some(f => f.type === type && f.side === side && now - f.time < .5)) return;
            fx.push({ ...event, x: side < 0 ? 183 : 777, time: now });
        }
        function render(game, ambient, reduced, capsize = 0) {
            const ready = game.state === 'ready';
            const t = reduced ? 0 : ready ? ambient : game.time + capsize * .8;
            const sink = capsize * capsize * (3 - 2 * capsize);
            const roll = ready ? .002 * Math.sin(t) : game.tilt * .078 + game.leak * .34 * sink;
            const bob = Math.round(Math.sin(t * 1.8) * 2);
            drawHarbor(c, t, reduced, game.level.region);
            weather(c, game, t, reduced);
            c.save();
            c.imageSmoothingEnabled = false;
            if (capsize) {
                c.beginPath();
                c.rect(0, 0, 960, 492 - 52 * sink);
                c.clip();
            }
            c.translate(480, 389 + bob + game.water * 8 + 83 * sink);
            c.rotate(roll);
            c.translate(-480, -389);
            c.drawImage(ferry.canvas, 0, 0);
            label(c, game.level.port.short.split('').join(' ') + ' 號', 480, 414, 16, '#bbe9e8');
            // Open cutaway into the hold as soon as water gets in.
            if (game.water > 0) {
                box(c, ink, 381, 401, 198, 27);
                const h = Math.ceil(22 * game.water);
                box(c, '#2b6aa9', 384, 426 - h, 192, h);
                for (let i = 0; i < 24; i++) {
                    box(c, light, 384 + 8 * i, 426 - h + Math.sin(i + t * 5) * 2, 8, 3);
                }
                label(c, '船艙積水', 480, 412, 15);
            }
            passengers(c, game, t, reduced, -1, fx);
            passengers(c, game, t, reduced, 1, fx);
            label(c, game.stoves.length === 1 ? '魚 丸 湯' : game.level.port.short + '小吃', 480, 220, 23, ivory, null);
            const turn = !reduced && fx.find(f => f.type === 'turned' && game.time - f.time < .36);
            for (const stove of game.stoves) {
                pot(c, game, stove, t, turn && stove.dish.x === turn.x ? (game.time - turn.time) / .36 : 0);
            }
            pump(c, game.pumping, t);
            if (game.holding !== 'bucket') bucket(c, game.bucketX, 345);
            foam(c, game, t);
            if (!ready) stationMarkers(c, game, t);
            const x = game.x;
            box(c, '#492535a6', x - 20, 382, 40, 6);
            const serving = !reduced && !game.holding && fx.find(f => f.type === 'serve' && game.time - f.time < .26);
            FerryCast.draw(c, x, 385, 'chef', t, {
                walk: game.walking, carrying: !!game.holding || turn || serving || game.pumping,
                face: serving ? serving.side : game.pumping ? Math.sign(s.pump - x) || game.face : game.face,
                reach: !!(turn || serving), pumping: game.pumping, reduced,
            });
            if (game.holding === 'bucket') bucket(c, x + 14 * game.face, 370, .65);
            if (game.holding && game.holding !== 'bucket') plate(c, game.holding, x + 12 * game.face, 370);
            for (let i = fx.length - 1; i >= 0; i--) {
                const effect = fx[i];
                const age = game.time - effect.time;
                if (age > 1.35) { fx.splice(i, 1); continue; }
                if (effect.type === 'turned') continue;
                const y = (effect.type === 'arrive' ? 226 : 198) - (reduced ? 0 : age * 18);
                const extra = effect.late ? '補送' : effect.bonus ? '連單' : '送達';
                const text = effect.type === 'serve' ? (effect.quality ? '完美' : '') + extra + ' +$' + effect.amount :
                    effect.type === 'late' ? '催單！斷連' : '+' + effect.count + ' 登船';
                c.globalAlpha = Math.min(1, 3 * (1.35 - age));
                label(c, text, effect.x, y, 21, effect.type === 'late' ? '#ff9b89' : effect.type === 'arrive' ? light : gold);
            }
            c.restore();
            if (capsize) {
                const x = 480 + game.leak * (340 - sink * 205);
                for (let i = -48; i <= 48; i++) {
                    const wave = Math.cos(i * 1.4 + t * 3) * 4;
                    const spray = Math.sin(Math.PI * capsize) * (54 - Math.abs(i));
                    const y = 492 - 52 * sink + wave - spray * (.7 + Math.sin(i));
                    box(c, i % 3 ? light : '#fffdda', x + i * 6, y, 8, 5);
                }
            }
        }
        return { render, notice, clear: () => { fx.length = 0; } };
    }

    window.FerryRenderer = { create, drawTitle };
})();
