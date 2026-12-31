import * as THREE from '../vendor/three-r186/build/three.module.js';
import { paintPlayfield } from './playfield.js?v=1';

const TAU = 2 * Math.PI;
const CYAN = '#13eaff', VIOLET = '#ad52ff', PINK = '#ff2085', GOLD = '#ff9e16';
const colors = [CYAN, VIOLET, PINK];
const white = new THREE.Color('#ffffff');

function painted(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'));
    return c;
}

// The six faces depict the strip lights and dark ceiling of the cabinet.
// A shared reflection map keeps the chrome readable even at phone scale.
function studio() {
    const faces = [CYAN, VIOLET, '#edfaff', GOLD, '#95aeff', '#253467'].map((tint, i) =>
        painted(128, 128, ctx => {
            const sky = ctx.createLinearGradient(0, 0, 0, 128);
            for (const [t, color] of [[0, '#091333'], [.14, tint], [.25, '#151d3b'], [.45, '#030620'],
                [.5, '#91a9d5'], [.56, '#0d132d'], [.86, '#344779'], [1, '#0a1022']]) sky.addColorStop(t, color);
            ctx.fillStyle = sky; ctx.fillRect(0, 0, 128, 128);
            ctx.translate(64, 64); ctx.rotate(i % 2 ? -.27 : .23);
            ctx.shadowColor = tint; ctx.shadowBlur = 11;
            ctx.fillStyle = '#f6fcff'; ctx.fillRect(-88, -37, 176, 12);
            ctx.fillRect(-50, -90, 12, 170); ctx.fillRect(52, -90, 4, 170);
            ctx.fillStyle = tint; ctx.fillRect(-80, 23, 160, 8); ctx.fillRect(36, -75, 5, 160);
        }));
    const texture = new THREE.CubeTexture(faces);
    texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
    return texture;
}

// Fixed hardware shares a draw call per finish. Keep moving parts independent.
function batch(group) {
    const buckets = new Map();
    for (const mesh of group.children) {
        const list = buckets.get(mesh.material) || [];
        list.push(mesh); buckets.set(mesh.material, list);
    }
    group.clear();
    for (const [material, meshes] of buckets) {
        const count = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
        const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3), index = [];
        let offset = 0;
        for (const mesh of meshes) {
            mesh.updateMatrix();
            const g = mesh.geometry.applyMatrix4(mesh.matrix);
            positions.set(g.attributes.position.array, offset * 3);
            normals.set(g.attributes.normal.array, offset * 3);
            const n = g.attributes.position.count;
            if (g.index) for (const i of g.index.array) index.push(i + offset);
            else for (let i = 0; i < n; i++) index.push(i + offset);
            offset += n; g.dispose();
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        g.setIndex(index);
        group.add(new THREE.Mesh(g, material));
    }
}

export function tableView({ W, H }) {
    // Table coordinates are (x, -y, height). Compensate for foreshortening
    // along the long axis. This transform is shared with all screen cues.
    const distance = 3000, slope = .5, focus = 2730, offsetY = 33;
    const camera = new THREE.PerspectiveCamera(360 / TAU * 2 * Math.atan(H / (2 * focus)), W / H, 1000, 5000);
    camera.position.set(W / 2, -H / 2 - distance * Math.sin(slope), distance * Math.cos(slope));
    camera.lookAt(W / 2, -H / 2, 0);
    const offset = (dx, dy) => camera.setViewOffset(W, H, -dx, offsetY - dy, W, H);
    offset(0, 0);
    camera.updateMatrixWorld();
    const deck = new THREE.Group();
    deck.scale.y = 1.20; deck.position.y = H / 2 * (deck.scale.y - 1);
    deck.updateMatrixWorld();
    const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(deck.matrixWorld);
    const point = new THREE.Vector3();
    function project(x, y, z = 0) {
        point.set(x, -y, z).applyMatrix4(projection);
        return { x: (point.x + 1) * W / 2, y: (1 - point.y) * H / 2 };
    }
    return { camera, deck, offset, project };
}

