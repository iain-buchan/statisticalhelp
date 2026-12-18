import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {marked} from 'marked';
import './rich-text.mjs';
import {readBlocks, findBlock, closingFence} from './code-blocks.mjs';

// One set of example replies for the page, the reference reader and each host's own reader (HOST-CONTRACT.md, Code blocks).
const examples = JSON.parse(fs.readFileSync(new URL('./code-block-examples.json', import.meta.url), 'utf8'));
const unescape = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&');
// The blocks as the page renders them: the label says whether a block is R, and the code element holds the text a click sends.
const pageBlocks = markdown => [...marked(markdown).matchAll(/<div class="code-block"><div class="code-actions"><span>(R|Code)<\/span>[\s\S]*?<pre><code>([\s\S]*?)<\/code><\/pre><\/div>/g)]
  .map(([, label, code]) => ({r: label === 'R', shown: unescape(code.replace(/<[^>]+>/g, ''))}));

test('the examples are well formed', () => {
  const names = examples.cases.map(c => c.name);
  assert.equal(new Set(names).size, names.length, 'case names are unique');
  for (const c of examples.cases) {
    assert.equal(typeof c.markdown, 'string', c.name);
    for (const b of [...c.blocks, ...(c.page ?? [])]) assert.ok(typeof b.r === 'boolean' && typeof b.shown === 'string', c.name);
  }
  for (const m of examples.matches) assert.ok(names.includes(m.case), m.name);
});
test('the page shows the code blocks the examples give', () => {
  for (const c of examples.cases) assert.deepEqual(pageBlocks(c.markdown), c.page ?? c.blocks.map(({r, shown}) => ({r, shown})), c.name);
});
test('the reference reader returns the code blocks the examples give', () => {
  for (const c of examples.cases) assert.deepEqual(readBlocks(c.markdown), c.blocks.map(b => ({r: b.r, shown: b.shown, text: b.text ?? b.shown})), c.name);
});
test('the page differs from the readers only in the cases recorded as differences', () => {
  // A new difference is a decision, not an accident: a case gains "page" here and in this list together.
  // learning-v1.1.13 (marked 18): the page now ends a quoted block at a line with no quote marker, keeps two spaces of
  // a tab after a quote marker (CommonMark's tab stops; a block whose every line has the tab still shows the readers'
  // text), closes a fence followed by a tab, and does not close one followed by the other fence character. Under a
  // numbered step, a short code line after a blank line now stays in the block, as the readers have it.
  assert.deepEqual(examples.cases.filter(c => c.page).map(c => c.name), [
    'a quoted block with a line that has no quote marker',
    'a quoted block whose code line has a tab after its quote marker',
    'a closing fence followed by a tab does not close',
    'a closing fence followed by the other fence character closes',
    'an unclosed block at the end of a reply',
    'a fence indented four spaces outside a list',
    'a quoted block with no closing fence',
    'an indented tilde fence outside a list',
    'a fence indented beyond its numbered step, with a shorter code line',
    // The same differences with code that another block also shows, so that a click on one could be taken for the other.
    "an earlier block's code shown again by a quoted block with a line that has no quote marker",
    'an unclosed block at the end of a reply that repeats an earlier block',
    'a fence inside raw HTML, another block, then the same code',
    'a fence inside raw HTML, then the same code',
    'a closing fence followed by a tab, then two blocks with the same code',
    'a fence indented four spaces outside a list, then the same code',
    // Found 5 December 2026 with marked 4 and marked 18: the page takes a fence after a list marker and a tab as a block; the
    // readers take a marker followed by spaces only.
    "a fence after a tab on a bullet's own line, after two blocks",
    // Found in the review of learning-v1.1.13 (5 December 2026). marked 18 ends a tight list step at a code line nearer the
    // margin than the step when the line starts with '>' (an R console prompt) or an HTML tag, or follows a line that looks
    // like a heading, fence or rule; the step's closing fence then opens a block that runs on to the next fence. It also
    // leaves out a quoted block's last empty line before a fence with no quote marker, takes a step's indent from its marker
    // when only spaces follow the marker, and indents a line of '=' by four. The quoted block whose blank line has no quote
    // marker, and the last two cases, differ with marked 4 too.
    'a console line at the left margin in a fence under a tight numbered step',
    "a comment indented past its step's code, then a shorter line, in a fence under a tight numbered step",
    'a console line at the left margin under a numbered step, then the same code twice with a change between',
    'a quoted block whose last quoted line is empty, closed by a fence with no quote marker',
    'a quoted block whose blank line has no quote marker',
    'a bare list marker followed by spaces, with a closing fence indented past its opener',
    "a line of = at the left margin in a fence on a numbered step's own line",
    'a console line at the left margin in a fence under a numbered step after a blank line',
    'a closing fence indented more than three spaces but at most three past its indented opener',
  ]);
});
test('the page shows each block\'s text as marked 4 did', () => {
  // Leading tabs as four spaces each, no newline added after a last blank line, the spaces of a line indented less than
  // its backtick fence kept, a tilde fence's indent kept, and no newline at the end of an indented block (rich-text.mjs).
  for (const [markdown, shown] of [
    ['```r\nx <- 1\n\n```', 'x <- 1\n'],
    ['```r\n\n```', ''],
    ['```r\n```', ''],
    ['  ```r\n  a\n b\n  ```', 'a\n b'],
    ['  ~~~r\n  a\n b\n  ~~~', '  a\n b'],
    ['Text:\n\n    x <- 1\nMore.', 'x <- 1'],
    ['Text:\n\n \tx <- 1', ' x <- 1'],
    ['```r\n\tx\n \ty\n```', '    x\n     y'],
    ['1. Step:\n\n   ```r\n   \tx\n   ```', '    x'],
  ]) assert.deepEqual(pageBlocks(markdown).map(b => b.shown), [shown], markdown);
});
test('a click is matched to a block as the examples give', () => {
  for (const m of examples.matches) {
    const c = examples.cases.find(c => c.name === m.case);
    // "before" is what the page sends with an Open in R click: the code of the R blocks before the clicked one.
    if (m.before !== undefined) assert.deepEqual([...m.before, m.shown], (c.page ?? c.blocks).filter(b => b.r).map(b => b.shown).slice(0, m.position + 1), m.name);
    assert.equal(findBlock(readBlocks(c.markdown), m.position, m.shown, m.rOnly, m.before), m.expect, m.name);
  }
});
test('a host opens or copies the reply\'s own characters, with leading tabs kept', () => {
  const [block] = readBlocks('```r\nf <- function(x) {\n\tx + 1\n}\n```');
  assert.equal(block.shown, 'f <- function(x) {\n    x + 1\n}');
  assert.equal(block.text, 'f <- function(x) {\n\tx + 1\n}');
});
test('a reply that stopped has its open block closed before the notice', () => {
  const names = examples.stopped.map(s => s.name);
  assert.equal(new Set(names).size, names.length, 'the names are unique');
  assert.ok(examples.stopped.some(s => s.closing === '') && examples.stopped.some(s => s.closing.startsWith('\n')) && examples.stopped.some(s => /^[^\n]/.test(s.closing)));
  for (const s of examples.stopped) {
    assert.equal(closingFence(s.markdown), s.closing, s.name);
    const before = readBlocks(s.markdown), closed = s.markdown + s.closing, after = readBlocks(closed);
    // The readers gain the block the reply ended inside, and nothing else changes.
    assert.deepEqual(after.slice(0, before.length), before, s.name);
    assert.equal(after.length, before.length + (s.closing ? 1 : 0), s.name);
    assert.equal(closingFence(closed), '', s.name + ': nothing more to close');
    // The page shows the same blocks, and the notice after them as text, with one line break before it (the hosts' panes)
    // or two (the Learning page).
    for (const gap of ['\n', '\n\n']) {
      const html = marked(closed + gap + '[Reply stopped before completion.]');
      assert.deepEqual(pageBlocks(closed + gap + '[Reply stopped before completion.]'), after.map(({r, shown}) => ({r, shown})), s.name);
      assert.ok(/<p>[^<]*\[Reply stopped before completion\.\]<\/p>\s*(?:<\/blockquote>\s*|<\/li>\s*<\/[ou]l>\s*)*$/.test(html) || !s.closing, s.name + ': ' + html);
      assert.ok(!/<pre>(?:(?!<\/pre>)[\s\S])*Reply stopped/.test(html), s.name + ': the notice is not code');
    }
  }
  assert.equal(closingFence(null), '');
  assert.equal(closingFence(''), '');
});
