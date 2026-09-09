import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fmtDate,
  today,
  toDate,
  addDays,
  daysBetween,
  weekdayOf,
  weekNumber,
  isOnDate,
  ddlLevel,
  reviewInterval,
  reviewWord,
  streakDays,
  weekDelta,
  buildTree,
  totalProgress,
  ddlItems,
  scheduleForDate,
  homeworkByCourse,
  checkpointsDoneOn,
  reviewQueue,
  minutesOn,
  openFollowups,
  trainingDates,
  subtreeIds,
  appointmentLabel,
  weightGoalLabel,
  weightOnDate,
  DDL_TYPES,
  DDL_TYPE_LABELS,
  isExistingTarget,
  isSyncedToDdl
} from '../public/logic.js';

const SEM = '1970-01-05'; // 1970-01-05 是周一，作为第 1 周起点

test('today 返回 YYYY-MM-DD 格式', () => {
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/);
});

test('fmtDate / toDate 往返', () => {
  assert.equal(fmtDate(toDate('2026-09-07')), '2026-09-07');
});

test('addDays 处理跨月与闰年', () => {
  assert.equal(addDays('2020-01-31', 1), '2020-02-01');
  assert.equal(addDays('2020-02-28', 1), '2020-02-29');
  assert.equal(addDays('2020-02-29', 1), '2020-03-01');
  assert.equal(addDays('2020-03-01', -1), '2020-02-29');
});

test('daysBetween 正负方向', () => {
  assert.equal(daysBetween('1970-01-06', '1970-01-05'), 1);
  assert.equal(daysBetween('1970-01-05', '1970-01-06'), -1);
});

test('weekdayOf：1970-01-01 是周四(4)、01-04 是周日(7)、01-05 是周一(1)', () => {
  assert.equal(weekdayOf('1970-01-01'), 4);
  assert.equal(weekdayOf('1970-01-04'), 7);
  assert.equal(weekdayOf('1970-01-05'), 1);
});

test('weekNumber 按周一为界计算', () => {
  assert.equal(weekNumber('1970-01-05', SEM), 1);
  assert.equal(weekNumber('1970-01-12', SEM), 2);
  assert.equal(weekNumber('1970-01-19', SEM), 3);
});

test('isOnDate：星期不匹配则为 false', () => {
  const s = { weekday: 1, weeks: { type: 'all' } };
  assert.equal(isOnDate(s, '1970-01-05', SEM), true);   // 周一
  assert.equal(isOnDate(s, '1970-01-06', SEM), false);  // 周二
});

test('isOnDate：weekly 所有周', () => {
  const s = { weekday: 1, weeks: { type: 'all' } };
  assert.equal(isOnDate(s, '1970-01-12', SEM), true);
});

test('isOnDate：单双周', () => {
  const odd = { weekday: 1, weeks: { type: 'odd' } };
  const even = { weekday: 1, weeks: { type: 'even' } };
  assert.equal(isOnDate(odd, '1970-01-05', SEM), true);   // 第1周(单)
  assert.equal(isOnDate(odd, '1970-01-12', SEM), false);  // 第2周(双)
  assert.equal(isOnDate(even, '1970-01-05', SEM), false);
  assert.equal(isOnDate(even, '1970-01-12', SEM), true);
});

test('isOnDate：分阶段 range', () => {
  const s = { weekday: 1, weeks: { type: 'range', from: 1, to: 2 } };
  assert.equal(isOnDate(s, '1970-01-05', SEM), true);   // 第1周
  assert.equal(isOnDate(s, '1970-01-12', SEM), true);   // 第2周
  assert.equal(isOnDate(s, '1970-01-19', SEM), false);  // 第3周
});

test('isOnDate：指定周 list', () => {
  const s = { weekday: 1, weeks: { type: 'list', weeks: [1, 3] } };
  assert.equal(isOnDate(s, '1970-01-05', SEM), true);
  assert.equal(isOnDate(s, '1970-01-12', SEM), false);
  assert.equal(isOnDate(s, '1970-01-19', SEM), true);
});

