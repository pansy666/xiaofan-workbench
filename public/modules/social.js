import { get, update, uid, today, openFollowups, appointmentLabel, isSyncedToDdl } from '../store.js';
import { h, clear, pageHeader, openModal, confirmDialog, formField, empty, tabs, badge, toast, select as makeSelect } from '../ui.js';

let tab = 'contacts';
let currentView = null;
let entFilter = 'all';

function rerender() {
  if (currentView) { clear(currentView); render(currentView); }
}

const ENT_TYPES = [
  { value: 'movie', label: '影视' },
  { value: 'book', label: '书' },
  { value: 'game', label: '游戏' },
  { value: 'other', label: '其他' }
];
const ENT_TYPE_LABEL = { movie: '影视', book: '书', game: '游戏', other: '其他' };
const ENT_STATUS = { want: '想看', doing: '在看', done: '看完' };
const ENT_FILTER = [{ value: 'all', label: '全部' }, ...ENT_TYPES];

function stars(n) {
  if (!n) return '未评分';
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

// ---------- 人脉 ----------

function openContactForm(existing) {
  const nameIn = h('input', { type: 'text', placeholder: '姓名', value: existing ? existing.name : '' });
  const groupIn = h('input', { type: 'text', placeholder: '分组，如：同学/老师/朋友', value: existing ? existing.group || '' : '' });
  const apptIn = h('input', { type: 'date', value: existing ? existing.appointmentDate || '' : '' });
  const noteIn = h('textarea', { placeholder: '备注（可选）' }, existing ? existing.note || '' : '');
  openModal({
    title: existing ? '编辑联系人' : '新增联系人',
    body: h('div', null,
      formField('姓名', nameIn), formField('分组', groupIn),
      formField('约见时间', apptIn), formField('备注', noteIn)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const name = nameIn.value.trim();
      if (!name) throw new Error('姓名不能为空');
      update((d) => {
        if (existing) {
          Object.assign(d.social.contacts.find((x) => x.id === existing.id), { name, group: groupIn.value, appointmentDate: apptIn.value || null, note: noteIn.value });
        } else {
          d.social.contacts.push({ id: uid('so'), name, group: groupIn.value, appointmentDate: apptIn.value || null, note: noteIn.value, followups: [] });
        }
      });
      rerender();
    }
  });
}

function syncAppointment(contact) {
  const data = get();
  if (!contact.appointmentDate) { toast('请先设置约见时间'); return; }
  if (isSyncedToDdl(data.ddls, contact.id)) { toast('这个约见已在 DDL 里'); return; }
  update((d) => {
    d.ddls.push({
      id: uid('d'), title: `约见 ${contact.name}`, type: 'social',
      dueDate: contact.appointmentDate, refId: null, sourceId: contact.id,
      priority: 'medium', note: '', done: false
    });
  });
  toast('已同步到 DDL 提醒');
  rerender();
}

function openFollowupForm(contact) {
  const todoIn = h('input', { type: 'text', placeholder: '要跟进的事' });
  const dueIn = h('input', { type: 'date', value: today() });
  openModal({
    title: '新增待跟进',
    body: h('div', null, formField('事项', todoIn), formField('截止', dueIn)),
    confirmText: '添加',
    onConfirm: () => {
      const todo = todoIn.value.trim();
      if (!todo) throw new Error('事项不能为空');
      update((d) => {
        d.social.contacts.find((x) => x.id === contact.id).followups.push({ id: uid('f'), todo, due: dueIn.value, done: false });
      });
      rerender();
    }
  });
}

function renderContacts(view, data) {
  const contacts = data.social.contacts;
  const open = openFollowups(contacts, today());

  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openContactForm(null) }, '＋ 新增联系人'),
    h('span', { class: 'spacer' }),
    h('span', { class: 'small' }, `待跟进 ${open.length} 项`)
  ));

  if (contacts.length === 0) {
    view.append(h('div', { class: 'card' }, empty('还没有联系人', null)));
    return;
  }

  contacts.forEach((c) => {
    const card = h('details', { class: 'card' });
    const overdueCount = (c.followups || []).filter((f) => !f.done && f.due && f.due < today()).length;
    card.append(h('summary', { style: 'cursor:pointer;display:flex;align-items:center;gap:8px' },
      h('span', { style: 'font-weight:600' }, c.name),
      c.group ? badge(c.group) : null,
      overdueCount > 0 ? badge('有跟进过期', 'badge-danger') : null,
      h('span', { class: 'small', style: 'margin-left:auto' }, appointmentLabel(c)),
      h('button', { class: 'btn btn-sm', style: 'margin-left:2px', onclick: (e) => { e.stopPropagation(); syncAppointment(c); } }, '→DDL')
    ));
    const body = h('div', { style: 'margin-top:8px' });
    if (c.note) body.append(h('div', { class: 'small', style: 'margin-bottom:6px' }, `备注：${c.note}`));
    (c.followups || []).forEach((f) => {
      const overdue = !f.done && f.due && f.due < today();
      body.append(h('div', { class: 'chk', style: 'padding:3px 0' },
        h('input', { type: 'checkbox', checked: f.done, onchange: () => { update((d) => { const x = d.social.contacts.find((i) => i.id === c.id).followups.find((i) => i.id === f.id); x.done = !x.done; }); rerender(); } }),
        h('span', { style: f.done ? 'text-decoration:line-through;color:var(--text-3)' : '' }, f.todo),
        h('span', { class: 'small', style: overdue ? 'color:var(--danger-dark);font-weight:600' : '' }, overdue ? `已过期 ${f.due}` : (f.due ? `截止 ${f.due}` : '')),
        h('button', { class: 'btn-link', style: 'margin-left:auto;color:var(--danger-dark)', onclick: () => { update((d) => { const cc = d.social.contacts.find((i) => i.id === c.id); cc.followups = cc.followups.filter((i) => i.id !== f.id); }); rerender(); } }, '×')
      ));
    });
    body.append(
      h('button', { class: 'btn-link', onclick: () => openFollowupForm(c) }, '+ 待跟进'),
      h('span', { style: 'margin:0 6px' }),
      h('button', { class: 'btn-link', onclick: () => openContactForm(c) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog(`删除联系人「${c.name}」？`)) { update((d) => { d.social.contacts = d.social.contacts.filter((x) => x.id !== c.id); }); rerender(); } } }, '删除')
    );
    card.append(body);
    view.append(card);
  });
}

