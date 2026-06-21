// GameUI.js - UI渲染模块
// 负责UI更新和DOM操作，提供声明式的UI更新接口

class GameUI {
  constructor() {
    this.elements = this._initializeElements();
    this.playStartTime = Date.now();
    this.playtimeInterval = null;
  }

  _initializeElements() {
    return {
      // 状态栏
      round: document.getElementById('round'),
      time: document.getElementById('time'),
      lifeNum: document.getElementById('life-num'),
      staminaNum: document.getElementById('stamina-num'),
      panicNum: document.getElementById('panic-num'),
      healthNum: document.getElementById('health-num'),
      
      // 肢体模态框
      headBar: document.getElementById('head-bar'),
      headVal: document.getElementById('head-val'),
      bodyBar: document.getElementById('body-bar'),
      bodyVal: document.getElementById('body-val'),
      leftHandBar: document.getElementById('leftHand-bar'),
      leftHandVal: document.getElementById('leftHand-val'),
      rightHandBar: document.getElementById('rightHand-bar'),
      rightHandVal: document.getElementById('rightHand-val'),
      leftFootBar: document.getElementById('leftFoot-bar'),
      leftFootVal: document.getElementById('leftFoot-val'),
      rightFootBar: document.getElementById('rightFoot-bar'),
      rightFootVal: document.getElementById('rightFoot-val'),
      
      // 存档信息模态框
      saveInfoUsername: document.getElementById('saveInfoUsername'),
      saveInfoCreated: document.getElementById('saveInfoCreated'),
      saveInfoRound: document.getElementById('saveInfoRound'),
      saveInfoPlaytime: document.getElementById('saveInfoPlaytime'),
      saveInfoMag: document.getElementById('saveInfoMag'),
      saveInfoIntensity: document.getElementById('saveInfoIntensity'),
      saveInfoDepth: document.getElementById('saveInfoDepth'),
      saveInfoDist: document.getElementById('saveInfoDist'),
      saveInfoDuration: document.getElementById('saveInfoDuration'),
      saveInfoVs30: document.getElementById('saveInfoVs30'),
      
      // 模态框容器
      bodyModal: document.getElementById('bodyModal'),
      saveInfoModal: document.getElementById('saveInfoModal'),
      statusBar: document.getElementById('statusBar'),
      
      // 操作区域
      actionButtons: document.getElementById('actionButtons'),
      eventLog: document.getElementById('eventLog'),
      
      // 结束页面
      endingOverlay: document.getElementById('endingOverlay'),
      endingTitle: document.getElementById('endingTitle'),
      endingScore: document.getElementById('endingScore'),
      endingNarrative: document.getElementById('endingNarrative'),
      endingParams: document.getElementById('endingParams'),
      endingStats: document.getElementById('endingStats'),
      endingAchievementsSection: document.getElementById('endingAchievementsSection'),
      endingAchievements: document.getElementById('endingAchievements'),
      endingTimeline: document.getElementById('endingTimeline')
    };
  }

  // 更新状态栏
  updateStatusBar(state) {
    if (!state) return;
    
    this.elements.round.textContent = state.round;
    this.elements.time.textContent = state.nowTime;
    this.elements.lifeNum.textContent = state.stats.life;
    this.elements.staminaNum.textContent = state.stats.stamina;
    this.elements.panicNum.textContent = state.stats.panic;
    this.elements.healthNum.textContent = state.stats.health;
  }

  // 更新肢体模态框
  updateLimbModal(limbs) {
    if (!limbs) return;
    
    this.elements.headBar.style.width = `${limbs.head.hp}%`;
    this.elements.headVal.textContent = limbs.head.hp;
    this.elements.bodyBar.style.width = `${limbs.body.hp}%`;
    this.elements.bodyVal.textContent = limbs.body.hp;
    this.elements.leftHandBar.style.width = `${limbs.leftArm.hand.hp}%`;
    this.elements.leftHandVal.textContent = limbs.leftArm.hand.hp;
    this.elements.rightHandBar.style.width = `${limbs.rightArm.hand.hp}%`;
    this.elements.rightHandVal.textContent = limbs.rightArm.hand.hp;
    this.elements.leftFootBar.style.width = `${limbs.leftLeg.foot.hp}%`;
    this.elements.leftFootVal.textContent = limbs.leftLeg.foot.hp;
    this.elements.rightFootBar.style.width = `${limbs.rightLeg.foot.hp}%`;
    this.elements.rightFootVal.textContent = limbs.rightLeg.foot.hp;
  }

