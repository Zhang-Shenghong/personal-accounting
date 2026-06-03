/**
 * server.js — 个人记账本 本地服务器
 *
 * A lightweight Node.js HTTP server that:
 * 1. Serves the renderer/ static files
 * 2. Provides REST API for records and config CRUD
 * 3. Stores data in user-data/ JSON files
 *
 * Start with: node server.js
 * Then open: http://localhost:3456
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// ── Config ──────────────────────────────────────────────
const PORT = 3456;
const DATA_DIR = path.join(__dirname, 'user-data');
const RECORDS_PATH = path.join(DATA_DIR, 'records.json');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const RENDERER_DIR = path.join(__dirname, 'renderer');

// ── Default config ─────────────────────────────────────
const DEFAULT_CONFIG = {
  version: '1.0',
  categories: {
    expense: {
      '餐饮': {
        keywords: ['饭', '餐', '咖啡', '茶', '奶茶', '饮料', '酒', '外卖',
          'lunch', 'dinner', 'coffee', 'breakfast', '吃', '喝', '餐厅', '饭店',
          '食堂', '火锅', '烧烤', '小吃', '水果', '零食', '面包', '蛋糕',
          '牛奶', '矿泉水', '可乐', '啤酒', '快餐', '面', '粉', '粥', '饺子',
          '盒饭', '下午茶', '汉堡', '炸鸡', '披萨', '日料', '寿司', '烤鱼',
          '自助', '聚餐', '请客', 'AA'],
        weight: 1
      },
      '交通': {
        keywords: ['打车', '出租', '地铁', '公交', '巴士', '火车', '高铁',
          '飞机', '机票', '加油', '停车', 'taxi', 'uber', '滴滴', '车票',
          '高速', '过路费', '充电', '共享单车', '单车', '骑行', '网约车',
          '顺风车', '汽车', 'ETC', '代驾', '地铁卡', '充值'],
        weight: 1
      },
      '购物': {
        keywords: ['买', '购', '淘宝', '京东', '拼多多', '衣服', '鞋',
          '超市', 'shop', 'buy', '商场', '网购', '日用品', '电器', '手机',
          '电脑', '化妆品', '护肤品', '数码', '家居', '裤子', '裙子', '帽子',
          '包包', '首饰', '玩具', '文具', '家具', '家电'],
        negative: ['买菜', '买药'],
        weight: 1
      },
      '娱乐': {
        keywords: ['电影', '游戏', 'KTV', '旅游', '门票', '演出', 'movie',
          'game', '玩', '唱歌', '健身', '运动', '游泳', '旅行', '酒店',
          '景点', '游乐园', '桌游', '音乐会', '展览', '密室', '剧本杀',
          '网吧', '按摩', 'SPA', '温泉'],
        weight: 1
      },
      '居住': {
        keywords: ['房租', '水电', '物业', '网费', '话费', 'rent', 'utility',
          '电费', '水费', '燃气', '煤气', '暖气', '宽带', '有线', '物业费',
          '房贷', '维修', '装修', '清洁', '家政'],
        weight: 1
      },
      '医疗': {
        keywords: ['药', '医院', '挂号', '诊所', '体检', '牙科', '眼科',
          '医生', '看病', '感冒', '发烧', '急诊', '住院', '手术', '医保',
          '中药', '西药', '口罩', '消毒'],
        weight: 1
      },
      '学习': {
        keywords: ['课程', '培训', '学费', '考试', '报名', '打印', '网课',
          '教材', '考证', '学', '教程', '知识付费', '会员'],
        weight: 1
      }
    },
    income: {
      '工资收入': { keywords: ['工资', 'salary', '薪水', '月薪', '年终奖', '绩效'], weight: 1 },
      '投资收益': { keywords: ['分红', '利息', '理财', '基金', '股票', 'invest'], weight: 1 },
      '红包收入': { keywords: ['红包', '压岁钱', '礼金', '份子钱', '转账'], weight: 1 },
      '退款报销': { keywords: ['退款', '报销', 'refund', '退税', '返现', '返利'], weight: 1 },
      '兼职外快': { keywords: ['兼职', '副业', '稿费', '咨询费', '外包', '接单', '零花钱'], weight: 1 }
    }
  },
  settings: {
    defaultCurrency: 'CNY',
    defaultType: 'expense',
    dateFormat: 'YYYY-MM-DD',
    theme: 'light'
  }
};

// ── Storage helpers ────────────────────────────────────
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJSON(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return fallback;
  }
}

function writeJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function initStorage() {
  ensureDir(DATA_DIR);
  if (!fs.existsSync(RECORDS_PATH)) {
    writeJSON(RECORDS_PATH, { version: '1.0', records: [] });
  }
  if (!fs.existsSync(CONFIG_PATH)) {
    writeJSON(CONFIG_PATH, DEFAULT_CONFIG);
  }
}

// ── MIME types ─────────────────────────────────────────
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// ── HTTP helpers ───────────────────────────────────────
function sendJSON(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch { resolve(body); }
    });
  });
}

// ── Route: Static files ────────────────────────────────
function serveStatic(res, urlPath) {
  // Default to index.html
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  const filePath = path.join(RENDERER_DIR, urlPath);

  // Security: prevent directory traversal
  if (!filePath.startsWith(RENDERER_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';

  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch {
    // SPA fallback: serve index.html for unknown paths
    try {
      const indexContent = fs.readFileSync(path.join(RENDERER_DIR, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(indexContent);
    } catch {
      res.writeHead(404);
      res.end('Not Found');
    }
  }
}

// ── API Routes ─────────────────────────────────────────
async function handleAPI(req, res, urlPath) {
  const method = req.method;

  // GET /api/records
  if (method === 'GET' && urlPath === '/api/records') {
    const data = readJSON(RECORDS_PATH, { version: '1.0', records: [] });
    return sendJSON(res, data);
  }

  // POST /api/records
  if (method === 'POST' && urlPath === '/api/records') {
    const record = await readBody(req);
    const data = readJSON(RECORDS_PATH, { version: '1.0', records: [] });
    record.id = record.id || generateId();
    record.createdAt = record.createdAt || new Date().toISOString();
    record.updatedAt = new Date().toISOString();
    data.records.push(record);
    writeJSON(RECORDS_PATH, data);
    return sendJSON(res, record, 201);
  }

  // PUT /api/records/:id
  const putMatch = urlPath.match(/^\/api\/records\/(.+)$/);
  if (method === 'PUT' && putMatch) {
    const id = putMatch[1];
    const updates = await readBody(req);
    const data = readJSON(RECORDS_PATH, { version: '1.0', records: [] });
    const idx = data.records.findIndex(r => r.id === id);
    if (idx === -1) return sendJSON(res, { error: 'Not found' }, 404);
    data.records[idx] = { ...data.records[idx], ...updates, updatedAt: new Date().toISOString() };
    writeJSON(RECORDS_PATH, data);
    return sendJSON(res, data.records[idx]);
  }

  // DELETE /api/records/:id
  const delMatch = urlPath.match(/^\/api\/records\/(.+)$/);
  if (method === 'DELETE' && delMatch) {
    const id = delMatch[1];
    const data = readJSON(RECORDS_PATH, { version: '1.0', records: [] });
    data.records = data.records.filter(r => r.id !== id);
    writeJSON(RECORDS_PATH, data);
    return sendJSON(res, { success: true });
  }

  // GET /api/config
  if (method === 'GET' && urlPath === '/api/config') {
    return sendJSON(res, readJSON(CONFIG_PATH, DEFAULT_CONFIG));
  }

  // PUT /api/config
  if (method === 'PUT' && urlPath === '/api/config') {
    const config = await readBody(req);
    writeJSON(CONFIG_PATH, config);
    return sendJSON(res, config);
  }

  // POST /api/export
  if (method === 'POST' && urlPath === '/api/export') {
    const data = readJSON(RECORDS_PATH, { version: '1.0', records: [] });
    const header = '日期,时间,类型,分类,金额,币种,描述,原始输入';
    const rows = data.records.map(r => {
      const d = new Date(r.datetime);
      const date = d.toISOString().slice(0, 10);
      const time = d.toTimeString().slice(0, 8);
      const type = r.type === 'income' ? '收入' : '支出';
      return `"${date}","${time}","${type}","${r.category}","${r.amount}","${r.currency}","${r.description}","${r.rawInput}"`;
    });
    const csv = '﻿' + [header, ...rows].join('\n');
    const exportPath = path.join(DATA_DIR, `账本导出_${new Date().toISOString().slice(0,10)}.csv`);
    fs.writeFileSync(exportPath, csv, 'utf-8');
    return sendJSON(res, { success: true, path: exportPath });
  }

  return sendJSON(res, { error: 'API not found' }, 404);
}

// ── Generate ID ────────────────────────────────────────
function generateId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 20; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return `${Date.now().toString(36)}-${id}`;
}

// ── Request handler ────────────────────────────────────
function handleRequest(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const urlPath = url.pathname;

  // CORS for local development
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Route to API or static
  if (urlPath.startsWith('/api/')) {
    handleAPI(req, res, urlPath);
  } else {
    serveStatic(res, urlPath);
  }
}

// ── Start server ───────────────────────────────────────
initStorage();

const server = http.createServer(handleRequest);
server.listen(PORT, () => {
  console.log('');
  console.log('  💰 个人记账本 已启动');
  console.log(`  📍 地址: http://localhost:${PORT}`);
  console.log('  📋 按 Ctrl+C 停止服务器');
  console.log('');

  // Auto-open browser
  const platform = process.platform;
  const url = `http://localhost:${PORT}`;
  try {
    if (platform === 'win32') {
      exec(`start "" "${url}"`);
    } else if (platform === 'darwin') {
      exec(`open "${url}"`);
    } else {
      exec(`xdg-open "${url}"`);
    }
  } catch {
    // Browser open failed, user can manually open
  }
});
