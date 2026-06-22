# 事件系统

## 目录说明

`event/` 目录用于存放游戏的事件系统相关内容。

## 子文件/子文件夹

- `/event.md` - 本文件，用于描述事件模块的目录结构和功能
- `/event.json` - 事件列表，存储所有事件的数据
- `/event.js` - 事件引擎，负责事件加载、过滤、效果应用、链式跳转
- `/eew.js` - 地震预警引擎，S波倒计时、颜色闪烁、实时决策（详见 [eew.md](./eew.md)）
- `/eew.md` - 地震预警系统文档
- `/回合循环.md` - 回合循环流程规范

## event.json 数据结构

```json
[
  {
    "id": 0~999999,           // 事件ID，范围0-999999
    "event": "permanent/limited",  // 事件类型：permanent(永久)或limited(限时)
    "time": 0,1,2......,      // 事件发生的时间节点
    "title": "Title",         // 事件标题
    "text": "Content description",  // 事件内容描述
    "associated_id": [0,1,2......],  // 关联的事件ID列表
    "required_events": [0,1,2......],  // 前置事件ID列表，触发此事件前必须已完成的事件
    "illegal_preceding_id": [0,1,2......],  // 互斥事件ID列表，与这些事件不能同时发生
    "achievement": "Achievement ID" 或 null,  // 关联的成就ID，null表示无成就关联
    "restricted_terrain": [......],  // 限制地形，事件只能在指定地形发生
    "restricted_location": [......],  // 限制地点，事件只能在指定地点发生
    "call_function": "",       // 触发时调用的函数名
    "choices": [...],          // 玩家选项（详见下方"选项系统"）
    "startup": false,          // 是否为开局事件，true 时只在游戏开局通过 pickStartupEvent 选取
    "eew_received": null,      // 开局事件专用：true=需接到预警触发，false=需未接到预警触发，null=两者皆可
    "required_career": [],     // 职业前置要求（玩家职业需在列表中），1=学生,2=工人,3=农民,4=医生,5=警察,6=消防员
    "required_hobby": [],      // 爱好前置要求（玩家需拥有至少一个列表中的爱好），1=火车迷,2=业余无线电,3=救援队员,4=防震救灾
    "required_weather": [],    // 天气前置要求（当前天气需在列表中），可选值：HeavyRain,Blizzard,ColdWave,Typhoon,HighTemperature,None
    "required_landform": [],   // 地貌前置要求（当前地貌需在列表中），可选值：Basin,Plain,Karst,LoessPlateau,Coast,alluvialfan
    "required_building": [],   // 建筑结构前置要求（玩家所在建筑结构需在列表中），1=钢结构,2=钢筋混凝土,3=砌体(砖混),4=砖木,5=框架,6=剪力墙,7=框架-剪力墙
    "required_vars": [],       // 变量数值条件，数组，每个条件含 key(变量路径)、op(操作符)、value(阈值)
    "completion_time": 30,    // 事件完成耗时（分钟），影响游戏内时间推进
    "trigger_time_min": 0,    // 最早触发时间（开局后分钟数，0=不限制）
    "trigger_time_max": 0,    // 最晚触发时间（开局后分钟数，0=不限制）
  },
  ......
]
```

***

## 前置条件字段与过滤逻辑

事件在触发前会经过 `filterEvents` 函数的过滤。该函数会逐一检查下列前置条件，**只有全部条件都满足的事件才会进入候选池**，未满足任一条件的事件将被剔除。

