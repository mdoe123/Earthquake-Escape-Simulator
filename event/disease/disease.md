# 疾病系统

## 系统概述

疾病系统是游戏回合机制的一部分，用于模拟玩家角色在灾难环境中可能遭受的各种伤病。玩家在事件选择中可能感染疾病，已感染的疾病每回合会对角色的各项属性（生命、体力、恐慌等）产生持续影响，直到玩家通过事件选择治愈或疾病自然到期。

核心逻辑位于 `event/event.js`，不依赖于独立的 JS 文件。疾病数据定义在 `event/disease/disease.json`。

## 目录说明

- `event/disease/disease.json` - 疾病数据定义，存储所有疾病的结构化数据
- `event/disease/disease.md` - 本文件，疾病系统文档
- `event/event.js` - 疾病结算逻辑所在文件（`tickDiseases`、`advanceRound` 等函数）

## disease.json 数据结构

```json
[
  {
    "id": "string",              // 疾病唯一标识（字符串，如 "fracture"）
    "name": "疾病名称",           // 疾病显示名称
    "description": "疾病描述",    // 疾病详细描述（症状、成因等）
    "severity": "moderate",      // 严重等级：moderate / serious / critical
    "effects_per_round": {       // 每回合效果（可选字段）
      "health": -3,              // 每回合生命变化（负值=扣减）
      "stamina": -2,             // 每回合体力变化
      "panic": 4,                // 每回合恐慌变化（正值=增加）
      "life": -1                 // 每回合生命值变化（负值=扣减）
    },
    "cure_method": "治愈方式",   // 描述治愈该疾病的方法
    "cure_item": "治愈所需物品",  // 治愈所需的关键物品
    "max_duration": 0,           // 最大持续回合数，0 表示永久（不会自动治愈）
    "contagious": false          // 是否具有传染性
  }
]
```

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | string | 是 | 疾病唯一标识（如 `"fracture"`, `"hemorrhage"`） |
| `name` | string | 是 | 疾病显示名称（如 `"骨折"`） |
| `description` | string | 是 | 疾病详细描述 |
| `severity` | string | 是 | 严重等级，取值：`moderate`（中度）、`serious`（严重）、`critical`（危急） |
| `effects_per_round` | object | 否 | 每回合对属性的影响，支持 `health`、`stamina`、`panic`、`life` 四个字段 |
| `cure_method` | string | 是 | 描述治愈该疾病的方法 |
| `cure_item` | string | 是 | 治愈所需的关键物品名称 |
| `max_duration` | number | 是 | 最大持续回合数；`0` 表示永久，不会自动消失 |
| `contagious` | boolean | 是 | 是否具有传染性（当前所有疾病均为 `false`） |

## 6 种疾病详细列表

### 骨折（fracture）

- **严重等级**：`serious`（严重）
- **描述**：由坠落或挤压导致的骨骼断裂，行动严重受限，需要固定和休息。未处理会持续疼痛并加重伤情。
- **每回合效果**：生命 -3，体力 -2
- **治愈方式**：固定包扎
- **治愈道具**：夹板
- **持续回合**：`0`（永久）

### 失血（hemorrhage）

- **严重等级**：`critical`（危急）
- **描述**：外伤导致的持续出血，每回合流失生命与体力。若不及时止血，伤情会迅速恶化甚至危及生命。
- **每回合效果**：生命 -4，体力 -2
- **治愈方式**：止血包扎
- **治愈道具**：急救包
- **持续回合**：`0`（永久）

### 挤压综合征（crush_syndrome）

- **严重等级**：`critical`（危急）
- **描述**：被重物长时间压迫后释放产生的综合征，肌肉坏死释放毒素，需尽快解救并处理，否则将导致肾衰竭甚至死亡。
- **每回合效果**：生命 -5
- **治愈方式**：解救压迫并补液
- **治愈道具**：急救包
- **持续回合**：`0`（永久）

### 低体温（hypothermia）

- **严重等级**：`serious`（严重）
- **描述**：在暴风雪或寒潮天气下长时间处于室外导致体温过低，体力与生命持续下降，需尽快取暖回温。
- **每回合效果**：体力 -3，生命 -2
- **治愈方式**：取暖回温
- **治愈道具**：取暖设备
- **持续回合**：`0`（永久）

### 脱水（dehydration）

- **严重等级**：`moderate`（中度）
- **描述**：长时间未补充水分导致身体脱水，体力持续下降，严重时影响判断与行动能力。
- **每回合效果**：体力 -4
- **治愈方式**：补充水分
- **治愈道具**：饮用水
- **持续回合**：`0`（永久）

### 创伤后应激障碍（ptsd）

- **严重等级**：`moderate`（中度）
- **描述**：经历高烈度地震后产生的心理创伤，每回合恐慌度上升，影响决策与判断能力。
- **每回合效果**：恐慌 +4
- **治愈方式**：心理疏导
- **治愈道具**：安定药物
- **持续回合**：`0`（永久）

## tickDiseases 流程说明

`tickDiseases(state)` 函数位于 `event/event.js`，是疾病结算的核心函数，由 `advanceRound` 每回合调用一次。

### 执行流程

