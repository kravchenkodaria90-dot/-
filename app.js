const STORAGE_KEY = 'budget-app-state-v1';

const defaultCategories = [
  'Зарплата',
  'Подработка',
  'Фриланс',
  'Продажа',
  'Подарок',
  'Проценты',
  'Продукты',
  'Кафе',
  'Рестораны',
  'Авто',
  'Транспорт',
  'Бензин',
  'Жилье',
  'Коммунальные услуги',
  'Интернет',
  'Телефон',
  'Здоровье',
  'Аптека',
  'Развлечения',
  'Путешествия',
  'Подписки',
  'Образование',
  'Спорт',
  'Одежда',
  'Дом',
  'Дети',
  'Животные',
  'Прочее',
];

const limits = {
  Продукты: 50000,
  Кафе: 15000,
  Авто: 30000,
  Интернет: 15000,
};

const state = loadState();

const nodes = {
  form: document.querySelector('#transactionForm'),
  transactionId: document.querySelector('#transactionId'),
  date: document.querySelector('#dateInput'),
  type: document.querySelector('#typeInput'),
  amount: document.querySelector('#amountInput'),
  category: document.querySelector('#categoryInput'),
  comment: document.querySelector('#commentInput'),
  search: document.querySelector('#searchInput'),
  filterType: document.querySelector('#filterType'),
  currency: document.querySelector('#currencyInput'),
  table: document.querySelector('#transactionsTable'),
  toast: document.querySelector('#toast'),
  categoryChart: document.querySelector('#categoryChart'),
  monthChart: document.querySelector('#monthChart'),
};

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    return {
      transactions: [],
      currency: '₸',
      theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    };
  }

  try {
    return JSON.parse(saved);
  } catch {
    return { transactions: [], currency: '₸', theme: 'light' };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatMoney(value) {
  return `${Math.round(value).toLocaleString('ru-RU')} ${state.currency}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function showToast(message) {
  nodes.toast.textContent = message;
  nodes.toast.classList.add('show');
  window.setTimeout(() => nodes.toast.classList.remove('show'), 2400);
}

function transactionSign(type) {
  return type === 'income' || type === 'saving' ? 1 : -1;
}

function typeLabel(type) {
  return {
    income: 'Доход',
    expense: 'Расход',
    transfer: 'Перевод',
    saving: 'Накопление',
  }[type];
}

function init() {
  document.documentElement.dataset.theme = state.theme;
  nodes.date.value = today();
  nodes.currency.value = state.currency;
  nodes.category.innerHTML = defaultCategories.map((name) => `<option value="${name}">${name}</option>`).join('');
  bindEvents();
  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function bindEvents() {
  nodes.form.addEventListener('submit', handleSubmit);
  nodes.search.addEventListener('input', renderTransactions);
  nodes.filterType.addEventListener('change', renderTransactions);
  nodes.currency.addEventListener('change', () => {
    state.currency = nodes.currency.value;
    saveState();
    render();
  });

  document.querySelector('#themeToggle').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
    saveState();
  });

  document.querySelector('#quickAddButton').addEventListener('click', () => {
    document.querySelector('#operations').scrollIntoView({ behavior: 'smooth', block: 'start' });
    nodes.amount.focus();
  });

  document.querySelector('#seedButton').addEventListener('click', seedData);
  document.querySelector('#exportButton').addEventListener('click', exportJson);
  document.querySelector('#importInput').addEventListener('change', importJson);

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && document.activeElement.tagName !== 'INPUT') {
      event.preventDefault();
      nodes.search.focus();
    }
    if (event.key.toLowerCase() === 'n' && document.activeElement.tagName !== 'INPUT') {
      nodes.amount.focus();
    }
  });
}

function handleSubmit(event) {
  event.preventDefault();

  const payload = {
    id: nodes.transactionId.value || crypto.randomUUID(),
    date: nodes.date.value,
    type: nodes.type.value,
    amount: Number(nodes.amount.value),
    category: nodes.category.value,
    comment: nodes.comment.value.trim(),
    createdAt: new Date().toISOString(),
  };

  if (!payload.amount || payload.amount < 1) {
    showToast('Введите сумму больше нуля');
    return;
  }

  const index = state.transactions.findIndex((item) => item.id === payload.id);
  if (index >= 0) {
    state.transactions[index] = { ...state.transactions[index], ...payload, updatedAt: new Date().toISOString() };
    showToast('Операция обновлена');
  } else {
    state.transactions.unshift(payload);
    showToast('Операция добавлена');
  }

  nodes.form.reset();
  nodes.transactionId.value = '';
  nodes.date.value = today();
  saveState();
  render();
}

function getFilteredTransactions() {
  const query = nodes.search.value.trim().toLowerCase();
  const type = nodes.filterType.value;

  return state.transactions
    .filter((item) => type === 'all' || item.type === type)
    .filter((item) => {
      if (!query) return true;
      const haystack = [item.date, item.amount, typeLabel(item.type), item.category, item.comment].join(' ').toLowerCase();
      return haystack.includes(query);
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function render() {
  renderSummary();
  renderLimits();
  renderTransactions();
  drawCategoryChart();
  drawMonthChart();
}

function renderSummary() {
  const totals = state.transactions.reduce(
    (acc, item) => {
      const amount = Number(item.amount);
      if (item.type === 'income') acc.income += amount;
      if (item.type === 'expense') acc.expense += amount;
      if (item.type === 'saving') acc.saving += amount;
      acc.balance += amount * transactionSign(item.type);
      return acc;
    },
    { income: 0, expense: 0, saving: 0, balance: 0 },
  );

  const percent = totals.income ? Math.round((totals.saving / totals.income) * 100) : 0;
  document.querySelector('#totalBalance').textContent = formatMoney(totals.balance);
  document.querySelector('#incomeTotal').textContent = formatMoney(totals.income);
  document.querySelector('#expenseTotal').textContent = formatMoney(totals.expense);
  document.querySelector('#savingTotal').textContent = formatMoney(totals.saving);
  document.querySelector('#remainingTotal').textContent = formatMoney(totals.income - totals.expense - totals.saving);
  document.querySelector('#savingPercent').textContent = `Накопления: ${percent}%`;
  document.querySelector('#cardIncome').textContent = formatMoney(totals.income);
  document.querySelector('#cardExpense').textContent = formatMoney(totals.expense);
  document.querySelector('#cardSavings').textContent = formatMoney(totals.saving);
}

function renderLimits() {
  const expenseByCategory = getExpensesByCategory();
  const html = Object.entries(limits)
    .map(([category, limit]) => {
      const spent = expenseByCategory[category] || 0;
      const percent = Math.min(Math.round((spent / limit) * 100), 160);
      const isOver = spent > limit;
      return `
        <div class="limit-row">
          <header>
            <strong>${category}</strong>
            <span>${formatMoney(spent)} из ${formatMoney(limit)}</span>
          </header>
          <div class="limit-track">
            <span class="${isOver ? 'over' : ''}" style="width: ${Math.min(percent, 100)}%"></span>
          </div>
          ${isOver ? `<small>Превышение: ${formatMoney(spent - limit)}</small>` : ''}
        </div>
      `;
    })
    .join('');

  document.querySelector('#limitsList').innerHTML = html;
}

function renderTransactions() {
  const rows = getFilteredTransactions()
    .slice(0, 80)
    .map((item) => {
      const signedAmount = item.amount * transactionSign(item.type);
      const amountClass = signedAmount >= 0 ? 'amount-income' : 'amount-expense';
      return `
        <tr>
          <td>${new Date(item.date).toLocaleDateString('ru-RU')}</td>
          <td>${typeLabel(item.type)}</td>
          <td>${item.category}</td>
          <td>${item.comment || '—'}</td>
          <td class="${amountClass}">${formatMoney(signedAmount)}</td>
          <td>
            <div class="row-actions">
              <button class="small-button" data-edit="${item.id}" type="button">Изм.</button>
              <button class="small-button" data-delete="${item.id}" type="button">Удал.</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  nodes.table.innerHTML = rows || `<tr><td colspan="6">Пока нет операций. Добавьте первую или загрузите тестовые данные.</td></tr>`;

  nodes.table.querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => editTransaction(button.dataset.edit));
  });
  nodes.table.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => deleteTransaction(button.dataset.delete));
  });
}

