/**
 * app.js — 个人记账本 渲染进程主入口
 * Orchestrates UI events, parsing, classification, storage, and rendering.
 */

// ── State ────────────────────────────────────────────────
let records = [];
let currentFilter = '全部';
let currentSearch = '';
let currentSort = { field: 'datetime', dir: 'desc' };
let currentPage = 1;
const PAGE_SIZE = 20;

// ── DOM refs ────────────────────────────────────────────
const $input = document.getElementById('input-bill');
const $submit = document.getElementById('btn-submit');
const $preview = document.getElementById('preview-area');
const $error = document.getElementById('parse-error');
const $tableBody = document.getElementById('table-body');
const $filterChips = document.getElementById('filter-chips');
const $searchInput = document.getElementById('search-input');
const $pagination = document.getElementById('pagination');
const $statsPeriod = document.getElementById('stats-period');
const $categoryBars = document.getElementById('category-bars');
const $settingsModal = document.getElementById('settings-modal');
const $themeToggle = document.getElementById('theme-toggle');
const $keywordEditor = document.getElementById('keyword-editor');

// ── Init ─────────────────────────────────────────────────
async function init() {
  await loadRecords();
  await loadClassifierRules();
  await loadTheme();
  renderAll();
}

// ── Data Loading ─────────────────────────────────────────
async function loadRecords() {
  try {
    records = await getAllRecords();
    // Sort by datetime desc by default
    records.sort((a, b) => new Date(b.datetime) - new Date(a.datetime));
  } catch (err) {
    console.error('Failed to load records:', err);
    records = [];
  }
}

async function loadClassifierRules() {
  try {
    await loadRules();
  } catch (err) {
    console.error('Failed to load classifier rules:', err);
  }
}

async function loadTheme() {
  try {
    const config = await getConfig();
    if (config.settings?.theme === 'dark') {
      document.body.classList.add('dark');
      $themeToggle.checked = true;
    }
  } catch { /* use default (light) */ }
}

// ── Render All ───────────────────────────────────────────
function renderAll() {
  renderStats();
  renderCategoryBars();
  renderFilterChips();
  renderTable();
  renderPagination();
}

// ── Input & Submission ───────────────────────────────────
$input.addEventListener('input', debounce(handlePreview, 300));
$input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    handleSubmit();
  }
});

$submit.addEventListener('click', handleSubmit);

function handlePreview() {
  const text = $input.value.trim();
  if (!text) {
    $preview.innerHTML = '<span class="preview-hint">输入后这里会显示解析预览…</span>';
    $error.classList.add('hidden');
    return;
  }

  const result = parse(text);
  if (result.error) {
    $preview.innerHTML = `<span class="preview-hint">${result.error}</span>`;
    $error.textContent = result.error;
    $error.classList.remove('hidden');
    return;
  }

  $error.classList.add('hidden');
  const category = classify(result.description, result.type);
  const emoji = getCategoryEmoji(category);
  const d = result.datetime;
  const dateStr = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const timeStr = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const symbol = { CNY: '¥', USD: '$', EUR: '€', GBP: '£' }[result.currency] || result.currency;

  $preview.innerHTML = `
    <div class="preview-item">💰 <strong>${symbol}${result.amount.toFixed(2)}</strong></div>
    <div class="preview-item">📅 <strong>${dateStr} ${timeStr}</strong></div>
    <div class="preview-item">📝 <strong>${escapeHtml(result.description)}</strong></div>
    <div class="preview-item"><span class="preview-category">${emoji} ${category}</span></div>
    <div class="preview-item">${result.type === 'income' ? '🟢 收入' : '🔴 支出'}</div>
  `;
}

