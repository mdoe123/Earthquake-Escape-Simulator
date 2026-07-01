/**
 * 地震逃生模拟器 - 服务器
 * 提供用户注册、登录、Token验证、当前游戏会话缓存、本地存档管理
 *
 * 存档系统说明：
 * - 当前游戏会话：保存在内存 playerStateCache，登录/游戏中实时更新
 * - 持久化存档：写入服务器本地文件 save/<用户名>/<用户名_时间戳>/worddata.json
 * - 数据库（SQLite）只用于存储用户账号（users 表）
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

// 引进科学计算模块
const { generateMagnitude } = require('../start/Start_process_function/1.js');
const { sampleDepth } = require('../start/Start_process_function/2.js');
const { sampleDis } = require('../start/Start_process_function/3.js');
const { randVs30 } = require('../start/Start_process_function/4.js');
const { sampleEarthquakeDuration, sampleEarthquakeIntensity } = require('../start/Start_process_function/6.js');
const { calcRrup } = require('../start/Start_process_function/Rrup.js');

// ==================== 配置 ====================

const PORT = 3000;                       // 服务器端口
const SECRET_KEY = 'earthquake-escape-secret-key-2024';  // Token签名密钥
const TOKEN_EXPIRE_MS = 7 * 24 * 60 * 60 * 1000;  // Token有效期：7天
const SAVE_ROOT = path.join(__dirname, '..', 'save');  // 本地存档根目录

// ==================== AI 事件生成配置 ====================

const AI_CONFIG = {
  base_url: 'open.bigmodel.cn',
  api_path: '/api/paas/v4/chat/completions',
  api_key: process.env.AI_API_KEY || '',  // 通过环境变量 AI_API_KEY 设置
  model: 'glm-4.7-flash',
  temperature: 1.0,
  max_tokens: 4096,
  timeout_ms: 30000
};

// 启动时检查 AI Key 是否已配置
if (!AI_CONFIG.api_key) {
  console.warn('[WARNING] 环境变量 AI_API_KEY 未设置，AI 生成功能将不可用。设置方式：export AI_API_KEY="your_key_here"');
}
const AI_CACHE_FILE = path.join(__dirname, '..', 'event', 'ai_generated.json');

// 加载地貌数据
const LANDFORM_FILE = path.join(__dirname, '..', 'start', 'landform.json');
const LANDFORM_DATA = JSON.parse(fs.readFileSync(LANDFORM_FILE, 'utf8'));
const LANDFORM_TYPES = Object.keys(LANDFORM_DATA).filter(k => k !== 'ids');
const LANDFORM_CN_MAP = LANDFORM_DATA.ids || {};

// 加载职业数据
const CAREER_FILE = path.join(__dirname, '..', 'start', 'career.json');
const CAREER_DATA = JSON.parse(fs.readFileSync(CAREER_FILE, 'utf8'));
const CAREER_LIST = Object.keys(CAREER_DATA).filter(k => k !== 'ids');
const CAREER_CN_MAP = {};
for (const [k, name] of Object.entries(CAREER_DATA.ids || {})) {
  CAREER_CN_MAP[parseInt(k)] = name;
}

// 加载爱好数据
const HOBBY_FILE = path.join(__dirname, '..', 'start', 'hobby.json');
const HOBBY_DATA = JSON.parse(fs.readFileSync(HOBBY_FILE, 'utf8'));
const HOBBY_LIST = Object.keys(HOBBY_DATA).filter(k => k !== 'ids');
const HOBBY_CN_MAP = {};
for (const [k, name] of Object.entries(HOBBY_DATA.ids || {})) {
  HOBBY_CN_MAP[parseInt(k)] = name;
}

// 加载场所数据
const VENUES_FILE = path.join(__dirname, '..', 'start', 'venues.json');
const VENUES_DATA = JSON.parse(fs.readFileSync(VENUES_FILE, 'utf8'));
const VENUES_LIST = VENUES_DATA.venues || [];
const VENUES_CN_MAP = {};
for (const [k, name] of Object.entries(VENUES_DATA.ids || {})) {
  VENUES_CN_MAP[parseInt(k)] = name;
}

// 加载建筑结构数据
const BUILDING_FILE = path.join(__dirname, '..', 'start', 'building_structure.json');
const BUILDING_DATA = JSON.parse(fs.readFileSync(BUILDING_FILE, 'utf8'));
const BUILDING_CN_MAP = {};
for (const [k, name] of Object.entries(BUILDING_DATA.ids || {})) {
  BUILDING_CN_MAP[parseInt(k)] = name;
}

// 确保存档根目录存在
if (!fs.existsSync(SAVE_ROOT)) {
  fs.mkdirSync(SAVE_ROOT, { recursive: true });
  console.log(`[存档] 创建存档根目录: ${SAVE_ROOT}`);
}

// ==================== 玩家当前游戏会话缓存 ====================

/**
 * 玩家当前游戏会话缓存（内存）
 * 仅用于缓存正在进行的游戏状态，便于快速读写
 * 持久化通过本地存档文件（/api/game/save）实现
 *
 * 结构：Map<username, PlayerState>
 */
const playerStateCache = new Map();

/**
 * 创建默认的玩家状态对象（新游戏初始值）
 * @returns {object} 默认游戏状态
 */
function createDefaultPlayerState() {
  return {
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
      head:      { hp: 100, status: 0 },
      body:      { hp: 100, status: 0 },
      leftArm:   { hp: 100, hand: { hp: 100, status: 0 } },
      rightArm:  { hp: 100, hand: { hp: 100, status: 0 } },
      leftLeg:   { hp: 100, foot: { hp: 100, status: 0 } },
      rightLeg:  { hp: 100, foot: { hp: 100, status: 0 } }
    },
    gameMode: '',
    magnitude: 0,
    depth: 0,
    distance: 0,
    fault: '',
    ifbigs: false,
    vs30: 0,
    landform: '',
    weather: '',
    doppler: 0.0,
    earthquakeDuration: 0.0,
    earthquakeIntensity: 0.0,
    buildingHeight: 0,
    playerHeight: 0,
    playerOccupation: [],
    playerHobby: [],
    playerLocation: 0,
    playerBuildingStructure: 0,
    startTime: '',
    nowTime: '',
    round: 1,
    isCompleted: false,
    eventHistory: [],
    pWaveTime: 0,
    sWaveTime: 0,
    warningDelay: 0
  };
}

