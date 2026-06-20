# 建筑结构数据

## 文件说明

`building_structure.json` 存储不同建筑结构类型在不同地震烈度下的**倒塌率**和**伤亡率**。
数据用于游戏中判定玩家所在建筑的损坏情况和伤亡概率。

## 数据结构

```json
{
  "ids": {
    "1": "钢结构",
    "2": "钢筋混凝土结构",
    ...
  },
  "<结构类型>": {
    "id": 1,                        // 结构 ID（与 ids 键对应）
    "name": "钢结构",                // 结构名称
    "description": "...",           // 结构描述
    "collapse": [0, 0, 0, ...],     // 倒塌率，12 个值对应烈度 Ⅰ~Ⅻ
    "casualty": [0, 0, 0, ...]      // 伤亡率，12 个值对应烈度 Ⅰ~Ⅻ
  },
  ...
}
```

- **顶层 `ids`** - ID 索引表，键为字符串数字，值为结构名。用于按 ID 反查结构
- **顶层各结构键** - 以结构名作为键，值为该结构的所有属性
- **`id`** - 唯一数字标识（1~7）
- **`name`** - 结构显示名
- **`description`** - 文字说明
- **`collapse`** - 倒塌率，数组索引 0~11 对应中国地震烈度 Ⅰ~Ⅻ
- **`casualty`** - 伤亡率，索引同上
- 所有概率为 0~1 的小数（如 0.85 = 85%）

## 7 种结构类型

| ID | 结构类型 | 抗倒塌性能 | 常见用途 |
|----|----------|------------|----------|
| 1 | 钢结构 | 极强 | 超高层、大型场馆 |
| 2 | 钢筋混凝土结构 | 良好 | 住宅、办公楼 |
| 3 | 砌体结构(砖混) | 较差 | 上世纪老旧建筑 |
| 4 | 砖木结构 | 最差 | 历史街区、老旧民居 |
| 5 | 框架结构 | 一般 | 办公楼、教学楼 |
| 6 | 剪力墙结构 | 强 | 高层住宅 |
| 7 | 框架-剪力墙结构 | 良好 | 高层综合体 |

## 数据用途

游戏中会按以下方式使用：

```js
// 1. 通过 ID 查到结构数据
const struct = buildingData[buildingData.ids[worddata.playerBuildingStructure]];

// 2. 烈度转数组索引（烈度 1~12 → 索引 0~11）
const intensityIndex = Math.min(11, Math.max(0, Math.floor(worddata.earthquakeIntensity) - 1));

// 3. 倒塌判定
const collapseChance = struct.collapse[intensityIndex];
if (Math.random() < collapseChance) {
  // 触发建筑倒塌事件
}

// 4. 伤亡判定
const casualtyChance = struct.casualty[intensityIndex];
if (Math.random() < casualtyChance) {
  // 按伤势扣血
}
```

**楼层放大效应**：玩家所在楼层越高，烈度越大，可乘以楼层系数（如 0.02×(height-1)）。

## 数据来源

汇总自中国地震局工程力学研究所、清华大学土木水利学院等机构的统计。
数值基于历史震害经验，仅供游戏参考，不作为工程依据。
