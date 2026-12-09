import * as T from 'three';

const key = 'atelier.marquee.v1';
export const films = ['Orbit', 'Lyric', 'Beat'];
let current;
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (films.includes(stored?.film) && Number.isFinite(stored.time) && stored.image?.startsWith('data:image/jpeg;base64,')) current = stored;
} catch {}

export const getPoster = () => current;
export function pullFrame(video, film) {
  if (!films.includes(film) || video.readyState < 2 || video.seeking) return;
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 600;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#112a2b';
  ctx.fillRect(0,0,c.width,c.height);
  const scale = Math.min(960/video.videoWidth,520/video.videoHeight);
  const w = video.videoWidth*scale, h = video.videoHeight*scale;
  ctx.drawImage(video,(960-w)/2,(520-h)/2,w,h);
  ctx.fillStyle = '#f7e4b2';
  ctx.font = '36px Georgia';
  ctx.fillText('KairoCut   /   '+film,24,571);
  ctx.font = '21px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('M4ST   ·   '+video.currentTime.toFixed(2)+' s',936,568);
  current = {film,time:video.currentTime,image:c.toDataURL('image/jpeg',.9)};
  try {localStorage.setItem(key,JSON.stringify(current))} catch {}
  window.dispatchEvent(new Event('marquee-change'));
  return current;
}

export function addMarquee(scene,x,y,z,width) {
  const canvas = document.createElement('canvas');
  canvas.width=960; canvas.height=600;
  const pen = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const group = new T.Group();
  group.position.set(x,y,z);
  scene.add(group);
  const frame = new T.Mesh(new T.BoxGeometry(width+.14,width*.625+.14,.13),new T.MeshStandardMaterial({color:0xaf814d}));
  const face = new T.Mesh(new T.PlaneGeometry(width,width*.625),new T.MeshBasicMaterial({map:texture}));
  face.position.z=.078; group.add(frame,face);
  face.userData.visit='kairocut';
  function paint(){
    pen.fillStyle='#163938';pen.fillRect(0,0,960,600);
    pen.strokeStyle='#b99c64';pen.lineWidth=3;pen.strokeRect(22,22,916,556);
    pen.textAlign='center';pen.fillStyle='#f5cf83';pen.font='26px monospace';pen.fillText('KAIROCUT   /   TONIGHT',480,170);
    pen.font='italic 90px Georgia';pen.fillText('Missing poster',480,304);
    pen.font='32px Georgia';pen.fillText('Pull a frame in the screening room →',480,434);
    texture.needsUpdate=true;
    const poster=getPoster();
    if(poster){const img=new Image();img.onload=()=>{if(current===poster){pen.drawImage(img,0,0);texture.needsUpdate=true}};img.src=poster.image}
  }
  paint();window.addEventListener('marquee-change',paint);
  return ()=>window.removeEventListener('marquee-change',paint);
}