function getPlayerState(username) {
  return playerStateCache.get(username) || null;
}

function setPlayerState(username, state) {
  playerStateCache.set(username, state);
  console.log(`[缓存] 玩家 ${username} 的会话状态已更新`);
}

/**
 * 生成断层/地貌/天气/多普勒/超剪切/职业/爱好数据
 * (内联自 start/Start_process_function/5.js)
 */
function generateFaultData() {
  const FAULT_TYPES = ["Normal", "reverse", "Strikeslip"];
  const Fault = FAULT_TYPES[Math.floor(Math.random() * FAULT_TYPES.length)];
  const Landform = LANDFORM_TYPES[Math.floor(Math.random() * LANDFORM_TYPES.length)];
  const WEATHER_TYPES = ["HeavyRain", "Blizzard", "ColdWave", "Typhoon", "HighTemperature", "None"];
  const Weather = WEATHER_TYPES[Math.floor(Math.random() * WEATHER_TYPES.length)];
  const Doppler = Number((Math.random() * 2.00).toFixed(2));
  const Ifbigs = Math.random() < 0.5;
  // 职业：随机抽取 1 个
  const Career = CAREER_DATA[CAREER_LIST[Math.floor(Math.random() * CAREER_LIST.length)]].id;
  // 爱好：每个 20% 概率入选（不设上限，期望值约 0.8）
  const Hobbies = HOBBY_LIST
    .filter(() => Math.random() < 0.20)
    .map(k => HOBBY_DATA[k].id);
  return { Fault, Landform, Weather, Doppler, Ifbigs, Career, Hobbies };
}

// ==================== 本地存档读写 ====================

/**
 * 获取用户存档目录
 * @param {string} username
 * @returns {string}
 */
function getUserSaveDir(username) {
  return path.join(SAVE_ROOT, username);
}

/**
 * 获取单个存档目录（saveId 级）
 * @param {string} username
 * @param {string} saveId
 * @returns {string}
 */
function getSaveDir(username, saveId) {
  return path.join(getUserSaveDir(username), saveId);
}

/**
 * 获取用户 profile 路径
 * @param {string} username
 * @returns {string}
 */
function getUserProfilePath(username) {
  return path.join(getUserSaveDir(username), 'profile.json');
}

/**
 * 读取用户 profile（跨存档通用信息）
 * @param {string} username
 * @returns {object}
 */
function readUserProfile(username) {
  const p = getUserProfilePath(username);
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return { achievements: [] };
  }
}

/**
 * 写入用户 profile
 * @param {string} username
 * @param {object} data
 */
function writeUserProfile(username, data) {
  const p = getUserProfilePath(username);
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * 从游戏状态同步成就到 profile（合并去重）
 * @param {string} username
 * @param {object} state
 */
function syncAchievementsToProfile(username, state) {
  const gameAchievements = (state.stats && state.stats.achievements) || [];
  if (gameAchievements.length === 0) return;
  const profile = readUserProfile(username);
  const merged = [...new Set([...(profile.achievements || []), ...gameAchievements])];
  if (merged.length !== (profile.achievements || []).length) {
    profile.achievements = merged;
    writeUserProfile(username, profile);
  }
}

/**
 * 写入存档到本地（多存档 + 快照）
 * 目录结构：save/<username>/<saveId>/latest.json + meta.json + snapshots/<timestamp>/worddata.json
 * @param {string} username
 * @param {object} state
 * @param {function} callback(err, saveId, createdAt)
 */
function writeLocalSave(username, state, callback) {
  // 新游戏没有 saveId 时生成一个
  if (!state.saveId) {
    state.saveId = `${username}_${Date.now()}`;
  }
  const saveId = state.saveId;
  const saveDir = getSaveDir(username, saveId);
  const latestPath = path.join(saveDir, 'latest.json');
  const metaPath = path.join(saveDir, 'meta.json');
  const snapshotName = `${username}_${Date.now()}`;
  const snapshotDir = path.join(saveDir, 'snapshots', snapshotName);
  const snapshotPath = path.join(snapshotDir, 'worddata.json');

  // 分离 worddata 和 playerdata
  const worddataKeys = [
    'gameMode', 'magnitude', 'depth', 'distance', 'fault', 'ifbigs',
    'vs30', 'landform', 'weather', 'doppler', 'earthquakeDuration', 'earthquakeIntensity',
    'rrup', 'buildingHeight', 'playerHeight', 'playerOccupation', 'playerHobby',
    'playerLocation', 'playerBuildingStructure', 'buildingCollapsed',
    'startTime', 'nowTime', 'elapsedMinutes', 'round', 'isCompleted', 'eventHistory',
    'pWaveTime', 'sWaveTime', 'warningDelay',
    'eewReceived', 'lastChoiceIndex', 'lastChoiceText', 'eewDecisions', 'saveId',
    'endingReport'
  ];
  const playerdataKeys = ['stats', 'diseases', 'limbs'];

  const worddata = {};
  const playerdata = {};
  for (const key of worddataKeys) worddata[key] = state[key] !== undefined ? state[key] : null;
  for (const key of playerdataKeys) playerdata[key] = state[key] !== undefined ? state[key] : null;

  const content = JSON.stringify({ worddata, playerdata }, null, 2);

  // 创建快照目录
  fs.mkdir(snapshotDir, { recursive: true }, (err) => {
    if (err) {
      console.error(`[存档] 创建目录失败:`, err.message);
      if (callback) callback(err);
      return;
    }

    // 1. 写入快照（保留历史）
    fs.writeFile(snapshotPath, content, 'utf8', (err) => {
      if (err) console.error(`[存档] 快照写入失败:`, err.message);

      // 2. 覆盖写入 latest.json
      fs.writeFile(latestPath, content, 'utf8', (err) => {
        if (err) {
          console.error(`[存档] latest 写入失败:`, err.message);
          if (callback) callback(err);
          return;
        }

        // 3. 更新 meta.json（保留原始 createdAt）
        let createdAt = new Date().toISOString();
        try {
          const existingMeta = fs.readFileSync(metaPath, 'utf8');
          const parsed = JSON.parse(existingMeta);
          if (parsed.createdAt) createdAt = parsed.createdAt;
        } catch (e) {}
        const meta = {
          saveId,
          createdAt,
          updatedAt: new Date().toISOString(),
          round: state.round || 1,
          gameMode: state.gameMode || '',
          isCompleted: !!state.isCompleted,
          endingReport: state.endingReport ? {
            alive: state.endingReport.alive,
            score: state.endingReport.score,
            scoreLabel: state.endingReport.scoreLabel,
            survivalTime: state.endingReport.survivalTime,
            round: state.endingReport.round
          } : null
        };
        fs.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf8', (err) => {
          if (err) console.error(`[存档] meta 写入失败:`, err.message);
          console.log(`[存档] 写入成功: ${saveId} (快照: ${snapshotName})`);
          if (callback) callback(null, saveId, meta.createdAt);
        });
      });
    });
  });
}

