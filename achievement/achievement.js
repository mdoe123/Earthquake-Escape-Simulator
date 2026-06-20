/**
 * achievement.js - 成就运行时条件检查引擎
 * 负责加载成就数据、检查成就条件、授予成就
 *
 * 说明：
 * - 部分成就（剧情相关，如救人、发朋友圈等）仍由 event choices 的
 *   obtain_achievement effect 授予，本引擎不重复处理。
 * - 本引擎仅负责可基于游戏状态自动判定的成就条件，包括：
 *   回合类、烈度类、速度类、预警类、时间类、极限类、环境类。
 */

// ==================== 成就缓存 ====================

let achievementCache = null;

async function loadAchievements() {
  if (achievementCache) return achievementCache;
  try {
    const resp = await fetch('achievement/achievement.json');
    achievementCache = await resp.json();
    console.log('[成就引擎] 加载了 ' + achievementCache.length + ' 个成就');
    return achievementCache;
  } catch (e) {
    console.error('[成就引擎] 加载失败:', e);
    achievementCache = [];
    return achievementCache;
  }
}

function getAchievementById(id) {
  if (!achievementCache) return null;
  return achievementCache.find(a => a.id === id) || null;
}

// ==================== 成就授予 ====================

/**
 * 授予成就（添加到 stats.achievements 和 stats.achievementsObtained）
 * @param {object} state - 游戏状态
 * @param {number} achievementId - 成就 ID
 * @returns {boolean} true=新获得，false=已拥有
 */
function grantAchievement(state, achievementId) {
  if (!state || !state.stats) return false;
  if (!state.stats.achievements) state.stats.achievements = [];
  if (!state.stats.achievementsObtained) state.stats.achievementsObtained = [];

  // 已获得，不重复授予
  if (state.stats.achievements.includes(achievementId)) return false;

  state.stats.achievements.push(achievementId);
  state.stats.achievementsObtained.push(achievementId);
  console.log('[成就引擎] 授予成就 #' + achievementId);
  return true;
}

// ==================== 辅助函数 ====================

/**
 * 解析开始时间字符串 "YYYY-MM-DD HH:MM:SS"
 * @returns {{month, day, hour, minute}|null}
 */
function parseStartTime(startTime) {
  if (!startTime || typeof startTime !== 'string') return null;
  const m = startTime.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
  if (!m) return null;
  return {
    month: parseInt(m[2], 10),
    day: parseInt(m[3], 10),
    hour: parseInt(m[4], 10),
    minute: parseInt(m[5], 10)
  };
}

// ==================== 条件检查 ====================

/**
 * 烈度类：在特定烈度下存活
 */
function checkIntensityAchievements(state) {
  const newIds = [];
  const intensity = state.earthquakeIntensity || 0;
  const magnitude = state.magnitude || 0;

  // 29: 不可能的开局 - 在烈度12极震区开局
  if (intensity >= 12) {
    newIds.push(29);
  }
  // 31: 无事发生 - 地震震级小于4.5级，本地烈度为4以下
  if (magnitude > 0 && magnitude < 4.5 && intensity > 0 && intensity < 4 && state.stats.life > 0) {
    newIds.push(31);
  }
  return newIds;
}

/**
 * 回合类：存活到第 N 回合
 */
function checkRoundAchievements(state) {
  const newIds = [];
  const round = state.round || 1;

  // 11: 长夜已尽 - 在废墟下被困超过72小时后获救
  // 每回合30分钟，72小时 = 144回合
  if (round >= 144 && state.stats.life > 0) {
    newIds.push(11);
  }
  return newIds;
}

/**
 * 速度类：在 N 秒内做出反应
 * 依赖 state.currentEventRenderTime（事件出现时间）和 state.lastChoiceTime（选择时间）
 */
function checkSpeedAchievements(state) {
  const newIds = [];
  // 12: 黄金12秒 - 从地震发生的第一条文本描述开始，在12秒内做出正确避险动作
  // _lastChoiceSafe 标记上次选择是否为"正确避险"（未造成生命损失）
  if (state.currentEventRenderTime && state.lastChoiceTime && state._lastChoiceSafe) {
    const diff = state.lastChoiceTime - state.currentEventRenderTime;
    if (diff > 0 && diff <= 12000) {
      newIds.push(12);
    }
  }
  return newIds;
}