| 字段 | 类型 | 说明 |
|------|------|------|
| `startup` | boolean | 标记事件是否为开局事件。为 `true` 时该事件只在游戏开局时通过 `pickStartupEvent` 选取，不参与常规回合事件候选；为 `false` 或缺省时按普通事件处理 |
| `eew_received` | boolean\|null | 开局事件专用字段。`true` 表示玩家必须已接到地震预警才会触发；`false` 表示玩家必须未接到预警才会触发；`null` 表示是否接到预警均可触发。对非开局事件无意义 |
| `required_career` | array\<number\> | 职业前置要求。玩家当前职业需在此列表中才能触发。职业编码：1=学生，2=工人，3=农民，4=医生，5=警察，6=消防员。空数组或缺省表示无职业限制 |
| `required_hobby` | array\<number\> | 爱好前置要求。玩家需**至少拥有一个**此列表中的爱好才能触发。爱好编码：1=火车迷，2=业余无线电，3=救援队员，4=防震救灾。空数组或缺省表示无爱好限制 |
| `required_weather` | array\<string\> | 天气前置要求。当前天气需在此列表中才能触发。可选值：`HeavyRain`(暴雨)、`Blizzard`(暴雪)、`ColdWave`(寒潮)、`Typhoon`(台风)、`HighTemperature`(高温)、`None`(无特殊天气)。空数组或缺省表示无天气限制 |
| `required_landform` | array\<string\> | 地貌前置要求。当前地貌需在此列表中才能触发。可选值：`Basin`(盆地)、`Plain`(平原)、`Karst`(喀斯特)、`LoessPlateau`(黄土高原)、`Coast`(海岸)、`alluvialfan`(冲积扇)。空数组或缺省表示无地貌限制 |
| `required_building` | array\<number\> | 建筑结构前置要求。玩家所在建筑结构需在此列表中才能触发。结构编码：1=钢结构，2=钢筋混凝土，3=砌体(砖混)，4=砖木，5=框架，6=剪力墙，7=框架-剪力墙。空数组或缺省表示无建筑结构限制 |
| `completion_time` | number | 事件完成耗时（分钟）。玩家做出选择后，游戏内时间会推进相应分钟数。默认 30 分钟 |
| `trigger_time_min` | number | 最早触发时间（开局后经过的分钟数）。事件只能在游戏时间超过此值后触发。0 表示无限制 |
| `trigger_time_max` | number | 最晚触发时间（开局后经过的分钟数）。事件只能在游戏时间未超过此值时触发。0 表示无限制 |

### 过滤流程

1. `filterEvents` 接收当前玩家状态（职业、爱好、所在建筑结构）、环境状态（当前天气、当前地貌）以及（开局事件场景下的）预警接收状态作为输入。
2. 对每个候选事件依次检查上述前置条件字段：
   - 数组型字段（`required_career` / `required_hobby` / `required_weather` / `required_landform` / `required_building`）：若数组非空，则玩家对应属性需满足"包含"关系（`required_hobby` 为"至少命中一个"，其余为"完全命中其一"）。
   - `startup` 与 `eew_received`：由独立的 `pickStartupEvent` 处理，`filterEvents` 本身不检查这两个字段。
3. 全部条件满足的事件保留进入候选池；任一条件不满足的事件被剔除。
4. 候选池再交由后续选取逻辑（如 `pickStartupEvent` 或常规回合事件选取）决定最终触发的事件。

### required_vars 变量数值条件

`required_vars` 允许事件根据玩家状态中的**数值变量**来决定是否触发。它是一个数组，数组中每个条件都**必须同时满足**（AND 逻辑）。

#### 数据结构

```json
"required_vars": [
  { "key": "earthquakeIntensity", "op": ">=", "value": 7 },
  { "key": "stats.stamina", "op": "<=", "value": 30 }
]
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `key` | string | 变量路径，支持点号嵌套（如 `stats.stamina`、`limbs.head.hp`） |
| `op` | string | 操作符：`>=`、`<=`、`>`、`<`、`==`、`!=` |
| `value` | number | 比较阈值 |

#### 可用变量列表

| key | 说明 | 范围 |
|-----|------|------|
| `earthquakeIntensity` | 地震烈度 | 0-12 |
| `magnitude` | 震级 | 0-10+ |
| `depth` | 震源深度(km) | 0-700 |
| `distance` | 震中距(km) | 0+ |
| `earthquakeDuration` | 震动持时(s) | 0+ |
| `stats.stamina` | 体力 | 0-100 |
| `stats.panic` | 恐慌度 | 0-100 |
| `stats.health` | 健康度 | 0-100 |
| `stats.life` | 生命值 | 0-100 |
| `round` | 当前回合数 | 1+ |
| `buildingHeight` | 建筑总层数 | 0+ |
| `playerHeight` | 玩家所在楼层 | 0+ |

#### 示例

```json
// 只在烈度≥7且玩家体力≤30时触发（震后极度疲惫场景）
"required_vars": [
  { "key": "earthquakeIntensity", "op": ">=", "value": 7 },
  { "key": "stats.stamina", "op": "<=", "value": 30 }
]

// 只在恐慌度>60时触发（心理崩溃场景）
"required_vars": [
  { "key": "stats.panic", "op": ">", "value": 60 }
]

