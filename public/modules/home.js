import {
  get, today, toDate, weekNumber, weekdayOf,
  scheduleForDate, ddlItems, totalProgress, checkpointsDoneOn,
  minutesOn, reviewQueue, openFollowups, latestWeight, weekDelta, streakDays, trainingDates
} from '../store.js';
import { h, clear, pageHeader } from '../ui.js';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function fmtCN(dateStr) {
  const d = toDate(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function daysLeftText(n) {
  if (n > 0) return `剩 ${n} 天`;
  if (n === 0) return '今天';
  return `已过期 ${-n} 天`;
}

function summary(label, text, href) {
  return h('a', { href, style: 'text-decoration:none;color:inherit;display:block;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:10px 12px' },
    h('div', { style: 'font-size:12px;color:var(--text-2)' }, label),
    h('div', { style: 'font-size:13px;margin-top:2px' }, text)
  );
}

function courseCard(sched) {
  const card = h('div', { class: 'card' });
  card.append(h('h2', null, '今日课程'));
  if (sched.length === 0) {
    card.append(h('p', { class: 'small' }, '今天没有课'));
  } else {
    sched.forEach(({ course, session }) => {
      card.append(h('div', { style: 'display:flex;gap:12px;align-items:center;padding:6px 0;font-size:13px' },
        h('span', { style: `color:var(--text-3);width:46px` }, session.startTime),
        h('span', { class: 'dot', style: `background:${course.color || '#4A90D9'}` }),
        h('span', null, `${course.name} · ${course.location || ''}`)
      ));
    });
  }
  return card;
}

function ddlCard(ddls) {
  const card = h('div', { class: 'card' });
  const head = h('div', { class: 'card-title' },
    h('h2', { style: 'margin:0' }, 'DDL 倒计时'),
    h('span', { class: 'small' }, '红 ≤3 · 黄 ≤7')
  );
  card.append(head);
  if (ddls.length === 0) {
    card.append(h('p', { class: 'small' }, '没有未完成的 DDL'));
  } else {
    ddls.forEach((item) => {
      card.append(h('div', { style: 'display:flex;align-items:center;gap:10px;padding:5px 0;font-size:13px' },
        h('span', { class: `dot dot-${item.level}` }),
        h('span', { style: 'flex:1' }, item.title),
        h('span', { class: 'small', style: item.level === 'red' ? 'color:var(--danger-dark);font-weight:600' : '' }, daysLeftText(item.daysLeft))
      ));
    });
  }
  return card;
}

export function render(view) {
  const data = get();
  const t = today();
  const week = weekNumber(t, data.meta.semesterStart);
  const sched = scheduleForDate(data.courses, t, data.meta.semesterStart);
  const ddls = ddlItems(data.ddls, data.courses, t).slice(0, 3);

  const pendingHw = data.homework.filter((h) => h.status !== 'done');
  const nearestHw = pendingHw
    .filter((h) => h.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const nearestDays = nearestHw ? Math.ceil((toDate(nearestHw.dueDate) - toDate(t)) / 86400000) : null;

  const tp = Math.round(totalProgress(data.studyRoute.nodes) * 100);
  const todayCp = checkpointsDoneOn(data.studyRoute.nodes, t);
  const lMin = minutesOn(data.english.listening, t);
  const sMin = minutesOn(data.english.speaking, t);
  const queueN = reviewQueue(data.english.words, t).length;
  const openN = openFollowups(data.social.contacts, t).length;
  const wantN = data.social.entertainment.filter((e) => e.status === 'want').length;
  const latest = latestWeight(data.fitness.weight);
  const delta = weekDelta(data.fitness.weight);
  const streak = streakDays(trainingDates(data.fitness.training), t);

  view.append(pageHeader('首页总览', `${WEEKDAYS[weekdayOf(t)]} ${fmtCN(t)} · 第 ${week} 周`));

  const grid = h('div', { style: 'display:flex;gap:14px;align-items:flex-start' });
  const left = h('div', { style: 'flex:2;display:flex;flex-direction:column;gap:12px;min-width:0' });
  const right = h('div', { style: 'flex:1;display:flex;flex-direction:column;gap:10px;min-width:0' });

  left.append(courseCard(sched), ddlCard(ddls));

  const hwText = nearestDays == null
    ? `未完成 ${pendingHw.length} 个`
    : `未完成 ${pendingHw.length} 个 · 最近 ${nearestDays <= 0 ? '已到期' : `还有 ${nearestDays} 天`}`;
  right.append(
    summary('作业', hwText, '#/schedule'),
    summary('AI 学习', `总进度 ${tp}% · 今日打卡 ${todayCp} 点`, '#/study'),
    summary('英语', `今日听 ${lMin} 分 / 说 ${sMin} 分 · 待复习 ${queueN} 词`, '#/english'),
    summary('沟通娱乐', `待跟进 ${openN} 人 · 想看清单 ${wantN} 个`, '#/social'),
    summary('身材', latest ? `${latest.weight}kg${delta != null ? `（周 ${delta > 0 ? '+' : ''}${delta}）` : ''} · 连续打卡 ${streak} 天` : '还没记录体重', '#/fitness')
  );

  grid.append(left, right);
  view.append(grid);
}
