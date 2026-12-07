/**
 * Privacy mode: blurs customer details in the admin so staff can record or share their screen.
 *
 * Two layers work together:
 * - Anything marked `data-private` (customer names, notes, documents) is blurred by CSS.
 * - A scanner marks any text that looks like an email address, a phone number or a naira amount,
 *   so details nobody remembered to mark are still covered.
 *
 * It only hides what's on screen: the data still reaches the browser.
 */
export const PRIVACY_KEY = "reenite.privacy";
export const PRIVACY_AMOUNTS_KEY = "reenite.privacy.amounts";
export const PRIVACY_EVENT = "reenite:privacy";

/**
 * Runs in <head> before the page paints, so a refresh while recording never flashes real details.
 * A MutationObserver's callback runs before the browser paints the change it reports, so text
 * that streams in, or that React renders later, is marked before it's ever shown.
 */
export const PRIVACY_SCRIPT = `(function(){
var KEY=${JSON.stringify(PRIVACY_KEY)},AMOUNTS=${JSON.stringify(PRIVACY_AMOUNTS_KEY)},EVENT=${JSON.stringify(PRIVACY_EVENT)};
var root=document.documentElement,observer=null;
var contact=[/[^\\s@<>()"',;:]+@[^\\s@<>()"',;:]+\\.[a-z]{2,}/i,/(?:\\+?234|\\b0)[\\s-]?[789][01](?:[\\s-]?\\d){8}(?!\\d)/,/\\+\\d{1,3}(?:[\\s-]?\\d){7,12}(?!\\d)/];
var money=/(?:\\u20a6|\\bNGN)\\s?-?\\d/;
var skip={SCRIPT:1,STYLE:1,NOSCRIPT:1,TITLE:1,TEMPLATE:1,HTML:1,BODY:1,MAIN:1};
function read(key){try{return localStorage.getItem(key)}catch(e){return null}}
function kindOf(el){
  var text="";
  for(var n=el.firstChild;n;n=n.nextSibling){if(n.nodeType===3){text+=n.nodeValue}}
  if(!text){return null}
  for(var i=0;i<contact.length;i++){if(contact[i].test(text)){return ""}}
  return money.test(text)?"amount":null;
}
function evaluate(el){
  if(!el||el.nodeType!==1||skip[el.tagName]){return}
  var auto=el.hasAttribute("data-private-auto");
  if(el.hasAttribute("data-private")&&!auto){return}
  if(el.closest("[data-private-skip]")){return}
  var kind=kindOf(el);
  if(kind!==null){
    if(el.getAttribute("data-private")!==kind){el.setAttribute("data-private",kind)}
    if(!auto){el.setAttribute("data-private-auto","")}
  }else if(auto){el.removeAttribute("data-private");el.removeAttribute("data-private-auto")}
}
function walk(node){
  if(node.nodeType===3){evaluate(node.parentElement);return}
  if(node.nodeType!==1){return}
  var seen=[],walker=document.createTreeWalker(node,4),text;
  while((text=walker.nextNode())){var parent=text.parentElement;if(parent&&seen.indexOf(parent)<0){seen.push(parent);evaluate(parent)}}
}
function onMutations(records){
  for(var i=0;i<records.length;i++){
    var record=records[i];
    if(record.type==="characterData"){evaluate(record.target.parentElement)}
    else{for(var j=0;j<record.addedNodes.length;j++){walk(record.addedNodes[j])}
      if(record.removedNodes.length&&record.target.nodeType===1){evaluate(record.target)}}
  }
}
function sync(){
  var on=read(KEY)==="1";
  if(on&&location.pathname.indexOf("/admin")===0){root.setAttribute("data-privacy","on")}else{root.removeAttribute("data-privacy")}
  if(read(AMOUNTS)==="show"){root.setAttribute("data-privacy-amounts","show")}else{root.removeAttribute("data-privacy-amounts")}
  if(on&&!observer){
    observer=new MutationObserver(onMutations);
    observer.observe(root,{childList:true,subtree:true,characterData:true});
    if(document.body){walk(document.body)}
  }else if(!on&&observer){observer.disconnect();observer=null}
}
sync();
window.addEventListener(EVENT,sync);
window.addEventListener("storage",sync);
})()`;
