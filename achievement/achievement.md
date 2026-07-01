# 成就系统

## 系统概述

成就系统由两部分协同工作：

1. **自动检查引擎**（`achievement.js`）—— 在每次玩家做出选择后，基于游戏状态自动判定 11 个成就条件（覆盖 7 个分类）。
2. **剧情手动授予**（`event.js`）—— 由事件选项的 `obtain_achievement` effect 直接授予，用于剧情驱动的成就（如救人、发朋友圈等）。

游戏初始化时通过 `AchievementEngine.loadAchievements()` 加载 `achievement.json` 中的 41 个成就定义。每次玩家选择后，`modules/eventEngine.js` 调用 `AchievementEngine.checkAchievements(gameState)` 执行自动检查，新获得的成就立即显示在游戏日志中。

---

## achievement.json 数据结构

成就定义存储在 `achievement/achievement.json`，是一个 JSON 数组，每个元素结构如下：

```json
{
  "id": 1,
  "标题": "劫后余生",
  "内容": "首次通关游戏，无论结局如何。纪念你在废墟中的第一次呼吸"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | number | 成就唯一标识，1-41 |
| `标题` | string | 成就名称 |
| `内容` | string | 成就描述 |

当前共 **41 个成就**。

---

## achievement.js API 说明

`achievement.js` 通过 `window.AchievementEngine` 暴露 4 个方法：

### `loadAchievements()`

异步加载成就数据。返回 Promise，解析为成就数组。内部有缓存机制，重复调用直接返回缓存。

```js
await AchievementEngine.loadAchievements();
```

### `getAchievementById(id)`

根据 ID 获取单个成就对象。

```js
const ach = AchievementEngine.getAchievementById(12);
// { id: 12, 标题: "黄金12秒", 内容: "..." }
```

### `grantAchievement(state, id)`

向游戏状态中授予成就。写入 `state.stats.achievements` 和 `state.stats.achievementsObtained`。自动去重。

- 返回 `true`：新获得
- 返回 `false`：已拥有或参数无效

```js
if (AchievementEngine.grantAchievement(gameState, 29)) {
  console.log('新成就！');
}
```

### `checkAchievements(state)`

**主检查函数**。依次运行 7 个分类检查器，汇总所有满足条件的成就 ID，调用 `grantAchievement` 授予并返回新获得的成就 ID 列表。

```js
const newIds = AchievementEngine.checkAchievements(gameState);
// [12, 29] 或其他新获得的成就 ID
```

---

## 自动检查成就分类表

共 **7 类 11 个成就**，由 `checkAchievements()` 在每次玩家选择后自动检查：

| 分类 | 检查函数 | 成就 ID | 成就名称 | 触发条件 |
|------|----------|---------|----------|----------|
| 烈度类 | `checkIntensityAchievements` | #29 | 不可能的开局 | `earthquakeIntensity >= 12` |
| 烈度类 | `checkIntensityAchievements` | #31 | 无事发生 | `magnitude > 0 && magnitude < 4.5 && intensity > 0 && intensity < 4 && life > 0` |
| 回合类 | `checkRoundAchievements` | #11 | 长夜已尽 | `round >= 144 && life > 0`（每回合 30 分钟，144 回合 = 72 小时） |
| 速度类 | `checkSpeedAchievements` | #12 | 黄金12秒 | 事件出现后 12 秒内做出正确避险选择（`lastChoiceTime - currentEventRenderTime <= 12000` 且 `_lastChoiceSafe` 为 true） |
| 预警类 | `checkEEWAchievements` | #23 | 预警盲区 | P 波先于预警到达（`pWaveTime > 0 && warningDelay > 0 && pWaveTime < warningDelay`） |
| 预警类 | `checkEEWAchievements` | #24 | 完美处理 | 接收 4 种不同地震预警后做出能幸存的避难操作（`eewDecisionsCount >= 4 && life > 0`） |
| 时间类 | `checkTimeAchievements` | #26 | 默哀 | 游戏模式为 `History`，开始时间为 5月12日 14:28 |
| 时间类 | `checkTimeAchievements` | #27 | 唐山旧梦 | 游戏模式为 `History`，开始时间为 7月28日 03:42 |
| 时间类 | `checkTimeAchievements` | #38 | 夜半惊魂 | 凌晨 2-4 点且震级 > 6.0 |
| 极限类 | `checkExtremeAchievements` | #36 | 唯一伤亡 | 小震（烈度 ≤ 4）下生命值 < 100（即受伤） |
| 环境类 | `checkEnvironmentAchievements` | #39 | 暴雨连城 | 天气为 `HeavyRain`，回合 ≥ 5，且存活 |

### 分类详解

#### 烈度类（`checkIntensityAchievements`）
检查 `state.earthquakeIntensity`（本地烈度）和 `state.magnitude`（震级）两个字段。

#### 回合类（`checkRoundAchievements`）
检查 `state.round`，每回合代表游戏中 30 分钟。

#### 速度类（`checkSpeedAchievements`）
依赖 `state.currentEventRenderTime`（事件渲染时间戳）和 `state.lastChoiceTime`（玩家选择时间戳），两者差值在 12 秒（12000ms）内且选择未造成生命损失（`_lastChoiceSafe` 为 true）时触发。

#### 预警类（`checkEEWAchievements`）
- `#23` 预警盲区：比较 `state.pWaveTime`（P波到达时间）和 `state.warningDelay`（预警延迟），P波先于预警到达即触发。
- `#24` 完美处理：累计 `state.eewDecisionsCount`（地震预警决策次数）达 4 次且存活。

