// EventEngine.js - 事件引擎模块
// 处理事件渲染和选择逻辑，分离事件渲染和业务逻辑

class GameEventEngine {
  constructor(gameState, gameAPI, gameUI, logManager) {
    this.gameState = gameState;
    this.gameAPI = gameAPI;
    this.gameUI = gameUI;
    this.logManager = logManager;
    this.aiGeneratedEvent = null;
    
    // EEW事件映射
    this.EEW_EVENT_MAP = {
      eew_desk: {
        name: '蹲桌下护头',
        choice: 0,
        effects: { stamina: -3, panic: 5, limb_head_hp: -2 },
        next_event: 1002
      },
      eew_corner: {
        name: '冲角落蹲下',
        choice: 1,
        effects: { stamina: -8, panic: 8, limb_body_hp: -5 },
        next_event: 1002
      }
    };
  }

  // 渲染事件
  renderEvent(ev) {
    if (!ev) {
      // 没有更多事件 → 显示结束页面（存活结局）
      this.logManager.logSystem('四周安静了下来。你环顾四周，确认自己已经安全了……');
      this.gameUI.elements.actionButtons.innerHTML = '';
      this.gameState.updateState({ isCompleted: true });
      this.gameAPI.persistSave(this.gameState.state).then(() => {
        this.gameUI.showEndingPage(true, this.gameState.state, this.gameState.allEvents);
      });
      return;
    }

    this.gameState.setCurrentEvent(ev);
    
    // 记录事件出现时间（供成就速度检查：黄金12秒）
    const state = this.gameState.state;
    if (state) {
      state.currentEventRenderTime = Date.now();
      this.gameState.setState(state);
    }
    
    // 判断是否为 AI 生成的事件
    const isAIEvent = ev.id >= 20000;

    this.logManager.logEvent(ev.title, ev.text, isAIEvent);
    
    // 渲染选项按钮
    this.gameUI.renderEventButtons(ev, {
      onChoice: (index) => this.handleChoice(index),
      onRetry: () => this.retryAIEvent(),
      onUndo: () => this.undoAIEvent()
    });
  }

  // 处理选择
  async handleChoice(choiceIndex) {
    const currentEvent = this.gameState.currentEvent;
    if (!currentEvent) return;
    
    const choice = currentEvent.choices[choiceIndex];
    const state = this.gameState.state;

    // 业务逻辑：更新事件历史
    this.gameState.addEventToHistory(currentEvent.id);
    
    // 业务逻辑：记录选择信息
    this.gameState.recordChoice(choiceIndex, choice.text);
    
    // 更新安全性标记
    const isSafe = !choice.effects || choice.effects.life === undefined || choice.effects.life >= 0;
    const updatedState = this.gameState.state;
    updatedState._lastChoiceSafe = isSafe;
    this.gameState.setState(updatedState);

    // UI更新：显示选择日志
    this.logManager.logChoice(choice.text, choice.effects);

    // 业务逻辑：应用效果
    if (choice.effects) {
      EventEngine.applyEffects(this.gameState.state, choice.effects);
    }

    // UI更新：更新界面
    this.gameUI.updateStatusBar(this.gameState.state);

    // 业务逻辑：检查成就
    await this._checkAchievements();

    // 数据持久化：保存状态
    await this.gameAPI.saveGameState(this.gameState.state);

    // 流程控制：检查死亡
    if (this.gameState.state.stats.life <= 0) {
      return this._handleGameOver();
    }

    // 流程控制：处理事件跳转
    return this._handleEventTransition(choice);
  }

  async _checkAchievements() {
    const newAchievements = AchievementEngine.checkAchievements(this.gameState.state);
    for (const aid of newAchievements) {
      const ach = AchievementEngine.getAchievementById(aid);
      if (ach) {
        this.logManager.logAchievement(ach.标题, ach.内容);
      } else {
        this.logManager.logAchievement('成就 #' + aid, '');
      }
    }
  }

  async _handleGameOver() {
    this.logManager.logDeath('你的生命值降到了零，在废墟之中，意识逐渐模糊……');
    
    // 保存状态
    await this.gameAPI.saveGameState(this.gameState.state);
    
    // 设置游戏结束
    this.gameState.setGameOver();
    
    // 持久化存档
    await this.gameAPI.persistSave(this.gameState.state);
    
    // 显示结束页面
    this.gameUI.showEndingPage(false, this.gameState.state, this.gameState.allEvents);
  }

  async _handleEventTransition(choice) {
    if (choice.next_event) {
      const nextEvent = EventEngine.getEventById(choice.next_event);
      if (nextEvent) {
        this.renderEvent(nextEvent);
        return;
      }
    }
    
    // 无跳转，等待继续
    this.renderEvent(null);
  }

