/* Sixfold: level data. Angles are radians, lengths are logical units, times are seconds. */
(function (root) {
    'use strict';

    const UP = Math.PI / 2, SLANT = Math.PI / 4;
    const CHAPTERS = Object.freeze(['一面鏡', '兩面鏡', '三面鏡']);

    // calm：開局沒有雜訊的秒數。goal：要開滿的花瓣數。light.max：場上最多幾顆光
    // every：[開局, 熱度滿] 的出現間隔；熱度由 0 到 1，花 ramp 秒。first：第一次出現的時間。cap：同時最多幾個（鏡魘以組計算）
    // star：第三顆星要滿 12 格引爆幾次，在哪裡合體都算。seed：亂數種子。spin：鏡子每秒轉幾弧度，沒寫就是不轉
    const DEFS = [
        { name: '對鏡', mirrors: 1, axis: UP, goal: 40, star: 2, calm: 8, seed: 7, ramp: 80, light: { max: 7, every: 0.5 }, ring: 8,
            drift: { every: [5.6, 4.0], speed: [38, 54] }, seek: { every: [999, 999], cap: 0 },
            tip: '你和鏡中的分身會同時移動。先撿光，再走到中間的鏡線合體引爆。' },
        { name: '追影', mirrors: 1, axis: UP, goal: 50, star: 3, calm: 6, seed: 11, ramp: 70, light: { max: 7, every: 0.55 }, ring: 9,
            drift: { every: [4.6, 3.0], speed: [42, 66] }, seek: { every: [22, 15], cap: 1 },
            tip: '橘色的追影會慢慢跟著最近的你。把它引到鏡線附近，再一起引爆。' },
        { name: '碎晶', mirrors: 1, axis: 0, goal: 50, star: 3, calm: 5, seed: 13, ramp: 75, light: { max: 7, every: 0.55 }, ring: 9,
            drift: { every: [5.8, 4.2], speed: [40, 58] }, seek: { every: [30, 22], cap: 1 }, gem: { first: 9, every: [12, 9], cap: 1, speed: [26, 36] },
            tip: '這次鏡子是橫的。大塊碎晶被引爆時會裂成三片往外飛，爆完記得閃。' },
        { name: '轉鏡', mirrors: 1, axis: UP, spin: 0.1, goal: 55, star: 3, calm: 5, seed: 17, ramp: 75, light: { max: 7, every: 0.55 }, ring: 9,
            drift: { every: [4.8, 3.2], speed: [42, 64] }, seek: { every: [22, 15], cap: 1 },
            tip: '鏡子會慢慢轉。站著不動，鏡線也會掃過來，能量可能提早引爆。' },
        { name: '四方', mirrors: 2, axis: UP, goal: 75, star: 3, calm: 4, seed: 22, ramp: 75, light: { max: 7, every: 0.55 }, ring: 8,
            drift: { every: [4.6, 2.9], speed: [44, 68] }, seek: { every: [19, 13], cap: 2 },
            tip: '兩面鏡，一共四個你。走到正中央會四個合一，爆得更大、分數加倍。' },
        { name: '掃光', mirrors: 2, axis: UP, goal: 70, star: 3, calm: 4, seed: 23, ramp: 80, light: { max: 7, every: 0.55 }, ring: 8,
            drift: { every: [5.8, 4.2], speed: [42, 60] }, seek: { every: [30, 22], cap: 1 }, sweep: { first: 8, every: [14, 11], cap: 1, speed: [0.5, 0.62] },
            tip: '掃光像時鐘的指針，只掃內圈或外圈。你和分身離中心一樣遠，換一圈就全部安全。' },
        { name: '斜陣', mirrors: 2, axis: SLANT, goal: 70, star: 3, calm: 4, seed: 29, ramp: 80, light: { max: 7, every: 0.55 }, ring: 8,
            drift: { every: [6.0, 4.6], speed: [42, 60] }, seek: { every: [30, 22], cap: 1 }, gem: { first: 7, every: [14, 11], cap: 1, speed: [26, 36] }, sweep: { first: 16, every: [20, 16], cap: 1, speed: [0.45, 0.58] },
            tip: '鏡子斜著放。碎晶和掃光一起來，先看清楚掃光在哪一圈。' },
        { name: '旋門', mirrors: 2, axis: UP, spin: -0.09, goal: 75, star: 3, calm: 4, seed: 31, ramp: 80, light: { max: 7, every: 0.55 }, ring: 8,
            drift: { every: [5.6, 4.0], speed: [42, 60] }, seek: { every: [26, 19], cap: 1 }, gem: { first: 14, every: [16, 12], cap: 1, speed: [26, 34] },
            tip: '十字的鏡子整組在轉。花環會跟著鏡子走，追上它就能一次全撿。' },
        { name: '六影', mirrors: 3, axis: UP, goal: 120, star: 4, calm: 3, seed: 33, ramp: 80, light: { max: 8, every: 0.5 }, ring: 7,
            drift: { every: [4.0, 2.4], speed: [46, 72] }, seek: { every: [16, 10], cap: 2 },
            tip: '三面鏡，一共六個你。靠近分身的危險，會用虛線殘影出現在你本人身邊。' },
        { name: '鏡魘', mirrors: 3, axis: UP, goal: 130, star: 4, calm: 3, seed: 37, ramp: 85, light: { max: 8, every: 0.5 }, ring: 7,
            drift: { every: [4.4, 2.8], speed: [46, 68] }, seek: { every: [17, 11], cap: 2 }, twin: { first: 8, every: [15, 12], cap: 1 },
            tip: '鏡魘和你一樣照著鏡子排成一圈。打中其中一隻，整圈會一起碎。' },
        { name: '重瓣', mirrors: 3, axis: 0, goal: 125, star: 4, calm: 3, seed: 41, ramp: 85, light: { max: 8, every: 0.5 }, ring: 7,
            drift: { every: [5.6, 4.0], speed: [44, 62] }, seek: { every: [26, 19], cap: 1 }, gem: { first: 12, every: [18, 14], cap: 1, speed: [26, 34] }, sweep: { first: 18, every: [20, 16], cap: 1, speed: [0.38, 0.5] }, twin: { first: 7, every: [22, 17], cap: 1 },
            tip: '所有雜訊都到齊了。能量存滿再去中心，一次清空半個圓盤。' },
        { name: '鏡花水月', mirrors: 3, axis: UP, spin: 0.08, goal: 150, star: 4, calm: 3, seed: 43, ramp: 90, light: { max: 8, every: 0.5 }, ring: 7,
            drift: { every: [5.4, 3.8], speed: [44, 62] }, seek: { every: [22, 14], cap: 2 }, sweep: { first: 14, every: [22, 17], cap: 1, speed: [0.38, 0.5] }, twin: { first: 24, every: [24, 19], cap: 1 },
            tip: '最後一朵。鏡子在轉，鏡魘跟著轉，只有正中央從來不動。' },
    ];
    const LEVELS = Object.freeze(DEFS.map((def, i) => Object.freeze({ id: i + 1, chapter: Math.floor(i / 4), ...def })));

    const api = Object.freeze({ LEVELS, CHAPTERS });
    root.SixfoldLevels = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
