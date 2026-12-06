import {marked} from 'marked';
import DOMPurify from 'dompurify';
import katex from 'katex';
import hljs from 'highlight.js/lib/core';
import r from 'highlight.js/lib/languages/r';
hljs.registerLanguage('r',r);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const math=(text,displayMode)=>katex.renderToString(text,{displayMode,throwOnError:false,trust:false,strict:'ignore',maxExpand:500,maxSize:20});
// marked passes each renderer its token (marked 13 and later) and leaves escaping to the renderer (marked 15 and later).
// Raw HTML in a reply is shown as text. A fenced block's language is the first word of its info string.
// Headings get no ids and e-mail addresses are not mangled: marked's defaults since marked 8.
// The page shows each code block's text as marked 4 gave it, which the reference reader and each host's reader expect when
// they match a click to its block (code-blocks.mjs, HOST-CONTRACT.md, Code blocks). Three things changed after marked 4:
// - marked 4 expanded each line's leading tabs, after any leading spaces, to four spaces each before it read a reply, and
//   later versions keep the tabs. The preprocess hook below does what marked 4 did.
// - Later versions add a newline to a fenced block whose text is empty or ends with a blank line, and keep the newline
//   at the end of an indented block that a line of text follows. marked 4 kept neither.
// - Later versions take an indented opening fence's indent from every line, as far as each line is indented, and do so
//   after tilde fences too, as CommonMark says. marked 4 took it only after a backtick fence, and only from lines indented
//   at least as far as the fence; it left the other lines as they were.
const expandLeadingTabs=s=>s.replace(/^( *)(\t+)/gm,(_,spaces,tabs)=>spaces+'    '.repeat(tabs.length));
function marked4Text({raw,text,codeBlockStyle}){
 if(codeBlockStyle==='indented')return text.replace(/\n+$/,'');
 const fence=/^( {1,3})(`{3}|~{3})/.exec(raw);
 // marked's text is empty only for a block with no line between its fences.
 if(!fence||!text)return text.replace(/\n$/,'');
 // The block's own lines follow the opening fence's line in raw, one for each line of its text.
 const indent=fence[1].length;
 return raw.split('\n').slice(1,1+text.replace(/\n$/,'').split('\n').length)
  .map(line=>fence[2]==='~~~'||(/^\s+/.exec(line)?.[0].length??0)<indent?line:line.slice(indent)).join('\n');
}
const renderer={
 html:({text})=>esc(text),
 code(token){
  const code = marked4Text(token);
  const language = (token.lang??'').trim().split(/[ \t]+/, 1)[0].toLowerCase();
  const isR = language === 'r' || language === 'rscript';
  return `<div class="code-block"><div class="code-actions"><span>${isR?'R':'Code'}</span><button type="button" data-code="copy">Copy</button>${isR?'<button type="button" data-code="r">Open in R</button>':''}</div><pre><code>${isR?hljs.highlight(code,{language:'r'}).value:esc(code)}</code></pre></div>`;
 }
};
// marked leaves the text after an inline <code>, <pre>, <kbd> or <script> tag unescaped, and a browser still reads a tag
// in it that marked did not take for one, such as <b data-code=r !>. The hook has marked escape that text as it escapes
// any other, so that only the code renderer's buttons carry data-code.
const escapeRawText=token=>{if(token.type==='text'&&token.escaped)token.escaped=false;};
marked.use({renderer,walkTokens:escapeRawText,hooks:{preprocess:expandLeadingTabs},extensions:[
 {name:'mathBlock',level:'block',start:src=>src.search(/\\\[|\$\$/),tokenizer(src){const m=/^(?:\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$)(?:\n|$)/.exec(src);if(m)return {type:'mathBlock',raw:m[0],text:m[1]??m[2]};},renderer:t=>math(t.text,true)},
 {name:'mathInline',level:'inline',start:src=>src.search(/\\\(|\$/),tokenizer(src){const m=/^(?:\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$(?!\d))/.exec(src);if(m)return {type:'mathInline',raw:m[0],text:m[1]??m[2]};},renderer:t=>math(t.text,false)}
]});
export function richText(text){
 return DOMPurify.sanitize(marked.parse(String(text)),{USE_PROFILES:{html:true,mathMl:true,svg:true},FORBID_TAGS:['img','video','audio','iframe','style','form','input','textarea','select'],FORBID_ATTR:['id','name'],ALLOW_DATA_ATTR:true});
}
// copy(code) may return false, or a promise of false, when the host copied nothing: "Copied" is then not shown.
// A callback that returns nothing is taken to have copied (HOST-CONTRACT.md, Code blocks).
// openR(code,{messageID,blockIndex,before}): the block's place among the message's R blocks, and the code the page shows in each
// R block before it, so that a host uses its own block only when its reading of the reply has that same R code up to the block.
// Only the code renderer's buttons, each beside the code its block shows, are bound and counted. Any other element with
// data-code is left alone, so it can neither send code nor shift the place of the R blocks after it.
const shownCode=button=>button.closest('.code-block')?.querySelector('pre>code')?.textContent;
const codeButtons=(element,kind)=>Array.from(element.querySelectorAll(`.code-block>.code-actions>button[data-code${kind?`=${kind}`:''}]`)).filter(button=>typeof shownCode(button)==='string');
export function bindRichText(element,{copy,openR}){
 element.querySelectorAll('a').forEach(a=>{if(!/^https?:\/\//i.test(a.getAttribute('href')??''))a.removeAttribute('href');else {a.target='_blank';a.rel='noopener noreferrer';}});
 codeButtons(element).forEach(button=>button.onclick=()=>{
  const code=shownCode(button);
  if(typeof code!=='string')return;
  if(button.dataset.code==='r'){
   const message=button.closest('[data-message-id]'),buttons=message?codeButtons(message,'r'):[],blockIndex=buttons.indexOf(button);
   openR(code,{messageID:message?.dataset.messageId,blockIndex,before:buttons.slice(0,Math.max(blockIndex,0)).map(shownCode)});
  }else Promise.resolve(copy(code)).then(copied=>{if(copied===false)return;button.textContent='Copied';setTimeout(()=>button.textContent='Copy',1500);},()=>{});
 });
}