async function handleSubmit() {
  const text = $input.value.trim();
  if (!text) return;

  const result = parse(text);
  if (result.error) {
    $error.textContent = result.error;
    $error.classList.remove('hidden');
    return;
  }

  const category = classify(result.description, result.type);

  const record = {
    type: result.type,
    amount: result.amount,
    currency: result.currency,
    category: category,
    description: result.description,
    rawInput: result.rawInput,
    datetime: result.datetime
  };

  try {
    const saved = await addRecord(record);
    records.unshift({ ...saved, datetime: new Date(saved.datetime), createdAt: new Date(saved.createdAt), updatedAt: new Date(saved.updatedAt) });
    $input.value = '';
    $preview.innerHTML = '<span class="preview-hint">✅ 已保存！</span>';
    $error.classList.add('hidden');
    setTimeout(() => {
      if ($preview.textContent.includes('已保存')) {
        $preview.innerHTML = '<span class="preview-hint">输入后这里会显示解析预览…</span>';
      }
    }, 1500);
    renderAll();
  } catch (err) {
    console.error('Failed to save record:', err);
    $error.textContent = '保存失败，请重试';
    $error.classList.remove('hidden');
  }
}

// ── Quick Date Buttons ──────────────────────────────────
document.querySelectorAll('.btn-quick').forEach(btn => {
  btn.addEventListener('click', () => {
    const date = btn.dataset.date;
    $input.value = $input.value.trim() + ' ' + date;
    $input.focus();
    handlePreview();
  });
});

// ── Statistics ───────────────────────────────────────────
function renderStats() {
  const period = $statsPeriod.value;
  const filtered = filterByPeriod(records, period);
  const now = new Date();

  const expenses = filtered.filter(r => r.type === 'expense');
  const incomes = filtered.filter(r => r.type === 'income');

  const totalExpense = expenses.reduce((sum, r) => sum + r.amount, 0);
  const totalIncome = incomes.reduce((sum, r) => sum + r.amount, 0);
  const count = filtered.length;

  // Daily average
  let daysInPeriod = 30;
  if (period === 'month') daysInPeriod = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  else if (period === 'lastMonth') daysInPeriod = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  else if (period === 'year') daysInPeriod = 365;

  const elapsedDays = Math.min(daysInPeriod,
    Math.ceil((now - new Date(now.getFullYear(), period === 'lastMonth' ? now.getMonth() - 1 : now.getMonth(), 1)) / 86400000)
  );
  const dailyAvg = elapsedDays > 0 ? totalExpense / elapsedDays : 0;

  document.getElementById('stat-total').querySelector('.stat-value').textContent = `¥ ${totalExpense.toFixed(2)}`;
  document.getElementById('stat-count').querySelector('.stat-value').textContent = `${count} 笔`;
  document.getElementById('stat-avg').querySelector('.stat-value').textContent = `¥ ${dailyAvg.toFixed(2)}`;
  document.getElementById('stat-income').querySelector('.stat-value').textContent = `¥ ${totalIncome.toFixed(2)}`;
}

$statsPeriod.addEventListener('change', () => {
  renderStats();
  renderCategoryBars();
});

// ── Category Bar Chart ──────────────────────────────────
function renderCategoryBars() {
  const period = $statsPeriod.value;
  const filtered = filterByPeriod(records, period)
    .filter(r => r.type === 'expense');

  if (filtered.length === 0) {
    $categoryBars.innerHTML = '<p class="empty-hint">暂无支出数据</p>';
    return;
  }

  const total = filtered.reduce((sum, r) => sum + r.amount, 0);
  if (total === 0) {
    $categoryBars.innerHTML = '<p class="empty-hint">暂无支出数据</p>';
    return;
  }

  // Group by category
  const groups = {};
  filtered.forEach(r => {
    groups[r.category] = (groups[r.category] || 0) + r.amount;
  });

  // Sort by amount desc
  const sorted = Object.entries(groups).sort((a, b) => b[1] - a[1]);
  const catColors = {
    '餐饮': 'var(--cat-餐饮)', '交通': 'var(--cat-交通)', '购物': 'var(--cat-购物)',
    '娱乐': 'var(--cat-娱乐)', '居住': 'var(--cat-居住)', '医疗': 'var(--cat-医疗)',
    '学习': 'var(--cat-学习)', '其他': 'var(--cat-其他)'
  };

  $categoryBars.innerHTML = sorted.map(([cat, amt]) => {
    const pct = (amt / total * 100).toFixed(1);
    const emoji = getCategoryEmoji(cat);
    const color = catColors[cat] || 'var(--cat-其他)';
    return `
      <div class="bar-row">
        <span class="bar-label">${emoji} ${cat}</span>
        <div class="bar-track">
          <div class="bar-fill" style="width:${pct}%;background:${color};"></div>
        </div>
        <span class="bar-info">${pct}% — ¥${amt.toFixed(2)}</span>
      </div>`;
  }).join('');
}

