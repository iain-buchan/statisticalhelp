// The connection to the AI provider as the page shows it, and the part of a conversation that goes with a question
// (HOST-CONTRACT.md, Connection). The host sends the state, the provider and the account with the settings callback.
// The account's name is for the screen: the page never saves, exports or sends it. The recipient is a key that says
// nothing about who the person is. Each message keeps the recipient it was written for.

export const disconnected={state:'signedOut',provider:{id:'chatgpt',name:'ChatGPT'},account:null,recipient:null,label:'Not connected'};

// A question can be sent only while the host names a recipient.
export const isConnected=settings=>settings.state==='connected'&&typeof settings.recipient==='string'&&settings.recipient!=='';

export const providerName=settings=>settings.provider?.name||disconnected.provider.name;
const accountName=({account})=>account?.display?account.display+(account.workspace?` (${account.workspace})`:''):'';
const noDetails='Account details unavailable.';

const buttons={
  signedOut:()=>'Use my AI…',
  setup:p=>`Set up ${p}…`,
  restoring:p=>`Connecting to ${p}…`,
  signingIn:p=>`Finish ${p} sign-in…`,
  offline:()=>'Retry',
  disabled:()=>'AI restricted by policy'
};
const help={
  signedOut:()=>'Choose an AI provider and sign in. Your draft is kept.',
  setup:p=>`StatsDirect needs to install the ${p} component before it can check your saved sign-in. Your draft is kept.`,
  restoring:p=>`Checking your saved ${p} sign-in. Your draft is kept.`,
  signingIn:p=>`Finish signing in to ${p} in your browser. Your draft is kept and is not sent.`,
  offline:p=>`StatsDirect could not reach ${p} to check your sign-in. Your draft is kept. Choose Retry.`,
  disabled:()=>'Online AI is disabled by your organisation. Local analysis, R, lessons and help remain available.'
};
const words=(table,settings)=>(table[settings.state]??table.signedOut)(providerName(settings));

// The button beside the question box sends only when connected. Otherwise it says what to do first.
export const sendButton=settings=>settings.state==='connected'?'Send':words(buttons,settings);
export const connectionButton=settings=>settings.state==='connected'?providerName(settings):words(buttons,settings);
const withAccount=(start,settings)=>{const name=accountName(settings);return name?`${start} as ${name}.`:`${start}. ${noDetails}`;};
export const sendHelp=settings=>settings.state==='connected'?withAccount(`Send to ${providerName(settings)}`,settings):words(help,settings);
export const connectionHelp=settings=>settings.state==='connected'?withAccount(`Connected to ${providerName(settings)}`,settings):words(help,settings);
// What the page says beside the question box: what is shared with whom, or how to connect.
export const sharingNote=settings=>settings.state==='connected'
  ?settings.sharingRestriction?.trim()||`Sending shares learning context and up to 40 recent messages with ${providerName(settings)}. Use Tutor context to choose which open StatsDirect documents to share. Earlier shared content can remain in the conversation. Do not include person identifiers.`
  :words(help,settings);

// StatsDirect's own study-guide text belongs to nobody. Every other message belongs to the recipient saved with it.
const bundled=entry=>entry.role==='assistant'&&entry.source==='Study guide';
// Where the messages that may go with a question begin: after the last one that belongs to another account, or to nobody
// because an earlier version saved it. While nobody is connected, the account of the latest message stands in.
export function currentFrom(entries,recipient){
  const account=recipient||entries.findLast(entry=>!bundled(entry))?.recipient;
  return entries.findLastIndex(entry=>!bundled(entry)&&(!account||entry.recipient!==account))+1;
}
// The line drawn there. It is written from the account connected now and is never saved.
export function earlierMessages(settings){
  const name=isConnected(settings)?accountName(settings):'';
  return `Messages above stay on this computer. They are not sent to ${providerName(settings)}${name?' as '+name:''}.`;
}
