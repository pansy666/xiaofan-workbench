import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_DATA,
  ensureDataFile,
  loadData,
  saveData,
  backup,
  createServer
} from '../server.js';

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wf-test-'));
}

test('ensureDataFile 首次创建默认结构，再次调用不重建', () => {
  const dir = makeTmp();
  const dataFile = path.join(dir, 'data.json');
  assert.equal(ensureDataFile(dataFile), false, '首次应返回 false（新建）');
  assert.equal(ensureDataFile(dataFile), true, '再次应返回 true（已存在）');
  const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  for (const key of ['meta', 'courses', 'homework', 'ddls', 'studyRoute', 'english', 'social', 'fitness']) {
    assert.ok(key in parsed, `缺顶层 key: ${key}`);
  }
});

test('saveData 与 loadData 往返一致，且无 .tmp 残留', () => {
  const dir = makeTmp();
  const dataFile = path.join(dir, 'data.json');
  const payload = JSON.parse(JSON.stringify(DEFAULT_DATA));
  payload.meta.theme = 'dark';
  payload.ddls.push({ id: 'd9', title: '测试', type: 'other', dueDate: '2026-10-01', priority: 'low', note: '', done: false });

  saveData(dataFile, payload);
  assert.ok(!fs.existsSync(`${dataFile}.tmp`), '写入后不应残留 .tmp 文件');
  const loaded = loadData(dataFile);
  assert.equal(loaded.meta.theme, 'dark');
  assert.equal(loaded.ddls.length, 2);
});

test('saveData 在 rename 失败(EPERM)时回退为直接写入', (t) => {
  const dir = makeTmp();
  const dataFile = path.join(dir, 'data.json');
  saveData(dataFile, DEFAULT_DATA); // 先写入一次，使目标文件已存在
  const payload = JSON.parse(JSON.stringify(DEFAULT_DATA));
  payload.meta.theme = 'dark';

  t.mock.method(fs, 'renameSync', () => {
    const e = new Error('EPERM: operation not permitted');
    e.code = 'EPERM';
    throw e;
  });

  saveData(dataFile, payload);
  const loaded = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  assert.equal(loaded.meta.theme, 'dark', 'rename 失败时回退写入应仍成功');
  assert.ok(!fs.existsSync(`${dataFile}.tmp`), '回退后不应残留 .tmp');
});

test('saveData 拒绝非对象输入', () => {
  const dir = makeTmp();
  const dataFile = path.join(dir, 'data.json');
  assert.throws(() => saveData(dataFile, [1, 2, 3]), /expected object/);
  assert.throws(() => saveData(dataFile, 'str'), /expected object/);
});

test('backup 生成带时间戳副本，并按 maxKeep 清理', () => {
  const dir = makeTmp();
  const dataFile = path.join(dir, 'data.json');
  const backupDir = path.join(dir, 'backups');
  saveData(dataFile, DEFAULT_DATA);

  const n = backup(dataFile, backupDir, 3);
  assert.equal(n, 1, '首次备份应为 1 份');
  assert.ok(fs.readdirSync(backupDir).some((f) => /^data-\d{8}-\d{6}(-\d+)?\.json$/.test(f)), '备份文件名应符合时间戳格式');

  backup(dataFile, backupDir, 3);
  backup(dataFile, backupDir, 3);
  backup(dataFile, backupDir, 3);
  backup(dataFile, backupDir, 3);
  const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 3, '超出 maxKeep 应清理到只剩 3 份');
});

test('backup 在数据文件不存在时返回 0 不报错', () => {
  const dir = makeTmp();
  assert.equal(backup(path.join(dir, 'nope.json'), path.join(dir, 'b')), 0);
});

async function startTestServer(t, dir) {
  const publicDir = path.join(dir, 'public');
  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(path.join(publicDir, 'index.html'), '<h1>ok</h1>', 'utf8');
  const dataFile = path.join(dir, 'data.json');
  ensureDataFile(dataFile);
  const server = createServer({ dataFile, publicDir, backupDir: path.join(dir, 'backups') });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => new Promise((r) => { server.closeAllConnections(); server.close(r); }));
  const port = server.address().port;
  return { port, dataFile, publicDir };
}

test('GET /api/data 返回默认 JSON（含 meta）', async (t) => {
  const { port } = await startTestServer(t, makeTmp());
  const res = await fetch(`http://localhost:${port}/api/data`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  const body = await res.json();
  assert.ok(body.meta && body.courses && body.fitness, '返回结构应完整');
});

test('PUT /api/data 写入后 GET 能读回', async (t) => {
  const { port } = await startTestServer(t, makeTmp());
  const payload = JSON.parse(JSON.stringify(DEFAULT_DATA));
  payload.meta.theme = 'dark';
  const put = await fetch(`http://localhost:${port}/api/data`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  assert.equal(put.status, 200);
  const got = await (await fetch(`http://localhost:${port}/api/data`)).json();
  assert.equal(got.meta.theme, 'dark');
});

test('PUT /api/data 非法 JSON 返回 400', async (t) => {
  const { port } = await startTestServer(t, makeTmp());
  const res = await fetch(`http://localhost:${port}/api/data`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: 'not-json'
  });
  assert.equal(res.status, 400);
});

test('静态服务返回 index.html 与正确 MIME', async (t) => {
  const { port } = await startTestServer(t, makeTmp());
  const res = await fetch(`http://localhost:${port}/index.html`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.equal(await res.text(), '<h1>ok</h1>');
});

test('静态服务阻止路径穿越（403）', async (t) => {
  const { port } = await startTestServer(t, makeTmp());
  const res = await fetch(`http://localhost:${port}/..%2F..%2Fserver.js`);
  assert.equal(res.status, 403);
});

test('未知路径返回 404', async (t) => {
  const { port } = await startTestServer(t, makeTmp());
  const res = await fetch(`http://localhost:${port}/nope.txt`);
  assert.equal(res.status, 404);
});
