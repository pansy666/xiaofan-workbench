// 核心纯函数：前后端共用，Node 测试与浏览器渲染都依赖这里的逻辑。
// 所有日期均为本地时区 YYYY-MM-DD 字符串。

const DAY_MS = 86400000;

export function fmtDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function today() {
  return fmtDate(new Date());
}

export function toDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, n) {
  const d = toDate(dateStr);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}

// dateStr - fromStr 的天数（可为负）
export function daysBetween(dateStr, fromStr) {
  return Math.round((toDate(dateStr).getTime() - toDate(fromStr).getTime()) / DAY_MS);
}

// 星期：1=周一 ... 7=周日
export function weekdayOf(dateStr) {
  const g = toDate(dateStr).getDay();
  return g === 0 ? 7 : g;
}

// 第几周（semesterStart 是第 1 周周一；开学前可能 <=0）
export function weekNumber(dateStr, semesterStart) {
  return Math.floor(daysBetween(dateStr, semesterStart) / 7) + 1;
}

// 某节次在某天是否上课
export function isOnDate(session, dateStr, semesterStart) {
  if (weekdayOf(dateStr) !== session.weekday) return false;
  const week = weekNumber(dateStr, semesterStart);
  if (week < 1) return false;
  const w = session.weeks || { type: 'all' };
  switch (w.type) {
    case 'all': return true;
    case 'odd': return week % 2 === 1;
    case 'even': return week % 2 === 0;
    case 'range': return week >= (w.from ?? 1) && week <= (w.to ?? 999);
    case 'list': return Array.isArray(w.weeks) && w.weeks.includes(week);
    default: return true;
  }
}

// DDL 分级：红 ≤3 天、黄 ≤7 天、绿 >7 天
export function ddlLevel(daysLeft) {
  if (daysLeft <= 3) return 'red';
  if (daysLeft <= 7) return 'yellow';
  return 'green';
}

const INTERVALS = [1, 2, 4, 7, 15, 30, 60];

export function reviewInterval(stage) {
  const i = Math.max(0, Math.min(stage, INTERVALS.length - 1));
  return INTERVALS[i];
}

// 复习：记得升档、忘了归零；返回新 stage 与 nextReview
export function reviewWord(word, remembered, todayStr) {
  const stage = remembered ? ((word.stage ?? 0) + 1) : 0;
  const nextReview = addDays(todayStr, reviewInterval(stage));
  return { stage, nextReview };
}

