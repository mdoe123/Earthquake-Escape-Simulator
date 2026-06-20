const DEPTH_PARAMS = {
    w: 0.3256,   // 浅源权重
    mu1: 2.228,  // 浅源对数均值
    s1: 0.2933,  // 浅源对数标准差
    mu2: 3.6637, // 深源对数均值
    s2: 1.1396,  // 深源对数标准差
};

// 规范：Depth int 0~1200（km）
const DEPTH_MIN = 0;
const DEPTH_MAX = 1200;

/**
 * 按拟合的混合对数正态 K=2 生成 n 个震源深度 (km)，结果取整并限幅到 [0, 1200]
 * @param {number} n - 样本数，默认 1
 * @param {[number, number]|null} clip - 限幅范围 [low, high]，默认 [0, 1200]
 * @param {{(): number}|null} rng - 可选随机数函数，默认 Math.random
 * @returns {number[]} 长度为 n 的深度数组（int 0~1200）
 */
function sampleDepth(n = 1, clip = [DEPTH_MIN, DEPTH_MAX], rng = Math.random) {
    const p = DEPTH_PARAMS;
    const random = rng;

    // 1. 二项分布决定每个样本属于浅源还是深源
    let k1 = 0;
    for (let i = 0; i < n; i++) {
        if (random() < p.w) k1++;
    }
    const k2 = n - k1;

    // 2. 对数正态采样辅助函数
    function randLognormal(mu, sigma, size) {
        const result = [];
        for (let i = 0; i < size; i++) {
            // Box-Muller 方法生成标准正态随机数
            let u1, u2;
            do {
                u1 = random();
            } while (u1 === 0); // 避免 log(0)
            u2 = random();
            const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
            result.push(Math.exp(mu + sigma * z));
        }
        return result;
    }

    const D1 = randLognormal(p.mu1, p.s1, k1);
    const D2 = randLognormal(p.mu2, p.s2, k2);
    const D = D1.concat(D2);

    // 3. Fisher-Yates 洗牌打乱顺序
    for (let i = D.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [D[i], D[j]] = [D[j], D[i]];
    }

    // 4. 限幅并取整
    if (clip !== null) {
        const [low, high] = clip;
        for (let i = 0; i < D.length; i++) {
            D[i] = Math.max(low, Math.min(high, Math.round(D[i])));
        }
    } else {
        for (let i = 0; i < D.length; i++) D[i] = Math.round(D[i]);
    }

    return D;
}

module.exports = { sampleDepth };
