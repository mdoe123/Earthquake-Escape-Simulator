/**
 * eew.js - 地震预警引擎
 * 实时倒计时、颜色闪烁、决策处理
 * 独立于主事件系统，在游戏开始前运行
 */

// ==================== 烈度颜色映射 ====================

const INTENSITY_COLORS = [
  { max: 3,  color: '#2e7d32', name: 'green'  },   // I-III
  { max: 5,  color: '#f9a825', name: 'yellow' },   // IV-V
  { max: 7,  color: '#e65100', name: 'orange' },   // VI-VII
  { max: 9,  color: '#c62828', name: 'red'    },   // VIII-IX
  { max: 12, color: '#6a1b9a', name: 'purple' },   // X-XII
];

function getIntensityColor(intensity) {
  for (const level of INTENSITY_COLORS) {
    if (intensity <= level.max) return level.color;
  }
  return '#6a1b9a';
}

// ==================== EEW 引擎 ====================

let eewDecisions = [];
let eewPhase = null;       // { countdown, pWaveTime, sWaveTime, warningDelay, intensity, decisionsTaken }
let eewTimer = null;
let flashTimer = null;
let eewOnComplete = null;  // 回调：预警结束后调用

async function loadEEWDecisions() {
  if (eewDecisions.length > 0) return eewDecisions;
  try {
    const resp = await fetch('start/eew.json');
    const data = await resp.json();
    eewDecisions = data.decisions || [];
    console.log('[EEW] 加载了 ' + eewDecisions.length + ' 条预警决策');
    return eewDecisions;
  } catch (e) {
    console.error('[EEW] 加载失败:', e);
    return [];
  }
}

function getAvailableDecisions(isIndoor) {
  const condition = isIndoor ? 'indoor' : 'outdoor';
  return eewDecisions.filter(d => {
    // 条件匹配
    if (d.condition !== 'any' && d.condition !== condition) return false;
    // once 已用过
    if (d.once && eewPhase && eewPhase.decisionsTaken.includes(d.id)) return false;
    // 时间不够
    if (eewPhase && d.time_cost > eewPhase.countdown) return false;
    return true;
  });
}

function startEEWPhase(state, onComplete) {
  const { pWaveTime, sWaveTime, warningDelay, earthquakeIntensity } = state;

  // 盲区判断：预警在 P 波之后到达
  if (pWaveTime < warningDelay) {
    console.log('[EEW] 预警盲区！P波已到达，跳过预警');
    if (onComplete) onComplete();
    return;
  }

  const countdown = Math.max(0, Math.round(sWaveTime - warningDelay));

  eewPhase = {
    countdown: countdown,
    pWaveTime: pWaveTime,
    sWaveTime: sWaveTime,
    warningDelay: warningDelay,
    intensity: earthquakeIntensity || 1,
    decisionsTaken: [],
    pWaveReached: false
  };

  eewOnComplete = onComplete;

  console.log('[EEW] 预警启动 | 倒计时:', countdown, 's | P波:', pWaveTime, 's | S波:', sWaveTime, 's');

  // 启动倒计时
  startCountdown();
  // 启动颜色闪烁
  startFlash();
  // 渲染决策按钮
  renderEEWUI();
}

function startCountdown() {
  if (eewTimer) clearInterval(eewTimer);

  eewTimer = setInterval(() => {
    eewPhase.countdown--;

    // P波到达检测
    if (!eewPhase.pWaveReached && eewPhase.countdown <= (eewPhase.sWaveTime - eewPhase.pWaveTime)) {
      eewPhase.pWaveReached = true;
      onPWaveArrival();
    }

    updateCountdownUI();

    if (eewPhase.countdown <= 0) {
      endEEWPhase();
    }
  }, 1000);
}

function startFlash() {
  const color = getIntensityColor(eewPhase.intensity);
  let flashOn = false;
  const overlay = document.getElementById('eew-overlay');

  if (flashTimer) clearInterval(flashTimer);
  flashTimer = setInterval(() => {
    flashOn = !flashOn;
    if (overlay) overlay.style.backgroundColor = flashOn ? color : '#000';
  }, 500);
}

