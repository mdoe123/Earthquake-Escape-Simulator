const LOGNORMAL_MU = 2.6782;
const LOGNORMAL_SIGMA = 0.1908;

const GMM_WEIGHTS = [0.488, 0.453, 0.059];
const GMM_MUS     = [2.869, 2.481, 2.818];
const GMM_SIGMAS  = [0.099, 0.179, 0.138];

// 规范：Vs30 int 0~1000
const VS30_MIN = 0;
const VS30_MAX = 1000;

function mulberry32(seed) {
    let state = seed | 0;
    return function () {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randn(rng) {
    let u1, u2;
    do { u1 = rng(); } while (u1 === 0);
    u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function choice(weights, rng) {
    const p = rng();
    let cum = 0;
    for (let i = 0; i < weights.length; i++) {
        cum += weights[i];
        if (p < cum) return i;
    }
    return weights.length - 1;
}

function clampInt(v, lo, hi) {
    return Math.max(lo, Math.min(hi, Math.round(v)));
}

/**
 * 生成 Vs30（int 0~1000）
 * @param {number} n - 样本数，默认 1
 * @param {number|null} seed - 可选随机种子
 * @param {("gmm"|"lognormal")} model - 采样模型，默认 "gmm"
 * @returns {Float32Array} 长度为 n 的 Vs30 数组（int 0~1000）
 */
function randVs30(n = 1, seed = null, model = "gmm") {
    const rng = seed != null ? mulberry32(seed) : Math.random;
    const out = new Float32Array(n);
    if (model === "gmm") {
        for (let i = 0; i < n; i++) {
            const comp = choice(GMM_WEIGHTS, rng);
            const z = GMM_MUS[comp] + GMM_SIGMAS[comp] * randn(rng);
            out[i] = clampInt(10 ** z, VS30_MIN, VS30_MAX);
        }
    } else {
        for (let i = 0; i < n; i++) {
            const z = LOGNORMAL_MU + LOGNORMAL_SIGMA * randn(rng);
            out[i] = clampInt(10 ** z, VS30_MIN, VS30_MAX);
        }
    }
    return out;
}

module.exports = { randVs30 };
