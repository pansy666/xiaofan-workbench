// 数据层：加载 / 保存 / 订阅 / 工具。所有模块通过它读写 data.json。

const state = {
  data: null,
  listeners: new Set(),
  chain: Promise.resolve()
};

let baseUrl = '';

export function setBaseUrl(url) {
  baseUrl = url || '';
}

export function get() {
  return state.data;
}

export function subscribe(fn) {
  state.listeners.add(fn);
  return () => state.listeners.delete(fn);
}

function emit() {
  for (const fn of state.listeners) fn(state.data);
}

function toast(msg) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3000);
}

// 保存当前数据；返回本次保存的 Promise（resolve=成功，reject=失败）。
// state.chain 会吞掉错误保持串行可用，错误通过 toast 提示。
export function persist() {
  const snapshot = JSON.stringify(state.data);
  const task = state.chain.then(async () => {
    const res = await fetch(baseUrl + '/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: snapshot
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.error || '保存失败');
    }
  });
  state.chain = task.catch((err) => toast(`保存失败：${err.message}`));
  return task;
}

// 手动保存：返回 { ok, error }
export async function saveNow() {
  try {
    await persist();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// 原地修改数据后立即通知并保存（串行写盘，避免并发乱序）
export function update(mutator) {
  mutator(state.data);
  emit();
  return persist();
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export async function load() {
  const res = await fetch(baseUrl + '/api/data');
  if (!res.ok) throw new Error('加载数据失败');
  state.data = await res.json();
  emit();
  return state.data;
}

export * from './logic.js';
