import { get, load, today, weekNumber, weekdayOf, saveNow } from './store.js';
import { h, clear, toast } from './ui.js';
import * as home from './modules/home.js';
import * as ddl from './modules/ddl.js';
import * as schedule from './modules/schedule.js';
import * as study from './modules/study.js';
import * as english from './modules/english.js';
import * as social from './modules/social.js';
import * as fitness from './modules/fitness.js';
import * as settings from './modules/settings.js';
const modules = { home, ddl, schedule, study, english, social, fitness, settings };

const NAV = [
  { key: 'home', label: '首页总览', tag: '' },
  { key: 'ddl', label: 'DDL 提醒', tag: '倒计时' },
  { key: 'schedule', label: '今日课程与作业', tag: '时间轴' },
  { key: 'study', label: 'AI 学习路线', tag: '进度树' },
  { key: 'english', label: '英语积累', tag: '间隔复习' },
  { key: 'social', label: '社交放松', tag: '跟进' },
  { key: 'fitness', label: '身材管理', tag: '趋势曲线' }
];

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function currentRoute() {
  const key = location.hash.replace(/^#\/?/, '').split('/')[0];
  return modules[key] ? key : 'home';
}

function renderNav() {
  const nav = document.getElementById('nav');
  clear(nav);
  NAV.forEach((item) => {
    nav.append(h('a', { href: `#/${item.key}`, dataset: { key: item.key } },
      h('span', null, item.label),
      item.tag ? h('span', { class: 'tag' }, item.tag) : null
    ));
  });
}

function renderSettingsLink() {
  const sb = document.getElementById('sideBottom');
  clear(sb);
  sb.append(
    h('button', {
      class: 'btn btn-primary',
      style: 'width:100%;margin-bottom:8px',
      onclick: async () => {
        const res = await saveNow();
        if (res.ok) toast('已保存');
      }
    }, '保存'),
    h('a', { href: '#/settings', id: 'settingsLink' }, '设置')
  );
}

function updateSideMeta() {
  const d = get();
  const t = today();
  const week = weekNumber(t, d.meta.semesterStart);
  const wd = WEEKDAYS[weekdayOf(t)];
  const meta = document.getElementById('sideMeta');
  clear(meta);
  meta.append(h('div', null, `第 ${week} 周 · 今天 ${wd}`));
  meta.append(h('div', null, '数据已本地保存'));
}

function render() {
  const key = currentRoute();
  const view = document.getElementById('view');
  clear(view);
  modules[key].render(view);
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.key === key));
  const sLink = document.getElementById('settingsLink');
  if (sLink) sLink.classList.toggle('active', key === 'settings');
  updateSideMeta();
}

async function init() {
  await load();
  settings.applyTheme(get().meta.theme);
  renderNav();
  renderSettingsLink();
  window.addEventListener('hashchange', render);
  render();
}

init();
