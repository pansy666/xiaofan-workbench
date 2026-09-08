import {
  get, update, uid, today, addDays, reviewWord, reviewQueue, minutesOn
} from '../store.js';
import { h, clear, pageHeader, openModal, confirmDialog, formField, empty, tabs, badge } from '../ui.js';

let tab = 'time';
let currentView = null;

function rerender() {
  if (currentView) { clear(currentView); render(currentView); }
}

const TABS = [
  { key: 'time', label: '时长记录' },
  { key: 'words', label: '生词本' },
  { key: 'patterns', label: '句型库' },
  { key: 'mistakes', label: '易错点' }
];

function totalMinutes(arr) {
  return arr.reduce((s, r) => s + (r.minutes || 0), 0);
}
function recentMinutes(arr, days) {
  const from = addDays(today(), -(days - 1));
  return arr.filter((r) => r.date >= from).reduce((s, r) => s + (r.minutes || 0), 0);
}

function metric(label, value) {
  return h('div', { class: 'metric' },
    h('div', { class: 'label' }, label),
    h('div', { class: 'value' }, value)
  );
}

// ---------- 时长记录 ----------

function renderTime(view, data) {
  const eng = data.english;
  const lToday = minutesOn(eng.listening, today());
  const sToday = minutesOn(eng.speaking, today());

  const lIn = h('input', { type: 'number', min: 0, value: lToday || 0, style: 'width:100px' });
  const sIn = h('input', { type: 'number', min: 0, value: sToday || 0, style: 'width:100px' });

  const save = () => {
    const lm = Math.max(0, Number(lIn.value) || 0);
    const sm = Math.max(0, Number(sIn.value) || 0);
    update((d) => {
      for (const [type, mins] of [['listening', lm], ['speaking', sm]]) {
        const arr = d.english[type];
        const ex = arr.find((r) => r.date === today());
        if (ex) ex.minutes = mins;
        else if (mins > 0) arr.push({ id: uid(), date: today(), minutes: mins });
      }
    });
    rerender();
  };

  view.append(h('div', { class: 'card' },
    h('h2', null, '今日记录'),
    h('div', { style: 'display:flex;align-items:flex-end;gap:12px' },
      formField('今日听力（分钟）', lIn),
      formField('今日口语（分钟）', sIn),
      h('button', { class: 'btn btn-primary', style: 'margin-bottom:10px', onclick: save }, '保存')
    )
  ));

  const stats = h('div', { class: 'metric-grid', style: 'margin-top:12px' });
  stats.append(
    metric('今日听力', `${lToday} 分`),
    metric('今日口语', `${sToday} 分`),
    metric('近7天听力', `${recentMinutes(eng.listening, 7)} 分`),
    metric('累计听力', `${totalMinutes(eng.listening)} 分`),
    metric('累计口语', `${totalMinutes(eng.speaking)} 分`)
  );
  view.append(stats);

  const hist = h('div', { class: 'card' }, h('h2', null, '历史记录'));
  const all = [...eng.listening.map((r) => ({ ...r, kind: '听' })), ...eng.speaking.map((r) => ({ ...r, kind: '说' }))]
    .sort((a, b) => b.date.localeCompare(a.date));
  if (all.length === 0) hist.append(empty('还没有记录', null));
  all.forEach((r) => hist.append(h('div', { class: 'row' },
    h('span', { class: 'grow' }, r.date), h('span', { class: 'muted' }, r.kind), h('span', null, `${r.minutes} 分`)
  )));
  view.append(hist);
}

// ---------- 生词本 ----------

function openWordForm(existing) {
  const wordIn = h('input', { type: 'text', placeholder: '单词', value: existing ? existing.word : '' });
  const phIn = h('input', { type: 'text', placeholder: '音标（可选）', value: existing ? existing.phonetic || '' : '' });
  const meanIn = h('input', { type: 'text', placeholder: '释义', value: existing ? existing.meaning || '' : '' });
  const exIn = h('input', { type: 'text', placeholder: '例句（可选）', value: existing ? existing.example || '' : '' });
  openModal({
    title: existing ? '编辑生词' : '新增生词',
    body: h('div', null,
      formField('单词', wordIn), formField('音标', phIn), formField('释义', meanIn), formField('例句', exIn)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const word = wordIn.value.trim();
      if (!word) throw new Error('单词不能为空');
      update((d) => {
        if (existing) {
          Object.assign(d.english.words.find((x) => x.id === existing.id), { word, phonetic: phIn.value, meaning: meanIn.value, example: exIn.value });
        } else {
          d.english.words.push({ id: uid('w'), word, phonetic: phIn.value, meaning: meanIn.value, example: exIn.value, addedDate: today(), stage: 0, nextReview: addDays(today(), 1) });
        }
      });
      rerender();
    }
  });
}

