// GameAPI.js - 服务端交互模块
// 封装所有API调用，统一错误处理和认证逻辑

class GameAPI {
  constructor() {
    this.baseURL = '/api/game';
    this.getToken = () => localStorage.getItem('token');
  }

  // 通用请求方法
  async _request(endpoint, options = {}) {
    const token = this.getToken();
    const defaultOptions = {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      }
    };

    try {
      const response = await fetch(`${this.baseURL}${endpoint}`, {
        ...defaultOptions,
        ...options,
        headers: { ...defaultOptions.headers, ...options.headers }
      });
      return await response.json();
    } catch (error) {
      console.error(`[API] 请求失败 ${endpoint}:`, error);
      throw error;
    }
  }

  // 加载游戏状态
  async loadGameState() {
    try {
      const data = await this._request('/state', {
        method: 'POST',
        body: JSON.stringify({})
      });
      
      if (data.success) {
        let state = data.state;
        // 如果有初始化函数，调用它
        if (typeof window.initGame === 'function') {
          state = window.initGame(state);
        }
        window.gameState = state;
        return state;
      }
      return null;
    } catch (error) {
      console.error('[游戏] 加载状态失败:', error);
      return null;
    }
  }

  // 加载存档信息
  async loadSaveInfo() {
    try {
      const data = await this._request('/save-info', { method: 'GET' });
      if (data.hasSave) {
        return data;
      }
      return null;
    } catch (error) {
      console.error('[游戏] 加载存档信息失败:', error);
      return null;
    }
  }

  // 保存游戏状态
  async saveGameState(state) {
    try {
      await this._request('/update', {
        method: 'POST',
        body: JSON.stringify({ state })
      });
      return true;
    } catch (error) {
      console.error('[游戏] 保存状态失败:', error);
      return false;
    }
  }

  // 持久化存档
  async persistSave(state) {
    try {
      await this._request('/save', {
        method: 'POST',
        body: JSON.stringify({ state })
      });
      return true;
    } catch (error) {
      console.error('[游戏] 持久化存档失败:', error);
      return false;
    }
  }

  // AI生成事件
  async generateAIEvent(state) {
    try {
      const data = await this._request('/ai-generate', {
        method: 'POST',
        body: JSON.stringify({ state })
      });
      return data;
    } catch (error) {
      console.error('[游戏] AI生成事件失败:', error);
      return { success: false, error: '网络错误: ' + error.message };
    }
  }

  // 创建初始状态
  createInitialState() {
    const randStartMin = Math.floor(Math.random() * 1440);
    const hh = String(Math.floor(randStartMin / 60)).padStart(2, '0');
    const mm = String(randStartMin % 60).padStart(2, '0');
    
    return {
      round: 1,
      nowTime: `第1天 ${hh}:${mm}`,
      eventHistory: [],
      startTime: randStartMin,
      elapsedMinutes: 0,
      stats: {
        stamina: 100,
        panic: 0,
        health: 100,
        life: 100,
        achievementsObtained: [],
        achievements: []
      },
      diseases: [],
      limbs: {
        head: { hp: 100, status: 0 },
        body: { hp: 100, status: 0 },
        leftArm: { hp: 100, hand: { hp: 100, status: 0 } },
        rightArm: { hp: 100, hand: { hp: 100, status: 0 } },
        leftLeg: { hp: 100, foot: { hp: 100, status: 0 } },
        rightLeg: { hp: 100, foot: { hp: 100, status: 0 } }
      },
      magnitude: 0,
      depth: 0,
      distance: 0,
      fault: '',
      earthquakeIntensity: 0,
      isCompleted: false
    };
  }

  // 加载游戏数据（包括状态和存档信息）
  async loadGameData() {
    const result = {
      state: null,
      saveInfo: null
    };

    // 加载游戏状态
    result.state = await this.loadGameState();
    
    // 如果加载失败，创建初始状态
    if (!result.state) {
      result.state = this.createInitialState();
    }

    // 加载存档信息
    result.saveInfo = await this.loadSaveInfo();

    return result;
  }

  // 保存并更新存档信息
  async saveAndUpdateInfo(state) {
    const saveSuccess = await this.persistSave(state);
    if (saveSuccess) {
      const saveInfo = await this.loadSaveInfo();
      return saveInfo;
    }
    return null;
  }
}

// 导出单例实例
window.GameAPI = GameAPI;