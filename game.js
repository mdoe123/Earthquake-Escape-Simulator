// ==================== 游戏状态（与服务端同步） ====================

let gameState = null;
let saveInfo = null;
let playStartTime = Date.now();
let playtimeInterval = null;
let allEvents = [];
let currentEvent = null;

// ==================== DOM元素 ====================

const bodyModal = document.getElementById('bodyModal');
const saveInfoModal = document.getElementById('saveInfoModal');
const statusBar = document.getElementById('statusBar');
const eventLogEl = document.getElementById('eventLog');
const actionButtonsEl = document.getElementById('actionButtons');
const endingOverlay = document.getElementById('endingOverlay');

// ==================== 服务端交互 ====================

async function loadGameState() {
  const token = localStorage.getItem('token');
  try {
    const response = await fetch('/api/game/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: '{}'
    });
    const data = await response.json();
    if (data.success) {
      gameState = data.state;
      if (typeof initGame === 'function') gameState = initGame(gameState);
      window.gameState = gameState;
    }
  } catch (e) { console.error('[游戏] 加载状态失败:', e); }

  if (!gameState) {
    const randStartMin = Math.floor(Math.random() * 1440);
    const hh = String(Math.floor(randStartMin / 60)).padStart(2, '0');
    const mm = String(randStartMin % 60).padStart(2, '0');
    gameState = {
      round: 1, nowTime: `第1天 ${hh}:${mm}`, eventHistory: [],
      startTime: randStartMin, elapsedMinutes: 0,
      stats: { stamina: 100, panic: 0, health: 100, life: 100, achievementsObtained: [], achievements: [] },
      diseases: [],
      limbs: {
        head: { hp: 100, status: 0 }, body: { hp: 100, status: 0 },
        leftArm: { hp: 100, hand: { hp: 100, status: 0 } },
        rightArm: { hp: 100, hand: { hp: 100, status: 0 } },
        leftLeg: { hp: 100, foot: { hp: 100, status: 0 } },
        rightLeg: { hp: 100, foot: { hp: 100, status: 0 } }
      },
      magnitude: 0, depth: 0, distance: 0, fault: '', earthquakeIntensity: 0, isCompleted: false
    };
  }
}

async function loadSaveInfo() {
  const token = localStorage.getItem('token');
  try {
    const resp = await fetch('/api/game/save-info', { method: 'GET', headers: { 'Authorization': 'Bearer ' + token } });
    const data = await resp.json();
    if (data.hasSave) saveInfo = data;
  } catch (e) {}
}

async function saveGameState() {
  const token = localStorage.getItem('token');
  try {
    await fetch('/api/game/update', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ state: gameState })
    });
  } catch (e) {}
}

async function persistSave() {
  const token = localStorage.getItem('token');
  try {
    await fetch('/api/game/save', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ state: gameState })
    });
    await loadSaveInfo();
  } catch (e) {}
}

// ==================== 事件日志 ====================

const EFFECT_CN_MAP = {
  stamina: '体力', panic: '恐慌', health: '健康', life: '生命',
  limb_head_hp: '头部', limb_body_hp: '躯干',
  limb_leftArm_hp: '左臂', limb_rightArm_hp: '右臂',
  limb_leftLeg_hp: '左腿', limb_rightLeg_hp: '右腿',
  limb_leftArm_hand_hp: '左手', limb_rightArm_hand_hp: '右手',
  limb_leftLeg_foot_hp: '左脚', limb_rightLeg_foot_hp: '右脚',
};

function appendLog(type, text) {
  const entry = document.createElement('div');
  entry.className = 'log-entry log-' + type;
  entry.textContent = text;
  eventLogEl.appendChild(entry);
  eventLogEl.scrollTop = eventLogEl.scrollHeight;
}

function appendLogWithEffects(text, effects) {
  const entry = document.createElement('div');
  entry.className = 'log-entry log-choice';
  entry.innerHTML = '<span class="log-arrow">▸</span> ' + text;
  if (effects) {
    const tags = [];
    for (const [key, val] of Object.entries(effects)) {
      if (key === 'add_disease' || key === 'cure_disease' || key === 'obtain_achievement') continue;
      const sign = val > 0 ? '+' : '';
      const cls = val > 0 ? 'eff-pos' : (val < 0 ? 'eff-neg' : '');
      const label = EFFECT_CN_MAP[key] || key;
      tags.push(`<span class="eff-tag ${cls}">${label} ${sign}${val}</span>`);
    }
    if (tags.length > 0) {
      entry.innerHTML += ' <span class="eff-tags">' + tags.join(' ') + '</span>';
    }
  }
  eventLogEl.appendChild(entry);
  eventLogEl.scrollTop = eventLogEl.scrollHeight;
}

