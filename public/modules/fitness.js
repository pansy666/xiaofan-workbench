import {
  get, update, uid, today, addDays, latestWeight, weekDelta, streakDays, trainingDates, weightGoalLabel, weightOnDate
} from '../store.js';
import { h, clear, pageHeader, openModal, confirmDialog, formField, empty, tabs, select as makeSelect } from '../ui.js';

let tab = 'weight';
let currentView = null;
let range = 7; // 体重曲线天数

function rerender() {
  if (currentView) { clear(currentView); render(currentView); }
}

function metric(label, value, hint) {
  return h('div', { class: 'metric' },
    h('div', { class: 'label' }, label),
    h('div', { class: 'value' }, value),
    hint ? h('div', { class: 'hint' }, hint) : null
  );
}

const MEALS = [
  { value: 'breakfast', label: '早餐' },
  { value: 'lunch', label: '午餐' },
  { value: 'dinner', label: '晚餐' },
  { value: 'snack', label: '加餐' }
];

// ---------- 体重 ----------

function weightChartSVG(records) {
  const sorted = [...records].filter((r) => r.weight != null).sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) return null;
  const W = 640, H = 180, padX = 14, padY = 20;
  let min = Math.min(...sorted.map((r) => r.weight));
  let max = Math.max(...sorted.map((r) => r.weight));
  if (max - min < 0.5) { const m = (max + min) / 2; min = m - 0.6; max = m + 0.6; }
  const pts = sorted.map((r, i) => {
    const x = padX + (i * (W - 2 * padX)) / (sorted.length - 1);
    const y = padY + (1 - (r.weight - min) / (max - min)) * (H - 2 * padY);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const dots = pts.map((p) => { const [x, y] = p.split(','); return `<circle cx="${x}" cy="${y}" r="3" fill="#1D9E75"/>`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img"><title>体重趋势</title>` +
    `<polyline points="${pts.join(' ')}" fill="none" stroke="#1D9E75" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}` +
    `<text x="${padX}" y="${H - 4}" font-size="11" fill="#9a99a0">${sorted[0].date}</text>` +
    `<text x="${W - padX}" y="${H - 4}" font-size="11" fill="#9a99a0" text-anchor="end">${sorted[sorted.length - 1].date}</text></svg>`;
}

function openWeightForm(existing) {
  const dateIn = h('input', { type: 'date', value: existing ? existing.date : today() });
  const wIn = h('input', { type: 'number', step: 0.1, placeholder: 'kg', value: existing ? existing.weight ?? '' : '' });
  const waistIn = h('input', { type: 'number', step: 0.1, placeholder: 'cm（可选）', value: existing ? existing.waist ?? '' : '' });
  const chestIn = h('input', { type: 'number', step: 0.1, placeholder: 'cm（可选）', value: existing ? existing.chest ?? '' : '' });
  const noteIn = h('input', { type: 'text', placeholder: '备注（可选）', value: existing ? existing.note || '' : '' });
  openModal({
    title: existing ? '编辑体重' : '记录体重',
    body: h('div', null,
      formField('日期', dateIn),
      h('div', { style: 'display:flex;gap:10px' }, formField('体重', wIn), formField('腰围', waistIn), formField('胸围', chestIn)),
      formField('备注', noteIn)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const weight = Number(wIn.value);
      if (!weight || weight <= 0) throw new Error('请填写有效体重');
      const payload = { date: dateIn.value, weight, waist: waistIn.value ? Number(waistIn.value) : null, chest: chestIn.value ? Number(chestIn.value) : null, note: noteIn.value };
      update((d) => {
        if (existing) Object.assign(d.fitness.weight.find((x) => x.id === existing.id), payload);
        else d.fitness.weight.push({ id: uid('w'), ...payload });
      });
      rerender();
    }
  });
}

function renderWeight(view, data) {
  const records = data.fitness.weight;
  const latest = latestWeight(records);
  const delta = weekDelta(records);
  const from = addDays(today(), -(range - 1));
  const inRange = records.filter((r) => r.date >= from);

  view.append(h('div', { class: 'metric-grid' },
    metric('当前体重', latest ? `${latest.weight}kg` : '—', delta != null ? `较上周 ${delta > 0 ? '+' : ''}${delta}kg` : null),
    metric('记录次数', `${records.length}`),
    metric('目标', weightGoalLabel(data.meta.fitnessGoal || 50))
  ));

  const hasToday = weightOnDate(records, today());
  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openWeightForm(null) }, '＋ 记录体重'),
    h('span', { class: 'spacer' }),
    h('span', { class: 'small' }, hasToday ? '今天已记录' : '今天还没记录')
  ));

  const chartCard = h('div', { class: 'card' });
  const head = h('div', { class: 'card-title' },
    h('h2', { style: 'margin:0' }, `体重趋势 · 近 ${range} 天`),
    h('div', { style: 'display:flex;gap:4px' },
      h('button', { class: 'btn btn-sm' + (range === 7 ? ' btn-primary' : ''), onclick: () => { range = 7; rerender(); } }, '7天'),
      h('button', { class: 'btn btn-sm' + (range === 30 ? ' btn-primary' : ''), onclick: () => { range = 30; rerender(); } }, '30天')
    )
  );
  chartCard.append(head);
  const svgStr = weightChartSVG(inRange);
  if (svgStr) {
    const wrap = document.createElement('div');
    wrap.innerHTML = svgStr;
    chartCard.append(wrap);
  } else {
    chartCard.append(h('p', { class: 'small' }, '记录至少两条体重后显示趋势曲线'));
  }
  view.append(chartCard);

  const list = h('div', { class: 'card' }, h('h2', null, '记录'));
  if (records.length === 0) list.append(empty('还没有记录', null));
  [...records].sort((a, b) => b.date.localeCompare(a.date)).forEach((r) => {
    list.append(h('div', { class: 'row' },
      h('span', { class: 'grow' }, r.date),
      h('span', { style: 'font-weight:600' }, `${r.weight}kg`),
      h('span', { class: 'small' }, [r.waist ? `腰${r.waist}` : '', r.chest ? `胸${r.chest}` : ''].filter(Boolean).join(' · ')),
      h('button', { class: 'btn-link', onclick: () => openWeightForm(r) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog('删除这条记录？')) { update((d) => { d.fitness.weight = d.fitness.weight.filter((x) => x.id !== r.id); }); rerender(); } } }, '删除')
    ));
  });
  view.append(list);
}