function onPWaveArrival() {
  console.log('[EEW] P波到达！有感但非破坏性');
  const el = document.getElementById('eew-pwave-alert');
  if (el) {
    el.textContent = '⚠ P波到达 — 有感震动';
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3000);
  }
}

function updateCountdownUI() {
  const el = document.getElementById('eew-countdown');
  if (el) {
    el.textContent = eewPhase.countdown;
    // 颜色变化
    if (eewPhase.countdown <= 3) {
      el.style.color = '#f44336';
    } else if (eewPhase.countdown <= 5) {
      el.style.color = '#ff9800';
    } else {
      el.style.color = '#fff';
    }
  }
}

function renderEEWUI() {
  // 显示 EEW 界面
  const eewOverlay = document.getElementById('eew-overlay');
  if (eewOverlay) eewOverlay.classList.add('active');

  // 初始倒计时
  updateCountdownUI();
  document.getElementById('eew-countdown').textContent = eewPhase.countdown;

  // 渲染决策按钮
  renderDecisionButtons();
}

function renderDecisionButtons() {
  const container = document.getElementById('eew-decisions');
  if (!container) return;

  const isIndoor = true; // 默认室内（后续可从 playerLocation 判断）
  const available = getAvailableDecisions(isIndoor);

  let html = '';
  available.forEach(d => {
    html += `<button class="btn action-btn" data-id="${d.id}" onclick="EEW.takeDecision('${d.id}')">
      ${d.text}
      <span class="eew-decision-cost">${d.time_cost}s</span>
    </button>`;
  });

  if (available.length === 0) {
    html = '<p class="eew-no-decision">暂无可用行动，等待S波到达...</p>';
  }

  container.innerHTML = html;
}

function takeDecision(decisionId) {
  if (!eewPhase) return;

  const decision = eewDecisions.find(d => d.id === decisionId);
  if (!decision) return;

  // 检查时间
  if (decision.time_cost > eewPhase.countdown) return;

  console.log('[EEW] 决策:', decision.text, '耗时:', decision.time_cost, 's');

  // 应用效果
  if (decision.effects && window.gameState) {
    EventEngine.applyEffects(window.gameState, decision.effects);
  }

  // 扣除时间
  eewPhase.countdown -= decision.time_cost;
  eewPhase.decisionsTaken.push(decisionId);

  // 显示决策记录
  addDecisionLog(decision.text);

  // 刷新 UI
  updateCountdownUI();
  renderDecisionButtons();

  // 同步状态到服务器
  if (window.gameMain) {
    window.gameMain.gameUI.updateStatusBar(window.gameState);
    window.gameMain.gameAPI.saveGameState(window.gameState);
  }

  // 倒计时结束
  if (eewPhase.countdown <= 0) {
    endEEWPhase();
  }
}

function addDecisionLog(text) {
  const log = document.getElementById('eew-log');
  if (!log) return;
  const entry = document.createElement('div');
  entry.className = 'eew-log-entry';
  entry.textContent = '✓ ' + text;
  log.appendChild(entry);
  log.scrollTop = log.scrollHeight;
}

function endEEWPhase() {
  console.log('[EEW] S波到达！预警结束');

  // 停止定时器
  if (eewTimer) { clearInterval(eewTimer); eewTimer = null; }
  if (flashTimer) { clearInterval(flashTimer); flashTimer = null; }

  // 恢复背景
  const overlay = document.getElementById('eew-overlay');
  if (overlay) {
    overlay.style.backgroundColor = '#000';
    overlay.classList.remove('active');
  }

  // 显示 S波到达提示
  const sWaveAlert = document.getElementById('eew-swave-alert');
  if (sWaveAlert) {
    sWaveAlert.classList.add('show');
    setTimeout(() => sWaveAlert.classList.remove('show'), 4000);
  }

  const decisions = eewPhase ? [...eewPhase.decisionsTaken] : [];
  eewPhase = null;

  // 回调：进入主事件系统
  if (eewOnComplete) {
    const cb = eewOnComplete;
    eewOnComplete = null;
    setTimeout(() => cb(decisions), 1500);
  }
}

// 导出
if (typeof window !== 'undefined') {
  window.EEW = {
    loadEEWDecisions,
    startEEWPhase,
    takeDecision,
    getIntensityColor,
    getAvailableDecisions
  };
}