// ==================== UI更新 ====================

function updateUI() {
  document.getElementById('round').textContent = gameState.round;
  document.getElementById('time').textContent = gameState.nowTime;
  document.getElementById('life-num').textContent = gameState.stats.life;
  document.getElementById('stamina-num').textContent = gameState.stats.stamina;
  document.getElementById('panic-num').textContent = gameState.stats.panic;
  document.getElementById('health-num').textContent = gameState.stats.health;
}

function updateLimbModal() {
  const limbs = gameState.limbs;
  document.getElementById('head-bar').style.width = limbs.head.hp + '%';
  document.getElementById('head-val').textContent = limbs.head.hp;
  document.getElementById('body-bar').style.width = limbs.body.hp + '%';
  document.getElementById('body-val').textContent = limbs.body.hp;
  document.getElementById('leftHand-bar').style.width = limbs.leftArm.hand.hp + '%';
  document.getElementById('leftHand-val').textContent = limbs.leftArm.hand.hp;
  document.getElementById('rightHand-bar').style.width = limbs.rightArm.hand.hp + '%';
  document.getElementById('rightHand-val').textContent = limbs.rightArm.hand.hp;
  document.getElementById('leftFoot-bar').style.width = limbs.leftLeg.foot.hp + '%';
  document.getElementById('leftFoot-val').textContent = limbs.leftLeg.foot.hp;
  document.getElementById('rightFoot-bar').style.width = limbs.rightLeg.foot.hp + '%';
  document.getElementById('rightFoot-val').textContent = limbs.rightLeg.foot.hp;
}