test('isOnDate：开学前不上课', () => {
  const s = { weekday: 1, weeks: { type: 'all' } };
  assert.equal(isOnDate(s, '1970-01-04', SEM), false); // 第1周之前
});

test('ddlLevel 分级边界', () => {
  assert.equal(ddlLevel(3), 'red');
  assert.equal(ddlLevel(0), 'red');
  assert.equal(ddlLevel(-1), 'red');
  assert.equal(ddlLevel(4), 'yellow');
  assert.equal(ddlLevel(7), 'yellow');
  assert.equal(ddlLevel(8), 'green');
});

test('reviewInterval 间隔表与越界钳制', () => {
  assert.equal(reviewInterval(0), 1);
  assert.equal(reviewInterval(1), 2);
  assert.equal(reviewInterval(2), 4);
  assert.equal(reviewInterval(3), 7);
  assert.equal(reviewInterval(4), 15);
  assert.equal(reviewInterval(5), 30);
  assert.equal(reviewInterval(6), 60);
  assert.equal(reviewInterval(100), 60);
});

test('reviewWord：记得升档、忘了归零', () => {
  const r1 = reviewWord({ stage: 0 }, true, '2026-09-07');
  assert.equal(r1.stage, 1);
  assert.equal(r1.nextReview, '2026-09-09'); // +2 天
  const r2 = reviewWord({ stage: 4 }, false, '2026-09-07');
  assert.equal(r2.stage, 0);
  assert.equal(r2.nextReview, '2026-09-08'); // +1 天
});

test('streakDays 连续打卡', () => {
  assert.equal(streakDays(['1970-01-03', '1970-01-04', '1970-01-05'], '1970-01-05'), 3);
  assert.equal(streakDays(['1970-01-02', '1970-01-03', '1970-01-04'], '1970-01-05'), 3); // 今天未练，从昨天算
  assert.equal(streakDays(['1970-01-02', '1970-01-04', '1970-01-05'], '1970-01-05'), 2); // 03 断档
  assert.equal(streakDays([], '1970-01-05'), 0);
});

test('weekDelta 周环比', () => {
  const records = [
    { date: '2026-09-01', weight: 66 },
    { date: '2026-09-07', weight: 65.5 }
  ];
  assert.equal(weekDelta(records), -0.5);
  assert.equal(weekDelta([{ date: '2026-09-07', weight: 65.5 }]), null);
  assert.equal(weekDelta([]), null);
});

test('buildTree 建立父子层级', () => {
  const nodes = [
    { id: 'n1', parentId: null },
    { id: 'n2', parentId: 'n1' },
    { id: 'n3', parentId: 'n1' },
    { id: 'n4', parentId: 'n2' }
  ];
  const roots = buildTree(nodes);
  assert.equal(roots.length, 1);
  assert.equal(roots[0].id, 'n1');
  assert.deepEqual(roots[0].children.map((c) => c.id).sort(), ['n2', 'n3']);
  assert.equal(roots[0].children.find((c) => c.id === 'n2').children[0].id, 'n4');
});

test('totalProgress 取叶子节点均值', () => {
  const nodes = [
    { id: 'n1', parentId: null, progress: 0.1 },
    { id: 'n2', parentId: 'n1', progress: 0.2 },
    { id: 'n3', parentId: 'n1', progress: 0.5 },
    { id: 'n4', parentId: 'n2', progress: 0.9 }
  ];
  assert.equal(totalProgress(nodes), 0.7); // 叶子 n3(0.5) 与 n4(0.9) 均值
  assert.equal(totalProgress([{ id: 'x', parentId: null, progress: 0.6 }]), 0.6);
  assert.equal(totalProgress([]), 0);
});

