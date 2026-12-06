import test from 'node:test';
import assert from 'node:assert/strict';
import {marked} from 'marked';
import * as richText from './rich-text.mjs';
// rich-text.mjs needs a document to sanitise; here the test proves its imports resolve by name and that marked renders.
test('rich-text.mjs loads with its dependencies resolved by name, and marked renders Markdown',()=>{
  assert.equal(typeof richText.richText,'function');assert.equal(typeof richText.bindRichText,'function');
  const html=marked('# Title\n\nSome *text* and `code`.');
  assert.match(html,/<h1[^>]*>Title<\/h1>/);assert.match(html,/<em>text<\/em>/);assert.match(html,/<code>code<\/code>/);
});
test('R fence language tokens accept options separated by ASCII spaces or tabs', () => {
  for (const info of ['r echo=FALSE', 'r\techo=FALSE', 'R', 'Rscript', 'RSCRIPT\techo=FALSE']) {
    const html = marked(`\`\`\`${info}\nmean(c(1, 2))\n\`\`\``);
    assert.match(html, /<span>R<\/span>/, info);
    assert.match(html, /data-code="r">Open in R<\/button>/, info);
    assert.match(html, /class="hljs-/, info);
  }
  const tildeFence = marked('~~~r title=`Example`\nmean(c(1, 2))\n~~~');
  assert.match(tildeFence, /data-code="r">Open in R<\/button>/);
});
test('brace chunks and non-R fences retain ordinary code actions', () => {
  for (const info of ['{r}', '{r echo=FALSE}', 'python', '']) {
    const html = marked(`\`\`\`${info}\nvalue < 3\n\`\`\``);
    assert.match(html, /<span>Code<\/span>/, info);
    assert.match(html, /data-code="copy">Copy<\/button>/, info);
    assert.doesNotMatch(html, /data-code="r"/, info);
    assert.match(html, /value &lt; 3/, info);
  }
});
test('an incomplete R fence keeps its code and actions while a reply is streaming', () => {
  const html = marked('\`\`\`r echo=FALSE\nmean(c(1, 2))');
  assert.match(html, /data-code="r">Open in R<\/button>/);
  assert.match(html, /mean/);
});
test('a mixed three-block message keeps R actions in R-block order', () => {
  const markdown = [
    '\`\`\`r echo=FALSE\nfirst <- 1\n\`\`\`',
    '\`\`\`python\nmiddle = 2\n\`\`\`',
    '\`\`\`RSCRIPT\techo=FALSE\nlast <- 3\n\`\`\`',
  ].join('\n\n');
  const html = marked(markdown);
  const blocks = [...html.matchAll(/<div class="code-block">([\s\S]*?)<\/code><\/pre><\/div>/g)];
  assert.equal(blocks.length, 3);
  assert.deepEqual(blocks.map(([, block]) => /data-code="r"/.test(block)), [true, false, true]);
  assert.deepEqual(blocks.map(([, block]) => /data-code="copy"/.test(block)), [true, true, true]);
  assert.match(blocks[0][1], /first/);
  assert.match(blocks[1][1], /middle/);
  assert.match(blocks[2][1], /last/);
});
test('Copy says Copied only when the host does not report a failure', async () => {
  const run = async result => {
    const button = {dataset: {code: 'copy'}, textContent: 'Copy', closest: () => ({querySelector: () => ({textContent: 'x <- 1'})})};
    let copied;
    richText.bindRichText({querySelectorAll: selector => selector === 'a' ? [] : [button]}, {copy: code => { copied = code; return result; }, openR() {}});
    button.onclick();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(copied, 'x <- 1');
    return button.textContent;
  };
  assert.equal(await run(undefined), 'Copied');
  assert.equal(await run(true), 'Copied');
  assert.equal(await run(Promise.resolve(true)), 'Copied');
  assert.equal(await run(false), 'Copy');
  assert.equal(await run(Promise.resolve(false)), 'Copy');
});
test('Open in R sends the code of the R blocks before the clicked one', () => {
  const block = code => ({querySelector: () => ({textContent: code})});
  const message = {dataset: {messageId: 'm1'}, querySelectorAll: () => buttons};
  const buttons = ['x <- 1', 'mean(x)', 'x <- 5'].map(code => ({dataset: {code: 'r'}, closest: selector => selector === '.code-block' ? block(code) : message}));
  let sent;
  richText.bindRichText({querySelectorAll: selector => selector === 'a' ? [] : buttons}, {copy() {}, openR: (code, info) => { sent = {code, ...info}; }});
  buttons[2].onclick();
  assert.deepEqual(sent, {code: 'x <- 5', messageID: 'm1', blockIndex: 2, before: ['x <- 1', 'mean(x)']});
  buttons[0].onclick();
  assert.deepEqual(sent, {code: 'x <- 1', messageID: 'm1', blockIndex: 0, before: []});
});
test('raw HTML after an inline code, pre, kbd or script tag is shown as text', () => {
  // marked leaves the text after these tags raw, and a browser read <b data-code=r !> there as an element: a stray Open in R
  // button that also stopped the real ones after it (found by StatsDirect for Mac, 5 December 2026).
  const actions = html => [...html.matchAll(/<[a-z]+\b[^<>]*\sdata-code="?(\w+)/g)].map(m => m[1]);
  for (const tag of ['code', 'pre', 'kbd', 'script']) {
    const html = marked(`Use <${tag}><b data-code=r !>here</b> and <button data-code="r" !>Open in R</button> 5 < 6 & 7\n\n\`\`\`r\nmean(1)\n\`\`\``);
    assert.deepEqual(actions(html), ['copy', 'r'], tag);
    assert.match(html, /&lt;b data-code=r !&gt;here&lt;\/b&gt; and &lt;button data-code=&quot;r&quot; !&gt;Open in R&lt;\/button&gt; 5 &lt; 6 &amp; 7/, tag);
  }
  // Other text is escaped as before.
  assert.equal(marked('A &copy; &#169; 5 < 6 & <b>bold</b> *em*'), '<p>A &copy; © 5 &lt; 6 &amp; &lt;b&gt;bold&lt;/b&gt; <em>em</em></p>\n');
});
test('only the code renderer\'s buttons are bound and counted', () => {
  const selectors = [];
  // A button that has no code beside it is neither bound nor counted among the R blocks.
  const button = code => ({dataset: {code: 'r'}, closest: selector => selector === '.code-block'
    ? (code === null ? null : {querySelector: s => s === 'pre>code' ? {textContent: code} : null}) : message});
  const buttons = [button('x <- 1'), button(null), button('x <- 5')];
  const message = {dataset: {messageId: 'm1'}, querySelectorAll: selector => { selectors.push(selector); return buttons; }};
  let sent;
  richText.bindRichText({querySelectorAll: selector => { selectors.push(selector); return selector === 'a' ? [] : buttons; }}, {copy() {}, openR: (code, info) => { sent = {code, ...info}; }});
  assert.equal(buttons[1].onclick, undefined);
  buttons[2].onclick();
  assert.deepEqual(sent, {code: 'x <- 5', messageID: 'm1', blockIndex: 1, before: ['x <- 1']});
  assert.deepEqual(selectors, ['a', '.code-block>.code-actions>button[data-code]', '.code-block>.code-actions>button[data-code=r]']);
});
test('a click on a code button whose block no longer shows code sends nothing', () => {
  let shown = 'x <- 1';
  const sent = [];
  for (const kind of ['copy', 'r']) {
    shown = 'x <- 1';
    const button = {dataset: {code: kind}, textContent: 'Copy', closest: () => ({querySelector: () => shown === null ? null : {textContent: shown}})};
    richText.bindRichText({querySelectorAll: selector => selector === 'a' ? [] : [button]}, {copy: code => sent.push(code), openR: code => sent.push(code)});
    shown = null;
    assert.doesNotThrow(() => button.onclick(), kind);
  }
  assert.deepEqual(sent, []);
});
