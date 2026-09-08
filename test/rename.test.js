import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('模块名「沟通娱乐」在界面代码中已全部改为「社交放松」', () => {
  const files = [
    'public/app.js',
    'public/modules/social.js',
    'public/modules/home.js'
  ];
  for (const f of files) {
    const content = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!content.includes('沟通娱乐'), `${f} 不应再出现「沟通娱乐」`);
    assert.ok(content.includes('社交放松'), `${f} 应包含「社交放松」`);
  }
});
