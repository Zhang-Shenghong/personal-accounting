/**
 * classifier.js — 关键词自动分类引擎
 *
 * Algorithm: keyword scoring with negative-keyword exclusion.
 * For each category, scan description for matching keywords.
 * Each match +1 point. Highest score wins. Ties → first defined wins.
 * No matches → fallback category.
 */

const DEFAULT_CATEGORIES = {
  expense: {
    '餐饮': {
      keywords: ['饭', '餐', '咖啡', '茶', '奶茶', '饮料', '酒', '外卖',
        'lunch', 'dinner', 'coffee', 'breakfast', '吃', '喝', '餐厅', '饭店',
        '食堂', '火锅', '烧烤', '小吃', '水果', '零食', '面包', '蛋糕',
        '牛奶', '矿泉水', '可乐', '啤酒', '快餐', '面', '粉', '粥', '饺子',
        '盒饭', '下午茶', '汉堡', '炸鸡', '披萨', '日料', '寿司', '烤鱼',
        '自助', '聚餐', '请客', 'AA', '买菜'],
      weight: 1
    },
    '交通': {
      keywords: ['打车', '出租', '地铁', '公交', '巴士', '火车', '高铁',
        '飞机', '机票', '加油', '停车', 'taxi', 'uber', '滴滴', '车票',
        '高速', '过路费', '充电', '共享单车', '单车', '骑行', '网约车',
        '顺风车', '汽车', 'ETC', '代驾', '地铁卡'],
      weight: 1
    },
    '购物': {
      keywords: ['买', '购', '淘宝', '京东', '拼多多', '衣服', '鞋',
        '超市', 'shop', 'buy', '商场', '网购', '日用品', '电器', '手机',
        '电脑', '化妆品', '护肤品', '数码', '家居', '裤子', '裙子', '帽子',
        '包包', '首饰', '玩具', '文具', '家具', '家电', '零食'],
      negative: ['买菜', '买药'],
      weight: 1
    },
    '娱乐': {
      keywords: ['电影', '游戏', 'KTV', '旅游', '门票', '演出', 'movie',
        'game', '玩', '唱歌', '健身', '运动', '游泳', '旅行', '酒店',
        '景点', '游乐园', '桌游', '音乐会', '展览', '密室', '剧本杀',
        '网吧', '按摩', 'SPA', '温泉', '电影票'],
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
};

const FALLBACK_CATEGORY = {
  expense: '其他',
  income: '其他收入'
};

let currentRules = null;

// ── Load / get rules ───────────────────────────────────
async function loadRules() {
  if (currentRules) return currentRules;
  try {
    const config = await window.electronAPI.getConfig();
    currentRules = config.categories || DEFAULT_CATEGORIES;
  } catch {
    currentRules = DEFAULT_CATEGORIES;
  }
  return currentRules;
}

function getDefaultRules() {
  return JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
}

// ── Classify ────────────────────────────────────────────
function classify(description, type = 'expense', rules = null) {
  const cats = rules || currentRules || DEFAULT_CATEGORIES;
  const typeCats = cats[type] || cats['expense'];

  if (!typeCats || Object.keys(typeCats).length === 0) {
    return FALLBACK_CATEGORY[type] || '其他';
  }

  let bestCategory = null;
  let bestScore = -1;

  for (const [category, config] of Object.entries(typeCats)) {
    // Check negative keywords first
    if (config.negative && config.negative.length > 0) {
      const hasNegative = config.negative.some(kw => description.includes(kw));
      if (hasNegative) continue; // skip this category entirely
    }

    let score = 0;
    const weight = config.weight || 1;

    for (const kw of config.keywords) {
      if (description.toLowerCase().includes(kw.toLowerCase())) {
        score += weight;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
    }
  }

  return bestCategory || FALLBACK_CATEGORY[type] || '其他';
}

// ── Get category emoji ─────────────────────────────────
function getCategoryEmoji(category) {
  const map = {
    '餐饮': '🍽️', '交通': '🚗', '购物': '🛒', '娱乐': '🎮',
    '居住': '🏠', '医疗': '💊', '学习': '📚', '其他': '📋',
    '工资收入': '💰', '投资收益': '📈', '红包收入': '🧧',
    '退款报销': '💳', '兼职外快': '💼', '其他收入': '📋'
  };
  return map[category] || '📋';
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { classify, loadRules, getDefaultRules, getCategoryEmoji, DEFAULT_CATEGORIES, FALLBACK_CATEGORY };
}
