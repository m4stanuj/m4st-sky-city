export const stations={m4stclaw:{x:-4,z:6},router:{x:4,z:6},kairocut:{x:-4,z:0},oracle:{x:4,z:0}};
export function drawChart(canvas,room,pos,progress,completed){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h);
  const pt=(x,z)=>[260+x*28,72+z*5.9],line=(points,color,width,dash=[])=>{c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();c.setLineDash([])};
  for(let n=0;n<9;n++){let points=[];for(let x=0;x<=520;x+=4){let y=115+Math.sin(x*.016+n*.31)*26+Math.sin(x*.036+n*.33)*8+n*17;points.push([x,y])}line(points,'#b9bca134',1.5)}
  for(const s of Object.values(stations))line([pt(0,s.z),pt(s.x,s.z)],'#9b946b',2.5,[5,4]);
  line([pt(-.3,30),pt(-.3,18),pt(.4,10),pt(0,0),pt(0,-9)],'#a17c48',3,[5,3]);
  function house(x,y,size,lit){
    c.fillStyle=lit?'#326752':'#d7c599';c.strokeStyle='#536d58';c.lineWidth=2;
    c.fillRect(x-size*.7,y-size*.4,size*1.4,size*.9);c.strokeRect(x-size*.7,y-size*.4,size*1.4,size*.9);
    c.beginPath();c.moveTo(x-size,y-size*.36);c.lineTo(x,y-size*1.08);c.lineTo(x+size,y-size*.36);c.closePath();c.fillStyle='#698376';c.fill();c.stroke();
  }
  c.font='15px Georgia';c.fillStyle='#48614e';c.textAlign='center';
  for(const [key,s] of Object.entries(stations)){const [x,y]=pt(s.x,s.z);house(x,y,11,completed.has(key));c.fillStyle='#48614e';c.textAlign=s.x<0?'right':'left';c.fillText({m4stclaw:'Archive',router:'Router',kairocut:'Cinema',oracle:'Oracle'}[key],x+(s.x<0?-18:18),y+5)}
  const [mx,my]=pt(0,-6);house(mx,my,19,completed.has('mast'));c.textAlign='left';c.fillStyle='#385944';c.fillText('MAST',mx+27,my+4);
  const [gx,gy]=pt(0,18);house(gx-13,gy,9);house(gx+13,gy,9);line([[gx-10,gy-4],[gx+10,gy-4]],'#7d8b70',4);c.textAlign='left';c.fillStyle='#48614e';c.fillText('Gate',gx+32,gy+5);
  let here=room==='mast'?[0,-9]:room?[stations[room].x,stations[room].z]:[pos.x,Math.min(30,pos.z)];
  const [x,y]=pt(...here);c.beginPath();c.arc(x,y,9,0,Math.PI*2);c.fillStyle='#e5a746';c.fill();c.lineWidth=3;c.strokeStyle='#394d32';c.stroke();
}
