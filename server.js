import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exec } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = __dirname;

export const DEFAULT_DATA = {
  meta: {
    version: 1,
    semesterStart: '2026-09-07',
    totalWeeks: 18,
    theme: 'light',
    lastModified: '',
    fitnessGoal: 50
  },
  courses: [
    {
      id: 'c1', name: '高等数学', teacher: '张老师', location: '一教302', color: '#4A90D9',
      sessions: [
        { weekday: 1, startTime: '08:00', endTime: '09:40', weeks: { type: 'all' } },
        { weekday: 3, startTime: '10:00', endTime: '11:40', weeks: { type: 'odd' } }
      ]
    }
  ],
  homework: [
    {
      id: 'h1', courseId: 'c1', title: '第2章习题', detail: 'p45 1-10题',
      assignedDate: '2026-09-08', dueDate: '2026-09-15', status: 'todo', doneDate: null
    }
  ],
  ddls: [
    {
      id: 'd1', title: '数据结构课程设计报告', type: 'homework', refId: 'c1',
      dueDate: '2026-09-20', priority: 'high', note: '', done: false
    }
  ],
  studyRoute: {
    nodes: [
      {
        id: 'n1', parentId: null, name: 'Python 基础', progress: 0.8,
        checkpoints: [{ id: 'cp1', name: '函数与作用域', done: true, date: '2026-09-10' }],
        notes: [{ id: 'nt1', date: '2026-09-08', title: '列表推导式', content: '...' }]
      }
    ]
  },
  english: {
    listening: [],
    speaking: [],
    words: [
      {
        id: 'w1', word: 'ubiquitous', phonetic: '/juːˈbɪkwɪtəs/', meaning: '无处不在的',
        example: '', addedDate: '2026-09-07', stage: 0, nextReview: '2026-09-08'
      }
    ],
    patterns: [],
    mistakes: []
  },
  social: {
    contacts: [
      {
        id: 'so1', name: '李明', group: '同学', appointmentDate: '2026-09-12', note: '',
        followups: [{ id: 'f1', todo: '发资料', due: '2026-09-10', done: false }]
      }
    ],
    entertainment: [
      { id: 'en1', type: 'movie', title: '星际穿越', status: 'want', rating: null, review: '' }
    ]
  },
  fitness: {
    weight: [
      { id: 'w1', date: '2026-09-07', weight: 65.5, waist: null, chest: null, note: '' }
    ],
    training: [
      {
        id: 't1', date: '2026-09-07', type: '胸', duration: 60,
        items: [{ name: '卧推', sets: 4, reps: 10, weight: 40 }]
      }
    ],
    meals: []
  }
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.map': 'application/json; charset=utf-8'
};

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export function ensureDataFile(dataFile) {
  if (fs.existsSync(dataFile)) return true;
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
  return false;
}

export function loadData(dataFile) {
  ensureDataFile(dataFile);
  const raw = fs.readFileSync(dataFile, 'utf8');
  return JSON.parse(raw);
}

export function saveData(dataFile, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('invalid data: expected object');
  }
  const str = JSON.stringify(data, null, 2);
  const tmp = `${dataFile}.tmp`;
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(tmp, str, 'utf8');
  try {
    fs.renameSync(tmp, dataFile);
  } catch (e) {
    // Windows 下 rename 覆盖已存在文件可能 EPERM（被占用/索引/杀软），回退为直接写入
    try {
      fs.writeFileSync(dataFile, str, 'utf8');
    } finally {
      try { fs.unlinkSync(tmp); } catch {}
    }
  }
  return data;
}

export function backup(dataFile, backupDir, maxKeep = 10) {
  if (!fs.existsSync(dataFile)) return 0;
  fs.mkdirSync(backupDir, { recursive: true });
  const base = `data-${stamp()}`;
  let name = `${base}.json`;
  let i = 1;
  while (fs.existsSync(path.join(backupDir, name))) {
    name = `${base}-${i}.json`;
    i += 1;
  }
  fs.copyFileSync(dataFile, path.join(backupDir, name));
  const files = fs.readdirSync(backupDir)
    .filter((f) => /^data-\d{8}-\d{6}(-\d+)?\.json$/.test(f))
    .sort();
  while (files.length > maxKeep) {
    const victim = files.shift();
    try { fs.unlinkSync(path.join(backupDir, victim)); } catch {}
  }
  return files.length;
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

export async function handleApi(req, res, dataFile) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/api/data') return false;

  if (req.method === 'GET') {
    try {
      const data = loadData(dataFile);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: String(e.message || e) }));
    }
    return true;
  }

  if (req.method === 'PUT') {
    try {
      const body = await readBody(req);
      const data = JSON.parse(body);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('expected object');
      saveData(dataFile, data);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: String(e.message || e) }));
    }
    return true;
  }

  res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'method not allowed' }));
  return true;
}

export function handleStatic(req, res, publicDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const url = new URL(req.url, 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';

  const base = path.normalize(path.resolve(publicDir));
  const filePath = path.normalize(path.resolve(base, '.' + pathname));
  if (!filePath.startsWith(base + path.sep) && filePath !== base) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('forbidden');
    return true;
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const ct = MIME[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'no-store' });
  if (req.method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

export function createServer({ dataFile, publicDir, backupDir }) {
  return http.createServer(async (req, res) => {
    try {
      if (await handleApi(req, res, dataFile)) return;
      if (handleStatic(req, res, publicDir)) return;
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
    } catch (e) {
      try {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('server error');
      } catch {}
    }
  });
}

export function startServer({ dataFile, publicDir, backupDir, port = 3000, openBrowser = true, quiet = false }) {
  ensureDataFile(dataFile);
  backup(dataFile, backupDir);
  const server = createServer({ dataFile, publicDir, backupDir });
  const onError = (err) => {
    if (err.code === 'EADDRINUSE') {
      server.listen(port + 1);
    } else {
      throw err;
    }
  };
  server.on('error', onError);
  server.on('listening', () => {
    const actual = server.address().port;
    if (!quiet) console.log(`小樊的工作台已启动: http://localhost:${actual}`);
    if (openBrowser) {
      try {
        exec(`start "" "http://localhost:${actual}"`);
      } catch {}
    }
  });
  server.listen(port);
  return server;
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  startServer({
    dataFile: path.join(__dirname, 'data.json'),
    publicDir: path.join(__dirname, 'public'),
    backupDir: path.join(__dirname, 'backups')
  });
}