function editTransaction(id) {
  const item = state.transactions.find((transaction) => transaction.id === id);
  if (!item) return;
  nodes.transactionId.value = item.id;
  nodes.date.value = item.date;
  nodes.type.value = item.type;
  nodes.amount.value = item.amount;
  nodes.category.value = item.category;
  nodes.comment.value = item.comment || '';
  document.querySelector('#operations').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function deleteTransaction(id) {
  state.transactions = state.transactions.filter((item) => item.id !== id);
  saveState();
  render();
  showToast('Операция удалена');
}

function getExpensesByCategory() {
  return state.transactions.reduce((acc, item) => {
    if (item.type === 'expense') acc[item.category] = (acc[item.category] || 0) + Number(item.amount);
    return acc;
  }, {});
}

function drawCategoryChart() {
  const data = Object.entries(getExpensesByCategory()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  drawBarChart(nodes.categoryChart, data, ['#2563eb', '#14b8a6', '#f97316', '#ef4444', '#8b5cf6', '#22c55e', '#06b6d4', '#f59e0b']);
}

function drawMonthChart() {
  const grouped = {};
  state.transactions.forEach((item) => {
    const month = item.date.slice(0, 7);
    grouped[month] ||= { income: 0, expense: 0 };
    if (item.type === 'income') grouped[month].income += Number(item.amount);
    if (item.type === 'expense') grouped[month].expense += Number(item.amount);
  });

  const labels = Object.keys(grouped).sort().slice(-6);
  const data = labels.map((label) => [label, grouped[label].income, grouped[label].expense]);
  drawLineComparison(nodes.monthChart, data);
}

function prepareCanvas(canvas) {
  const context = canvas.getContext('2d');
  const scale = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * scale;
  canvas.height = 320 * scale;
  context.scale(scale, scale);
  context.clearRect(0, 0, rect.width, 320);
  return { context, width: rect.width, height: 320 };
}

function drawBarChart(canvas, data, colors) {
  const { context, width, height } = prepareCanvas(canvas);
  const padding = 34;
  const max = Math.max(...data.map((item) => item[1]), 1);
  context.font = '13px system-ui';
  context.textBaseline = 'middle';

  if (!data.length) {
    context.fillStyle = '#64748b';
    context.fillText('Нет данных для графика', padding, height / 2);
    return;
  }

  data.forEach(([label, value], index) => {
    const y = padding + index * 34;
    const barWidth = ((width - 210) * value) / max;
    context.fillStyle = colors[index % colors.length];
    roundRect(context, 140, y, barWidth, 18, 9);
    context.fill();
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted');
    context.fillText(label, padding, y + 9);
    context.fillText(formatMoney(value), 150 + barWidth, y + 9);
  });
}

function drawLineComparison(canvas, data) {
  const { context, width, height } = prepareCanvas(canvas);
  const padding = 42;
  const max = Math.max(...data.flatMap((item) => [item[1], item[2]]), 1);

  if (!data.length) {
    context.fillStyle = '#64748b';
    context.font = '13px system-ui';
    context.fillText('Нет данных для графика', padding, height / 2);
    return;
  }

  context.strokeStyle = 'rgba(100,116,139,.24)';
  context.lineWidth = 1;
  for (let i = 0; i < 5; i += 1) {
    const y = padding + i * ((height - padding * 2) / 4);
    context.beginPath();
    context.moveTo(padding, y);
    context.lineTo(width - padding, y);
    context.stroke();
  }

  drawSeries(context, data.map((item, index) => point(index, item[1], data.length, max, width, height, padding)), '#16a34a');
  drawSeries(context, data.map((item, index) => point(index, item[2], data.length, max, width, height, padding)), '#ef4444');

  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted');
  context.font = '12px system-ui';
  data.forEach((item, index) => {
    const x = point(index, 0, data.length, max, width, height, padding).x;
    context.fillText(item[0], x - 22, height - 12);
  });
}

function point(index, value, count, max, width, height, padding) {
  const x = padding + index * ((width - padding * 2) / Math.max(count - 1, 1));
  const y = height - padding - (value / max) * (height - padding * 2);
  return { x, y };
}

function drawSeries(context, points, color) {
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.beginPath();
  points.forEach((pointItem, index) => {
    if (index === 0) context.moveTo(pointItem.x, pointItem.y);
    else context.lineTo(pointItem.x, pointItem.y);
  });
  context.stroke();

  context.fillStyle = color;
  points.forEach((pointItem) => {
    context.beginPath();
    context.arc(pointItem.x, pointItem.y, 4, 0, Math.PI * 2);
    context.fill();
  });
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function seedData() {
  const samples = [
    ['income', 'Зарплата', 620000, 'Основная зарплата'],
    ['income', 'Фриланс', 180000, 'Проектный платеж'],
    ['expense', 'Продукты', 43000, 'Покупки на неделю'],
    ['expense', 'Кафе', 16800, 'Встреча с друзьями'],
    ['expense', 'Авто', 32500, 'Сервис и мойка'],
    ['expense', 'Интернет', 15000, 'Домашний интернет'],
    ['saving', 'Прочее', 90000, 'Пополнение цели'],
    ['expense', 'Образование', 28000, 'Курс'],
  ];

  state.transactions = samples.map(([type, category, amount, comment], index) => {
    const date = new Date();
    date.setDate(date.getDate() - index * 5);
    return {
      id: crypto.randomUUID(),
      date: date.toISOString().slice(0, 10),
      type,
      category,
      amount,
      comment,
      createdAt: new Date().toISOString(),
    };
  });

  saveState();
  render();
  showToast('Тестовые данные загружены');
}

function exportJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'budget-backup.json';
  link.click();
  URL.revokeObjectURL(url);
}

function importJson(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!Array.isArray(imported.transactions)) throw new Error('Invalid backup');
      state.transactions = imported.transactions;
      state.currency = imported.currency || state.currency;
      saveState();
      render();
      showToast('Backup импортирован');
    } catch {
      showToast('Не удалось импортировать JSON');
    }
  };
  reader.readAsText(file);
}

window.addEventListener('resize', () => {
  drawCategoryChart();
  drawMonthChart();
});

init();