/**
 * 读取单个存档（从 latest.json）
 * @param {string} username
 * @param {string} saveId
 * @param {function} callback(err, state, meta)
 */
function readLocalSave(username, saveId, callback) {
  const saveDir = getSaveDir(username, saveId);
  const latestPath = path.join(saveDir, 'latest.json');
  fs.readFile(latestPath, 'utf8', (err, content) => {
    if (err) {
      console.error(`[存档] 读取失败:`, err.message);
      callback(err);
      return;
    }
    try {
      const data = JSON.parse(content);
      const worddata = data.worddata || {};
      const playerdata = data.playerdata || {};
      const state = { ...worddata, ...playerdata };
      // 读取 meta.json
      const metaPath = path.join(saveDir, 'meta.json');
      let meta = { saveId };
      try {
        const metaContent = fs.readFileSync(metaPath, 'utf8');
        meta = JSON.parse(metaContent);
      } catch (e) {}
      console.log(`[存档] 读取成功: ${saveId}`);
      callback(null, state, meta);
    } catch (e) {
      console.error(`[存档] 解析失败:`, e.message);
      callback(e);
    }
  });
}

/**
 * 列出用户所有存档（从 meta.json 读取）
 * @param {string} username
 * @param {function} callback(err, saves)
 *   saves: [{ saveId, createdAt, updatedAt, round, gameMode, isCompleted }]
 */
function listUserSaves(username, callback) {
  const userDir = getUserSaveDir(username);
  if (!fs.existsSync(userDir)) {
    return callback(null, []);
  }
  fs.readdir(userDir, { withFileTypes: true }, (err, entries) => {
    if (err) {
      console.error(`[存档列表] 读取失败:`, err.message);
      return callback(err);
    }
    const saves = [];
    let pending = 0;
    if (entries.length === 0) return callback(null, []);

    entries.forEach(entry => {
      if (!entry.isDirectory()) return;
      pending++;
      const saveId = entry.name;
      const metaPath = path.join(userDir, saveId, 'meta.json');
      fs.readFile(metaPath, 'utf8', (err, content) => {
        if (err) {
          // 兼容旧格式存档（无 meta.json，读 worddata.json）
          const oldPath = path.join(userDir, saveId, 'worddata.json');
          fs.readFile(oldPath, 'utf8', (err2, oldContent) => {
            if (!err2) {
              try {
                const data = JSON.parse(oldContent);
                const wd = data.worddata || {};
                const stat = fs.statSync(oldPath);
                saves.push({
                  saveId,
                  createdAt: stat.birthtime.toISOString(),
                  updatedAt: stat.mtime.toISOString(),
                  round: wd.round || 1,
                  gameMode: wd.gameMode || '',
                  isCompleted: !!wd.isCompleted
                });
              } catch (e) {}
            }
            checkDone();
          });
          return;
        }
        try {
          const meta = JSON.parse(content);
          saves.push(meta);
        } catch (e) {}
        checkDone();
      });
    });

    // 如果没有子目录，直接返回空列表
    if (pending === 0) return callback(null, []);

    function checkDone() {
      pending--;
      if (pending === 0) {
        // 按更新时间倒序
        saves.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        callback(null, saves);
      }
    }
  });
}

/**
 * 删除存档
 * @param {string} username
 * @param {string} saveId
 * @param {function} callback(err)
 */
function deleteLocalSave(username, saveId, callback) {
  const dir = getSaveDir(username, saveId);
  fs.rm(dir, { recursive: true, force: true }, (err) => {
    if (err) {
      console.error(`[存档] 删除失败:`, err.message);
      if (callback) callback(err);
    } else {
      console.log(`[存档] 删除成功: ${saveId}`);
      if (callback) callback(null);
    }
  });
}

/**
 * 获取最新存档（按更新时间）
 * @param {string} username
 * @param {function} callback(err, state, meta)
 */
function getLatestSave(username, callback) {
  listUserSaves(username, (err, saves) => {
    if (err) return callback(err);
    if (saves.length === 0) return callback(null, null, null);
    const latest = saves[0];
    readLocalSave(username, latest.saveId, (err, state, meta) => {
      if (err) return callback(err);
      callback(null, state, meta);
    });
  });
}

// ==================== MIME类型映射 ====================

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// ==================== 工具函数 ====================

function generateToken(username) {
  const timestamp = Date.now();
  console.log(`[Token] 为用户 ${username} 生成Token，时间戳: ${timestamp}`);
  const signature = crypto
    .createHmac('sha256', SECRET_KEY)
    .update(username + timestamp)
    .digest('hex');
  const token = Buffer.from(`${username}:${timestamp}:${signature}`).toString('base64');
  return token;
}

function validateToken(token) {
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf-8');
    const parts = decoded.split(':');
    if (parts.length !== 3) {
      console.log(`[Token验证] 格式错误`);
      return null;
    }
    const [username, timestamp, signature] = parts;
    const expectedSignature = crypto
      .createHmac('sha256', SECRET_KEY)
      .update(username + timestamp)
      .digest('hex');
    if (signature !== expectedSignature) {
      console.log(`[Token验证] 签名不匹配`);
      return null;
    }
    const tokenAge = Date.now() - parseInt(timestamp);
    if (tokenAge > TOKEN_EXPIRE_MS) {
      console.log(`[Token验证] Token已过期`);
      return null;
    }
    return username;
  } catch (e) {
    console.error(`[Token验证] 异常: ${e.message}`);
    return null;
  }
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function getUsernameFromToken(req) {
  const token = req.headers['authorization']?.replace('Bearer ', '');
  if (!token) return null;
  return validateToken(token);
}

function getTimestamp() {
  return new Date().toISOString();
}

// 允许的来源列表（生产环境应限制为具体域名）
const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://45.207.197.231:3000'  // 云服务器地址
];

