# 地貌数据

## 文件说明

`landform.json` 存储游戏中可能出现的**地形地貌**类型。
地貌由 `server.js` 的 `generateFaultData()` 启动时随机抽取，并作为参数参与地震烈度、持时等科学计算。

## 数据结构

```json
{
  "ids": {
    "Basin": "盆地",
    "Plain": "平原",
    ...
  },
  "<英文键>": {
    "id": 1,                        // 地貌 ID（与 ids 键对应）
    "title": "盆地",                // 中文显示名
    "description": "..."            // 地貌描述
  },
  ...
}
```

- **顶层 `ids`** - 英文键 → 中文名映射表。`server.js` 据此生成 `LANDFORM_CN_MAP`
- **顶层各地貌键** - 以英文键（`state.landform` 的取值）作为键
- **`id`** - 唯一数字标识（1~6）
- **`title`** - 中文显示名
- **`description`** - 地貌的文字说明

## 6 种地貌

| ID | 英文键 | 中文 | 地震特性 |
|----|--------|------|----------|
| 1 | Basin | 盆地 | 地震波易聚焦放大，震感较强 |
| 2 | Plain | 平原 | 地震波传播衰减较慢，影响范围广 |
| 3 | Karst | 喀斯特 | 地下溶洞发育，地震时易塌陷 |
| 4 | LoessPlateau | 黄土高原 | 土质疏松，地震时易滑坡、崩塌 |
| 5 | Coast | 海岸 | 可能受海啸威胁 |
| 6 | alluvialfan | 冲积扇 | 土质松软，可能存在砂土液化风险 |

## 加载与使用

`server.js` 在启动时读取本文件，构建 `LANDFORM_TYPES` 与 `LANDFORM_CN_MAP`：

```js
// server/server.js
const LANDFORM_DATA = JSON.parse(fs.readFileSync('start/landform.json', 'utf8'));
const LANDFORM_TYPES  = Object.keys(LANDFORM_DATA).filter(k => k !== 'ids');
const LANDFORM_CN_MAP = LANDFORM_DATA.ids || {};
```

随机抽取地貌：

```js
function generateFaultData() {
  const Landform = LANDFORM_TYPES[Math.floor(Math.random() * LANDFORM_TYPES.length)];
  // ...
  return { Fault, Landform, Weather, Doppler, Ifbigs };
}
```

显示中文名（控制台日志 / 客户端）：

```js
const landCN = LANDFORM_CN_MAP[state.landform] || state.landform;
```

> **提示**：要新增或删除地貌，**只需修改 `landform.json`**，服务器代码无需改动。
