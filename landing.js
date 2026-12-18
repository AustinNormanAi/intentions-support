'use strict';
const find = s => document.querySelector(s);
const each = (s, action) => document.querySelectorAll(s).forEach(action);
const video = find('video');
const modal = find('#film');
find('.watch').onclick = () => {
  modal.showModal();
  video.play().catch(()=>{}); // The native controls remain available if autoplay is disabled.
};
find('#close').onclick = () => modal.close();
modal.addEventListener('close', () => video.pause());
modal.onclick = event => { if (event.target===modal) modal.close(); };
each('[data-habit]', button => button.onclick = () => {
  each('[data-habit]', el => el.setAttribute('aria-pressed', String(el===button)));
  find('.habit strong').textContent = button.dataset.habit;
});
const captions = {
  1:'A first walk starts the Health branch.',
  7:'Seven days of walks grow more leaves.',
  30:'The first blossom opens after 30 days of practice.'
};
let hasChosen = false;
function showDay(day) {
  each('[data-day]', b=>b.setAttribute('aria-pressed',String(b.dataset.day===day)));
  each('[data-stage]', img=>img.classList.toggle('on',img.dataset.stage===day));
  find('#dayText').textContent=captions[day];
}
each('[data-day]', b=>b.onclick=()=>{hasChosen=true;showDay(b.dataset.day);});
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const once = new IntersectionObserver(([entry])=>{
    if (!entry.isIntersecting) return;
    once.disconnect();
    for (const [delay,day] of [[1800,'7'],[3800,'30']]) {
      setTimeout(()=>{if (!hasChosen && !document.hidden) showDay(day);},delay);
    }
  },{threshold:.55});
  once.observe(find('.stages'));
}
for (let i=0;i<44;i++){
  const dot=document.createElement('i');
  const size=1+(i%4)*.82;
  Object.assign(dot.style,{width:size+'px',height:size+'px',left:((i*128.964)%111-5)+'%',top:((i*56.478)%95+2)+'%',opacity:.16+.44*(1+Math.sin(i*38))*.5});
  find('.art').append(dot);
}