// ---------- 娱乐 ----------

function openEntForm(existing) {
  const typeSel = makeSelect(ENT_TYPES, existing ? existing.type : 'movie', null);
  const titleIn = h('input', { type: 'text', placeholder: '名称', value: existing ? existing.title : '' });
  const statusSel = makeSelect(Object.entries(ENT_STATUS).map(([k, v]) => ({ value: k, label: v })), existing ? existing.status : 'want', null);
  const ratingSel = makeSelect([0, 1, 2, 3, 4, 5].map((n) => ({ value: n, label: n === 0 ? '未评分' : `${n} 星` })), existing ? (existing.rating || 0) : 0, null);
  const reviewIn = h('textarea', { placeholder: '短评（可选）' }, existing ? existing.review || '' : '');
  openModal({
    title: existing ? '编辑' : '新增',
    body: h('div', null,
      h('div', { style: 'display:flex;gap:10px' }, formField('类型', typeSel), formField('状态', statusSel)),
      formField('名称', titleIn),
      formField('评分', ratingSel),
      formField('短评', reviewIn)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const title = titleIn.value.trim();
      if (!title) throw new Error('名称不能为空');
      update((d) => {
        if (existing) {
          Object.assign(d.social.entertainment.find((x) => x.id === existing.id), { type: typeSel.value, title, status: statusSel.value, rating: Number(ratingSel.value) || null, review: reviewIn.value });
        } else {
          d.social.entertainment.push({ id: uid('en'), type: typeSel.value, title, status: statusSel.value, rating: Number(ratingSel.value) || null, review: reviewIn.value });
        }
      });
      rerender();
    }
  });
}

function renderEntertainment(view, data) {
  const list = data.social.entertainment;
  view.append(h('div', { class: 'list-toolbar' },
    h('button', { class: 'btn btn-primary', onclick: () => openEntForm(null) }, '＋ 新增'),
    h('span', { class: 'spacer' }),
    ENT_FILTER.map((t) => h('button', {
      class: 'btn btn-sm' + (entFilter === t.value ? ' btn-primary' : ''),
      onclick: () => { entFilter = t.value; rerender(); }
    }, t.label))
  ));

  const filtered = entFilter === 'all' ? list : list.filter((x) => x.type === entFilter);
  const box = h('div', { class: 'card' });
  if (filtered.length === 0) box.append(empty('清单为空', null));
  filtered.forEach((e) => {
    box.append(h('div', { class: 'row' },
      badge(ENT_TYPE_LABEL[e.type] || e.type),
      h('div', { class: 'grow' },
        h('span', { style: e.status === 'done' ? '' : '' }, e.title),
        e.review ? h('div', { class: 'small' }, e.review) : null
      ),
      h('span', { class: 'small', style: 'color:#BA7517' }, stars(e.rating)),
      h('span', { class: 'small' }, ENT_STATUS[e.status] || e.status),
      h('button', { class: 'btn-link', onclick: () => openEntForm(e) }, '编辑'),
      h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => { if (await confirmDialog(`删除「${e.title}」？`)) { update((d) => { d.social.entertainment = d.social.entertainment.filter((x) => x.id !== e.id); }); rerender(); } } }, '删除')
    ));
  });
  view.append(box);
}

export function render(view) {
  currentView = view;
  const data = get();
  view.append(pageHeader('社交放松', '人脉跟进 + 娱乐清单'));
  view.append(tabs([
    { key: 'contacts', label: '人脉', onClick: () => { tab = 'contacts'; rerender(); } },
    { key: 'entertainment', label: '娱乐', onClick: () => { tab = 'entertainment'; rerender(); } }
  ], tab));

  if (tab === 'contacts') renderContacts(view, data);
  else renderEntertainment(view, data);
}