```
advanceRound(state) 每回合调用
    │
    ▼
tickDiseases(state)
    │
    ├─ 检查 state.diseases 是否为空 / 包含疾病
    │
    ├─ 初始化 state.diseaseTimers（如果不存在）
    │
    ├─ 遍历 state.diseases（使用副本遍历，避免循环中修改原数组）
    │   │
    │   ├─ 通过 getDiseaseById(id) 查找 disease.json 中的疾病定义
    │   │
    │   ├─ 应用 effects_per_round 到 stats：
    │   │   ├─ health  → stats.health  （clamp 到 0-100）
    │   │   ├─ stamina → stats.stamina （clamp 到 0-100）
    │   │   ├─ panic   → stats.panic   （clamp 到 0-100）
    │   │   └─ life    → stats.life    （clamp 到 0-100）
    │   │
    │   ├─ 检查 max_duration：
    │   │   ├─ 如果 max_duration > 0：
    │   │   │   ├─ 首次感染时初始化 diseaseTimers[id] = max_duration
    │   │   │   ├─ diseaseTimers[id] -= 1
    │   │   │   └─ 如果 diseaseTimers[id] <= 0 → 自动治愈（移除疾病）
    │   │   └─ 如果 max_duration == 0 → 不处理（永久持续）
    │   │
    │   └─ 将效果和治愈状态记录到 summary 数组
    │
    └─ 返回 summary 数组（用于日志显示）
```

### 返回值

`tickDiseases` 返回一个 `summary` 数组，每个元素包含：

```js
{
  id: "疾病ID",
  name: "疾病名称",
  effects: { health: -3, stamina: -2, ... },  // 本回合实际应用的效果
  cured: false,                                // 本回合是否被治愈
  remaining: 5                                 // 剩余回合数（仅 max_duration > 0 时有值）
}
```

## effects_per_round 字段说明

`effects_per_round` 是每种疾病定义中的核心字段，描述了该疾病每回合对角色属性的影响。它是一个对象，支持以下四个可选子字段，所有值最终会被 `clamp` 到 `[0, 100]` 范围内：

| 子字段 | 类型 | 含义 | 示例 |
|--------|------|------|------|
| `health` | number | 每回合生命值变化，负值表示扣减 | `-3`（每回合扣 3 点生命） |
| `stamina` | number | 每回合体力变化，负值表示扣减 | `-2`（每回合扣 2 点体力） |
| `panic` | number | 每回合恐慌度变化，正值表示增加 | `4`（每回合恐慌 +4） |
| `life` | number | 每回合生命值变化，负值表示扣减 | `-1`（每回合扣 1 点生命值） |

> 注意：`health` 和 `life` 是两个独立的属性。`health` 通常表示身体受伤程度，`life` 表示生命值/存活状态。当前 6 种疾病均未使用 `life` 字段，但结算逻辑已支持该字段。

各疾病的具体效果参见上文「6 种疾病详细列表」。

## max_duration 与自动治愈机制

`max_duration` 字段控制疾病是否会自动到期消失：

- **`max_duration = 0`**：疾病永久持续，不会自动消失。玩家必须通过事件选择的 `cure_disease` 效果来治愈。当前所有 6 种疾病的 `max_duration` 均为 `0`。
- **`max_duration > 0`**：疾病有有限持续时间。每回合 `diseaseTimers[id]` 减 1，归零时自动从 `state.diseases` 中移除该疾病。

自动治愈的执行时机在 `effects_per_round` 应用之后，即本回合仍会先结算疾病效果，再判断是否治愈。

## diseaseTimers 说明

`state.diseaseTimers` 是一个对象，用于追踪有 `max_duration` 的疾病的剩余回合数：

```js
state.diseaseTimers = {
  "某种疾病ID": 剩余回合数,
  ...
}
```

- 该对象在 `tickDiseases` 首次执行时自动初始化（如果不存在）。
- 当疾病首次感染时（即 `diseaseTimers[id]` 为 `undefined`），将其值设为 `max_duration`。
- 每回合递减 1。
- 归零时自动治愈该疾病，并从 `diseaseTimers` 中删除对应键。
- 对于 `max_duration = 0` 的疾病，不会在 `diseaseTimers` 中创建条目。

## 与回合循环的集成

### 疾病的授予与治愈

疾病通过事件选择的效果系统来授予和治愈，在 `event/event.js` 的 `applyEffects` 函数中处理：

- **授予疾病**：事件 choice 的 `effects` 中包含 `add_disease` 数组，数组中包含要授予的疾病 ID。如果玩家尚未感染该疾病，则将其添加到 `state.diseases`。
  ```json
  "effects": { "add_disease": ["fracture", "hemorrhage"] }
  ```

- **治愈疾病**：事件 choice 的 `effects` 中包含 `cure_disease` 数组，数组中包含要治愈的疾病 ID。从 `state.diseases` 中过滤掉这些 ID。
  ```json
  "effects": { "cure_disease": ["fracture"] }
  ```

### advanceRound 每回合调用

`advanceRound(state, completionTime)` 是回合推进的主函数，在更新回合数与时间后，调用 `tickDiseases(state)` 结算所有疾病效果：

```js
function advanceRound(state, completionTime) {
  state.round++;
  state.elapsedMinutes = (state.elapsedMinutes || 0) + completionTime;
  // ... 时间计算 ...

  // 结算本回合所有疾病效果
  const diseaseSummary = tickDiseases(state);
  if (diseaseSummary.length > 0) {
    console.log('[事件引擎] 本回合疾病结算:', diseaseSummary);
  }
  return diseaseSummary;
}
```

完整回合流程：

```
事件选择 → applyEffects（可能授予/治愈疾病）→ advanceRound
                                                    │
                                                    ├─ round++, 更新 elapsedMinutes
                                                    ├─ 计算 nowTime 显示
                                                    ├─ 清空 achievementsObtained
                                                    └─ tickDiseases（结算疾病）
                                                        │
                                                        ├─ 应用 effects_per_round
                                                        ├─ 递减 diseaseTimers（如有）
                                                        └─ 自动治愈到期疾病（如有）
```