import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server.js';

const PUBLIC_FILES = [
  'index.html', 'style.css', 'app.js', 'store.js', 'ui.js', 'logic.js',
  'modules/home.js', 'modules/ddl.js', 'modules/schedule.js', 'modules/study.js',
  'modules/english.js', 'modules/social.js', 'modules/fitness.js', 'modules/settings.js'
];

async function start(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-int-'));
  const dataFile = path.join(dir, 'data.json');
  const backupDir = path.join(dir, 'backups');
  const publicDir = path.resolve('public');
  const server = startServer({ dataFile, publicDir, backupDir, port: 0, openBrowser: false, quiet: true });
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((r) => { server.closeAllConnections(); server.close(r); }));
  return { server, port: server.address().port, dataFile, backupDir };
}

test('完整链路：启动自动备份 → 读写 API → 落盘 data.json', async (t) => {
  const { port, dataFile, backupDir } = await start(t);

  const home = await fetch(`http://localhost:${port}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /app\.js/);

  const data = await (await fetch(`http://localhost:${port}/api/data`)).json();
  assert.ok(data.meta && data.courses && data.fitness, '返回结构完整');

  data.meta.theme = 'dark';
  const put = await fetch(`http://localhost:${port}/api/data`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  assert.equal(put.status, 200);

  const onDisk = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  assert.equal(onDisk.meta.theme, 'dark', '修改应落盘到 data.json');

  const backups = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json'));
  assert.ok(backups.length >= 1, '启动时应自动生成备份');
});

test('前端所有页面资源均可访问且返回 200', async (t) => {
  const { port } = await start(t);
  for (const f of PUBLIC_FILES) {
    const res = await fetch(`http://localhost:${port}/${f}`);
    assert.equal(res.status, 200, `${f} 应返回 200`);
  }
});

test('首页 HTML 引用模块脚本与样式', async (t) => {
  const { port } = await start(t);
  const html = await (await fetch(`http://localhost:${port}/`)).text();
  assert.match(html, /<script type="module" src="app\.js">/);
  assert.match(html, /<link rel="stylesheet" href="style\.css">/);
  assert.match(html, /id="nav"/);
  assert.match(html, /id="view"/);
});