function renderWords(view, data) {
  const words = data.english.words;
  const queue = reviewQueue(words, today());

  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openWordForm(null) }, '＋ 新增生词'),
    h('span', { class: 'spacer' }),
    h('span', { class: 'small' }, `共 ${words.length} 词 · 待复习 ${queue.length}`)
  ));

  if (queue.length > 0) {
    const q = h('div', { class: 'card' }, h('h2', null, `待复习（${queue.length}）`));
    queue.forEach((w) => {
      q.append(h('div', { class: 'row' },
        h('div', { class: 'grow' },
          h('span', { style: 'font-weight:600' }, w.word),
          h('span', { class: 'muted' }, ` ${w.phonetic || ''} ${w.meaning || ''}`)
        ),
        h('button', { class: 'btn btn-sm', onclick: () => { update((d) => { const x = d.english.words.find((i) => i.id === w.id); const r = reviewWord(x, false, today()); x.stage = r.stage; x.nextReview = r.nextReview; }); rerender(); } }, '忘了'),
        h('button', { class: 'btn btn-sm btn-primary', onclick: () => { update((d) => { const x = d.english.words.find((i) => i.id === w.id); const r = reviewWord(x, true, today()); x.stage = r.stage; x.nextReview = r.nextReview; }); rerender(); } }, '记得')
      ));
    });
    view.append(q);
  }

  const all = h('div', { class: 'card' }, h('h2', null, '全部生词'));
  if (words.length === 0) all.append(empty('还没有生词', null));
  [...words].sort((a, b) => a.nextReview.localeCompare(b.nextReview)).forEach((w) => {
    all.append(h('div', { class: 'row' },
      h('div', { class: 'grow' },
        h('span', { style: 'font-weight:600' }, w.word),
        h('span', { class: 'muted' }, ` ${w.phonetic || ''} ${w.meaning || ''}`)
      ),
      badge(`阶段 ${w.stage ?? 0}`),
      h('span', { class: 'small' }, `下次 ${w.nextReview || '—'}`),
      h('button', { class: 'btn-link', onclick: () => openWordForm(w) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog(`删除「${w.word}」？`)) { update((d) => { d.english.words = d.english.words.filter((x) => x.id !== w.id); }); rerender(); } } }, '删除')
    ));
  });
  view.append(all);
}

// ---------- 句型 / 易错点（简单列表） ----------

function openItemForm(key, existing, label, field2label) {
  const contentIn = h('input', { type: 'text', placeholder: label, value: existing ? existing.content : '' });
  const fixIn = field2label ? h('input', { type: 'text', placeholder: field2label, value: existing ? existing.fix || '' : '' }) : null;
  openModal({
    title: existing ? '编辑' : '新增',
    body: h('div', null, formField(label, contentIn), fixIn ? formField(field2label, fixIn) : null),
    confirmText: '保存',
    onConfirm: () => {
      const content = contentIn.value.trim();
      if (!content) throw new Error('内容不能为空');
      update((d) => {
        if (existing) {
          Object.assign(d.english[key].find((x) => x.id === existing.id), { content, fix: fixIn ? fixIn.value : undefined });
        } else {
          d.english[key].push({ id: uid(), date: today(), content, fix: fixIn ? fixIn.value : '' });
        }
      });
      rerender();
    }
  });
}

function renderList(view, data, key, label, hasFix) {
  const arr = data.english[key];
  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openItemForm(key, null, label, hasFix ? '改正' : null) }, `＋ 新增`),
    h('span', { class: 'spacer' }),
    h('span', { class: 'small' }, `共 ${arr.length} 条`)
  ));
  const list = h('div', { class: 'card' });
  if (arr.length === 0) list.append(empty(`还没有${label}`, null));
  [...arr].sort((a, b) => b.date.localeCompare(a.date)).forEach((item) => {
    list.append(h('div', { class: 'row' },
      h('div', { class: 'grow' },
        h('div', null, item.content),
        hasFix && item.fix ? h('div', { class: 'small', style: 'color:var(--success)' }, `→ ${item.fix}`) : null,
        h('div', { class: 'small' }, item.date)
      ),
      h('button', { class: 'btn-link', onclick: () => openItemForm(key, item, label, hasFix ? '改正' : null) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog('确定删除？')) { update((d) => { d.english[key] = d.english[key].filter((x) => x.id !== item.id); }); rerender(); } } }, '删除')
    ));
  });
  view.append(list);
}

export function render(view) {
  currentView = view;
  const data = get();
  view.append(pageHeader('英语积累', '只做记录：时长、生词、句型、易错点'));
  view.append(tabs(TABS.map((t) => ({ key: t.key, label: t.label, onClick: () => { tab = t.key; rerender(); } })), tab));

  if (tab === 'time') renderTime(view, data);
  else if (tab === 'words') renderWords(view, data);
  else if (tab === 'patterns') renderList(view, data, 'patterns', '句型', false);
  else renderList(view, data, 'mistakes', '易错点', true);
}
