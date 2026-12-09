export const studios = {
  mast:{title:'MAST',place:'Tool workshop',actor:'M4ST',action:'Connect the host',result:'Host configured',detail:'Share tools and skills across coding hosts. M4ST seats the connector and brings the tool rack online.',repo:'MAST',clips:[['Host setup','mast.mp4']],sample:['Select a host','Prepare its MCP configuration','Inspect the exposed tool list']},
  m4stclaw:{title:'M4STCLAW',place:'Memory archive',actor:'OpenClaw',action:'Recover the dispatch',result:'Context restored',detail:'OpenClaw retrieves the project context, then passes the dispatch to the coding and review crew.',repo:'M4STCLAW',clips:[['Agent mesh','mesh-demo.webm']],sample:['Receive the brief','Retrieve related memory','Pass the draft to review']},
  router:{title:'mast-llm-router',place:'Model switchboard',actor:'Codex',action:'Reroute a request',result:'Fallback delivered',detail:'Follow the request as the primary provider rate-limits it. The crew opens a fallback lane and stores the result.',repo:'mast-llm-router',clips:[['Routing trace','router-demo.webm']],sample:['Check response cache','Observe a simulated HTTP 429','Use fallback and cache the response']},
  kairocut:{title:'KairoCut',place:'Screening room',actor:'Claude Code',action:'Run the edit',result:'Preview rendered',detail:'Claude Code lines up the cut on the editing desk. Watch actual KairoCut clips on the theater screen.',repo:'kairocut',clips:[['Orbit','orbit.mp4'],['Lyric','lyric.mp4'],['Beat','beat.mp4']],sample:['Choose a source clip','Align trim and caption cues','Review the rendered cut']},
  oracle:{title:'M4ST Oracle 24/7',place:'Night operations',actor:'Jarvis',action:'Deliver the receipt',result:'Receipt filed',detail:'Follow a sample job through the night shift. Jarvis claims the dispatch and records its receipt. The room runs a local simulation.',clips:[],sample:['Queue the dispatch','Claim a worker slot','File the receipt']}
};
const dlg=document.createElement('dialog');
dlg.className='atelier-journal';dlg.setAttribute('aria-labelledby','jtitle');document.body.append(dlg);
let opener,active;
const publicWork=fetch('./assets/public-work.json').then(r=>r.ok?r.json():{}).catch(()=>({}));
const btn=(txt,attr='')=>'<button type="button" '+attr+'>'+txt+'</button>';
export function openJournal(slug='index',invoker=document.activeElement){
  if(!dlg.open)opener=invoker;
  const p=Object.hasOwn(studios,slug)?studios[slug]:null;
  active=p?slug:'index';
  let content;
  if(p){
    const clips=p.clips.map(([label,file],i)=>btn(label,'data-clip="'+file+'" aria-pressed="'+(i===0)+'"')).join('');
    const demo=p.clips.length?'<h3>Recorded demonstration</h3><video controls playsinline preload="metadata" src="./assets/proof/'+p.clips[0][1]+'" aria-label="'+p.title+' demonstration"></video>'+(p.clips.length>1?'<div class="jchoices">'+clips+'</div>':''):'';
    const repo='https://github.com/m4stanuj'+(p.repo?'/'+p.repo:'');
    content='<p class="jlead">'+p.detail+'</p>'+demo+'<h3>Sample workflow</h3><small>Local simulation</small><ol>'+p.sample.map(s=>'<li>'+s+'</li>').join('')+'</ol><div class="jchoices">'+btn('Visit this studio →','data-visit')+'<a target="_blank" rel="noreferrer" href="'+repo+'">'+(p.repo?'Project source':'Builder profile')+' ↗</a></div>'+btn('← Project index','data-slug="index"');
  }else{
    content='<div class="jlist">'+Object.entries(studios).map(([k,s])=>btn('<strong>'+s.title+'</strong><span>'+s.place+' &nbsp; ↗</span>','data-slug="'+k+'"')).join('')+'</div>';
  }
  let receipts=[];
  try{receipts=JSON.parse(localStorage.getItem('atelier.receipts.v1')||'[]').filter(k=>Object.hasOwn(studios,k))}catch{}
  if(!p&&receipts.length)content+='<h3>Dispatch 402</h3><small>Receipts from your local walkthrough</small><ol>'+receipts.map(k=>'<li>'+studios[k].title+' · '+studios[k].result+'</li>').join('')+'</ol>';
  if(!p)content+='<p>'+btn('Replay the arrival','data-flight')+'</p>';
  if(p&&receipts.includes(slug))content+='<p class="receipt">✓ Dispatch 402 · '+p.result+'</p>'+btn('Replay this task','data-replay');
  dlg.innerHTML='<div class="jhead"><div><small>'+(p?p.place:'Mast Anuj · Architect & Developer')+'</small><h2 id="jtitle">'+(p?p.title:'Project index')+'</h2></div>'+btn('Close ×','data-close')+'</div><div class="jbody">'+content+'</div>';
  if(p?.repo){
    const entry=document.createElement('section');
    dlg.querySelector('.jlead').after(entry);
    publicWork.then(records=>{
      const record=records[slug];
      if(!record||!entry.isConnected)return;
      const heading=document.createElement('h3'),link=document.createElement('a'),caption=document.createElement('p');
      heading.textContent='From the repository';caption.textContent=record.title;
      link.href=record.url;link.target='_blank';link.rel='noreferrer';link.textContent=record.date.slice(0,10)+' · '+record.sha.slice(0,7)+' ↗';
      entry.append(heading,caption,link);
    });
  }
  if(!dlg.open)dlg.showModal();dlg.scrollTop=0;dlg.querySelector('[data-close]').focus();
}
export function closeJournal(){if(dlg.open){dlg.querySelector('video')?.pause();dlg.close();if(opener?.isConnected)opener.focus();}}
dlg.addEventListener('cancel',e=>{e.preventDefault();closeJournal()});
dlg.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(e.target===dlg||b?.hasAttribute('data-close'))return closeJournal();
  if(b?.dataset.slug)return openJournal(b.dataset.slug);
  if(b?.hasAttribute('data-visit')){closeJournal();window.dispatchEvent(new CustomEvent('visit-studio',{detail:active}));return}
  if(b?.hasAttribute('data-flight')){closeJournal();window.dispatchEvent(new Event('replay-flight'));return}
  if(b?.hasAttribute('data-replay')){closeJournal();window.dispatchEvent(new CustomEvent('replay-studio',{detail:active}));return}
  if(b?.dataset.clip){dlg.querySelector('video').src='./assets/proof/'+b.dataset.clip;for(const el of dlg.querySelectorAll('[data-clip]'))el.setAttribute('aria-pressed',String(el===b));}
});
