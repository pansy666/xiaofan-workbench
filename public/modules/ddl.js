import { get, update, uid, today, ddlItems } from '../store.js';
import { h, clear, pageHeader, openModal, confirmDialog, formField, empty, badge } from '../ui.js';

const TYPES = [
  { value: 'all', label: '全部' },
  { value: 'course', label: '课程' },
  { value: 'project', label: '项目' },
  { value: 'exam', label: '考试' },
  { value: 'other', label: '其他' }
];
const TYPE_LABEL = { course: '课程', project: '项目', exam: '考试', other: '其他' };
const PRIORITY = { high: '高', medium: '中', low: '低' };

let filter = 'all';
let currentView = null;

function rerender() {
  if (currentView) {
    clear(currentView);
    render(currentView);
  }
}

function daysLeftText(n) {
  if (n > 0) return `剩 ${n} 天`;
  if (n === 0) return '今天';
  return `已过期 ${-n} 天`;
}

function renderRow(item, data, isDone) {
  const dotClass = isDone ? 'dot-green' : `dot-${item.level}`;
  const title = h('span', { style: isDone ? 'text-decoration:line-through;color:var(--text-3)' : '' }, item.title);
  const meta = [];
  if (item.courseName) meta.push(badge(item.courseName));
  meta.push(badge(TYPE_LABEL[item.type] || item.type));
  meta.push(badge(PRIORITY[item.priority] || item.priority));

  const right = h('div', { style: 'display:flex;align-items:center;gap:10px;' });
  if (!isDone) {
    right.append(
      h('span', { class: 'small' + (item.level === 'red' ? '' : ''), style: item.level === 'red' ? 'color:var(--danger-dark);font-weight:600' : 'color:var(--text-2)' }, daysLeftText(item.daysLeft)),
      h('input', {
        type: 'checkbox', title: '标记完成',
        onchange: () => {
          update((d) => { const x = d.ddls.find((i) => i.id === item.id); if (x) x.done = true; });
          rerender();
        }
      }),
      h('button', { class: 'btn-link', onclick: () => openForm(item) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: () => remove(item) }, '删除')
    );
  } else {
    right.append(
      h('span', { class: 'small' }, item.dueDate),
      h('input', { type: 'checkbox', checked: true, onchange: () => { update((d) => { const x = d.ddls.find((i) => i.id === item.id); if (x) x.done = false; }); rerender(); } })
    );
  }

  return h('div', { class: 'row' },
    h('span', { class: `dot ${dotClass}` }),
    h('div', { class: 'grow' }, title, h('div', { class: 'small', style: 'margin-top:2px' }, meta)),
    right
  );
}

function courseOptions(data) {
  return data.courses.map((c) => ({ value: c.id, label: c.name }));
}

function openForm(existing) {
  const data = get();
  const isEdit = !!existing;
  const titleIn = h('input', { type: 'text', placeholder: '例如：数据结构课程设计报告', value: existing ? existing.title : '' });
  const typeSel = h('select', null);
  TYPES.filter((t) => t.value !== 'all').forEach((t) => {
    const o = h('option', { value: t.value }, t.label);
    if (existing && existing.type === t.value) o.selected = true;
    typeSel.append(o);
  });
  const courseSel = h('select', null);
  courseSel.append(h('option', { value: '' }, '（不关联）'));
  courseOptions(data).forEach((c) => {
    const o = h('option', { value: c.value }, c.label);
    if (existing && existing.refId === c.value) o.selected = true;
    courseSel.append(o);
  });
  const dueIn = h('input', { type: 'date', value: existing ? existing.dueDate : today() });
  const prioSel = h('select', null);
  Object.entries(PRIORITY).forEach(([k, v]) => {
    const o = h('option', { value: k }, v);
    if (existing && existing.priority === k) o.selected = true;
    prioSel.append(o);
  });
  const noteIn = h('textarea', { placeholder: '备注（可选）' }, existing ? existing.note || '' : '');

  openModal({
    title: isEdit ? '编辑 DDL' : '新增 DDL',
    body: h('div', null,
      formField('标题', titleIn),
      formField('类型', typeSel),
      formField('关联课程', courseSel),
      formField('截止日期', dueIn),
      formField('优先级', prioSel),
      formField('备注', noteIn)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const title = titleIn.value.trim();
      if (!title) throw new Error('标题不能为空');
      const dueDate = dueIn.value;
      if (!dueDate) throw new Error('请选择截止日期');
      update((d) => {
        if (isEdit) {
          const x = d.ddls.find((i) => i.id === existing.id);
          Object.assign(x, { title, type: typeSel.value, refId: courseSel.value || null, dueDate, priority: prioSel.value, note: noteIn.value });
        } else {
          d.ddls.push({ id: uid('d'), title, type: typeSel.value, refId: courseSel.value || null, dueDate, priority: prioSel.value, note: noteIn.value, done: false });
        }
      });
      rerender();
    }
  });
}

async function remove(item) {
  const ok = await confirmDialog(`确定删除「${item.title}」吗？`);
  if (ok) {
    update((d) => { d.ddls = d.ddls.filter((i) => i.id !== item.id); });
    rerender();
  }
}

export function render(view) {
  currentView = view;
  const data = get();
  const items = ddlItems(data.ddls, data.courses, today());
  const done = data.ddls.filter((x) => x.done);
  const filtered = filter === 'all' ? items : items.filter((i) => i.type === filter);

  view.append(pageHeader('DDL 提醒', '红 ≤3 天 · 黄 ≤7 天 · 绿 >7 天',
    h('button', { class: 'btn btn-primary', onclick: () => openForm(null) }, '＋ 新增 DDL')));

  const toolbar = h('div', { class: 'list-toolbar' });
  TYPES.forEach((t) => {
    toolbar.append(h('button', {
      class: 'btn btn-sm' + (filter === t.value ? ' btn-primary' : ''),
      onclick: () => { filter = t.value; rerender(); }
    }, t.label));
  });
  toolbar.append(h('span', { class: 'spacer' }));
  toolbar.append(h('span', { class: 'small' }, `未完成 ${items.length} 个`));
  view.append(toolbar);

  const list = h('div', { class: 'card' });
  if (filtered.length === 0) {
    list.append(empty('没有未完成的 DDL', h('button', { class: 'btn btn-sm', onclick: () => openForm(null) }, '添加第一个')));
  } else {
    filtered.forEach((item) => list.append(renderRow(item, data, false)));
  }
  view.append(list);

  if (done.length > 0) {
    const arch = h('details', { class: 'card', style: 'margin-top:12px' });
    arch.append(h('summary', { style: 'cursor:pointer;color:var(--text-2)' }, `已完成归档（${done.length}）`));
    done.forEach((x) => arch.append(renderRow({ ...x, level: 'green' }, data, true)));
    view.append(arch);
  }
}
