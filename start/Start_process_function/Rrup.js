/**
 * Rrup.js - 断层距计算
 * 使用简化模型估算 Rrup（断层最近距离），基于 Wells & Coppersmith (1994) 的破裂尺度公式
 * Doppler 影响方位角偏移
 */

/**
 * 计算断层距（km）
 * @param {object} p
 * @param {number} p.Magnitude  - 震级
 * @param {number} p.Distance   - 震中距 (km)
 * @param {number} p.Depth      - 震源深度 (km)，默认 10
 * @param {string} p.Fault      - 断层类型 Normal/reverse/Strikeslip
 * @param {number} p.Doppler    - 多普勒效应 0.00~2.00
 * @returns {number} Rrup (km)
 */
function calcRrup({ Magnitude, Distance, Depth = 10, Fault, Doppler }) {
    // Wells & Coppersmith 1994 破裂面积
    // 走滑断层：log RL = -3.55 + 0.74*Mw; 逆断层：log RL = -2.86 + 0.67*Mw
    if (Magnitude <= 0) return Math.max(0.1, Distance);

    const log10RL =
        Fault === "Strikeslip" ? -3.55 + 0.74 * Magnitude
      : Fault === "reverse"   ? -2.86 + 0.67 * Magnitude
      : -3.22 + 0.69 * Magnitude;  // Normal / 默认

    const ruptureLength = 10 ** log10RL;   // km
    const halfRL = ruptureLength / 2;

    // Doppler 控制方位角：最大蓝移 (2.0) 朝着破裂传播方向，红移 (0) 背向
    const azimuthDeg = (Doppler - 1) * 90;  // -90° ~ +90°
    const azimuthRad = azimuthDeg * Math.PI / 180;

    // 场地相对断层走向的投影距离
    const projDist = Distance * Math.cos(azimuthRad);  // 沿断层走向
    const perpDist = Distance * Math.sin(azimuthRad);  // 垂直断层走向

    // Rrup = 场地到断层面的最短距离
    // 场地在断层投影范围内 → rrup ≈ sqrt(Depth² + perpDist²)
    // 场地在断层端点之外 → rrup = sqrt((projDist - halfRL)² + Depth² + perpDist²)
    let rrup2;
    if (projDist <= halfRL) {
        rrup2 = Depth * Depth + perpDist * perpDist;
    } else {
        rrup2 = (projDist - halfRL) ** 2 + Depth * Depth + perpDist * perpDist;
    }

    return Math.max(0.1, Math.sqrt(rrup2));
}

module.exports = { calcRrup };