// 请求级 origin 缓存（在 handleAPI 入口设置）
let currentOrigin = '';

function sendJson(res, status, obj) {
  const allowOrigin = ALLOWED_ORIGINS.includes(currentOrigin) ? currentOrigin : ALLOWED_ORIGINS[0];
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': allowOrigin
  });
  res.end(JSON.stringify(obj));
}

// ==================== AI 事件生成 ====================

function loadAICache() {
  if (!fs.existsSync(AI_CACHE_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(AI_CACHE_FILE, 'utf8')); }
  catch (e) { return []; }
}

function saveAICache(events) {
  const dir = path.dirname(AI_CACHE_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(AI_CACHE_FILE, JSON.stringify(events, null, 2), 'utf8');
}

function buildAIPrompt(state) {
  const stats = state.stats || {};
  const landformCN = LANDFORM_CN_MAP[state.landform] || state.landform || '未知';
  const weatherCN = { HeavyRain:'暴雨', Blizzard:'暴风雪', ColdWave:'寒潮', Typhoon:'台风', HighTemperature:'高温', None:'无' }[state.weather] || '无';

  // 读取已发生事件的完整内容，构建叙事上下文
  let eventContext = '';
  const eventHistoryIds = (state.eventHistory || []).slice(-4);
  if (eventHistoryIds.length > 0) {
    try {
      const EVENT_FILE = path.join(__dirname, '..', 'event', 'event.json');
      const allEvents = JSON.parse(fs.readFileSync(EVENT_FILE, 'utf8'));
      const eventMap = {};
      for (const e of allEvents) eventMap[e.id] = e;
      const lines = [];
      const lastIdx = eventHistoryIds.length - 1;
      for (let i = 0; i < eventHistoryIds.length; i++) {
        const id = eventHistoryIds[i];
        const ev = eventMap[id];
        if (!ev) continue;
        lines.push(`#${id}《${ev.title}》：${ev.text || ''}`);
        // 仅最后一次事件附加玩家选择
        if (i === lastIdx && state.lastChoiceText) {
          lines.push(`  → 玩家选择：${state.lastChoiceText}`);
        }
      }
      eventContext = '已发生事件：\n' + lines.join('\n');
    } catch (e) { console.error('[AI] 读取事件历史失败:', e); }
  }

  return `你是一个地震灾害逃生模拟器的内容作家。请根据当前游戏状态，生成一个 JSON 事件。

【当前情景】
${landformCN}地区发生了M${state.magnitude || 0}级地震，当前烈度${state.earthquakeIntensity || 0}度，震中距${state.distance || 0}km。
天气：${weatherCN}。
玩家此时在一栋建筑内部，刚刚经历了一轮强烈震动。
${eventContext}
玩家当前状态：生命${stats.life || 100} 体力${stats.stamina || 100} 恐慌${stats.panic || 0} 健康${stats.health || 100}
回合：第${state.round || 1}回合

【返回格式——必须严格遵循以下 JSON 结构】
{
  "title": "余震突袭",
  "text": "主震刚停，脚下的楼板又一次剧烈抖动。天花板的裂缝像蛛网般迅速扩大，一块水泥板在你头顶咯吱作响，随时可能坠落。",
  "choices": [
    {
      "text": "立刻滚向墙角三角区",
      "effects": { "stamina": -5, "panic": -10, "limb_body_hp": -3 }
    },
    {
      "text": "举起背包护住头部原地蹲下",
      "effects": { "stamina": -2, "panic": 5, "limb_head_hp": -2 }
    },
    {
      "text": "冲向门口试图逃离房间",
      "effects": { "stamina": -15, "panic": 10, "life": -8 }
    }
  ]
}

【要求】
1. 事件必须是震后场景：余震、坍塌、煤气泄漏、火灾、被困者呼救、逃生受阻等。禁止旅行/社交/探索类内容
2. 结合天气（${weatherCN}）增加难度，结合地貌（${landformCN}）增加特色
3. 效果数值绝对值不超过20，2-3个选项各有利弊
4. 效果字段可用：stamina, panic, health, life, limb_head_hp, limb_body_hp, limb_leftArm_hp, limb_rightArm_hp, limb_leftLeg_hp, limb_rightLeg_hp
5. 只返回上面示例格式的 JSON，不要任何额外文字`;
}

function callAIAPI(prompt, callback) {
  const body = JSON.stringify({
    model: AI_CONFIG.model,
    messages: [
      { role: 'system', content: '你是一个地震灾害模拟器的事件生成器。只返回JSON，不要任何解释或markdown包裹。' },
      { role: 'user', content: prompt }
    ],
    thinking: { type: 'disabled' },
    max_tokens: AI_CONFIG.max_tokens,
    temperature: AI_CONFIG.temperature
  });

  console.log('\n========== AI 请求 ==========');
  console.log('Model:', AI_CONFIG.model);
  console.log('URL:', 'https://' + AI_CONFIG.base_url + AI_CONFIG.api_path);
  console.log('--- Prompt ---');
  console.log(prompt);
  console.log('--- Request body ---');
  console.log(body);
  console.log('==============================\n');

  const options = {
    hostname: AI_CONFIG.base_url,
    path: AI_CONFIG.api_path,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + AI_CONFIG.api_key,
      'Content-Length': Buffer.byteLength(body)
    },
    timeout: AI_CONFIG.timeout_ms
  };

  const req = https.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const result = JSON.parse(data);
        if (result.error) {
          callback({ error: 'API错误: ' + (result.error.message || JSON.stringify(result.error)) });
          return;
        }
        const content = result.choices && result.choices[0] && result.choices[0].message
          ? result.choices[0].message.content.trim()
          : '';
        if (!content) {
          console.error('[AI] 返回为空，原始响应:', data);
          callback({ error: 'AI 返回为空' });
          return;
        }
        console.log('\n========== AI 响应 ==========');
        console.log('原始内容 (' + content.length + ' 字符):');
        console.log(content);
        console.log('==============================\n');
        let event = null;
        try { event = JSON.parse(content); }
        catch (e) {
          // 尝试提取 code block
          const match = content.match(/```(?:json)?\s*([\s\S]*?)```/) || content.match(/(\{[\s\S]*\})/);
          if (match) {
            try { event = JSON.parse(match[1].trim()); }
            catch (e2) { console.error('[AI] 解析失败，原始内容:', content.slice(0, 500)); callback({ error: '无法解析AI返回的JSON: ' + content.slice(0, 200) }); return; }
          } else {
            console.error('[AI] 未找到JSON，原始内容:', content.slice(0, 500));
            callback({ error: '无法解析AI返回的JSON: ' + content.slice(0, 200) }); return;
          }
        }
        if (!event || !event.title || !event.text) {
          console.error('[AI] 缺少字段，解析结果:', JSON.stringify(event).slice(0, 300));
          callback({ error: 'AI 生成的事件缺少标题或描述' }); return;
        }
        console.log('--- 解析后的事件对象 ---');
        console.log(JSON.stringify(event, null, 2));
        console.log('=========================\n');
        callback(null, event);
      } catch (e) {
        callback({ error: '解析响应失败: ' + e.message });
      }
    });
  });

  req.on('error', (e) => callback({ error: '网络错误: ' + e.message }));
  req.on('timeout', () => { req.destroy(); callback({ error: 'AI 请求超时' }); });
  req.write(body);
  req.end();
}