// 只在1楼时触发（便于逃生场景）
"required_vars": [
  { "key": "playerHeight", "op": "==", "value": 1 }
]
```

### completion_time 事件耗时

每个事件的 `completion_time` 字段表示完成该事件需要花费的分钟数。玩家做出选择后，游戏内时间会自动推进相应分钟数。

- 默认值：30 分钟
- 开局事件建议设为 5-10 分钟（紧急决策）
- 探索/搜索事件可设为 60-120 分钟
- 休息/等待事件可设为 120-240 分钟

### trigger_time_min / trigger_time_max 时间窗口限制

事件的 `trigger_time_min` 和 `trigger_time_max` 字段定义了事件可触发的时间窗口（基于开局后经过的总分钟数）。

- 两个字段都为 0 = 无时间限制
- `trigger_time_min: 60` = 开局 60 分钟后才能触发
- `trigger_time_max: 120` = 开局超过 120 分钟后不再触发
- 两者配合使用可限定特定时间段（如"震后 1-2 小时内"）

#### 示例

```json
{
  "title": "震后一小时",
  "completion_time": 30,
  "trigger_time_min": 60,
  "trigger_time_max": 120,
  "text": "地震发生已经过去约一小时，救援仍未到达..."
}
```

***

## 选项系统 (choices)

每个事件可以包含 `choices` 字段（数组），玩家在事件触发时必须做出选择。
选项点击后会立即应用效果，并可能跳转到另一个事件。

### 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 是 | 选项显示的文本 |
| `effects` | object | 否 | 选项效果，对玩家数值的修改 |
| `next_event` | number \| null | 否 | 选择后跳转的事件ID，null 表示本回合结束 |

### effects 内部字段

`effects` 对象支持以下键（均为 number，正数为增加，负数为减少）：

| 键 | 对应属性 | 说明 |
|----|----------|------|
| `stamina` | stats.stamina | 体力值变化 |
| `panic` | stats.panic | 恐慌度变化 |
| `health` | stats.health | 健康度变化 |
| `life` | stats.life | 生命值变化 |
| `limb_<name>_hp` | limbs.<name>.hp | 指定部位血量（如 `limb_head_hp`） |
| `limb_<name>_status` | limbs.<name>.status | 指定部位状态（如 `limb_body_status`） |
| `add_disease` | diseases | 获得指定疾病（数组，存放疾病ID） |
| `cure_disease` | diseases | 治愈指定疾病（数组，存放疾病ID） |
| `obtain_achievement` | stats.achievements_obtained + stats.achievements | 获得指定成就（写入两个数组） |

### 示例

```json
{
  "id": 1001,
  "event": "permanent",
  "time": 1,
  "title": "主震后第一波余震",
  "text": "地面再次剧烈摇晃，天花板的吊灯猛烈摆动，远处传来玻璃碎裂的声音。你必须立即做出决定。",
  "achievement": null,
  "restricted_terrain": [],
  "restricted_location": [],
  "call_function": "",
  "choices": [
    {
      "text": "蹲到桌下，护住头部",
      "effects": {
        "stamina": -5,
        "panic": +10,
        "limb_head_hp": -3
      },
      "next_event": null
    },
    {
      "text": "冲向承重墙角落",
      "effects": {
        "stamina": -10,
        "panic": +5,
        "health": -5
      },
      "next_event": 1002
    },
    {
      "text": "尝试冲向门口逃离",
      "effects": {
        "stamina": -20,
        "panic": +25,
        "life": -15,
        "limb_rightLeg_hp": -10,
        "limb_rightLeg_status": 1,
        "add_disease": [201]
      },
      "next_event": 1003
    }
  ]
}
```

### 无选项事件

如果事件不包含 `choices` 字段（或为空数组），表示该事件不需要玩家做选择，
触发后只展示描述文本，玩家点击"继续"或"行动按钮"推进回合。

### next_event 跳转规则

- **null** - 选择后关闭事件卡片，本回合结束，玩家可继续行动
- **number** - 选择后立即跳转到对应 ID 的事件，新事件替换当前事件卡片
  - 跳转时直接通过 `getEventById` 获取目标事件并渲染，**不重新检查过滤条件**
  - 若目标事件 ID 不存在，则降级为 `null`（关闭事件卡片）
  - **注意**：当前实现无跳转链深度限制，事件作者需自行避免 A→B→A 的循环跳转

### 与 call_function 的关系

如果 `choices[i].effects` 已经能满足效果表达，则 `call_function` 留空。
仅在需要复杂逻辑（如随机数判定、多步状态机）时使用 `call_function`。

