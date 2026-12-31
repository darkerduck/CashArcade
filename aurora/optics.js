import * as T from '../vendor/three-r186/build/three.module.js';

export function texture(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'));
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
    return map;
}
export function studio() {
    const faces = [0,1,2,3,4,5].map(side => texture(128, 128, ctx => {
        const gradient = ctx.createLinearGradient(0, 0, 0, 128);
        const row = side === 2 ? ['#250361','#2368c4','#1a2061','#691faa','#161131'] :
            ['#150b48','#9f5aff','#1c1647','#090725','#11183d'];
        row.forEach((c,i) => gradient.addColorStop(i / 4, c));
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 7; i++) {
            ctx.fillStyle = i % 2 ? '#059bff' : '#fc31b6'; ctx.fillRect(i * 23 - 10, 46, 6, 21 + i * 3);
            ctx.fillStyle = '#75efff'; ctx.fillRect(0, 35, 128, 4);
        }
        ctx.fillStyle = '#e0f5ff'; ctx.fillRect(0, 18, 128, 8); ctx.fillRect(0, 69, 128, 4);
    }).image);
    const cube = new T.CubeTexture(faces); cube.colorSpace = T.SRGBColorSpace;
    cube.needsUpdate = true;
    return cube;
}

const vertex = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1., 1.);
    }`;

// A far-field sky rendered behind actual skyline geometry, in view-ray space.
export function horizon() {
    const material = new T.ShaderMaterial({
        depthWrite: false, depthTest: false, fog: false,
        uniforms: { inverseProjection: { value: new T.Matrix4() }, sky: { value: new T.Color() },
            sun: { value: new T.Color() }, clock: { value: 0 }, region: { value: 0 } },
        vertexShader: vertex,
        fragmentShader: `
        varying vec2 vUv;
        uniform mat4 inverseProjection;
        uniform vec3 sky, sun;
        uniform float clock, region;
        float hash(vec2 v) {
            vec3 p = fract(vec3(v.xyx) * .1031);
            p += dot(p, p.yzx + 33.33);
            return fract((p.x + p.y) * p.z);
        }
        void main() {
            vec3 ray = normalize((inverseProjection * vec4(vUv * 2. - 1., 1., 1.)).xyz);
            vec2 p = vec2(atan(ray.x, -ray.z), ray.y);
            float h = max(0., p.y);
            vec3 c = mix(sky, vec3(.008,.006,.056), smoothstep(-.06,.46,h));
            c += vec3(.14,.012,.23) * exp(-abs(h-.115)*9.);
            vec2 stars = p * 280.;
            c += step(.992, hash(floor(stars))) * (1.-smoothstep(.0,.22,length(fract(stars)-.5))) * .64;
            float a = .29 + .068 * sin(p.x * 4.3 + clock * .13) + .066 * sin(p.x * 9. - clock * .12);
            float streak = sin(p.x*62.)*.3 + sin(p.x*253.)*.088;
            float aurora = exp(-abs(p.y - a)*13.) * (.67+streak) * smoothstep(.0,.22,h);
            c += mix(vec3(.04,.51,.8),vec3(.04,.98,.52),step(1.5,region)) * aurora * (.19+region*.32);
            vec2 disk = p - vec2(-.102,.117);
            float d = length(disk);
            c += sun * (.28 * exp(-d*9.) + .084*exp(-d*4.));
            float slit = step(.094, p.y) + step(p.y,.094) * smoothstep(.18,.24,fract(p.y*106.));
            c = mix(c, mix(sun*1.5, vec3(1.5, .66, .26), smoothstep(.065,.21,p.y)),
                (1. - smoothstep(.097,.099,d))*slit);
            gl_FragColor = vec4(c,1.);
        }`
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2,2), material);
    quad.frustumCulled = false; quad.renderOrder = -10;
    const u = material.uniforms;
    return { quad, update(camera, game, time) {
        camera.updateMatrixWorld();
        u.inverseProjection.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
        u.sky.value.set([0xcb369b,0xff7158,0x6853cb][game.level.sector]);
        u.sun.value.set([0xff306a,0xff892f,0x56e2ff][game.level.sector]);
        u.clock.value = time; u.region.value = game.level.sector;
    } };
}

// A second perspective view below the road projects onto world-space asphalt.
// Micro normals, stretch and roughness break up the reflected lights in puddles.
export function asphalt(mirror, noise) {
    return new T.ShaderMaterial({
        uniforms: { reflection: { value: mirror.texture }, grain: { value: noise },
            mirrorVP: { value: new T.Matrix4() }, leftLight: { value: new T.Color() },
            rightLight: { value: new T.Color() }, car: { value: new T.Vector3() },
            boost: { value: 0 }, brake: { value: 0 }, haze: { value: new T.Color() } },
        vertexShader: `
            varying vec2 road;
            varying vec4 ref;
            varying float distanceZ;
            uniform mat4 mirrorVP;
            void main(){
                road = uv;
                vec4 world = modelMatrix * vec4(position, 1.);
                ref = mirrorVP * world;
                vec4 mv = viewMatrix * world;
                distanceZ = -mv.z;
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: `
            varying vec2 road;
            varying vec4 ref;
            varying float distanceZ;
            uniform vec3 leftLight, rightLight, car, haze;
            uniform float boost, brake;
            uniform sampler2D reflection, grain;
            float line(float v, float w) {
                float aw = max(fwidth(v)*.55, .003);
                return 1. - smoothstep(w-aw,w+aw,abs(v));
            }
            void main(){
                float x = road.x, z = road.y;
                vec3 sand = texture2D(grain, vec2(x*.095,z*.23)).rgb - .5;
                float pool = texture2D(grain, road*.008).g;
                float a = clamp(1. - distanceZ / 105., 0., 1.);
                float roughness = .007 + .065 * smoothstep(.25,.72,pool);
                vec2 flow = vec2(sand.r*.009,sand.b*roughness) * a;
                vec2 st = ref.xy/ref.w*.5+.5 + flow;
                vec2 delta = vec2(.0008,roughness*.22) * a;
                vec3 reflected = texture2D(reflection,st).rgb*.35 +
                    (texture2D(reflection,st+delta).rgb + texture2D(reflection,st-delta).rgb)*.225 +
                    (texture2D(reflection,st+delta*2.4).rgb + texture2D(reflection,st-delta*2.4).rgb)*.10;
                vec3 color = vec3(.008,.012,.034) + min(vec3(2.2),reflected) * (.17 + .18*pool + sand.r*.19);
                color *= .95+ .51*sand.b;
                float wet = clamp(.89 + sand.g * .8 + sand.r*.4, .4, 1.38);
                vec3 edge = x < 0. ? leftLight : rightLight;
                color += edge * wet * (.145 * exp(-abs(abs(x)-7.35)*.87) + .022);
                float stripe = line(abs(x)-2.1,.075) * (1.-smoothstep(.43,.47,fract(z*.119)));
                float side = line(abs(x)-6.16,.085);
                color += (.48*stripe + side*.68) * mix(vec3(.65,.85,1.),edge,.24) * wet;
                float nearZ = z-car.z;
                float dx = x-car.x;
                float tails = exp(-abs(abs(dx)-.67)*5.4) * exp(-abs(nearZ+2.28)*.85);
                color += vec3(1.,.004,.06)*tails*wet*(.51+brake*.76);
                color += vec3(.0,.78,1.)*wet*(boost*.94+.074)*exp(-abs(abs(dx)-.56)*4.)*exp(-abs(nearZ+2.7)*.85);
                color += vec3(.27,.53,1.) * exp(-abs(nearZ-6.5)*.21) * exp(-abs(abs(dx)-.71)*.80) * wet*.49;
                float finish = (1.-step(1.5, abs(car.y-z))) * mod(floor(z*1.5)+floor(x*1.5),2.);
                color += vec3(finish*.65);
                gl_FragColor = vec4(mix(color,haze,smoothstep(38.,290.,distanceZ)),1.);
            }`
    });
}