function sanitizeAIEvent(raw, state) {
  const nextId = Date.now() % 100000 + 20000;
  // 兼容 AI 可能返回中文键名
  const title = raw.title || raw['标题'] || raw['事件标题'] || '未命名事件';
  const text = raw.text || raw['描述'] || raw['事件描述'] || raw['内容'] || '';
  const choices = raw.choices || raw['选项'] || raw['options'] || [];
  const clean = {
    id: nextId,
    event: 'limited',
    time: state.round || 1,
    title: String(title).slice(0, 50),
    text: String(text).slice(0, 200),
    required_events: [],
    illegal_preceding_id: [],
    achievement: null,
    restricted_terrain: [],
    restricted_location: [],
    call_function: '',
    startup: false,
    required_career: [],
    required_hobby: [],
    required_weather: [],
    required_landform: [],
    required_building: [],
    choices: []
  };
  const rawChoices = Array.isArray(choices) ? choices.slice(0, 3) : [];
  for (const ch of rawChoices) {
    const effects = {};
    const eff = ch.effects || ch['效果'] || ch['effect'] || {};
    if (eff && typeof eff === 'object') {
      for (const [k, v] of Object.entries(eff)) {
        const val = parseInt(v) || 0;
        if (Math.abs(val) <= 30) effects[k] = val;
      }
    }
    clean.choices.push({
      text: String(ch.text || ch['选项'] || '继续').slice(0, 60),
      effects: effects,
      next_event: null
    });
  }
  if (clean.choices.length === 0) {
    clean.choices.push({ text: '继续前进', effects: {}, next_event: null });
  }
  return clean;
}

// ==================== API处理 ====================

