# 游戏模块架构说明

> 地震逃生模拟器 - 模块化重构后的代码结构说明

## 目录

```
modules/
├── gameState.js      # 游戏状态管理（观察者模式）
├── gameAPI.js        # 服务端交互封装
├── gameUI.js         # UI渲染与DOM操作
├── logManager.js     # 事件日志管理
├── eventEngine.js    # 事件引擎（选择处理/回合推进）
├── modalManager.js   # 弹窗管理（身体状态/存档信息）
└── gameMain.js       # 主控制器（依赖注入/生命周期）
```

## 模块依赖关系

```
game.js (入口)
  └── GameMain (主控制器)
        ├── GameState        ← 被所有模块依赖（无构造依赖）
        ├── GameAPI          ← 无构造依赖
        ├── GameUI           ← 无构造依赖
        ├── LogManager       ← 无构造依赖
        ├── ModalManager     ← 依赖: GameState, GameUI, GameAPI
        └── GameEventEngine  ← 依赖: GameState, GameAPI, GameUI, LogManager
              └── 引用外部: window.EventEngine (静态工具方法)
```

## 各模块详细说明

### GameState - 状态管理模块

**职责**：统一管理游戏状态，提供状态访问和更新的统一接口。

**设计模式**：观察者模式

| 属性/方法 | 说明 |
|-----------|------|
| `state` | 游戏状态对象（getter） |
| `saveInfo` | 存档信息（getter） |
| `allEvents` | 所有事件列表（getter） |
| `currentEvent` | 当前事件（getter） |
| `setState(newState)` | 更新游戏状态，触发 `stateChanged` 事件 |
| `setSaveInfo(saveInfo)` | 更新存档信息 |
| `setAllEvents(events)` | 更新事件列表 |
| `setCurrentEvent(event)` | 更新当前事件 |
| `on(event, callback)` | 注册状态变更监听器 |
| `off(event, callback)` | 移除状态变更监听器 |
| `addEventToHistory(eventId)` | 添加事件到历史记录 |
| `recordChoice(choiceIndex, choiceText)` | 记录玩家选择 |
| `updateState(updates)` | 合并更新状态字段 |
| `updateStats(statsUpdates)` | 合并更新玩家属性 |
| `updateLimbs(limbsUpdates)` | 合并更新肢体状态 |
| `isGameOver()` | 检查游戏是否结束 |
| `setGameOver()` | 设置游戏为结束状态 |

### GameAPI - 服务端交互模块

**职责**：封装所有服务端API调用，统一错误处理和认证逻辑。

| 方法 | 说明 |
|------|------|
| `loadGameState()` | 从服务端加载游戏状态 |
| `loadSaveInfo()` | 加载存档信息 |
| `saveGameState(state)` | 保存游戏状态到内存缓存 |
| `persistSave(state)` | 持久化存档到磁盘 |
| `generateAIEvent(state)` | 请求AI生成事件 |
| `loadGameData()` | 组合加载（状态+存档信息） |
| `saveAndUpdateInfo(state)` | 保存并刷新存档信息 |
| `createInitialState()` | 创建初始游戏状态 |

**API端点**：

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/game/state` | POST | 加载/恢复游戏状态 |
| `/api/game/save-info` | GET | 获取存档信息 |
| `/api/game/update` | POST | 更新内存中的游戏状态 |
| `/api/game/save` | POST | 持久化保存到磁盘 |
| `/api/game/ai-generate` | POST | AI生成事件 |

### GameUI - UI渲染模块

**职责**：负责所有DOM操作和界面更新，提供声明式的UI更新接口。

| 方法 | 说明 |
|------|------|
| `updateStatusBar(state)` | 更新顶部状态栏（回合/时间） |
| `updateLimbModal(limbs)` | 更新身体状态弹窗 |
| `updateSaveInfoModal(saveInfo, gameState)` | 更新存档信息弹窗 |
| `openBodyModal(limbs)` | 打开身体状态弹窗 |
| `closeBodyModal()` | 关闭身体状态弹窗 |
| `openSaveInfoModal(saveInfo, gameState)` | 打开存档信息弹窗（含定时刷新） |
| `closeSaveInfoModal()` | 关闭存档信息弹窗 |
| `showEndingPage(alive, gameState, allEvents)` | 显示游戏结束页面 |
| `hideEndingPage()` | 隐藏结束页面 |
| `calculateScore(state)` | 计算游戏评分 |
| `getScoreLabel(score)` | 获取评分中文标签 |
| `getScoreColor(score)` | 获取评分颜色 |
| `generateNarrative(state, alive)` | 生成结局叙事文本 |
| `renderEventButtons(event, callbacks)` | 渲染事件选择按钮 |
| `showAILoading(message)` | 显示AI加载状态 |
| `showGameOverButton(callback)` | 显示游戏结束按钮 |
| `formatPlaytime(ms)` | 格式化游戏时长 |
| `showError(message)` | 显示错误信息 |

### GameEventEngine - 事件引擎模块

**职责**：处理事件渲染、选择处理和回合推进的核心游戏逻辑。

| 方法 | 说明 |
|------|------|
| `renderEvent(ev)` | 渲染事件（null时触发结局） |
| `handleChoice(choiceIndex)` | 处理玩家选择 |
| `advanceToNextEvent()` | 推进到下一回合 |
| `requestAIEvent()` | 请求AI生成事件 |
| `retryAIEvent()` | 重试AI事件生成 |
| `undoAIEvent()` | 撤回AI生成的事件 |
| `handleEEWBridge(decisions)` | 处理EEW预警与事件联动 |
| `startMainEventFlow()` | 开始主事件流程 |

**游戏流程**：

```
游戏开始
  ├── 新游戏 → EEW预警阶段
  │     ├── 有预警时间 → EEW决策 → 事件联动
  │     └── 预警盲区 → 直接进入主流程
  └── 继续游戏 → advanceToNextEvent()