/**
 * 预警类：地震预警相关成就
 */
function checkEEWAchievements(state) {
  const newIds = [];
  const pWaveTime = state.pWaveTime || 0;
  const warningDelay = state.warningDelay || 0;

  // 23: 预警盲区 - 在地震预警预警盲区内（P波先于预警到达）
  if (pWaveTime > 0 && warningDelay > 0 && pWaveTime < warningDelay) {
    newIds.push(23);
  }
  // 24: 完美处理 - 接收4种不同的地震预警后做出能幸存的避难操作
  if ((state.eewDecisionsCount || 0) >= 4 && state.stats.life > 0) {
    newIds.push(24);
  }
  return newIds;
}

/**
 * 时间类：特定时间相关成就
 */
function checkTimeAchievements(state) {
  const newIds = [];
  const t = parseStartTime(state.startTime);
  if (!t) return newIds;

  // 26: 默哀 - 在5月12日下午2点28分开启汶川历史模拟
  if (state.gameMode === 'History' &&
      t.month === 5 && t.day === 12 &&
      t.hour === 14 && t.minute === 28) {
    newIds.push(26);
  }
  // 27: 唐山旧梦 - 在7月28日凌晨3点42分开启唐山历史模拟
  if (state.gameMode === 'History' &&
      t.month === 7 && t.day === 28 &&
      t.hour === 3 && t.minute === 42) {
    newIds.push(27);
  }
  // 38: 夜半惊魂 - 在凌晨2-4点的深夜遭遇强震(>6.0)
  if (t.hour >= 2 && t.hour <= 4 && (state.magnitude || 0) > 6.0) {
    newIds.push(38);
  }
  return newIds;
}

/**
 * 极限类：满血通关、无伤通关、小震受伤等
 */
function checkExtremeAchievements(state) {
  const newIds = [];
  const intensity = state.earthquakeIntensity || 0;

  // 36: 唯一伤亡 - 在小震时做出会受伤/死亡的举措
  // 小震（烈度<=4）下生命值下降即触发（正常避险不会受伤）
  if (intensity > 0 && intensity <= 4 && state.stats.life < 100) {
    newIds.push(36);
  }
  return newIds;
}

/**
 * 环境/天气类
 */
function checkEnvironmentAchievements(state) {
  const newIds = [];
  // 39: 暴雨连城 - 震后下起暴雨，面临泥石流和城市内涝的双重考验并存活
  if (state.weather === 'HeavyRain' && (state.round || 1) >= 5 && state.stats.life > 0) {
    newIds.push(39);
  }
  return newIds;
}

// ==================== 主检查函数 ====================

/**
 * 检查所有成就条件，返回新获得的成就 ID 列表
 * @param {object} state - 游戏状态
 * @returns {number[]} 新获得的成就 ID 列表
 */
function checkAchievements(state) {
  if (!state || !state.stats) return [];

  const newIds = [];
  // 烈度类
  newIds.push.apply(newIds, checkIntensityAchievements(state));
  // 回合类
  newIds.push.apply(newIds, checkRoundAchievements(state));
  // 速度类
  newIds.push.apply(newIds, checkSpeedAchievements(state));
  // 预警类
  newIds.push.apply(newIds, checkEEWAchievements(state));
  // 时间类
  newIds.push.apply(newIds, checkTimeAchievements(state));
  // 极限类
  newIds.push.apply(newIds, checkExtremeAchievements(state));
  // 环境/天气类
  newIds.push.apply(newIds, checkEnvironmentAchievements(state));

  // 授予新成就（grantAchievement 会自动去重）
  const granted = [];
  for (const id of newIds) {
    if (grantAchievement(state, id)) {
      granted.push(id);
    }
  }
  return granted;
}

// 浏览器全局挂载
if (typeof window !== 'undefined') {
  window.AchievementEngine = {
    loadAchievements,
    getAchievementById,
    grantAchievement,
    checkAchievements
  };
}