#### 时间类（`checkTimeAchievements`）
解析 `state.startTime` 字符串（格式 `YYYY-MM-DD HH:MM:SS`），检查月份、日期、小时、分钟。
- `#26` 和 `#27` 还需 `state.gameMode === 'History'`。
- `#38` 需 `state.magnitude > 6.0`。

#### 极限类（`checkExtremeAchievements`）
在小震（烈度 1-4）场景下，玩家做出错误选择导致受伤（生命值低于 100）时触发。

#### 环境类（`checkEnvironmentAchievements`）
检查 `state.weather === 'HeavyRain'`，且回合数 ≥ 5 并存活时触发。

---

## 剧情成就（手动授予）

除上述 11 个自动检查成就外，其余约 30 个成就为剧情成就，由 `event.js` 在处理事件选择效果时手动授予：

```js
// event.js 中的处理逻辑
if (effects.obtain_achievement) {
  for (const id of effects.obtain_achievement) {
    if (!stats.achievements.includes(id)) {
      stats.achievements.push(id);
      stats.achievementsObtained.push(id);
    }
  }
}
```

事件 JSON 配置中通过 `obtain_achievement` effect 指定成就 ID：

```json
{
  "effects": {
    "obtain_achievement": [6, 7]
  }
}
```

这会直接授予成就 #6 "不抛弃不放弃" 和 #7 "逆向而行"。

剧情成就包括但不限于：
- 结局相关：`#1 劫后余生`（首次通关）
- 行为选择：`#2 幸存者`、`#3 幸运或不幸`、`#4 孤独幸存者`、`#5 命运的玩笑`
- 社交互助：`#6 不抛弃不放弃`、`#7 逆向而行`、`#8 电车难题`、`#9 人性的微光`、`#10 无名的人啊`
- 技能动作：`#13 三角生命区？`、`#14 急救专家`、`#15 火海余生`、`#16 攀高而呼`
- 身份背景：`#17 通讯希望！`、`#18 临危不乱`、`#19 防患于未然`
- 社交行为：`#20 不吃压力`、`#21 战地记者`
- 特殊事件：`#22 ！？地震误报？！`、`#25 电梯惊魂`、`#28 关东大地之火`、`#30 结束了？不对！`、`#32 地震预报`、`#33 大津波！`、`#34 奇迹！`、`#35 失足の人`、`#37 冠心病`、`#40 堰塞湖`、`#41 掘地求生`

---

## 与 gameMain.js 和 eventEngine.js 的集成方式

### 1. 初始化加载

`gameMain.js` 在初始化时加载成就数据：

