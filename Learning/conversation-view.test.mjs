import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationReading,restoreConversationReading,readingToEnd} from './conversation-view.mjs';

// A conversation box as the page's code sees it: a height, the height of its text, and a view that cannot pass the end.
// The rendered page is tested by each host; these are the rules.
function conversation({height=200,text=1000,observer=true,anchoring=true}={}){
  let top=0,scroll=null,resize=null,observers=0;
  const selection={isCollapsed:true,anchorNode:null,anchorOffset:0,focusNode:null,focusOffset:0};
  class Observer{constructor(callback){this.callback=callback;}observe(){resize=this.callback;observers++;}disconnect(){if(resize===this.callback)resize=null;observers--;}}
  const box={
    clientHeight:height,scrollHeight:text,scrollLeft:0,
    get scrollTop(){return top;},set scrollTop(value){top=Math.max(0,Math.min(value,this.scrollHeight-this.clientHeight));},
    addEventListener(type,listener){if(type==='scroll')scroll=listener;},
    ownerDocument:{defaultView:{getSelection:()=>selection,...(observer?{ResizeObserver:Observer}:{})}},
    ...(anchoring?{style:{}}:{}),
    // What the tests do to it.
    selection,gap(){return this.scrollHeight-this.clientHeight-top;},
    reader(value){this.scrollTop=value;scroll?.();},          // the reader scrolls: the view moves and the event follows
    event(){scroll?.();},                                       // a scroll event that arrives late
    resized(){resize?.();},observers:()=>observers,
    // The page writes new text: it reads the view, changes the text and puts the view back.
    render(grow=0,change=reading=>reading){const reading=change(conversationReading(this));this.scrollHeight+=grow;restoreConversationReading(this,reading);return reading;}
  };
  return box;
}

test('a conversation opens at its end and follows text that grows', () => {
  const box=conversation();
  restoreConversationReading(box,null);
  assert.equal(box.gap(),0);
  assert.equal(box.style.overflowAnchor,'none');
  for(let i=0;i<5;i++){assert.equal(box.render(400).follow,true);assert.equal(box.gap(),0);}
});
test('within 80 px of the end is at the end, and 80 px is not', () => {
  const near=conversation();restoreConversationReading(near,null);
  near.reader(near.scrollTop-79);assert.equal(near.render(300).follow,true);assert.equal(near.gap(),0);
  const away=conversation();restoreConversationReading(away,null);
  away.reader(away.scrollTop-80);const top=away.scrollTop;
  assert.equal(away.render(300).follow,false);assert.equal(away.scrollTop,top);assert.equal(away.style.overflowAnchor,'');
});
test('a reader who stays put is followed, however far the text grew below', () => {
  const box=conversation();restoreConversationReading(box,null);
  box.scrollHeight+=500;                                         // text arrived without the view being moved
  assert.equal(box.gap(),500);
  assert.equal(box.render(100).follow,true);assert.equal(box.gap(),0);
  box.event();                                                   // the page's own scroll is announced afterwards
  box.scrollHeight+=500;assert.equal(box.render().follow,true);assert.equal(box.gap(),0);
});
test('a box that changes size keeps a followed view at the end', () => {
  const box=conversation({height:240});restoreConversationReading(box,null);
  box.clientHeight=130;assert.equal(box.gap(),0+110);            // the status under the conversation grew
  box.resized();assert.equal(box.gap(),0);
  box.scrollHeight+=300;box.resized();assert.equal(box.gap(),0); // narrower: the lines wrapped again
  box.clientHeight=400;box.scrollTop=box.scrollTop;box.resized();assert.equal(box.gap(),0);
  box.scrollHeight+=300;assert.equal(box.render().follow,true);
});
test('a reader who moves away is left there, and coming back to the end starts following again', () => {
  const box=conversation();restoreConversationReading(box,null);box.render(600);
  box.reader(300);
  assert.equal(box.style.overflowAnchor,'');
  for(let i=0;i<3;i++){assert.equal(box.render(400).follow,false);assert.equal(box.scrollTop,300);}
  box.clientHeight=120;box.resized();assert.equal(box.scrollTop,300);
  box.reader(box.scrollHeight);                                  // back to the end
  assert.equal(box.style.overflowAnchor,'none');
  box.clientHeight=90;box.resized();assert.equal(box.gap(),0);
  assert.equal(box.render(400).follow,true);assert.equal(box.gap(),0);
});
test('selected text is never scrolled away', () => {
  const box=conversation();restoreConversationReading(box,null);
  box.selection.isCollapsed=false;const top=box.scrollTop;
  assert.equal(box.render(400).follow,false);assert.equal(box.scrollTop,top);
  box.clientHeight=120;box.resized();assert.equal(box.scrollTop,top);
  box.event();assert.equal(box.render(400).follow,false);
  box.selection.isCollapsed=true;box.reader(box.scrollHeight);
  assert.equal(box.render(400).follow,true);assert.equal(box.gap(),0);
});
test('a question the reader sent brings the conversation to its end', () => {
  const box=conversation();restoreConversationReading(box,null);box.render(900);
  box.reader(200);assert.equal(box.render(100).follow,false);
  const reading=box.render(150,readingToEnd);
  assert.equal(reading.follow,true);assert.equal(reading.top,200);assert.equal(box.gap(),0);
  box.clientHeight=130;box.resized();assert.equal(box.gap(),0);  // the box shrank when the status appeared
  box.scrollHeight+=330;assert.equal(box.render().follow,true);assert.equal(box.gap(),0);
  assert.equal(readingToEnd(null),null);
});
test('a view found at the end later than the page put it there is followed from where it was found', () => {
  const box=conversation();restoreConversationReading(box,null);
  box.scrollHeight+=30;box.scrollTop+=12;box.event();            // layout finished late: 18 px from the end
  box.scrollHeight+=400;                                         // more text, nobody scrolled
  assert.equal(box.render().follow,true);assert.equal(box.gap(),0);
});
test('following needs neither a size observer nor scroll anchoring to be there', () => {
  const box=conversation({observer:false,anchoring:false});
  restoreConversationReading(box,null);assert.equal(box.gap(),0);
  box.scrollHeight+=500;assert.equal(box.render(100).follow,true);assert.equal(box.gap(),0);
  box.reader(100);assert.equal(box.render(100).follow,false);assert.equal(box.scrollTop,100);
});
test('a conversation drawn again in a new box carries on as the old one was', () => {
  const old=conversation();restoreConversationReading(old,null);old.scrollHeight+=500;
  const followed=conversationReading(old),next=conversation({text:1700});
  assert.equal(followed.follow,true);
  restoreConversationReading(next,followed);
  assert.equal(next.gap(),0);assert.equal(old.observers(),0);assert.equal(next.observers(),1);
  old.clientHeight=50;old.resized();old.event();                 // the old box no longer counts
  next.scrollHeight+=500;assert.equal(next.render().follow,true);assert.equal(next.gap(),0);
  next.reader(100);
  const left=conversationReading(next),third=conversation({text:2600});
  restoreConversationReading(third,left);
  assert.equal(third.scrollTop,100);assert.equal(third.render(300).follow,false);
});
