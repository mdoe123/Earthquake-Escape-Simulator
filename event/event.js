/**
 * event.js - 事件引擎
 * 负责加载事件、过滤候选、应用效果、链式跳转
 */

// ==================== 事件缓存 ====================

let eventCache = null;

async function loadEvents() {
  if (eventCache) return eventCache;
  try {
    const resp = await fetch('event/event.json');
    eventCache = await resp.json();
    console.log('[事件引擎] 加载了 ' + eventCache.length + ' 个事件');
    return eventCache;
  } catch (e) {
    console.error('[事件引擎] 加载失败:', e);
    eventCache = [];
    return eventCache;
  }
}

function getEventById(id) {
  if (!eventCache) return null;
  return eventCache.find(e => e.id === id) || null;
}

// ==================== 疾病缓存 ====================

let diseaseCache = null;

async function loadDiseases() {
  if (diseaseCache) return diseaseCache;
  try {
    const resp = await fetch('event/disease/disease.json');
    diseaseCache = await resp.json();
    console.log('[事件引擎] 加载了 ' + diseaseCache.length + ' 种疾病');
    return diseaseCache;
  } catch (e) {
    console.error('[事件引擎] 疾病加载失败:', e);
    diseaseCache = [];
    return diseaseCache;
  }
}

function getDiseaseById(id) {
  if (!diseaseCache) return null;
  return diseaseCache.find(d => d.id === id) || null;
}

// ==================== 效果应用 ====================

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function applyLimbEffect(state, key, value) {
  const parts = key.split('_');
  // parts[0] = "limb", parts[last] = property, parts[1..last-1] = camelCase name
  const property = parts[parts.length - 1];
  const name = parts.slice(1, -1).map((p, i) =>
    i === 0 ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()
  ).join('');

  const limb = state.limbs[name];
  if (!limb) return;
  // 直接属性 (hp, status)
  if (limb[property] !== undefined) {
    limb[property] = clamp((limb[property] || 0) + value, 0, 100);
  }
}

function applyEffects(state, effects) {
  if (!effects) return state;
  const stats = state.stats;

  // 直接数值
  if (effects.stamina !== undefined) stats.stamina = clamp(stats.stamina + effects.stamina, 0, 100);
  if (effects.panic !== undefined)   stats.panic   = clamp(stats.panic + effects.panic, 0, 100);
  if (effects.health !== undefined)  stats.health  = clamp(stats.health + effects.health, 0, 100);
  if (effects.life !== undefined)    stats.life    = clamp(stats.life + effects.life, 0, 100);

  // 部位效果
  for (const key of Object.keys(effects)) {
    if (key.startsWith('limb_')) {
      applyLimbEffect(state, key, effects[key]);
    }
  }

  // 疾病
  if (effects.add_disease) {
    for (const id of effects.add_disease) {
      if (!state.diseases.includes(id)) state.diseases.push(id);
    }
  }
  if (effects.cure_disease) {
    state.diseases = state.diseases.filter(id => !effects.cure_disease.includes(id));
  }

  // 成就
  if (effects.obtain_achievement) {
    for (const id of effects.obtain_achievement) {
      if (!stats.achievements.includes(id)) {
        stats.achievements.push(id);
        stats.achievementsObtained.push(id);
      }
    }
  }

  return state;
}

// ==================== 变量条件辅助 ====================

/**
 * 按点号路径从对象中取值，如 "stats.stamina" 或 "limbs.head.hp"
 * @param {Object} obj - 根对象
 * @param {string} path - 点号分隔的路径
 * @returns {*} 值，找不到返回 undefined
 */
function getValueByPath(obj, path) {
  const parts = path.split('.');
  let current = obj;
  for (const p of parts) {
    if (current === null || current === undefined) return undefined;
    current = current[p];
  }
  return current;
}

/**
 * 比较两个值
 * @param {number} a - 实际值
 * @param {string} op - 操作符: >=, <=, >, <, ==, !=
 * @param {number} b - 条件值
 * @returns {boolean}
 */
function compareValue(a, op, b) {
  switch (op) {
    case '>=': return a >= b;
    case '<=': return a <= b;
    case '>':  return a > b;
    case '<':  return a < b;
    case '==': return a == b;
    case '!=': return a != b;
    default:   return false;
  }
}