function formatPlaytime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}小时${m}分${s}秒`;
  return `${m}分${s}秒`;
}

function updateSaveInfoModal() {
  document.getElementById('saveInfoUsername').textContent = saveInfo?.username || localStorage.getItem('username') || '-';
  document.getElementById('saveInfoCreated').textContent = saveInfo?.createdAt || '-';
  document.getElementById('saveInfoRound').textContent = saveInfo?.round || gameState?.round || '-';
  document.getElementById('saveInfoPlaytime').textContent = formatPlaytime(Date.now() - playStartTime);

  // 地震参数
  document.getElementById('saveInfoMag').textContent = gameState?.magnitude ? 'M ' + gameState.magnitude : '-';
  document.getElementById('saveInfoIntensity').textContent = gameState?.earthquakeIntensity ? gameState.earthquakeIntensity + ' 度' : '-';
  document.getElementById('saveInfoDepth').textContent = gameState?.depth ? gameState.depth + ' km' : '-';
  document.getElementById('saveInfoDist').textContent = gameState?.distance ? gameState.distance + ' km' : '-';
  document.getElementById('saveInfoDuration').textContent = gameState?.earthquakeDuration ? gameState.earthquakeDuration + ' s' : '-';
  document.getElementById('saveInfoVs30').textContent = gameState?.vs30 ? gameState.vs30 + ' m/s' : '-';
}

// ==================== 弹窗控制 ====================

function openBodyModal() { updateLimbModal(); bodyModal.classList.add('active'); }
function closeBodyModal() { bodyModal.classList.remove('active'); }

async function openSaveInfoModal() {
  await persistSave();
  await loadSaveInfo();
  updateSaveInfoModal();
  saveInfoModal.classList.add('active');
  if (playtimeInterval) clearInterval(playtimeInterval);
  playtimeInterval = setInterval(() => {
    if (saveInfoModal.classList.contains('active')) updateSaveInfoModal();
    else { clearInterval(playtimeInterval); playtimeInterval = null; }
  }, 1000);
}
function closeSaveInfoModal() {
  saveInfoModal.classList.remove('active');
  if (playtimeInterval) { clearInterval(playtimeInterval); playtimeInterval = null; }
}
async function returnToMenu() { await persistSave(); closeSaveInfoModal(); window.location.href = 'index.html'; }

// ==================== 结束页面 ====================

function calculateScore(state) {
  const s = state.stats;
  const dead = s.life <= 0;
  const round = state.round || 1;
  const intensity = state.earthquakeIntensity || 0;

  if (dead) {
    if (round >= 30 && intensity >= 8) return 'C';
    if (round >= 10) return 'C';
    if (round >= 3) return 'D';
    return 'D';
  }
  if (s.life >= 80 && s.panic <= 20 && round >= 20) return 'S';
  if (s.life >= 50 && s.panic <= 40) return 'A';
  if (s.health >= 40) return 'B';
  return 'C';
}

function getScoreLabel(score) {
  const map = { S: '完美存活', A: '优秀', B: '良好', C: '勉强存活', D: '不幸遇难' };
  return map[score] || '';
}

function getScoreColor(score) {
  const map = { S: '#ffd700', A: '#4caf50', B: '#2196f3', C: '#ff9800', D: '#f44336' };
  return map[score] || '#fff';
}

function generateNarrative(state, alive) {
  const intensity = state.earthquakeIntensity || 0;
  const round = state.round || 1;
  const days = Math.floor((state.elapsedMinutes || 0) / (24 * 60)) + 1;
  const mag = state.magnitude || 0;
  const distance = state.distance || 0;

  if (alive) {
    return `你在 M${mag} 级地震中存活了 ${days} 天，经历了 ${round} 次生死抉择。烈度 ${intensity} 度的震动和 ${distance} 公里的震中距离没有击垮你。虽然伤痕累累，但你活下来了。`;
  }
  return `${days} 天后，你的生命在废墟中画上了句号。你经历了 ${round} 次抉择，在 M${mag} 级地震中坚持了 ${days} 天。每一个选择，都曾让希望延续了更久。`;
}

function showEndingPage(alive) {
  const score = calculateScore(gameState);
  const s = gameState.stats;

  // 标题
  const titleEl = document.getElementById('endingTitle');
  titleEl.textContent = alive ? '生存报告' : '游戏结束';
  titleEl.style.color = alive ? '#4caf50' : '#f44336';

  // 评分
  const scoreEl = document.getElementById('endingScore');
  scoreEl.textContent = score;
  scoreEl.style.color = getScoreColor(score);
  scoreEl.title = getScoreLabel(score);

  // 叙事
  document.getElementById('endingNarrative').textContent = generateNarrative(gameState, alive);

  // 地震参数
  document.getElementById('endingParams').innerHTML = `
    <div class="ending-param"><span class="ep-label">震级</span><span class="ep-value">M ${gameState.magnitude || '-'}</span></div>
    <div class="ending-param"><span class="ep-label">烈度</span><span class="ep-value">${gameState.earthquakeIntensity || '-'} 度</span></div>
    <div class="ending-param"><span class="ep-label">深度</span><span class="ep-value">${gameState.depth || '-'} km</span></div>
    <div class="ending-param"><span class="ep-label">震中距</span><span class="ep-value">${gameState.distance || '-'} km</span></div>
    <div class="ending-param"><span class="ep-label">持时</span><span class="ep-value">${gameState.earthquakeDuration || '-'} s</span></div>
  `;

  // 最终状态
  document.getElementById('endingStats').innerHTML = `
    <div class="ending-stat"><span class="es-label">回合</span><span class="es-value">${gameState.round}</span></div>
    <div class="ending-stat"><span class="es-label">存活时间</span><span class="es-value">${gameState.nowTime}</span></div>
    <div class="ending-stat"><span class="es-label">体力</span><span class="es-value">${s.stamina}</span></div>
    <div class="ending-stat"><span class="es-label">恐慌</span><span class="es-value">${s.panic}</span></div>
    <div class="ending-stat"><span class="es-label">健康</span><span class="es-value">${s.health}</span></div>
    <div class="ending-stat"><span class="es-label">游玩时长</span><span class="es-value">${formatPlaytime(Date.now() - playStartTime)}</span></div>
  `;

  // 成就
  const achievements = s.achievements || [];
  const achSection = document.getElementById('endingAchievementsSection');
  const achContainer = document.getElementById('endingAchievements');
  if (achievements.length > 0) {
    achSection.style.display = 'block';
    let html = '';
    for (const aid of achievements) {
      const ach = AchievementEngine.getAchievementById(aid);
      if (ach) {
        html += '<div class="ending-achievement">🏆 <strong>' + ach.标题 + '</strong> — ' + ach.内容 + '</div>';
      }
    }
    achContainer.innerHTML = html;
  } else {
    achSection.style.display = 'none';
  }

  // 事件回顾
  const history = gameState.eventHistory || [];
  let timelineHtml = '';
  if (history.length > 0) {
    const eventMap = {};
    for (const e of allEvents) eventMap[e.id] = e;
    for (let i = 0; i < history.length; i++) {
      const ev = eventMap[history[i]];
      if (ev) {
        timelineHtml += '<div class="ending-timeline-item"><span class="eti-id">#' + ev.id + '</span> ' + ev.title + '</div>';
      }
    }
  }
  document.getElementById('endingTimeline').innerHTML = timelineHtml || '<div class="ending-empty">暂无记录</div>';

  // 显示
  endingOverlay.classList.add('active');
  // 滚动到顶部
  endingOverlay.scrollTop = 0;
}

function hideEndingPage() {
  endingOverlay.classList.remove('active');
}

// ==================== 事件引擎 ====================

let aiGeneratedEvent = null; // 保存 AI 生成的事件，用于撤回/重试

function renderEvent(ev) {
  if (!ev) {
    // 没有更多事件 → 显示结束页面（存活结局）
    appendLog('system', '四周安静了下来。你环顾四周，确认自己已经安全了……');
    actionButtonsEl.innerHTML = '';
    gameState.isCompleted = true;
    persistSave().then(() => showEndingPage(true));
    return;
  }

  currentEvent = ev;
  // 记录事件出现时间（供成就速度检查：黄金12秒）
  if (gameState) gameState.currentEventRenderTime = Date.now();
  // 判断是否为 AI 生成的事件
  const isAIEvent = ev.id >= 20000;

  appendLog('event', (isAIEvent ? '🤖 ' : '') + '════ ' + ev.title + ' ════');
  appendLog('event', ev.text);

  // 渲染选项按钮
  let html = '';
  const choices = ev.choices || [];
  for (let i = 0; i < choices.length; i++) {
    html += `<button class="btn action-btn" data-choice="${i}">${choices[i].text}</button>`;
  }
  // AI 事件额外按钮
  if (isAIEvent) {
    html += '<div class="ai-actions">';
    html += '<button class="btn ai-action-btn retry-btn" id="actionAIRetry">🔄 重试</button>';
    html += '<button class="btn ai-action-btn undo-btn" id="actionAIUndo">↩ 撤回</button>';
    html += '</div>';
  }
  actionButtonsEl.innerHTML = html;

  document.querySelectorAll('.action-btn[data-choice]').forEach(btn => {
    btn.addEventListener('click', () => handleChoice(parseInt(btn.getAttribute('data-choice'))));
  });
  if (isAIEvent) {
    document.getElementById('actionAIRetry').addEventListener('click', () => retryAIEvent());
    document.getElementById('actionAIUndo').addEventListener('click', () => undoAIEvent());
  }
}

async function requestAIEvent() {
  appendLog('system', '🤖 AI 正在分析当前局势，为你生成专属事件...');
  actionButtonsEl.innerHTML = '<div class="ai-loading"><span class="ai-spinner"></span> AI 思考中，请稍候...</div>';

  const token = localStorage.getItem('token');
  try {
    const resp = await fetch('/api/game/ai-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ state: gameState })
    });
    const data = await resp.json();

    if (data.success && data.event) {
      aiGeneratedEvent = data.event;
      const loadingEntry = eventLogEl.lastElementChild;
      if (loadingEntry && loadingEntry.textContent.includes('AI 正在分析')) {
        loadingEntry.remove();
      }
      appendLog('system', '🤖 AI 已为你生成以下事件：');
      renderEvent(aiGeneratedEvent);
    } else {
      const loadingEntry = eventLogEl.lastElementChild;
      if (loadingEntry && loadingEntry.textContent.includes('AI 正在分析')) {
        loadingEntry.remove();
      }
      appendLog('system', '❌ AI 生成失败: ' + (data.error || '未知错误'));
      actionButtonsEl.innerHTML = `
        <button class="btn action-btn ai-btn" id="actionAIRetry2">🔄 重试</button>
        <button class="btn action-btn" id="actionContinue2">继 续</button>
      `;
      document.getElementById('actionAIRetry2').addEventListener('click', () => requestAIEvent());
      document.getElementById('actionContinue2').addEventListener('click', () => advanceToNextEvent());
    }
  } catch (e) {
    appendLog('system', '❌ 网络错误: ' + e.message);
    actionButtonsEl.innerHTML = `
      <button class="btn action-btn ai-btn" id="actionAIRetry2">🔄 重试</button>
      <button class="btn action-btn" id="actionContinue2">继 续</button>
    `;
    document.getElementById('actionAIRetry2').addEventListener('click', () => requestAIEvent());
    document.getElementById('actionContinue2').addEventListener('click', () => advanceToNextEvent());
  }
}

function retryAIEvent() {
  appendLog('system', '🔄 重新请求 AI 生成...');
  actionButtonsEl.innerHTML = '<div class="ai-loading"><span class="ai-spinner"></span> AI 重新思考中...</div>';
  aiGeneratedEvent = null;
  currentEvent = null;
  requestAIEvent();
}

function undoAIEvent() {
  appendLog('system', '↩ 已撤回 AI 生成的事件');
  aiGeneratedEvent = null;
  currentEvent = null;
  renderEvent(null);
}

async function handleChoice(choiceIndex) {
  if (!currentEvent) return;
  const choice = currentEvent.choices[choiceIndex];

  // 记录事件
  if (!gameState.eventHistory.includes(currentEvent.id)) {
    gameState.eventHistory.push(currentEvent.id);
  }
  // 记录最后一次选择（供 AI prompt 使用）
  gameState.lastChoiceIndex = choiceIndex;
  gameState.lastChoiceText = choice.text;

  // 记录选择
  appendLogWithEffects(choice.text, choice.effects);

  // 应用效果
  if (choice.effects) {
    EventEngine.applyEffects(gameState, choice.effects);
  }

  // 记录选择时间和安全性（供成就速度检查：黄金12秒需要12秒内做出正确避险）
  gameState.lastChoiceTime = Date.now();
  gameState._lastChoiceSafe = !choice.effects || choice.effects.life === undefined || choice.effects.life >= 0;

  updateUI();

  // 检查成就条件，新获得的成就显示在日志中
  const newAchievements = AchievementEngine.checkAchievements(gameState);
  if (newAchievements.length > 0) {
    for (const aid of newAchievements) {
      const ach = AchievementEngine.getAchievementById(aid);
      if (ach) {
        appendLog('achievement', '🏆 获得成就：「' + ach.标题 + '」 — ' + ach.内容);
      } else {
        appendLog('achievement', '🏆 获得成就 #' + aid);
      }
    }
  }

  await saveGameState();

  // 检查死亡
  if (gameState.stats.life <= 0) {
    appendLog('death', '你的生命值降到了零，在废墟之中，意识逐渐模糊……');
    await saveGameState();
    gameState.isCompleted = true;
    await persistSave();
    showEndingPage(false);
    return;
  }

  // 链式跳转
  if (choice.next_event) {
    const nextEvent = EventEngine.getEventById(choice.next_event);
    if (nextEvent) { renderEvent(nextEvent); return; }
  }

  // 无跳转 → 等待继续
  renderEvent(null);
}

async function advanceToNextEvent() {
  const completionTime = (currentEvent && currentEvent.completion_time) || 30;
  EventEngine.advanceRound(gameState, completionTime);
  appendLog('round', '── 回合 ' + gameState.round + ' ──');
  updateUI();
  await saveGameState();

  if (gameState.round % 3 === 0) await persistSave();

  const nextEvent = EventEngine.pickRandomEvent(allEvents, gameState);
  renderEvent(nextEvent);
}

// ==================== EEW → 事件联动 ====================

// 预警决策 → 事件 1001 效果映射（避免"躲两次桌子"）
const EEW_EVENT_MAP = {
  eew_desk: {
    name: '蹲桌下护头', choice: 0,
    effects: { stamina: -3, panic: 5, limb_head_hp: -2 },
    next_event: 1002
  },
  eew_corner: {
    name: '冲角落蹲下', choice: 1,
    effects: { stamina: -8, panic: 8, limb_body_hp: -5 },
    next_event: 1002
  }
};

function handleEEWBridge(decisions) {
  // 查找是否有匹配的 EEW 决策
  for (const did of decisions) {
    const mapping = EEW_EVENT_MAP[did];
    if (mapping) {
      appendLog('system', '预警期间已「' + mapping.name + '」，效果自动生效');
      appendLogWithEffects(mapping.name + '（预警期间已执行）', mapping.effects);
      EventEngine.applyEffects(gameState, mapping.effects);
      updateUI();
      saveGameState();

      // 跳转到事件 1002，跳过 1001
      const nextEvent = EventEngine.getEventById(mapping.next_event);
      if (nextEvent) { renderEvent(nextEvent); return true; }
    }
  }
  return false; // 没有匹配，正常走事件 1001
}

// ==================== 初始化 ====================

document.addEventListener('DOMContentLoaded', async () => {
  await loadGameState();
  await loadSaveInfo();
  allEvents = await EventEngine.loadEvents();
  await AchievementEngine.loadAchievements();
  updateUI();

  // 绑定弹窗
  document.getElementById('lifeBlock').addEventListener('click', openBodyModal);
  document.getElementById('closeBodyModal').addEventListener('click', closeBodyModal);
  statusBar.addEventListener('click', openSaveInfoModal);
  document.getElementById('closeSaveInfoModal').addEventListener('click', closeSaveInfoModal);
  document.getElementById('returnMenuFromSaveInfo').addEventListener('click', returnToMenu);
  bodyModal.addEventListener('click', (e) => { if (e.target === bodyModal) closeBodyModal(); });
  saveInfoModal.addEventListener('click', (e) => { if (e.target === saveInfoModal) closeSaveInfoModal(); });
  window.addEventListener('beforeunload', () => { persistSave(); });

  // 结束页面按钮
  document.getElementById('endingRestart').addEventListener('click', async () => {
    await persistSave();
    // 清除存档标记，重新开始
    gameState = null;
    window.location.reload();
  });
  document.getElementById('endingMenu').addEventListener('click', async () => {
    await persistSave();
    window.location.href = 'index.html';
  });

  // 开局
  if (gameState.eventHistory && gameState.eventHistory.length === 0) {
    await EEW.loadEEWDecisions();
    if (gameState.pWaveTime > gameState.warningDelay) {
      // 有预警时间 → 接到预警
      gameState.eewReceived = true;
      EEW.startEEWPhase(gameState, (decisions) => {
        appendLog('system', '地震预警结束，破坏性 S 波已到达');
        // 记录预警决策数量（供成就检查：完美处理需要4种不同预警决策）
        gameState.eewDecisionsCount = (decisions || []).length;
        if (!handleEEWBridge(decisions || [])) {
          startMainEventFlow();
        }
      });
    } else {
      // 盲区/预警来不及 → 没接到预警
      gameState.eewReceived = false;
      gameState.eewDecisionsCount = 0;
      startMainEventFlow();
    }
  } else {
    await advanceToNextEvent();
  }

// ==================== 开局 ====================

async function startMainEventFlow() {
  // 建筑倒塌/伤亡判定（S波到达时触发）
  const collapseResult = await EventEngine.checkBuildingCollapse(gameState);
  if (collapseResult && collapseResult.title) {
    appendLog('event', '════ ' + collapseResult.title + ' ════');
    appendLog('event', collapseResult.text);
    if (collapseResult.effects) {
      appendLogWithEffects('结构损伤', collapseResult.effects);
    }
    updateUI();
    await saveGameState();
  }

  // 先尝试匹配开局事件
  const startupEvent = EventEngine.pickStartupEvent(allEvents, gameState);
  if (startupEvent) {
    console.log('[开局] 匹配到开局事件:', startupEvent.id, startupEvent.title);
    appendLog('system', '── ' + startupEvent.title + ' ──');
    renderEvent(startupEvent);
    return;
  }
  // 没有匹配的开局事件，走默认 1001
  const firstEvent = EventEngine.getEventById(1001);
  renderEvent(firstEvent);
}
});