test('ddlItems 过滤已完成、附课程名与分级、按剩余天数排序', () => {
  const courses = [{ id: 'c1', name: '高数' }, { id: 'c2', name: '英语' }];
  const ddls = [
    { id: 'd1', title: '远', type: 'other', refId: null, dueDate: '2026-09-20', priority: 'low', note: '', done: false },
    { id: 'd2', title: '近', type: 'course', refId: 'c1', dueDate: '2026-09-10', priority: 'high', note: '', done: false },
    { id: 'd3', title: '已完', type: 'other', refId: null, dueDate: '2026-09-01', priority: 'low', note: '', done: true }
  ];
  const items = ddlItems(ddls, courses, '2026-09-07');
  assert.equal(items.length, 2);
  assert.equal(items[0].title, '近');
  assert.equal(items[0].courseName, '高数');
  assert.equal(items[0].level, 'red');
  assert.equal(items[0].daysLeft, 3);
  assert.equal(items[1].title, '远');
  assert.equal(items[1].level, 'green');
});

test('scheduleForDate 过滤当天课程并按时间排序', () => {
  const courses = [
    { id: 'c1', name: 'A', sessions: [
      { weekday: 1, startTime: '14:00', endTime: '15:40', weeks: { type: 'all' } },
      { weekday: 1, startTime: '08:00', endTime: '09:40', weeks: { type: 'all' } }
    ] },
    { id: 'c2', name: 'B', sessions: [
      { weekday: 2, startTime: '08:00', endTime: '09:40', weeks: { type: 'all' } }
    ] }
  ];
  const sched = scheduleForDate(courses, '1970-01-05', '1970-01-05');
  assert.equal(sched.length, 2);
  assert.equal(sched[0].session.startTime, '08:00');
  assert.equal(sched[1].session.startTime, '14:00');
});

test('homeworkByCourse 过滤某课作业', () => {
  const hw = [{ id: 'h1', courseId: 'c1' }, { id: 'h2', courseId: 'c2' }, { id: 'h3', courseId: 'c1' }];
  assert.equal(homeworkByCourse(hw, 'c1').length, 2);
  assert.equal(homeworkByCourse(hw, 'c9').length, 0);
});

test('checkpointsDoneOn 统计某天打卡数', () => {
  const nodes = [
    { id: 'n1', parentId: null, checkpoints: [
      { id: 'a', done: true, date: '2026-09-07' },
      { id: 'b', done: true, date: '2026-09-06' },
      { id: 'c', done: false, date: '2026-09-07' }
    ] },
    { id: 'n2', parentId: 'n1', checkpoints: [{ id: 'd', done: true, date: '2026-09-07' }] }
  ];
  assert.equal(checkpointsDoneOn(nodes, '2026-09-07'), 2);
});

test('reviewQueue 返回到期待复习词', () => {
  const words = [
    { id: 'w1', nextReview: '2026-09-06' },
    { id: 'w2', nextReview: '2026-09-07' },
    { id: 'w3', nextReview: '2026-09-08' }
  ];
  assert.deepEqual(reviewQueue(words, '2026-09-07').map((w) => w.id), ['w1', 'w2']);
});

test('minutesOn 统计某天分钟数', () => {
  const recs = [
    { date: '2026-09-07', minutes: 30 },
    { date: '2026-09-07', minutes: 15 },
    { date: '2026-09-06', minutes: 60 }
  ];
  assert.equal(minutesOn(recs, '2026-09-07'), 45);
  assert.equal(minutesOn(recs, '2026-09-08'), 0);
});

test('openFollowups 返回未完成待跟进并标过期', () => {
  const contacts = [
    { name: 'A', followups: [
      { id: 'f1', todo: 'x', due: '2026-09-06', done: false },
      { id: 'f2', todo: 'y', due: '2026-09-10', done: false },
      { id: 'f3', todo: 'z', due: '2026-09-01', done: true }
    ] }
  ];
  const open = openFollowups(contacts, '2026-09-07');
  assert.equal(open.length, 2);
  assert.equal(open[0].contactName, 'A');
  assert.equal(open[0].overdue, true);
  assert.equal(open[1].overdue, false);
});

