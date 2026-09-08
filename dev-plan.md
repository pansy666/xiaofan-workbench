# 小樊的个人工作台 — 开发计划（可直接执行）

- **依据**：`prd.md` v1.0
- **日期**：2026-09-07
- **目标**：把 PRD 的 7 模块 + 首页落地为可在本机浏览器运行、数据落盘 JSON 的完整应用。

---

## 0. 技术选型与项目结构

**选型**：
- 后端：Node.js 内置 `http` + `fs`（零依赖，无需 `npm install`）。
- 前端：原生 HTML + CSS + JavaScript，用 **ES Modules**（`<script type="module">`）拆分文件，无打包。
- 数据：`data.json` 单文件。
- 启动：双击 `启动.bat`。

**目录结构**：
```
小樊的app/
├── server.js              # Node 后端：静态服务 + 数据 API + 启动备份
├── data.json              # 数据文件（运行时生成，含示例种子）
├── 启动.bat               # 双击启动并自动打开浏览器
├── prd.md                 # 需求文档（已存在）
├── dev-plan.md            # 本文件
├── backups/               # 自动备份目录（运行时生成）
└── public/
    ├── index.html         # 单页骨架 + 侧栏 + 内容容器
    ├── style.css          # 全局样式 + 组件样式
    ├── app.js             # 入口：路由 + 模块注册 + 启动
    ├── store.js           # 数据层：加载/保存/订阅/工具
    └── modules/
        ├── home.js        # 首页总览
        ├── ddl.js         # DDL 提醒
        ├── schedule.js    # 今日课程与作业
        ├── study.js       # AI 学习路线
        ├── english.js     # 英语积累
        ├── social.js      # 沟通娱乐
        ├── fitness.js     # 身材管理
        └── settings.js    # 设置
```

---

## 1. 阶段一：后端 `server.js`（先行，其余都依赖它）

**职责**：静态服务 + 数据读写 + 启动备份。

要实现的函数/逻辑：
1. `ensureDefaults()` — 若 `data.json` 不存在，用内置默认结构（含少量示例）创建。
2. `backup()` — 启动时把 `data.json` 复制到 `backups/data-YYYYMMDD-HHMMSS.json`，保留最近 10 份（按文件名排序删旧）。
3. `handleApi(req, res)`：
   - `GET /api/data` → 读取并返回 `data.json` 内容。
   - `PUT /api/data` → 读取 body、`JSON.parse` 校验通过后**原子写入**（先写 `data.json.tmp` 再 `rename`），失败返回 400。
4. `handleStatic(req, res)` — 服务 `public/` 下文件，正确设置 MIME（html/css/js/json/ico/png），响应头加 `Cache-Control: no-store`。
5. 启动监听：端口 3000，被占用则自动 +1，打印实际地址，并用 `child_process` 调 `start http://localhost:PORT` 打开浏览器。
6. 所有响应统一 `Content-Type: application/json; charset=utf-8`，读写 `fs` 均用 `utf8`。

**验收**：`node server.js` 后浏览器打开能返回默认 JSON；PUT 后文件内容更新；`backups/` 出现带时间戳副本。

---

## 2. 阶段二：`data.json` 数据模型与种子

按 PRD 第五章定义，顶层 7 个 key + meta。初始 `data.json` 结构如下（含少量示例，交付后可自行清空）：

