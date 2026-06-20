# 疾病系统

## 目录说明

`event/disease/` 目录用于存放游戏中的疾病系统数据与逻辑。

## 子文件/子文件夹

- `/disease.md` - 本文件，描述疾病模块的结构和功能
- `/disease.json` - 疾病列表，存储所有疾病的数据
- `/js/` - 疾病函数文件夹，存放每个疾病的具体结算逻辑
  - `/<疾病ID>_<疾病名>.js` - 单个疾病函数（如 `201_骨折.js`）

***

## disease.json 数据结构

```json
[
  {
    "id": 0~999999,           // 疾病ID，范围0-999999
    "name": "Disease Name",   // 疾病名称
    "description": "......",  // 疾病描述（症状、机制等）
    "duration": 0~...,        // 持续回合数，0 表示永久
    "severity": 0~10,         // 严重等级，0-10
    "call_function": ""       // 每回合结算时调用的函数名（对应 js/ 目录下的文件）
  },
  ......
]
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | number | 是 | 疾病唯一标识 |
| `name` | string | 是 | 疾病显示名（如"右腿骨折"） |
| `description` | string | 否 | 疾病详细描述 |
| `duration` | number | 是 | 持续回合数；0 表示永久 |
| `severity` | number | 是 | 严重等级 0-10，影响伤害/扣体力数值 |
| `call_function` | string | 否 | 每回合结算调用的函数路径（如 `201_骨折`） |

***

## 疾病函数 (js/)

每种疾病对应一个 JS 文件，在回合循环的"步骤 4：结算疾病"阶段被调用。

### 函数签名

```js
/**
 * 疾病每回合结算函数
 * @param {Object} state - 玩家完整状态
 * @returns {Object} 修改后的 state
 */
function tick(state) {
  // 在这里实现该疾病的每回合效果
  // 例如：扣血、扣体力、加重恐慌
  return state;
}

module.exports = { tick };
```

### 命名规范

文件名格式：`<疾病ID>_<疾病简述>.js`

示例：
- `201_骨折.js`
- `202_出血.js`
- `203_挤压伤.js`

***

## 与回合循环的协作

回合循环步骤 4 流程：

```
遍历 playerdata.diseases
    │
    ▼
读取每个 disease.id
    │
    ▼
查 disease.json 获取 call_function
    │
    ▼
调用 js/<call_function>.js 的 tick(state)
    │
    ▼
应用返回的新 state
    │
    ▼
duration -= 1（duration 归零时移除该疾病）
```

***

## 示例：骨折

### disease.json 条目

```json
{
  "id": 201,
  "name": "右腿骨折",
  "description": "强烈的冲击导致腿部骨骼断裂，行动严重受限。",
  "duration": 20,
  "severity": 6,
  "call_function": "201_骨折"
}
```

### js/201_骨折.js

```js
/**
 * 骨折 - 每回合结算
 * 效果：
 *   - 持续流失生命值（按严重度）
 *   - 体力上限降低
 *   - 恐慌度小幅上升
 */
function tick(state) {
  const disease = state.diseases.find(d => d.id === 201);
  if (!disease) return state;

  const sev = disease.severity;

  // 扣血
  state.playerdata.stats.life -= Math.ceil(sev * 0.5);

  // 扣体力（无法奔跑/剧烈活动）
  state.playerdata.stats.stamina = Math.max(0, state.playerdata.stats.stamina - 2);

  // 恐慌度上升
  state.playerdata.stats.panic = Math.min(100, state.playerdata.stats.panic + 3);

  return state;
}

module.exports = { tick };
```
