// 轻量 UI 工具：创建元素、弹层、确认框、表单字段、空状态、toast。

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v);
    }
  }
  for (const c of children) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(node) {
  node.replaceChildren();
}

export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2800);
}

let modalStack = [];

export function openModal({ title, body, confirmText = '确定', cancelText = '取消', onConfirm, danger = false }) {
  const root = document.getElementById('modal-root');
  const overlay = h('div', { class: 'modal-overlay' });
  const box = h('div', { class: 'modal' });
  const head = h('div', { class: 'modal-head' }, h('span', { class: 'modal-title' }, title));
  const closeBtn = h('button', { class: 'modal-x', type: 'button', onclick: () => close() }, '×');
  head.append(closeBtn);
  const bodyEl = h('div', { class: 'modal-body' }, body);
  const foot = h('div', { class: 'modal-foot' });

  function close() {
    overlay.remove();
    modalStack = modalStack.filter((m) => m !== close);
  }

  if (onConfirm) {
    const cancel = h('button', { class: 'btn', type: 'button', onclick: close }, cancelText);
    const ok = h('button', {
      class: danger ? 'btn btn-danger' : 'btn btn-primary',
      type: 'button',
      onclick: async () => {
        ok.disabled = true;
        try {
          await onConfirm();
          close();
        } catch (e) {
          toast(e.message || '操作失败');
        } finally {
          ok.disabled = false;
        }
      }
    }, confirmText);
    foot.append(cancel, ok);
  } else {
    foot.append(h('button', { class: 'btn btn-primary', type: 'button', onclick: close }, '关闭'));
  }

  box.append(head, bodyEl, foot);
  overlay.append(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  root.append(overlay);
  modalStack.push(close);

  const first = box.querySelector('input, select, textarea');
  if (first) first.focus();
  return { close };
}

export function confirmDialog(message, { danger = true, confirmText = '删除' } = {}) {
  return new Promise((resolve) => {
    openModal({
      title: '确认',
      body: h('p', { class: 'confirm-text' }, message),
      confirmText,
      danger,
      onConfirm: () => resolve(true)
    });
    // 关闭时（点取消/×/遮罩）resolve false
    const root = document.getElementById('modal-root');
    const observer = new MutationObserver(() => {
      if (!root.querySelector('.modal-overlay')) {
        resolve(false);
        observer.disconnect();
      }
    });
    observer.observe(root, { childList: true });
  });
}

export function formField(label, input) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
}

export function empty(msg, actionNode) {
  return h('div', { class: 'empty' }, h('p', null, msg), actionNode || null);
}

export function badge(text, className = '') {
  return h('span', { class: `badge ${className}` }, text);
}

export function pageHeader(title, subtitle, actionNode) {
  return h('div', { class: 'page-head' },
    h('div', null, h('h1', null, title), subtitle ? h('p', { class: 'subtitle' }, subtitle) : null),
    actionNode || null
  );
}

export function tabs(items, active) {
  const wrap = h('div', { class: 'tabs' });
  items.forEach((it) => {
    const b = h('button', { class: 'tab' + (it.key === active ? ' active' : ''), type: 'button', onclick: it.onClick }, it.label);
    wrap.append(b);
  });
  return wrap;
}

export function select(options, selected, onChange) {
  const s = h('select', { onchange: onChange });
  options.forEach((o) => {
    const opt = h('option', { value: o.value }, o.label);
    if (o.value === selected) opt.selected = true;
    s.append(opt);
  });
  return s;
}
