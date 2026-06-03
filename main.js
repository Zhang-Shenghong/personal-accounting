const electron = require('electron');
const app = electron.app;
const BrowserWindow = electron.BrowserWindow;
const ipcMain = electron.ipcMain;
const dialog = electron.dialog;
const path = require('path');
const fs = require('fs');

// ── Paths (lazy — app.getPath needs app.whenReady) ──────
function getDataDir() { return path.join(app.getPath('userData'), 'user-data'); }
function getRecordsPath() { return path.join(getDataDir(), 'records.json'); }
function getConfigPath() { return path.join(getDataDir(), 'config.json'); }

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
        keywords: ['买', '购', '淘宝', '京东', '拼多多', '衣服', '鞋', '书',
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
        keywords: ['书', '课程', '培训', '学费', '考试', '报名', '文具',
          '打印', '网课', '教材', '考证', '学', '教程', '知识付费',
          '会员'],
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
  ensureDir(getDataDir());
  if (!fs.existsSync(getRecordsPath())) {
    writeJSON(getRecordsPath(), { version: '1.0', records: [] });
  }
  if (!fs.existsSync(getConfigPath())) {
    writeJSON(getConfigPath(), DEFAULT_CONFIG);
  }
}

// ── IPC Handlers: Records ──────────────────────────────
ipcMain.handle('records:getAll', () => {
  return readJSON(getRecordsPath(), { version: '1.0', records: [] });
});

ipcMain.handle('records:add', (_event, record) => {
  const data = readJSON(getRecordsPath(), { version: '1.0', records: [] });
  data.records.push(record);
  writeJSON(getRecordsPath(), data);
  return record;
});

ipcMain.handle('records:update', (_event, id, updates) => {
  const data = readJSON(getRecordsPath(), { version: '1.0', records: [] });
  const idx = data.records.findIndex(r => r.id === id);
  if (idx === -1) throw new Error(`Record not found: ${id}`);
  data.records[idx] = { ...data.records[idx], ...updates, updatedAt: new Date().toISOString() };
  writeJSON(getRecordsPath(), data);
  return data.records[idx];
});

ipcMain.handle('records:delete', (_event, id) => {
  const data = readJSON(getRecordsPath(), { version: '1.0', records: [] });
  data.records = data.records.filter(r => r.id !== id);
  writeJSON(getRecordsPath(), data);
  return { success: true };
});

// ── IPC Handlers: Config ───────────────────────────────
ipcMain.handle('config:get', () => {
  return readJSON(getConfigPath(), DEFAULT_CONFIG);
});

ipcMain.handle('config:update', (_event, config) => {
  writeJSON(getConfigPath(), config);
  return config;
});

// ── IPC Handlers: Export ───────────────────────────────
ipcMain.handle('export:csv', async () => {
  const data = readJSON(getRecordsPath(), { version: '1.0', records: [] });
  const header = '日期,时间,类型,分类,金额,币种,描述,原始输入';
  const rows = data.records.map(r => {
    const d = new Date(r.datetime);
    const date = d.toISOString().slice(0, 10);
    const time = d.toTimeString().slice(0, 8);
    const type = r.type === 'income' ? '收入' : '支出';
    return `"${date}","${time}","${type}","${r.category}","${r.amount}","${r.currency}","${r.description}","${r.rawInput}"`;
  });

  const csv = '﻿' + [header, ...rows].join('\n'); // BOM for Excel Chinese support

  const { filePath } = await dialog.showSaveDialog({
    title: '导出 CSV',
    defaultPath: `账本导出_${new Date().toISOString().slice(0, 10)}.csv`,
    filters: [{ name: 'CSV 文件', extensions: ['csv'] }]
  });

  if (filePath) {
    fs.writeFileSync(filePath, csv, 'utf-8');
    return { success: true, path: filePath };
  }
  return { success: false };
});

// ── Create Window ──────────────────────────────────────
function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    title: '个人记账本',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.setMenuBarVisibility(false);
}

// ── App lifecycle ──────────────────────────────────────
app.whenReady().then(() => {
  initStorage();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