export function createTable(canvas, api, flippers) {
    const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!context) return null;
    const gl = new THREE.WebGLRenderer({ canvas, context, antialias: true });
    const { W, H, WALLS, BUMPERS, CORE, RAILS, SHOOTER, BALL_R } = api;
    const { camera, deck, offset, project } = tableView(api);
    const scene = new THREE.Scene(), frame = new THREE.Group();
    scene.background = new THREE.Color('#06091a');
    scene.add(deck); deck.add(frame);
    // Selective bloom follows the top filaments. Bake the two blur widths once
    // in screen space so play needs no full-screen blur or frame readback.
    const railGlow = painted(W, H, ctx => {
        ctx.lineCap = 'round';
        for (const edge of WALLS) {
            const { ax, ay, bx, by, kind } = edge;
            const { color, h } = finish(edge);
            const a = project(ax, ay, h + 4), b = project(bx, by, h + 4);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            ctx.shadowColor = color; ctx.strokeStyle = color;
            for (const blur of [22, 7]) {
                ctx.shadowBlur = blur; ctx.lineWidth = blur * .35 + (kind === 'sling' ? 3 : 1);
                ctx.stroke();
            }
        }
    });
    const env = studio();
    function metal(color, reflectivity = .48, shininess = 65) {
        return new THREE.MeshPhongMaterial({ color, specular: 0xbdd5ff, shininess,
            envMap: env, combine: THREE.MixOperation, reflectivity });
    }
    const light = color => new THREE.MeshBasicMaterial({ color });
    const steel = metal('#7389ba', .62), dark = metal('#111a35', .15);
    const trim = metal('#f29a3e', .25), rubber = metal('#161326', .035, 28);
    const chrome = metal('#e9faff', .83, 105);
    const lamps = new Map(), glass = new Map();
    function lamp(color) {
        if (!lamps.has(color)) lamps.set(color, light(color));
        return lamps.get(color);
    }
    function enamel(color) {
        if (!glass.has(color)) {
            const m = metal(color, .12, 40);
            m.emissive.set(color); m.emissiveIntensity = .25;
            glass.set(color, m);
        }
        return glass.get(color);
    }
    function place(parent, obj, x, y, z) {
        obj.position.set(x, -y, z); parent.add(obj); return obj;
    }
    function piece(parent, geo, material, x, y, z) {
        return place(parent, new THREE.Mesh(geo, material), x, y, z);
    }
    function post(parent, material, x, y, z, r, height, top = r, count = 32) {
        const geo = new THREE.CylinderGeometry(top, r, height, count).rotateX(Math.PI / 2);
        return piece(parent, geo, material, x, y, z + height / 2);
    }
    function ring(parent, material, x, y, z, r, tube, arc = TAU, start = 0) {
        const geo = new THREE.TorusGeometry(r, tube, 8, Math.ceil(52 * arc / TAU), arc);
        const mesh = piece(parent, geo, material, x, y, z);
        mesh.rotation.z = start; return mesh;
    }
    function bar(parent, material, x, y, bx, by, z, width, height) {
        const geo = new THREE.BoxGeometry(Math.hypot(bx - x, by - y), width, height);
        const mesh = piece(parent, geo, material, (x + bx) / 2, (y + by) / 2, z);
        mesh.rotation.z = Math.atan2(y - by, bx - x); return mesh;
    }
    function bolt(parent, x, y, z, r) {
        post(parent, dark, x, y, z, r, 2, r, 12);
        post(parent, chrome, x, y, z + 2, r * .85, 2, r * .73, 12);
        post(parent, rubber, x, y, z + 4, r * .36, .4, r * .36, 6);
    }

    const artwork = new THREE.CanvasTexture(painted(W * 2, H * 2, ctx => {
        ctx.scale(2, 2); paintPlayfield(ctx, api);
    }));
    artwork.colorSpace = THREE.SRGBColorSpace;
    piece(deck, new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: artwork }), W / 2, H / 2, 0);
    const soft = new THREE.CanvasTexture(painted(128, 128, ctx => {
        const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        for (const [t, a] of [[0, 1], [.18, .68], [.42, .3], [.73, .06], [1, 0]]) g.addColorStop(t, 'rgba(255,255,255,' + a + ')');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    }));
    function haze(parent, color, x, y, z, w, h, alpha, shadow = false) {
        const m = new THREE.MeshBasicMaterial({ color, map: soft, transparent: true, opacity: alpha,
            depthWrite: false, blending: shadow ? THREE.NormalBlending : THREE.AdditiveBlending });
        const obj = piece(parent, new THREE.PlaneGeometry(w, h), m, x, y, z);
        obj.renderOrder = shadow ? 1 : 2;
        return obj;
    }
    scene.add(new THREE.HemisphereLight(0xe9f6ff, 0x6c4f99, 1.18));
    place(scene, new THREE.DirectionalLight(0xe3f7ff, 2.05), -200, 240, 560);
    place(scene, new THREE.DirectionalLight(0xcf9dff, .92), 560, -700, 330);
    const coreLight = place(deck, new THREE.PointLight(0xff8b19, 8800, 310, 2), CORE.x, CORE.y, 78);
    const strike = place(deck, new THREE.PointLight(0x70eeff, 0, 190, 2), 0, 0, 60);

    // Stacked chrome edge, black rubber and luminous filament for every face.
    const ends = new Set();
    function finish({ ax, ay, bx, kind }) {
        const sling = kind === 'sling';
        const color = sling ? PINK : ax >= SHOOTER.x && bx >= SHOOTER.x && ay > 150 ? GOLD :
            (ax + bx) / 2 < 292 ? CYAN : VIOLET;
        return { color, sling, h: sling ? 16 : kind === 'rail' ? 21 : 14 };
    }
    for (const edge of WALLS) {
        const { ax, ay, bx, by, r } = edge;
        const { color, sling, h } = finish(edge);
        bar(frame, rubber, ax, ay, bx, by, h / 2, r * 2 + 3, h);
        bar(frame, enamel(color), ax, ay, bx, by, 5, r * 2 + 4, 2.4);
        bar(frame, steel, ax, ay, bx, by, h, r * 2 + 4, 3.5);
        bar(frame, dark, ax, ay, bx, by, h + 2, r * 2 + 1, 1.4);
        bar(frame, lamp(color), ax, ay, bx, by, h + 3, sling ? 7 : 4, 1.8);
        bar(frame, lamp('#efffff'), ax, ay, bx, by, h + 4, 1.45, .7);
        for (const [x, y] of [[ax, ay], [bx, by]]) {
            const key = x + '/' + y;
            if (ends.has(key)) continue;
            ends.add(key);
            post(frame, dark, x, y, 0, r + 2, h + 2, r + 2, 16);
            ring(frame, lamp(color), x, y, h + 2, r + 1, 1.5);
            bolt(frame, x, y, h + 2, r);
        }
    }
    for (const sign of [-1, 1]) {
        const x = sign < 0 ? -3 : W + 3, color = sign < 0 ? CYAN : VIOLET;
        bar(frame, dark, x, -50, x, 943, 3, 24, 22);
        bar(frame, steel, x, -50, x, 943, 15, 20, 4);
        bar(frame, rubber, x, -50, x, 943, 18, 15, 3);
        bar(frame, lamp(color), x, -50, x, 943, 20, 3, 1);
        for (let y = 25; y < 930; y += 144) bolt(frame, x, y, 20, 6);
        const X = d => 289 + sign * d;
        const sling = new THREE.Shape();
        sling.moveTo(X(201), -588); sling.lineTo(X(191), -704); sling.lineTo(X(130), -741); sling.closePath();
        piece(frame, new THREE.ExtrudeGeometry(sling, { depth: 12, bevelEnabled: false }), dark, 0, 0, 0);
        const path = [[X(190), 637], [X(181), 696], [X(146), 721]];
        for (let i = 0; i < 2; i++) {
            bar(frame, trim, ...path[i], ...path[i + 1], 13, 7, 2);
            bar(frame, lamp(color), ...path[i], ...path[i + 1], 15, 4, 1);
        }
        bolt(frame, X(175), 689, 12, 6);
        haze(deck, PINK, X(164), 674, 21, 116, 238, .34).rotation.z = -sign * .39;
        // Floor pieces in the empty apron below the returning lanes.
        for (const d of [82, 215]) bolt(frame, X(d), 882, 0, 6);
        bar(frame, steel, X(72), 894, X(230), 894, 4, 9, 7);
        bar(frame, lamp(color), X(72), 894, X(230), 894, 8, 3, 1);
    }
    bar(frame, dark, 0, 6, 600, 6, 5, 21, 12);
    bar(frame, steel, 6, 6, 594, 6, 12, 8, 3);
    for (let i = 0; i < 12; i++) {
        const x = 27 + i * 46;
        bar(frame, lamp(i < 6 ? CYAN : VIOLET), x, 6, x + 37, 6, 14, 4, 1);
    }

    const drums = BUMPERS.map(({ x, y, r }, i) => {
        const color = colors[i];
        post(frame, dark, x, y, 0, r + 5, 5);
        ring(frame, lamp(color), x, y, 5, r + 3, 2.2);
        post(frame, steel, x, y, 5, r, 9, r - 6);
        post(frame, dark, x, y, 14, r - 5, 12);
        post(frame, lamp(color), x, y, 16, r - 4, 6);
        const cap = place(deck, new THREE.Group(), x, y, 0);
        post(cap, dark, 0, 0, 23, r - 1, 6, r + 2);
        post(cap, steel, 0, 0, 29, r + 2, 4, r - 1);
        post(cap, enamel(color), 0, 0, 33, r - 1, 4, r - 3);
        ring(cap, lamp(color), 0, 0, 34, r - 1, 2.5);
        ring(cap, lamp('#ffefff'), 0, 0, 36, r - 2, .95);
        post(cap, dark, 0, 0, 37, r - 6, 2);
        ring(cap, lamp(color), 0, 0, 39, r - 9, 1.6);
        // One, two or three illuminated bars match the capacitor number.
        for (let n = 0; n <= i; n++) {
            const dx = (n - i / 2) * 6.5;
            bar(cap, lamp('#ffffff'), dx, -7, dx, 7, 41, 3.4, 1.6);
        }
        batch(cap);
        const bulb = light('#17305a');
        post(cap, bulb, 0, 0, 39, r - 11, .8);
        const glow = haze(deck, color, x, y, 43, 138, 124, .35);
        const bounce = haze(deck, color, x, y + 26, 1, 98, 110, .6);
        const reflection = haze(deck, color, x, y + 40, 1, 48, 72, .33);
        return { cap, glow, bulb, bounce, reflection, color: new THREE.Color(color) };
    });

    const { x, y, r } = CORE;
    post(frame, dark, x, y, 0, r + 9, 9, r + 3, 12);
    ring(frame, trim, x, y, 9, r + 3, 4);
    post(frame, steel, x, y, 9, r, 14, r - 4);
    ring(frame, lamp(GOLD), x, y, 15, r - 1, 3);
    post(frame, dark, x, y, 22, r, 8, r + 1, 12);
    ring(frame, trim, x, y, 30, r, 3.5);
    ring(frame, lamp('#fff7ab'), x, y, 32, r - 3, 1.5);
    const rotor = place(deck, new THREE.Group(), x, y, 0);
    for (let i = 0; i < 3; i++) {
        const a = i * TAU / 3;
        ring(rotor, lamp(GOLD), 0, 0, 35, 28, 2.8, 1.68, a);
        ring(rotor, lamp('#fffad3'), 0, 0, 37, 26, 1.2, 1.15, a);
        ring(rotor, trim, 0, 0, 36, 19, 3, 1.65, a + .65);
    }
    batch(rotor);
    const fuel = piece(deck, new THREE.IcosahedronGeometry(14, 1), enamel('#ffac10'), x, y, 37);
    const cage = piece(deck, new THREE.IcosahedronGeometry(16, 0),
        new THREE.MeshBasicMaterial({ color: 0xfffbd4, wireframe: true }), x, y, 37);
    const sun = haze(deck, '#ff8612', x, y, 55, 191, 175, .72);
    const flare = haze(deck, '#ffcd54', x, y, 56, 210, 17, .75);
    haze(deck, '#fff5cc', x, y, 56, 50, 48, .95);
    haze(deck, GOLD, x, y + 43, 2, 78, 94, .68);
    const cells = [];
    for (let i = 0; i < 12; i++) {
        const a = TAU / 4 - (i + .5) * TAU / 12;
        ring(frame, dark, x, y, 2, 61, 6, .45, a - .225);
        ring(frame, trim, x, y, 5, 61, 4.5, .42, a - .21);
        const cell = light('#4b3246');
        ring(deck, cell, x, y, 8, 61, 3.35, .39, a - .195); cells.push(cell);
    }
    const channels = RAILS.map((rail, i) =>
        haze(deck, colors[i], rail.x, rail.y, 3, 112, 327, .27));
    const boots = flippers.map(({ x, y, length, r }, i) => {
        const color = colors[i], arm = place(deck, new THREE.Group(), x, y, 0);
        const shell = new THREE.Group(); arm.add(shell);
        function capsule(radius, z, height, material, bevel) {
            const shape = new THREE.Shape();
            shape.absarc(0, 0, radius, Math.PI * .5, Math.PI * 1.5);
            shape.absarc(length, 0, radius, -Math.PI * .5, Math.PI * .5);
            shape.closePath();
            const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelThickness: bevel, bevelSize: bevel,
                bevelEnabled: !!bevel, bevelSegments: 2, curveSegments: 8 });
            piece(shell, geo, material, 0, 0, z);
        }
        capsule(r, 2, 11, rubber, 1);
        capsule(r, 4, 2, lamp(color), .7);
        capsule(r, 14, 2, steel, 1.25);
        capsule(r - 2, 17, 1, enamel(color), 1);
        capsule(r - 4, 19, 1, lamp(color), .5);
        bar(shell, lamp('#edfcff'), 15, -3, length, -3, 21, 1.8, 1);
        post(shell, dark, 0, 0, 19, r + 1, 2);
        ring(shell, trim, 0, 0, 21, r, 1.45);
        bolt(shell, 0, 0, 21, 8);
        batch(shell);
        const glow = haze(arm, color, length / 2, 0, 22, 184, 48, .35);
        haze(arm, '#000000', length / 2, 0, 1, 205, 72, .93, true);
        haze(arm, color, length / 2, i ? -16 : 16, 1.3, 160, 40, .46);
        return { arm, glow };
    });
    const spring = place(deck, new THREE.Group(), 552, 878, 10);
    for (let i = 0; i < 8; i++) bar(spring, steel, -9, -36 + i * 4.5, 9, -33 + i * 4.5, 0, 3, 5);
    batch(spring);
    const plunger = place(deck, new THREE.Group(), 552, 840, 10);
    bar(plunger, trim, -13, 0, 13, 0, 0, 7, 13);
    bar(plunger, lamp(GOLD), -11, 0, 11, 0, 7, 3, 1);
    const launchLight = haze(deck, GOLD, 552, 810, 3, 65, 162, .5);
    batch(frame);

    const balls = Array.from({ length: 3 }, () => {
        const group = new THREE.Group(); deck.add(group);
        const sphere = piece(group, new THREE.SphereGeometry(BALL_R, 32, 20), metal('#e3f8ff', .62, 90), 0, 0, BALL_R);
        // Cancel the tabletop's perspective compensation on a round bearing.
        sphere.scale.y = 1 / deck.scale.y;
        haze(group, '#000000', 3, 6, .8, 39, 31, 1, true);
        const glow = haze(group, '#97e9ff', 0, 0, 1, 63, 58, .83);
        const glint = haze(group, '#ffffff', -3, 0, BALL_R * 2 + 1, 11, 11, 1);
        return { group, glow, glint };
    });

    const hotTint = new THREE.Color('#ffb139'), coldTint = new THREE.Color('#59d9ff');
    const orange = new THREE.Color(GOLD), red = new THREE.Color('#ff283b');
    const idle = new THREE.Color('#231d3c'), off = new THREE.Color('#3a2642');
    const lightOn = new THREE.Color('#ffda62');
    let step = 0, slowFrames = 0, lowResolution = false;
    function draw(game, effects, dx, dy) {
        const { reduced, elapsed, punch, corePunch, pulses } = effects;
        const t = reduced ? 0 : elapsed;
        const hot = game.overload > 0, tilt = game.tilted;
        const wave = Math.sin(t * (hot ? 8 : 3));
        const burst = reduced ? 0 : corePunch;
        // Reduce pixel cost on slower devices. Physics never depends on pixel ratio.
        if (step !== elapsed && game.state === 'running') {
            if (elapsed - step > .033) slowFrames = Math.min(25, slowFrames + 1);
            else slowFrames = Math.max(0, slowFrames - 1);
            step = elapsed;
        }
        // Hysteresis avoids reallocating both buffers on borderline frames.
        if (slowFrames >= 22) lowResolution = true;
        else if (slowFrames <= 2) lowResolution = false;
        const scale = Math.min(1.6, window.devicePixelRatio || 1) * (lowResolution ? .75 : 1);
        const width = Math.round(W * scale), height = Math.round(H * scale);
        if (canvas.width !== width || canvas.height !== height) gl.setSize(width, height, false);
        offset(dx, dy);

        strike.intensity = 0;
        for (const [i, drum] of drums.entries()) {
            const hit = punch.get(i) || 0, lit = !tilt && (game.litBumpers[i] || hot);
            drum.cap.position.z = reduced ? 0 : -5 * hit;
            drum.bulb.color.copy(tilt ? red : lit ? drum.color : idle).lerp(white, hit * .76);
            drum.glow.material.opacity = tilt ? .1 : (lit ? .78 : .34) + hit * .52;
            drum.reflection.material.opacity = .3 + hit * .68;
            drum.bounce.material.opacity = lit ? .9 : .48;
        }
        const last = pulses.at(-1);
        if (last && last.life > .22 && !reduced) {
            strike.position.set(last.sourceX, -last.sourceY, 42);
            strike.color.set(last.color); strike.intensity = (last.life - .22) * 36000;
        }
        for (let i = 0; i < channels.length; i++) {
            const active = pulses.some(p => p.type === 'rail' && p.index === i);
            channels[i].material.opacity = active ? .95 : game.missionIndex === 1 ? .46 + wave * .11 : .19;
        }
        rotor.rotation.z = t * (hot ? -2.9 : -.67);
        fuel.rotation.y = cage.rotation.y = t * .88;
        cage.rotation.z = -t; coreLight.intensity = 7300 + wave * 1500 + burst * 11000;
        sun.material.color.copy(tilt ? red : hot ? hotTint : orange);
        sun.material.opacity = .54 + wave * .08 + burst * .32 + (hot ? .24 : 0);
        flare.material.opacity = .51 + wave * .12 + burst * .46;
        const level = hot ? game.overload / 22 : game.energy / 100;
        for (let i = 0; i < cells.length; i++) {
            cells[i].color.copy(tilt ? red : i < level * cells.length ? lightOn : off);
        }
        for (let i = 0; i < boots.length; i++) {
            const f = game.flippers[i], { arm, glow } = boots[i];
            arm.rotation.z = -f.angle;
            glow.material.opacity = tilt ? 0 : f.rising || f.angle === f.active ? .98 : .28;
            glow.material.color.set(tilt ? '#780c30' : colors[i]);
        }
        for (const [color, m] of lamps) {
            m.color.set(color);
            if (tilt) m.color.lerp(red, .88);
            else if (hot) m.color.lerp(orange, .32 + .13 * wave);
        }
        const power = game.plungerCharge;
        spring.scale.y = 1 - power * .72; plunger.position.y = -840 - power * 26;
        launchLight.material.opacity = game.staged ? .36 + power * .64 : .05;
        for (const [i, { group, glow, glint }] of balls.entries()) {
            const b = game.balls[i]; group.visible = !!b;
            if (!b) continue;
            group.position.set(b.x, -b.y, 0);
            glow.material.color.copy(hot ? hotTint : coldTint);
            glint.position.x = -3 + 1.5 * Math.sin(b.x / 22);
        }
        gl.render(scene, camera);
    }

    function indicators(ctx, game) {
        if (!game.tilted) {
            ctx.save(); ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = .42; ctx.drawImage(railGlow, 0, 0); ctx.restore();
        }
        const hot = game.overload > 0, charge = game.plungerCharge;
        function label(text, x, y, color, size) {
            const p = project(x, y);
            ctx.font = 'bold ' + size + 'px Consolas, monospace';
            ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#050719';
            ctx.strokeText(text, p.x, p.y); ctx.fillStyle = color; ctx.fillText(text, p.x, p.y);
        }
        if (!game.tilted) {
            label(hot ? 'OVERLOAD ×3  ' + Math.ceil(game.overload) + 's' : 'FUSION  ' + Math.floor(game.energy) + '%', 291, 588, '#ffd78c', 16);
        }
        if (game.staged) {
            const { x, y } = project(552, 785);
            ctx.save(); ctx.lineJoin = 'round';
            for (let i = 0; i < 10; i++) {
                const top = y - 14 * i;
                ctx.strokeStyle = i < charge * 10 ? '#fff4a6' : '#be6a39'; ctx.lineWidth = 4;
                ctx.beginPath(); ctx.moveTo(x - 8, top); ctx.lineTo(x, top - 6); ctx.lineTo(x + 8, top); ctx.stroke();
            }
            ctx.restore();
            label(charge ? Math.round(charge * 100) + '%' : 'PULL', 552, 608, '#ffe591', 13);
        }
    }
    // Cover only the rim. Keep the steel and moving reflection from the 3D mesh.
    function ballRims(ctx, game) {
        ctx.save();
        for (const b of game.balls) {
            const { x, y } = project(b.x, b.y, BALL_R);
            const radius = project(b.x + BALL_R, b.y, BALL_R).x - x;
            ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU);
            ctx.lineWidth = 4.6; ctx.strokeStyle = '#020622db'; ctx.stroke();
            ctx.lineWidth = 2.2; ctx.strokeStyle = game.overload ? '#fff8bd' : '#f2ffff'; ctx.stroke();
            ctx.beginPath(); ctx.arc(x - radius * .35, y - radius * .32, 2.5, 0, TAU);
            ctx.fillStyle = '#fff'; ctx.fill();
        }
        ctx.restore();
    }
    function dispose() {
        const materials = new Set();
        scene.traverse(obj => {
            if (obj.isMesh) { obj.geometry.dispose(); materials.add(obj.material); }
        });
        for (const m of materials) m.dispose();
        soft.dispose(); env.dispose(); artwork.dispose(); gl.dispose();
    }
    return { draw, project, indicators, ballRims, dispose };
}