function handleAPI(url, data, res, req) {
  // 设置当前请求的 origin（供 sendJson 使用）
  currentOrigin = req.headers.origin || '';

  res.setHeader('Content-Type', 'application/json');
  const allowOrigin = ALLOWED_ORIGINS.includes(currentOrigin) ? currentOrigin : ALLOWED_ORIGINS[0];
  res.setHeader('Access-Control-Allow-Origin', allowOrigin);

  console.log(`\n========== [${getTimestamp()}] API请求 ==========`);
  console.log(`[请求] ${req.method} ${url}`);

  // ==================== 用户注册 ====================
  if (url === '/api/register') {
    const { username, password } = data;
    if (!username || !password) return sendJson(res, 200, { success: false, message: '请输入用户名和密码' });
    if (username.length < 3) return sendJson(res, 200, { success: false, message: '用户名至少3位' });
    if (password.length < 6) return sendJson(res, 200, { success: false, message: '密码至少6位' });

    const hashedPassword = hashPassword(password);
    db.run(
      'INSERT INTO users (username, password) VALUES (?, ?)',
      [username, hashedPassword],
      function(err) {
        if (err) {
          console.log(`[注册] 失败: ${err.message}`);
          sendJson(res, 200, { success: false, message: '用户名已存在' });
        } else {
          console.log(`[注册] 成功: ${username}`);
          const token = generateToken(username);
          // 创建用户存档目录
          fs.mkdir(getUserSaveDir(username), { recursive: true }, () => {});
          sendJson(res, 200, { success: true, message: '注册成功', token, username });
        }
      }
    );

  // ==================== 用户登录 ====================
  } else if (url === '/api/login') {
    const { username, password } = data;
    if (!username || !password) return sendJson(res, 200, { success: false, message: '请输入用户名和密码' });

    const hashedPassword = hashPassword(password);
    db.get(
      'SELECT * FROM users WHERE username = ? AND password = ?',
      [username, hashedPassword],
      (err, row) => {
        if (row) {
          console.log(`[登录] 成功: ${username}`);
          const token = generateToken(username);
          if (!playerStateCache.has(username)) {
            playerStateCache.set(username, createDefaultPlayerState());
          }
          sendJson(res, 200, { success: true, message: '登录成功', token, username });
        } else {
          console.log(`[登录] 失败: ${username}`);
          sendJson(res, 200, { success: false, message: '用户名或密码错误' });
        }
      }
    );

  // ==================== 列出所有存档 ====================
  } else if (url === '/api/game/saves') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    listUserSaves(username, (err, saves) => {
      if (err) return sendJson(res, 500, { error: '查询失败' });
      sendJson(res, 200, { success: true, saves });
    });

  // ==================== 读取用户 profile ====================
  } else if (url === '/api/game/profile') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    const profile = readUserProfile(username);
    sendJson(res, 200, { success: true, profile });

  // ==================== 检查是否有存档（用于弹窗提示） ====================
  } else if (url === '/api/game/has-save') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    listUserSaves(username, (err, saves) => {
      if (err) return sendJson(res, 500, { error: '查询失败' });
      if (saves.length === 0) return sendJson(res, 200, { hasSave: false });
      sendJson(res, 200, { hasSave: true, saves });
    });

  // ==================== 加载指定存档 ====================
  } else if (url === '/api/game/load') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    const { saveId } = data;
    if (!saveId) return sendJson(res, 400, { error: '缺少存档ID' });
    readLocalSave(username, saveId, (err, state, meta) => {
      if (err) return sendJson(res, 404, { error: '存档不存在' });
      setPlayerState(username, state);
      sendJson(res, 200, { success: true, state, meta });
    });

  // ==================== 获取存档信息 ====================
  } else if (url === '/api/game/save-info') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    getLatestSave(username, (err, state, meta) => {
      if (err) return sendJson(res, 500, { error: '查询失败' });
      if (!state) return sendJson(res, 200, { hasSave: false });
      sendJson(res, 200, {
        hasSave: true,
        username: username,
        saveId: meta.saveId,
        round: state.round || 1,
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt
      });
    });

  // ==================== 开始新游戏 ====================
  } else if (url === '/api/game/start') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });

    const { gameMode, custom } = data;
    if (!gameMode || !['Random', 'Custom', 'History'].includes(gameMode)) {
      return sendJson(res, 400, { error: '无效的游戏模式' });
    }

    console.log(`[游戏开始] 用户: ${username}, 模式: ${gameMode}${custom ? ' (自定义)' : ''}`);

    const state = createDefaultPlayerState();
    state.gameMode = gameMode;
    state.startTime = Math.floor(Math.random() * 1440);  // 随机开局时间：0-1439 分钟
    state.elapsedMinutes = 0;
    // 计算初始显示时间
    const startHH = String(Math.floor(state.startTime / 60)).padStart(2, '0');
    const startMM = String(state.startTime % 60).padStart(2, '0');
    state.nowTime = `第1天 ${startHH}:${startMM}`;

    // ============== 科学管道：生成全部地震参数 ==============
    console.log(`\n┌─────────────────────────────────────────┐`);
    console.log(`│  🔬 科学管道启动                         │`);
    console.log(`├─────────────────────────────────────────┤`);
    console.log(`│  用户    │ ${username}`);
    console.log(`│  模式    │ ${state.gameMode}`);

    // 历史模式：读取真实历史地震参数（汶川地震 2008-05-12）
    let historyEQ = null;
    if (gameMode === 'History') {
      try {
        const historySettingsPath = path.join(__dirname, '..', 'history', '20080512', 'settings.json');
        const historySettings = JSON.parse(fs.readFileSync(historySettingsPath, 'utf8'));
        historyEQ = historySettings.earthquake || null;
        console.log(`│  📜 历史模式：汶川地震 2008-05-12`);
      } catch (e) {
        console.error('[历史模式] 读取设置失败:', e.message);
      }
    }

    // 1.js - 震级（历史模式用真实震级，自定义模式用用户指定值）
    state.magnitude = (historyEQ && historyEQ.magnitude)
      ? historyEQ.magnitude
      : (custom && custom.magnitude != null ? custom.magnitude : generateMagnitude());

    // 2.js - 震源深度
    state.depth = (historyEQ && historyEQ.depth)
      ? historyEQ.depth
      : (custom && custom.depth != null ? custom.depth : sampleDepth(1)[0]);

    // 5.js - 断层/地貌/天气/多普勒/超剪切/职业/爱好
    const faultData = generateFaultData();
    // 历史模式用真实断层类型
    state.fault = (historyEQ && historyEQ.fault)
      ? historyEQ.fault
      : (custom && custom.fault ? custom.fault : faultData.Fault);
    // 地貌/天气/多普勒/超剪切：自定义可覆盖
    state.landform  = custom && custom.landform  ? custom.landform  : faultData.Landform;
    state.weather   = custom && custom.weather   ? custom.weather   : faultData.Weather;
    state.doppler   = custom && custom.doppler != null ? custom.doppler : faultData.Doppler;
    state.ifbigs    = custom && custom.ifbigs != null
      ? (custom.ifbigs === 1 || custom.ifbigs === true)
      : faultData.Ifbigs;
    // 职业/爱好：自定义可覆盖（爱好单选，不同于随机模式可多选）
    state.playerOccupation = custom && custom.career != null ? [custom.career] : [faultData.Career];
    state.playerHobby      = custom && custom.hobby  != null ? [custom.hobby]  : faultData.Hobbies;

    // 4.js - Vs30
    state.vs30 = custom && custom.vs30 != null ? custom.vs30 : randVs30(1)[0];

    // 3.js - 震中距 (依赖震级+深度)
    state.distance = custom && custom.distance != null ? custom.distance : sampleDis(state.magnitude, state.depth);

    // 6.js - 持时+烈度 (依赖全部参数)
    state.earthquakeDuration = Number(sampleEarthquakeDuration({
      Magnitude: state.magnitude, Distance: state.distance, Vs30: state.vs30,
      Fault: state.fault, Doppler: state.doppler, Ifbigs: state.ifbigs, Landform: state.landform
    }).toFixed(2));
    state.earthquakeIntensity = Number(sampleEarthquakeIntensity({
      Magnitude: state.magnitude, Depth: state.depth, Distance: state.distance,
      Vs30: state.vs30, Landform: state.landform, Fault: state.fault, Ifbigs: state.ifbigs
    }).toFixed(2));

    // 7. 断层距计算（基于 Wells & Coppersmith 1994）
    state.rrup = Number(calcRrup({
      Magnitude: state.magnitude, Distance: state.distance, Depth: state.depth,
      Fault: state.fault, Doppler: state.doppler
    }).toFixed(2));

    // ============== 地震预警：P波/S波到达时间 ==============
    const P_WAVE_SPEED = 5.5;  // km/s
    const S_WAVE_SPEED = 3.5;  // km/s
    state.pWaveTime = Number((state.distance / P_WAVE_SPEED).toFixed(1));
    state.sWaveTime = Number((state.distance / S_WAVE_SPEED).toFixed(1));
    state.warningDelay = 3 + Math.floor(Math.random() * 3); // 3~5秒
    const eewAvailable = state.pWaveTime > state.warningDelay;

    // ============== 玩家位置与建筑结构 ==============
    // 自定义模式指定了场所时直接使用，否则随机
    let venue;
    if (custom && custom.location != null) {
      venue = VENUES_LIST.find(v => v.id === custom.location);
      if (!venue) venue = VENUES_LIST[0];  // 容错
    } else {
      venue = VENUES_LIST[Math.floor(Math.random() * VENUES_LIST.length)];
    }
    state.playerLocation = venue.id;

    if (venue.building_structures && venue.building_structures.length > 0) {
      // 建筑结构：自定义可覆盖
      if (custom && custom.structure != null) {
        state.playerBuildingStructure = custom.structure;
      } else {
        state.playerBuildingStructure = venue.building_structures[
          Math.floor(Math.random() * venue.building_structures.length)
        ];
      }
      // 建筑高度：自定义可覆盖
      if (custom && custom.buildingHeight != null) {
        state.buildingHeight = custom.buildingHeight;
      } else {
        const [minF, maxF] = venue.floor_range;
        state.buildingHeight = Math.floor(Math.random() * (maxF - minF + 1)) + minF;
      }
    } else {
      // 室外场所：忽略自定义建筑参数（保持一致性）
      state.playerBuildingStructure = 0;
      state.buildingHeight = 0;
    }
    // 玩家所在楼层：自定义可覆盖，但不超过建筑高度
    if (custom && custom.playerHeight != null) {
      state.playerHeight = Math.min(custom.playerHeight, state.buildingHeight);
    } else {
      state.playerHeight = state.buildingHeight > 0
        ? Math.floor(Math.random() * state.buildingHeight) + 1
        : 0;
    }

    // 汇总输出
    const faultCN = { Normal:'正断层', reverse:'逆断层', Strikeslip:'走滑断层' }[state.fault] || state.fault;
    const landCN  = LANDFORM_CN_MAP[state.landform] || state.landform;
    const weatherCN = { HeavyRain:'暴雨', Blizzard:'暴风雪', ColdWave:'寒潮', Typhoon:'台风', HighTemperature:'高温', None:'无' }[state.weather] || state.weather;
    const careerCN = CAREER_CN_MAP[state.playerOccupation[0]] || state.playerOccupation[0];
    const hobbyCN  = state.playerHobby.length > 0
      ? state.playerHobby.map(id => HOBBY_CN_MAP[id] || id).join('、')
      : '无';

    console.log(`├─────────────────────────────────────────┤`);
    console.log(`│  震级    │ M ${String(state.magnitude).padEnd(3)}`);
    console.log(`│  烈度    │ ${String(state.earthquakeIntensity).padEnd(3)} 度 (中国标准)`);
    console.log(`│  深度    │ ${String(state.depth).padEnd(3)} km`);
    console.log(`│  震中距  │ ${String(state.distance).padEnd(4)} km`);
    console.log(`│  断层距  │ ${String(state.rrup).padEnd(4)} km`);
    console.log(`│  持时    │ ${String(state.earthquakeDuration).padEnd(4)} s (D5-95)`);
    console.log(`│  断层    │ ${faultCN}`);
    console.log(`│  地貌    │ ${landCN}`);
    console.log(`│  天气    │ ${weatherCN}`);
    console.log(`│  Vs30    │ ${String(state.vs30).padEnd(4)} m/s`);
    console.log(`│  多普勒  │ ${String(state.doppler).padEnd(3)}`);
    console.log(`│  超剪切  │ ${state.ifbigs ? '是 ⚡' : '否'}`);
    console.log(`│  职业    │ ${careerCN}`);
    console.log(`│  爱好    │ ${hobbyCN}`);
    console.log(`│  场所    │ ${VENUES_CN_MAP[state.playerLocation] || state.playerLocation}`);
    console.log(`│  建筑    │ ${BUILDING_CN_MAP[state.playerBuildingStructure] || '室外'}`);
    console.log(`│  楼层    │ ${state.buildingHeight || '室外'} 层`);
    console.log(`├─────────────────────────────────────────┤`);
    console.log(`│  预警    │ ${eewAvailable ? '可用 ✅' : '盲区 ❌'}`);
    if (eewAvailable) {
      console.log(`│  P波    │ ${String(state.pWaveTime).padEnd(4)} s (${P_WAVE_SPEED} km/s)`);
      console.log(`│  S波    │ ${String(state.sWaveTime).padEnd(4)} s (${S_WAVE_SPEED} km/s)`);
      console.log(`│  预警延迟│ ${String(state.warningDelay).padEnd(4)} s`);
      console.log(`│  决策时间│ ${String((state.sWaveTime - state.warningDelay).toFixed(1)).padEnd(4)} s`);
    }
    console.log(`├─────────────────────────────────────────┤`);
    console.log(`│  开档时间│ ${state.startTime}`);
    console.log(`│  回合    │ ${state.round}`);
    console.log(`└─────────────────────────────────────────┘\n`);

    setPlayerState(username, state);
    // 写入本地存档
    writeLocalSave(username, state, (err, saveId) => {
      if (err) return sendJson(res, 500, { error: '保存失败' });
      sendJson(res, 200, { success: true, state, saveId });
    });

  // ==================== 获取当前会话状态 ====================
  } else if (url === '/api/game/state') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });

    let state = getPlayerState(username);
    if (!state) {
      getLatestSave(username, (err, loadedState) => {
        if (err || !loadedState) {
          state = createDefaultPlayerState();
        } else {
          state = loadedState;
        }
        setPlayerState(username, state);
        sendJson(res, 200, { success: true, state });
      });
    } else {
      sendJson(res, 200, { success: true, state });
    }

  // ==================== 更新当前会话状态（同步到缓存） ====================
  } else if (url === '/api/game/update') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    const { state: newState } = data;
    if (!newState) return sendJson(res, 400, { error: '缺少状态数据' });
    setPlayerState(username, newState);
    sendJson(res, 200, { success: true });

  // ==================== 保存存档（写入本地文件） ====================
  } else if (url === '/api/game/save') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    const state = data.state || getPlayerState(username);
    if (!state) return sendJson(res, 400, { error: '无游戏状态' });
    if (data.state) setPlayerState(username, state);
    writeLocalSave(username, state, (err, saveId) => {
      if (err) return sendJson(res, 500, { error: '保存失败' });
      // 同步成就到 profile
      syncAchievementsToProfile(username, state);
      sendJson(res, 200, { success: true, saveId });
    });

  // ==================== 结档（标记 isCompleted + 保存结束报告） ====================
  } else if (url === '/api/game/complete') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    // 接收前端传来的最终 state（含 endingReport）
    const state = data.state || getPlayerState(username) || createDefaultPlayerState();
    state.isCompleted = true;
    setPlayerState(username, state);
    writeLocalSave(username, state, (err, saveId) => {
      if (err) return sendJson(res, 500, { error: '结档失败' });
      // 同步成就到 profile
      syncAchievementsToProfile(username, state);
      sendJson(res, 200, { success: true, saveId });
    });

  // ==================== 删除存档 ====================
  } else if (url === '/api/game/delete-save') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    const { saveId } = data || {};
    if (!saveId) return sendJson(res, 400, { error: '缺少存档ID' });
    deleteLocalSave(username, saveId, (err) => {
      if (err) return sendJson(res, 500, { error: '删除失败' });
      sendJson(res, 200, { success: true });
    });

  // ==================== 清空当前会话缓存 ====================
  } else if (url === '/api/game/clear-session') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    playerStateCache.delete(username);
    sendJson(res, 200, { success: true });

  // ==================== AI 事件生成 ====================
  } else if (url === '/api/game/ai-generate') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });

    const state = data.state || getPlayerState(username);
    if (!state) return sendJson(res, 400, { error: '无游戏状态' });

    console.log(`[AI] 用户 ${username} 请求生成事件 (回合${state.round})`);

    const prompt = buildAIPrompt(state);
    callAIAPI(prompt, (err, rawEvent) => {
      if (err) {
        console.error('[AI] 生成失败:', err.error);
        return sendJson(res, 200, { success: false, error: err.error });
      }
      const cleanEvent = sanitizeAIEvent(rawEvent, state);
      console.log('--- 清洗后的事件对象 ---');
      console.log(JSON.stringify(cleanEvent, null, 2));
      console.log('=========================\n');

      // 写入缓存
      const cache = loadAICache();
      cache.push({
        ...cleanEvent,
        _terrain: state.landform || '',
        _weather: state.weather || '',
        _round: state.round || 1,
        _createdAt: new Date().toISOString()
      });
      saveAICache(cache);

      console.log(`[AI] 事件已生成: #${cleanEvent.id} ${cleanEvent.title}`);
      sendJson(res, 200, { success: true, event: cleanEvent });
    });

  // ==================== 读取 AI 事件缓存 ====================
  } else if (url === '/api/game/ai-cache') {
    const username = getUsernameFromToken(req);
    if (!username) return sendJson(res, 401, { error: '未登录' });
    const cache = loadAICache();
    sendJson(res, 200, { success: true, events: cache });

  // ==================== Token验证 ====================
  } else if (url === '/api/check') {
    const token = req.headers['authorization']?.replace('Bearer ', '');
    if (!token) return sendJson(res, 200, { loggedIn: false });
    const user = validateToken(token);
    if (user) {
      sendJson(res, 200, { loggedIn: true, username: user });
    } else {
      sendJson(res, 200, { loggedIn: false });
    }

  } else {
    console.log(`[错误] 未知API: ${url}`);
    sendJson(res, 404, { message: 'Not Found' });
  }
}

