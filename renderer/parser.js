/**
 * parser.js — 自然语言账单解析引擎
 *
 * Strategy: ordered regex matching with greedy removal.
 * Step 0: Normalize → Step 1: Amount → Step 2: DateTime → Step 3: Description → Step 4: Type
 */

// ── Step 0: Normalization ────────────────────────────────
function normalize(text) {
  return text
    // Full-width numbers → half-width
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    // Full-width currency symbol
    .replace(/￥/g, '¥')
    // Full-width letters → half-width
    .replace(/[Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    // Collapse whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

// ── Step 1: Amount Extraction ────────────────────────────
function extractAmount(text) {
  let remaining = text;
  let amount = null;
  let currency = 'CNY';

  // Order matters: try explicit unit patterns first, bare numbers last

  // 1) Currency symbol prefix: $25, ¥30, €20, £15
  let m = remaining.match(/[$¥€£]\s*(\d+(?:\.\d{1,2})?)/);
  if (m) {
    amount = parseFloat(m[1]);
    const sym = m[0].trim()[0];
    const map = { '$': 'USD', '¥': 'CNY', '€': 'EUR', '£': 'GBP' };
    currency = map[sym] || 'CNY';
    remaining = remaining.replace(m[0], '').trim();
    return { amount, currency, remaining };
  }

  // 2) Chinese unit suffix: 30元, 50块, 50块钱, 156.5元
  m = remaining.match(/(\d+(?:\.\d{1,2})?)\s*(元|块|块钱)/);
  if (m) {
    amount = parseFloat(m[1]);
    currency = 'CNY';
    remaining = remaining.replace(m[0], '').trim();
    return { amount, currency, remaining };
  }

  // 3) Jiao/Mao: 3角5分, 5毛
  m = remaining.match(/(\d+)角(\d+)?分?/);
  if (m) {
    amount = parseInt(m[1]) * 0.1 + (parseInt(m[2] || '0')) * 0.01;
    amount = Math.round(amount * 100) / 100;
    currency = 'CNY';
    remaining = remaining.replace(m[0], '').trim();
    return { amount, currency, remaining };
  }
  // 5毛
  m = remaining.match(/(\d+)毛/);
  if (m) {
    amount = parseInt(m[1]) * 0.1;
    currency = 'CNY';
    remaining = remaining.replace(m[0], '').trim();
    return { amount, currency, remaining };
  }

  // 4) Bare number at the end: "打车 50", "早餐 15"
  m = remaining.match(/(\d+(?:\.\d{1,2})?)\s*$/);
  if (m) {
    amount = parseFloat(m[1]);
    currency = 'CNY';
    remaining = remaining.replace(m[0], '').trim();
    return { amount, currency, remaining };
  }

  return { amount: null, currency: 'CNY', remaining };
}

// ── Step 2: DateTime Extraction ──────────────────────────
function extractDateTime(text, referenceDate = null) {
  const now = referenceDate || new Date();
  let remaining = text;
  let dateValue = null;
  let hourValue = null;
  let minuteValue = null;
  let hasTimeOfDay = false;

  // --- Date patterns ---

  // 1) ISO date: 2024-01-15, 2024/01/15
  let m = remaining.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    dateValue = new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
    remaining = remaining.replace(m[0], '').trim();
  }

  // 2) Chinese short date: 5月20日, 5月20号
  if (!dateValue) {
    m = remaining.match(/(\d{1,2})月(\d{1,2})[日号]?/);
    if (m) {
      dateValue = new Date(now.getFullYear(), parseInt(m[1]) - 1, parseInt(m[2]));
      remaining = remaining.replace(m[0], '').trim();
    }
  }

  // 3) Chinese relative: 今天, 昨天, 前天, 明天, 后天
  if (!dateValue) {
    m = remaining.match(/今天|昨天|前天|明天|后天/);
    if (m) {
      const offsets = { '今天': 0, '昨天': -1, '前天': -2, '明天': 1, '后天': 2 };
      const d = new Date(now);
      d.setDate(d.getDate() + offsets[m[0]]);
      dateValue = d;
      remaining = remaining.replace(m[0], '').trim();
    }
  }

  // 4) English relative: today, yesterday, tomorrow
  if (!dateValue) {
    m = remaining.match(/today|yesterday|tomorrow/i);
    if (m) {
      const offsets = { 'today': 0, 'yesterday': -1, 'tomorrow': 1 };
      const d = new Date(now);
      d.setDate(d.getDate() + offsets[m[0].toLowerCase()]);
      dateValue = d;
      remaining = remaining.replace(m[0], '').trim();
    }
  }

  // --- Time-of-day period (Chinese) ---
  const periodMap = {
    '凌晨': 3, '早上': 8, '上午': 10, '中午': 12,
    '下午': 15, '傍晚': 17, '晚上': 19, '深夜': 23
  };
  let detectedPeriod = null;

  for (const [period, defaultHour] of Object.entries(periodMap)) {
    if (remaining.includes(period)) {
      detectedPeriod = period;
      hourValue = defaultHour;
      minuteValue = 0;
      hasTimeOfDay = true;
      remaining = remaining.replace(period, '').trim();
      break;
    }
  }

  // --- Clock time ---

  // 6) Western clock: 12:30, 3:00
  m = remaining.match(/(\d{1,2}):(\d{2})/);
  if (m) {
    let h = parseInt(m[1]);
    const min = parseInt(m[2]);
    // AM/PM context
    if (detectedPeriod === '下午' || detectedPeriod === '晚上') {
      if (h < 12) h += 12;
    } else if (detectedPeriod === '上午' && h === 12) {
      h = 0;
    }
    hourValue = h;
    minuteValue = min;
    hasTimeOfDay = true;
    remaining = remaining.replace(m[0], '').trim();
  }

  // 7) Chinese clock: 3点, 3点半, 3点30分, 15时30分
  if (!hasTimeOfDay || minuteValue === 0) {
    m = remaining.match(/(\d{1,2})[点时]半?/);
    if (m) {
      let h = parseInt(m[1]);
      if (detectedPeriod === '下午' || detectedPeriod === '晚上') {
        if (h < 12) h += 12;
      } else if (detectedPeriod === '上午' && h === 12) {
        h = 0;
      } else if (!detectedPeriod && h >= 8 && h <= 23) {
        // ambiguous, keep as-is (likely correct)
      }
      hourValue = h;
      minuteValue = 0;
      hasTimeOfDay = true;
      remaining = remaining.replace(m[0], '').trim();

      // Check for 半 (half past)
      if (/半/.test(remaining)) {
        minuteValue = 30;
        remaining = remaining.replace(/半/, '').trim();
      }
    }
  }

  // 8) Chinese clock with minutes: 3点30分, 15时20分
  if (hasTimeOfDay) {
    m = remaining.match(/(\d{1,2})分/);
    if (m) {
      minuteValue = parseInt(m[1]);
      remaining = remaining.replace(m[0], '').trim();
    }
  }

  // 9) AM/PM suffix
  m = remaining.match(/(\d{1,2})\s*(am|pm)/i);
  if (m) {
    let h = parseInt(m[1]);
    if (m[2].toLowerCase() === 'pm' && h < 12) h += 12;
    if (m[2].toLowerCase() === 'am' && h === 12) h = 0;
    hourValue = h;
    minuteValue = 0;
    hasTimeOfDay = true;
    remaining = remaining.replace(m[0], '').trim();
  }

  // --- Combine date + time ---
  if (!dateValue) dateValue = new Date(now);

  if (hasTimeOfDay && hourValue !== null) {
    dateValue.setHours(hourValue, minuteValue || 0, 0, 0);
  }

  return { datetime: dateValue, remaining };
}

// ── Step 4: Type Detection ──────────────────────────────
function extractType(text) {
  const incomeKeywords = /工资|奖金|收入|进账|收到|赚|红包|补贴|报销|退款|salary|income|bonus|兼职|零花钱|分红|返现|返利|退税|压岁钱|礼金|稿费|转账/;
  return incomeKeywords.test(text) ? 'income' : 'expense';
}

// ── Main parse function ─────────────────────────────────
function parse(input, referenceDate = null) {
  if (!input || !input.trim()) {
    return { error: '请输入账单内容' };
  }

  let text = normalize(input);
  const rawInput = text;

  // Step 1: Extract amount
  const { amount, currency, remaining: afterAmount } = extractAmount(text);
  if (amount === null) {
    return { error: '未找到金额，请在输入中包含金额（如：30元、$25、50块）' };
  }
  text = afterAmount;

  // Step 2: Extract datetime
  const { datetime, remaining: afterDate } = extractDateTime(text, referenceDate);
  text = afterDate;

  // Step 3: Remaining is description
  let description = text.trim();
  // Remove separator punctuation
  description = description.replace(/^[,，、。；;:\s]+|[,，、。；;:\s]+$/g, '').trim();
  if (!description) {
    description = '未命名记录';
  }

  // Step 4: Detect type
  const type = extractType(description);

  return {
    amount,
    currency,
    type,
    datetime,
    description,
    rawInput
  };
}

// Export for use in renderer
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parse, normalize, extractAmount, extractDateTime, extractType };
}
