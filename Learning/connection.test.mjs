import test from 'node:test';
import assert from 'node:assert/strict';
import {newPortfolio,transcriptEntry,packPortfolio,restorePortfolio,reviewRecord,reviewText} from './portfolio.mjs';
import {conversationForTutor} from './lesson-context.mjs';
import {disconnected,isConnected,sendButton,connectionButton,sendHelp,connectionHelp,sharingNote,currentFrom,earlierMessages,isGemini,suggestionAction,tutorContext,tutorWorkspace} from './connection.mjs';
const provider={id:'chatgpt',name:'ChatGPT'},at=(state,more={})=>({state,provider,account:null,recipient:null,label:'',...more});
const person=at('connected',{account:{display:'researcher@example.org',workspace:null},recipient:'account-a'});
const atWork=at('connected',{account:{display:'researcher@example.org',workspace:'University of X'},recipient:'account-b'});
const unnamed=at('connected',{recipient:'once-1'});

test('each state names its button and says what to do, with the draft kept',()=>{
  const words={
    signedOut:['Use my AI…','Choose an AI provider and sign in. Your draft is kept.'],
    setup:['Set up ChatGPT…','StatsDirect needs to install the ChatGPT component before it can check your saved sign-in. Your draft is kept.'],
    restoring:['Connecting to ChatGPT…','Checking your saved ChatGPT sign-in. Your draft is kept.'],
    signingIn:['Finish ChatGPT sign-in…','Finish signing in to ChatGPT in your browser. Your draft is kept and is not sent.'],
    offline:['Retry','StatsDirect could not reach ChatGPT to check your sign-in. Your draft is kept. Choose Retry.'],
    disabled:['AI restricted by policy','Online AI is disabled by your organisation. Local analysis, R, lessons and help remain available.']
  };
  for(const [state,[button,help]] of Object.entries(words)){
    const settings=at(state);
    assert.deepEqual([sendButton(settings),connectionButton(settings),sendHelp(settings),connectionHelp(settings),sharingNote(settings)],[button,button,help,help,help],state);
    assert.equal(isConnected(settings),false,state);
  }
  assert.equal(sendButton(disconnected),'Use my AI…');
  assert.equal(sendButton(at('later-state')),'Use my AI…','a state this page does not know offers AI Options');
});
test('a connected page says who receives a question',()=>{
  assert.deepEqual([sendButton(person),connectionButton(person)],['Send','ChatGPT']);
  assert.equal(sendHelp(person),'Send to ChatGPT as researcher@example.org.');
  assert.equal(connectionHelp(person),'Connected to ChatGPT as researcher@example.org.');
  assert.equal(sendHelp(atWork),'Send to ChatGPT as researcher@example.org (University of X).');
  assert.equal(connectionHelp(atWork),'Connected to ChatGPT as researcher@example.org (University of X).');
  for(const settings of [unnamed,{...unnamed,account:{display:null,workspace:null}},{...unnamed,account:{display:'',workspace:'University of X'}}]){
    assert.equal(sendHelp(settings),'Send to ChatGPT. Account details unavailable.');
    assert.equal(connectionHelp(settings),'Connected to ChatGPT. Account details unavailable.');
  }
  assert.match(sharingNote(person),/^Sending shares learning context and up to 40 recent messages with ChatGPT\. /);
  assert.doesNotMatch(sharingNote(person),/researcher/);
  assert.equal(isConnected(person),true);
  for(const recipient of [null,undefined,'',5])assert.equal(isConnected({...person,recipient}),false,'no question goes out without a recipient');
});
test('the host can replace the sharing description for a restricted connection',()=>{
  const sharingRestriction='Only the current question and built-in guidance are sent.';
  assert.equal(sharingNote({...atWork,sharingRestriction}),sharingRestriction);
  // Hosts without the option (including Mac) still get the ordinary description, even after a restriction.
  assert.equal(sharingNote(atWork),sharingNote(person));
  assert.match(sharingNote(atWork),/up to 40 recent messages/);
  assert.equal(sharingNote({...atWork,sharingRestriction:'  '}),sharingNote(atWork));
  assert.equal(sharingNote(at('disabled',{sharingRestriction})),sharingNote(at('disabled')));
  assert.equal(sharingNote(at('offline',{sharingRestriction})),sharingNote(at('offline')));
});
test('Claude speaks of an API key and Microsoft Copilot of a work or school account',()=>{
  const claude={id:'claude',name:'Claude'},copilot={id:'microsoftcopilot',name:'Microsoft Copilot'};
  const key='Set up your Claude API key in AI Options. Your draft is kept.';
  for(const [state,text] of Object.entries({signedOut:key,setup:key,restoring:'Checking your saved Claude API key. Your draft is kept.',offline:'StatsDirect could not reach Claude to check your API key. Your draft is kept. Choose Retry.'})){
    const settings=at(state,{provider:claude});
    assert.deepEqual([sendHelp(settings),connectionHelp(settings),sharingNote(settings)],[text,text,text],state);
  }
  assert.equal(sendHelp(at('later-state',{provider:claude})),key);
  assert.equal(sendHelp({...unnamed,provider:claude}),'Send to Claude using the saved API key.');
  assert.equal(connectionHelp({...unnamed,provider:claude}),'Connected to Claude using the saved API key.');
  const work='Sign in with your Microsoft 365 work or school account. Your draft is kept.';
  for(const providerManaged of [false,true])assert.equal(sendHelp(at('signedOut',{provider:copilot,providerManaged})),work);
  assert.equal(sendHelp(at('restoring',{provider:copilot})),'Checking your saved Microsoft Copilot sign-in. Your draft is kept.');
  assert.equal(sendHelp(at('disabled',{provider:claude})),sendHelp(at('disabled')));
});
test('where the organisation fixes the provider the page does not offer a choice of one',()=>{
  assert.equal(sendHelp(at('signedOut',{providerManaged:true})),'Sign in to use AI. Your draft is kept.');
  assert.equal(sendHelp(at('signedOut',{providerManaged:false})),sendHelp(at('signedOut')));
});
test('Gemini drafts suggestions and explains how to approve document sharing',()=>{
  const provider={id:'gemini',name:'Google Gemini'};
  const settings={...unnamed,provider};
  assert.equal(isGemini(settings),true);
  assert.equal(suggestionAction(settings),'draft');
  assert.equal(connectionButton(settings),'Google Gemini');
  assert.equal(sendHelp(settings),'Send to Google Gemini. Account details unavailable.');
  for(const sharingRestriction of [undefined,'','  ']){
    const description=sharingNote({...settings,sharingRestriction});
    assert.match(description,/confirm sharing/);
    assert.match(description,/the selected block of cells, or the whole worksheet in view when no block is selected/);
    assert.match(description,/at most 4,000 cells in up to 32 columns/);
    assert.match(description,/Earlier messages, lessons and learning settings stay here/);
    assert.doesNotMatch(description,/recent messages/);
  }
  assert.equal(sharingNote({...settings,sharingRestriction:'Question only.'}),'Question only.');
  for(const state of ['signedOut','restoring','signingIn','offline','disabled']){
    const next=at(state,{provider});
    assert.notEqual(suggestionAction(next),'send');
    assert.equal(sharingNote(next),sendHelp(next));
  }
});
test('Gemini displays the local document chooser only when policy permits it',()=>{
  const settings={...unnamed,provider:{id:'gemini',name:'Google Gemini'}};
  const workspace={choice:'__none__',label:'Lessons only',choices:[{id:'report',kind:'report',title:'PRIVATE_REPORT'}]};
  assert.deepEqual(tutorWorkspace(settings,workspace),{none:'Question only · no documents',label:'Open documents are not shared'});
  const selected={...workspace,choice:'report',label:'Selected context: PRIVATE_REPORT'};
  assert.equal(tutorWorkspace(settings,selected).label,selected.label);
  const restricted={...settings,sharingRestriction:'Question only.'};
  assert.deepEqual(tutorWorkspace(restricted,selected),{locked:true,label:'Question only.'});
  assert.equal(suggestionAction(restricted),'draft');
  const locked={...workspace,guidanceOnly:true,label:'Question only.'};
  assert.deepEqual(tutorWorkspace(settings,locked),{locked:true,label:'Question only.'});
  assert.match(sharingNote(settings,locked),/only your current question/);
  assert.deepEqual(tutorWorkspace({...settings,state:'disabled',label:'Disabled'},selected),{locked:true,label:'Disabled'});
  assert.equal(locked.choices[0].title,'PRIVATE_REPORT','local evidence remains available');
  assert.deepEqual(tutorWorkspace(person,workspace),{none:'Lessons only · no documents',label:workspace.label});
});
test('the Gemini ask has no lesson prefix, learning metadata or previous turn',()=>{
  const text='When should I use a paired test?';
  const settings={...person,provider:{id:'gemini',name:'Google Gemini'}};
  const context=tutorContext(settings,text,()=>assert.fail('Gemini must not collect ordinary learning context'));
  assert.deepEqual(context,{profile:'',stage:'',practiceContext:'',learningGoals:{},messages:[{role:'user',text}]});
  const ordinary={profile:'PRIVATE_PROFILE',stage:'PRIVATE_LEVEL',practiceContext:'PRIVATE_RESULT',learningGoals:{style:'PRIVATE_GOAL'},messages:[{role:'user',text:'PRIVATE_TURN'}]};
  for(const id of ['chatgpt','microsoftcopilot','claude']){
    const connected={...person,provider:{id}};
    assert.equal(isGemini(connected),false);
    assert.equal(suggestionAction(connected),'send');
    assert.equal(suggestionAction({...connected,recipient:null}),'connect');
    assert.equal(tutorContext(connected,text,()=>ordinary),ordinary);
  }
});
test('another provider is named in every sentence',()=>{
  const other={...person,provider:{id:'example',name:'Example AI'}};
  for(const text of [sendHelp(other),connectionHelp(other),sharingNote(other),earlierMessages(other),sendButton({...other,state:'restoring'}),sendHelp({...other,state:'offline'})]){
    assert.match(text,/Example AI/);assert.doesNotMatch(text,/ChatGPT/);
  }
});

