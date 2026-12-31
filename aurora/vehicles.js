import * as T from '../vendor/three-r186/build/three.module.js';

const PI = Math.PI;
const paints = [0xff4390, 0x27cdff, 0xffad32, 0x9450ff, 0x42ef92];
export const beacon = (color, intensity = 1) => new T.MeshBasicMaterial({
    color: new T.Color(color).multiplyScalar(intensity)
});
export function place(parent, mesh, x, y, z) {
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
}
function mesh(parent, g, mat, x, y, z) {
    return place(parent, new T.Mesh(g, mat), x, y, z);
}
function box(parent, mat, x, y, z, w, h, l) {
    return mesh(parent, new T.BoxGeometry(w, h, l), mat, x, y, z);
}
function line(parent, mat, a, b, r) {
    const start = new T.Vector3(...a), end = new T.Vector3(...b);
    const axis = end.clone().sub(start), middle = start.lerp(end, .5);
    const rod = mesh(parent, new T.CylinderGeometry(r, r, axis.length(), 6), mat, ...middle);
    rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return rod;
}

// Cross sections run from nose to tail. Separate normals retain crisp creases
// between the hood, shoulder, door and sill in the reflected environment.
function body(group, material, sections) {
    const coords = [], indices = [];
    for (const [z, width, height, base, bevel] of sections) {
        coords.push(-width * .81,base,z, -width,base + .09,z, -width,height - bevel,z,
            -width * .81,height - .018,z, 0,height,z, width * .81,height - .018,z,
            width,height - bevel,z, width,base + .09,z, width * .81,base,z);
    }
    const n = 9;
    for (let i = 1; i < sections.length; i++) for (let j = 0; j < n; j++) {
        const a = (i - 1) * n + j, b = (i - 1) * n + (j + 1) % n;
        indices.push(a, a + n, b, b, a + n, b + n);
    }
    const last = (sections.length - 1) * n;
    for (let i = 1; i < n - 1; i++) indices.push(0, i, i + 1, last, last + i + 1, last + i);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3)); g.setIndex(indices);
    const panels = g.toNonIndexed(); panels.computeVertexNormals(); g.dispose();
    return mesh(group, panels, material, 0, 0, 0);
}

// Rigid pieces with the same finish draw together. Each source geometry is owned.
function fuse(parent) {
    const parts = new Map();
    for (const piece of [...parent.children]) {
        if (!piece.isMesh || piece.material.map) continue;
        const material = piece.material;
        if (!parts.has(material)) parts.set(material, { position: [], normal: [] });
        const buffers = parts.get(material);
        piece.updateMatrix();
        const g = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry;
        g.applyMatrix4(piece.matrix);
        for (const k of ['position','normal']) for (const v of g.attributes[k].array) buffers[k].push(v);
        g.dispose(); piece.geometry.dispose(); parent.remove(piece);
    }
    for (const [mat, data] of parts) {
        const g = new T.BufferGeometry();
        for (const k of ['position','normal']) g.setAttribute(k, new T.Float32BufferAttribute(data[k], 3));
        parent.add(new T.Mesh(g, mat));
    }
}

function wheel(parent, x, y, z, radius, mats, detailed) {
    const group = place(parent, new T.Group(), x, y, z);
    const side = Math.sign(x);
    function disc(mat, radius, width, offset) {
        mesh(group, new T.CylinderGeometry(radius, radius, width, detailed ? 24 : 12), mat, side * offset, 0, 0).rotation.z = PI / 2;
    }
    disc(mats.tyre, radius, .27, 0); disc(mats.rim, radius * .72, .028, .133);
    if (detailed) {
        disc(mats.tyre, radius * .62, .024, .141);
        disc(mats.rim, .065, .047, .15);
        mesh(group, new T.TorusGeometry(radius * .73, .011, 5, 24), mats.blue, side * .15, 0, 0).rotation.y = PI / 2;
        for (let i = 0; i < 4; i++) box(group, mats.rim, side * .16, 0, 0, .018, .026, radius * 1.23).rotation.x = i * PI / 4;
    }
    fuse(group); return group;
}