  // 更新存档信息模态框
  updateSaveInfoModal(saveInfo, gameState) {
    if (!saveInfo && !gameState) return;
    
    this.elements.saveInfoUsername.textContent = saveInfo?.username || localStorage.getItem('username') || '-';
    this.elements.saveInfoCreated.textContent = saveInfo?.createdAt || '-';
    this.elements.saveInfoRound.textContent = saveInfo?.round || gameState?.round || '-';
    this.elements.saveInfoPlaytime.textContent = this.formatPlaytime(Date.now() - this.playStartTime);
    
    // 地震参数
    this.elements.saveInfoMag.textContent = gameState?.magnitude ? `M ${gameState.magnitude}` : '-';
    this.elements.saveInfoIntensity.textContent = gameState?.earthquakeIntensity ? `${gameState.earthquakeIntensity} 度` : '-';
    this.elements.saveInfoDepth.textContent = gameState?.depth ? `${gameState.depth} km` : '-';
    this.elements.saveInfoDist.textContent = gameState?.distance ? `${gameState.distance} km` : '-';
    this.elements.saveInfoDuration.textContent = gameState?.earthquakeDuration ? `${gameState.earthquakeDuration} s` : '-';
    this.elements.saveInfoVs30.textContent = gameState?.vs30 ? `${gameState.vs30} m/s` : '-';
  }

  // 格式化游戏时间
  formatPlaytime(ms) {
    const totalSec = Math.floor(ms / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) return `${h}小时${m}分${s}秒`;
    return `${m}分${s}秒`;
  }

  // 打开肢体模态框
  openBodyModal(limbs) {
    this.updateLimbModal(limbs);
    this.elements.bodyModal.classList.add('active');
  }

  // 关闭肢体模态框
  closeBodyModal() {
    this.elements.bodyModal.classList.remove('active');
  }

  // 打开存档信息模态框
  openSaveInfoModal(saveInfo, gameState) {
    this.updateSaveInfoModal(saveInfo, gameState);
    this.elements.saveInfoModal.classList.add('active');
    
    // 启动定时更新
    if (this.playtimeInterval) clearInterval(this.playtimeInterval);
    this.playtimeInterval = setInterval(() => {
      if (this.elements.saveInfoModal.classList.contains('active')) {
        this.updateSaveInfoModal(saveInfo, gameState);
      } else {
        clearInterval(this.playtimeInterval);
        this.playtimeInterval = null;
      }
    }, 1000);
  }

  // 关闭存档信息模态框
  closeSaveInfoModal() {
    this.elements.saveInfoModal.classList.remove('active');
    if (this.playtimeInterval) {
      clearInterval(this.playtimeInterval);
      this.playtimeInterval = null;
    }
  }