test('trainingDates 提取日期数组', () => {
  assert.deepEqual(trainingDates([{ date: 'a' }, { date: 'b' }]), ['a', 'b']);
  assert.deepEqual(trainingDates([]), []);
});

test('subtreeIds 收集节点及全部后代', () => {
  const nodes = [
    { id: 'n1', parentId: null },
    { id: 'n2', parentId: 'n1' },
    { id: 'n3', parentId: 'n2' },
    { id: 'n4', parentId: 'n3' },
    { id: 'n5', parentId: null }
  ];
  assert.deepEqual(subtreeIds(nodes, 'n1').sort(), ['n1', 'n2', 'n3', 'n4']);
  assert.deepEqual(subtreeIds(nodes, 'n3').sort(), ['n3', 'n4']);
  assert.deepEqual(subtreeIds(nodes, 'n5'), ['n5']);
});

test('appointmentLabel 返回约见时间文案', () => {
  assert.equal(appointmentLabel({ appointmentDate: '2026-09-12' }), '约见 2026-09-12');
  assert.equal(appointmentLabel({ appointmentDate: null }), '');
  assert.equal(appointmentLabel({}), '');
  assert.equal(appointmentLabel(null), '');
});

test('weightGoalLabel 将 kg 转为「XX斤以下」', () => {
  assert.equal(weightGoalLabel(50), '100斤以下');
  assert.equal(weightGoalLabel(45), '90斤以下');
  assert.equal(weightGoalLabel(55.5), '111斤以下');
  assert.equal(weightGoalLabel(0), '0斤以下');
  assert.equal(weightGoalLabel(null), '0斤以下');
});

test('weightOnDate 判断某天是否已记录体重', () => {
  const records = [{ date: '2026-09-07', weight: 65.5 }, { date: '2026-09-08', weight: 65.2 }];
  assert.equal(weightOnDate(records, '2026-09-07'), true);
  assert.equal(weightOnDate(records, '2026-09-09'), false);
  assert.equal(weightOnDate([], '2026-09-09'), false);
  assert.equal(weightOnDate(null, '2026-09-09'), false);
});

test('DDL 类型为作业/考试/人际/流程/其他五项', () => {
  assert.deepEqual(DDL_TYPES, ['homework', 'exam', 'social', 'process', 'other']);
  assert.equal(DDL_TYPE_LABELS.homework, '作业');
  assert.equal(DDL_TYPE_LABELS.exam, '考试');
  assert.equal(DDL_TYPE_LABELS.social, '人际');
  assert.equal(DDL_TYPE_LABELS.process, '流程');
  assert.equal(DDL_TYPE_LABELS.other, '其他');
});

test('isExistingTarget 有 id 才算编辑（预选课程对象不算）', () => {
  assert.equal(isExistingTarget(null), false);
  assert.equal(isExistingTarget({ courseId: 'c1' }), false);
  assert.equal(isExistingTarget({ id: 'h1' }), true);
  assert.equal(isExistingTarget({ id: 'h1', courseId: 'c1' }), true);
});

test('isSyncedToDdl 判断来源是否已同步（仅未完成项去重）', () => {
  const ddls = [
    { id: 'd1', sourceId: 'h1', done: false },
    { id: 'd2', sourceId: 'h2', done: true }
  ];
  assert.equal(isSyncedToDdl(ddls, 'h1'), true);
  assert.equal(isSyncedToDdl(ddls, 'h2'), false); // 已完成的 DDL 不阻止再次同步
  assert.equal(isSyncedToDdl(ddls, 'h3'), false);
  assert.equal(isSyncedToDdl([], 'h1'), false);
  assert.equal(isSyncedToDdl(null, 'h1'), false);
});