  // 推进到下一个事件
  async advanceToNextEvent() {
    const currentEvent = this.gameState.currentEvent;
    const completionTime = (currentEvent && currentEvent.completion_time) || 30;
    
    // 推进回合
    EventEngine.advanceRound(this.gameState.state, completionTime);
    
    // 记录回合日志
    this.logManager.logRound(this.gameState.state.round);
    
    // 更新UI
    this.gameUI.updateStatusBar(this.gameState.state);
    
    // 保存状态
    await this.gameAPI.saveGameState(this.gameState.state);
    
    // 每3回合持久化存档
    if (this.gameState.state.round % 3 === 0) {
      await this.gameAPI.persistSave(this.gameState.state);
    }
    
    // 获取下一个事件
    const nextEvent = EventEngine.pickRandomEvent(this.gameState.allEvents, this.gameState.state);
    this.renderEvent(nextEvent);
  }

  // 请求AI生成事件
  async requestAIEvent() {
    this.logManager.logSystem('🤖 AI 正在分析当前局势，为你生成专属事件...');
    this.gameUI.showAILoading('AI 思考中，请稍候...');

    const data = await this.gameAPI.generateAIEvent(this.gameState.state);

    if (data.success && data.event) {
      this.aiGeneratedEvent = data.event;
      // 移除loading日志
      this.logManager.removeLastLogIfContains('AI 正在分析');
      this.logManager.logSystem('🤖 AI 已为你生成以下事件：');
      this.renderEvent(this.aiGeneratedEvent);
    } else {
      // 移除loading日志
      this.logManager.removeLastLogIfContains('AI 正在分析');
      this.logManager.logSystem('❌ AI 生成失败: ' + (data.error || '未知错误'));
      this.gameUI.elements.actionButtons.innerHTML = `
        <button class="btn action-btn ai-btn" id="actionAIRetry2">🔄 重试</button>
        <button class="btn action-btn" id="actionContinue2">继 续</button>
      `;
      document.getElementById('actionAIRetry2').addEventListener('click', () => this.requestAIEvent());
      document.getElementById('actionContinue2').addEventListener('click', () => this.advanceToNextEvent());
    }
  }

  // 重试AI事件
  retryAIEvent() {
    this.logManager.logSystem('🔄 重新请求 AI 生成...');
    this.gameUI.showAILoading('AI 重新思考中...');
    this.aiGeneratedEvent = null;
    this.gameState.setCurrentEvent(null);
    this.requestAIEvent();
  }

  // 撤回AI事件
  undoAIEvent() {
    this.logManager.logSystem('↩ 已撤回 AI 生成的事件');
    this.aiGeneratedEvent = null;
    this.gameState.setCurrentEvent(null);
    this.renderEvent(null);
  }

  // 处理EEW桥接
  handleEEWBridge(decisions) {
    for (const did of decisions) {
      const mapping = this.EEW_EVENT_MAP[did];
      if (mapping) {
        this.logManager.logSystem(`预警期间已「${mapping.name}」，效果自动生效`);
        this.logManager.logChoice(`${mapping.name}（预警期间已执行）`, mapping.effects);
        
        // 应用效果
        EventEngine.applyEffects(this.gameState.state, mapping.effects);
        
        // 更新UI
        this.gameUI.updateStatusBar(this.gameState.state);
        
        // 保存状态
        this.gameAPI.saveGameState(this.gameState.state);

        // 跳转到事件
        const nextEvent = EventEngine.getEventById(mapping.next_event);
        if (nextEvent) {
          this.renderEvent(nextEvent);
          return true;
        }
      }
    }
    return false;
  }

  // 开始主事件流程
  async startMainEventFlow() {
    // 建筑倒塌/伤亡判定（S波到达时触发）
    const collapseResult = await EventEngine.checkBuildingCollapse(this.gameState.state);
    if (collapseResult && collapseResult.title) {
      this.logManager.logEvent(collapseResult.title, collapseResult.text, false);
      if (collapseResult.effects) {
        this.logManager.logChoice('结构损伤', collapseResult.effects);
      }
      this.gameUI.updateStatusBar(this.gameState.state);
      await this.gameAPI.saveGameState(this.gameState.state);
    }

    // 匹配开局事件
    const startupEvent = EventEngine.pickStartupEvent(this.gameState.allEvents, this.gameState.state);
    if (startupEvent) {
      console.log('[开局] 匹配到开局事件:', startupEvent.id, startupEvent.title);
      this.logManager.logSystem(`── ${startupEvent.title} ──`);
      this.renderEvent(startupEvent);
      return;
    }

    // 默认开局事件
    const firstEvent = EventEngine.getEventById(1001);
    this.renderEvent(firstEvent);
  }

}

// 导出单例实例
window.GameEventEngine = GameEventEngine;