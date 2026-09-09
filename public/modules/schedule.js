import {
  get, update, uid, today, toDate, addDays, weekNumber, weekdayOf,
  scheduleForDate, homeworkByCourse, isExistingTarget, isSyncedToDdl
} from '../store.js';
import { h, clear, pageHeader, openModal, confirmDialog, formField, empty, toast, select as makeSelect } from '../ui.js';

const WEEKDAYS = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const WEEK_OPTIONS = [
  { value: 'all', label: '每周' },
  { value: 'odd', label: '单周' },
  { value: 'even', label: '双周' },
  { value: 'range', label: '第 X–Y 周（分阶段）' },
  { value: 'list', label: '指定周' }
];
const STATUS = { todo: '待办', doing: '进行中', done: '完成' };

let mode = 'timeline';
let currentDate = today();
let currentView = null;

function rerender() {
  if (currentView) { clear(currentView); render(currentView); }
}

function fmtCN(dateStr) {
  const d = toDate(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function describeWeeks(w) {
  if (!w) return '每周';
  switch (w.type) {
    case 'all': return '每周';
    case 'odd': return '单周';
    case 'even': return '双周';
    case 'range': return `第${w.from}-${w.to}周`;
    case 'list': return `${(w.weeks || []).join(',')}周`;
    default: return '每周';
  }
}

function describeSession(s) {
  const wd = WEEKDAYS[s.weekday] || '';
  return `${wd} ${s.startTime}-${s.endTime} · ${describeWeeks(s.weeks)}`;
}

// ---------- 作业 ----------

function syncHomework(hw) {
  const data = get();
  if (!hw.dueDate) { toast('请先设置截止日期'); return; }
  if (isSyncedToDdl(data.ddls, hw.id)) { toast('这个作业已在 DDL 里'); return; }
  update((d) => {
    d.ddls.push({
      id: uid('d'), title: hw.title, type: 'homework',
      dueDate: hw.dueDate, refId: hw.courseId || null, sourceId: hw.id,
      priority: 'medium', note: '', done: false
    });
  });
  toast('已同步到 DDL 提醒');
  rerender();
}

function renderHomework(hw, data) {
  const isDone = hw.status === 'done';
  const overdue = !isDone && hw.dueDate && hw.dueDate < today();
  const right = h('div', { style: 'display:flex;align-items:center;gap:8px;' },
    h('span', { class: 'small', style: overdue ? 'color:var(--danger-dark)' : '' }, overdue ? `已过期 ${hw.dueDate}` : `截止 ${hw.dueDate || '—'}`),
    h('button', { class: 'btn-link', onclick: () => syncHomework(hw) }, '→DDL'),
    h('button', { class: 'btn-link', onclick: () => openHomeworkForm(hw) }, '编辑'),
    h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: async () => {
      if (await confirmDialog(`删除作业「${hw.title}」？`)) { update((d) => { d.homework = d.homework.filter((x) => x.id !== hw.id); }); rerender(); }
    } }, '删除')
  );
  return h('div', { class: 'chk', style: 'background:var(--surface2);border-radius:6px;padding:5px 8px;margin:4px 0;width:100%;' },
    h('input', {
      type: 'checkbox', checked: isDone,
      onchange: () => {
        update((d) => { const x = d.homework.find((i) => i.id === hw.id); if (x) { x.status = x.status === 'done' ? 'todo' : 'done'; x.doneDate = x.status === 'done' ? today() : null; } });
        rerender();
      }
    }),
    h('span', { style: isDone ? 'text-decoration:line-through;color:var(--text-3)' : '' }, hw.title),
    right
  );
}

function openHomeworkForm(existing) {
  const data = get();
  const isEdit = isExistingTarget(existing);
  const titleIn = h('input', { type: 'text', placeholder: '作业内容', value: existing ? existing.title : '' });
  const detailIn = h('input', { type: 'text', placeholder: '详情（可选）', value: existing ? existing.detail || '' : '' });
  const courseSel = makeSelect(
    [{ value: '', label: '（独立作业）' }].concat(data.courses.map((c) => ({ value: c.id, label: c.name }))),
    existing ? existing.courseId || '' : '',
    null
  );
  const dueIn = h('input', { type: 'date', value: existing ? existing.dueDate || today() : today() });
  const statusSel = makeSelect(Object.entries(STATUS).map(([k, v]) => ({ value: k, label: v })), existing ? existing.status : 'todo', null);

  openModal({
    title: isEdit ? '编辑作业' : '记作业',
    body: h('div', null,
      formField('内容', titleIn),
      formField('详情', detailIn),
      formField('所属课程', courseSel),
      formField('截止日期', dueIn),
      formField('状态', statusSel)
    ),
    confirmText: '保存',
    onConfirm: () => {
      const title = titleIn.value.trim();
      if (!title) throw new Error('作业内容不能为空');
      update((d) => {
        if (isEdit) {
          const x = d.homework.find((i) => i.id === existing.id);
          Object.assign(x, { title, detail: detailIn.value, courseId: courseSel.value || null, dueDate: dueIn.value, status: statusSel.value });
        } else {
          d.homework.push({ id: uid('h'), courseId: courseSel.value || null, title, detail: detailIn.value, assignedDate: today(), dueDate: dueIn.value, status: statusSel.value, doneDate: null });
        }
      });
      rerender();
    }
  });
}

