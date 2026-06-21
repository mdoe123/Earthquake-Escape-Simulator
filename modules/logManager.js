// LogManager.js - 日志管理模块
// 管理事件日志显示，提供统一的日志记录接口

class LogManager {
  constructor() {
    this.eventLogEl = document.getElementById('eventLog');
    
    // 效果中文映射
    this.EFFECT_CN_MAP = {
      stamina: '体力',
      panic: '恐慌',
      health: '健康',
      life: '生命',
      limb_head_hp: '头部',
      limb_body_hp: '躯干',
      limb_leftArm_hp: '左臂',
      limb_rightArm_hp: '右臂',
      limb_leftLeg_hp: '左腿',
      limb_rightLeg_hp: '右腿',
      limb_leftArm_hand_hp: '左手',
      limb_rightArm_hand_hp: '右手',
      limb_leftLeg_foot_hp: '左脚',
      limb_rightLeg_foot_hp: '右脚'
    };
  }

  // 添加基础日志
  appendLog(type, text) {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    entry.textContent = text;
    this.eventLogEl.appendChild(entry);
    this.eventLogEl.scrollTop = this.eventLogEl.scrollHeight;
  }

  // 添加带效果的日志
  appendLogWithEffects(text, effects) {
    const entry = document.createElement('div');
    entry.className = 'log-entry log-choice';
    entry.innerHTML = `<span class="log-arrow">▸</span> ${text}`;
    
    if (effects) {
      const tags = [];
      for (const [key, val] of Object.entries(effects)) {
        if (key === 'add_disease' || key === 'cure_disease' || key === 'obtain_achievement') continue;
        const sign = val > 0 ? '+' : '';
        const cls = val > 0 ? 'eff-pos' : (val < 0 ? 'eff-neg' : '');
        const label = this.EFFECT_CN_MAP[key] || key;
        tags.push(`<span class="eff-tag ${cls}">${label} ${sign}${val}</span>`);
      }
      if (tags.length > 0) {
        entry.innerHTML += ` <span class="eff-tags">${tags.join(' ')}</span>`;
      }
    }
    
    this.eventLogEl.appendChild(entry);
    this.eventLogEl.scrollTop = this.eventLogEl.scrollHeight;
  }

  // 记录系统日志
  logSystem(text) {
    this.appendLog('system', text);
  }

  // 记录事件日志
  logEvent(title, text, isAIEvent = false) {
    const prefix = isAIEvent ? '🤖 ' : '';
    this.appendLog('event', `${prefix}════ ${title} ════`);
    this.appendLog('event', text);
  }

  // 记录选择日志
  logChoice(text, effects) {
    this.appendLogWithEffects(text, effects);
  }

  // 记录回合日志
  logRound(round) {
    this.appendLog('round', `── 回合 ${round} ──`);
  }

  // 记录成就日志
  logAchievement(title, content) {
    if (content) {
      this.appendLog('achievement', `🏆 获得成就：「${title}」 — ${content}`);
    } else {
      this.appendLog('achievement', `🏆 获得成就：${title}`);
    }
  }

  // 记录死亡日志
  logDeath(text) {
    this.appendLog('death', text);
  }

  // 移除最后一条包含特定文本的日志
  removeLastLogIfContains(text) {
    const lastEntry = this.eventLogEl.lastElementChild;
    if (lastEntry && lastEntry.textContent.includes(text)) {
      lastEntry.remove();
    }
  }

  // 清空日志
  clearLog() {
    this.eventLogEl.innerHTML = '';
  }

  // 获取日志内容
  getLogContent() {
    return this.eventLogEl.innerHTML;
  }

  // 导出日志为文本
  exportLogAsText() {
    const entries = this.eventLogEl.querySelectorAll('.log-entry');
    let text = '';
    entries.forEach(entry => {
      text += entry.textContent + '\n';
    });
    return text;
  }

  // 添加自定义HTML日志
  appendLogHTML(type, html) {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    entry.innerHTML = html;
    this.eventLogEl.appendChild(entry);
    this.eventLogEl.scrollTop = this.eventLogEl.scrollHeight;
  }

  // 添加带样式的日志
  appendStyledLog(type, text, styles = {}) {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    entry.textContent = text;
    
    // 应用样式
    Object.keys(styles).forEach(key => {
      entry.style[key] = styles[key];
    });
    
    this.eventLogEl.appendChild(entry);
    this.eventLogEl.scrollTop = this.eventLogEl.scrollHeight;
  }

  // 添加可折叠的日志组
  appendCollapsibleLog(type, title, content) {
    const container = document.createElement('div');
    container.className = `log-entry log-${type} collapsible`;
    
    const header = document.createElement('div');
    header.className = 'collapsible-header';
    header.textContent = title;
    header.addEventListener('click', () => {
      contentDiv.classList.toggle('collapsed');
    });
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'collapsible-content';
    contentDiv.textContent = content;
    
    container.appendChild(header);
    container.appendChild(contentDiv);
    
    this.eventLogEl.appendChild(container);
    this.eventLogEl.scrollTop = this.eventLogEl.scrollHeight;
  }

  // 添加进度条日志
  appendProgressLog(type, text, progress, maxProgress) {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    
    const textSpan = document.createElement('span');
    textSpan.textContent = text;
    
    const progressBar = document.createElement('div');
    progressBar.className = 'progress-bar';
    
    const progressFill = document.createElement('div');
    progressFill.className = 'progress-fill';
    progressFill.style.width = `${(progress / maxProgress) * 100}%`;
    
    progressBar.appendChild(progressFill);
    
    entry.appendChild(textSpan);
    entry.appendChild(progressBar);
    
    this.eventLogEl.appendChild(entry);
    this.eventLogEl.scrollTop = this.eventLogEl.scrollHeight;
  }
}

// 导出单例实例
window.LogManager = LogManager;