// GameState.js - 游戏状态管理模块
// 封装所有游戏状态，提供状态访问和更新的统一接口

class GameState {
  constructor() {
    // 私有状态
    this._state = null;
    this._saveInfo = null;
    this._allEvents = [];
    this._currentEvent = null;
    this._listeners = [];
  }

  // 状态访问接口
  get state() { return this._state; }
  get saveInfo() { return this._saveInfo; }
  get allEvents() { return this._allEvents; }
  get currentEvent() { return this._currentEvent; }

  // 状态更新接口
  setState(newState) {
    this._state = newState;
    this._notifyListeners('stateChanged', newState);
  }

  setSaveInfo(saveInfo) {
    this._saveInfo = saveInfo;
    this._notifyListeners('saveInfoChanged', saveInfo);
  }

  setAllEvents(events) {
    this._allEvents = events;
    this._notifyListeners('allEventsChanged', events);
  }

  setCurrentEvent(event) {
    this._currentEvent = event;
    this._notifyListeners('currentEventChanged', event);
  }

  // 状态变更监听
  on(event, callback) {
    this._listeners.push({ event, callback });
  }

  off(event, callback) {
    this._listeners = this._listeners.filter(
      listener => !(listener.event === event && listener.callback === callback)
    );
  }

  _notifyListeners(event, data) {
    this._listeners
      .filter(l => l.event === event)
      .forEach(l => l.callback(data));
  }

  // 更新状态中的特定字段
  updateState(updates) {
    if (!this._state) return;
    
    const newState = { ...this._state };
    Object.assign(newState, updates);
    this.setState(newState);
  }

  // 更新状态中的stats
  updateStats(statsUpdates) {
    if (!this._state) return;
    
    const newState = { ...this._state };
    newState.stats = { ...newState.stats, ...statsUpdates };
    this.setState(newState);
  }

  // 更新状态中的limbs
  updateLimbs(limbsUpdates) {
    if (!this._state) return;
    
    const newState = { ...this._state };
    newState.limbs = { ...newState.limbs, ...limbsUpdates };
    this.setState(newState);
  }

  // 记录事件历史
  addEventToHistory(eventId) {
    if (!this._state) return;
    
    if (!this._state.eventHistory.includes(eventId)) {
      const newState = { ...this._state };
      newState.eventHistory = [...newState.eventHistory, eventId];
      this.setState(newState);
    }
  }

  // 记录选择信息
  recordChoice(choiceIndex, choiceText) {
    if (!this._state) return;
    
    const newState = { ...this._state };
    newState.lastChoiceIndex = choiceIndex;
    newState.lastChoiceText = choiceText;
    newState.lastChoiceTime = Date.now();
    newState._lastChoiceSafe = true; // 默认安全，由调用者更新
    this.setState(newState);
  }

  // 检查游戏是否结束
  isGameOver() {
    return this._state && this._state.stats.life <= 0;
  }

  // 设置游戏结束
  setGameOver() {
    if (!this._state) return;
    
    const newState = { ...this._state };
    newState.isCompleted = true;
    this.setState(newState);
  }
}

// 导出单例实例
window.GameState = GameState;