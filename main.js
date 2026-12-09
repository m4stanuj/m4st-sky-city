import * as T from 'three';
import {buildWorld} from './world.js';
import {buildActors} from './actors.js';
import {buildInterior} from './interiors.js';
import {buildSound} from './sound.js';
import {studios,openJournal} from './journal.js';
import {stations,drawChart} from './chart.js';
import {addDestinations,buildSignalLines} from './fixtures.js';
import {paintSky} from './sky.js';
import {getPoster,pullFrame} from './poster.js';

const $=s=>document.querySelector(s),stage=$('#stage'),action=$('#action'),travel=$('#travel'),sound=buildSound();
const clamp=T.MathUtils.clamp, mix=T.MathUtils.lerp;
const ids=Object.keys(studios), keys=new Set(), pref=matchMedia('(prefers-reduced-motion:reduce)');
const introMarkup=$('h1').innerHTML, introCopy=$('#introtext').textContent;
const storage={read(k){try{return localStorage.getItem(k)}catch{return null}},write(k,v){try{localStorage.setItem(k,v)}catch{}}};
let completed=new Set();try{completed=new Set(JSON.parse(storage.read('atelier.receipts.v1')||'[]').filter(x=>ids.includes(x)))}catch{}
let muted=storage.read('atelier.mute')==='true', paused=pref.matches;
let phase='flight',flight=0,flightGoal=0,autoFly=false,room=null,interior=null,route=[],job=null,atDoor=null;
let guideX=.8,guideZ=7,yaw=0,pitch=0,elapsed=0,walking=0,previous=0,captionUntil=0,uiStamp='',mapAt=0;
let doorMotion=null;
const ray=new T.Raycaster(), mouse=new T.Vector2();
function syncDesk(){
  const cinema=room==='kairocut', blocked=!!job?.blocked, print=room==='oracle'&&getPoster();
  $('#desk').hidden=!(cinema||blocked||print);
  $('#filmtools').hidden=!cinema;
  $('#dispatchtools').hidden=!blocked;
  $('#print').hidden=!print;
  if(print)$('#print').href=print.image;
}
$('#film').onchange=e=>{interior?.scene.userData.selectFilm?.(e.target.value);$('#scrub').value=0;$('#scrub').disabled=true;$('#capture').disabled=true};
$('#scrub').oninput=e=>{
  const v=interior?.scene.userData.projector;
  if(v?.readyState>=1){v.dataset.held='yes';v.pause();v.currentTime=Math.min(Number(e.target.value),v.duration-.035)}
};
$('#capture').onclick=()=>{
  const v=interior?.scene.userData.projector;
  if(!v||!pullFrame(v,$('#film').value)){say('Wait for this frame to load.');return}
  completed.add('kairocut');storage.write('atelier.receipts.v1',JSON.stringify([...completed]));
  sound.cue('done');say('Poster hung in the courtyard. Jarvis has a copy in Night operations.',6);
  delete v.dataset.held;if(!paused)v.play().catch(()=>{});sync();
};
$('#retry').onclick=()=>{if(job?.blocked){job.retries++;$('#fault').textContent='429 again · attempt '+(1+job.retries);sound.cue('relay');say('Codex · Primary is still busy. The lower lane is free.')}};
$('#bypass').onclick=()=>{if(job?.blocked){job.blocked=false;job.repaired=true;job.p=.635;sound.cue('door');syncDesk();safeFocus()}};
const player=new T.Vector3(0,2.05,9),camera=new T.PerspectiveCamera(57,1,.09,240);
let renderer,world,actors,scene,screenOn,updateLines;
const flightPath=new T.CatmullRomCurve3([new T.Vector3(5.5,9.7,45),new T.Vector3(3.8,6,33),new T.Vector3(.7,3.45,23),new T.Vector3(0,2.5,16.6),player.clone()]);
const lookPath=new T.CatmullRomCurve3([new T.Vector3(-.6,4.4,2),new T.Vector3(-.5,3.7,0),new T.Vector3(0,2.6,-3),new T.Vector3(0,2.15,-8),new T.Vector3(0,2.05,-11)]);
function say(text,seconds=3){$('#play-caption').textContent=text;captionUntil=performance.now()+seconds*1000}
function safeFocus(){stage.focus({preventScroll:true})}
function noticeSound(){sound.setMuted(muted);$('#sound').textContent=muted?'Sound off ♩':'Sound on ♫';$('#sound').setAttribute('aria-pressed',String(muted));$('#sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound')}
noticeSound();
document.addEventListener('pointerdown',()=>sound.unlock(),{once:true});document.addEventListener('keydown',()=>sound.unlock(),{once:true});
$('#sound').onclick=()=>{muted=!muted;storage.write('atelier.mute',String(muted));sound.unlock();noticeSound()};
$('#projects').onclick=e=>openJournal('index',e.currentTarget);$('#fallbackIndex').onclick=e=>openJournal('index',e.currentTarget);
function pauseUI(){$('#motion').textContent=paused?'▷':'Ⅱ';$('#motion').setAttribute('aria-pressed',String(paused));$('#motion').setAttribute('aria-label',paused?'Resume scene motion':'Pause scene motion');actors?.setReducedMotion(paused)}
$('#motion').onclick=()=>{paused=!paused;pauseUI()};pref.addEventListener('change',()=>{paused=pref.matches;pauseUI()});pauseUI();
function land(){flight=flightGoal=1;autoFly=false;phase='walk';room=null;route=[];player.set(0,2.05,9);guideX=1.25;guideZ=4.7;actors.update(elapsed,0,guideX,guideZ,-1,0);yaw=0;pitch=-.08;sound.zone('plaza');sound.cue('door');say(getPoster()?'M4ST · Your screening poster is up.':'M4ST · Tonight’s screening needs a poster. Come pick a frame.',4);sync()}
function restart(){closeInterior();room=null;phase='flight';flight=flightGoal=0;autoFly=false;route=[];job=null;atDoor=null;guideX=.8;guideZ=7;sound.zone('gate');say('');sync()}
window.addEventListener('replay-flight',()=>{if(renderer){restart();safeFocus()}});
function closeInterior(){if(interior){interior.dispose();interior=null}}
function passDoor(swap,reverse=false){
  if(doorMotion)return;
  if(paused){swap();return}
  const veil=document.createElement('div');veil.className='door-veil';stage.append(veil);
  doorMotion={swap,veil,t:0,swapped:false,reverse};
  keys.clear();route=[];sound.cue('door');
}
function advanceDoor(dt){
  if(!doorMotion)return 0;
  const door=doorMotion;door.t=Math.min(1,door.t+dt/.78);
  door.veil.style.opacity=String(Math.sin(Math.PI*door.t)**2);
  if(door.t>=.5&&!door.swapped){door.swapped=true;door.swap()}
  if(door.t===1){door.veil.remove();doorMotion=null;return 0}
  return Math.sin(Math.PI*door.t)*.48*(door.reverse?1:-1);
}
function enterStudio(id){
  if(!ids.includes(id)||!renderer)return;
  job=null;closeInterior();route=[];phase='walk';autoFly=false;room=id;atDoor=null;keys.clear();yaw=pitch=0;
  if(id==='mast'){player.set(-.45,1.72,-7.15);pitch=-.11;guideX=.5;guideZ=-10.7}else{interior=buildInterior(id);player.set(0,1.85,4.5)}
  if(id==='router')interior.scene.userData.repaired=completed.has('router');
  if(id==='kairocut'){$('#film').value='Orbit';$('#scrub').value=0}
  sound.zone(id==='mast'?'bench':id);sound.cue('door');say(studios[id].actor+' · '+studios[id].place,2);safeFocus();sync();
}
function exitStudio(){
  if(!room)return;
  const old=room;job=null;closeInterior();room=null;atDoor=null;route=[];
  if(old==='mast'){player.set(0,1.95,-7.6);yaw=0;route=[[0,-3.5],[0,1.8]]}
  else{const where=stations[old];player.set(where.x,2.05,where.z+1.75);yaw=0}
  guideX=player.x+.75;guideZ=player.z-1;sound.zone('plaza');sound.cue('door');say('Back to the courtyard');sync();
}
function visit(id){if(!renderer)return;safeFocus();if(phase==='flight'){land()}if(room===id)return;if(room)exitStudio();route=[];
  if(id==='mast')route=[[0,Math.max(-4,player.z)],[0,-8.15]];
  else{const dest=stations[id];if(player.z< -3)route.push([0,-3]);route.push([0,dest.z+1.6],[dest.x,dest.z+1.45]);}
  route.destination=id;say('Walking to '+studios[id].place.toLowerCase());
}
window.addEventListener('visit-studio',e=>{if(!renderer){openJournal(e.detail);return}visit(e.detail)});
window.addEventListener('replay-studio',e=>{
  if(!renderer)return openJournal(e.detail);
  completed.delete(e.detail);storage.write('atelier.receipts.v1',JSON.stringify([...completed]));
  if(e.detail==='mast')world.setRelay(false);
  if(room==='router'&&e.detail===room)interior.scene.userData.repaired=false;
  if(room===e.detail)useBench();else visit(e.detail);
});
function useBench(){
  if(job)return;
  if(room==='kairocut'&&!completed.has(room)){$('#film').focus();say('Select a film, scrub its playhead and hang the frame you like.');return}
  if(completed.has(room)){openJournal(room,action);return}
  const studio=room;
  if(interior&&player.z>-.5){route=[[0,-1.15]];route.startWork=true;return}
  if(studio==='mast' && player.z> -7){route=[[0,-8.4]];route.startWork=true;return}
  job={slug:studio,p:0,beat:-1};sound.cue('relay');safeFocus();sync();
}
function runPrimary(){
  if(!renderer){openJournal('index',action);return}
  sound.unlock();
  if(phase==='flight'){if(paused){land()}else{autoFly=!autoFly;flightGoal=flight;safeFocus();sync()}return}
  if(job)return;
  if(room){useBench();return}
  if(atDoor){const target=atDoor;passDoor(()=>enterStudio(target));return}
  visit(!getPoster()?'kairocut':ids.find(k=>!completed.has(k))||'mast');
}
action.onclick=runPrimary;
function doTravel(){
  if(!renderer){openJournal('index',travel);return}
  if(phase==='flight'){land();safeFocus();return}
  if(room){if(interior)passDoor(exitStudio,true);else exitStudio();safeFocus();return}
  openJournal('index',travel);
}
travel.onclick=doTravel;
function sync(){
  const stamp=[phase,room,atDoor,!!job,completed.size,autoFly,route.length>0].join('/');
  if(stamp===uiStamp)return;uiStamp=stamp;
  syncDesk();
  const p=studios[room],dest=studios[atDoor],flying=phase==='flight';
  if(flying){$('h1').innerHTML=introMarkup;$('#introtext').textContent=introCopy}
  else{
    $('h1').textContent=p?p.place:'Castle courtyard';
    $('#introtext').textContent=p?p.detail:'The brass lines lead to the workshops. Tap M4ST for a lead, or pick a sign and explore on your own.';
  }
  document.body.classList.toggle('exploring',!flying);
  $('#guide-face').src=p?'./assets/guide-work.webp':'./assets/guide-wave.webp';
  $('#district').textContent=flying?'Sky gate':p?p.place:'Observatory courtyard';
  $('#location').textContent=flying?'Approaching the sky gate':p?p.place:'Castle courtyard';
  $('#cueTitle').textContent=flying?'GUIDED WALK':p?'DISPATCH 402 · LOCAL DEMO':'ON FOOT';
  $('#hint').textContent=flying?'Cross the waterfall bridge. Look for M4ST beneath the brass observatory.':p?p.detail:dest?'You’re at the entrance to '+dest.place.toLowerCase()+'.':'Follow M4ST to the tool workshop, or walk up to a named sign to visit another studio.';
  const next=ids.find(k=>!completed.has(k));
  if(!p&&!flying&&!dest&&!getPoster())$('#hint').textContent='Tonight’s screening has an empty marquee. Pick a frame from a real KairoCut film to hang in the courtyard.';
  if(p)$('#hint').textContent=({kairocut:'Choose a film and stop its playhead on a frame. Hang it outside for the next screening.',router:'Watch the packet. At the red signal, choose which lane the crew should try.',oracle:getPoster()?'Your KairoCut frame has reached the print desk. Save a copy for yourself.':'The print desk accepts posters from the screening room.',mast:'Approach the copper socket and ask M4ST to connect the host.',m4stclaw:'Follow the dispatch from the shelves to the review bench.'})[room];
  const label=flying?(autoFly?'Hold flight':'Enter the atelier'):p?(job?'Crew at work…':completed.has(room)?'Inspect project':room==='kairocut'?'Choose your frame':p.action):dest?'Enter '+dest.place:!getPoster()?'Find the screening room':next&&next!=='mast'?'Follow to '+studios[next].place:'Follow M4ST';
  action.replaceChildren(document.createTextNode(label));const arrow=document.createElement('span');arrow.textContent='→';action.append(arrow);action.disabled=!!job||(!p&&!flying&&route.length>0);
  $('#controls').textContent=flying?'Scroll to fly':matchMedia('(pointer:coarse)').matches?'Drag to look':'WASD · Drag to look · E to use';
  travel.textContent=flying?'Skip flight →':room?'Exit room ↩':'Choose a studio ↗';
  travel.setAttribute('aria-label',travel.textContent);
  $('#dpad').hidden=flying||!matchMedia('(pointer:coarse), (max-width:850px)').matches;
  $('#footerInfo').textContent=completed.size?'Dispatch 402 · '+completed.size+' / 5 receipts':'Sky atelier · Expedition 01';
}
function constrain(x,z){
  if(interior){player.x=clamp(x,-3.25,3.25);player.z=clamp(z,-2.25,6.1);return}
  z=clamp(z,-9.75,16.8);
  if(z< -4.05&&Math.abs(x)>2.5 && player.z>=-4.05){z=-4.04}
  const width=z< -4.05?2.48:6.8;player.x=clamp(x,-width,width);player.z=z;
}
function go(dt){
  let dx=0,dz=0,manual=false;const axis=(a,b)=>Number(keys.has(a)||keys.has(b));
  const lateral=axis('d','arrowright')-axis('a','arrowleft'),forward=axis('w','arrowup')-axis('s','arrowdown');
  if(lateral||forward){manual=true;route=[];dx=lateral*Math.cos(yaw)-forward*Math.sin(yaw);dz=-lateral*Math.sin(yaw)-forward*Math.cos(yaw)}
  else if(route.length){
    const [x,z]=route[0];dx=x-player.x;dz=z-player.z;
    if(Math.hypot(dx,dz)<.11){const destination=route.destination,startWork=route.startWork;route.shift();if(!route.length){if(destination==='mast')enterStudio(destination);else if(destination)passDoor(()=>enterStudio(destination));else if(startWork)useBench();}return}
  }
  const len=Math.hypot(dx,dz);
  if(len){
    const speed=manual?3.55:4.65,step=manual?dt*speed:Math.min(len,dt*speed);
    constrain(player.x+dx/len*step,player.z+dz/len*step);walking+=step;sound.cue('step');
    if(!manual){const angle=Math.atan2(-dx,-dz);yaw+=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))*Math.min(1,dt*4)}
  }
  const movingRoute=route.length>0;
  if(!interior){
    updateLines(elapsed,completed);
    if(player.z< -5.35&&room!=='mast'&&!movingRoute){room='mast';sound.zone('bench');sound.cue('door')}
    if(room==='mast'&&player.z> -4.7){room=null;job=null;sound.zone('plaza')}
    atDoor=null;if(!room&&!movingRoute){for(const [id,s] of Object.entries(stations))if(Math.hypot(player.x-s.x,player.z-s.z)<2.2)atDoor=id}
    const target=room==='mast'?[.5,-10.7]:[clamp(player.x+1.25,-5.7,5.7),clamp(player.z-4.3,-10,12)];
    guideX=target[0];guideZ=target[1];
  }else if(player.z>5.85){passDoor(exitStudio,true)}
  sync();
}
function updateJob(dt){
  if(!job)return;
  if(job.blocked)return;
  if(job.slug==='router'&&!job.repaired&&job.p>=.51){
    job.blocked=true;job.retries=0;$('#fault').textContent='Primary lane · HTTP 429';
    say('Codex · Request stuck. Which lane should I open?',5);syncDesk();return;
  }
  job.p=Math.min(1,job.p+dt/(paused?1.4:4.4));const step=Math.min(2,Math.floor(job.p*3)),p=studios[job.slug];
  if(step!==job.beat){job.beat=step;say(p.actor+' · '+p.sample[step],2);sound.cue('relay')}
  if(job.p===1){completed.add(job.slug);storage.write('atelier.receipts.v1',JSON.stringify([...completed]));if(job.slug==='mast')world.setRelay(true);job=null;sound.cue('done');say(p.result+' · Dispatch 402',4);sync()}
}
function scrollFlight(amount){if(phase!=='flight')return;autoFly=false;flightGoal=clamp(flightGoal+amount,0,1);sync()}
stage.addEventListener('wheel',e=>{if(phase==='flight'){e.preventDefault();scrollFlight(e.deltaY*.00065)}},{passive:false});
let pointer=null;
stage.addEventListener('pointerdown',e=>{if(e.target!==$('#view'))return;safeFocus();pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointerup',e=>{
  if(!pointer||phase!=='walk'||room||doorMotion||Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)>7)return;
  const r=stage.getBoundingClientRect();mouse.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
  ray.setFromCamera(mouse,camera);
  const hit=ray.intersectObjects(scene.children,true).find(h=>h.object.visible && h.object.material?.visible!==false);
  for(let obj=hit?.object;obj;obj=obj.parent){
    if(obj.userData.visit){visit(obj.userData.visit);return}
    if(obj.userData.guide){
      const next=!getPoster()?'kairocut':!completed.has('router')?'router':'oracle';
      visit(next);
      say({kairocut:'M4ST · Come pick tonight’s poster with Claude.',router:'M4ST · Codex has a stalled request. Come see.',oracle:'M4ST · Jarvis kept a copy of your poster.'}[next],4);
      return;
    }
  }
});
stage.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer.x=e.clientX;pointer.y=e.clientY;if(phase==='flight')scrollFlight(-dy*.0024);else{yaw-=dx*.005;pitch=clamp(pitch+dy*.003,-.58,.5)}});
stage.addEventListener('lostpointercapture',()=>pointer=null);
for(const b of document.querySelectorAll('[data-key]')){b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key)};b.onlostpointercapture=()=>keys.delete(b.dataset.key)}
window.addEventListener('blur',()=>keys.clear());
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.target.closest('#desk')||e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key.toLowerCase();if(key==='enter'&&e.target.closest('button,a'))return;
  if(['arrowup','arrowdown','arrowright','arrowleft','w','a','s','d'].includes(key)){
    if(!renderer)return;e.preventDefault();if(phase==='flight'){if(key==='w'||key==='arrowup')scrollFlight(.06);if(key==='s'||key==='arrowdown')scrollFlight(-.06)}else keys.add(key);
  }else if(!e.repeat&&(key==='e'||key==='enter')){e.preventDefault();runPrimary()}
  else if(key==='escape'&&room)doTravel();
});
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.09,(now-previous)/1000||0);previous=now;
  if(document.hidden)return;
  const dialog=!!document.querySelector('dialog[open]'),timeStep=paused||dialog?0:dt;elapsed+=timeStep;
  const doorOffset=advanceDoor(dialog?0:dt);
  if(!dialog){
    if(phase==='flight'){
      if(autoFly)flightGoal=Math.min(1,flightGoal+dt*.13);
      flight=mix(flight,flightGoal,paused?1:1-Math.exp(-dt*8));
      if(flight>=.998&&flightGoal===1){land()}
    }else if(!doorMotion){go(dt);updateJob(dt)}
  }else keys.clear();
  if(phase==='flight'){camera.position.copy(flightPath.getPointAt(flight));camera.lookAt(lookPath.getPointAt(flight))}
  else{
    camera.position.copy(player);
    camera.position.y+=(paused?0:Math.sin(walking*8)*.025);
    camera.rotation.order='YXZ';camera.rotation.set(pitch,yaw,0,'YXZ');
    camera.translateZ(doorOffset);
  }
  if(!interior){
    world.update(elapsed,timeStep);
    if(phase==='flight'){
      const approach=T.MathUtils.smoothstep(flight,.72,1);
      const localOffset=new T.Vector3(camera.aspect<.85?.92:1.95,-1.47,-5.65).applyQuaternion(camera.quaternion).add(camera.position);
      actors.update(elapsed,dt,mix(localOffset.x,1.25,approach),mix(localOffset.z,4.7,approach),-1,mix(localOffset.y,0,approach));
    }else actors.update(elapsed,dialog?0:dt,guideX,guideZ,job?.slug==='mast'?job.p:-1,undefined,player);
  }
  else {
    if(room==='router')interior.scene.userData.repaired=completed.has('router');
    interior.update(elapsed,timeStep,job?.p??-1);
    const v=interior.scene.userData.projector;
    if(v){$('#scrub').disabled=v.readyState<2;$('#capture').disabled=v.readyState<2||v.seeking}
    if(v&&Number.isFinite(v.duration)){
      $('#scrub').max=String(Math.max(0,v.duration-.04));
      if(!v.seeking)$('#scrub').value=String(v.currentTime);
    }
  }
  screenOn(room==='mast'&&!paused&&!dialog);
  renderer.render(interior?.scene??scene,camera);
  if(now>mapAt){mapAt=now+220;drawChart($('#map'),room,phase==='flight'?camera.position:player,flight,completed)}
  if(captionUntil&&now>captionUntil){$('#play-caption').textContent='';captionUntil=0}
}
function fallback(){
  $('#fallback').hidden=false;$('#district').textContent='Project journal';action.disabled=false;action.textContent='Open project index';action.onclick=()=>openJournal();travel.textContent='Projects ↗';travel.onclick=()=>openJournal();
}
try{
  renderer=new T.WebGLRenderer({canvas:$('#view'),antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  scene=new T.Scene();paintSky(scene);world=buildWorld(scene);actors=buildActors(scene);screenOn=addDestinations(scene);updateLines=buildSignalLines(scene);world.setRelay(completed.has('mast'));pauseUI();sync();
  function resize(){const w=stage.clientWidth,h=stage.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<.82?69:54;camera.updateProjectionMatrix()}}
  new ResizeObserver(resize).observe(stage);resize();stage.querySelector('canvas').addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
  requestAnimationFrame(frame);
}catch(error){console.error('Atelier renderer',error);renderer=null;fallback()}
if(ids.includes(location.hash.slice(1)))openJournal(location.hash.slice(1));

