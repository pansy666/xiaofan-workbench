import { get, update } from '../store.js';
import { h, clear, pageHeader, formField, toast, select as makeSelect } from '../ui.js';

export function applyTheme(theme) {
  document.body.classList.toggle('dark', theme === 'dark');
}

export function render(view) {
  const data = get();
  const startIn = h('input', { type: 'date', value: data.meta.semesterStart });
  const weeksIn = h('input', { type: 'number', min: 1, value: data.meta.totalWeeks });
  const themeSel = makeSelect(
    [{ value: 'light', label: '浅色' }, { value: 'dark', label: '深色' }],
    data.meta.theme || 'light',
    null
  );

  view.append(pageHeader('设置', '学期起点决定「第几周」与单双周计算'));

  const card = h('div', { class: 'card' },
    formField('学期第 1 周周一', startIn),
    formField('学期总周数', weeksIn),
    formField('主题', themeSel),
    h('button', {
      class: 'btn btn-primary',
      onclick: () => {
        const weeks = Number(weeksIn.value);
        if (!startIn.value) { toast('请选择学期开始日期'); return; }
        update((d) => {
          d.meta.semesterStart = startIn.value;
          d.meta.totalWeeks = weeks > 0 ? weeks : 18;
          d.meta.theme = themeSel.value;
        });
        applyTheme(themeSel.value);
        toast('设置已保存');
      }
    }, '保存设置')
  );

  view.append(h('div', { class: 'card', style: 'margin-top:12px' },
    h('h2', null, '数据说明'),
    h('p', { class: 'small' }, '所有数据保存在项目根目录的 data.json 文件里，可随时打开查看、复制备份。'),
    h('p', { class: 'small' }, '每次启动会自动备份到 backups/ 目录（保留最近 10 份）。')
  ));
}
