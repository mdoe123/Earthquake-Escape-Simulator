const R_EARTH = 6371;

// 规范：Distance int 1~9999（km）
// 震中距最小值设为 1km，避免物理上不合理的 0km（不可能恰好位于震中）
const DISTANCE_MIN = 1;
const DISTANCE_MAX = 9999;

// ========== 烈度函数 (照搬 calcCsis) ==========
function calcCsis(m, dep, dis) {
    if (isNaN(m) || isNaN(dep) || isNaN(dis)) return 0;
    if (dis > 10000) return 0;
    dep = dep >= 10 ? dep : (Math.max(dep, 0) + 10) / 2;
    const theta   = dis / R_EARTH;
    const a       = R_EARTH - dep;
    const lineDis = Math.sqrt(a*a + R_EARTH*R_EARTH - 2*a*R_EARTH*Math.cos(theta));
    const k       = 1 - 0.7 / Math.sqrt(dep / 10);
    const hypoDis = Math.max(lineDis - k * dep, 0.1);
    const ceaCsis = 1.297*m - 4.368*Math.log10(hypoDis + 8) + 5.363;
    const iclCsis = 1.363*m - 1.494*Math.log(hypoDis)        + 2.941;
    return (ceaCsis + iclCsis) / 2;
}

// ========== 自定义烈度分布 ==========
const TARGET_DIST = [
    { lv: 4,  p: 0.01 },
    { lv: 5,  p: 0.04 },
    { lv: 6,  p: 0.10 },
    { lv: 7,  p: 0.25 },
    { lv: 8,  p: 0.30 },   // 峰值
    { lv: 9,  p: 0.15 },
    { lv: 10, p: 0.09 },
    { lv: 11, p: 0.05 },
    { lv: 12, p: 0.01 },
];

function sampleITarget(rng = Math.random) {
    const u = rng();
    let cum = 0;
    for (const { lv, p } of TARGET_DIST) {
        cum += p;
        if (u < cum) return lv + (rng() * 2 - 1) * 0.4;   // ±0.4 抖动
    }
    return 8;
}

// ========== 反解 dis，并裁剪到 [1, 9999] ==========
function solveDis(m, dep, I_target, rng = Math.random) {
    let disPk = 0, IPk = calcCsis(m, dep, 0.01);
    for (let d = 0; d <= 800; d += 5) {
        const I = calcCsis(m, dep, d);
        if (I > IPk) { IPk = I; disPk = d; }
    }
    const I0 = calcCsis(m, dep, 0.01);

    // 目标烈度 >= 峰值 → 近场 1~50 km 随机分布，而非锁定 disPk（通常为 0）
    if (I_target >= IPk) {
        const nearField = 1 + Math.round(rng() * 49);
        return Math.min(Math.max(nearField, DISTANCE_MIN), DISTANCE_MAX);
    }

    const isNear = I_target > I0;
    let lo = isNear ? 0.01 : disPk;
    let hi = isNear ? disPk : DISTANCE_MAX;
    for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        const v   = calcCsis(m, dep, mid);
        if (isNear) {
            if (v < I_target) lo = mid; else hi = mid;
        } else {
            if (v < I_target) hi = mid; else lo = mid;
        }
        if (hi - lo < 0.05) break;
    }
    return Math.min(Math.max(Math.round((lo + hi) / 2), DISTANCE_MIN), DISTANCE_MAX);
}

// ========== 主函数：返回 Distance（int 1~9999） ==========
function sampleDis(m, dep, rng = Math.random) {
    const I_target = sampleITarget(rng);
    return solveDis(m, dep, I_target, rng);
}

// ========== 演示 ==========
if (typeof module !== 'undefined' && require.main === module) {
    const m = 9.1, dep = 30;
    console.log(`输入 M=${m}, dep=${dep}km`);
    for (let i = 0; i < 3; i++) {
        const d = sampleDis(m, dep);
        const I = calcCsis(m, dep, d);
        console.log(`距离=${d}km, 烈度=${I.toFixed(2)}度`);
    }
}

module.exports = { calcCsis, sampleDis, sampleITarget, solveDis };