// ---------- 训练 ----------

function openTrainingForm(existing) {
  const dateIn = h('input', { type: 'date', value: existing ? existing.date : today() });
  const typeIn = h('input', { type: 'text', placeholder: '部位，如：胸 / 背 / 腿', value: existing ? existing.type || '' : '' });
  const durIn = h('input', { type: 'number', min: 0, placeholder: '分钟', value: existing ? existing.duration ?? '' : '' });
  const items = existing ? JSON.parse(JSON.stringify(existing.items || [])) : [];
  const itemsBox = h('div', {});

  function refreshItems() {
    clear(itemsBox);
    items.forEach((it, idx) => {
      itemsBox.append(h('div', { class: 'row' },
        h('span', { class: 'grow' }, `${it.name} ${it.sets}×${it.reps}${it.weight ? ` ${it.weight}kg` : ''}`),
        h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: () => { items.splice(idx, 1); refreshItems(); } }, '×')
      ));
    });
  }
  refreshItems();

  const nIn = h('input', { type: 'text', placeholder: '动作名' });
  const sIn = h('input', { type: 'number', min: 0, placeholder: '组', style: 'width:60px' });
  const rIn = h('input', { type: 'number', min: 0, placeholder: '次', style: 'width:60px' });
  const wIn = h('input', { type: 'number', step: 0.5, placeholder: 'kg', style: 'width:70px' });
  const addBox = h('div', { style: 'border:1px dashed var(--border-strong);border-radius:8px;padding:10px;margin-top:8px' },
    formField('动作', nIn),
    h('div', { style: 'display:flex;gap:8px' }, formField('组数', sIn), formField('次数', rIn), formField('重量', wIn)),
    h('button', { class: 'btn btn-sm btn-primary', onclick: () => { const name = nIn.value.trim(); if (!name) return; items.push({ name, sets: Number(sIn.value) || 0, reps: Number(rIn.value) || 0, weight: Number(wIn.value) || null }); nIn.value = ''; refreshItems(); } }, '添加动作')
  );

  openModal({
    title: existing ? '编辑训练' : '记录训练',
    body: h('div', null,
      h('div', { style: 'display:flex;gap:10px' }, formField('日期', dateIn), formField('部位', typeIn), formField('时长', durIn)),
      h('div', { class: 'small', style: 'margin:4px 0 6px' }, '动作'),
      itemsBox,
      addBox
    ),
    confirmText: '保存',
    onConfirm: () => {
      update((d) => {
        const payload = { date: dateIn.value, type: typeIn.value, duration: Number(durIn.value) || 0, items };
        if (existing) Object.assign(d.fitness.training.find((x) => x.id === existing.id), payload);
        else d.fitness.training.push({ id: uid('t'), ...payload });
      });
      rerender();
    }
  });
}