const lessonId='epidemiology',lessonTitle='Epidemiological foundations';
function conversation(...entries){
  const state=newPortfolio();
  for(const [who,text,recipient] of entries){
    if(who==='guide')transcriptEntry(state,'assistant',text,'Study guide',{lessonId,lessonTitle,lessonPrompt:true});
    else transcriptEntry(state,who==='learner'?'user':'assistant',text,who==='learner'?'Learner':'StatsDirect AI tutor',{lessonId,lessonTitle,...(recipient?{recipient}:{})});
  }
  return state;
}
const sentTo=(state,recipient)=>conversationForTutor(state,recipient).map(message=>message.text.split('\n').at(-1));
test('a question carries only what was said with the same account since the last change of account',()=>{
  const state=conversation(['guide','GUIDE'],['learner','OLD QUESTION'],['tutor','OLD REPLY'],
    ['learner','A1','account-a'],['tutor','A2','account-a'],['learner','B1','account-b'],['tutor','B2','account-b'],['learner','A3','account-a']);
  assert.deepEqual(sentTo(state,'account-a'),['A3'],'nor does an earlier turn of the same account come back');
  assert.deepEqual(sentTo(state,'account-b'),[]);
  assert.deepEqual(sentTo(state,'account-c'),[]);
  assert.equal(currentFrom(state.conversation,'account-a'),7);
  assert.equal(currentFrom(state.conversation,'account-b'),8);
  assert.equal(currentFrom(state.conversation,null),7,'while nobody is connected the line stays where the last account began');
  assert.deepEqual(conversationForTutor(state,null),[]);assert.deepEqual(conversationForTutor(state),[]);
  const text=JSON.stringify(conversationForTutor(state,'account-a'));
  assert.doesNotMatch(text,/account-|recipient/,'the key itself is not sent');
});
test('messages saved by an earlier version stay on this computer and the study guide is nobody\'s message',()=>{
  const old=conversation(['guide','GUIDE'],['learner','OLD QUESTION'],['tutor','OLD REPLY'],['guide','NEW GUIDE']);
  assert.deepEqual(sentTo(old,'account-a'),['NEW GUIDE']);
  assert.equal(currentFrom(old.conversation,null),3);
  const fresh=conversation(['guide','GUIDE'],['learner','A1','account-a'],['guide','NEW GUIDE'],['tutor','A2','account-a']);
  assert.equal(currentFrom(fresh.conversation,'account-a'),0);assert.equal(currentFrom(fresh.conversation,null),0);
  assert.deepEqual(sentTo(fresh,'account-a'),['GUIDE','A1','NEW GUIDE','A2']);
  assert.equal(currentFrom([],'account-a'),0);
  // A learner who types the guide's words has still written a message of their own.
  const typed=newPortfolio();transcriptEntry(typed,'user','GUIDE','Study guide',{lessonId});
  assert.equal(currentFrom(typed.conversation,'account-a'),1);
});
test('no more than 40 recent messages go with a question',()=>{
  const state=conversation(...Array.from({length:60},(_,i)=>[i%2?'tutor':'learner','M'+i,'account-a']));
  const sent=sentTo(state,'account-a');assert.equal(sent.length,40);assert.equal(sent.at(-1),'M59');
});
test('the line in a conversation is worded for the account connected now',()=>{
  assert.equal(earlierMessages(person),'Messages above stay on this computer. They are not sent to ChatGPT as researcher@example.org.');
  assert.equal(earlierMessages(atWork),'Messages above stay on this computer. They are not sent to ChatGPT as researcher@example.org (University of X).');
  for(const settings of [unnamed,at('signedOut'),{...person,state:'restoring',recipient:null}])
    assert.equal(earlierMessages(settings),'Messages above stay on this computer. They are not sent to ChatGPT.');
});
test('the record keeps each message\'s account key and no export carries it',()=>{
  const state=conversation(['learner','A1','account-a'],['tutor','A2','account-a']);
  const restored=restorePortfolio(JSON.parse(JSON.stringify(packPortfolio(state))));
  assert.deepEqual(restored.conversation.map(entry=>entry.recipient),['account-a','account-a']);
  const record=reviewRecord(restored);
  assert.deepEqual(record.conversation.map(entry=>entry.text),['A1','A2']);
  assert.doesNotMatch(JSON.stringify(record)+reviewText(record),/account-a|recipient/);
  assert.equal(restored.conversation[0].recipient,'account-a','the export leaves the record as it was');
});