// ── Filter Chips ─────────────────────────────────────────
function renderFilterChips() {
  const expenseCats = new Set();
  records.filter(r => r.type === 'expense').forEach(r => expenseCats.add(r.category));
  const incomeCats = new Set();
  records.filter(r => r.type === 'income').forEach(r => incomeCats.add(r.category));

  const allCats = ['全部', ...expenseCats, ...incomeCats];

  $filterChips.innerHTML = allCats.map(cat => {
    const active = currentFilter === cat ? ' active' : '';
    const emoji = cat === '全部' ? '' : getCategoryEmoji(cat) + ' ';
    return `<button class="chip${active}" data-cat="${escapeHtml(cat)}">${emoji}${cat}</button>`;
  }).join('');

  // Bind click events
  $filterChips.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      currentFilter = chip.dataset.cat;
      currentPage = 1;
      renderAll();
    });
  });
}

// ── Search ───────────────────────────────────────────────
$searchInput.addEventListener('input', debounce(() => {
  currentSearch = $searchInput.value.trim().toLowerCase();
  currentPage = 1;
  renderTable();
  renderPagination();
}, 200));

// ── Table ────────────────────────────────────────────────
function renderTable() {
  let filtered = getFilteredRecords();

  // Apply search
  if (currentSearch) {
    filtered = filtered.filter(r =>
      r.description.toLowerCase().includes(currentSearch) ||
      r.rawInput.toLowerCase().includes(currentSearch) ||
      r.category.includes(currentSearch)
    );
  }

  // Sort
  filtered.sort((a, b) => {
    let valA, valB;
    switch (currentSort.field) {
      case 'datetime':
        valA = new Date(a.datetime).getTime();
        valB = new Date(b.datetime).getTime();
        break;
      case 'amount':
        valA = a.amount;
        valB = b.amount;
        break;
      case 'category':
        valA = a.category;
        valB = b.category;
        break;
      case 'type':
        valA = a.type;
        valB = b.type;
        break;
      default:
        valA = new Date(a.datetime).getTime();
        valB = new Date(b.datetime).getTime();
    }
    if (currentSort.dir === 'asc') return valA > valB ? 1 : -1;
    return valA < valB ? 1 : -1;
  });

  // Paginate
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  if (currentPage > totalPages) currentPage = totalPages;
  const start = (currentPage - 1) * PAGE_SIZE;
  const paged = filtered.slice(start, start + PAGE_SIZE);

  if (paged.length === 0) {
    $tableBody.innerHTML = '<tr><td colspan="6" class="empty-hint">暂无匹配的账单记录</td></tr>';
    return;
  }

  $tableBody.innerHTML = paged.map(r => {
    const d = new Date(r.datetime);
    const dateStr = `${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
    const emoji = getCategoryEmoji(r.category);
    const symbol = r.currency === 'CNY' ? '¥' : (r.currency === 'USD' ? '$' : r.currency);
    const amountClass = r.type === 'income' ? 'amount-income' : 'amount-expense';
    const prefix = r.type === 'income' ? '+' : '-';
    const typeLabel = r.type === 'income' ? '收入' : '支出';
    const typeClass = r.type === 'income' ? 'income' : 'expense';

    return `
      <tr data-id="${r.id}">
        <td title="${d.toLocaleString('zh-CN')}">${dateStr} ${pad(d.getHours())}:${pad(d.getMinutes())}</td>
        <td><span class="category-tag">${emoji} ${escapeHtml(r.category)}</span></td>
        <td title="${escapeHtml(r.rawInput)}">${escapeHtml(r.description)}</td>
        <td class="${amountClass}">${prefix}${symbol}${r.amount.toFixed(2)}</td>
        <td><span class="type-badge ${typeClass}">${typeLabel}</span></td>
        <td class="action-cell">
          <button class="btn-edit" data-action="edit" data-id="${r.id}" title="编辑">✏️</button>
          <button class="btn-danger" data-action="delete" data-id="${r.id}" title="删除">🗑️</button>
        </td>
      </tr>`;
  }).join('');

  // Bind actions
  $tableBody.querySelectorAll('[data-action="edit"]').forEach(btn => {
    btn.addEventListener('click', () => editRecord(btn.dataset.id));
  });
  $tableBody.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => deleteRecordById(btn.dataset.id));
  });

  // Update sort indicators
  document.querySelectorAll('th.sortable').forEach(th => {
    const field = th.dataset.sort;
    if (field === currentSort.field) {
      th.textContent = th.textContent.replace(/[▼▲]/, '') + (currentSort.dir === 'desc' ? ' ▼' : ' ▲');
    } else {
      th.textContent = th.textContent.replace(/[▼▲]/, '').trim();
    }
  });
}

// Sortable headers
document.querySelectorAll('th.sortable').forEach(th => {
  th.addEventListener('click', () => {
    const field = th.dataset.sort;
    if (currentSort.field === field) {
      currentSort.dir = currentSort.dir === 'desc' ? 'asc' : 'desc';
    } else {
      currentSort.field = field;
      currentSort.dir = 'desc';
    }
    currentPage = 1;
    renderTable();
    renderPagination();
  });
});

// ── Edit / Delete ────────────────────────────────────────
function editRecord(id) {
  const record = records.find(r => r.id === id);
  if (!record) return;
  $input.value = record.rawInput;
  $input.focus();
  $input.scrollIntoView({ behavior: 'smooth' });
  handlePreview();
  // Delete the old one — user is effectively re-entering
  deleteRecordById(id, true);
}

async function deleteRecordById(id, silent = false) {
  try {
    await deleteRecord(id);
    records = records.filter(r => r.id !== id);
    if (!silent) renderAll();
  } catch (err) {
    console.error('Failed to delete record:', err);
  }
}

// ── Pagination ───────────────────────────────────────────
function renderPagination() {
  const filtered = getFilteredRecords().filter(r => {
    if (!currentSearch) return true;
    return r.description.toLowerCase().includes(currentSearch) ||
      r.rawInput.toLowerCase().includes(currentSearch) ||
      r.category.includes(currentSearch);
  });

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  if (currentPage > totalPages) currentPage = totalPages;

  document.getElementById('page-info').textContent = `第 ${currentPage}/${totalPages} 页`;
  document.getElementById('btn-prev').disabled = currentPage <= 1;
  document.getElementById('btn-next').disabled = currentPage >= totalPages;

  // Count text
  const prevCount = $pagination.querySelector('.record-count');
  if (prevCount) prevCount.textContent = `共 ${filtered.length} 条记录`;
}

document.getElementById('btn-prev').addEventListener('click', () => {
  if (currentPage > 1) { currentPage--; renderTable(); renderPagination(); }
});
document.getElementById('btn-next').addEventListener('click', () => {
  const filtered = getFilteredRecords().filter(r => {
    if (!currentSearch) return true;
    return r.description.toLowerCase().includes(currentSearch) ||
      r.rawInput.toLowerCase().includes(currentSearch) ||
      r.category.includes(currentSearch);
  });
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  if (currentPage < totalPages) { currentPage++; renderTable(); renderPagination(); }
});

// ── Settings Modal ───────────────────────────────────────
document.getElementById('btn-settings').addEventListener('click', openSettings);
document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
$settingsModal.addEventListener('click', (e) => {
  if (e.target === $settingsModal) closeSettings();
});

async function openSettings() {
  $settingsModal.classList.remove('hidden');
  renderKeywordEditor();
}

function closeSettings() {
  $settingsModal.classList.add('hidden');
}

$themeToggle.addEventListener('change', async () => {
  const isDark = $themeToggle.checked;
  document.body.classList.toggle('dark', isDark);
  try {
    const config = await getConfig();
    config.settings = config.settings || {};
    config.settings.theme = isDark ? 'dark' : 'light';
    await updateConfig(config);
  } catch (err) { console.error('Failed to save theme:', err); }
});

async function renderKeywordEditor() {
  try {
    const rules = await loadRules();
    const allTypes = { ...(rules.expense || {}), ...(rules.income || {}) };

    $keywordEditor.innerHTML = Object.entries(allTypes).map(([cat, cfg]) => `
      <div class="kw-category-item">
        <div class="kw-category-header">${getCategoryEmoji(cat)} ${cat}</div>
        <input type="text" class="kw-input" data-category="${escapeHtml(cat)}"
               value="${escapeHtml((cfg.keywords || []).join(', '))}"
               placeholder="关键词，用逗号分隔">
      </div>
    `).join('');
  } catch (err) {
    console.error('Failed to render keyword editor:', err);
  }
}

document.getElementById('btn-save-keywords').addEventListener('click', async () => {
  try {
    const config = await getConfig();
    const inputs = $keywordEditor.querySelectorAll('.kw-input');

    inputs.forEach(input => {
      const cat = input.dataset.category;
      const keywords = input.value.split(/[,，]/).map(k => k.trim()).filter(Boolean);

      // Find and update the category in either expense or income
      for (const type of ['expense', 'income']) {
        if (config.categories[type] && config.categories[type][cat]) {
          config.categories[type][cat].keywords = keywords;
          break;
        }
      }
    });

    await updateConfig(config);
    // Reload classifier rules
    currentRules = config.categories;
    alert('关键词已保存！');
  } catch (err) {
    console.error('Failed to save keywords:', err);
    alert('保存失败，请重试');
  }
});

// ── Export ───────────────────────────────────────────────
document.getElementById('btn-export').addEventListener('click', async () => {
  try {
    const result = await exportCSV();
    if (result.success) {
      alert(`已导出到：${result.path}`);
    }
  } catch (err) {
    console.error('Export failed:', err);
    alert('导出失败，请重试');
  }
});

// ── Helpers ──────────────────────────────────────────────
function getFilteredRecords() {
  if (currentFilter === '全部') return [...records];
  return records.filter(r => r.category === currentFilter);
}

function filterByPeriod(list, period) {
  const now = new Date();
  let start;
  switch (period) {
    case 'month':
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'lastMonth':
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      break;
    case 'year':
      start = new Date(now.getFullYear(), 0, 1);
      break;
    default:
      start = new Date(now.getFullYear(), now.getMonth(), 1);
  }
  let end;
  if (period === 'lastMonth') {
    end = new Date(now.getFullYear(), now.getMonth(), 1);
  } else {
    end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  }

  return list.filter(r => {
    const d = new Date(r.datetime);
    return d >= start && d < (period === 'lastMonth' ? end : new Date());
  });
}

function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

function pad(n) { return n.toString().padStart(2, '0'); }

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ── Keyboard shortcut: Ctrl+Enter to submit ──────────────
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    handleSubmit();
  }
  // ESC to close settings
  if (e.key === 'Escape' && !$settingsModal.classList.contains('hidden')) {
    closeSettings();
  }
});

// ── Start ────────────────────────────────────────────────
init();