// ---------- 时间轴 ----------

function renderTimeline(view) {
  const data = get();
  const week = weekNumber(currentDate, data.meta.semesterStart);
  const sched = scheduleForDate(data.courses, currentDate, data.meta.semesterStart);
  const wd = WEEKDAYS[weekdayOf(currentDate)];

  view.append(pageHeader('今日课程与作业', `${wd} ${fmtCN(currentDate)} · 第 ${week} 周`,
    h('div', { style: 'display:flex;gap:8px' },
      h('button', { class: 'btn', onclick: () => { mode = 'manage'; rerender(); } }, '管理课表'),
      h('button', { class: 'btn btn-primary', onclick: () => openHomeworkForm(null) }, '＋ 记作业')
    )));

  const nav = h('div', { class: 'list-toolbar' });
  nav.append(
    h('button', { class: 'btn btn-sm', onclick: () => { currentDate = addDays(currentDate, -1); rerender(); } }, '◀ 昨天'),
    h('button', { class: 'btn btn-sm', onclick: () => { currentDate = today(); rerender(); } }, '今天'),
    h('button', { class: 'btn btn-sm', onclick: () => { currentDate = addDays(currentDate, 1); rerender(); } }, '明天 ▶'),
    h('input', { type: 'date', value: currentDate, onchange: (e) => { if (e.target.value) { currentDate = e.target.value; rerender(); } } })
  );
  view.append(nav);

  const tl = h('div', { class: 'card' });
  if (sched.length === 0) {
    tl.append(empty('这一天没有课', null));
  } else {
    sched.forEach(({ course, session }) => {
      const block = h('div', { class: 'timeline', style: `border-left-color:${course.color || '#4A90D9'}` });
      block.append(
        h('div', { class: 't-title' }, `${session.startTime}–${session.endTime} ${course.name}`),
        h('div', { class: 't-sub' }, [course.location, course.teacher, describeWeeks(session.weeks)].filter(Boolean).join(' · '))
      );
      homeworkByCourse(data.homework, course.id).forEach((hw) => block.append(renderHomework(hw, data)));
      block.append(h('button', { class: 'btn-link', style: 'margin-top:2px', onclick: () => openHomeworkForm({ courseId: course.id }) }, '+ 记这门课作业'));
      tl.append(block);
    });
  }
  view.append(tl);
}

// ---------- 课表管理 ----------

function buildSessionForm(onSave, onCancel) {
  const wdSel = makeSelect(WEEKDAYS.map((label, i) => ({ value: i, label })).filter((o) => o.value > 0), 1, null);
  const startIn = h('input', { type: 'time', value: '08:00' });
  const endIn = h('input', { type: 'time', value: '09:40' });
  const fromIn = h('input', { type: 'number', value: '1', style: 'width:80px' });
  const toIn = h('input', { type: 'number', value: '18', style: 'width:80px' });
  const listIn = h('input', { type: 'text', placeholder: '例如 1,3,5,9' });
  const condBox = h('div', {});
  const typeSel = makeSelect(WEEK_OPTIONS, 'all', () => refreshCond());

  function refreshCond() {
    clear(condBox);
    if (typeSel.value === 'range') {
      condBox.append(formField('起止周', h('div', { style: 'display:flex;align-items:center;gap:6px' }, fromIn, h('span', null, '至'), toIn)));
    } else if (typeSel.value === 'list') {
      condBox.append(formField('周次（逗号分隔）', listIn));
    }
  }
  refreshCond();

  function collect() {
    const weekday = Number(wdSel.value);
    const startTime = startIn.value;
    const endTime = endIn.value;
    if (!startTime || !endTime) throw new Error('请填写开始和结束时间');
    const weeks = { type: typeSel.value };
    if (typeSel.value === 'range') {
      weeks.from = Number(fromIn.value) || 1;
      weeks.to = Number(toIn.value) || 18;
    } else if (typeSel.value === 'list') {
      weeks.weeks = (listIn.value || '').split(/[,，\s]+/).map(Number).filter((n) => !Number.isNaN(n) && n > 0);
      if (weeks.weeks.length === 0) throw new Error('请填写有效的周次');
    }
    return { weekday, startTime, endTime, weeks };
  }

  const box = h('div', { style: 'border:1px dashed var(--border-strong);border-radius:8px;padding:10px;margin-top:8px' },
    formField('星期', wdSel),
    h('div', { style: 'display:flex;gap:10px' },
      formField('开始', startIn),
      formField('结束', endIn)
    ),
    formField('周次规律', typeSel),
    condBox,
    h('div', { style: 'display:flex;gap:8px;margin-top:8px' },
      h('button', { class: 'btn btn-sm btn-primary', onclick: () => { try { onSave(collect()); } catch (e) { toast(e.message); } } }, '保存节次'),
      h('button', { class: 'btn btn-sm', onclick: onCancel }, '取消')
    )
  );
  return box;
}

