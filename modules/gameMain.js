// GameMain.js - 主控制器模块
// 负责模块的初始化和依赖注入，处理模块间的事件通信，管理游戏的生命周期

class GameMain {
  constructor() {
    // 初始化各个模块
    this.gameState = new GameState();
    this.gameAPI = new GameAPI();
    this.gameUI = new GameUI();
    // 挂载到全局，供 gameAPI._request 触发 loading 指示器
    window.gameUI = this.gameUI;
    this.logManager = new LogManager();
    this.modalManager = new ModalManager(this.gameState, this.gameUI, this.gameAPI);
    this.eventEngine = new GameEventEngine(
      this.gameState, 
      this.gameAPI, 
      this.gameUI, 
      this.logManager
    );

    // 设置状态监听
    this._setupStateListeners();
  }

  async initialize() {
    try {
      // 加载游戏数据
      await this._loadGameData();
      
      // 初始化UI
      this.gameUI.updateStatusBar(this.gameState.state);
      
      // 开始游戏
      await this._startGame();
      
    } catch (error) {
      console.error('[GameMain] 初始化失败:', error);
      this._handleInitializationError(error);
    }
  }

  async _loadGameData() {
    // 加载游戏状态和存档信息
    const gameData = await this.gameAPI.loadGameData();
    
    // 设置状态
    this.gameState.setState(gameData.state);
    
    if (gameData.saveInfo) {
      this.gameState.setSaveInfo(gameData.saveInfo);
    }

    // 加载事件数据
    const allEvents = await EventEngine.loadEvents();
    this.gameState.setAllEvents(allEvents);

    // 加载成就数据
    await AchievementEngine.loadAchievements();

    // 加载查表数据（供详情弹窗中文名映射）
    await this._loadLookupMaps();
  }

  async _loadLookupMaps() {
    const files = {
      career: 'start/career.json',
      hobby: 'start/hobby.json',
      venues: 'start/venues.json',
      buildingStructures: 'start/building_structure.json',
      disease: 'event/disease/disease.json'
    };
    const maps = {};
    await Promise.all(
      Object.entries(files).map(async ([key, path]) => {
        try {
          const res = await fetch(path);
          if (!res.ok) return;
          const data = await res.json();
          const map = {};
          const arr = Array.isArray(data) ? data : (data.数据 || []);
          for (const item of arr) {
            const id = String(item.id);
            map[id] = item;
          }
          maps[key] = map;
        } catch (e) { /* 忽略 */ }
      })
    );
    window.lookupMaps = maps;
  }

  _setupStateListeners() {
    // 监听状态变更，自动更新UI
    this.gameState.on('stateChanged', (state) => {
      this.gameUI.updateStatusBar(state);
    });

    // 监听当前事件变更
    this.gameState.on('currentEventChanged', (event) => {
      // 这里可以添加事件变更时的通用逻辑
    });
  }

  async _startGame() {
    const state = this.gameState.state;
    
    if (state.eventHistory && state.eventHistory.length === 0) {
      // 新游戏
      await this._startNewGame();
    } else {
      // 继续游戏
      await this.eventEngine.advanceToNextEvent();
    }
  }

  async _startNewGame() {
    await EEW.loadEEWDecisions();
    const state = this.gameState.state;

    if (state.pWaveTime > state.warningDelay) {
      // 有预警时间
      state.eewReceived = true;
      this.gameState.setState(state);
      
      EEW.startEEWPhase(state, (decisions) => {
        this.logManager.logSystem('地震预警结束，破坏性 S 波已到达');
        
        // 记录预警决策数量（供成就检查：完美处理需要4种不同预警决策）
        const updatedState = this.gameState.state;
        updatedState.eewDecisionsCount = (decisions || []).length;
        this.gameState.setState(updatedState);
        
        if (!this.eventEngine.handleEEWBridge(decisions || [])) {
          this.eventEngine.startMainEventFlow();
        }
      });
    } else {
      // 盲区/预警来不及
      state.eewReceived = false;
      state.eewDecisionsCount = 0;
      this.gameState.setState(state);
      
      this.eventEngine.startMainEventFlow();
    }
  }

  _handleInitializationError(error) {
    this.logManager.logSystem(`游戏初始化失败: ${error.message}`);
    this.gameUI.showError('游戏加载失败，请刷新页面重试');
  }

  // 获取游戏状态
  getGameState() {
    return this.gameState.state;
  }

  // 获取存档信息
  getSaveInfo() {
    return this.gameState.saveInfo;
  }

  // 手动保存游戏
  async saveGame() {
    return await this.gameAPI.saveGameState(this.gameState.state);
  }

  // 手动持久化存档
  async persistGame() {
    return await this.gameAPI.persistSave(this.gameState.state);
  }

  // 重新开始游戏
  async restartGame() {
    await this.persistGame();
    this.gameState.setState(null);
    window.location.reload();
  }

  // 返回主菜单
  async returnToMainMenu() {
    await this.persistGame();
    window.location.href = 'index.html';
  }

  // 获取所有事件
  getAllEvents() {
    return this.gameState.allEvents;
  }

  // 获取当前事件
  getCurrentEvent() {
    return this.gameState.currentEvent;
  }

  // 获取游戏时间
  getPlaytime() {
    return this.gameUI.formatPlaytime(Date.now() - this.gameUI.playStartTime);
  }

  // 检查游戏是否结束
  isGameOver() {
    return this.gameState.isGameOver();
  }

  // 获取游戏评分
  getGameScore() {
    return this.gameUI.calculateScore(this.gameState.state);
  }

  // 获取游戏叙事
  getGameNarrative(alive) {
    return this.gameUI.generateNarrative(this.gameState.state, alive);
  }

  // 显示结束页面
  showEndingPage(alive) {
    this.gameUI.showEndingPage(alive, this.gameState.state, this.gameState.allEvents);
  }

  // 隐藏结束页面
  hideEndingPage() {
    this.gameUI.hideEndingPage();
  }

  // 清空日志
  clearLog() {
    this.logManager.clearLog();
  }

  // 导出日志
  exportLog() {
    return this.logManager.exportLogAsText();
  }

  // 绑定键盘事件
  bindKeyboardEvents() {
    this.modalManager.bindKeyboardEvents();
  }

  // 解绑所有事件
  unbindAllEvents() {
    this.modalManager.unbindEvents();
  }

  // 获取模块实例（用于调试）
  getModules() {
    return {
      gameState: this.gameState,
      gameAPI: this.gameAPI,
      gameUI: this.gameUI,
      logManager: this.logManager,
      modalManager: this.modalManager,
      eventEngine: this.eventEngine
    };
  }
}

// 导出单例实例
window.GameMain = GameMain;