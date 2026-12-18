'use strict';
const api = 'https://intentions-ideas.pitswarm-relay.workers.dev/v1';
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const tokenName = 'intentions.idea-board.v1';
const label = {open:'Open', building:'Building', big:'Longer project', shipped:'Shipped', declined:'Not planned'};
const filters = {top:['open','big'],progress:['building','big'],done:['shipped','declined']};
let data = {ideas:[],mine:[],week:''}, active = 'top', busy = false, connected = false;

// Reading never requires storage. Generate a board-only credential on the first write.
function credential(create) {
  try {
    const current = localStorage.getItem(tokenName);
    if (/^[a-f0-9]{64}$/.test(current)) return current;
    if (create) {
      const value = Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2,'0')).join('');
      localStorage.setItem(tokenName, value);
      return value;
    }
  } catch {
    if (create) throw Error('Allow website storage to save your vote or idea in this browser.');
  }
  return null;
}

async function request(path, method='GET', body) {
  const token = credential(method === 'POST');
  const headers = token ? {Authorization:'Bearer ' + token} : {};
  if (body) headers['Content-Type']='application/json';
  const stop = new AbortController(), timer = setTimeout(()=>stop.abort(), 12000);
  try {
    const response = await fetch(api + path, {method, headers, credentials:'omit', signal:stop.signal,
      cache:'no-store', referrerPolicy:'no-referrer', body:body ? JSON.stringify(body) : undefined});
    const json = await response.json();
    if (!response.ok) throw Object.assign(Error(json.message || 'Try refreshing the board.'), {expected:true});
    return json;
  } catch (e) {
    if (e.expected) throw e;
    throw Error(method==='GET' ? 'Couldn’t load the board. Check your connection and tap Refresh.'
      : 'Couldn’t confirm the change. Refresh the board before trying again.');
  } finally { clearTimeout(timer); }
}
function node(tag, text, cls) {
  const el=document.createElement(tag);
  if (text) el.textContent=text;
  if (cls) el.className=cls;
  return el;
}
function show(target, message='', error=false) {
  const el=$(target);
  el.textContent=message;
  el.classList.toggle('error',error);
}
function lock(value) {
  busy=value;
  for (const el of all('#reload,.vote:not(.closed),#pitch button,#forget,.withdraw')) el.disabled=value;
  $('#idea').readOnly=value;
}
async function run(target, action) {
  if (busy) return;
  lock(true);
  show(target);
  try { await action(); }
  catch(e) { show(target,e.message,true); }
  finally { lock(false); }
}
function voteLabel(button, idea) {
  button.replaceChildren(node('strong',String(idea.score)),node('span',active==='done'?'Remove':idea.voted?'Voted':'Vote'));
  button.setAttribute('aria-pressed',String(idea.voted));
  button.setAttribute('aria-label',(idea.voted?'Remove vote for ':'Vote for ') + idea.text + ' ' + idea.score + (idea.score===1?' vote':' votes'));
}
function renderList() {
  const list = $('#rows');
  list.replaceChildren();
  $('#how').hidden = active==='done' || !connected;
  const ideas = data.ideas.filter(i=>filters[active].includes(i.status)).sort((a,b)=>b.score-a.score);
  if (!ideas.length && connected) list.append(node('p',({
    top:'No open ideas right now. Suggest a change below.',
    progress:'The next weekly pick will appear here. Vote for a favorite under Top ideas.',
    done:'Shipped changes and decisions will appear here with a note from the team.'
  })[active],'empty'));
  for (const idea of ideas) {
    const row=node('article'), detail=node('div');
    detail.append(node('small',(idea.source==='team'?'Team idea':'Community idea') + (idea.status==='open'?'':' · '+label[idea.status])));
    detail.append(node('h3',idea.text));
    if (idea.reply) detail.append(node('p',idea.reply,'reply'));
    row.append(detail);
    if (active==='done' && !idea.voted) {
      row.append(node('span',idea.score + (idea.score===1?' vote':' votes'),'total'));
    } else {
      const button=node('button','','vote');
      voteLabel(button,idea);
      button.disabled=busy;
      button.onclick=()=>run('#notice',async()=>{
        const result=await request('/vote','POST',{id:idea.id,voted:!idea.voted});
        Object.assign(idea,{voted:result.voted,score:result.score});
        // Keep rows stationary under a finger. Refresh or change tabs to re-rank.
        if (active==='done') renderList();
        else voteLabel(button,idea);
        show('#notice',idea.voted?'Vote saved. Tap Voted to undo.':'Vote removed.');
      });
      row.append(button);
    }
    list.append(row);
  }
}
function renderMine() {
  $('#pending').hidden=!data.mine.length;
  const rows=$('#pending div');
  rows.replaceChildren();
  for(const idea of data.mine) {
    const row=node('article');
    const button=node('button','Withdraw','quiet withdraw');
    button.onclick=()=>run('#receipt',async()=>{
      await request('/ideas/'+encodeURIComponent(idea.id),'DELETE');
      data.mine=data.mine.filter(i=>i.id!==idea.id);
      renderMine();
      show('#receipt','Suggestion withdrawn.');
    });
    row.append(node('p',idea.text),button);
    rows.append(row);
  }
}
async function refresh() {
  show('#notice','Loading ideas…');
  const result=await request('/board');
  if (!Array.isArray(result.ideas)||!Array.isArray(result.mine)) throw Error('Try refreshing the board.');
  data=result;
  connected=true;
  $('#week').hidden=!data.week;
  $('#week p').textContent=data.week;
  show('#notice');
  renderList();
  renderMine();
}
$('#reload').onclick=()=>run('#notice',refresh);
for (const b of all('[data-filter]')) b.onclick=()=>{
  active=b.dataset.filter;
  all('[data-filter]').forEach(other=>other.setAttribute('aria-pressed',String(b===other)));
  if (connected && !$('#notice').classList.contains('error')) show('#notice');
  renderList();
};
$('#jump').onclick=event=>{
  event.preventDefault();
  $('#idea').focus({preventScroll:true});
  $('#submit').scrollIntoView({block:'center'});
};
const input=$('#idea');
input.oninput=()=>{ $('#count').textContent=input.value.length+' / 200'; };
$('#pitch').onsubmit=event=>{
  event.preventDefault();
  run('#receipt',async()=>{
    const text=input.value.trim().replace(/\s+/g,' ');
    if (Array.from(text).length<8) throw Error('Use at least 8 characters to describe the change.');
    if (/@|\bhttps?:\/\/|\bwww\./i.test(text)) throw Error('Remove contact information and links before sending.');
    const mine=await request('/ideas','POST',{text});
    data.mine.unshift(mine);
    input.value='';
    input.oninput();
    renderMine();
    show('#receipt','Sent for private review. You can withdraw it below.');
  });
};
$('#forget').onclick=()=>{
  if (!credential(false)) return show('#deleteStatus','There’s no saved board key in this browser.');
  $('#confirm').showModal();
};
$('#cancel').onclick=()=>$('#confirm').close();
$('#erase').onclick=()=>{
  $('#confirm').close();
  run('#deleteStatus',async()=>{
    await request('/me','DELETE');
    localStorage.removeItem(tokenName);
    data.mine=[];
    for(const i of data.ideas) if(i.voted){i.voted=false;i.score=Math.max(0,i.score-1);}
    renderMine();
    renderList();
    show('#receipt');
    show('#notice');
    show('#deleteStatus','Votes and pending ideas deleted for this browser.');
  });
};
window.addEventListener('pageshow',e=>{if(e.persisted)run('#notice',refresh)});
window.addEventListener('storage',e=>{if (e.key===tokenName)run('#notice',refresh)});
run('#notice',refresh);

function openPrivacyControls() {
  if (location.hash==='#manage') $('#manage').open=true;
}
window.addEventListener('hashchange',openPrivacyControls);
openPrivacyControls();