// ==================== HTTP服务器 ====================

const server = http.createServer((req, res) => {
  // 设置当前请求的 origin（供 sendJson 和 CORS 使用）
  currentOrigin = req.headers.origin || '';

  if (req.method === 'OPTIONS') {
    const origin = req.headers.origin || '';
    const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    res.writeHead(200, {
      'Access-Control-Allow-Origin': allowOrigin,
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      try {
        const data = body ? JSON.parse(body) : {};
        handleAPI(req.url, data, res, req);
      } catch (e) {
        console.error(`[解析错误] ${e.message}`);
        sendJson(res, 400, { message: 'Invalid JSON' });
      }
    });
    return;
  }

  if (req.method === 'GET') {
    // /api/check
    if (req.url === '/api/check') {
      const token = req.headers['authorization'];
      if (token) {
        const user = validateToken(token.replace('Bearer ', ''));
        sendJson(res, 200, { loggedIn: !!user, username: user || null });
      } else {
        sendJson(res, 200, { loggedIn: false });
      }
      return;
    }

    // /api/game/profile
    if (req.url === '/api/game/profile') {
      const username = getUsernameFromToken(req);
      if (!username) return sendJson(res, 401, { error: '未登录' });
      const profile = readUserProfile(username);
      sendJson(res, 200, { success: true, profile });
      return;
    }

    // /api/game/has-save
    if (req.url === '/api/game/has-save') {
      const username = getUsernameFromToken(req);
      if (!username) return sendJson(res, 401, { error: '未登录' });
      listUserSaves(username, (err, saves) => {
        if (err) return sendJson(res, 500, { error: '查询失败' });
        if (saves.length === 0) return sendJson(res, 200, { hasSave: false });
        sendJson(res, 200, { hasSave: true, saves });
      });
      return;
    }

    // /api/game/save-info
    if (req.url === '/api/game/save-info') {
      const username = getUsernameFromToken(req);
      if (!username) return sendJson(res, 401, { error: '未登录' });
      getLatestSave(username, (err, state, meta) => {
        if (err) return sendJson(res, 500, { error: '查询失败' });
        if (!state) return sendJson(res, 200, { hasSave: false });
        sendJson(res, 200, {
          hasSave: true,
          username: username,
          saveId: meta.saveId,
          round: state.round || 1,
          createdAt: meta.createdAt,
          updatedAt: meta.updatedAt
        });
      });
      return;
    }

    // /api/game/saves
    if (req.url === '/api/game/saves') {
      const username = getUsernameFromToken(req);
      if (!username) return sendJson(res, 401, { error: '未登录' });
      listUserSaves(username, (err, saves) => {
        if (err) return sendJson(res, 500, { error: '查询失败' });
        sendJson(res, 200, { success: true, saves });
      });
      return;
    }

    // /api/game/ai-cache
    if (req.url === '/api/game/ai-cache') {
      const username = getUsernameFromToken(req);
      if (!username) return sendJson(res, 401, { error: '未登录' });
      const cache = loadAICache();
      sendJson(res, 200, { success: true, events: cache });
      return;
    }

    // 静态文件服务
    let filePath = req.url === '/' ? '/index.html' : req.url;
    filePath = path.join(__dirname, '..', filePath);

    // 安全检查：禁止访问 save 目录下的文件
    if (filePath.indexOf(SAVE_ROOT) === 0) {
      console.log(`[静态文件] 禁止访问存档目录: ${filePath}`);
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const ext = path.extname(filePath);
    const contentType = mimeTypes[ext] || 'text/plain';

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    });
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

// ==================== 启动服务器 ====================

server.listen(PORT, () => {
  console.log('╔═══════════════════════════════════════════╗');
  console.log('║     地震逃生模拟器 - 服务器已启动         ║');
  console.log('╠═══════════════════════════════════════════╣');
  console.log(`║  地址: http://localhost:${PORT}              ║`);
  console.log(`║  存档: ${SAVE_ROOT}        ║`);
  console.log(`║  时间: ${getTimestamp()}           ║`);
  console.log(`║  缓存: ${playerStateCache.size} 个玩家会话          ║`);
  console.log('╚═══════════════════════════════════════════╝');
});
