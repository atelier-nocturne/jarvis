// L'orbe : un cœur qui gonfle avec le son, trois ondes qui tremblent avec la voix, des anneaux qui tournent. La même dans l'île et dans les réglages.
function Orbe(cv,calme){const g=cv.getContext('2d'),TAU=Math.PI*2,K=cv.width/150,rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,k)=>a.map((x,i)=>x+(b[i]-x)*k);let nv=0,ang=0,cible,c;
 const teinte=l=>{const a=rgb(l[0]),b=rgb(l[1]),mi=Math.min(...a),ma=Math.max(...a)||1,s=(ma-mi)/ma;cible=[mix(a,b,.3),b,a.map(x=>x-mi*.9*s)];c||=cible};teinte(['#2f9dff','#a6e4ff']);
 const image=(n,dt,v,vite=1)=>{const k=1-Math.exp(-dt*7);c=c.map((x,i)=>mix(x,cible[i],calme?1:k));const [B,C,F]=c.map(x=>x.map(Math.round).join());
  nv+=(v-nv)*(1-Math.exp(-dt*(v>nv?24:8)));const t=calme?0:n;ang+=calme?0:dt*vite*(.5+nv);const arc=(r,a,b,e,o)=>{g.lineWidth=e;g.strokeStyle=`rgba(${B},${o})`;g.beginPath();g.arc(0,0,r,a,b);g.stroke()};
  g.setTransform(K,0,0,K,75*K,75*K);g.clearRect(-75,-75,150,150);g.globalCompositeOperation='lighter';g.lineCap='butt';
  const R=24+nv*15,q=g.createRadialGradient(0,0,0,0,0,R*1.7);q.addColorStop(0,`rgba(${mix(c[1],[255,255,255],.6).map(Math.round)},${.75+nv*.25})`);q.addColorStop(.28,`rgba(${B},${.6+nv*.3})`);q.addColorStop(.65,`rgba(${F},.22)`);q.addColorStop(1,`rgba(${F},0)`);g.fillStyle=q;g.beginPath();g.arc(0,0,R*1.7,0,TAU);g.fill();
  for(let k=0;k<3;k++){const a=1.2+nv*(8-k*1.5),r=41+k*2.5+nv*2;g.lineWidth=1.5-k*.35;g.strokeStyle=`rgba(${k===1?C:B},${.85-k*.2})`;g.beginPath();for(let i=0;i<=96;i++){const w=i/96*TAU,d=a*(Math.sin(w*(3+k)+t*(2.1+k*.7))*.6+Math.sin(w*(5+k*2)-t*(3.2-k*.5))*.4),x=Math.cos(w)*(r+d),y=Math.sin(w)*(r+d);i?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()}
  g.save();g.rotate(ang*.5);arc(59,0,1.9,2.2,.75);arc(59,2.5,3.1,2.2,.4);arc(59,3.9,5.5,2.2,.6);g.restore();
  g.save();g.rotate(-ang*.3);g.setLineDash([1.2,4.1]);arc(65.5,0,TAU,4,.38);g.setLineDash([]);g.restore();
  g.save();g.rotate(ang*.9);arc(71.5,0,.9,1.4,.8);arc(71.5,Math.PI,Math.PI+.9,1.4,.8);g.restore();arc(71.5,0,TAU,.6,.22)};
 return{teinte,image,accent:()=>`rgb(${cible[0].map(Math.round)})`}}
