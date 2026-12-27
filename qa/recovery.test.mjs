// Offline regression tests against the project source. No project or account access.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const main = readFileSync('src/main.js', 'utf8');
const chrome = readFileSync('src/components/chrome.js', 'utf8');
function block(text, start, end) {
  const a = text.indexOf(start);
  const b = text.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'Source moved. Review the fixture boundary for ' + start);
  return text.slice(a, b);
}
const code = [
  block(main, 'let authEpoch =', 'function persistPendingOp'),
  block(main, 'function render() {', 'function applyPlace'),
  block(main, 'function showAuthInline', 'function openIcsModal'),
  block(chrome, 'function renderModal()', "  if (state.modal === 'available')") + '}',
  block(main, 'async function init()', '\ninit();'),
  '({init,render,submitRecovery})'
].join('\n');

const one = {user:{id:'one',email:'qa+one@example.invalid'}};
const two = {user:{id:'two',email:'qa+two@example.invalid'}};
function fixture({session=null, hash='', early=false, slow=false}={}) {
  const noop=()=>{}, empty=()=>'', state={authTab:'login',view:'home'};
  const listeners=[], elements={}, messages=[];
  const emit=async (event, value)=>{for (const cb of [...listeners]) await cb(event,value)};
  let resume;
  const gate = slow ? new Promise(resolve=>{resume=resolve}) : Promise.resolve();
  let html='', updates=0;
  elements['slot-overlay']={set innerHTML(value){
    html=value;
    elements['auth-form']=value.includes('id="auth-form"') ? {} : null;
  }};
  for(const id of ['slot-header','slot-body','slot-bottom-nav']) elements[id]={};
  const auth={
    onAuthStateChange(cb){listeners.push(cb)},
    async getSession(){
      if(early) await emit('PASSWORD_RECOVERY',one);
      return {data:{session}};
    },
    async getUser(){return {data:{user:one.user}}},
    async updateUser(){updates++;return {data:{user:one.user}}}
  };
  const ctx={
    state, supabase:{auth},URLSearchParams,
    window:{location:{hash,search:''},addEventListener:noop},
    document:{addEventListener:noop,getElementById:id=>elements[id] || null},
    fetch:async()=>({json:async()=>[]}), fetchOfficialUpdates:async()=>{await gate;return {events:[]}},
    fetchListingStatus:async()=>({}), isStaleAuth:()=>false,
    readRouteFromUrl:noop,clearNavTab:noop,createEmptyProfileDraft:()=>({}),
    loadGuestCalendarState:noop,hydrateMember:noop,loadAuthenticatedViews:noop,
    mountShell:noop,renderHeader:empty,renderBody:empty,renderHome:empty,renderFooter:empty,
    renderBanner:empty,renderBottomNav:empty,renderDrawer:empty,renderMemberApp:empty,
    bindEvents:noop,syncActiveChipScroll:noop,requestAnimationFrame:noop,
    showToast:m=>messages.push(m),escapeHtml:v=>String(v).replaceAll('<','&lt;')
  };
  const api=vm.runInNewContext(code,ctx,{timeout:1000});
  return {...api,auth,emit,state,messages,resume,updates:()=>updates,html:()=>html,form:()=>elements['auth-form']};
}
test('cold start with slow listings opens the editor before data arrives and preserves the input',async()=>{
  const f=fixture({early:true,slow:true,session:one});
  const pending=f.init();
  await Promise.resolve();
  assert.match(f.html(), /Set a new password/);
  const form=f.form();
  f.resume();await pending;await f.emit('INITIAL_SESSION',one);
  assert.equal(f.form(),form);assert.match(f.html(),/qa\+one@example.invalid/);
});
test('ordinary signed-in startup never shows recovery',async()=>{
  const f=fixture({session:one});await f.init();await f.emit('INITIAL_SESSION',one);
  assert.equal(f.state.user.id,'one');assert.doesNotMatch(f.html(),/new password/);
});
test('URL type alone cannot authorize an update even with an existing session',async()=>{
  const f=fixture({session:two,hash:'#type=recovery'});await f.init();
  await f.submitRecovery('fixture',f.form());assert.equal(f.updates(),0);
  assert.doesNotMatch(f.html(),/Set a new password/);
});
test('invalid sign-in link offers retry instead of a silent home screen',async()=>{
  const f=fixture({hash:'#error=access_denied&error_code=otp_expired'});await f.init();
  await f.emit('INITIAL_SESSION',null);assert.match(f.html(),/could not be used/);
  assert.match(f.html(),/Send reset email/);
});
test('late recovery selects the linked account over an earlier session',async()=>{
  const f=fixture({session:two});await f.init();await f.emit('PASSWORD_RECOVERY',one);
  assert.match(f.html(),/qa\+one@example.invalid/);
  assert.doesNotMatch(f.html(),/qa\+two@example.invalid/);
});
test('session mismatch fails closed and does not update a different account',async()=>{
  const f=fixture({early:true});await f.init();f.auth.getUser=async()=>({data:two});
  await f.submitRecovery('fixture',f.form());assert.equal(f.updates(),0);
  assert.match(f.html(),/session changed or expired/);
});
test('sign-out during verification cancels the update',async()=>{
  const f=fixture({early:true});await f.init();
  f.auth.getUser=async()=>{await f.emit('SIGNED_OUT',null);return {data:one}};
  await f.submitRecovery('fixture',f.form());assert.equal(f.updates(),0);
  assert.doesNotMatch(f.html(),/qa\+one/);
});
test('switching recovery accounts replaces the form and rejects stale submit',async()=>{
  const f=fixture({early:true});await f.init();const prior=f.form();
  await f.emit('PASSWORD_RECOVERY',two);
  assert.notEqual(f.form(),prior);assert.match(f.html(),/qa\+two/);
  await f.submitRecovery('fixture',prior);assert.equal(f.updates(),0);
});
test('closing the editor invalidates its submit path',async()=>{
  const f=fixture({early:true});await f.init();const prior=f.form();
  f.state.modal=null;f.render();await f.submitRecovery('fixture',prior);
  assert.equal(f.updates(),0);assert.equal(f.state.authTab,'login');
});
test('update failure stays in the editor and shows an inline error',async()=>{
  const f=fixture({early:true});await f.init();f.auth.updateUser=async()=>({error:{message:'Rejected'}});
  await f.submitRecovery('fixture',f.form());assert.equal(f.state.authError,'Rejected');
  assert.match(f.html(),/Set a new password/);assert.equal(f.messages.length,0);
});
test('successful update closes the editor and cannot be replayed from the old form',async()=>{
  const f=fixture({early:true});await f.init();const form=f.form();
  await f.submitRecovery('fixture',form);await f.submitRecovery('fixture',form);
  assert.equal(f.updates(),1);assert.deepEqual(f.messages,['Password updated.']);
  assert.doesNotMatch(f.html(),/Set a new password/);
});
test('an expired link with an existing sign-in never targets the existing account',async()=>{
  const f=fixture({session:two,hash:'#error_code=otp_expired'});await f.init();
  await f.emit('INITIAL_SESSION',two);
  assert.match(f.html(),/Send reset email/);
  assert.doesNotMatch(f.html(),/Set a new password/);
  await f.submitRecovery('fixture',f.form());assert.equal(f.updates(),0);
});
