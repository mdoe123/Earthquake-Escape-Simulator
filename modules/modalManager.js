// ModalManager.js - 弹窗管理模块
// 管理弹窗的显示和隐藏，处理弹窗相关的事件

class ModalManager {
  constructor(gameState, gameUI, gameAPI) {
    this.gameState = gameState;
    this.gameUI = gameUI;
    this.gameAPI = gameAPI;
    
    // DOM元素引用
    this.lifeBlock = document.getElementById('lifeBlock');
    this.closeBodyModalBtn = document.getElementById('closeBodyModal');
    this.statusBar = document.getElementById('statusBar');
    this.closeSaveInfoModalBtn = document.getElementById('closeSaveInfoModal');
    this.returnMenuFromSaveInfoBtn = document.getElementById('returnMenuFromSaveInfo');
    this.bodyModal = document.getElementById('bodyModal');
    this.saveInfoModal = document.getElementById('saveInfoModal');
    
    // 结束页面按钮
    this.endingRestartBtn = document.getElementById('endingRestart');
    this.endingMenuBtn = document.getElementById('endingMenu');
    this.endingDetailBtn = document.getElementById('endingDetail');
    this.endingDetailModal = document.getElementById('endingDetailModal');
    this.endingDetailCloseBtn = document.getElementById('endingDetailClose');
    
    // 绑定事件
    this._bindEvents();
  }

  _bindEvents() {
    // 肢体模态框事件
    if (this.lifeBlock) {
      this.lifeBlock.addEventListener('click', () => this.openBodyModal());
    }
    if (this.closeBodyModalBtn) {
      this.closeBodyModalBtn.addEventListener('click', () => this.closeBodyModal());
    }
    if (this.bodyModal) {
      this.bodyModal.addEventListener('click', (e) => {
        if (e.target === this.bodyModal) this.closeBodyModal();
      });
    }
    
    // 存档信息模态框事件
    if (this.statusBar) {
      this.statusBar.addEventListener('click', () => this.openSaveInfoModal());
    }
    if (this.closeSaveInfoModalBtn) {
      this.closeSaveInfoModalBtn.addEventListener('click', () => this.closeSaveInfoModal());
    }
    if (this.returnMenuFromSaveInfoBtn) {
      this.returnMenuFromSaveInfoBtn.addEventListener('click', () => this.returnToMenu());
    }
    if (this.saveInfoModal) {
      this.saveInfoModal.addEventListener('click', (e) => {
        if (e.target === this.saveInfoModal) this.closeSaveInfoModal();
      });
    }
    
    // 结束页面按钮事件
    if (this.endingRestartBtn) {
      this.endingRestartBtn.addEventListener('click', async () => {
        await this.gameAPI.completeGame(this.gameState.state);
        // 清除存档标记，重新开始
        this.gameState.setState(null);
        window.location.reload();
      });
    }
    if (this.endingMenuBtn) {
      this.endingMenuBtn.addEventListener('click', async () => {
        await this.gameAPI.completeGame(this.gameState.state);
        window.location.href = 'index.html';
      });
    }
    if (this.endingDetailBtn) {
      this.endingDetailBtn.addEventListener('click', () => {
        this.gameUI.showEndingDetail(this.gameState.state);
      });
    }
    if (this.endingDetailCloseBtn) {
      this.endingDetailCloseBtn.addEventListener('click', () => {
        this.endingDetailModal.classList.remove('active');
      });
    }
    if (this.endingDetailModal) {
      this.endingDetailModal.addEventListener('click', (e) => {
        if (e.target === this.endingDetailModal) this.endingDetailModal.classList.remove('active');
      });
    }
    
    // 页面关闭前保存
    window.addEventListener('beforeunload', () => {
      this.gameAPI.persistSave(this.gameState.state);
    });
  }

  // 打开肢体模态框
  openBodyModal() {
    this.gameUI.openBodyModal(this.gameState.state.limbs);
  }

  // 关闭肢体模态框
  closeBodyModal() {
    this.gameUI.closeBodyModal();
  }

  // 打开存档信息模态框
  async openSaveInfoModal() {
    // 保存游戏状态
    await this.gameAPI.persistSave(this.gameState.state);
    
    // 重新加载存档信息
    const saveInfo = await this.gameAPI.loadSaveInfo();
    if (saveInfo) {
      this.gameState.setSaveInfo(saveInfo);
    }
    
    // 打开模态框
    this.gameUI.openSaveInfoModal(this.gameState.saveInfo, this.gameState.state);
  }

  // 关闭存档信息模态框
  closeSaveInfoModal() {
    this.gameUI.closeSaveInfoModal();
  }

  // 返回主菜单
  async returnToMenu() {
    await this.gameAPI.persistSave(this.gameState.state);
    this.gameUI.closeSaveInfoModal();
    window.location.href = 'index.html';
  }

  // 关闭所有模态框
  closeAllModals() {
    this.closeBodyModal();
    this.closeSaveInfoModal();
  }

  // 检查是否有模态框打开
  hasOpenModal() {
    const bodyModalActive = this.bodyModal && this.bodyModal.classList.contains('active');
    const saveInfoModalActive = this.saveInfoModal && this.saveInfoModal.classList.contains('active');
    return bodyModalActive || saveInfoModalActive;
  }

  // 显示确认对话框
  showConfirmDialog(message, onConfirm, onCancel) {
    // 可以创建一个自定义的确认对话框
    if (confirm(message)) {
      if (onConfirm) onConfirm();
    } else {
      if (onCancel) onCancel();
    }
  }

  // 显示提示信息
  showAlert(message) {
    alert(message);
  }

  // 绑定键盘事件
  bindKeyboardEvents() {
    document.addEventListener('keydown', (e) => {
      // ESC键关闭模态框
      if (e.key === 'Escape') {
        if (this.hasOpenModal()) {
          this.closeAllModals();
        }
      }
    });
  }

  // 解绑事件
  unbindEvents() {
    // 移除事件监听器
    if (this.lifeBlock) {
      this.lifeBlock.removeEventListener('click', () => this.openBodyModal());
    }
    if (this.closeBodyModalBtn) {
      this.closeBodyModalBtn.removeEventListener('click', () => this.closeBodyModal());
    }
    if (this.statusBar) {
      this.statusBar.removeEventListener('click', () => this.openSaveInfoModal());
    }
    if (this.closeSaveInfoModalBtn) {
      this.closeSaveInfoModalBtn.removeEventListener('click', () => this.closeSaveInfoModal());
    }
    if (this.returnMenuFromSaveInfoBtn) {
      this.returnMenuFromSaveInfoBtn.removeEventListener('click', () => this.returnToMenu());
    }
  }
}

// 导出单例实例
window.ModalManager = ModalManager;