主流程
  └── renderEvent → handleChoice → renderEvent(null) → 回合结束
```

### LogManager - 日志管理模块

**职责**：管理事件日志的显示，提供多种日志类型的统一接口。

| 方法 | 说明 |
|------|------|
| `appendLog(type, text)` | 基础日志追加 |
| `appendLogWithEffects(text, effects)` | 带效果标签的选择日志 |
| `logSystem(text)` | 系统类型日志 |
| `logEvent(title, text, isAIEvent)` | 事件类型日志 |
| `logChoice(text, effects)` | 选择类型日志 |
| `logRound(round)` | 回合类型日志 |
| `logAchievement(title, content)` | 成就类型日志 |
| `logDeath(text)` | 死亡类型日志 |
| `removeLastLogIfContains(text)` | 移除最后一条包含指定文本的日志 |
| `clearLog()` | 清空所有日志 |
| `exportLogAsText()` | 导出日志为纯文本 |

### ModalManager - 弹窗管理模块

**职责**：管理所有弹窗的显示/隐藏和事件绑定。

| 方法 | 说明 |
|------|------|
| `openBodyModal()` | 打开身体状态弹窗 |
| `closeBodyModal()` | 关闭身体状态弹窗 |
| `openSaveInfoModal()` | 打开存档信息弹窗（含保存） |
| `closeSaveInfoModal()` | 关闭存档信息弹窗 |
| `returnToMenu()` | 返回主菜单 |
| `closeAllModals()` | 关闭所有弹窗 |
| `hasOpenModal()` | 检查是否有弹窗打开 |
| `bindKeyboardEvents()` | 绑定键盘快捷键（ESC关闭弹窗） |

### GameMain - 主控制器模块

**职责**：负责所有模块的初始化、依赖注入和游戏生命周期管理。

| 方法 | 说明 |
|------|------|
| `initialize()` | 初始化游戏 |
| `getGameState()` | 获取游戏状态 |
| `getAllEvents()` | 获取所有事件 |
| `saveGame()` | 手动保存 |
| `persistGame()` | 手动持久化 |
| `restartGame()` | 重新开始游戏 |
| `returnToMainMenu()` | 返回主菜单 |
| `getPlaytime()` | 获取游戏时长 |
| `isGameOver()` | 检查游戏是否结束 |
| `getModules()` | 获取所有模块实例（调试用） |

## 技术要点

### 依赖注入

所有模块通过构造函数接收依赖，而非使用全局变量：

```javascript
this.gameState = new GameState();
this.gameAPI = new GameAPI();
this.gameUI = new GameUI();
this.logManager = new LogManager();
this.eventEngine = new GameEventEngine(
  this.gameState, this.gameAPI, this.gameUI, this.logManager
);
```

### 观察者模式

`GameState` 支持状态变更监听，实现UI自动更新：

```javascript
this.gameState.on('stateChanged', (state) => {
  this.gameUI.updateStatusBar(state);
});
```

### 外部依赖

模块化代码正确引用了重构前的外部全局对象：
- `window.EventEngine` - 事件工具（event/event.js）
- `window.AchievementEngine` - 成就系统（achievement/achievement.js）
- `window.EEW` - 地震预警系统（event/eew.js）
- `window.initGame` - 游戏初始化函数（start/start.js）

## 调试指南

```javascript
// 在浏览器控制台中访问主控制器
const gm = window.gameMain;

// 查看游戏状态
gm.getGameState();

// 查看当前事件
gm.getCurrentEvent();

// 查看所有模块
gm.getModules();

// 手动触发保存
await gm.saveGame();

// 导出日志
gm.exportLog();
```
