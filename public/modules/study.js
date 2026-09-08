import {
  get, update, uid, today, buildTree, totalProgress, checkpointsDoneOn, subtreeIds
} from '../store.js';
import { h, clear, pageHeader, openModal, confirmDialog, formField, empty, select as makeSelect } from '../ui.js';

let collapsed = new Set();
let currentView = null;

function rerender() {
  if (currentView) { clear(currentView); render(currentView); }
}

function findNode(nodes, id) { return nodes.find((n) => n.id === id); }

function nodeOptions(nodes, excludeId) {
  return nodes
    .filter((n) => n.id !== excludeId)
    .map((n) => ({ value: n.id, label: n.name }));
}

function openNodeForm(existing, defaultParentId) {
  const data = get();
  const isEdit = !!existing;
  const nameIn = h('input', { type: 'text', placeholder: '节点名称', value: existing ? existing.name : '' });
  const pctIn = h('input', { type: 'number', min: 0, max: 100, value: existing ? Math.round((existing.progress || 0) * 100) : 0 });
  const parentSel = makeSelect(
    [{ value: '', label: '（作为根节点）' }].concat(nodeOptions(data.studyRoute.nodes, existing ? existing.id : null)),
    existing ? existing.parentId || '' : (defaultParentId || ''),
    null
  );

  openModal({
    title: isEdit ? '编辑节点' : '新增节点',
    body: h('div', null,
      formField('名称', nameIn),
      formField('进度（%）', pctIn),
      formField('父节点', parentSel)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const name = nameIn.value.trim();
      if (!name) throw new Error('名称不能为空');
      const progress = Math.max(0, Math.min(100, Number(pctIn.value) || 0)) / 100;
      update((d) => {
        if (isEdit) {
          const n = findNode(d.studyRoute.nodes, existing.id);
          Object.assign(n, { name, progress, parentId: parentSel.value || null });
        } else {
          d.studyRoute.nodes.push({ id: uid('n'), parentId: parentSel.value || null, name, progress, checkpoints: [], notes: [] });
        }
      });
      rerender();
    }
  });
}

function openCheckpointForm(node) {
  const nameIn = h('input', { type: 'text', placeholder: '打卡点，例如：学完某章' });
  openModal({
    title: '新增打卡点',
    body: h('div', null, formField('名称', nameIn)),
    confirmText: '添加',
    onConfirm: () => {
      const name = nameIn.value.trim();
      if (!name) throw new Error('名称不能为空');
      update((d) => {
        const n = findNode(d.studyRoute.nodes, node.id);
        n.checkpoints.push({ id: uid('cp'), name, done: false, date: null });
      });
      rerender();
    }
  });
}

function openNoteForm(node) {
  const titleIn = h('input', { type: 'text', placeholder: '笔记标题（可选）' });
  const contentIn = h('textarea', { placeholder: '笔记内容' });
  openModal({
    title: '新增笔记',
    body: h('div', null, formField('标题', titleIn), formField('内容', contentIn)),
    confirmText: '添加',
    onConfirm: () => {
      const content = contentIn.value.trim();
      if (!content) throw new Error('内容不能为空');
      update((d) => {
        const n = findNode(d.studyRoute.nodes, node.id);
        n.notes.push({ id: uid('nt'), date: today(), title: titleIn.value.trim(), content });
      });
      rerender();
    }
  });
}

async function removeNode(node, data) {
  const count = subtreeIds(data.studyRoute.nodes, node.id).length;
  const tip = count > 1 ? `（连同其 ${count - 1} 个子节点一起删除）` : '';
  if (await confirmDialog(`确定删除「${node.name}」${tip}？`)) {
    update((d) => {
      const ids = new Set(subtreeIds(d.studyRoute.nodes, node.id));
      d.studyRoute.nodes = d.studyRoute.nodes.filter((n) => !ids.has(n.id));
    });
    rerender();
  }
}

