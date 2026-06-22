# 地震预警系统（EEW）

## 概述

地震预警（Earthquake Early Warning, EEW）是游戏开局时的第一个阶段，独立于主事件系统运行。玩家在收到预警后，需要在 S 波到达前的有限时间内做出实时避险决策。

## 科学原理

1. **P波**（纵波，5.5 km/s）：先到达，有震感但非破坏性
2. **S波**（横波，3.5 km/s）：后到达，破坏性震动
3. **预警窗口** = S波到达时间 - 预警接收时间
4. **预警盲区**：当 `pWaveTime <= warningDelay` 时无法预警，实际盲区范围随 `warningDelay`（3~5 秒随机）浮动，约 16.5~27.5 km

## 文件结构

| 文件 | 说明 |
|------|------|
| `start/eew.json` | 预警决策数据 |
| `event/eew.js` | 预警引擎（客户端） |
| `server/server.js` | 服务端计算 P/S 波时间 |
| `modules/gameMain.js` | EEW 阶段入口（`_startNewGame` 方法） |
| `game.html` | EEW 遮罩 UI |
| `style.css` | EEW 样式 |

## 流程

```
游戏开始
  │
  ├─ pWaveTime <= warningDelay → 预警盲区 → 直接进入事件系统
  │
  └─ pWaveTime > warningDelay → 预警可用
        │
        ├─ 背景颜色按烈度闪烁（绿→黄→橙→红→紫，每 0.5s 切换）
        ├─ 倒计时 = S波时间 - 预警延迟（3~5s 随机）
        ├─ P波到达时 → 显示「有感震动」提示
        ├─ 玩家点击决策按钮（每项有耗时+效果）
        ├─ 倒计时归零 → S波到达 → 显示提示
        └─ 倒计时归零 → 决策结束 → 桥接映射 → 主事件系统
```

## 烈度颜色映射

| 烈度范围 | 颜色 | 色值 |
|----------|------|------|
| I-III（1-3） | 绿 | #2e7d32 |
| IV-V（4-5） | 黄 | #f9a825 |
| VI-VII（6-7） | 橙 | #e65100 |
| VIII-IX（8-9） | 红 | #c62828 |
| X-XII（10-12） | 紫 | #6a1b9a |

## 服务端状态字段

在 `createDefaultPlayerState()` 中新增：

| 字段 | 类型 | 说明 |
|------|------|------|
| `pWaveTime` | float | P波到达时间（秒），= 震中距 / 5.5 |
| `sWaveTime` | float | S波到达时间（秒），= 震中距 / 3.5 |
| `warningDelay` | int | 预警接收延迟（3~5秒随机） |

这些字段会被写入存档（`worddataKeys`），恢复存档时跳过预警阶段。

## eew.json 数据结构

```json
{
  "decisions": [
    {
      "id": "唯一标识",
      "text": "选项文本",
      "time_cost": 2,           // 耗时（秒），从倒计时中扣除
      "effects": {
        "panic": -15,           // 效果键值对，同主事件系统
        "stamina": -2
      },
      "condition": "indoor",    // indoor | outdoor | any
      "once": true,             // 是否只能执行一次
      "note": "可选备注"
    }
  ]
}
```

## 决策列表

### 室内（indoor）

| ID | 文本 | 耗时 | 效果 |
|----|------|------|------|
| eew_desk | 立刻蹲到桌下，双手护住后颈 | 2s | 恐慌-15, 体力-2 |
| eew_corner | 冲向承重墙角落，抱头蹲下 | 3s | 恐慌-10, 体力-8 |
| eew_doorframe | 站到门框下方，双手撑住两侧 | 2s | 恐慌-5, 体力-3 |
| eew_emergency_kit | 抓取应急包背在身上 | 4s | 恐慌-5, 体力-5 |
| eew_shoes | 迅速穿上鞋子 | 3s | 体力-2 |
| eew_open_door | 打开房门确保逃生通道畅通 | 3s | 恐慌-5, 体力-5 |
| eew_turn_off_gas | 关闭煤气总阀 | 4s | 恐慌-5, 体力-5 |

### 室外（outdoor）

| ID | 文本 | 耗时 | 效果 |
|----|------|------|------|
| eew_open_space | 跑到附近的开阔空地 | 8s | 恐慌-20, 体力-20 |
| eew_away_building | 远离建筑外墙和广告牌 | 5s | 恐慌-10, 体力-8 |
| eew_crouch_outdoor | 原地蹲下，用手护住头部 | 1s | 恐慌-5 |

### 通用（any）

| ID | 文本 | 耗时 | 效果 |
|----|------|------|------|
| eew_warn_others | 大声提醒周围的人避险 | 2s | 恐慌+5, 体力-3 |
| eew_stay_calm | 深呼吸，保持冷静 | 2s | 恐慌-10 |
| eew_look_around | 快速观察周围环境，确认逃生路线 | 2s | 恐慌-5, 体力-1 |
| eew_phone_flashlight | 打开手机手电筒 | 2s | 恐慌-3, 体力-1 |
| eew_hold_railing | 抓紧身边固定物 | 1s | 恐慌-5 |

## 引擎 API

`event/eew.js` 挂载在 `window.EEW` 上：

| 方法 | 说明 |
|------|------|
| `EEW.loadEEWDecisions()` | 加载 `start/eew.json`，返回决策数组 |
| `EEW.startEEWPhase(state, onComplete)` | 启动预警阶段，传入 state 和完成回调 |
| `EEW.takeDecision(decisionId)` | 执行决策，扣除时间、应用效果、刷新 UI |
| `EEW.getIntensityColor(intensity)` | 根据烈度返回对应颜色 |
| `EEW.getAvailableDecisions(isIndoor)` | 返回当前可用的决策列表 |

## 与主事件系统的关系

- EEW 系统**完全独立**于主事件系统
- 预警阶段结束后，通过 `onComplete` 回调进入主事件系统
- 恢复存档时（`eventHistory.length > 0`），跳过预警直接进入主事件系统
- 两者共享 `gameState`，EEW 的决策效果会写入 `gameState.stats`

### EEW-事件桥接映射

为避免预警阶段的选择与事件系统重复（如"蹲桌下"在预警中选了，事件 1001 又让选一遍），存在桥接映射：

| 预警决策 ID | 映射事件选项 | 效果 | 跳转 |
|------------|------------|------|------|
| `eew_desk` | 事件 1001 选项 0（蹲桌下护头） | 体力-3, 恐慌+5, 头部-2 | 事件 1002 |
| `eew_corner` | 事件 1001 选项 1（冲角落蹲下） | 体力-8, 恐慌+8, 躯干-5 | 事件 1002 |

`handleEEWBridge(decisions)` 在预警结束后检查决策列表，匹配到则直接应用效果并跳过事件 1001。

### 状态字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `eewReceived` | boolean | 是否接到了预警。`true`=接到预警，`false`=盲区/未接到。影响开局事件的 `eew_received` 过滤 |
| `eewDecisionsCount` | number | 预警阶段做出的决策总数，用于成就 #24「完美处理」判定