// 连续打卡天数（dates 为 YYYY-MM-DD 数组；今天没记录则从昨天起算，不打断连续）
export function streakDays(dates, todayStr) {
  const set = new Set(dates);
  let cursor = set.has(todayStr) ? todayStr : addDays(todayStr, -1);
  let count = 0;
  while (set.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function latestWeight(records) {
  if (!records || records.length === 0) return null;
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  return sorted[sorted.length - 1];
}

// 周环比：最近体重 - 约7天前的体重（找不到则用最早记录），返回保留1位小数的差值
export function weekDelta(records) {
  if (!records || records.length < 2) return null;
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const target = addDays(latest.date, -7);
  let baseline = null;
  for (const r of sorted) {
    if (r.date <= target) baseline = r;
    else break;
  }
  if (!baseline) baseline = sorted[0];
  if (!baseline || baseline.date === latest.date) return null;
  return Math.round((latest.weight - baseline.weight) * 10) / 10;
}

// 由 parentId 建树，返回根节点数组（每节点带 children）
export function buildTree(nodes) {
  const map = new Map();
  nodes.forEach((n) => map.set(n.id, { ...n, children: [] }));
  const roots = [];
  map.forEach((n) => {
    if (n.parentId && map.has(n.parentId)) {
      map.get(n.parentId).children.push(n);
    } else {
      roots.push(n);
    }
  });
  return roots;
}

// 总进度：所有叶子节点（无子节点）progress 的平均值（0-1）
export function totalProgress(nodes) {
  const roots = buildTree(nodes);
  const leaves = [];
  const walk = (n) => {
    if (!n.children || n.children.length === 0) leaves.push(n);
    else n.children.forEach(walk);
  };
  roots.forEach(walk);
  if (leaves.length === 0) return 0;
  const sum = leaves.reduce((s, l) => s + (l.progress ?? 0), 0);
  return Math.round((sum / leaves.length) * 100) / 100;
}

// ---- 模块视图模型（纯函数，供各模块渲染与测试）----

// DDL：未完成项，附课程名、剩余天数、分级，按剩余天数升序
export function ddlItems(ddls, courses, todayStr) {
  const courseMap = new Map(courses.map((c) => [c.id, c.name]));
  return ddls
    .filter((d) => !d.done)
    .map((d) => {
      const daysLeft = daysBetween(d.dueDate, todayStr);
      return {
        ...d,
        courseName: d.refId ? (courseMap.get(d.refId) || '') : '',
        daysLeft,
        level: ddlLevel(daysLeft)
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

// 某天课程时间轴（按开始时间排序），返回 [{ course, session }]
export function scheduleForDate(courses, dateStr, semesterStart) {
  const out = [];
  for (const c of courses) {
    for (const s of c.sessions || []) {
      if (isOnDate(s, dateStr, semesterStart)) out.push({ course: c, session: s });
    }
  }
  return out.sort((a, b) => String(a.session.startTime).localeCompare(String(b.session.startTime)));
}

// 某门课的作业
export function homeworkByCourse(homework, courseId) {
  return homework.filter((h) => h.courseId === courseId);
}

// AI 学习：某天完成的打卡点数
export function checkpointsDoneOn(nodes, dateStr) {
  let count = 0;
  const walk = (n) => {
    (n.checkpoints || []).forEach((cp) => { if (cp.done && cp.date === dateStr) count += 1; });
    (n.children || []).forEach(walk);
  };
  buildTree(nodes).forEach(walk);
  return count;
}

// 英语：到期待复习生词
export function reviewQueue(words, todayStr) {
  return words.filter((w) => w.nextReview && w.nextReview <= todayStr);
}

// 英语：某天的听力/口语分钟数
export function minutesOn(records, dateStr) {
  return records
    .filter((r) => r.date === dateStr)
    .reduce((s, r) => s + (r.minutes || 0), 0);
}

// 沟通：所有未完成的待跟进事项（附联系人名与是否过期）
export function openFollowups(contacts, todayStr) {
  const out = [];
  for (const c of contacts) {
    for (const f of c.followups || []) {
      if (!f.done) out.push({ ...f, contactName: c.name, overdue: !!(f.due && f.due < todayStr) });
    }
  }
  return out;
}

// 身材：训练日期数组（用于连续打卡）
export function trainingDates(training) {
  return (training || []).map((t) => t.date);
}

// 学习路线：某节点及其全部后代节点的 id 集合（用于删除子树）
export function subtreeIds(nodes, id) {
  const ids = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of nodes) {
      if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
        ids.add(n.id);
        changed = true;
      }
    }
  }
  return [...ids];
}

// 沟通：联系人约见时间显示文案（无约见返回空字符串）
export function appointmentLabel(contact) {
  return contact && contact.appointmentDate ? `约见 ${contact.appointmentDate}` : '';
}

// 身材：体重目标文案（kg → "XX斤以下"）
export function weightGoalLabel(goalKg) {
  const jin = Math.round((goalKg || 0) * 2);
  return `${jin}斤以下`;
}

// 身材：某天是否已有体重记录
export function weightOnDate(records, dateStr) {
  return (records || []).some((r) => r.date === dateStr);
}

// DDL 类型（作业/考试/人际/流程/其他）
export const DDL_TYPES = ['homework', 'exam', 'social', 'process', 'other'];
export const DDL_TYPE_LABELS = {
  homework: '作业',
  exam: '考试',
  social: '人际',
  process: '流程',
  other: '其他'
};

// 判断表单目标是「编辑已有项」还是「新增」（有 id 才算编辑，避免 { courseId } 之类被误判）
export function isExistingTarget(target) {
  return !!(target && target.id);
}

// 判断某来源（作业/联系人）是否已同步到 DDL 的未完成项（用 sourceId 关联去重）
export function isSyncedToDdl(ddls, sourceId) {
  return (ddls || []).some((d) => d.sourceId === sourceId && !d.done);
}
