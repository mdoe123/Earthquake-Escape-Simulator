const MAGNITUDE_MU = 7.5074;
const MAGNITUDE_SIGMA = 0.6735;
const MAGNITUDE_MIN = 0;   // 规范：Magnitude int 0~10
const MAGNITUDE_MAX = 10;

/**
 * 生成 Magnitude（int 0~10）
 * @param {{(): number}|null} rng - 可选随机数函数，默认 Math.random
 * @returns {number} 0~10 的整数震级
 */
function generateMagnitude(rng = Math.random) {
    // Box-Muller 生成标准正态分布随机数
    function randn() {
        let u = 0, v = 0;
        while (u === 0) u = rng();
        while (v === 0) v = rng();
        return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    }

    while (true) {
        const x = MAGNITUDE_MU + MAGNITUDE_SIGMA * randn();
        if (x >= MAGNITUDE_MIN && x <= MAGNITUDE_MAX) {
            return Math.round(x);
        }
    }
}

module.exports = { generateMagnitude };