```js
{
  "meta": {
    "version": 1,
    "semesterStart": "2026-09-07",   // 第1周周一，用户可在「设置」改
    "totalWeeks": 18,
    "theme": "light",
    "lastModified": ""
  },
  "courses": [
    { "id": "c1", "name": "高等数学", "teacher": "张老师", "location": "一教302",
      "color": "#4A90D9",
      "sessions": [
        { "weekday": 1, "startTime": "08:00", "endTime": "09:40", "weeks": { "type": "all" } },
        { "weekday": 3, "startTime": "10:00", "endTime": "11:40", "weeks": { "type": "odd" } }
      ] }
  ],
  "homework": [
    { "id": "h1", "courseId": "c1", "title": "第2章习题", "detail": "p45 1-10题",
      "assignedDate": "2026-09-08", "dueDate": "2026-09-15", "status": "todo", "doneDate": null }
  ],
  "ddls": [
    { "id": "d1", "title": "数据结构课程设计报告", "type": "course", "refId": "c1",
      "dueDate": "2026-09-20", "priority": "high", "note": "", "done": false }
  ],
  "studyRoute": { "nodes": [ { "id": "n1", "parentId": null, "name": "Python 基础",
      "progress": 0.8, "checkpoints": [ { "id": "cp1", "name": "函数与作用域", "done": true, "date": "2026-09-10" } ],
      "notes": [ { "id": "nt1", "date": "2026-09-08", "title": "列表推导式", "content": "..." } ] } ] },
  "english": {
    "listening": [], "speaking": [],
    "words": [ { "id": "w1", "word": "ubiquitous", "phonetic": "/juːˈbɪkwɪtəs/",
      "meaning": "无处不在的", "example": "", "addedDate": "2026-09-07", "stage": 0, "nextReview": "2026-09-08" } ],
    "patterns": [], "mistakes": []
  },
  "social": {
    "contacts": [ { "id": "so1", "name": "李明", "group": "同学", "lastContact": "2026-09-05",
      "note": "", "followups": [ { "id": "f1", "todo": "发资料", "due": "2026-09-10", "done": false } ] } ],
    "entertainment": [ { "id": "en1", "type": "movie", "title": "星际穿越", "status": "want", "rating": null, "review": "" } ]
  },
  "fitness": {
    "weight": [ { "id": "w1", "date": "2026-09-07", "weight": 65.5, "waist": null, "chest": null, "note": "" } ],
    "training": [ { "id": "t1", "date": "2026-09-07", "type": "胸", "duration": 60,
      "items": [ { "name": "卧推", "sets": 4, "reps": 10, "weight": 40 } ] } ],
    "meals": []
  }
}
```

**验收**：结构覆盖 PRD 第五章所有字段。

---

## 3. 阶段三：前端骨架（index.html + style.css + store.js + app.js）

### 3.1 `store.js`（数据层，所有模块依赖，先做）
- `load()` — `fetch('/api/data')` 拉取，缓存到内存。
- `save()` — 防抖 300ms 后 `PUT /api/data`；失败 toast 提示并标记。
- `subscribe(fn)` — 数据变化通知各模块重新渲染。
- `uid()` — 生成唯一 id（时间戳 + 随机）。
- 工具：`today()`（返回 `YYYY-MM-DD` 本地日期）、`addDays()`、`fmtDate()`、`daysBetween()`、`weekNumber()`（由 `semesterStart` 算今天第几周）。

### 3.2 `index.html` + `style.css`
- 左侧 200px 导航（7 项 + 设置）+ 右侧 `<main id="view">` 内容容器。
- hash 路由占位：每页一个 `<section>`，由 app.js 切换显示。
- CSS：浅色、卡片 0.5px 边框、圆角、红黄绿/模块主题色变量、弹层（modal）、toast、按钮、表单控件基础样式。

### 3.3 `app.js`（入口）
- 维护 `modules = { home, ddl, schedule, study, english, social, fitness, settings }`。
- 监听 `hashchange`，调对应模块的 `render(container)`，并高亮侧栏当前项。
- 启动流程：`store.load()` → 渲染首页 → 挂载路由。

**验收**：侧栏可切换页面、URL hash 变化、刷新回到当前页、无控制台报错。

---

## 4. 阶段四：各模块实现（按顺序）

> 每个模块统一对外暴露 `render(container)`。所有写操作走 `store.save()` 即时保存。

### 4.1 DDL 提醒（先做，练手，最简）
- 列表渲染：红黄绿点（`daysBetween(today, dueDate)`：≤3 红、≤7 黄、>7 绿）+ 标题 + 剩 N 天 + 优先级 + 关联课程名。
- 顶部筛选（类型）+ 排序（截止日）。
- 新增/编辑 modal：标题、类型、关联课程（下拉）、截止日期、优先级、备注。
- 勾选完成（划掉 + 移入归档折叠区）、删除（二次确认）。