// ==================== 事件过滤 ====================

function filterEvents(events, state) {
  const history = state.eventHistory || [];
  const terrain = state.landform || '';
  const weather = state.weather || '';
  const location = state.playerLocation || 0;
  const building = state.playerBuildingStructure || 0;
  const career = (state.playerOccupation && state.playerOccupation.length > 0) ? state.playerOccupation[0] : 0;
  const hobbies = state.playerHobby || [];

  return events.filter(ev => {
    // 前置事件检查
    if (ev.required_events && ev.required_events.length > 0) {
      if (!ev.required_events.every(id => history.includes(id))) return false;
    }
    // 互斥事件检查
    if (ev.illegal_preceding_id && ev.illegal_preceding_id.length > 0) {
      if (ev.illegal_preceding_id.some(id => history.includes(id))) return false;
    }
    // 限时事件：只触发一次
    if (ev.event === 'limited' && history.includes(ev.id)) return false;
    // 地形限制（反向：要求排除）
    if (ev.restricted_terrain && ev.restricted_terrain.length > 0) {
      if (!ev.restricted_terrain.includes(terrain)) return false;
    }
    // 地点限制（反向：要求排除）
    if (ev.restricted_location && ev.restricted_location.length > 0) {
      if (!ev.restricted_location.includes(location)) return false;
    }
    // ===== 正向前置条件（要求匹配才能触发） =====
    // 职业要求
    if (ev.required_career && ev.required_career.length > 0) {
      if (!ev.required_career.includes(career)) return false;
    }
    // 爱好要求（至少一个匹配）
    if (ev.required_hobby && ev.required_hobby.length > 0) {
      if (!ev.required_hobby.some(h => hobbies.includes(h))) return false;
    }
    // 天气要求
    if (ev.required_weather && ev.required_weather.length > 0) {
      if (!ev.required_weather.includes(weather)) return false;
    }
    // 地貌要求
    if (ev.required_landform && ev.required_landform.length > 0) {
      if (!ev.required_landform.includes(terrain)) return false;
    }
    // 建筑要求
    if (ev.required_building && ev.required_building.length > 0) {
      if (!ev.required_building.includes(building)) return false;
    }
    // 变量数值条件
    if (ev.required_vars && ev.required_vars.length > 0) {
      for (const cond of ev.required_vars) {
        const val = getValueByPath(state, cond.key);
        if (val === undefined || !compareValue(val, cond.op, cond.value)) return false;
      }
    }
    // 时间窗口限制（基于 elapsedMinutes，即开局后经过的分钟数）
    if (ev.trigger_time_min > 0 || ev.trigger_time_max > 0) {
      const elapsed = state.elapsedMinutes || 0;
      if (ev.trigger_time_min > 0 && elapsed < ev.trigger_time_min) return false;
      if (ev.trigger_time_max > 0 && elapsed > ev.trigger_time_max) return false;
    }
    return true;
  });
}