// Soft wheel spray starts at each rear tyre. In local space the wake always
// follows the car, and phase comes from distance so a paused race stays still.
function wake(root, halo) {
    const count = 96, positions = new T.BufferAttribute(new Float32Array(count * 3), 3);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', positions.setUsage(T.DynamicDrawUsage));
    const material = new T.PointsMaterial({
        map: halo, size: .23, color: 0xb1caff, opacity: .052, blending: T.AdditiveBlending,
        transparent: true, depthWrite: false
    });
    const mist = new T.Points(geometry, material);
    mist.frustumCulled = false;
    mist.layers.set(1);
    root.add(mist);
    return (car, reduced) => {
        mist.visible = !reduced && car.speed > 20 && !car.inTunnel;
        if (!mist.visible) return;
        const speed = Math.min(1, (car.speed - 20) / 45);
        material.opacity = speed * .063;
        material.color.set(car.boosting ? 0x49edff : car.braking ? 0xff608c : 0xa3bfff);
        for (let i = 0; i < count; i++) {
            const t = (car.distance * .113 + i * .618034) % 1;
            const side = i % 2 ? -1 : 1;
            positions.setXYZ(i, side * (.92 + t * (.32 + .41 * Math.sin(i * 7.1))),
                .058 + t * (.17 + .25 * speed) * (1 + Math.sin(i * 5.8)), 1.58 + t * (1.7 + speed * 1.8));
        }
        positions.needsUpdate = true;
    };
}

