import {recordHTML} from './record-html.mjs';
import {richText,bindRichText} from './rich-text.mjs';
import {conversationReading,restoreConversationReading,readingToEnd} from './conversation-view.mjs';
import {closingFence} from './code-blocks.mjs';
import {questions,tracks} from './bank.mjs';
import {createSession,recordAnswer,recordAssistance,learnerResult,sessionQuestion} from './quiz.mjs';
import {newPortfolio,restorePortfolio,packPortfolio,transcriptEntry,reviewRecord,reviewText,practiceContext,stages} from './portfolio.mjs';
import {examGroups,communicationPrompt} from './exam-sources.mjs';
import {labelStudyGuides,ensureLessonPrompt,guidePresentation,conversationForTutor,lessonConversation,visibleLessonConversation,optionLetters,awaitingAnswer} from './lesson-context.mjs';
import lessons from '../Content/Learn/lessons.json';
import contract from './host-contract.json' with {type:'json'};
import {lessonGuideHTML,learningTargetHTML} from './lesson-guide.mjs';
import {courseKey,courseLessons,courseQuestions,adoptCourse,submitCourseWork,addProviderReview,safeURL,validEmail,statisticalSkills} from './provider-course.mjs';
import {trainingHTML,bindTraining,courseWorkHTML,providerRecordHTML} from './course-ui.mjs';
import {bridge,platformOf,wordsFor,hostClassName} from './host.mjs';
import {saveNotices,saveStatus,failedText} from './save-status.mjs';
import {disconnected,isConnected,providerName,sendButton,connectionButton,sendHelp,connectionHelp,sharingNote,currentFrom,earlierMessages,isGemini,suggestionAction,tutorContext,tutorWorkspace} from './connection.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=newPortfolio(),loaded=false,settings=disconnected,signingIn=false,pending=null,feedback=null,reviewApproved=false,coursePack=null;
let bridgeGeneration='';
let streamedText='',streamTimer=null,renderedStudy=null,asked=false;
let workspace={choice:"__none__",choices:[],label:"Lessons only · open documents are not shared"};
// The host registers window.statsDirectHost before the page runs (HOST-CONTRACT.md); host.mjs holds the fallback, the platform rule and the wording.
const host=bridge(window);
const native=Boolean(host);
const post=body=>host?.postMessage(body);
const platform=()=>platformOf(window,host,settings);
const words=()=>wordsFor(platform());
const hostClass=()=>{for(const c of [...document.documentElement.classList])if(c.startsWith('host-'))document.documentElement.classList.remove(c);document.documentElement.classList.add(hostClassName(platform()));};
const allLessons=()=>[...lessons,...courseLessons(coursePack)];
const lesson=()=>allLessons().find(x=>x.id===state.lesson)??lessons[0];
const independent=()=>state.quiz?.mode==='test'&&!state.quiz.completedAt;
// The messages of this lesson, and those of them that belong with the next question.
const thread=()=>visibleLessonConversation(state);
const currentThread=()=>{const all=thread();return all.slice(currentFrom(all,settings.recipient));};
const connectionBlocked=()=>settings.state==='restoring'||settings.state==='disabled';
function notice(text) {
  $('notice').textContent = text;
  $('noticeBanner').hidden = !text;
}
$('dismissNotice').onclick = () => notice('');
// Both labels say the same, and only the latest save's completion changes them (save-status.mjs).
let saveStatusText=null;
function showSaveStatus(text){saveStatusText=text;$('saveStatus').textContent=text;if($('optionSaved'))$('optionSaved').textContent=text;}
const saving=saveStatus(showSaveStatus),saveNotice=saveNotices(notice,()=>$('notice').textContent);
function save(){if(!loaded)return;state.updatedAt=new Date().toISOString();const revision=saving.saving();reviewApproved=false;if(native)post({action:'save',state:packPortfolio(state),revision});else{try{localStorage.setItem('statsdirect-learning-preview',JSON.stringify(packPortfolio(state)));showSaveStatus('Saved in this browser');}catch{showSaveStatus(failedText);}}}
function activity(text){state.activities.push({at:new Date().toISOString(),text});save();}
function teachingSupport(){if(state.quiz?.mode==='learn'&&!state.quiz.completedAt)recordAssistance(state.quiz,state.quiz.questionIds[state.quiz.answers.length],'explanations');}
function welcome(){if(!state.conversation.length)transcriptEntry(state,'assistant','Welcome. We can start with a clinical, service or research question, work through an example in StatsDirect, then connect each step to R when you are ready.\n\nFirst, tell me the population and question you want to understand. Are you describing what happens, predicting an outcome, or asking whether something causes it?','Study guide');}
function practiceQuestionSet(source) {
  const quiz = state.quiz;
  if (quiz) {
    const title = quiz.course?.title ?? (quiz.questionSet === 'all' ? 'All questions' : tracks[quiz.track].title);
    return {title, count: quiz.questionIds.length};
  }
  const providerCount = coursePack?.questions?.length ?? 0;
  if (providerCount && (source === undefined || source === 'course')) {
    return {title: coursePack.title, count: providerCount};
  }
  if (source === 'all') return {title: 'All questions', count: questions.length};
  const count = questions.filter(q => q.track === state.profile || q.track === 'core').length;
  return {title: tracks[state.profile].title, count};
}
function updatePracticeCount({count} = practiceQuestionSet()) {
  $('practiceNav').querySelector('span').textContent = count;
}
function render(){
  document.body.classList.toggle('study-mode',state.view==='study');
  document.body.classList.toggle('conversation-focus',state.view==='study'&&state.conversationFocus===true);
  $('workspaceContext').hidden=state.view!=='study';
  const provider = courseLessons(coursePack);
  const lessonButton = (l, i) => `<button data-lesson="${esc(l.id)}" class="${state.view==='study'&&state.lesson===l.id?'current':''}" ${independent()||pending?'disabled':''}>${i+1}. ${esc(l.title)}</button>`;
  $('lessons').innerHTML = (provider.length ? '<p class="lesson-group">StatsDirect lessons</p>' : '') +
    lessons.map(lessonButton).join('') + (provider.length ?
    '<p class="lesson-group">Provider course</p>' + provider.map(lessonButton).join('') : '');
  $('practiceNav').classList.toggle('current',state.view==='practice');$('practiceNav').disabled=Boolean(pending);$('recordNav').classList.toggle('current',state.view==='record');
  $('sourcesNav').classList.toggle('current',state.view==='sources');$('sourcesNav').disabled=independent();
  updatePracticeCount();
  $('options').disabled=independent()||Boolean(pending);updateConnection();
  if(state.view==='options')renderOptions();else if(state.view==='sources')renderSources();else if(state.view==='practice')renderPractice();else if(state.view==='record')renderRecord();else renderStudy();
}
const bodyHTML=richText;
// Learners see reading recommendations (sources with a link) under a reply; the provenance of lesson prompts stays in the record for teachers.
const furtherReadingHTML=entry=>{const links=(entry.courseSources??[]).filter(s=>safeURL(s.url));return links.length?`<div class="small context-used">Further reading: ${links.map(s=>`<a href="${esc(safeURL(s.url))}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join('; ')}</div>`:'';};
// The composer doubles as the answer box: say so when the latest tutor or study-guide message asks a question.
const composerLabel=()=>isGemini(settings)?'Ask a complete question without confidential information':awaitingAnswer(currentThread().at(-1))?'Answer the question above, or ask your own':'Ask a question, explain your thinking, or paste a small R example';
const composerPlaceholder=()=>{if(isGemini(settings))return 'For example, when should I use a paired t test?';const last=currentThread().at(-1);if(!awaitingAnswer(last))return 'For example: why do we analyse the differences?';return optionLetters(last.text).length>=3?'For example: C, because …':'Type your answer here';};
const quickAnswersHTML=entry=>{const letters=optionLetters(entry.text);return letters.length>=3?`<div class="quick-answers" role="group" aria-label="Choose an answer">${letters.map(x=>`<button type="button" data-answer="${x}">Answer ${x}</button>`).join('')}</div>`:'';};
function renderStudy(){const l=lesson();if(ensureLessonPrompt(state,allLessons()))save();
  const key=state.id+':'+l.id,was=renderedStudy===key?conversationReading($('messages')):null,reading=asked?readingToEnd(was):was;
  asked=false;
  const previousMaterial = renderedStudy === key ? document.querySelector('.lesson-material') : null;
  renderedStudy = key;
  const materialScroll = previousMaterial?.scrollTop ?? 0;
  const detailState = Array.from(previousMaterial?.querySelectorAll('details') ?? [], detail => ({
    open: detail.open,
    scrollTop: detail.scrollTop
  }));
  $('main').innerHTML = `<section class="lesson-material" aria-label="Lesson materials"><section class="intro"><div class="eyebrow">${esc(l.topic)}</div><h1>${esc(l.title)}</h1>${l.providerCourse?`<p class="small">From ${esc(coursePack.title)}</p>`:''}</section><div class="actions">${l.operation?'<button class="primary" data-action="example">Try in StatsDirect</button>':''}${l.r?'<button data-action="r">Explore in R</button>':''}${l.help?'<button class="link-button" data-action="help">Read help ↗</button>':''}</div><details class="lesson-guide"><summary>Lesson guide and worked example</summary>${lessonGuideHTML(l,allLessons(),esc,safeURL)}</details>${courseWorkHTML(state,l)}</section>
  <section class="chat"><div class="chat-heading"><strong>Your biostatistics tutor</strong><button id="focusConversation" class="link-button">${state.conversationFocus?'Show lesson controls':'Expand conversation'}</button><span id="tutorBadge" class="badge" role="status">${esc(settings.label)}</span></div><div id="messages" class="messages" role="log" aria-label="Learning conversation"></div><div class="composer"><label for="question">${esc(composerLabel())}</label><textarea id="question" rows="2" maxlength="4000" aria-describedby="composerKeys connectionPrivacy" placeholder="${esc(composerPlaceholder())}" ${pending?'disabled':''}>${esc(state.draft)}</textarea><div class="composer-bottom"><div><small id="composerKeys">Enter sends. Shift+Enter adds a line.</small><small id="connectionPrivacy"></small></div><span class="tipped"><button id="send" class="primary" aria-describedby="sendHelp"></button><span id="sendHelp" class="tip" role="tooltip"></span></span>${pending?'<button id="stop">Stop</button>':''}</div><p class="small" id="chatStatus" role="status">${pending?'The tutor is thinking…':''}</p></div><div class="suggestions"><button data-prompt="Explain this without assuming I know any statistics.">Explain simply</button><button data-prompt="Ask me one original exam-style question on this topic, then wait for my answer.">Test my understanding</button><button data-prompt="Walk me through the bundled R example line by line, and suggest one small change I can try.">Help me learn R</button></div></section>`;
  const material = document.querySelector('.lesson-material');
  material.querySelectorAll('details').forEach((detail, index) => {
    if (!detailState[index]) return;
    detail.open = detailState[index].open;
    detail.scrollTop = detailState[index].scrollTop;
  });
  material.scrollTop = materialScroll;
  renderMessages(reading);
  if($('courseAnswer')){$('courseAnswer').oninput=()=>{state.workDrafts[l.id]=$('courseAnswer').value;save();};$('saveCourseWork').onclick=()=>{try{submitCourseWork(state,l,$('courseAnswer').value);activity('Saved practical submission: '+l.title);notice('Submission saved to My learning record.');renderStudy();}catch(e){notice(e.message);}};}
  $('focusConversation').onclick=()=>{state.conversationFocus=!state.conversationFocus;save();render();};
  renderWorkspace();
  $('question').oninput=()=>{state.draft=$('question').value;save();};
  $('question').onkeydown = event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat) send();
  };
  $('send').onclick=()=>isConnected(settings)?send():connect();
  if($('stop'))$('stop').onclick=()=>{const id=pending;post({action:'cancel',id});window.statsDirectLearn.tutorError({id,message:'Reply stopped. You can send another question.'});};
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>openActivity(b.dataset.action));
  document.querySelectorAll('[data-prompt]').forEach(button => {
    button.onclick = () => {
      const action = suggestionAction(settings);
      if (action === 'send') send(button.dataset.prompt);
      else {
        const question = $('question');
        if (!question.value.trim()) {
          question.value = state.draft = button.dataset.prompt;
          save();
        }
        if (action === 'connect') connect();
        else question.focus();
      }
    };
  });
  updateConnection();
}
// Only the conversation, so that a change of account leaves the question box and the lesson as they are.
function renderMessages(reading){
  const l=lesson(),all=thread(),from=currentFrom(all,settings.recipient),last=all.slice(from).at(-1);
  const messages=all.map(c=>{
    const guide=guidePresentation(c,l);
    const content=`<div class="message-body">${bodyHTML(c.text)}</div>${furtherReadingHTML(c)}${c.workspaceSources?.length?`<div class="small context-used">Used: ${c.workspaceSources.map(esc).join('; ')}</div>`:''}`;
    if(guide.earlier)return `<details class="earlier-guide" data-message-id="${esc(c.id)}"><summary>${esc(guide.label)}</summary>${content}</details>`;
    return `<article data-message-id="${esc(c.id)}" class="message ${c.role==='user'?'user':''}"><div class="message-label">${c.role==='user'?'YOU':esc(guide.label.toUpperCase())}${c.model?' · '+esc(c.model):''}</div>${content}${c===last&&c.role==='assistant'?quickAnswersHTML(c):''}</article>`;
  });
  if(from)messages.splice(from,0,`<p id="earlierMessages" class="earlier-messages">${esc(earlierMessages(settings))}</p>`);
  $('messages').innerHTML=messages.join('');
  document.querySelectorAll('[data-answer]').forEach(b=>{b.disabled=Boolean(pending);b.onclick=()=>{state.draft='My answer: '+b.dataset.answer+', because ';save();renderStudy();const q=$('question');q.focus();q.setSelectionRange(q.value.length,q.value.length);};});
  bindConversation();
  if(pending)renderStream(false);
  restoreConversationReading($('messages'),reading);
}
// Says what each button does now and whom a question would go to. It leaves the text of the question alone.
function updateConnection(){
  const connection=$('settings');
  connection.textContent=connectionButton(settings);connection.disabled=settings.state==='restoring';
  $('settingsHelp').textContent=connectionHelp(settings);
  const button=$('send');if(!button)return;
  const off=Boolean(pending)||connectionBlocked();
  if(off&&document.activeElement===button)$('question').focus();
  button.textContent=sendButton(settings);button.disabled=off;
  $('sendHelp').textContent=sendHelp(settings);
  $('connectionPrivacy').textContent=sharingNote(settings,workspace);
  $('tutorBadge').textContent=settings.label;
  document.querySelector('label[for=question]').textContent=composerLabel();$('question').placeholder=composerPlaceholder();
  document.querySelectorAll('[data-prompt]').forEach(prompt=>{prompt.disabled=off;});
}
function bindConversation(){const generation=bridgeGeneration,lessonID=lesson().id;bindRichText($('messages'),{
  copy:code=>{if(code.length>100_000){notice('That code block is too long for the Copy button. Select the code in the conversation and copy it instead.');return false;}if(native)post({action:'copyCode',code});else navigator.clipboard.writeText(code).catch(()=>notice('Select the code and copy it.'));},
  openR:(code,position)=>{if(native)post({action:'openRCode',generation,lessonID,...position,code});else notice(`Open ${words().app} to review and run this code in an R session.`);}
});}
function renderStream(preserve=true){
  if(!$('messages')||!pending)return;
  let article=$('streamedReply');
  const reading=preserve?conversationReading($('messages')):null;
  if(!article){article=document.createElement('article');article.id='streamedReply';article.dataset.messageId=pending;article.className='message';$('messages').append(article);}
  article.innerHTML='<div class="message-label">TUTOR · REPLYING</div><div class="message-body">'+richText(streamedText||'Thinking…')+'</div>';
  bindConversation();
  // Code in a reply that is still arriving is not copied or opened: its block may be unfinished. The hosts refuse it too.
  article.querySelectorAll('.code-block>.code-actions>button[data-code]').forEach(button=>{button.disabled=true;});
  if(preserve)restoreConversationReading($('messages'),reading);
}
function refreshEvidenceChoices(){
  const select=$('evidenceDocument');if(!select)return;
  const previous=select.value;const choices=workspace.choices.filter(d=>['report','r'].includes(d.kind));
  select.innerHTML=choices.length?choices.map(d=>`<option value="${esc(d.id)}">${esc(d.title)}</option>`).join(''):'<option value="">Open a report or R session first</option>';
  if(choices.some(d=>d.id===previous))select.value=previous;
  $('captureEvidence').disabled=!choices.length;
}
function renderWorkspace(){
  const element=$('workspaceContext');if(!element)return;
  // The same choices remain available for attaching evidence to a local learning record.
  const {locked,label,none}=tutorWorkspace(settings,workspace);
  if(locked){
    element.innerHTML=`<span>Tutor context</span><small id="workspaceLabel" role="status" title="${esc(label)}">${esc(label)}</small>`;
    return;
  }
  element.innerHTML=`<label for="workspaceChoice">Tutor context</label><div class="workspace-controls"><select id="workspaceChoice" ${pending||independent()||settings.state==='disabled'?'disabled':''}><option value="__none__">${esc(none)}</option><option value="">All open documents · focus active</option>${workspace.choices.map(d=>`<option value="${esc(d.id)}">${esc(d.title)}</option>`).join('')}</select><button id="refreshWorkspace" class="link-button" ${pending?'disabled':''}>Refresh</button></div><small id="workspaceLabel" role="status" title="${esc(label)}">${esc(label)}</small>`;
  $('workspaceChoice').value=workspace.choice;
  $('workspaceChoice').onchange=()=>post({action:'workspace',choice:$('workspaceChoice').value});
  $('refreshWorkspace').onclick=()=>post({action:'workspace'});
}
// Opens AI Options. After a failed check the host looks at the saved sign-in again first. Neither sends anything.
function connect(){
  if(settings.state==='restoring')return;
  if(native)post({action:'aiOptions',...(settings.state==='offline'?{retry:true}:{})});
  else notice(`Choose AI Options in ${words().application} to connect to your AI provider.`);
}
function openActivity(action){if(independent())return;teachingSupport();const l=lesson();activity(`${action==='r'?'Opened bundled R example':action==='help'?'Opened help':'Opened StatsDirect analysis'}: ${l.title}`);if(native)post({action,lesson:l.id});else if(action==='help')window.open('../Help/'+l.help,'_blank');else notice(`Open this learning window in ${words().application} to start the `+(action==='r'?'R session':'StatsDirect analysis')+'.');}
function send(prompt) {
  if (pending || independent() || connectionBlocked()) return;
  const text = (prompt ?? $('question')?.value ?? state.draft).trim();
  if (!text) return;
  if (!isConnected(settings)) { connect(); return; }
  const recipient = settings.recipient;
  teachingSupport();
  const current = lesson();
  const entry = transcriptEntry(state, 'user', text, 'Learner', {lessonId: current.id, lessonTitle: current.title, recipient});
  if (prompt === undefined) state.draft = '';
  pending = crypto.randomUUID();
  streamedText = '';
  asked = true;
  save();
  render();
  const context = tutorContext(settings, text, () => ({
    profile:tracks[state.profile].title,stage:stages[state.stage],practiceContext:practiceContext(state),
    learningGoals:state.learning,messages:conversationForTutor(state,recipient)
  }));
  post({action:'ask',id:pending,recipient,userMessageID:entry.id,lesson:current.id,...context});
}
function startQuiz(mode, source) {
  if (pending || (state.quiz && !state.quiz.completedAt)) return;
  const provider = source === 'course' ? {
    version: coursePack.version,
    questions: courseQuestions(coursePack),
    course: {key: courseKey(coursePack), title: coursePack.title, version: coursePack.version, provider: coursePack.provider.name}
  } : null;
  const quiz = createSession(state.profile, mode, crypto.randomUUID(), provider, source === 'all');
  if (state.quiz) state.attempts.push(state.quiz);
  state.quiz = quiz;
  feedback = null;
  state.view = 'practice';
  activity(`Started ${mode === 'test' ? 'independent' : 'supported'} practice for ${tracks[state.profile].title}`);
  render();
}
function renderPractice(){const qz=state.quiz;
  const summary = ({title, count}) => `${title} · ${count} questions.`;
  $('main').innerHTML=`<div class="eyebrow">PRACTICE WITH PURPOSE</div><h1>Put your understanding to work</h1><p class="subtle"><span id="questionSetSummary">${esc(summary(practiceQuestionSet()))}</span> These practice sets do not establish exam readiness.</p>`;
  if (!qz) {
    $('main').insertAdjacentHTML('beforeend', `<section class="card">
      <h2>Choose how to practise</h2>
      <p>Supported practice gives feedback after each answer. Independent practice pauses the tutor and withholds feedback until the end.</p>
      <label for="questionSource">Question set</label><select id="questionSource">
        ${coursePack?.questions?.length ? `<option value="course">${esc(coursePack.title)} — provider questions</option>` : ''}
        <option value="builtin">My study context</option><option value="all">All questions</option>
      </select>
      ${coursePack?.questions?.length ? '<p class="small">My study context and All questions use the built-in StatsDirect question bank.</p>' : ''}
      <div class="actions"><button class="primary" id="supported">Supported practice</button><button id="independent">Independent practice</button></div>
      <p class="small">First answers are retained. Confidence and reasoning help you reflect. They do not alter the score.</p>
    </section>`);
    const source = $('questionSource');
    $('supported').onclick = () => startQuiz('learn', source.value);
    $('independent').onclick = () => startQuiz('test', source.value);
    source.onchange = () => {
      const selected = practiceQuestionSet(source.value);
      updatePracticeCount(selected);
      $('questionSetSummary').textContent = summary(selected);
    };
    return;
  }
  if(qz.completedAt){const r=learnerResult(qz);$('main').insertAdjacentHTML('beforeend',`<section class="card"><div class="eyebrow">${qz.mode==='test'?'INDEPENDENT PRACTICE · UNSUPERVISED':'SUPPORTED PRACTICE'}</div><p class="score">${r.score}<small> / ${r.total} · provisional score</small></p><p>${r.assisted?`${r.assisted} answer(s) used recorded teaching support.`:'No in-app assistance was recorded for these answers.'}</p><p class="small">This score has not been independently verified. Prior exposure or help outside this app cannot be ruled out.</p>${qz.answers.map(a=>{const q=sessionQuestion(qz,a.questionId);return `<div class="review-line"><strong>${a.correct?'✓':'↻'} ${esc(q.topic)}</strong><p>Your answer: ${a.choice} · Key: ${q.correct} · Confidence: ${esc(a.confidence)}${a.assisted?' · Assisted':''}</p><p>${esc(q.explanation)}</p></div>`;}).join('')}<div class="actions"><button id="reviewResults" class="primary">Review my learning record</button><button id="morePractice">New practice attempt</button><button id="discussResults">Discuss with the tutor</button></div></section>`);$('reviewResults').onclick=()=>navigate('record');$('morePractice').onclick=()=>{state.attempts.push(state.quiz);state.quiz=null;save();render();};$('discussResults').onclick=()=>{state.draft=isGemini(settings)?'How can I review a statistics practice test and plan what to study next?':'Help me understand these provisional practice results and plan my next study step:\n'+qz.answers.map(a=>{const q=sessionQuestion(qz,a.questionId);return `${q.topic}: chose ${a.choice}; key ${q.correct}. ${q.explanation}`;}).join('\n');navigate('study');};return;}
  const q=sessionQuestion(qz,qz.questionIds[qz.answers.length]);
  $('main').insertAdjacentHTML('beforeend',`<section class="card"><div class="eyebrow">${qz.mode==='test'?'INDEPENDENT':'SUPPORTED'} · QUESTION ${qz.answers.length+1} OF ${qz.questionIds.length}</div>${qz.course?`<p class="small">${esc(qz.course.title)} · version ${esc(qz.course.version)}</p>`:''}<p class="question">${esc(q.stem)}</p>${learningTargetHTML(q,esc)}<form id="answerForm"><div class="options">${q.options.map(o=>`<label class="option"><input type="radio" name="answer" value="${o.id}" required><span><b>${o.id}.</b> ${esc(o.text)}</span></label>`).join('')}</div><div class="form-row"><div><label for="confidence">How confident are you?</label><select id="confidence" required><option value="">Choose confidence</option><option value="unsure">Unsure</option><option value="fairly">Fairly confident</option><option value="confident">Confident</option></select></div><div><label for="reasoning">Your reasoning (optional)</label><textarea id="reasoning" rows="2" maxlength="1500" placeholder="What led you to this answer?"></textarea></div></div><div class="actions"><button class="primary" type="submit">Submit first answer</button>${qz.mode==='learn'?'<button id="hint" type="button">Give me a hint</button><button id="teach" type="button">Explain the principle</button>':''}</div></form><div id="hintText" class="small"></div><button id="endPractice" class="link-button">End this attempt early</button></section><div id="feedback"></div>`);
  $('answerForm').onsubmit=e=>{e.preventDefault();const choice=new FormData(e.target).get('answer');const confidence=$('confidence').value;const reasoning=$('reasoning').value;try{recordAnswer(qz,q.id,choice,confidence,reasoning);activity(`Answered ${q.id}: ${choice}; confidence ${confidence}${qz.mode==='learn'?'; '+(choice===q.correct?'correct':'incorrect'):''}`);if(qz.mode==='learn'){feedback={q,choice};renderFeedback();}else render();}catch(error){notice(error.message);}};
  if($('hint'))$('hint').onclick=()=>{recordAssistance(qz,q.id,'hints');$('hintText').textContent=q.hint;activity(`Hint shown for ${q.id}`);};
  if($('teach'))$('teach').onclick=()=>{recordAssistance(qz,q.id,'explanations');$('hintText').textContent=q.lesson;activity(`Teaching principle shown for ${q.id}`);};
  $('endPractice').onclick=()=>{qz.endedAt=new Date().toISOString();state.attempts.push(qz);state.quiz=null;activity('Practice attempt ended before completion');render();};
}
function renderFeedback(){const {q,choice}=feedback;const option=q.options.find(o=>o.id===choice);$('answerForm').querySelectorAll('input,select,textarea,button').forEach(x=>x.disabled=true);$('endPractice').disabled=true;$('feedback').innerHTML=`<div class="feedback ${choice===q.correct?'':'wrong'}"><h2>${choice===q.correct?'Correct':'A useful point to revisit'}</h2><p>${esc(option.feedback)}</p>${option.feedback.trim()===q.explanation.trim()?'':`<p>${esc(q.explanation)}</p>`}<label for="answerReflection">What will you take from this? (optional reflection)</label><textarea id="answerReflection" rows="2" maxlength="1500"></textarea><button id="nextQuestion" class="primary">${state.quiz.completedAt?'See my results':'Next question'}</button></div>`;$('answerReflection').oninput=()=>{const answer=state.quiz.answers.find(a=>a.questionId===q.id);if(answer){answer.reflection=$('answerReflection').value;save();}};$('nextQuestion').onclick=()=>{feedback=null;render();};$('feedback').scrollIntoView({block:'nearest'});}
function renderRecord(){const record=reviewRecord(state),text=reviewText(record);reviewApproved=false;
  $('main').innerHTML=`<div class="eyebrow">YOUR LEARNING PORTFOLIO</div><h1>A record you can reflect on and share</h1><p class="subtle">Your answers, explanations, confidence, learning conversation and practical activities stay together. Prepare a review request when you are ready.</p><section class="card"><h2>About you and your learning</h2><div class="form-row"><div><label for="learnerName">Name for the reviewer</label><input id="learnerName" maxlength="120" value="${esc(state.identity.name)}" autocomplete="name"></div><div><label for="learnerEmail">Reply email</label><input id="learnerEmail" type="email" maxlength="180" value="${esc(state.identity.email)}" autocomplete="email"></div></div><label for="goal">Course, professional role or learning goal</label><input id="goal" maxlength="500" value="${esc(state.identity.goal)}"><label for="reflection">Reflection and next learning step</label><textarea id="reflection" rows="3" maxlength="3000" placeholder="What did you learn, and what will you practise next?">${esc(state.reflection)}</textarea><p class="small">Identity fields are kept locally and included in your review record. They are not automatically sent to the AI tutor.</p></section>${providerRecordHTML(state,workspace)}<section class="card"><h2>Review before sharing</h2><p>${record.attempts.filter(a=>a.completedAt).length} completed practice attempt(s) · ${state.conversation.length} conversation entries · ${state.activities.length} practical activities</p><p class="small">These are unsupervised learning records, not certificates. Any assessment decision or CPD recognition comes from your provider under their stated conditions.</p><details><summary>Preview the complete record to be attached</summary><pre id="recordPreview" class="record-preview">${esc(text)}</pre></details><div class="actions"><select id="recordFormat" aria-label="Export format"><option value="pdf">PDF document</option><option value="docx">Word document</option><option value="html">HTML document</option><option value="json">JSON record and diagnostics</option><option value="txt">Plain text</option></select><button id="exportRecord">Export learning record…</button></div><label for="recipient">Ask for external review</label><input id="recipient" type="email" maxlength="254" value="${esc(state.training.reviewEmail)}" list="reviewRecipients"><datalist id="reviewRecipients"><option value="support@statisticalhelp.org"><option value="chil@liverpool.ac.uk"></datalist><label id="mailConsent"><input id="consent" type="checkbox"><span>I have reviewed the record and want to include the full conversation and practice answers in an email to this recipient.</span></label><div class="actions"><button id="emailRecord" class="primary" disabled>Prepare email draft…</button></div><p class="small">Opens Mail with the record attached. You review and send the message. Your chosen tutor or training provider reviews the record. StatsDirect does not award credits or arrange a reviewer.</p></section>`;
  for(const [id,key] of [['learnerName','name'],['learnerEmail','email'],['goal','goal']])$(id).oninput=()=>{state.identity[key]=$(id).value;save();updatePreview();};
  $('reflection').oninput=()=>{state.reflection=$('reflection').value;save();updatePreview();};
  $('captureEvidence').onclick=()=>{if(native)post({action:'captureLearningEvidence',documentID:$('evidenceDocument').value});else notice(`Open ${words().app} to attach analysis evidence.`);};
  $('importProviderReview').onclick=()=>{if(native)post({action:'importProviderReview'});else notice(`Provider response import is available in ${words().app}.`);};
  $('exportRecord').onclick=exportRecord;
  $('consent').onchange=()=>{reviewApproved=$('consent').checked;$('emailRecord').disabled=!reviewApproved;};
  $('recipient').oninput=()=>{state.training.reviewEmail=$('recipient').value;save();updatePreview();reviewApproved=false;$('consent').checked=false;$('emailRecord').disabled=true;};
  $('emailRecord').onclick=()=>{if(!reviewApproved)return;if(!$('learnerEmail').checkValidity()){$('learnerEmail').reportValidity();return;}const recipient=$('recipient').value.trim();if(!validEmail(recipient)){notice('Enter a single valid assessment email address.');return;}if(native)post({action:'email',recipient,...exportPayload()});else notice(`Email drafts with attachments are available in ${words().application}. Export the record here and attach it yourself.`);};
}
function renderOptions(){
  const o=state.learning;
  const unfinishedPractice = Boolean(state.quiz && !state.quiz.completedAt);
  const profileDisabled = unfinishedPractice || Boolean(pending);
  const stageDisabled = independent() || pending;
  $('main').innerHTML=`<h1>Learning options</h1>
  <section class="card"><h2>Your experience level and goals</h2>
  <div class="form-row">
    <div><label for="optionProfile">Professional or study context</label><select id="optionProfile" ${profileDisabled?'disabled aria-describedby="profileUnavailable"':''}>${Object.entries(tracks).map(([id,t])=>`<option value="${id}" ${state.profile===id?'selected':''}>${esc(t.title)}</option>`).join('')}</select></div>
    <div><label for="optionStage">Your next step with R</label><select id="optionStage" ${stageDisabled?'disabled':''}>${Object.entries(stages).map(([id,t])=>`<option value="${id}" ${state.stage===id?'selected':''}>${esc(t)}</option>`).join('')}</select></div>
  </div>
  ${profileDisabled ? `<p class="small" id="profileUnavailable">${pending ? 'Wait for the tutor’s reply before changing your study context.' :
    'Finish or end your current practice attempt to change your study context. <button type="button" class="link-button" id="returnToPractice">Return to practice</button>'}</p>` : ''}
  <p class="small">Your study context guides the tutor and selects topics for “My study context” practice. Your R choice tells the tutor how much code to use.</p>
  <label for="statisticalSkills">Statistical skills</label><select id="statisticalSkills">${Object.entries(statisticalSkills).map(([id,title])=>`<option value="${id}" ${o.statisticalSkills===id?'selected':''}>${title}</option>`).join('')}</select>
  <label for="needs">What would you like help with?</label><textarea id="needs" rows="2" maxlength="2500" placeholder="For example, interpreting clinical trials or learning R for a research project">${esc(o.needs)}</textarea>
  <details class="option-details"><summary>More learning preferences</summary>
  <p class="small">These optional details help the tutor adapt its explanations and suggest a study plan.</p>
  <label for="qualifications">Exams or courses you are studying for</label><textarea id="qualifications" rows="2" maxlength="1200" placeholder="For example, MRCP Part 1, MRCGP AKT, DFPH/MFPH or an undergraduate module">${esc(o.qualifications)}</textarea>
  <label for="priorKnowledge">Previous experience with statistics and epidemiology</label><textarea id="priorKnowledge" rows="2" maxlength="1500">${esc(o.priorKnowledge)}</textarea>
  <label for="targetDate">Target exam or completion date</label><input id="targetDate" type="date" value="${esc(o.targetDate)}">
  <p class="small">The tutor uses this date when you ask for a study plan.</p><p class="small">Epidemiology and causal inference are included in every pathway.</p><div class="focus-grid">${[['epidemiology','Epidemiology and study design'],['causal','Causal inference and bias'],['interpretation','Interpreting results and uncertainty'],['methods','Choosing and checking statistical methods'],['r','R coding and reproducible analysis'],['communication','Explaining evidence to others']].map(([id,title])=>`<label class="option"><input type="checkbox" name="focus" value="${id}" ${o.focus.includes(id)?'checked':''} ${['epidemiology','causal'].includes(id)?'disabled':''}><span>${title}</span></label>`).join('')}</div>
  <label for="style">How would you like the tutor to help?</label><select id="style">${['Worked examples and questions','Step-by-step explanations','Exam-style questions with feedback','Discuss my reasoning','Connect StatsDirect to R'].map(t=>`<option ${o.style===t?'selected':''}>${t}</option>`).join('')}</select></details></section>
  ${trainingHTML(state,coursePack)}
  <div class="actions"><button id="applyOptions" class="primary">Return to learning</button><span id="optionSaved" class="small" role="status">${saveStatusText??'Changes are saved as you edit.'}</span></div>`;
  for(const id of ['statisticalSkills','qualifications','needs','priorKnowledge','targetDate','style'])$(id).oninput=()=>{o[id]=$(id).value;save();};
  if ($('returnToPractice')) $('returnToPractice').onclick = () => navigate('practice');
  $('optionProfile').onchange = event => {
    state.profile = event.target.value;
    activity('Learning pathway changed to ' + tracks[state.profile].title);
    updatePracticeCount();
  };
  $('optionStage').onchange = event => {
    state.stage = event.target.value;
    activity('R learning stage changed to ' + stages[state.stage]);
  };
  document.querySelectorAll('[name=focus]').forEach(el=>el.onchange=()=>{o.focus=Array.from(document.querySelectorAll('[name=focus]:checked')).map(x=>x.value);save();});
  $('exampleCourse').onclick=()=>{if(native)post({action:'exampleCourse'});else notice(`Open ${words().app} to load the example provider course.`);};
  $('importCourse').onclick=()=>{if(native)post({action:'importCoursePack'});else notice(`Course pack import is available in ${words().application}.`);};
  bindTraining(state,{save});
  $('applyOptions').onclick=()=>{activity('Updated learning options');navigate('study');};
}
function renderSources(){
  $('main').innerHTML=`<div class="eyebrow">EXAMINATION EXAMPLES</div><h1>Find sample questions and study guidance</h1><p class="subtle">Choose the published specification or sample questions for your exam and sitting. Our practice questions use original wording and fictional data; they are not endorsed by the examining bodies.</p>${examGroups.map(group=>`<details class="card"><summary>${esc(group.title)}</summary>${group.sources.map(source=>`<div class="review-line"><h2><a href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.title)} ↗</a></h2><p>${esc(source.note)}</p></div>`).join('')}</details>`).join('')}<section class="card"><h2>Practise explaining a result</h2><p>For public-health examinations, build the ability to discuss evidence with a colleague or member of the public as well as answering knowledge questions. The tutor can role-play a fictional service manager and give formative feedback.</p><button id="communication" class="primary">Prepare a conversation exercise</button></section>`;
  $('communication').onclick=()=>{state.draft=communicationPrompt;state.lesson='precision';navigate('study');};
}
function updatePreview(){$('recordPreview').textContent=reviewText(reviewRecord(state));$('consent').checked=false;$('emailRecord').disabled=true;}
function exportPayload(){const record=reviewRecord(state);return {record,text:reviewText(record),html:recordHTML(record)};}
function exportRecord(){const payload=exportPayload();if(native)post({action:'export',format:$('recordFormat')?.value??'pdf',...payload});else{const url=URL.createObjectURL(new Blob([payload.text],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download='StatsDirect-learning-record.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}
function navigate(view) {
  if (independent() && ['study', 'options', 'sources'].includes(view)) return;
  state.view = view;
  save();
  render();
  if (view === 'options') window.scrollTo(0, 0);
}
$('settings').onclick=connect;
$('options').onclick=()=>navigate('options');
$('lessons').onclick=e=>{const button=e.target.closest('[data-lesson]');if(!button||button.disabled)return;teachingSupport();state.lessonDrafts??={};state.lessonDrafts[state.lesson]=state.draft;state.lesson=button.dataset.lesson;state.draft=state.lessonDrafts[state.lesson]??'';state.view='study';ensureLessonPrompt(state,allLessons());activity('Opened lesson: '+lesson().title);render();};
$('sourcesNav').onclick=()=>navigate('sources');
$('practiceNav').onclick=()=>navigate('practice');$('recordNav').onclick=()=>navigate('record');
window.statsDirectLearn={
  hostContract:contract.hostContract,
  bridgeGeneration(value){bridgeGeneration=value;},
  restore(value){try{loaded=false;pending=null;streamedText='';renderedStudy=null;state=value?restorePortfolio(value):newPortfolio();if(!state.lesson.startsWith('course:')&&!lessons.some(l=>l.id===state.lesson))state.lesson='epidemiology';labelStudyGuides(state,lessons);if(independent())state.view='practice';welcome();render();loaded=true;save();}catch(error){this.loadError(error.message);}},
  loadError(message){loaded=false;document.body.classList.remove('study-mode');$('workspaceContext').hidden=true;$('main').innerHTML='<h1>The learning record needs attention</h1><p id="loadError"></p>';$('loadError').textContent=message;notice('The existing record has not been overwritten.');},
  settings(value){
    const earlier=settings;settings=value;hostClass();
    // Account events must not replace a textarea or a partly answered practice form.
    if($('messages')&&(earlier.recipient!==value.recipient||earlierMessages(earlier)!==earlierMessages(value)))renderMessages(conversationReading($('messages')));
    updateConnection();
    renderWorkspace();
    if(value.state==='signingIn')signingIn=true;
    else if(signingIn&&value.state!=='restoring'){
      signingIn=false;
      notice(isConnected(value)?`Connected to ${providerName(value)}. Send your question when you are ready.`:value.label);
    }
  },
  recordSharingConsent(value){
    if(!loaded)throw Error('The learning record is not ready. No document context was shared.');
    state.sharingConsents.push(value);save();return {state:packPortfolio(state)};
  },
  workspace(value){
    workspace=value;renderWorkspace();refreshEvidenceChoices();
    if(isGemini(settings)&&$('connectionPrivacy'))$('connectionPrivacy').textContent=sharingNote(settings,workspace);
  },
  partial(value){if(value.id!==pending)return;streamedText=value.text;if(!streamTimer)streamTimer=setTimeout(()=>{streamTimer=null;renderStream();},80);},
  resumeReply(event){if(!loaded||!event?.value?.id)return;pending=event.value.id;streamedText=event.partial??'';if(event.action==='reply')this.reply(event.value);else if(event.action==='tutorError')this.tutorError(event.value);else render();},
  diagnostics(value){state.diagnostics=value;save();},
  toolActivity(value){if(value.id===pending&&$('chatStatus'))$('chatStatus').textContent=value.text;},
  saved(value){if(saving.saved(value,words().computer))saveNotice.saved();},
  saveFailed(value){if(saving.failed(value))saveNotice.failed(value.message);},
  notice,
  reply(value){if(value.id!==pending)return;pending=null;state.conversation=state.conversation.filter(c=>c.id!==value.id);if(value.workspaceSources?.length)activity('Tutor used: '+value.workspaceSources.join('; '));transcriptEntry(state,'assistant',value.text,'StatsDirect AI tutor',{id:value.id,lessonId:lesson().id,lessonTitle:lesson().title,model:value.model,responseID:value.responseID,promptVersion:value.promptVersion,diagnostics:value.diagnostics??[],learningOptions:structuredClone(state.learning),rExperience:state.stage,courseSources:value.courseSources??[],workspaceSources:value.workspaceSources??[],recipient:value.recipient});save();render();},
  tutorError(value){
    if(value.id&&value.id!==pending)return;
    // The question box is closed while a reply is pending, so the last question is the one that stopped.
    // A reply that stopped inside a code block has the block closed first, so that the notice is not shown as code.
    const id=pending,question=state.conversation.findLast(c=>c.role==='user');pending=null;
    if(streamedText&&id){state.conversation=state.conversation.filter(c=>c.id!==id);transcriptEntry(state,'assistant',streamedText+closingFence(streamedText)+'\n\n[Reply stopped before completion.]','StatsDirect AI tutor',{id,lessonId:lesson().id,lessonTitle:lesson().title,recipient:question?.recipient});}
    if(id&&question&&(value.reason==='recipientChanged'||isGemini(settings))){
      // Account changes and interrupted Gemini questions return to the composer for review.
      state.draft=state.draft.trim()?question.text+'\n\n'+state.draft:question.text;
      if(value.sent===false)state.conversation=state.conversation.filter(c=>c!==question);
    }
    streamedText='';state.diagnostics={...state.diagnostics,requestID:value.id,lastError:'Tutor reply stopped or failed',events:value.diagnostics??[]};save();notice(value.message);render();
  },
  exportRecord,
  coursePack(value){coursePack=value;adoptCourse(state,value);if(loaded){if(!allLessons().some(l=>l.id===state.lesson))state.lesson='epidemiology';save();render();}},
  providerReview(value){try{addProviderReview(state,value);activity('Imported provider assessment response (not authenticated)');render();}catch(e){notice(e.message);}},
  evidence(value){state.evidence.push(value);activity('Attached analysis evidence: '+value.title);renderRecord();},
  showOptions(){if(loaded)navigate('options');}
};
// Escape puts a button's note away until the pointer or the keyboard comes back to the button.
document.addEventListener('keydown',event=>{if(event.key==='Escape')document.body.classList.add('tips-away');});
for(const type of ['pointerover','focusin'])document.addEventListener(type,event=>{if(!event.target.closest?.('.tipped'))document.body.classList.remove('tips-away');});
hostClass();
if(native)post({action:'ready',hostContract:contract.hostContract});else{try{const stored=localStorage.getItem('statsdirect-learning-preview');window.statsDirectLearn.restore(stored?JSON.parse(stored):null);}catch(error){window.statsDirectLearn.loadError(error.message);}notice(`Browser preview. Use ${words().app} to connect to your AI provider, run analyses and R sessions, and draft emails.`);}
