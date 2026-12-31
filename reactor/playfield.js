// Artwork printed under the clear playfield. Painted once at startup.
export function paintPlayfield(ctx, { W, H, WALLS, BUMPERS, CORE, RAILS, SHOOTER }) {
    const TAU = Math.PI * 2;
    const cyan = '#26ecff', pink = '#fd3795', gold = '#ffab32', violet = '#b865ff';
    const line = (points, color, width = 1, fill = null) => {
        ctx.beginPath();
        points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    function ring(x, y, r, color, width = 1, a = 0, b = TAU) {
        ctx.beginPath(); ctx.arc(x, y, r, a, b);
        ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
    }
    function pool(x, y, rx, ry, color) {
        ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
        const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        light.addColorStop(0, color); light.addColorStop(1, color.slice(0, 7) + '00');
        ctx.fillStyle = light; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    }
    function print(text, x, y, size, color, weight = 800) {
        ctx.textAlign = 'center'; ctx.fillStyle = color;
        ctx.font = weight + ' ' + size + 'px Arial, sans-serif'; ctx.fillText(text, x, y);
    }
    function neon(path, color, width = 2) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.shadowColor = color; ctx.shadowBlur = 15;
        line(path, color, width); ctx.shadowBlur = 6; line(path, color + '88', width * .48);
        ctx.restore();
    }

    // Dark anodised rim, corner vents, and a deep space silkscreen.
    const base = ctx.createLinearGradient(0, 0, W, H);
    ['#253664', '#080e23', '#21193b', '#0f2542', '#090b21'].forEach((c, i) => base.addColorStop(i / 4, c));
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const x of [11, 588]) {
        for (let y = 80; y < 900; y += 14) {
            line([[x - 5, y + 6], [x + 5, y]], '#040918', 7);
            line([[x - 5, y + 9], [x + 5, y + 3]], '#5776a2', .8);
        }
    }
    for (let i = 0; i < 5; i++) {
        line([[12, 125 - i * 15], [104 - i * 15, 12]], '#070d22', 7);
        line([[12, 128 - i * 15], [104 - i * 15, 15]], '#496393', 1.3);
        line([[584, 112 - i * 15], [500 + i * 15, 12]], '#060a1a', 7);
        line([[584, 115 - i * 15], [500 + i * 15, 15]], '#496393', 1.3);
    }
    ctx.save();
    const boundary = [[24, 832], [24, 198], [40, 110], [103, 47], [178, 30], [499, 30], [581, 122], [581, 888], [528, 888], [528, 920], [24, 920]];
    line(boundary, '#365082', 8, '#070a20'); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (const [x, y, a, b, color] of [
        [125, 160, 260, 310, '#00578d88'], [391, 85, 265, 220, '#5831cc77'],
        [230, 378, 340, 190, '#49106770'], [77, 518, 226, 210, '#06298286'],
        [494, 554, 230, 300, '#4e168b84'], [251, 814, 280, 260, '#07336ca1'],
    ]) pool(x, y, a, b, color);
    let seed = 119;
    const random = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
    for (let i = 0; i < 1800; i++) {
        const x = random() * W, y = random() * H;
        const size = random() * 1.9;
        ctx.fillStyle = i % 5 ? '#96c5ff63' : '#ffc8f492'; ctx.fillRect(x, y, size, size);
        if (i < 32) {
            pool(x, y, 10, 10, '#427df462');
            line([[x - 3, y], [x + 3, y]], '#96cdf9b8');
            line([[x, y - 4], [x, y + 4]], '#96cdf9b8');
        }
    }
    ctx.globalCompositeOperation = 'source-over';

    // Orbit lanes are recessed enamel with luminous arrows, never extra colliders.
    for (const [i, rail] of RAILS.entries()) {
        const color = i ? violet : cyan;
        const path = i ? [[486, 417], [488, 300], [479, 197], [462, 152], [416, 107]] :
            [[80, 417], [77, 301], [84, 211], [108, 155], [153, 108]];
        line(path, '#05091b', 54); line(path, color + '66', 50);
        line(path, '#060b26', 47); line(path, color + '44', 39); line(path, '#050a24', 35);
        line(path, color + '20', 30);
        for (let j = 0; j < 7; j++) {
            const x = i ? 482 + Math.min(6, j * 2) : 84 - Math.min(6, j * 2), y = 200 + j * 32;
            line([[x - 11, y + 4], [x, y - 5], [x + 11, y + 4]], '#010418', 9);
            neon([[x - 10, y + 4], [x, y - 5], [x + 10, y + 4]], color, 3);
        }
        pool(rail.x, rail.y, 80, 250, color + '48');
        print('ORBIT', i ? 486 : 80, 446, 11, color);
        for (let j = 0; j < 6; j++) {
            const X = d => CORE.x + (i ? d : -d);
            const a = 72 + j * 11;
            line([[X(a), 139], [X(a + 52), 197 + j * 7], [X(a + 50), 333 + j * 10],
                [X(a + 10), 395 + j * 9], [X(a + 10), 516], [X(16 + j * 12), 603 + j * 6]], i ? '#7656a76c' : '#2572ac77', j === 1 ? 3 : 1.4);
        }
    }

    // Raised gold print, winged sector badge and foil dials.
    ctx.save(); ctx.translate(291, 105); ctx.transform(1, 0, -.15, 1, 0, 0);
    const lettering = ctx.createLinearGradient(0, -40, 0, 4);
    ['#ffffff', '#bcfaff', '#94c5ff', '#597fdb', '#d7fcff'].forEach((c, i) => lettering.addColorStop(i / 4, c));
    ctx.shadowColor = '#408dfc'; ctx.shadowBlur = 25;
    print('REACTOR', 0, 4, 47, '#37458c', 1000);
    print('REACTOR', 0, 0, 47, lettering, 1000); ctx.restore();
    print('P I N B A L L   /   0 7', 291, 127, 11, '#f7c67d');
    for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
            const y = 80 + j * 10, x = 291 + side * 126;
            neon([[x, y], [x + side * (28 - j * 8), y]], gold, 3.5);
        }
    }
    for (const [i, { x, y, r }] of [...BUMPERS, CORE].entries()) {
        const big = i === 3, color = [cyan, violet, pink, gold][i];
        const radius = big ? 81 : r + 17;
        pool(x, y + 10, radius * 2, radius * 2, color + '45');
        ring(x, y, radius, color + '8c', 1.7);
        ring(x, y, radius + 5, color + '66');
        for (let j = 0; j < (big ? 48 : 20); j++) {
            const a = j * TAU / (big ? 48 : 20);
            ring(x, y, radius - 4, j % 4 ? color + '8e' : color, j % 4 ? 3 : 7, a, a + .042);
        }
        if (big) {
            for (let j = 0; j < 8; j++) {
                const a = j * TAU / 8;
                ring(x, y, radius + 11, '#b67345', 3, a + .065, a + .46);
                ring(x, y, radius + 16, '#ec9a65', 1.5, a + .13, a + .6);
            }
        }
        pool(x + 3, y + 10, r * 1.5, r * 1.5, '#010317ff');
        pool(x, y + 25, r * 1.6, r * 2, color + '57');
    }

    for (const sign of [-1, 1]) {
        const x = d => 289 + sign * d;
        const color = sign === 1 ? violet : cyan;
        // Inlaid split chevrons and gold keylines frame the return lanes.
        for (let j = 0; j < 3; j++) {
            const path = [[x(192 - j * 8), 481], [x(133 - j * 8), 562], [x(69 - j * 11), 622], [x(29 - j * 9), 622]];
            line(path, '#03071c', 7); line(path, j === 1 ? '#df9458' : '#69588d', 2);
        }
        const panel = [[x(176), 568], [x(102), 637], [x(133), 704], [x(185), 586], [x(176), 568]];
        line(panel, '#ffc072', 3, '#06091c'); line(panel, color, 1);
        for (let j = 0; j < 3; j++) {
            const y = 624 + 13 * j;
            neon([[x(125 + j * 3), y + 13], [x(119 + j * 3), y], [x(140 + j * 3), y - 14]], color, 3);
        }
        pool(x(101), 789, 127, 72, color + '6a');
        pool(x(118), 697, 120, 190, pink + '3a');
        for (let j = 0; j < 3; j++) {
            const d = 238 - j * 9;
            line([[x(d), 773], [x(d - 96), 839], [x(d - 96), 854]], j === 0 ? '#f8bf6c' : '#6476b4', 1.7);
        }
        for (let j = 0; j < 5; j++) {
            const a = x(165 + j * 14);
            line([[a, 844], [a + 9 * sign, 834]], color + '8b', 4);
        }
    }
    for (const y of [750, 779, 809]) line([[47, y - 3], [51, y + 2], [55, y - 3]], '#ffc17c', 1.7);
    print('OUT', 53, 844, 10, '#ff917c');
    print('D R A I N', 289, 902, 11, '#e275a6');
    for (let j = 0; j < 3; j++) {
        const y = 704 + j * 22;
        line([[260 + j * 6, y], [289, y - 15], [318 - j * 6, y]], '#141634', 10);
        line([[260 + j * 6, y], [289, y - 15], [318 - j * 6, y]], j === 0 ? '#c78746' : '#655592', 4);
    }

    const lane = (SHOOTER.x + 578) / 2;
    line([[lane, 225], [lane, 879]], '#02071a', 49);
    for (const edge of [-1, 1]) {
        const x = lane + edge * 16;
        line([[x, 216], [x, 868]], '#615892', 2.5);
        for (let i = 0; i < 45; i++) {
            const y = 240 + i * 12;
            line([[x, y], [x - edge * (i % 5 ? 3 : 8), y]], '#dc985d', 1);
        }
    }
    for (let i = 0; i < 10; i++) {
        const y = 258 + i * 27;
        line([[lane - 8, y], [lane, y - 8], [lane + 8, y]], '#874736', 3);
    }
    ctx.restore();
    // Baked penumbra and light spill mirror the exact collision paths.
    for (const wall of WALLS) {
        const { ax, ay, bx, by, kind } = wall;
        const path = [[ax, ay], [bx, by]];
        const color = kind === 'sling' ? pink : ax >= SHOOTER.x ? gold : ax < 290 ? cyan : violet;
        ctx.save(); ctx.shadowBlur = 20; ctx.shadowColor = '#00000e';
        line([[ax + 3, ay + 7], [bx + 3, by + 7]], '#010413dc', 13);
        ctx.globalCompositeOperation = 'lighter'; ctx.shadowBlur = 42; ctx.shadowColor = color;
        line(path, color + '60', 16); ctx.shadowBlur = 17; line(path, color + '73', 7); ctx.restore();
    }
}