export function createVehicle(type, paint, env, textures) {
    const root = new T.Group(), hull = new T.Group(), wheels = [];
    root.add(hull);
    const hero = type === 'player', truck = type === 'truck';
    const paintMaterial = (color, strength, shine) => new T.MeshPhongMaterial({
        color, envMap: env, combine: T.MixOperation, reflectivity: strength, shininess: shine, specular: 0xc7dcff
    });
    const mats = {
        tyre: new T.MeshStandardMaterial({ color: 0x080918, roughness: .82, metalness: .1 }),
        panel: paintMaterial(hero ? 0x5067ac : paints[paint], hero ? .49 : .15, 110),
        rim: paintMaterial(0x8994cb, .46, 65),
        glass: paintMaterial(0x081332, .27, 145),
        blue: beacon(0x1beaff, 2.2), lamp: beacon(0xff103f, 4),
        bright: beacon(0xff6898, 2.6), amber: beacon(0xff670d, 3.6)
    };
    const { tyre, rim, panel, glass, blue, lamp, bright, amber } = mats;
    const indicators = [];
    const jets = new T.Group(); root.add(jets);
    if (type === 'cell') {
        mesh(hull, new T.OctahedronGeometry(.57), blue, 0, 1.03, 0);
        mesh(hull, new T.TorusGeometry(.83, .055, 8, 28), beacon(0x4effcc, 3.8), 0, 1.03, 0);
        mesh(hull, new T.TorusGeometry(.76, .032, 8, 28), blue, 0, .08, 0).rotation.x = PI / 2;
    } else if (type === 'barrier') {
        box(hull, tyre, 0, .54, 0, 2.72, 1.05, .75);
        box(hull, amber, 0, .99, .39, 2.72, .08, .05);
        for (let i = -3; i <= 3; i++) box(hull, i % 2 ? amber : beacon('#eee8ef'), i * .34, .55, .4, .22, .74, .07).rotation.z = -.35;
        for (const side of [-1, 1]) {
            box(hull, rim, side * 1.09, .92, 0, .08, 1.16, .12);
            box(hull, amber, side * 1.09, 1.52, 0, .29, .23, .23);
            line(hull, amber, [0, 2.68, 0], [side * .77, 1.39, 0], .063);
        }
        line(hull, amber, [-.77, 1.39, 0], [.77, 1.39, 0], .063);
        box(hull, bright, 0, 1.98, 0, .11, .43, .11);
        box(hull, bright, 0, 1.61, 0, .11, .11, .11);
    } else if (truck) {
        box(hull, panel, 0, 1.63, -3, 2.38, 2.36, 2.05);
        box(hull, glass, 0, 2.05, -3.1, 2.4, .85, 2.02);
        box(hull, tyre, 0, .59, .04, 2.12, .54, 7.9);
        box(hull, panel, 0, 2.03, 1.04, 2.48, 2.7, 5.98);
        box(hull, glass, 0, 2.01, 4.05, 2.31, 2.43, .08);
        for (const side of [-1, 1]) {
            for (let i = 0; i < 12; i++) box(hull, rim, side * 1.24, 2.04, -1.85 + i * .51, .027, 2.54, .04);
            box(hull, amber, side * 1.12, 2.04, 4.11, .035, 2.33, .025);
            box(hull, rim, side * .3, 2.04, 4.13, .07, 2.38, .026);
            box(hull, lamp, side * .91, .63, 4.08, .43, .16, .04);
            for (const z of [-2.92, 2.2, 3.23]) wheels.push(wheel(root, side * 1.07, .46, z, .46, mats, false));
        }
        box(hull, amber, 0, 3.18, 4.13, 2.22, .052, .05);
        box(hull, blue, 0, .86, 4.13, 1.98, .045, .06);
    } else {
        // A wide, low wedge, recessed rear panel, and smoked wraparound greenhouse.
        body(hull, panel, [
            [-2.1,.77,.50,.18,.09],[-1.76,.94,.65,.16,.12],[-1.32,.99,.78,.15,.1],
            [-.72,.94,.73,.14,.1],[.46,.95,.79,.14,.14],[1.22,1.01,.86,.15,.14],
            [1.86,1,.86,.17,.12],[2.07,.94,.79,.22,.09]
        ]);
        body(hull, glass, [
            [-1.14,.79,.73,.57,.06],[-.38,.68,1.15,.69,.13],
            [.38,.68,1.17,.72,.13],[1.38,.81,.84,.72,.075]
        ]);
        box(hull, panel, 0, 1.157, .02, 1.12, .038, .8);
        box(hull, tyre, 0, .58, 2.075, 1.86, .37, .045);
        box(hull, tyre, 0, .29, 2.044, 1.7, .19, .106);
        box(hull, lamp, 0, .667, 2.108, 1.62, .035, .028);
        box(hull, blue, 0, .28, 2.11, 1.43, .019, .027);
        box(hull, bright, 0, .695, 2.121, .35, .017, .023);
        for (const side of [-1, 1]) {
            box(hull, lamp, side * .638, .619, 2.12, .55, .111, .035);
            box(hull, bright, side * .636, .639, 2.141, .49, .031, .013);
            line(hull, lamp, [side * .901,.65,2.133], [side * .816,.453,2.133], .035);
            box(hull, blue, side * .627, .47, -2.11, .41, .088, .05);
            line(hull, panel, [side * .61,1.13,.34], [side * .81,.79,1.51], .085);
            box(hull, panel, side * .91, .217, .01, .106, .13, 2.32);
            for (const z of [-1.31,1.32]) wheels.push(wheel(root, side * .88, .351, z, .351, mats, hero));
            if (!hero) continue;
            line(hull, blue, [side * .997,.291,-1.13], [side * .997,.291,1.26], .019);
            line(hull, rim, [side * .948,.732,-1.25], [side * 1.01,.812,1.35], .022);
            line(hull, tyre, [side * .74,.82,-.68], [side * 1.07,.92,-.64], .043);
            box(hull, panel, side * 1.059, .938, -.622, .212, .119, .169);
            box(hull, blue, side * 1.064, .936, -.531, .15, .025, .02);
            line(hull, blue, [side * .545,1.17,.42], [side * .659,.869,1.37], .013);
            line(hull, rim, [side * .808,.874,1.36], [side * .862,.833,1.99], .016);
            box(hull, tyre, side * .546, .97, 1.86, .046, .29, .2).rotation.x = .36;
            box(hull, tyre, side * .988, 1.102, 1.94, .047, .154, .34);
            box(hull, blue, side * .988, 1.18, 1.94, .048, .016, .34);
            for (const x of [.22, .32, .81]) box(hull, rim, side * x, .244, 2.079, .018, .135, .195);
            for (const [rad,mat,z] of [[.132,rim,2.116],[.103,tyre,2.132],[.071,blue,2.149]]) {
                mesh(hull, new T.CylinderGeometry(rad, rad, .114, 12), mat, side * .568, .335, z).rotation.x = PI / 2;
            }
            for (const [radius,len,tint] of [[.112,1.46,blue],[.067,.85,beacon(0xc6ffff,4)]]) {
                const jet = mesh(jets, new T.ConeGeometry(radius, len, 9), tint, side * .568, .335, len / 2);
                jet.rotation.x = PI / 2;
            }
        }
        if (hero) {
            for (let i = 0; i < 6; i++) {
                const z = .54 + i * .133;
                box(hull, tyre, 0, 1.159 - i * .044, z, 1.19 + .03 * i, .052, .086).rotation.x = .23;
                box(hull, rim, 0, 1.179 - i * .044, z + .041, 1.19 + .03 * i, .012, .015);
            }
            box(hull, panel, 0, 1.106, 1.922, 2.008, .063, .269).rotation.x = -.093;
            box(hull, blue, 0, 1.119, 2.066, 1.89, .011, .014);
            const plate = new T.MeshBasicMaterial({ map: textures.plate });
            mesh(hull, new T.PlaneGeometry(.405, .13), plate, 0, .512, 2.128);
        }
    }
    fuse(hull);
    if (truck || type === 'car') {
        for (const side of [-1, 1]) {
            const signal = place(root, new T.Group(), side * (truck ? 1.07 : .839),
                truck ? 1.03 : .769, truck ? 4.17 : 2.16);
            signal.name = 'indicator';
            box(signal, amber, 0, 0, 0, .298, .145, .075);
            for (const dy of [-1, 1]) {
                box(signal, amber, side * .56, dy * .16, 0, .48, .124, .084).rotation.z = -dy * side * .78;
            }
            indicators.push(signal);
        }
    }
    const spray = hero ? wake(root, textures.halo) : null;
    if (hero) jets.position.z = 2.16;
    const moving = truck || type === 'car' || hero;
    const footprint = new T.PlaneGeometry(truck ? 4.6 : 3.65, truck ? 10.6 : moving ? 6.32 : 3.2);
    const ground = mesh(root, footprint, new T.MeshBasicMaterial({
        map: textures.halo, transparent: true, depthWrite: false, opacity: .95,
        color: moving ? 0x000012 : type === 'cell' ? 0x02ffed : 0xff6326
    }), 0, .014, 0);
    ground.rotation.x = -PI / 2; ground.layers.set(1);
    return {
        root,
        update(object, now, reduced) {
            const lat = object.lateral || 0;
            hull.rotation.z = reduced ? 0 : T.MathUtils.clamp(lat * .006, -.055, .055);
            hull.rotation.x = hero && !reduced ? object.braking ? -.027 : object.boosting ? .014 : 0 : 0;
            for (const w of wheels) w.rotation.x = -(object.distance ?? object.z) / (truck ? .46 : .351);
            for (const [i, f] of indicators.entries()) f.visible = object.signal === 2 * i - 1 && (reduced || Math.sin(now * 12) > -.39);
            if (hero) {
                spray(object, reduced);
                lamp.color.set(0xff103f).multiplyScalar(object.braking ? 10 : 3.6);
                jets.visible = object.boosting;
                jets.scale.z = reduced ? .63 : 1 + Math.sin(now * 54) * .14;
            }
            if (type === 'cell') hull.rotation.y = reduced ? 0 : now * 2;
        }
    };
}