function pickRandomEvent(events, state) {
  const candidates = filterEvents(events, state);
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// ==================== 开局事件 ====================

function pickStartupEvent(events, state) {
  // 筛选标记为 startup 的事件，且满足所有前置条件
  const eewReceived = state.eewReceived;  // true=接到预警, false=没接到, undefined=未知(两者皆可)
  const candidates = events.filter(ev => {
    if (!ev.startup) return false;
    // 预警状态匹配：事件标记了 eew_received 时必须与玩家状态一致
    if (ev.eew_received === true && eewReceived !== true) return false;
    if (ev.eew_received === false && eewReceived === true) return false;
    return filterEvents([ev], state).length > 0;
  });
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// ==================== 链式跳转 ====================

function getNextEvent(events, currentEvent, choiceIndex) {
  const choice = currentEvent.choices[choiceIndex];
  if (!choice || !choice.next_event) return null;
  return getEventById(choice.next_event);
}

// ==================== 疾病结算 ====================

/**
 * 每回合结算所有疾病
 * 遍历 state.diseases，查找 disease.json 中的定义并应用 effects_per_round
 * 若疾病 max_duration > 0，则递减剩余回合数，归零时自动治愈
 * @param {Object} state - 玩家完整状态
 * @returns {Array} 本回合疾病造成的效果摘要（用于日志显示）
 */
function tickDiseases(state) {
  if (!state.diseases || state.diseases.length === 0) return [];
  // 初始化疾病计时器（用于 max_duration 倒计时）
  if (!state.diseaseTimers) state.diseaseTimers = {};

  const stats = state.stats;
  const summary = [];
  // 复制一份遍历，避免在循环中修改原数组
  const currentDiseases = state.diseases.slice();

  for (const id of currentDiseases) {
    const def = getDiseaseById(id);
    if (!def) {
      console.warn('[事件引擎] 未找到疾病定义:', id);
      continue;
    }

    // 应用每回合效果到 stats
    const effects = def.effects_per_round || {};
    const applied = {};
    if (effects.health !== undefined) {
      stats.health = clamp(stats.health + effects.health, 0, 100);
      applied.health = effects.health;
    }
    if (effects.stamina !== undefined) {
      stats.stamina = clamp(stats.stamina + effects.stamina, 0, 100);
      applied.stamina = effects.stamina;
    }
    if (effects.panic !== undefined) {
      stats.panic = clamp(stats.panic + effects.panic, 0, 100);
      applied.panic = effects.panic;
    }
    if (effects.life !== undefined) {
      stats.life = clamp(stats.life + effects.life, 0, 100);
      applied.life = effects.life;
    }

    // 计时与自动治愈
    let cured = false;
    let remaining = null;
    if (def.max_duration && def.max_duration > 0) {
      // 首次感染时初始化剩余回合数
      if (state.diseaseTimers[id] === undefined) {
        state.diseaseTimers[id] = def.max_duration;
      }
      state.diseaseTimers[id] -= 1;
      remaining = state.diseaseTimers[id];
      if (state.diseaseTimers[id] <= 0) {
        // 剩余回合归零，自动治愈
        state.diseases = state.diseases.filter(d => d !== id);
        delete state.diseaseTimers[id];
        cured = true;
        remaining = 0;
      }
    }

    summary.push({
      id: def.id,
      name: def.name,
      effects: applied,
      cured: cured,
      remaining: remaining
    });
  }

  return summary;
}

// ==================== 回合推进 ====================

function advanceRound(state, completionTime) {
  completionTime = completionTime || 30;
  state.round++;
  state.elapsedMinutes = (state.elapsedMinutes || 0) + completionTime;

  // 根据开局时间 + 经过时间计算显示
  const startMin = (typeof state.startTime === 'number') ? state.startTime : 0;
  const totalMinutes = startMin + state.elapsedMinutes;
  const day = Math.floor(totalMinutes / (24 * 60)) + 1;
  const hh = String(Math.floor((totalMinutes % (24 * 60)) / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  state.nowTime = `第${day}天 ${hh}:${mm}`;

  // 清空本回合获得的成就列表（保留总成就 achievements）
  if (state.stats) state.stats.achievementsObtained = [];
  // 结算本回合所有疾病效果
  const diseaseSummary = tickDiseases(state);
  if (diseaseSummary.length > 0) {
    console.log('[事件引擎] 本回合疾病结算:', diseaseSummary);
  }
  console.log('[事件引擎] 回合 ' + state.round + ' | 时间 ' + state.nowTime + ' | 事件耗时 ' + completionTime + ' 分钟');
  return diseaseSummary;
}

// ==================== 建筑倒塌/伤亡判定 ====================

// 建筑结构数据缓存
let buildingStructureCache = null;

async function loadBuildingStructure() {
  if (buildingStructureCache) return buildingStructureCache;
  try {
    const resp = await fetch('start/building_structure.json');
    buildingStructureCache = await resp.json();
    return buildingStructureCache;
  } catch (e) {
    console.error('[事件引擎] 加载建筑结构数据失败:', e);
    buildingStructureCache = null;
    return null;
  }
}

// 通过结构 id 查找建筑结构数据
function getBuildingStructureData(bsData, structureId) {
  if (!bsData || !structureId) return null;
  for (const key of Object.keys(bsData)) {
    if (key === 'ids') continue;
    if (bsData[key].id === structureId) return bsData[key];
  }
  return null;
}

// 对 limbs 各部位造成伤害
// type: 'collapse' 倒塌(全身) | 'outdoor' 坠物(头/躯干) | 'minor' 轻微(随机部位)
function damageLimbs(state, baseDamage, type) {
  if (!state.limbs || baseDamage <= 0) return;
  const limbs = state.limbs;
  // 在基准伤害上叠加 ±50% 随机浮动
  const rand = () => Math.floor(baseDamage * (0.5 + Math.random()));

  if (type === 'collapse') {
    // 倒塌：全身多处伤害
    if (limbs.head) limbs.head.hp = clamp((limbs.head.hp || 0) - rand(), 0, 100);
    if (limbs.body) limbs.body.hp = clamp((limbs.body.hp || 0) - rand(), 0, 100);
    if (limbs.leftArm) {
      limbs.leftArm.hp = clamp((limbs.leftArm.hp || 0) - rand(), 0, 100);
      if (limbs.leftArm.hand) limbs.leftArm.hand.hp = clamp((limbs.leftArm.hand.hp || 0) - rand(), 0, 100);
    }
    if (limbs.rightArm) {
      limbs.rightArm.hp = clamp((limbs.rightArm.hp || 0) - rand(), 0, 100);
      if (limbs.rightArm.hand) limbs.rightArm.hand.hp = clamp((limbs.rightArm.hand.hp || 0) - rand(), 0, 100);
    }
    if (limbs.leftLeg) {
      limbs.leftLeg.hp = clamp((limbs.leftLeg.hp || 0) - rand(), 0, 100);
      if (limbs.leftLeg.foot) limbs.leftLeg.foot.hp = clamp((limbs.leftLeg.foot.hp || 0) - rand(), 0, 100);
    }
    if (limbs.rightLeg) {
      limbs.rightLeg.hp = clamp((limbs.rightLeg.hp || 0) - rand(), 0, 100);
      if (limbs.rightLeg.foot) limbs.rightLeg.foot.hp = clamp((limbs.rightLeg.foot.hp || 0) - rand(), 0, 100);
    }
  } else if (type === 'outdoor') {
    // 室外坠物：主要伤害头部，附带躯干
    if (limbs.head) limbs.head.hp = clamp((limbs.head.hp || 0) - baseDamage, 0, 100);
    if (limbs.body) limbs.body.hp = clamp((limbs.body.hp || 0) - Math.floor(baseDamage * 0.4), 0, 100);
  } else {
    // 轻微损伤：随机 1-2 个部位
    const parts = ['head', 'body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
    const hitCount = Math.random() < 0.5 ? 1 : 2;
    for (let i = 0; i < hitCount; i++) {
      const part = parts[Math.floor(Math.random() * parts.length)];
      if (limbs[part]) limbs[part].hp = clamp((limbs[part].hp || 0) - rand(), 0, 100);
    }
  }
}

// 室外场所坠物伤害判定（playerBuildingStructure === 0）
function checkOutdoorFallingObject(state, intensity) {
  // 烈度 < 6 度时室外基本无坠物风险
  if (intensity < 6) {
    return { collapsed: false, title: null, text: null, effects: null };
  }
  // 烈度越高，坠物概率越大：6度12%、7度24%、8度36%...封顶60%
  const fallChance = Math.min(0.6, (intensity - 5) * 0.12);
  if (Math.random() < fallChance) {
    const healthLoss = Math.floor(Math.random() * 10) + 2;  // 2-11
    const lifeLoss = Math.floor(Math.random() * 6) + 1;     // 1-6
    state.stats.health = clamp((state.stats.health || 0) - healthLoss, 0, 100);
    state.stats.life = clamp((state.stats.life || 0) - lifeLoss, 0, 100);
    // 坠物主要砸伤头部
    damageLimbs(state, Math.floor(healthLoss * 0.6), 'outdoor');
    return {
      collapsed: false,
      title: '坠物砸伤',
      text: '你在室外遭遇强烈震动，周围建筑的外墙饰面、玻璃及招牌纷纷坠落，你躲避不及被砸伤。',
      effects: { health: -healthLoss, life: -lifeLoss }
    };
  }
  return { collapsed: false, title: null, text: null, effects: null };
}

/**
 * 建筑倒塌/伤亡判定
 * 根据 state.playerBuildingStructure 与 state.earthquakeIntensity 判定建筑是否倒塌及伤亡
 * @param {object} state 游戏状态
 * @returns {Promise<object>} 倒塌事件描述 { collapsed, title, text, effects }
 */
async function checkBuildingCollapse(state) {
  const intensity = Math.floor(state.earthquakeIntensity || 0);
  const structureId = state.playerBuildingStructure || 0;

  // 室外场所（structureId === 0）：不检查倒塌，但检查坠物伤害
  if (structureId === 0) {
    return checkOutdoorFallingObject(state, intensity);
  }

  // 加载建筑结构数据
  const bsData = await loadBuildingStructure();
  const structure = getBuildingStructureData(bsData, structureId);
  if (!structure) {
    console.warn('[事件引擎] 未找到建筑结构数据, id=', structureId);
    return { collapsed: false, title: null, text: null, effects: null };
  }

  // 烈度索引限制在 0-11（对应 collapse/casualty 数组下标）
  const idx = Math.max(0, Math.min(11, intensity));
  const collapseChance = structure.collapse[idx] || 0;
  const casualtyRate = structure.casualty[idx] || 0;

  // 判定倒塌
  if (Math.random() < collapseChance) {
    // 建筑倒塌
    state.buildingCollapsed = true;

    // 计算伤亡：扣减 health 和 life（在伤亡率基础上叠加 ±20% 浮动）
    const healthLoss = Math.round(casualtyRate * 100 * (0.8 + Math.random() * 0.4));
    const lifeLoss = Math.round(casualtyRate * 100 * (0.8 + Math.random() * 0.4));
    state.stats.health = clamp((state.stats.health || 0) - healthLoss, 0, 100);
    state.stats.life = clamp((state.stats.life || 0) - lifeLoss, 0, 100);

    // 倒塌对 limbs 各部位造成严重伤害
    damageLimbs(state, Math.round(casualtyRate * 100), 'collapse');

    return {
      collapsed: true,
      title: '建筑倒塌',
      text: '你所在的' + structure.name + '在剧烈摇晃中轰然倒塌！承重结构瞬间失效，楼板与墙体砸落，你被掩埋在废墟之中。',
      effects: { health: -healthLoss, life: -lifeLoss }
    };
  }

  // 未倒塌但烈度较高（>=7），仍可能造成轻微损伤
  if (intensity >= 7) {
    const minorChance = 0.3 + (intensity - 7) * 0.1;  // 7度30%、8度40%...
    if (Math.random() < minorChance) {
      const minorHealthLoss = Math.floor(Math.random() * 8) + 3;  // 3-10
      const minorLifeLoss = Math.floor(Math.random() * 5) + 1;    // 1-5
      state.stats.health = clamp((state.stats.health || 0) - minorHealthLoss, 0, 100);
      state.stats.life = clamp((state.stats.life || 0) - minorLifeLoss, 0, 100);
      damageLimbs(state, Math.floor(minorHealthLoss / 2), 'minor');
      return {
        collapsed: false,
        title: '建筑受损',
        text: '剧烈的震动让' + structure.name + '出现了裂缝，部分墙体剥落、玻璃碎裂飞溅，你被碎片擦伤。建筑虽未倒塌，但已严重受损。',
        effects: { health: -minorHealthLoss, life: -minorLifeLoss }
      };
    }
  }

  // 未倒塌、无损伤
  return { collapsed: false, title: null, text: null, effects: null };
}

// 浏览器全局挂载
if (typeof window !== 'undefined') {
  window.EventEngine = {
    loadEvents,
    getEventById,
    loadDiseases,
    getDiseaseById,
    applyEffects,
    filterEvents,
    pickRandomEvent,
    pickStartupEvent,
    getNextEvent,
    advanceRound,
    tickDiseases,
    checkBuildingCollapse
  };
}