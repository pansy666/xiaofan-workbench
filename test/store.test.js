import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server.js';
import { setBaseUrl, load, update, saveNow } from '../public/store.js';

async function start(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-store-'));
  const dataFile = path.join(dir, 'data.json');
  const server = createServer({ dataFile, publicDir: path.resolve('public'), backupDir: path.join(dir, 'backups') });
  await new Promise((r) => server.listen(0, r));
  t.after(() => new Promise((r) => { server.closeAllConnections(); server.close(r); }));
  return { port: server.address().port, dataFile };
}

test('saveNow 成功保存并返回 ok', async (t) => {
  const { port, dataFile } = await start(t);
  setBaseUrl(`http://localhost:${port}`);
  await load();
  update((d) => { d.meta.theme = 'dark'; });
  const res = await saveNow();
  assert.equal(res.ok, true, '手动保存应成功');
  const onDisk = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  assert.equal(onDisk.meta.theme, 'dark', '数据应已落盘');
});

test('saveNow 在服务不可用时返回失败', async () => {
  setBaseUrl('http://localhost:59999'); // 不存在的端口
  const res = await saveNow();
  assert.equal(res.ok, false, '服务不可用时应返回失败');
});
