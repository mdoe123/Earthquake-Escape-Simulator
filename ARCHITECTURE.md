# 地震逃生模拟器 - 项目架构文档

> 版本: 1.0.0 | 更新时间: 2026-06-21 | 技术栈: Node.js + 原生 JavaScript

## 一、项目概述

**地震逃生模拟器**是一款基于 Node.js HTTP 服务器的单人文字冒险游戏。玩家在随机生成或历史重现的地震场景中进行回合制决策，体验从地震预警到灾后求生的完整过程。

**核心特点**：
- 科学地震参数模拟（震级/深度/烈度/持时等，7个计算模块）
- 回合制事件驱动游戏流程
- EEW 地震预警倒计时系统
- AI 动态事件生成（智谱 GLM-4.7-Flash）
- 多维度游戏评分与成就系统
- HTML/CSS/JS 纯前端 + SQLite/文件持久化

## 二、技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 运行时 | Node.js v22+ | HTTP 服务 |
| 数据库 | SQLite (sqlite3) | 用户表 |
| 前端 | 原生 HTML/CSS/JS | 无框架 |
| AI | 智谱 GLM-4.7-Flash | 事件生成 |
| 存档 | 文件系统 JSON | 本地持久化 |

## 三、目录结构

```
eqgame/
├── server/
│   ├── server.js              # 服务端主入口
│   └── db.js                  # SQLite 数据库初始化
├── start/
│   ├── start.js               # 客户端开局初始化 (initGame)
│   ├── Start_process_function/# 科学计算模块
│   │   ├── 1.js               # generateMagnitude - 震级
│   │   ├── 2.js               # sampleDepth - 深度
│   │   ├── 3.js               # sampleDis - 震中距
│   │   ├── 4.js               # randVs30 - Vs30
│   │   ├── 5.js               # (内联于server.js) - 断层/地貌/天气/职业/爱好
│   │   ├── 6.js               # sampleEarthquakeDuration + Intensity
│   │   └── Rrup.js            # 断层距计算
│   ├── career.json            # 职业配置
│   ├── hobby.json             # 爱好配置
│   ├── landform.json          # 地貌数据
│   ├── eew.json               # 预警决策配置
│   ├── building_structure.json# 建筑结构配置
│   └── venues.json            # 场所配置
├── event/
│   ├── event.js               # 事件引擎 (客户端)
│   ├── event.json             # 事件数据
│   └── eew.js                 # 地震预警引擎 (客户端)
│   └── disease/
│       └── disease.json       # 疾病数据
├── achievement/
│   ├── achievement.js         # 成就引擎 (客户端)
│   └── achievement.json       # 成就数据 (41个)
├── modules/                   # 模块化组件 (重构后新增)
│   ├── gameState.js           # 状态管理 (观察者模式)
│   ├── gameAPI.js             # 服务端交互
│   ├── gameUI.js              # UI渲染
│   ├── logManager.js          # 日志管理
│   ├── eventEngine.js         # 事件引擎控制
│   ├── modalManager.js        # 弹窗管理
│   ├── gameMain.js            # 主控制器
│   └── README.md              # 模块文档
├── editor/                    # 事件编辑器工具
├── history/                   # 历史地震数据
├── 文档/                      # 科学参考资料
├── index.html                 # 入口页 (登录/注册)
├── game.html                  # 游戏页
├── register.html              # 注册页
├── style.css                  # 全局样式
├── script.js                  # 首页/注册页逻辑
├── package.json               # Node.js 配置
└── README.md                  # 项目说明
```

## 四、系统架构图

```
┌─────────────────────────────────────────────────────────┐
│                      用户浏览器                           │
│  ┌─────────────────────────────────────────────────────┐│
│  │                  game.html                          ││
│  │  ┌──────────┐  ┌──────────┐  ┌──────────────────┐ ││
│  │  │ 状态栏   │  │ 事件日志 │  │  行动按钮        │ ││
│  │  │ (回合/时)│  │ (滚动区) │  │  (动态渲染)      │ ││
│  │  └──────────┘  └──────────┘  └──────────────────┘ ││
│  │  ┌──────────────┐  ┌──────────────┐               ││
│  │  │ 身体弹窗     │  │ 存档弹窗     │               ││
│  │  └──────────────┘  └──────────────┘               ││
│  └─────────────────────────────────────────────────────┘│
│                                                         │
│  ┌─────────────────────────────────────────────────────┐│
│  │  modules/ (重构模块)                                ││
│  │  GameMain → GameState, GameAPI, GameUI,             ││
│  │              LogManager, EventEngine, ModalManager  ││
│  └─────────────────────────────────────────────────────┘│
│                                                         │
│  ┌─────────────────────────────────────────────────────┐│
│  │  外部引擎                                         ││
│  │  EventEngine (event.js), AchievementEngine, EEW,    ││
│  │  start.js (initGame)                               ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
                          │ HTTP
                          ▼
┌─────────────────────────────────────────────────────────┐
│                  server.js (Node.js)                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────────┐ │
│  │ 路由分发  │  │ API处理  │  │ 静态文件服务         │ │
│  └──────────┘  └──────────┘  └──────────────────────┘ │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────────┐ │
│  │ Token认证│  │ 存档管理  │  │ 科学管道 (7模块)     │ │
│  └──────────┘  └──────────┘  └──────────────────────┘ │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────────┐ │
│  │ AI集成   │  │ 会话缓存  │  │ 数据库 (SQLite)       │ │
│  └──────────┘  └──────────┘  └──────────────────────┘ │
└─────────────────────────────────────────────────────────┘
                          │
                    ┌─────┴─────┐
                    ▼           ▼
              ┌──────────┐ ┌──────────┐
              │ SQLite   │ │ save/    │
              │ (用户表)  │ │ (存档文件)│
              └──────────┘ └──────────┘
```

