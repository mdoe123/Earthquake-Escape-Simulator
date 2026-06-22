# 开局变量生成流程

## 目录说明

`Start_process_function/` 包含 7 个独立的科学模块，按流程顺序生成游戏中的所有随机变量。

## 文件与流程

### 管道执行顺序

```
1.js → 2.js → 5.js → 4.js → 3.js → 6.js → Rrup.js
└─震级   └─深度   └─断层/  └─Vs30  └─震中距  └─持时+烈度  └─断层距
                   地貌/天气
                   /多普勒
```

| 步骤 | 文件 | 生成变量 | 依赖 | 模型来源 |
|------|------|----------|------|----------|
| 1 | `1.js` | Magnitude（震级） | 无 | 对数正态分布 |
| 2 | `2.js` | Depth（震源深度） | 无 | 混合对数正态 K=2 |
| 3 | `5.js` | Fault, Landform, Weather, Doppler, Ifbigs | 无 | 均匀随机 + 阈值 |
| 4 | `4.js` | Vs30 | 无 | GMM(3分量)/对数正态 |
| 5 | `3.js` | Distance（震中距） | Magnitude, Depth | CEA+ICL 烈度反演 | 1~9999 km |
| 6 | `6.js` | EarthquakeDuration, EarthquakeIntensity | Magnitude, Depth, Distance, Vs30, Fault, Landform, Doppler, Ifbigs | Bommer(2009) + 徐培彬&温瑞智(2018) |
| 7 | `Rrup.js` | Rrup（断层距） | Magnitude, Distance, Depth, Fault, Doppler | Wells & Coppersmith (1994) |

### 依赖图

```
Magnitude ──→ 3.js (Distance) ──→ 6.js
                          \         ↑
Depth ──────→ 3.js ───────→ 6.js   |
                                   |
Vs30 ─────────────────────────→ 6.js
Fault ────────────────────────→ 6.js
Landform ─────────────────────→ 6.js
Doppler ──────────────────────→ 6.js
Ifbigs ───────────────────────→ 6.js

Magnitude ──→ Rrup.js
Distance ───→ Rrup.js
Depth ──────→ Rrup.js
Fault ──────→ Rrup.js
Doppler ────→ Rrup.js
```

---

## 各文件详细说明

### 1.js - 震级生成

- **分布**: 对数正态 N(μ=7.5074, σ=0.6735)
- **范围**: 0~10（截断取整）
- **函数**: `generateMagnitude(rng?)`
- **方法**: Box-Muller 生成正态随机数 → 拒绝采样（截断到 [0,10]）→ 取整
- **参考**: 全球 M≥5 地震 G-R 关系基础上拟合

### 2.js - 震源深度生成

- **模型**: 混合对数正态 K=2
  - 浅源 (32.56%): μ₁=2.228, σ₁=0.2933 → 中位数约 9.3 km
  - 深源 (67.44%): μ₂=3.6637, σ₂=1.1396 → 中位数约 39.0 km
- **范围**: 0~1200 km（取整）
- **函数**: `sampleDepth(n?, clip?, rng?)`
- **方法**: 二项分配 → Box-Muller 对数正态 → Fisher-Yates 洗牌 → 限幅取整

### 3.js - 震中距生成 + 烈度衰减公式

- **核心原理**: 先采样期望烈度 → 反解震中距
- **目标烈度分布**:

| 烈度 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|------|---|---|---|---|----|----|----|----|----|
| 概率 | 1% | 4% | 10% | 25% | 30% | 15% | 9% | 5% | 1% |

- **烈度衰减公式**: 中国 CEA + ICL 模型平均
  ```
  CEA: I = 1.297*M - 4.368*log10(R+8) + 5.363
  ICL: I = 1.363*M - 1.494*ln(R) + 2.941
  ```
- **函数**: `sampleDis(M, dep, rng?)` → int 0~9999 km
- **辅助**: `calcCsis(M, dep, dis)`, `solveDis(M, dep, I_target)`

### 4.js - Vs30（场地类别）生成

- **模型**: GMM 高斯混合 (默认) 或 对数正态
  - GMM: 3 分量，权重 [48.8%, 45.3%, 5.9%]
- **范围**: 0~1000 m/s
- **函数**: `randVs30(n?, seed?, model?)`
- **辅助**: 种子随机数器 (mulberry32)

### 5.js - 断层/地貌/天气/多普勒/超剪切

- **Fault**: Normal / reverse / Strikeslip（各 1/3 均匀随机）
- **Landform**: Basin / Plain / Karst / LoessPlateau / Coast / alluvialfan
- **Weather**: HeavyRain / Blizzard / ColdWave / Typhoon / HighTemperature / None
- **Doppler**: 0.00~2.00（均匀），0=最小红移，1=无影响，2=最大蓝移
- **Ifbigs**: 50% 概率的布尔值
- **函数**: `generateFaultData()`

### 6.js - 地震动持时 (D5-95) + 地震烈度

- **持时基础**: Bommer et al. (2009)
  ```
  ln(Ds) = a1 + a2*Mw + (a3+a4*Mw)*ln√(Rrup²+a5) + a6*ln(Vs30)
  ```
- **修正因子**: 地貌修正 (盆地 +25%)、断层+超剪切修正
- **依赖 Rrup**: 断层距计算（Wells & Coppersmith 1994）
- **烈度算法**: 基础烈度 + Vs30 场地修正 + 地貌修正 + 断层修正 + 误差项
- **函数**: `sampleEarthquakeDuration(...)`, `sampleEarthquakeIntensity(...)`

### Rrup.js - 断层距计算（6.js 依赖）

- **公式**: Wells & Coppersmith (1994) 破裂长度 + 场地到断层面最短距离几何模型
- **函数**: `calcRrup({ Magnitude, Distance, Depth, Fault, Doppler })`
- **输出**: Rrup 断层最近距离 (km)，永远 ≤ √(Distance² + Depth²)

---

## 使用方式

服务端通过 `/api/game/start` 调用，客户端由 `start.js` 处理：

```
客户端 start.js（轻量）
  └─ 补全默认值、字段校验
  └─ 设置 Weather 等客户端变量

服务端 server.js（重计算）
  └─ /api/game/start
     ├─ 1.js → Magnitude
     ├─ 2.js → Depth
     ├─ generateFaultData() (内联于 server.js，5.js 磁盘文件为空) → Fault/Landform/Weather/Doppler/Ifbigs
     ├─ 4.js → Vs30
     ├─ 3.js → Distance
     ├─ 6.js → Duration + Intensity
     └─ Rrup.js → Rrup
```
