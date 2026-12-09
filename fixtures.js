import * as T from 'three';
import {stations} from './chart.js';
import {studios} from './journal.js';
import {addMarquee} from './poster.js';
import {getPoster} from './poster.js';
export function buildSignalLines(scene){
  const lines=[];
  for(const id of ['kairocut','router']){
    const {x,z}=stations[id];
    const path=new T.CatmullRomCurve3([
      new T.Vector3(.12,.055,9),new T.Vector3(.12,.055,z+2),
      new T.Vector3(x*.55,.055,z+1.2),new T.Vector3(x,.055,z+.4)
    ]);
    const brass=new T.MeshStandardMaterial({color:0xad8652});
    scene.add(new T.Mesh(new T.TubeGeometry(path,32,.038,6,false),brass));
    const glow=new T.MeshBasicMaterial();
    const bead=new T.Mesh(new T.SphereGeometry(.093,10,8),glow);
    scene.add(bead);lines.push({id,path,glow,bead});
  }
  return (time,completed)=>{
    for(const {id,path,bead,glow} of lines){
      const ready=id==='router'?completed.has(id):!!getPoster();
      const pos=(time*.30)%1;
      path.getPointAt(id==='router'&&!ready?Math.min(pos,.53):pos,bead.position);
      glow.color.set(ready?'#7bf4bb':id==='router'?'#ff744b':'#ffda76');
    }
  };
}
export function addDestinations(scene){
  const wood=new T.MeshStandardMaterial({color:0x714f35}),trim=new T.MeshStandardMaterial({color:0xd2a453,metalness:.38,roughness:.55});
  function box(w,h,d,mat,x,y,z){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);scene.add(m);return m}
  for(const [key,{x,z}] of Object.entries(stations)){
    const c=document.createElement('canvas');c.width=768;c.height=216;const p=c.getContext('2d');
    p.fillStyle='#194c43';p.fillRect(0,0,768,216);p.strokeStyle='#dbb66e';p.lineWidth=5;p.strokeRect(10,10,748,196);p.fillStyle='#f7e8bd';p.font='bold 55px Georgia';p.textAlign='center';p.fillText(studios[key].title,384,96);p.font='34px Georgia';p.fillText(studios[key].place+'  ›',384,154);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
    for(const offset of [-1.08,1.08]){
      box(.20,2.6,.32,wood,x+offset,1.3,z);
      box(.28,.17,.42,trim,x+offset,.17,z);
      box(.30,.18,.41,trim,x+offset,2.4,z);
    }
    box(2.52,.63,.33,trim,x,2.70,z);
    const face=new T.Mesh(new T.PlaneGeometry(2.45,.61),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));face.position.set(x,2.70,z+.18);scene.add(face);
    face.userData.visit=key;
  }
  const vid=document.createElement('video');vid.src='./assets/proof/mast.mp4';vid.muted=true;vid.loop=true;vid.playsInline=true;vid.preload='metadata';
  const tex=new T.VideoTexture(vid);tex.colorSpace=T.SRGBColorSpace;
  box(2.65,1.56,.16,wood,0,2.25,-12.5);box(2.56,1.47,.05,trim,0,2.25,-12.4);
  const screen=new T.Mesh(new T.PlaneGeometry(2.46,1.38),new T.MeshBasicMaterial({map:tex,toneMapped:false}));screen.position.set(0,2.25,-12.36);scene.add(screen);
  addMarquee(scene,-2.85,2.05,-3.45,2.45);
  let active=false;return v=>{if(v===active)return;active=v;if(v)vid.play().catch(()=>{});else vid.pause()};
}