  // 显示结束页面
  showEndingPage(alive, gameState, allEvents) {
    const score = this.calculateScore(gameState);
    const s = gameState.stats;
    
    // 标题
    this.elements.endingTitle.textContent = alive ? '生存报告' : '游戏结束';
    this.elements.endingTitle.style.color = alive ? '#4caf50' : '#f44336';
    
    // 评分
    this.elements.endingScore.textContent = score;
    this.elements.endingScore.style.color = this.getScoreColor(score);
    this.elements.endingScore.title = this.getScoreLabel(score);
    
    // 叙事
    this.elements.endingNarrative.textContent = this.generateNarrative(gameState, alive);
    
    // 地震参数
    this.elements.endingParams.innerHTML = `
      <div class="ending-param"><span class="ep-label">震级</span><span class="ep-value">M ${gameState.magnitude || '-'}</span></div>
      <div class="ending-param"><span class="ep-label">烈度</span><span class="ep-value">${gameState.earthquakeIntensity || '-'} 度</span></div>
      <div class="ending-param"><span class="ep-label">深度</span><span class="ep-value">${gameState.depth || '-'} km</span></div>
      <div class="ending-param"><span class="ep-label">震中距</span><span class="ep-value">${gameState.distance || '-'} km</span></div>
      <div class="ending-param"><span class="ep-label">持时</span><span class="ep-value">${gameState.earthquakeDuration || '-'} s</span></div>
    `;
    
    // 最终状态
    this.elements.endingStats.innerHTML = `
      <div class="ending-stat"><span class="es-label">回合</span><span class="es-value">${gameState.round}</span></div>
      <div class="ending-stat"><span class="es-label">存活时间</span><span class="es-value">${gameState.nowTime}</span></div>
      <div class="ending-stat"><span class="es-label">体力</span><span class="es-value">${s.stamina}</span></div>
      <div class="ending-stat"><span class="es-label">恐慌</span><span class="es-value">${s.panic}</span></div>
      <div class="ending-stat"><span class="es-label">健康</span><span class="es-value">${s.health}</span></div>
      <div class="ending-stat"><span class="es-label">游玩时长</span><span class="es-value">${this.formatPlaytime(Date.now() - this.playStartTime)}</span></div>
    `;
    
    // 成就
    const achievements = s.achievements || [];
    if (achievements.length > 0) {
      this.elements.endingAchievementsSection.style.display = 'block';
      let html = '';
      for (const aid of achievements) {
        const ach = AchievementEngine.getAchievementById(aid);
        if (ach) {
          html += `<div class="ending-achievement">🏆 <strong>${ach.标题}</strong> — ${ach.内容}</div>`;
        }
      }
      this.elements.endingAchievements.innerHTML = html;
    } else {
      this.elements.endingAchievementsSection.style.display = 'none';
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
          timelineHtml += `<div class="ending-timeline-item"><span class="eti-id">#${ev.id}</span> ${ev.title}</div>`;
        }
      }
    }
    this.elements.endingTimeline.innerHTML = timelineHtml || '<div class="ending-empty">暂无记录</div>';
    
    // 显示
    this.elements.endingOverlay.classList.add('active');
    this.elements.endingOverlay.scrollTop = 0;
  }

  // 隐藏结束页面
  hideEndingPage() {
    this.elements.endingOverlay.classList.remove('active');
  }

  // 计算评分
  calculateScore(state) {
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

  // 获取评分标签
  getScoreLabel(score) {
    const map = { S: '完美存活', A: '优秀', B: '良好', C: '勉强存活', D: '不幸遇难' };
    return map[score] || '';
  }

  // 获取评分颜色
  getScoreColor(score) {
    const map = { S: '#ffd700', A: '#4caf50', B: '#2196f3', C: '#ff9800', D: '#f44336' };
    return map[score] || '#fff';
  }

  // 生成叙事文本
  generateNarrative(state, alive) {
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

  // 渲染事件按钮
  renderEventButtons(event, callbacks) {
    let html = '';
    const choices = event.choices || [];
    
    for (let i = 0; i < choices.length; i++) {
      html += `<button class="btn action-btn" data-choice="${i}">${choices[i].text}</button>`;
    }
    
    // AI事件额外按钮
    const isAIEvent = event.id >= 20000;
    if (isAIEvent) {
      html += '<div class="ai-actions">';
      html += '<button class="btn ai-action-btn retry-btn" id="actionAIRetry">🔄 重试</button>';
      html += '<button class="btn ai-action-btn undo-btn" id="actionAIUndo">↩ 撤回</button>';
      html += '</div>';
    }
    
    this.elements.actionButtons.innerHTML = html;
    
    // 绑定选择按钮事件
    document.querySelectorAll('.action-btn[data-choice]').forEach(btn => {
      btn.addEventListener('click', () => {
        const choiceIndex = parseInt(btn.getAttribute('data-choice'));
        callbacks.onChoice(choiceIndex);
      });
    });
    
    // 绑定AI按钮事件
    if (isAIEvent) {
      document.getElementById('actionAIRetry').addEventListener('click', callbacks.onRetry);
      document.getElementById('actionAIUndo').addEventListener('click', callbacks.onUndo);
    }
  }

  // 显示AI加载状态
  showAILoading(message = 'AI 思考中，请稍候...') {
    this.elements.actionButtons.innerHTML = `<div class="ai-loading"><span class="ai-spinner"></span> ${message}</div>`;
  }

  // 显示游戏结束按钮
  showGameOverButton(callback) {
    this.elements.actionButtons.innerHTML = '<button class="btn" id="actionGameOver">返 回 主 菜 单</button>';
    document.getElementById('actionGameOver').addEventListener('click', callback);
  }

  // 显示错误信息
  showError(message) {
    // 可以添加一个错误提示UI组件
    console.error('[UI错误]', message);
    alert(message);
  }
}

// 导出单例实例
window.GameUI = GameUI;