function renderNode(node, depth, data) {
  const isCollapsed = collapsed.has(node.id);
  const hasChildren = node.children && node.children.length > 0;
  const pct = Math.round((node.progress ?? 0) * 100);

  const card = h('div', { class: 'card', style: `margin-left:${depth * 22}px;margin-top:${depth ? '10px' : '0'}` });

  const head = h('div', { style: 'display:flex;align-items:center;gap:6px' });
  if (hasChildren) {
    head.append(h('button', {
      class: 'btn-link', title: '展开/折叠',
      onclick: () => { collapsed.has(node.id) ? collapsed.delete(node.id) : collapsed.add(node.id); rerender(); }
    }, isCollapsed ? '▸' : '▾'));
  } else {
    head.append(h('span', { style: 'width:14px;display:inline-block' }, ''));
  }
  head.append(h('span', { style: 'font-weight:600' }, node.name));
  head.append(h('span', { class: 'small', style: 'margin-left:auto' }, `${pct}%`));
  head.append(h('button', { class: 'btn-link', onclick: () => openNodeForm(node, null) }, '编辑'));
  head.append(h('button', { class: 'btn-link', onclick: () => openNodeForm(null, node.id) }, '+子'));
  head.append(h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: () => removeNode(node, data) }, '删除'));
  card.append(head);

  card.append(h('div', { class: 'progress', style: 'margin:6px 0' }, h('span', { style: `width:${pct}%` })));

  if (!isCollapsed) {
    (node.checkpoints || []).forEach((cp) => {
      card.append(h('div', { class: 'chk', style: 'padding:2px 0' },
        h('input', {
          type: 'checkbox', checked: cp.done,
          onchange: () => {
            update((d) => { const n = findNode(d.studyRoute.nodes, node.id); const c = n.checkpoints.find((x) => x.id === cp.id); c.done = !c.done; c.date = c.done ? today() : null; });
            rerender();
          }
        }),
        h('span', { style: cp.done ? 'text-decoration:line-through;color:var(--text-3)' : '' }, cp.name),
        h('button', { class: 'btn-link', style: 'margin-left:auto', onclick: () => { update((d) => { const n = findNode(d.studyRoute.nodes, node.id); n.checkpoints = n.checkpoints.filter((x) => x.id !== cp.id); }); rerender(); } }, '×')
      ));
    });
    card.append(h('button', { class: 'btn-link', onclick: () => openCheckpointForm(node) }, '+ 打卡点'));

    (node.notes || []).forEach((note) => {
      card.append(h('div', { class: 'row' },
        h('div', { class: 'grow' },
          h('div', null, note.title || '无标题'),
          h('div', { class: 'small' }, `${note.date} · ${note.content || ''}`)
        ),
        h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: () => { update((d) => { const n = findNode(d.studyRoute.nodes, node.id); n.notes = n.notes.filter((x) => x.id !== note.id); }); rerender(); } }, '删除')
      ));
    });
    card.append(h('button', { class: 'btn-link', onclick: () => openNoteForm(node) }, '+ 笔记'));

    if (hasChildren) {
      node.children.forEach((child) => card.append(renderNode(child, depth + 1, data)));
    }
  }

  return card;
}

export function render(view) {
  currentView = view;
  const data = get();
  const nodes = data.studyRoute.nodes;
  const roots = buildTree(nodes);
  const tp = Math.round(totalProgress(nodes) * 100);
  const todayCp = checkpointsDoneOn(nodes, today());

  view.append(pageHeader('AI 学习路线', `总进度 ${tp}% · 今日打卡 ${todayCp} 点`,
    h('button', { class: 'btn btn-primary', onclick: () => openNodeForm(null, null) }, '＋ 新增根节点')));

  if (roots.length === 0) {
    view.append(h('div', { class: 'card' }, empty('还没有学习路线，先建一个根节点', null)));
    return;
  }
  roots.forEach((root) => view.append(renderNode(root, 0, data)));
}
