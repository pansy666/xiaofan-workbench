import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(p) {
  return fs.readFileSync(path.join(ROOT, p), 'utf8');
}

test('index.html 含 macOS 标题栏与红黄绿窗口按钮', () => {
  const html = read('public/index.html');
  assert.ok(html.includes('id="titlebar"'), '应有标题栏');
  assert.ok(html.includes('traffic-lights'), '应有红黄绿按钮容器');
  assert.ok(html.includes('tl-close'), '应有红色关闭按钮');
  assert.ok(html.includes('tl-min'), '应有黄色最小化按钮');
  assert.ok(html.includes('tl-max'), '应有绿色缩放按钮');
  assert.ok(html.includes('id="body"'), '应有 body 布局容器');
});

test('style.css 采用 macOS 设计 token', () => {
  const css = read('public/style.css');
  assert.ok(css.includes('#007aff'), '应有苹果蓝主色');
  assert.ok(css.includes('#f5f5f7'), '应有浅灰白背景');
  assert.ok(css.includes('backdrop-filter'), '应有毛玻璃效果');
  assert.ok(css.includes('--shadow'), '应有卡片投影');
  assert.ok(css.includes('.traffic-lights'), '应有红黄绿样式');
});

test('关键 class 名保留（功能渲染依赖）', () => {
  const css = read('public/style.css');
  for (const cls of ['.card', '.metric', '.btn', '.btn-primary', '.tabs', '.tab', '.modal', '.row', '.badge', '.dot', '.timeline', '.progress', '.list-toolbar', '.page-head', '.field', '.empty', '.chk']) {
    assert.ok(css.includes(cls), `style.css 应保留 ${cls}`);
  }
});
