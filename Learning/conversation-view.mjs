// Store DOM selection endpoints independently: Range alone loses backwards selection.
// Stable message IDs survive streaming, completion and full conversation re-renders.
function endpoint(container,node,offset){
  const element=node?.nodeType===1?node:node?.parentElement;
  const body=element?.closest('.message-body'),message=body?.closest('[data-message-id]');
  if(!body||!message||!container.contains(message))return null;
  const range=container.ownerDocument.createRange();
  range.selectNodeContents(body);range.setEnd(node,offset);
  // The end of a preceding node and start of the next have the same text
  // offset, but WebKit can copy an extra paragraph break for the former.
  // Retain which side of the boundary the learner actually selected.
  const end=node.nodeType===3?node.length:node.childNodes.length;
  return {id:message.dataset.messageId,offset:range.toString().length,backward:offset===end};
}
function resolve(container,point){
  if(!point)return null;
  const message=Array.from(container.querySelectorAll('[data-message-id]')).find(x=>x.dataset.messageId===point.id);
  const body=message?.querySelector('.message-body');if(!body)return null;
  const walker=container.ownerDocument.createTreeWalker(body,4); // SHOW_TEXT; offsets are DOM UTF-16 offsets.
  let remaining=point.offset,last=null,node;
  while((node=walker.nextNode())){
    if(remaining<node.length||(remaining===node.length&&point.backward))return [node,remaining];
    remaining-=node.length;last=node;
  }
  return last?[last,last.length]:[body,0];
}
// Following a reply. A view that the page put at the end of its conversation, or that the reader brought there, is
// followed, and `place` is where it then stood. The reader ends it by moving the view away from the end and starts it
// again by coming back. Positions decide, never the order of events: the scroll event for a change the page made itself
// arrives later, and a WebKit view can finish its layout after the page has returned.
const END=80;
let box=null,place=null,sizes=null;
const gap=container=>container.scrollHeight-container.clientHeight-container.scrollTop;
const unselected=container=>{const selection=container.ownerDocument.defaultView.getSelection();return !selection||selection.isCollapsed;};
// At the end, or still where following left the view: text that grew below it, or a box that became smaller, did not move the reader.
const follows=container=>unselected(container)&&(gap(container)<END||(container===box&&place!==null&&Math.abs(container.scrollTop-place)<1));
// While a view is followed the browser leaves it where it is. Scroll anchoring would move it when the lines above wrap
// again, as though the reader had scrolled away. A browser that does not know the property ignores it, and the rule
// above holds without it.
function keep(container,following){
  place=following?container.scrollTop:null;
  if(container.style)container.style.overflowAnchor=following?'none':'';
}
function watch(container){
  if(container===box)return;
  sizes?.disconnect();box=container;place=null;
  container.addEventListener?.('scroll',()=>{
    if(container!==box)return;
    if(gap(container)<END){if(unselected(container))keep(container,true);}
    else if(place!==null&&Math.abs(container.scrollTop-place)>=1)keep(container,false);
  },{passive:true});
  // The box changes size with no new text: the status under it grows, or the window does. No animation frame is asked
  // for, because a view that is not showing may never be given one.
  const Observer=container.ownerDocument.defaultView.ResizeObserver;
  sizes=Observer?new Observer(()=>{if(container===box&&follows(container)){container.scrollTop=container.scrollHeight;keep(container,true);}}):null;
  sizes?.observe(container);
}
export function conversationReading(container){
  if(!container)return null;
  const selection=container.ownerDocument.defaultView.getSelection();
  return {top:container.scrollTop,left:container.scrollLeft,follow:follows(container),
    anchor:endpoint(container,selection?.anchorNode,selection?.anchorOffset),
    focus:endpoint(container,selection?.focusNode,selection?.focusOffset)};
}
// A question the reader has sent brings the conversation to its end, wherever the view was.
export const readingToEnd=reading=>reading&&{...reading,follow:true};
export function restoreConversationReading(container,reading){
  if(!container)return;
  watch(container);
  if(reading){
    const anchor=resolve(container,reading.anchor),focus=resolve(container,reading.focus);
    if(anchor&&focus){
      const selection=container.ownerDocument.defaultView.getSelection();
      selection.setBaseAndExtent(...anchor,...focus);
    }
    container.scrollLeft=reading.left;
    container.scrollTop=reading.follow?container.scrollHeight:reading.top;
  }else container.scrollTop=container.scrollHeight; // First display or explicit conversation switch.
  keep(container,!reading||reading.follow);
}