## 五、数据流

### 5.1 游戏启动流程

```
用户登录 → Token生成
    │
    ▼
选择游戏模式 (随机/历史)
    │
    ▼
POST /api/game/start → 科学管道计算
    │  ├── 1.js: generateMagnitude()    震级
    │  ├── 2.js: sampleDepth()          深度
    │  ├── 3.js: sampleDis()            震中距
    │  ├── 4.js: randVs30()             Vs30
    │  ├── 5.js (内联): 断层/地貌/天气等
    │  ├── 6.js: 持时+烈度
    │  └── Rrup.js: 断层距
    │
    ▼
返回完整 state → 客户端 initGame() 补全默认值
    │
    ▼
EEW 预警阶段
    ├── 有预警 → 倒计时 + 决策 → handleEEWBridge → 跳过1001
    └── 无预警 → 直接进入主流程
    │
    ▼
主事件循环: renderEvent → handleChoice → advanceToNextEvent
```

### 5.2 回合循环

```
当前事件渲染 (renderEvent)
    │
    ▼
玩家选择 (handleChoice)
    ├── 记录事件历史
    ├── 应用效果 (EventEngine.applyEffects)
    ├── 更新UI (updateStatusBar)
    ├── 检查成就 (AchievementEngine.checkAchievements)
    ├── 保存状态 (saveGameState)
    ├── 检查死亡 → 结束页
    ├── 链式跳转 (choice.next_event) → 直接渲染下一个事件
    └── 无跳转 → 回合结束 → advanceToNextEvent
         │
         ▼
    推进回合 (advanceRound)
    ├── 随机选取事件 (pickRandomEvent)
    ├── 每3回合持久化保存
    └── renderEvent(下一个事件) 或 结局
```

## 六、API 接口

### 6.1 认证相关

| 方法 | 端点 | 功能 |
|------|------|------|
| POST | `/api/register` | 用户注册 |
| POST | `/api/login` | 用户登录 (返回Token) |
| POST | `/api/check` | Token 验证 |

### 6.2 游戏相关

| 方法 | 端点 | 功能 |
|------|------|------|
| POST | `/api/game/start` | 开始新游戏 |
| POST | `/api/game/state` | 获取当前状态 |
| POST | `/api/game/update` | 更新状态 (内存) |
| POST | `/api/game/save` | 持久化存档 |
| POST | `/api/game/load` | 加载存档 |
| POST | `/api/game/saves` | 列出存档 |
| POST | `/api/game/has-save` | 检查是否有存档 |
| POST | `/api/game/save-info` | 获取存档信息 |
| POST | `/api/game/delete-save` | 删除存档 |
| POST | `/api/game/complete` | 标记结档 |
| POST | `/api/game/clear-session` | 清空会话 |
| POST | `/api/game/ai-generate` | AI生成事件 |

### 6.3 状态数据结构