function openCourseForm(existing) {
  const data = get();
  const isEdit = !!existing;
  const draft = existing ? JSON.parse(JSON.stringify(existing)) : { id: uid('c'), name: '', teacher: '', location: '', color: '#4A90D9', sessions: [] };

  const nameIn = h('input', { type: 'text', placeholder: '课程名', value: draft.name });
  const teacherIn = h('input', { type: 'text', placeholder: '老师（可选）', value: draft.teacher || '' });
  const locIn = h('input', { type: 'text', placeholder: '教室（可选）', value: draft.location || '' });
  const colorIn = h('input', { type: 'color', value: draft.color || '#4A90D9' });
  const sessionsBox = h('div', {});
  const addBox = h('div', {});

  function refreshSessions() {
    clear(sessionsBox);
    if (draft.sessions.length === 0) {
      sessionsBox.append(h('p', { class: 'small' }, '还没有节次，点击下方添加'));
    }
    draft.sessions.forEach((s, idx) => {
      sessionsBox.append(h('div', { class: 'row' },
        h('span', { class: 'grow' }, describeSession(s)),
        h('button', { class: 'btn-link', style: 'color:var(--danger-dark)', onclick: () => { draft.sessions.splice(idx, 1); refreshSessions(); } }, '删除')
      ));
    });
  }
  refreshSessions();

  function showAdd() {
    clear(addBox);
    addBox.append(buildSessionForm((s) => { draft.sessions.push(s); refreshSessions(); clear(addBox); }, () => clear(addBox)));
  }

  openModal({
    title: isEdit ? '编辑课程' : '新增课程',
    body: h('div', null,
      formField('课程名', nameIn),
      h('div', { style: 'display:flex;gap:10px' },
        formField('老师', teacherIn),
        formField('教室', locIn)
      ),
      formField('颜色', h('div', null, colorIn)),
      h('div', { class: 'small', style: 'margin:4px 0 6px' }, '节次'),
      sessionsBox,
      h('button', { class: 'btn btn-sm', style: 'margin-top:6px', onclick: showAdd }, '+ 添加节次'),
      addBox
    ),
    confirmText: '保存',
    onConfirm: () => {
      const name = nameIn.value.trim();
      if (!name) throw new Error('课程名不能为空');
      update((d) => {
        const payload = { id: draft.id, name, teacher: teacherIn.value, location: locIn.value, color: colorIn.value, sessions: draft.sessions };
        if (isEdit) {
          const idx = d.courses.findIndex((c) => c.id === existing.id);
          if (idx >= 0) d.courses[idx] = payload;
        } else {
          d.courses.push(payload);
        }
      });
      rerender();
    }
  });
}

function renderManage(view) {
  const data = get();
  view.append(pageHeader('课表管理', '课程与节次（单双周 / 分阶段）',
    h('div', { style: 'display:flex;gap:8px' },
      h('button', { class: 'btn', onclick: () => { mode = 'timeline'; rerender(); } }, '← 返回时间轴'),
      h('button', { class: 'btn btn-primary', onclick: () => openCourseForm(null) }, '＋ 新增课程')
    )));

  if (data.courses.length === 0) {
    view.append(h('div', { class: 'card' }, empty('还没有课程，先添加一门', null)));
    return;
  }

  data.courses.forEach((c) => {
    const card = h('div', { class: 'card' });
    const head = h('div', { class: 'card-title' });
    head.append(
      h('div', { style: 'display:flex;align-items:center;gap:8px' },
        h('span', { class: 'dot', style: `background:${c.color || '#4A90D9'}` }),
        h('span', { style: 'font-weight:600' }, c.name),
        h('span', { class: 'small' }, [c.teacher, c.location].filter(Boolean).join(' · '))
      ),
      h('div', { style: 'display:flex;gap:8px' },
        h('button', { class: 'btn btn-sm', onclick: () => openCourseForm(c) }, '编辑'),
        h('button', { class: 'btn btn-sm', style: 'color:var(--danger-dark)', onclick: async () => {
          if (await confirmDialog(`删除课程「${c.name}」？其作业不会被删除。`)) { update((d) => { d.courses = d.courses.filter((x) => x.id !== c.id); }); rerender(); }
        } }, '删除')
      )
    );
    card.append(head);
    (c.sessions || []).forEach((s) => {
      card.append(h('div', { class: 'small', style: 'padding:2px 0' }, describeSession(s)));
    });
    view.append(card);
  });
}

export function render(view) {
  currentView = view;
  if (mode === 'manage') renderManage(view);
  else renderTimeline(view);
}