// Bright-pass bloom at quarter resolution. All passes use linear colour values
// until the final film curve and sRGB conversion, including on WebGL2 mobile.
export function effects(gl) {
    const hdr = gl.extensions.has('EXT_color_buffer_float');
    const target = (depthBuffer = false) => new T.WebGLRenderTarget(1, 1, {
        type: hdr ? T.HalfFloatType : T.UnsignedByteType, depthBuffer, stencilBuffer: false
    });
    const scene = target(true), reflection = target(true), a = target(), b = target();
    const ortho = new T.OrthographicCamera(-1,1,1,-1,0,1);
    const pass = new T.Mesh(new T.PlaneGeometry(2,2), null);
    pass.frustumCulled = false;
    const blur = new T.ShaderMaterial({
        uniforms: { image: { value: null }, stepSize: { value: new T.Vector2() }, threshold: { value: true } },
        depthTest: false, depthWrite: false, vertexShader: vertex,
        fragmentShader: `
            varying vec2 vUv;
            uniform vec2 stepSize;
            uniform sampler2D image;
            uniform bool threshold;
            vec3 tap(float n) {
                vec3 v = texture2D(image, vUv + n * stepSize).rgb;
                if (!threshold) return v;
                return min(vec3(3.),v) * smoothstep(.54,1.14,max(max(v.r,v.g),v.b));
            }
            void main() {
                gl_FragColor = vec4(tap(0.)*.24 + (tap(-1.41)+tap(1.41))*.289 +
                    (tap(-3.28)+tap(3.28))*.091, 1.);
            }`
    });
    const finish = new T.ShaderMaterial({
        uniforms: { image: { value: scene.texture }, bloom: { value: a.texture },
            speed: { value: 0 }, boost: { value: 0 }, t: { value: 0 }, rain: { value: 0 },
            pixel: { value: new T.Vector2() }, intensity: { value: hdr ? .61 : .95 } },
        depthTest: false, depthWrite: false, vertexShader: vertex,
        fragmentShader: `
            varying vec2 vUv;
            uniform sampler2D image, bloom;
            uniform float speed, boost, t, rain, intensity;
            uniform vec2 pixel;
            float hash(vec2 v) { return fract(52.982 * fract(dot(v, vec2(.06711056, .00583715)))); }
            void main(){
                vec2 p = vUv - vec2(.5,.56);
                float edge = smoothstep(.29,.67,length(p));
                vec3 v = texture2D(image,vUv).rgb;
                // Keep lane edges stable at high speed. Radial streaks stay in the periphery.
                vec2 d = p * edge * (.003*speed + boost*.012);
                vec3 streak = texture2D(image,vUv-d).rgb + texture2D(image,vUv-d*2.).rgb;
                v = mix(v,streak*.5,edge * (.26*speed+boost*.4));
                vec3 bloomLight = texture2D(bloom,vUv).rgb;
                v += bloomLight * intensity;
                if (rain > 0.) {
                    vec2 xy = vec2(p.x*152.,p.y*4.);
                    xy.x -= p.y*13.;
                    float drop = hash(vec2(floor(xy.x),1.));
                    xy.y += t*(2.8+drop*2.+speed*2.) + drop*171.;
                    float r = step(.884,hash(floor(xy))) * (1.-smoothstep(.02,.084,abs(fract(xy.x)-.5)));
                    v += vec3(.38,.61,.96) * (1.-smoothstep(.01,.097,abs(fract(xy.y)-.5))) * r * rain * .33;
                }
                v *= 1. - dot(p,p)*.59;
                v = v * (1.14 + .15*boost);
                v = v * (1.+v*.26) / (1.+v);
                v += (hash(floor(vUv/pixel))-.5)*.004;
                gl_FragColor = vec4(v,1.);
                #include <colorspace_fragment>
            }`
    });
    function resize(w, h) {
        if (scene.width === w && scene.height === h) return;
        gl.setSize(w, h, false); scene.setSize(w, h);
        reflection.setSize(Math.ceil(w * .48), Math.ceil(h * .48));
        const bw = Math.ceil(w / 3.5), bh = Math.ceil(h / 3.5);
        a.setSize(bw, bh); b.setSize(bw, bh);
        finish.uniforms.pixel.value.set(1/w, 1/h);
    }
    function draw(world, camera, game, reduced, power) {
        gl.setRenderTarget(scene); gl.render(world, camera);
        pass.material = blur;
        const u = blur.uniforms;
        u.threshold.value = true; u.image.value = scene.texture; u.stepSize.value.set(1/a.width, 0);
        gl.setRenderTarget(b); gl.render(pass, ortho);
        u.threshold.value = false; u.image.value = b.texture; u.stepSize.value.set(0, 1/a.height);
        gl.setRenderTarget(a); gl.render(pass, ortho);
        const f = finish.uniforms;
        f.speed.value = reduced ? 0 : game.speed / 68;
        f.boost.value = reduced ? 0 : power; f.t.value = game.time;
        f.rain.value = reduced || game.inTunnel ? 0 : [1,.72,.33][game.level.sector];
        pass.material = finish; gl.setRenderTarget(null); gl.render(pass, ortho);
    }
    function dispose() {
        for (const item of [scene, reflection, a, b, blur, finish, pass.geometry]) item.dispose();
    }
    return { reflection, resize, draw, dispose };
}
