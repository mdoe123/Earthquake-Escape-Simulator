let isLoginMode = true;
let isAutoLoggingIn = false;

const loginModal = document.getElementById('loginModal');
const continueModal = document.getElementById('continueModal');
const modeModal = document.getElementById('modeModal');
const title = document.getElementById('modalTitle');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const messageEl = document.getElementById('message');
const submitBtn = document.getElementById('submitBtn');
const switchText = document.getElementById('switchText');

// ==================== 登录模块 ====================

window.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem('token');
  if (token) {
    isAutoLoggingIn = true;
    try {
      const response = await fetch('/api/check', {
        method: 'GET',
        headers: {
          'Authorization': 'Bearer ' + token
        }
      });
      const data = await response.json();
      if (data.loggedIn) {
        // 检查是否有存档
        await checkAndHandleSave();
        loginModal.classList.remove('active');
        return;
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
      }
    } catch (e) {
      localStorage.removeItem('token');
      localStorage.removeItem('username');
    }
    isAutoLoggingIn = false;
  }
  loginModal.classList.add('active');
});

function closeLoginModal() {
  loginModal.classList.remove('active');
}

function toggleMode() {
  isLoginMode = !isLoginMode;
  title.textContent = isLoginMode ? '登录' : '注册';
  submitBtn.textContent = isLoginMode ? '登录' : '注册';
  switchText.textContent = isLoginMode ? '没有账号？注册' : '已有账号？登录';
  messageEl.textContent = '';
  messageEl.className = 'message';
}

async function handleSubmit() {
  const username = usernameInput.value.trim();
  const password = passwordInput.value.trim();

  if (!username || !password) {
    messageEl.textContent = '请输入用户名和密码';
    messageEl.className = 'message error';
    return;
  }

  const url = isLoginMode ? '/api/login' : '/api/register';

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();

    if (data.success) {
      messageEl.textContent = data.message;
      messageEl.className = 'message success';
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', data.username);
      setTimeout(async () => {
        closeLoginModal();
        // 检查是否有存档
        await checkAndHandleSave();
      }, 500);
    } else {
      messageEl.textContent = data.message;
      messageEl.className = 'message error';
    }
  } catch (error) {
    messageEl.textContent = '网络错误';
    messageEl.className = 'message error';
  }
}

document.getElementById('switchBtn').addEventListener('click', toggleMode);
document.getElementById('submitBtn').addEventListener('click', handleSubmit);

// ==================== 存档检测与继续游戏 ====================

/**
 * 检查是否有存档，有则弹窗提示
 */
async function checkAndHandleSave() {
  const token = localStorage.getItem('token');
  if (!token) return;

  try {
    const response = await fetch('/api/game/has-save', {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + token
      }
    });
    const data = await response.json();

    if (data.hasSave) {
      // 有存档，弹出继续游戏弹窗
      continueModal.classList.add('active');
    }
  } catch (e) {
    console.error('检查存档失败:', e);
  }
}

/**
 * 继续游戏
 */
async function continueGame() {
  const token = localStorage.getItem('token');
  const response = await fetch('/api/game/state', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + token
    },
    body: '{}'
  });
  const data = await response.json();
  if (data.success) {
    continueModal.classList.remove('active');
    window.location.href = 'game.html';
  }
}

/**
 * 放弃存档，开始新游戏
 */
async function discardSaveAndNewGame() {
  const token = localStorage.getItem('token');
  // 获取最新存档名
  let saveName = null;
  try {
    const res = await fetch('/api/game/save-info', {
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    const info = await res.json();
    if (info.hasSave) saveName = info.saveName;
  } catch (e) {}

  if (saveName) {
    try {
      await fetch('/api/game/delete-save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ saveName })
      });
    } catch (e) {}
  }
  // 清空当前会话缓存
  try {
    await fetch('/api/game/clear-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: '{}'
    });
  } catch (e) {}
  continueModal.classList.remove('active');
  openModeModal();
}

/**
 * 取消 - 关闭弹窗，回主菜单
 */
function cancelContinue() {
  continueModal.classList.remove('active');
}

document.getElementById('continueGameBtn').addEventListener('click', continueGame);
document.getElementById('discardSaveBtn').addEventListener('click', discardSaveAndNewGame);
document.getElementById('cancelContinueBtn').addEventListener('click', cancelContinue);

// ==================== 模式选择模块 ====================

function openModeModal() {
  modeModal.classList.add('active');
}

function closeModeModal() {
  modeModal.classList.remove('active');
}

async function handleModeSelect(mode) {
  const token = localStorage.getItem('token');
  const modeMap = {
    'random': 'Random',
    'history': 'History',
    'custom': 'Custom'
  };
  
  try {
    await fetch('/api/game/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ gameMode: modeMap[mode] })
    });
  } catch (e) {
    console.error('创建游戏失败:', e);
  }
  
  localStorage.setItem('gameMode', mode);
  window.location.href = 'game.html';
}

// 新游戏按钮
document.getElementById('newGameBtn').addEventListener('click', async () => {
  const token = localStorage.getItem('token');
  if (token) {
    // 先检查是否有存档
    await checkAndHandleSave();
    // 如果没有存档弹窗，直接打开模式选择
    if (!continueModal.classList.contains('active')) {
      openModeModal();
    }
  } else {
    loginModal.classList.add('active');
  }
});

// 继续游戏按钮
document.getElementById('continueBtn').addEventListener('click', async () => {
  const token = localStorage.getItem('token');
  if (token) {
    await continueGame();
  } else {
    loginModal.classList.add('active');
  }
});

// 成就和选项按钮
document.getElementById('achievementBtn').addEventListener('click', () => {
  alert('成就系统开发中...');
});

document.getElementById('optionBtn').addEventListener('click', () => {
  alert('选项系统开发中...');
});

// 模式选择按钮
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const mode = btn.getAttribute('data-mode');
    handleModeSelect(mode);
  });
});

// 返回按钮
document.getElementById('backToMenu').addEventListener('click', () => {
  closeModeModal();
});
