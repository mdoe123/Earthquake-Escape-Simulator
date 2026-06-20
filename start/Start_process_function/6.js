// 地震动显著持时 D5-95 预测方程（EarthquakeDuration，秒）
// 基础公式：Bommer et al. (2009) 简化模型
// 回归系数：徐培彬, 温瑞智. 2018. 基于我国强震动数据的地震动显著持时预测方程.
//            地震学报, 40(6): 809-819. doi:10.11939/jass.20180008
// Rrup 来源：Rrup.js（基于 Wells & Coppersmith 1994 的 SRL + Doppler 方位角）
// 适用范围：MW 5.0–6.6, Rrup < 200 km, Vs30 218–649 m/s；外推仅作游戏估算。

const { calcRrup } = require('./Rrup.js');

const D595_COEFFS = {
    a1: 0.1561,
    a2: 0.3647,
    a3: 0.4958,
    a4: -0.0145,
    a5: 2.5,            // 伪深度项 (km²)，Bommer (2009) 推荐固定值
    a6: -0.1784,
    sigmaTotal: 0.3828,  // 事件间+事件内 总标准差
};

// Box-Muller 标准正态
function randn(rng = Math.random) {
    let u1, u2;
    do { u1 = rng(); } while (u1 === 0);
    u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// 基础 D5-95 (无 Landform/Fault/Ifbigs 修正、无残差)
function sampleDurationBase(Magnitude, Distance, Vs30, Doppler, Fault) {
    const MW = Magnitude;
    const Rrup = calcRrup({ Magnitude: MW, Distance, Fault, Doppler });
    const vs30Clamped = Math.max(180, Vs30);  // 公式 Vs30 区间下界保护
    const lnDs =
        D595_COEFFS.a1 +
        D595_COEFFS.a2 * MW +
        (D595_COEFFS.a3 + D595_COEFFS.a4 * MW) *
            Math.log(Math.sqrt(Rrup * Rrup + D595_COEFFS.a5)) +
        D595_COEFFS.a6 * Math.log(vs30Clamped);
    return Math.exp(lnDs);
}

// 地貌修正：盆地效应（参考 张灿旭等, 2022）
function landformMultiplier(Landform) {
    switch (Landform) {
        case "Basin":        return 1.25;  // 盆地持时偏长
        case "alluvialfan":  return 1.15;
        case "Coast":        return 1.10;
        case "LoessPlateau": return 1.05;
        case "Plain":        return 1.00;
        case "Karst":        return 1.00;
        default:             return 1.00;
    }
}

// 断层类型 + 超剪切修正（简化）
function faultMultiplier(Fault, Ifbigs) {
    const base = { "Normal": 1.00, "reverse": 1.00, "Strikeslip": 1.05 }[Fault] || 1.00;
    return Ifbigs ? base * 1.15 : base;
}

// ========== 烈度函数 (照搬 CEA + ICL 平均) ==========
function calcCsis(m, dep, dis) {
    if (isNaN(m) || isNaN(dep) || isNaN(dis)) return 0;
    if (dis > 10000) return 0;
    dep = dep >= 10 ? dep : (Math.max(dep, 0) + 10) / 2;
    const r = 6371;
    const theta = dis / r;
    const a = r - dep;
    const lineDis = Math.sqrt(a * a + r * r - 2 * a * r * Math.cos(theta));
    const k = 1 - 0.7 / Math.sqrt(dep / 10);
    const hypoDis = lineDis - k * dep;
    const ceaCsis = 1.297 * m - 4.368 * Math.log10(hypoDis + 8) + 5.363;
    const iclCsis = 1.363 * m - 1.494 * Math.log(hypoDis)        + 2.941;
    return (ceaCsis + iclCsis) / 2;
}

// Vs30 场地调整（近似 GB 50011-2010 / 第五代区划图场地系数）
// 软土场地烈度偏高，硬土偏低；参考点 250 m/s
function vs30IntensityOffset(Vs30) {
    return -0.6 * Math.log10(Math.max(100, Vs30) / 250);
}

// 地貌调整（盆地/黄土/冲积扇显著放大，喀斯特基岩出露略减）
function landformIntensityOffset(Landform) {
    switch (Landform) {
        case "Basin":        return 0.5;
        case "alluvialfan":  return 0.3;
        case "LoessPlateau": return 0.3;
        case "Coast":        return 0.2;
        case "Plain":        return 0.0;
        case "Karst":        return -0.2;
        default:             return 0.0;
    }
}

// 断层类型 + 超剪切 调整
function faultIntensityOffset(Fault, Ifbigs) {
    const base = { "Normal": -0.05, "reverse": 0.05, "Strikeslip": 0.0 }[Fault] || 0.0;
    return Ifbigs ? base + 0.2 : base;
}

/**
 * 计算 EarthquakeIntensity (中国标准, 1~12, float)
 * @param {object} p
 * @param {number} p.Magnitude 0~10
 * @param {number} p.Depth     0~1200 km
 * @param {number} p.Distance  0~9999 km
 * @param {number} p.Vs30      0~1000 m/s
 * @param {string} p.Landform
 * @param {string} p.Fault
 * @param {boolean} p.Ifbigs
 * @param {{(): number}|null} rng
 * @returns {number} 1~12 的中国标准烈度
 */
function sampleEarthquakeIntensity(
    { Magnitude, Depth, Distance, Vs30, Landform, Fault, Ifbigs },
    rng = Math.random
) {
    const I0 = calcCsis(Magnitude, Depth, Distance);
    const I = I0
        + vs30IntensityOffset(Vs30)
        + landformIntensityOffset(Landform)
        + faultIntensityOffset(Fault, Ifbigs)
        + 0.25 * randn(rng);  // 烈度评估本身存在 ±0.5 度左右的不确定性
    return Math.max(1, Math.min(12.5, I));
}

/**
 * 计算 EarthquakeDuration（秒，float）
 * @param {object} p
 * @param {number} p.Magnitude   0~10
 * @param {number} p.Distance    0~9999 km（震中距）
 * @param {number} p.Vs30        0~1000 m/s
 * @param {string} p.Fault       "Normal"|"reverse"|"Strikeslip"
 * @param {number} p.Doppler     0.00~2.00
 * @param {boolean} p.Ifbigs
 * @param {string} p.Landform
 * @param {{(): number}|null} rng
 * @returns {number} D5-95 地震动持时 (s)
 */
function sampleEarthquakeDuration(
    { Magnitude, Distance, Vs30, Fault, Doppler, Ifbigs, Landform },
    rng = Math.random
) {
    const base = sampleDurationBase(Magnitude, Distance, Vs30, Doppler, Fault);
    const dur = base
        * landformMultiplier(Landform)
        * faultMultiplier(Fault, Ifbigs)
        * Math.exp(D595_COEFFS.sigmaTotal * randn(rng));
    return Math.max(0.1, dur);
}

module.exports = {
    sampleEarthquakeDuration,
    sampleDurationBase,
    sampleEarthquakeIntensity,
    calcCsis,
    landformMultiplier,
    faultMultiplier,
    vs30IntensityOffset,
    landformIntensityOffset,
    faultIntensityOffset,
    D595_COEFFS,
};
