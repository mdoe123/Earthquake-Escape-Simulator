// game.js - 游戏主入口文件
// 负责初始化游戏并启动主控制器

// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', async () => {
  try {
    // 创建主控制器实例
    const gameMain = new GameMain();
    
    // 初始化游戏
    await gameMain.initialize();
    
    // 绑定键盘事件（可选）
    gameMain.bindKeyboardEvents();
    
    // 将gameMain实例挂载到window，方便调试
    window.gameMain = gameMain;
    
    console.log('[游戏] 初始化完成');
    
  } catch (error) {
    console.error('[游戏] 启动失败:', error);
    
    // 显示错误信息
    const eventLog = document.getElementById('eventLog');
    if (eventLog) {
      const errorEntry = document.createElement('div');
      errorEntry.className = 'log-entry log-system';
      errorEntry.textContent = `游戏启动失败: ${error.message}`;
      eventLog.appendChild(errorEntry);
    }
  }
});