```javascript
{
  // 回合与时间
  round: 1,
  nowTime: '第1天 08:30',
  startTime: 510,          // 开始分钟数
  elapsedMinutes: 120,     // 已过分钟数

  // 玩家属性
  stats: {
    stamina: 100,          // 体力
    panic: 0,              // 恐慌
    health: 100,           // 健康
    life: 100,             // 生命
    achievementsObtained: [],
    achievements: []
  },

  // 伤病
  diseases: [],
  
  // 肢体系统 (6部位)
  limbs: {
    head:       { hp: 100, status: 0 },
    body:       { hp: 100, status: 0 },
    leftArm:    { hp: 100, hand: { hp: 100, status: 0 } },
    rightArm:   { hp: 100, hand: { hp: 100, status: 0 } },
    leftLeg:    { hp: 100, foot: { hp: 100, status: 0 } },
    rightLeg:   { hp: 100, foot: { hp: 100, status: 0 } }
  },

  // 地震参数 (7个科学计算模块)
  magnitude: 7.5,          // 震级
  depth: 12,               // 深度 (km)
  distance: 35,            // 震中距 (km)
  fault: 'reverse',        // 断层类型 (Normal/reverse/Strikeslip)
  earthquakeIntensity: 8,  // 烈度
  earthquakeDuration: 25,  // 持时 (s)
  vs30: 320,               // Vs30 (m/s)

  // 游戏环境 (存储英文原始值，UI 层通过查表映射中文)
  landform: 'Plain',       // 地貌 (Basin/Plain/Karst/LoessPlateau/Coast/alluvialfan)
  weather: 'HeavyRain',    // 天气 (HeavyRain/Blizzard/ColdWave/Typhoon/HighTemperature/None)
  buildingHeight: 6,       // 建筑层数
  playerHeight: 3,         // 所在楼层
  playerOccupation: [1],   // 职业 (1=学生,2=工人,3=农民,4=医生,5=警察,6=消防员)
  playerHobby: [3],        // 爱好 (1=火车迷,2=业余无线电,3=救援队员,4=防震救灾)
  playerLocation: 0,       // 位置 (venues.json 中的 ID)
  playerBuildingStructure: 5, // 建筑结构 (1=钢,2=钢筋混凝土,3=砌体,4=砖木,5=框架,6=剪力墙,7=框架-剪力墙)

  // EEW预警
  pWaveTime: 12000,        // P波到达时间 (ms)
  sWaveTime: 18000,        // S波到达时间 (ms)
  warningDelay: 5000,      // 预警延迟 (ms)
  eewReceived: true,       // 是否收到预警
  eewDecisionsCount: 3,    // 预警决策数量

  // 元数据
  eventHistory: [1001, 1003, ...],
  isCompleted: false
}
```

## 七、前端架构

### 7.1 页面结构

```
game.html
├── .status-bar          # 回合/时间显示
├── .stat-blocks         # 生命/体力/恐慌/健康
├── .event-log           # 事件滚动日志
├── .action-buttons      # 动态渲染按钮
├── #bodyModal           # 身体状态弹窗 (6个肢体HP)
├── #saveInfoModal       # 存档信息弹窗
├── #eew-overlay         # 地震预警遮罩
└── #endingOverlay       # 结局页面
```

### 7.2 脚本加载顺序

```html
<!-- 1. 外部引擎 (提供window全局对象) -->
<script src="start/start.js"></script>
<script src="event/event.js"></script>      <!-- window.EventEngine -->
<script src="event/eew.js"></script>        <!-- window.EEW -->
<script src="achievement/achievement.js"></script> <!-- window.AchievementEngine -->

<!-- 2. 模块化组件 (通过window挂载类) -->
<script src="modules/gameState.js"></script>
<script src="modules/gameAPI.js"></script>
<script src="modules/gameUI.js"></script>
<script src="modules/logManager.js"></script>
<script src="modules/eventEngine.js"></script>
<script src="modules/modalManager.js"></script>
<script src="modules/gameMain.js"></script>

<!-- 3. 入口文件 (启动应用) -->
<script src="game.js"></script>
```

### 7.3 设计模式

| 模式 | 应用位置 | 说明 |
|------|---------|------|
| 观察者 | GameState | 状态变更自动通知UI更新 |
| 依赖注入 | GameMain | 模块间通过构造函数传递依赖 |
| 单例 | 所有模块 | 通过window挂载类，运行时创建单实例 |
| 桥接 | EEW联动 | EEW决策映射到事件效果 |

## 八、安全设计

| 层面 | 措施 |
|------|------|
| 认证 | HMAC-SHA256 Token (7天有效期) |
| 密码 | SHA256 哈希存储 |
| 存档 | 按用户隔离 (`save/<username>/`) |
| 文件访问 | `save/` 目录禁止 GET 访问 |
| CORS | 全放行 (开发环境) |

## 九、性能考量

| 关注点 | 设计 |
|------|------|
| 内存缓存 | playerStateCache (Map) 减少DB查询 |
| 惰性加载 | event.json / achievement.json 首次用时fetch |
| 事件缓存 | AI生成的事件缓存到本地JSON |
| 存档频率 | 每3回合持久化一次 (避免频繁IO) |
| 编译时 | 科学参数在 /api/game/start 时一次性计算 |

## 十、测试与调试

```javascript
// 浏览器控制台调试入口
window.gameMain           // 主控制器
window.gameMain.getModules() // 获取所有模块
window.gameMain.getGameState() // 当前游戏状态

// 服务器调试
// 运行: node server/server.js
// 日志: 控制台输出所有API请求

// 语法验证
// node --check <file>.js
```
