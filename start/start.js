/**
 * start.js - 游戏开局初始化（客户端轻量版）
 * 科学计算管道由服务端 /api/game/start 完成
 * 此文件仅处理客户端默认值补全
 */

/**
 * 开局初始化
 * 服务端已通过科学管道生成全部地震参数，客户端做最后的校验与补全
 * @param {object} state - 当前游戏会话状态（来自服务端）
 * @returns {object} 初始化完成的状态
 */
function initGame(state) {
  console.log('[开局] 初始化游戏 (客户端)');
  console.log('[开局] 模式:', state.gameMode);
  console.log('[开局] 震级:', state.magnitude, '烈度:', state.earthquakeIntensity);

  // ==================== 游戏模式 ====================
  state.gameMode = state.gameMode || 'Random';

  // ==================== 地震参数（服务端已生成，此处补全默认值） ====================
  state.magnitude = state.magnitude || 0;
  state.depth = state.depth || 0;
  state.distance = state.distance || 0;
  state.fault = state.fault || '';
  state.ifbigs = state.ifbigs || false;
  state.vs30 = state.vs30 || 0;
  state.landform = state.landform || '';
  state.weather = state.weather || '';
  state.doppler = state.doppler || 1.0;
  state.earthquakeDuration = state.earthquakeDuration || 0;
  state.earthquakeIntensity = state.earthquakeIntensity || 0;

  // ==================== 玩家环境参数 ====================
  state.buildingHeight = state.buildingHeight || 3;
  state.playerHeight = state.playerHeight || 3;
  state.playerOccupation = state.playerOccupation || [];
  state.playerHobby = state.playerHobby || [];
  state.playerLocation = state.playerLocation || 0;
  state.playerBuildingStructure = state.playerBuildingStructure || 0;
  state.rrup = state.rrup || 0;

  // ==================== 时间与回合 ====================
  // startTime: 随机开局时间（分钟，0-1439），兼容旧存档（ISO字符串）
  if (typeof state.startTime === 'string' && state.startTime.length > 0) {
    // 旧格式 ISO 字符串，转为分钟
    try {
      const d = new Date(state.startTime);
      state.startTime = d.getUTCHours() * 60 + d.getUTCMinutes();
    } catch (e) {
      state.startTime = Math.floor(Math.random() * 1440);
    }
  }
  if (typeof state.startTime !== 'number' || isNaN(state.startTime)) {
    state.startTime = Math.floor(Math.random() * 1440);
  }
  state.elapsedMinutes = state.elapsedMinutes || 0;
  // 计算当前显示时间
  const totalMin = state.startTime + state.elapsedMinutes;
  const day = Math.floor(totalMin / (24 * 60)) + 1;
  const hh = String(Math.floor((totalMin % (24 * 60)) / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  state.nowTime = state.nowTime || `第${day}天 ${hh}:${mm}`;
  state.round = state.round || 1;
  state.isCompleted = state.isCompleted || false;
  state.eventHistory = state.eventHistory || [];
  state.pWaveTime = state.pWaveTime || 0;
  state.sWaveTime = state.sWaveTime || 0;
  state.warningDelay = state.warningDelay || 0;

  // ==================== 玩家状态 ====================
  if (!state.stats) {
    state.stats = {
      stamina: 100, panic: 0, health: 100, life: 100,
      achievementsObtained: [], achievements: []
    };
  }
  if (!state.diseases) state.diseases = [];
  if (!state.limbs) {
    state.limbs = {
      head:      { hp: 100, status: 0 },
      body:      { hp: 100, status: 0 },
      leftArm:   { hp: 100, hand: { hp: 100, status: 0 } },
      rightArm:  { hp: 100, hand: { hp: 100, status: 0 } },
      leftLeg:   { hp: 100, foot: { hp: 100, status: 0 } },
      rightLeg:  { hp: 100, foot: { hp: 100, status: 0 } }
    };
  }

  console.log('[开局] 初始化完成 | 震级:%s 烈度:%s 深度:%s km 距离:%s km 持时:%s s',
    state.magnitude, state.earthquakeIntensity, state.depth, state.distance, state.earthquakeDuration);

  return state;
}

function formatTime(date) {
  return date.toTimeString().slice(0, 8).replace(/:/g, '');
}

if (typeof window !== 'undefined') {
  window.initGame = initGame;
}
