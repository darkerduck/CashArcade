/* Sixfold: level data. Angles are radians, lengths are logical units, times are seconds. */
(function (root) {
    'use strict';

    // calm：開局沒有雜訊的秒數。goal：要開滿的花瓣數。light.max：場上最多幾顆光
    // drift / seek 的 every：[開局, 熱度滿] 的出現間隔；熱度由 0 到 1，花 ramp 秒
    const DEFS = [
        { name: '對鏡', mirrors: 1, goal: 50, calm: 6, seed: 11, ramp: 70, light: { max: 7, every: 0.55 }, ring: 9,
            drift: { every: [4.6, 3.0], speed: [42, 66] }, seek: { every: [22, 15], cap: 1 } },
        { name: '四方', mirrors: 2, goal: 75, calm: 4, seed: 22, ramp: 75, light: { max: 7, every: 0.55 }, ring: 8,
            drift: { every: [4.6, 2.9], speed: [44, 68] }, seek: { every: [19, 13], cap: 2 } },
        { name: '六影', mirrors: 3, goal: 120, calm: 3, seed: 33, ramp: 80, light: { max: 8, every: 0.5 }, ring: 7,
            drift: { every: [4.0, 2.4], speed: [46, 72] }, seek: { every: [16, 10], cap: 2 } },
    ];
    const LEVELS = Object.freeze(DEFS.map((def, i) => Object.freeze({ id: i + 1, axis: Math.PI / 2, ...def })));

    const api = Object.freeze({ LEVELS });
    root.SixfoldLevels = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
