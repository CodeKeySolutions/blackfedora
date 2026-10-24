import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artFromReply, cleanArt } from '../../shared/src/index.ts';

test('art sanitizer keeps flat shapes and rebuilds them from an allowlist', () => {
  const out = cleanArt('<rect x="1" y="2" width="10" height="10" fill="#241907"/><g><circle cx="5" cy="5" r="3" fill="#F6EBB8"></circle></g>');
  assert.equal(out, '<rect x="1" y="2" width="10" height="10" fill="#241907"></rect><g><circle cx="5" cy="5" r="3" fill="#F6EBB8"></circle></g>');
});
test('art sanitizer rejects anything outside the allowlist', () => {
  for (const bad of [
    '<script>alert(1)</script>', '<image href="http://x/y.png"/>', '<foreignObject><div>hi</div></foreignObject>',
    '<rect width="5" height="5" fill="url(http://evil)"/>', '<path d="M0 0 L5 5 <script>" fill="#000"/>', '<rect width="5&amp;" height="5" fill="#000"/>',
    'not svg <<<', '', '<rect width="5" height="5" fill="#000">', '<g><rect width="5" height="5" fill="#000"/>', '<rect/></g>', '<text>hi</text>',
    '<!-- c --><rect width="5" height="5" fill="#000"/>', '<rect width="5" height="5" fill="red"/>',
  ]) assert.equal(cleanArt(bad), '', bad);
  assert.equal(cleanArt('x'.repeat(10000)), '');
});
test('unknown attributes are dropped, not trusted', () => {
  const out = cleanArt('<rect width="5" height="5" fill="#000" onload="alert(1)" style="x:y" class="a"/>');
  assert.ok(out.startsWith('<rect') && !/onload|style|class/.test(out));
});
test('replies are unwrapped from the svg element', () => {
  assert.equal(artFromReply('```svg\n<svg viewBox="0 0 120 140"><rect width="5" height="5" fill="#000"/></svg>\n```'), '<rect width="5" height="5" fill="#000"></rect>');
  assert.equal(artFromReply('sorry, no'), '');
});