function renderTraining(view, data) {
  const training = data.fitness.training;
  const streak = streakDays(trainingDates(training), today());
  const weekCount = training.filter((t) => t.date >= addDays(today(), -6)).length;

  view.append(h('div', { class: 'metric-grid' },
    metric('连续打卡', `${streak} 天`),
    metric('本周训练', `${weekCount} 次`),
    metric('总次数', `${training.length}`)
  ));

  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openTrainingForm(null) }, '＋ 记录训练')
  ));

  const list = h('div', { class: 'card' });
  if (training.length === 0) list.append(empty('还没有训练记录', null));
  [...training].sort((a, b) => b.date.localeCompare(a.date)).forEach((t) => {
    const itemsTxt = (t.items || []).map((i) => `${i.name} ${i.sets}×${i.reps}${i.weight ? ` ${i.weight}kg` : ''}`).join('、');
    list.append(h('div', { class: 'row' },
      h('span', { class: 'grow' },
        h('div', null, `${t.date} · ${t.type || '未标部位'}`),
        itemsTxt ? h('div', { class: 'small' }, itemsTxt) : null
      ),
      h('span', { class: 'small' }, `${t.duration || 0} 分钟`),
      h('button', { class: 'btn-link', onclick: () => openTrainingForm(t) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog('删除这条训练？')) { update((d) => { d.fitness.training = d.fitness.training.filter((x) => x.id !== t.id); }); rerender(); } } }, '删除')
    ));
  });
  view.append(list);
}

// ---------- 饮食 ----------

function openMealForm(existing) {
  const dateIn = h('input', { type: 'date', value: existing ? existing.date : today() });
  const mealSel = makeSelect(MEALS, existing ? existing.meal : 'breakfast', null);
  const contentIn = h('input', { type: 'text', placeholder: '吃了什么', value: existing ? existing.content || '' : '' });
  const calIn = h('input', { type: 'number', min: 0, placeholder: 'kcal', value: existing ? existing.calories ?? '' : '' });
  openModal({
    title: existing ? '编辑饮食' : '记录饮食',
    body: h('div', null,
      h('div', { style: 'display:flex;gap:10px' }, formField('日期', dateIn), formField('餐次', mealSel)),
      formField('内容', contentIn),
      formField('热量', calIn)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const content = contentIn.value.trim();
      if (!content) throw new Error('内容不能为空');
      update((d) => {
        const payload = { date: dateIn.value, meal: mealSel.value, content, calories: Number(calIn.value) || 0 };
        if (existing) Object.assign(d.fitness.meals.find((x) => x.id === existing.id), payload);
        else d.fitness.meals.push({ id: uid('me'), ...payload });
      });
      rerender();
    }
  });
}

function renderMeals(view, data) {
  const meals = data.fitness.meals;
  const todayMeals = meals.filter((m) => m.date === today());
  const todayCal = todayMeals.reduce((s, m) => s + (m.calories || 0), 0);

  view.append(h('div', { class: 'metric-grid' },
    metric('今日摄入', `${todayCal} kcal`, '目标 1800'),
    metric('今日餐次', `${todayMeals.length}`)
  ));

  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openMealForm(null) }, '＋ 记录饮食')
  ));

  const list = h('div', { class: 'card' });
  if (meals.length === 0) list.append(empty('还没有饮食记录', null));
  [...meals].sort((a, b) => b.date.localeCompare(a.date)).forEach((m) => {
    const mealLabel = (MEALS.find((x) => x.value === m.meal) || {}).label || m.meal;
    list.append(h('div', { class: 'row' },
      h('span', { class: 'grow' },
        h('div', null, `${m.date} · ${mealLabel} · ${m.content}`)
      ),
      h('span', { class: 'small' }, `${m.calories || 0} kcal`),
      h('button', { class: 'btn-link', onclick: () => openMealForm(m) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog('删除这条饮食？')) { update((d) => { d.fitness.meals = d.fitness.meals.filter((x) => x.id !== m.id); }); rerender(); } } }, '删除')
    ));
  });
  view.append(list);
}

export function render(view) {
  currentView = view;
  const data = get();
  view.append(pageHeader('身材管理', '体重趋势 + 训练打卡 + 三餐饮食'));
  view.append(tabs([
    { key: 'weight', label: '体重', onClick: () => { tab = 'weight'; rerender(); } },
    { key: 'training', label: '训练', onClick: () => { tab = 'training'; rerender(); } },
    { key: 'meals', label: '饮食', onClick: () => { tab = 'meals'; rerender(); } }
  ], tab));

  if (tab === 'weight') renderWeight(view, data);
  else if (tab === 'training') renderTraining(view, data);
  else renderMeals(view, data);
}