```js
document.addEventListener('DOMContentLoaded', async () => {
  await AchievementEngine.loadAchievements();
  // ...
});
```

### 2. 每次选择后检查

玩家做出选择后，`eventEngine.js` 记录选择时间戳和安全性标记，然后调用成就检查：

```js
// 记录选择时间和安全性
gameState.lastChoiceTime = Date.now();
gameState._lastChoiceSafe = !choice.effects || choice.effects.life === undefined || choice.effects.life >= 0;

// 检查成就
const newAchievements = AchievementEngine.checkAchievements(gameState);
if (newAchievements.length > 0) {
  for (const aid of newAchievements) {
    const ach = AchievementEngine.getAchievementById(aid);
    if (ach) {
      appendLog('achievement', '🏆 获得成就：「' + ach.标题 + '」 — ' + ach.内容);
    }
  }
}
```

### 3. 效果标签过滤

在 UI 日志展示效果标签时，`obtain_achievement` effect 被排除（不显示为数值标签），因为剧情成就已有独立显示逻辑或由事件文本体现：

```js
if (key === 'add_disease' || key === 'cure_disease' || key === 'obtain_achievement') continue;
```

### 数据流总结

```
游戏初始化
  └─ AchievementEngine.loadAchievements() → 加载 achievement.json

玩家做出选择
  ├─ gameState.lastChoiceTime = Date.now()
  ├─ gameState._lastChoiceSafe = true/false
  ├─ event.js: applyEffects() 处理 obtain_achievement → 直接写入 stats
  └─ AchievementEngine.checkAchievements(gameState)
       ├─ checkIntensityAchievements(state)
       ├─ checkRoundAchievements(state)
       ├─ checkSpeedAchievements(state)
       ├─ checkEEWAchievements(state)
       ├─ checkTimeAchievements(state)
       ├─ checkExtremeAchievements(state)
       └─ checkEnvironmentAchievements(state)
            └─ grantAchievement(state, id) → 写入 stats.achievements
            └─ 新成就显示在游戏日志中
```

---

## 成就总览页面

首页"成就"按钮打开成就弹窗，展示全部 41 个成就的已解锁/未解锁状态。

### 数据存储

成就数据不再按存档隔离，而是聚合到用户级 `profile.json` 中：

```
save/<username>/
├── profile.json    # { achievements: [1, 12, 29, ...] }
├── <saveId>/       # 存档目录（不变）
```

`profile.json` 由服务端在以下时机自动维护：
- `POST /api/game/save`（游戏内保存）
- `POST /api/game/complete`（结档）

服务端从游戏状态的 `stats.achievements` 提取成就 ID，与 `profile.json` 中已有列表合并去重后写入。

### API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET  | `/api/game/profile` | 返回用户 profile（含 achievements 字段） |

响应格式：
```json
{
  "success": true,
  "profile": {
    "achievements": [1, 12, 29]
  }
}
```

### 前端展示流程

成就展示为独立页面 `achievement.html`，登录后点击首页"成就"按钮即跳转：

```
首页点击"成就"按钮 → 跳转 achievement.html
  │
  ├─ 检查 localStorage token（无 token 则重定向回首页）
  ├─ GET achievement/achievement.json（41个成就定义）
  ├─ GET /api/game/profile（用户已解锁的成就 ID 列表）
  │
  ▼
渲染卡片网格
  ├─ 已解锁：彩色图标 + 成就标题 + 完整描述 + "已解锁"标记
  └─ 未解锁：灰色图标 + "???" + "未解锁"文字
      │
      ▼
玩家点击"返回首页" → 回到 index.html
```

页面布局：全屏 flex 布局，顶部为标题栏（含已解锁计数），中部为自动填充网格，底部为返回按钮。
JS 逻辑内联在 `achievement.html` 中，无外部依赖。

图标路径映射规则：
```
achievement/assets/image/icon_{pad2(id)}_{标题}.png
```
如：`icon_12_黄金12秒.png`，前端通过 `encodeURIComponent` 处理中文文件名。`pad2` 表示两位数字左补零（1 → "01"）。