### 4.2 今日课程与作业（最复杂，重点做单双周）
- 日期切换：`◀昨天 今天 明天▶` + 日期选择器；显示「第 X 周」。
- **核心算法 `isOnDate(session, date)`**：`weekday` 匹配 + `weeks` 类型判断——
  - `all` → true；`odd/even` → 周数奇偶匹配；`range{from,to}` → 周数在区间内；`list{weeks[]}` → 周数在列表内。
- 时间轴：按 `startTime` 排序，左侧课程颜色竖线，课程下挂作业（`courseId` 匹配，`▢`/`☑`）。
- 课表管理：课程列表 → 编辑课程（名称/老师/教室/颜色）+ 增删节次。
- 周次规律选择器：下拉「每周/单周/双周/第X–Y周/指定周」，选中后动态显示对应输入。
- 作业增删改 + 状态切换（待办/进行中/完成）。

### 4.3 AI 学习路线
- 树状渲染：由 `parentId` 建树，递归渲染，可展开/折叠。
- 每节点：进度条（0–100%）、打卡点勾选、笔记列表。
- 新增节点（挂到父节点）、编辑、删除（连同子节点提示）。
- 顶部统计：总进度（叶子节点均值）+ 今日打卡数。

### 4.4 英语积累（四页签）
- 时长记录：今日听力/口语分钟 + 历史列表 + 本周/累计统计。
- 生词本 + **间隔复习**：到期词（`nextReview ≤ today`）进「待复习」；复习时「记得」→ `stage+1`、`nextReview = today + interval[stage]`（间隔表 `[1,2,4,7,15,30]`）；「忘了」→ `stage=0`、`nextReview = today + 1`。
- 句型、易错点：列表增删改。

### 4.5 沟通娱乐（两页签）
- 人脉：联系人卡片（姓名/分组/上次联系），点开看备注 + 待跟进事项（截止过期标红、可勾选完成）。
- 娱乐：类型筛选（影视/书/游戏）、状态流转（想看→在看→看完）、评分（1–5 星）+ 短评。

### 4.6 身材管理（三页签）
- 体重：记录体重/围度；**手写 SVG 折线**（近 7 天 / 近 30 天切换）；周环比。
- 训练：日期 + 部位 + 动作（组×次×重量）+ 时长；连续打卡天数（有训练记录算当天）。
- 饮食：早/中/晚三餐 + 热量，今日合计与目标对比。

### 4.7 设置
- 学期第 1 周周一、总周数、主题；改动即时保存并触发重算。

### 4.8 首页总览（最后做，聚合所有模块）
- 左主列：今日课程时间轴 + DDL 前 3 条（红黄绿）。
- 右副列：5 张摘要条（作业/AI/英语/沟通/身材）。
- 点击卡片跳对应模块。

---

## 5. 阶段五：联调与验收

1. `node server.js` 全流程跑通，对照 `prd.md` 第 10 章 11 条验收标准逐条自测。
2. 重点验证：单双周/分阶段课表在跨周次时正确显隐；关闭/重启后数据完整；中文无乱码；`backups/` 自动生成。
3. 交付：双击 `启动.bat` 即可用；附一份 `使用说明.md`（怎么启动、数据在哪、怎么备份恢复）。

---

## 6. 关键实现细节备忘

- **原子写**：`writeFileSync(tmp)` → `renameSync(tmp, data.json)`。
- **防缓存**：静态响应 `Cache-Control: no-store`；`index.html` 加 meta 禁缓存。
- **端口兜底**：3000 起，`EADDRINUSE` 则 port++ 重试。
- **日期统一**：本地时区 `YYYY-MM-DD`，避免 UTC 偏移导致日期错位。
- **不引第三方库**：趋势曲线手写 SVG，图标用 CSS/SVG 形状，无 emoji。
- **ES Modules**：本地服务器（http 协议）下可直接用，无需打包。

## 7. 里程碑

| 里程碑 | 交付物 | 完成标志 |
|---|---|---|
| M1 后端可用 | server.js + data.json | 浏览器能读写 JSON、自动备份 |
| M2 骨架可切换 | index.html/style.css/store.js/app.js | 七页可切换、刷新不跳 |
| M3 模块齐 | 8 个模块 js | 每模块功能符合 PRD 第五章 |
| M4 验收通过 | 全量 + 使用说明.md | PRD 第 10 章 11 条全过 |
