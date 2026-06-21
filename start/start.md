# 开局选项

## 目录说明

`start/` 目录用于存放游戏开局时的选项配置数据。

## 子文件/子文件夹

- `/start.md` - 本文件，用于描述开局选项模块的目录结构和功能
- `/building_structure.json` - 建筑结构配置，定义游戏中建筑的种类和结构（详见 [building_structure.md](./building_structure.md)）
- `/career.json` - 职业配置，定义游戏中可选择的职业（详见 [career.md](./career.md)）
- `/hobby.json` - 爱好配置，定义游戏中可选择的爱好（详见 [hobby.md](./hobby.md)）
- `/landform.json` - 地貌配置，定义游戏中的地形地貌类型（详见 [landform.md](./landform.md)）
- `/eew.json` - 地震预警决策配置，定义预警阶段的实时避险选项（详见 [../event/eew.md](../event/eew.md)）
- `/venues.json` - 场所配置，定义游戏中的场所地点
- `/start.js` - 开局初始化脚本（游戏开始后第一个运行的函数）

## start.js 说明

`start.js` 导出 `initGame(state)` 函数，是游戏开始后的第一个运行函数，负责初始化所有全局变量：

1. 校验并补全游戏模式（Random/Custom/History）
2. 初始化所有地震参数（震级、深度、距离、断层类型等）
3. 初始化玩家环境参数（建筑高度、玩家高度、职业、爱好等）
4. 初始化时间和回合：
   - `startTime`：随机开局时间（0-1439 分钟），显示为 `第1天 HH:MM`，不再固定 00:00
   - `elapsedMinutes`：开局后经过的分钟数，每回合按事件 `completion_time` 累加
   - `nowTime`：由 `startTime + elapsedMinutes` 计算得出
   - 兼容旧存档（ISO 格式的 startTime 自动转为分钟）
5. 初始化玩家数值（体力、恐慌度、健康度、生命值、身体部位等）

### 用法

```html
<!-- game.html 中按顺序引入 -->
<script src="start/start.js"></script>
<script src="game.js"></script>
```

```javascript
// game.js 中
let gameState = null;
const state = await loadGameState();
gameState = initGame(state);  // 调用开局初始化
```

