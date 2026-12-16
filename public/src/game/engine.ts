// ─────────────────────────────────────────────────────────────────────────────
// RAIL RUSH 3D engine (Three.js / WebGL)
// Procedural-but-detailed low-poly art: canvas-painted train liveries,
// building facades, billboards and track ballast; articulated, fully
// animated runners; pooled coins + particles; fair pattern-based spawning.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from "three";
import { audio } from "./audio";
import type { BoardDef, CharacterDef, WorldDef } from "./data";
import { ABILITY_LABEL } from "./data";

export interface EngineConfig {
  world: WorldDef; char: CharacterDef; board: BoardDef;
  outfit: { top: string|null; accent: string|null; shoes: string|null };
  quality: string; shake: boolean;
  upgrades: Record<string, number>; baseMult: number; boardCharges: number;
}
export interface HudState {
  score:number; coins:number; distance:number; mult:number; speed:number;
  keys:number; boxes:number; tokens:number; danger:boolean;
  powers:{id:string;t:number;max:number}[]; board:{active:boolean;t:number;max:number;charges:number;hits:number};
}
export interface RunResult {
  score:number; coins:number; distance:number; keys:number; boxes:number; tokens:number;
  reason:string; stats:Record<string,number>;
}
interface Callbacks {
  onHud:(h:HudState)=>void; onToast:(msg:string,kind?:string)=>void;
  onBoardUsed:()=>void; onCrash:(r:RunResult)=>void;
}

export const LANES=[-2.2,0,2.2];
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const damp=(a:number,b:number,r:number,dt:number)=>lerp(a,b,1-Math.exp(-r*dt));
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
const pick=<T,>(arr:T[])=>arr[Math.floor(Math.random()*arr.length)];
function seeded(n:number){ let s=n*9973+17; return ()=>{ s=(s*16807)%2147483647; return (s-1)/2147483646; }; }
function shade(hex:string,amt:number){ const c=new THREE.Color(hex); c.offsetHSL(0,0,amt); return "#"+c.getHexString(); }

// ── shared caches (geometry / material / texture pools) ──
const geoCache=new Map<string,THREE.BufferGeometry>();
function boxGeo(w:number,h:number,d:number){ const k=`b${w},${h},${d}`; if(!geoCache.has(k)) geoCache.set(k,new THREE.BoxGeometry(w,h,d)); return geoCache.get(k)!; }
function sphGeo(r:number){ const k=`s${r}`; if(!geoCache.has(k)) geoCache.set(k,new THREE.SphereGeometry(r,20,16)); return geoCache.get(k)!; }
function capGeo(r:number,l:number){ const k=`c${r},${l}`; if(!geoCache.has(k)) geoCache.set(k,new THREE.CapsuleGeometry(r,l,6,14)); return geoCache.get(k)!; }
function cylGeo(rt:number,rb:number,h:number,s=14){ const k=`y${rt},${rb},${h},${s}`; if(!geoCache.has(k)) geoCache.set(k,new THREE.CylinderGeometry(rt,rb,h,s)); return geoCache.get(k)!; }
function coneGeo(r:number,h:number,s=14){ const k=`k${r},${h},${s}`; if(!geoCache.has(k)) geoCache.set(k,new THREE.ConeGeometry(r,h,s)); return geoCache.get(k)!; }
const matCache=new Map<string,THREE.Material>();
function mat(color:string,rough=.85,metal=0,flat=false){
  const k=`${color}|${rough}|${metal}|${flat}`;
  if(!matCache.has(k)) matCache.set(k,new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal,flatShading:flat}));
  return matCache.get(k)!;
}
function glowMat(color:string){
  const k=`glow${color}`;
  if(!matCache.has(k)) matCache.set(k,new THREE.MeshBasicMaterial({color}));
  return matCache.get(k)!;
}
function mesh(geo:THREE.BufferGeometry,m:THREE.Material|THREE.Material[],x=0,y=0,z=0,shadow=false){
  const o=new THREE.Mesh(geo,m as any); o.position.set(x,y,z);
  if(shadow){ o.castShadow=true; } return o;
}
const box=(w:number,h:number,d:number,c:string|THREE.Material,x=0,y=0,z=0,sh=false)=>mesh(boxGeo(w,h,d),typeof c==="string"?mat(c):c,x,y,z,sh);
const sph=(r:number,c:string,x=0,y=0,z=0,sh=false)=>mesh(sphGeo(r),mat(c),x,y,z,sh);
const cap=(r:number,l:number,c:string,x=0,y=0,z=0)=>mesh(capGeo(r,l),mat(c),x,y,z,true);

const texCache=new Map<string,THREE.CanvasTexture>();
function rr(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
  g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath();
}
function makeTex(key:string,w:number,h:number,draw:(g:CanvasRenderingContext2D,w:number,h:number)=>void){
  if(texCache.has(key)) return texCache.get(key)!;
  const cv=document.createElement("canvas"); cv.width=w; cv.height=h;
  const g=cv.getContext("2d")!; draw(g,w,h);
  const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4;
  t.wrapS=t.wrapT=THREE.RepeatWrapping; texCache.set(key,t); return t;
}
function texMat(tex:THREE.Texture,rough=.8){
  const k=`tm${tex.uuid}|${rough}`;
  if(!matCache.has(k)) matCache.set(k,new THREE.MeshStandardMaterial({map:tex,roughness:rough}));
  return matCache.get(k)!;
}
function flipped(tex:THREE.CanvasTexture,key:string){
  if(texCache.has(key)) return texCache.get(key)!;
  const t=tex.clone(); t.repeat.x=-1; t.needsUpdate=true; texCache.set(key,t); return t;
}

// ── painted textures ──
function groundTex(w:WorldDef){
  return makeTex(`ground${w.id}`,256,256,(g)=>{
    const R=seeded(w.id.length*7); g.fillStyle=w.ground; g.fillRect(0,0,256,256);
    for(let i=0;i<2600;i++){ g.fillStyle=shade(w.ground,(R()-.5)*.13); const s=1+R()*3; g.fillRect(R()*256,R()*256,s,s*1.6); }
    if(w.future){ g.strokeStyle="#2b3763"; g.lineWidth=2; for(let i=0;i<=256;i+=64){ g.beginPath();g.moveTo(i,0);g.lineTo(i,256);g.stroke(); g.beginPath();g.moveTo(0,i);g.lineTo(256,i);g.stroke(); } }
    if(w.snow){ g.fillStyle="#ffffff"; for(let i=0;i<300;i++){ g.beginPath(); g.arc(R()*256,R()*256,1+R()*2.4,0,7); g.fill(); } }
  });
}
function ballastTex(w:WorldDef){
  return makeTex(`bal${w.id}`,256,256,(g)=>{
    const R=seeded(31); g.fillStyle=w.ballast; g.fillRect(0,0,256,256);
    for(let i=0;i<1500;i++){ const x=R()*256,y=R()*256,r=2+R()*5;
      g.fillStyle=shade(w.ballast,(R()-.35)*.22); g.beginPath(); g.ellipse(x,y,r,r*.7,R()*3,0,7); g.fill();
      g.fillStyle="rgba(255,255,255,.14)"; g.beginPath(); g.ellipse(x-r*.3,y-r*.3,r*.4,r*.25,0,0,7); g.fill(); }
  });
}
function concreteTex(w:WorldDef){
  return makeTex(`con${w.id}`,256,256,(g)=>{
    const R=seeded(53); g.fillStyle=w.platform; g.fillRect(0,0,256,256);
    for(let i=0;i<1600;i++){ g.fillStyle=shade(w.platform,(R()-.5)*.1); g.fillRect(R()*256,R()*256,2,2); }
    g.strokeStyle=shade(w.platform,-.22); g.lineWidth=3;
    for(let i=0;i<=256;i+=64){ g.beginPath();g.moveTo(0,i);g.lineTo(256,i);g.stroke(); }
    g.beginPath();g.moveTo(128,0);g.lineTo(128,256);g.stroke();
  });
}
function graffiti(g:CanvasRenderingContext2D,R:()=>number,x:number,y:number,s:number){
  const cols=["#22d3ee","#f471b5","#a3e635","#fbbf24","#ffffff","#ff5347"];
  for(let i=0;i<5;i++){ g.fillStyle=cols[Math.floor(R()*cols.length)]; g.globalAlpha=.85;
    g.beginPath(); const bx=x+R()*s, by=y+R()*s*.4;
    g.ellipse(bx,by,s*(.16+R()*.2),s*(.1+R()*.13),R()-.5,0,7); g.fill(); }
  g.globalAlpha=1; g.strokeStyle="#111827"; g.lineWidth=3; g.lineCap="round";
  g.beginPath(); let px=x,py=y+s*.25; g.moveTo(px,py);
  for(let i=0;i<6;i++){ px+=s/6; py=y+R()*s*.45; g.quadraticCurveTo(px-s/12,py-14,px,py); } g.stroke();
  g.fillStyle="#fff"; for(let i=0;i<14;i++){ g.beginPath(); g.arc(x+R()*s*1.1,y+R()*s*.5,1.6,0,7); g.fill(); }
}
function wallTex(w:WorldDef){
  return makeTex(`wall${w.id}`,512,112,(g)=>{
    const R=seeded(w.id.length*13+5);
    g.fillStyle=w.future?"#1a2247":w.industrial?"#7a5c48":"#9c8a76"; g.fillRect(0,0,512,112);
    if(!w.future){ g.strokeStyle="rgba(0,0,0,.22)"; g.lineWidth=2;
      for(let y=0;y<=112;y+=18){ g.beginPath();g.moveTo(0,y);g.lineTo(512,y);g.stroke();
        for(let x=(y/18%2)*32;x<512;x+=64){ g.beginPath();g.moveTo(x,y);g.lineTo(x,y+18);g.stroke(); } } }
    else { g.fillStyle="#22d3ee"; g.fillRect(0,14,512,4); g.fillStyle="#f471b5"; g.fillRect(0,92,512,3); }
    g.fillStyle="rgba(0,0,0,.30)"; g.fillRect(0,0,512,9);
    graffiti(g,R,30,34,150); graffiti(g,R,300,40,160);
    g.fillStyle=w.snow?"#ffffff":"rgba(255,255,255,.25)"; g.fillRect(0,0,512,w.snow?10:4);
  });
}
function facadeTex(w:WorldDef,ci:number,variant:number){
  const base=w.buildings[ci%w.buildings.length];
  return makeTex(`fac${w.id}${ci}-${variant}`,256,384,(g)=>{
    const R=seeded(ci*31+variant*7+w.id.length);
    g.fillStyle=base; g.fillRect(0,0,256,384);
    for(let i=0;i<900;i++){ g.fillStyle=shade(base,(R()-.5)*.06); g.fillRect(R()*256,R()*384,3,3); }
    if(w.industrial){ g.strokeStyle="rgba(0,0,0,.18)"; g.lineWidth=1.5;
      for(let y=0;y<384;y+=14){ g.beginPath();g.moveTo(0,y);g.lineTo(256,y);g.stroke(); } }
    const cols=w.future?6:4, rows=w.future?12:7, ww=256/cols, hh=300/rows;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const x=c*ww+ww*.22, y=18+r*hh+hh*.15, wid=ww*.56, hei=hh*.68, lit=R();
      g.fillStyle=shade(base,-.18); g.fillRect(x-3,y-3,wid+6,hei+6);
      g.fillStyle=w.future?(lit>.45?pick2(R,["#22d3ee","#fde68a","#f471b5","#a5f3fc"]):"#131a33")
        : lit>.72?"#f7c873":lit>.4?"#33506b":"#22364c";
      g.fillRect(x,y,wid,hei);
      g.fillStyle="rgba(255,255,255,.34)";
      g.beginPath(); g.moveTo(x+wid*.15,y+hei); g.lineTo(x+wid*.5,y); g.lineTo(x+wid*.72,y); g.lineTo(x+wid*.38,y+hei); g.closePath(); g.fill();
      g.strokeStyle="rgba(0,0,0,.35)"; g.lineWidth=2;
      g.beginPath(); g.moveTo(x+wid/2,y); g.lineTo(x+wid/2,y+hei); g.stroke();
      if(!w.future && R()>.62){ g.fillStyle=pick2(R,["#c94f42","#1d6fb8","#0f9b8e","#e9b44c"]); g.fillRect(x-4,y+hei+2,wid+8,5);
        g.fillStyle="#3f7a44"; for(let i=0;i<5;i++){ g.beginPath(); g.arc(x+4+i*(wid/4),y+hei+1,4,0,7); g.fill(); } }
      if(R()>.8&&!w.future){ g.fillStyle="#d8d2c4"; g.fillRect(x+wid-12,y+hei-8,16,12); g.strokeStyle="#999"; g.strokeRect(x+wid-12,y+hei-8,16,12); }
    }
    // street level: storefront / loading bay
    g.fillStyle=shade(base,-.16); g.fillRect(0,318,256,66);
    if(w.industrial){ g.fillStyle="#4a5560"; g.fillRect(70,326,116,58);
      g.strokeStyle="#333c44"; for(let y=332;y<384;y+=8){ g.beginPath();g.moveTo(70,y);g.lineTo(186,y);g.stroke(); } }
    else if(w.future){ g.fillStyle="#0d1430"; g.fillRect(18,328,220,56); g.fillStyle=pick2(R,["#22d3ee","#f471b5","#a3e635"]); g.fillRect(18,322,220,5);
      g.font="800 17px Arial"; g.textAlign="center"; g.fillText(pick2(R,["NOODLE.EXE","SKY TAXI","DATA BAR","HOLO ARCADE","RAMEN 2087"]),128,362); }
    else { const awn=pick2(R,["#c94f42","#0f766e","#1d6fb8","#d97706","#b4537a"]);
      for(let i=0;i<8;i++){ g.fillStyle=i%2?awn:"#fff7e8"; g.beginPath(); g.moveTo(16+i*28,322); g.lineTo(44+i*28,322); g.lineTo(40+i*28,340); g.lineTo(20+i*28,340); g.closePath(); g.fill(); }
      g.fillStyle="#22364c"; g.fillRect(22,342,140,42); g.fillStyle="rgba(255,220,150,.85)"; g.fillRect(28,348,60,30); g.fillRect(96,348,60,30);
      g.fillStyle="#3a2c22"; g.fillRect(190,340,38,44); g.fillStyle="#f7c873"; g.beginPath(); g.arc(220,363,3,0,7); g.fill(); }
    g.fillStyle=w.snow?"#ffffff":shade(base,-.2); g.fillRect(0,0,256,w.snow?12:7);
  });
}
function pick2<T>(R:()=>number,a:T[]){ return a[Math.floor(R()*a.length)]; }
const ADS=[["ZOOM COLA","#d8443a","#ffffff","TASTE THE SPEED"],["NEON NOODLES","#15324f","#22d3ee","OPEN ALL NIGHT"],
  ["SKY JETPACKS","#0f9b8e","#ffffff","REACH HIGHER"],["COAST LINE","#f2a51a","#15324f","SUN • SEA • TRAINS"],
  ["TURBO SNEAKERS","#1d3557","#a3e635","JUMP THE 8:15"],["YARD KING","#7c2d12","#fde68a","BURGERS 24H"]];
function adTex(i:number){
  const [t,bg,fg,sub]=ADS[i%ADS.length];
  return makeTex(`ad${i}`,384,192,(g)=>{
    g.fillStyle=bg; g.fillRect(0,0,384,192);
    g.fillStyle=fg; g.globalAlpha=.16;
    for(let x=-40;x<420;x+=52){ g.save(); g.translate(x,0); g.rotate(.5); g.fillRect(0,-60,20,340); g.restore(); }
    g.globalAlpha=1;
    g.beginPath(); g.arc(316,62,44,0,7); g.fillStyle="#ffd23f"; g.fill();
    g.lineWidth=6; g.strokeStyle="#111827"; g.stroke();
    g.fillStyle="#111827"; g.font="900 30px Arial"; g.textAlign="center"; g.fillText("RR",316,74);
    g.font="900 44px Arial Black,Arial"; g.textAlign="left";
    const words=t.split(" ");
    g.fillStyle="rgba(8,12,28,.55)"; words.forEach((wd,k)=>g.fillText(wd,29,75+k*48));
    g.fillStyle=fg; words.forEach((wd,k)=>g.fillText(wd,26,72+k*48));
    g.fillStyle=fg; g.font="800 18px Arial"; g.fillText(sub,28,176);
    g.strokeStyle="#111827"; g.lineWidth=10; g.strokeRect(0,0,384,192);
  });
}
function signTex(text:string,bg="#15324f",fg="#ffffff"){
  return makeTex(`sign${text}${bg}`,384,80,(g)=>{
    g.fillStyle=bg; g.fillRect(0,0,384,80); g.strokeStyle=fg; g.lineWidth=4; g.strokeRect(6,6,372,68);
    g.fillStyle=fg; g.font="900 34px Arial"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(text,192,43);
  });
}
function trainSideTex(w:WorldDef,color:string,accent:string,variant:number){
  return makeTex(`tr${w.id}${color}${variant}`,640,192,(g)=>{
    const R=seeded(variant*17+color.length*3);
    g.fillStyle=color; g.fillRect(0,0,640,192);
    g.fillStyle=shade(color,.08); g.fillRect(0,0,640,44);
    g.fillStyle="#39434e"; g.fillRect(0,0,640,13);            // roof edge
    g.fillStyle="rgba(255,255,255,.5)"; g.fillRect(0,13,640,3);
    g.fillStyle=accent; g.fillRect(0,128,640,16);             // livery stripe
    g.fillStyle="#232a32"; g.fillRect(0,160,640,32);          // skirt
    g.fillStyle="rgba(0,0,0,.35)"; for(let x=8;x<640;x+=26) g.fillRect(x,166,14,20);
    // panel seams + rivets
    g.strokeStyle="rgba(0,0,0,.22)"; g.lineWidth=2;
    for(let x=0;x<=640;x+=80){ g.beginPath();g.moveTo(x,14);g.lineTo(x,160);g.stroke(); }
    g.fillStyle="rgba(0,0,0,.3)"; for(let x=6;x<640;x+=16){ g.beginPath();g.arc(x,20,1.8,0,7);g.fill(); }
    const win=(x:number,y:number,wid:number,hei:number)=>{
      g.fillStyle="#141a21"; rr(g,x-3,y-3,wid+6,hei+6,10); g.fill();
      g.fillStyle=w.night?"#f7d9a0":w.future?"#67e8f9":"#2c4a66"; rr(g,x,y,wid,hei,8); g.fill();
      if(w.night){ g.fillStyle="#2a2f45"; // passenger silhouettes
        g.beginPath(); g.arc(x+wid*.35,y+hei*.55,8,0,7); g.fill(); g.fillRect(x+wid*.35-11,y+hei*.66,22,hei*.4); }
      g.fillStyle="rgba(255,255,255,.38)";
      g.beginPath(); g.moveTo(x+8,y+hei); g.lineTo(x+wid*.45,y); g.lineTo(x+wid*.62,y); g.lineTo(x+24,y+hei); g.closePath(); g.fill();
    };
    // windows with doors between
    [46,150,430,534].forEach(x=>win(x,38,74,58));
    [262,340].forEach(x=>{ // sliding doors
      g.fillStyle=shade(color,-.07); g.fillRect(x,26,66,134);
      g.strokeStyle="rgba(0,0,0,.45)"; g.lineWidth=3; g.strokeRect(x,26,66,134);
      g.beginPath(); g.moveTo(x+33,26); g.lineTo(x+33,160); g.stroke();
      win(x+6,38,22,52); win(x+38,38,22,52);
      g.fillStyle="#f7c873"; g.fillRect(x+29,96,3,26); g.fillRect(x+35,96,3,26);
    });
    // operator roundel + number + vents
    g.beginPath(); g.arc(86,116,15,0,7); g.fillStyle="#fff"; g.fill(); g.lineWidth=3; g.strokeStyle="#111827"; g.stroke();
    g.fillStyle="#111827"; g.font="900 15px Arial"; g.textAlign="center"; g.fillText("RR",86,121);
    g.fillStyle="rgba(255,255,255,.92)"; g.font="800 16px Arial"; g.textAlign="left";
    g.fillText(`${w.id==="future"?"MAG":"RR"}-${100+Math.floor(R()*800)}`,540,120);
    g.fillStyle="rgba(0,0,0,.4)"; for(let i=0;i<5;i++) g.fillRect(150,104+i*5,60,2.6);
    if(variant%3===1 && !w.future) graffiti(g,R,430,96,170);
    if(w.future){ g.fillStyle=accent; g.fillRect(0,150,640,4); g.fillRect(0,30,640,3); }
    if(w.snow){ g.fillStyle="rgba(255,255,255,.92)"; g.fillRect(0,0,640,10);
      for(let x=0;x<640;x+=22){ g.beginPath(); g.arc(x+11,10,10,0,Math.PI); g.fill(); } }
  });
}
function trainFrontTex(w:WorldDef,color:string,accent:string,oncoming:boolean){
  return makeTex(`tf${w.id}${color}${oncoming}`,256,272,(g)=>{
    g.fillStyle=color; g.fillRect(0,0,256,272);
    g.fillStyle="#39434e"; g.fillRect(0,0,256,18);
    g.fillStyle=accent; g.fillRect(0,206,256,18);
    g.fillStyle="#232a32"; g.fillRect(0,240,256,32);
    // destination blind
    g.fillStyle="#0c0f14"; rr(g,58,28,140,30,6); g.fill();
    g.fillStyle="#ffb703"; g.font="800 19px 'Courier New',monospace"; g.textAlign="center";
    g.fillText(oncoming?"⚠ EXPRESS":({city:"SUNSET YD",industrial:"IRONWORKS",beach:"CORAL BAY",snow:"FROSTFALL",future:"NEON CNTR"} as any)[w.id]??"RAIL RUSH",128,50);
    // cab windows
    [22,138].forEach(x=>{ g.fillStyle="#141a21"; rr(g,x-4,66,104,86,14); g.fill();
      g.fillStyle=w.night?"#22304d":"#2c4a66"; rr(g,x,70,96,78,11); g.fill();
      g.fillStyle="rgba(255,255,255,.4)"; g.beginPath(); g.moveTo(x+14,148); g.lineTo(x+52,70); g.lineTo(x+74,70); g.lineTo(x+38,148); g.closePath(); g.fill();
      g.strokeStyle="#111827"; g.lineWidth=4; g.beginPath(); g.moveTo(x+48,146); g.lineTo(x+78,92); g.stroke(); });
    g.fillStyle="#111827"; g.beginPath(); g.arc(128,182,17,0,7); g.fill();
    g.fillStyle="#fff"; g.font="900 17px Arial"; g.fillText("RR",128,188);
    // headlights + hazard chevrons
    [36,220].forEach(x=>{ g.beginPath(); g.arc(x,182,17,0,7); g.fillStyle="#111827"; g.fill();
      g.beginPath(); g.arc(x,182,12,0,7); g.fillStyle=oncoming||w.night?"#fff3b0":"#d8dee6"; g.fill();
      g.beginPath(); g.arc(x-4,178,4,0,7); g.fillStyle="#fff"; g.fill(); });
    g.save(); g.beginPath(); g.rect(0,224,256,16); g.clip();
    for(let x=-20;x<280;x+=32){ g.fillStyle="#f2c94c"; g.beginPath(); g.moveTo(x,240); g.lineTo(x+16,224); g.lineTo(x+32,224); g.lineTo(x+16,240); g.fill();
      g.fillStyle="#111827"; g.beginPath(); g.moveTo(x+16,240); g.lineTo(x+32,224); g.lineTo(x+48,224); g.lineTo(x+32,240); g.fill(); }
    g.restore();
  });
}
function roofTex(w:WorldDef){
  return makeTex(`roof${w.id}`,128,512,(g)=>{
    const R=seeded(9); g.fillStyle=w.snow?"#dbe6ee":"#7d8791"; g.fillRect(0,0,128,512);
    for(let i=0;i<1400;i++){ g.fillStyle=`rgba(0,0,0,${R()*.12})`; g.fillRect(R()*128,R()*512,3,3); }
    g.strokeStyle="rgba(0,0,0,.35)"; g.lineWidth=3;
    for(let y=0;y<=512;y+=64){ g.beginPath();g.moveTo(0,y);g.lineTo(128,y);g.stroke(); }
    g.beginPath(); g.moveTo(64,0); g.lineTo(64,512); g.stroke();
    [40,200,360].forEach(y=>{ g.fillStyle="#5d6771"; rr(g,26,y,76,96,10); g.fill();
      g.fillStyle="#454e58"; for(let i=0;i<8;i++) g.fillRect(36,y+10+i*10,56,5);
      g.fillStyle="#39434e"; g.beginPath(); g.arc(64,y+48,17,0,7); g.fill(); });
    g.fillStyle="#f2c94c"; g.fillRect(3,0,6,512); g.fillRect(119,0,6,512);
    g.fillStyle="rgba(0,0,0,.4)"; for(let y=10;y<512;y+=22){ g.beginPath(); g.arc(15,y,2.4,0,7); g.fill();
      g.beginPath(); g.arc(113,y,2.4,0,7); g.fill(); }
  });
}
const stripeTex=(a:string,b:string)=>makeTex(`st${a}${b}`,128,64,(g)=>{
  g.fillStyle=a; g.fillRect(0,0,128,64); g.fillStyle=b;
  for(let x=-64;x<160;x+=42){ g.beginPath(); g.moveTo(x,64); g.lineTo(x+32,0); g.lineTo(x+53,0); g.lineTo(x+21,64); g.fill(); }
});
function crateTex(){
  return makeTex("crate",192,192,(g)=>{
    const R=seeded(77); g.fillStyle="#b07d4f"; g.fillRect(0,0,192,192);
    for(let y=0;y<192;y+=32){ g.fillStyle=shade("#b07d4f",(R()-.5)*.1); g.fillRect(0,y,192,32);
      g.strokeStyle="rgba(70,45,20,.55)"; g.lineWidth=3; g.beginPath(); g.moveTo(0,y); g.lineTo(192,y); g.stroke();
      g.strokeStyle="rgba(120,80,40,.5)"; g.lineWidth=1.5;
      for(let i=0;i<4;i++){ g.beginPath(); g.moveTo(0,y+6+R()*22); g.bezierCurveTo(60,y+R()*30,130,y+R()*30,192,y+6+R()*22); g.stroke(); } }
    g.strokeStyle="#7a5530"; g.lineWidth=16; g.strokeRect(8,8,176,176);
    g.beginPath(); g.moveTo(10,182); g.lineTo(182,10); g.stroke();
    g.fillStyle="#3f2d1c"; [[16,16],[176,16],[16,176],[176,176]].forEach(([x,y])=>{ g.beginPath(); g.arc(x,y,4,0,7); g.fill(); });
    g.fillStyle="rgba(255,243,214,.92)"; g.fillRect(66,78,60,36);
    g.fillStyle="#8a3b2e"; g.font="900 15px Arial"; g.textAlign="center"; g.fillText("RR FRAGILE",96,94); g.font="700 11px Arial"; g.fillText("↑ THIS WAY UP",96,108);
  });
}
function containerTex(color:string){
  return makeTex(`cont${color}`,256,160,(g)=>{
    const R=seeded(color.length*9); g.fillStyle=color; g.fillRect(0,0,256,160);
    for(let x=0;x<256;x+=20){ g.fillStyle=shade(color,.07); g.fillRect(x,0,9,160); g.fillStyle=shade(color,-.1); g.fillRect(x+11,0,6,160); }
    g.strokeStyle="rgba(0,0,0,.4)"; g.lineWidth=8; g.strokeRect(4,4,248,152);
    for(let i=0;i<26;i++){ g.fillStyle=`rgba(90,50,25,${.15+R()*.3})`; g.beginPath(); g.ellipse(R()*256,120+R()*40,4+R()*16,3+R()*7,0,0,7); g.fill(); }
    g.fillStyle="rgba(255,255,255,.92)"; g.font="900 30px Arial"; g.textAlign="left"; g.fillText("RAILRUSH",18,52);
    g.font="700 16px Arial"; g.fillText("CONTAINER • 22G1 • MAX 30T",18,78);
  });
}
function backdropTex(w:WorldDef){
  return makeTex(`back${w.id}`,1024,256,(g)=>{
    const R=seeded(w.id.length*19+3); g.clearRect(0,0,1024,256);
    const far=shade(w.fog,-.10), near=shade(w.fog,-.24);
    if(w.snow||w.sea){ g.fillStyle=far;
      for(let i=0;i<7;i++){ const x=i*160-40,h=90+R()*90; g.beginPath(); g.moveTo(x,256); g.lineTo(x+110,256-h); g.lineTo(x+220,256); g.fill();
        if(w.snow){ g.fillStyle="#ffffff"; g.beginPath(); g.moveTo(x+82,256-h+40); g.lineTo(x+110,256-h); g.lineTo(x+140,256-h+42); g.lineTo(x+122,256-h+34); g.lineTo(x+108,256-h+48); g.lineTo(x+94,256-h+32); g.fill(); g.fillStyle=far; } } }
    const skyline=(col:string,base:number,hMin:number,hMax:number,win:string)=>{
      let x=-10;
      while(x<1040){ const wid=34+R()*70,h=hMin+R()*(hMax-hMin); g.fillStyle=col; g.fillRect(x,base-h,wid,h+4);
        if(R()>.6) g.fillRect(x+wid*.3,base-h-14,wid*.4,14);
        if(w.industrial&&R()>.55){ g.fillRect(x+wid*.6,base-h-86,15,90); g.fillStyle="rgba(255,255,255,.5)";
          for(let i=0;i<5;i++){ g.beginPath(); g.arc(x+wid*.6+8+i*13,base-h-96-i*10,10+i*5,0,7); g.fill(); } g.fillStyle=col; }
        if(w.future){ g.fillStyle=pick2(R,["#22d3ee","#f471b5","#a3e635"]); g.fillRect(x,base-h,wid,3);
          if(R()>.5){ g.fillRect(x+wid/2-1.5,base-h-34,3,34); g.beginPath(); g.arc(x+wid/2,base-h-38,5,0,7); g.fill(); } }
        g.fillStyle=win;
        for(let wy=base-h+12;wy<base-12;wy+=15) for(let wx=x+7;wx<x+wid-8;wx+=13)
          if(R()>(w.night?.45:.72)) g.fillRect(wx,wy,6,8);
        x+=wid+4+R()*16; } };
    skyline(far,256,60,150,w.night?"rgba(103,232,249,.8)":"rgba(255,240,200,.55)");
    skyline(near,258,36,105,w.night?"rgba(253,230,138,.95)":"rgba(255,226,170,.75)");
  });
}
function cloudTex(){
  return makeTex("cloud",256,128,(g)=>{
    g.clearRect(0,0,256,128); const R=seeded(4);
    for(let i=0;i<26;i++){ const x=36+R()*184,y=52+R()*36,r=18+R()*26;
      const gr=g.createRadialGradient(x,y,2,x,y,r);
      gr.addColorStop(0,"rgba(255,252,248,.95)"); gr.addColorStop(1,"rgba(255,252,248,0)");
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,7); g.fill(); }
  });
}
function coinTex(){
  return makeTex("coin",128,128,(g)=>{
    g.fillStyle="#f5b921"; g.fillRect(0,0,128,128);
    g.beginPath(); g.arc(64,64,60,0,7); g.fillStyle="#ffd23f"; g.fill();
    g.lineWidth=6; g.strokeStyle="#c98a08"; g.stroke();
    g.beginPath(); g.arc(64,64,48,0,7); g.lineWidth=3; g.strokeStyle="#e6a80e"; g.stroke();
    g.fillStyle="#e6a80e";
    g.beginPath(); for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, r=i%2?17:38;
      const x=64+Math.cos(a)*r,y=64+Math.sin(a)*r; i?g.lineTo(x,y):g.moveTo(x,y); } g.closePath(); g.fill();
    g.fillStyle="#ffe08a"; g.beginPath(); g.arc(44,38,15,0,7); g.globalAlpha=.55; g.fill(); g.globalAlpha=1;
  });
}
export function boardTexture(b:BoardDef){
  return makeTex(`board${b.id}`,192,384,(g)=>{
    g.fillStyle=b.deck; g.fillRect(0,0,192,384);
    const R=seeded(b.id.length*11); g.fillStyle=b.accent; g.strokeStyle=b.accent;
    if(b.pattern==="stripes"){ g.save(); g.rotate(.5); for(let x=-200;x<300;x+=56) g.fillRect(x,-100,24,620); g.restore(); }
    else if(b.pattern==="checker"){ for(let y=0;y<12;y++) for(let x=0;x<6;x++) if((x+y)%2===0) g.fillRect(x*32,y*32,32,32); }
    else if(b.pattern==="wave"){ g.lineWidth=13;
      for(let k=0;k<6;k++){ g.beginPath(); for(let y=0;y<=384;y+=8){ const x=18+k*32+Math.sin(y/46+k)*13; y?g.lineTo(x,y):g.moveTo(x,y); } g.stroke(); } }
    else if(b.pattern==="flame"){ for(let i=0;i<9;i++){ const x=16+i*20,h=120+R()*190;
      g.beginPath(); g.moveTo(x-17,384); g.quadraticCurveTo(x-20,384-h*.5,x,384-h);
      g.quadraticCurveTo(x+22,384-h*.45,x+17,384); g.fill(); }
      g.fillStyle="#fde047"; for(let i=0;i<6;i++){ const x=26+i*28,h=70+R()*110;
      g.beginPath(); g.moveTo(x-11,384); g.quadraticCurveTo(x-12,384-h*.5,x,384-h); g.quadraticCurveTo(x+14,384-h*.4,x+11,384); g.fill(); } }
    else if(b.pattern==="bolt"){ g.beginPath(); g.moveTo(116,30); g.lineTo(52,200); g.lineTo(94,200); g.lineTo(72,356);
      g.lineTo(152,166); g.lineTo(104,166); g.closePath(); g.fill();
      g.lineWidth=7; g.strokeStyle="#111827"; g.stroke(); }
    else if(b.pattern==="stars"){ for(let i=0;i<44;i++){ const x=R()*192,y=R()*384,r=4+R()*11;
      g.beginPath(); for(let k=0;k<10;k++){ const a=-Math.PI/2+k*Math.PI/5,rad=k%2?r*.45:r;
        k?g.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad):g.moveTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad); } g.closePath(); g.fill(); } }
    else if(b.pattern==="circuit"){ g.lineWidth=5;
      for(let i=0;i<12;i++){ let x=R()*192,y=R()*384; g.beginPath(); g.moveTo(x,y);
        for(let k=0;k<4;k++){ if(k%2) y+=(R()-.5)*160; else x+=(R()-.5)*130; g.lineTo(x,y); } g.stroke();
        g.beginPath(); g.arc(x,y,7,0,7); g.fill(); }
      g.fillStyle="#052e16"; g.fillRect(62,158,68,68); g.strokeRect(62,158,68,68); }
    else if(b.pattern==="sun"){ g.beginPath(); g.arc(96,112,56,0,7); g.fill();
      g.lineWidth=10; for(let i=0;i<12;i++){ const a=i*Math.PI/6;
        g.beginPath(); g.moveTo(96+Math.cos(a)*66,112+Math.sin(a)*66); g.lineTo(96+Math.cos(a)*90,112+Math.sin(a)*90); g.stroke(); }
      g.fillRect(0,300,192,14); g.fillRect(0,330,192,9); }
    else if(b.pattern==="tiger"){ for(let y=8;y<390;y+=38){ [-1,1].forEach(s=>{
      g.beginPath(); const x=s<0?0:192; g.moveTo(x,y); g.quadraticCurveTo(96-s*6,y+14,96+s*34,y+6);
      g.quadraticCurveTo(96-s*20,y+26,x,y+30); g.fill(); }); } }
    g.strokeStyle="rgba(17,24,39,.85)"; g.lineWidth=12; g.strokeRect(0,0,192,384);
    g.beginPath(); g.arc(96,340,22,0,7); g.fillStyle="#111827"; g.fill();
    g.fillStyle="#fff"; g.font="900 19px Arial"; g.textAlign="center"; g.fillText("RR",96,347);
  });
}
function tokenTex(w:WorldDef){
  return makeTex(`tok${w.id}`,128,128,(g)=>{
    g.fillStyle=w.tokenColor; g.fillRect(0,0,128,128);
    g.beginPath(); g.arc(64,64,58,0,7); g.fillStyle="#fff7e8"; g.fill();
    g.lineWidth=5; g.strokeStyle=w.tokenColor; g.stroke();
    g.fillStyle=w.tokenColor; g.strokeStyle=w.tokenColor; g.lineWidth=6; g.lineCap="round";
    if(w.id==="snow"){ for(let i=0;i<6;i++){ const a=i*Math.PI/3;
      g.beginPath(); g.moveTo(64,64); g.lineTo(64+Math.cos(a)*38,64+Math.sin(a)*38); g.stroke();
      [22,32].forEach(r=>[-.7,.7].forEach(o=>{ g.beginPath();
        g.moveTo(64+Math.cos(a)*r,64+Math.sin(a)*r);
        g.lineTo(64+Math.cos(a+o)*(r+10),64+Math.sin(a+o)*(r+10)); g.stroke(); })); } }
    else if(w.id==="industrial"){ for(let i=0;i<8;i++){ g.save(); g.translate(64,64); g.rotate(i*Math.PI/4); g.fillRect(-8,-42,16,18); g.restore(); }
      g.beginPath(); g.arc(64,64,30,0,7); g.fill(); g.beginPath(); g.arc(64,64,13,0,7); g.fillStyle="#fff7e8"; g.fill(); }
    else if(w.id==="beach"){ for(let i=-3;i<=3;i++){ g.beginPath(); g.moveTo(64,98);
      g.quadraticCurveTo(64+i*15,60,64+i*13,30+Math.abs(i)*7); g.stroke(); }
      g.beginPath(); g.arc(64,98,13,Math.PI,0); g.fill(); }
    else if(w.id==="future"){ g.fillRect(38,38,52,52); g.fillStyle="#fff7e8"; g.fillRect(52,52,24,24);
      g.strokeStyle=w.tokenColor; for(let i=0;i<4;i++){ [22,106].forEach(y=>{ g.beginPath(); g.moveTo(46+i*12,64); g.lineTo(46+i*12,y); g.stroke(); });
        [22,106].forEach(x=>{ g.beginPath(); g.moveTo(64,46+i*12); g.lineTo(x,46+i*12); g.stroke(); }); } }
    else { g.fillRect(48,42,32,58); g.fillRect(54,30,20,12); g.fillStyle="#fff7e8"; g.fillRect(48,62,32,10);
      g.fillStyle=w.tokenColor; for(let i=0;i<10;i++){ g.beginPath(); g.arc(88+Math.random()*0+ (i%3)*9,22+Math.floor(i/3)*9,3,0,7); g.fill(); } }
  });
}
function boxTex(){
  return makeTex("mbox",192,192,(g)=>{
    g.fillStyle="#6d28a8"; g.fillRect(0,0,192,192);
    g.fillStyle="#7e35c2"; for(let i=0;i<8;i++) for(let j=0;j<8;j++) if((i+j)%2===0) g.fillRect(i*24,j*24,24,24);
    g.fillStyle="#f7b731"; g.fillRect(80,0,32,192); g.fillRect(0,80,192,32);
    g.beginPath(); g.arc(96,96,40,0,7); g.fillStyle="#fff3d6"; g.fill();
    g.lineWidth=5; g.strokeStyle="#c98a08"; g.stroke();
    g.fillStyle="#6d28a8"; g.font="900 62px Arial"; g.textAlign="center"; g.fillText("?",96,118);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
interface Ent {
  kind:string; lane:number; x:number; y:number; z:number; len:number;
  mesh:THREE.Object3D; hit?:boolean; counted?:boolean; extra?:number; sub?:string; t?:number; warned?:boolean;
}
interface Rig { root:THREE.Group; body:THREE.Group; head:THREE.Group;
  armL:THREE.Group; armR:THREE.Group; foreL:THREE.Group; foreR:THREE.Group;
  legL:THREE.Group; legR:THREE.Group; shinL:THREE.Group; shinR:THREE.Group;
  pack:THREE.Object3D; phase:number; shoes:THREE.Object3D[]; }

const ROOF=2.66;

export class RunnerEngine {
  mode:"menu"|"running"|"paused"|"over"="menu";
  private renderer:THREE.WebGLRenderer; private scene=new THREE.Scene();
  private camera:THREE.PerspectiveCamera;
  private cfg:EngineConfig; private cb:Callbacks; private container:HTMLElement;
  private raf=0; private last=performance.now(); private time=0;
  private ents:Ent[]=[]; private scenery:THREE.Group[]=[]; private deco:{m:THREE.Object3D;z:number;v:number}[]=[];
  private entGroup=new THREE.Group(); private sceneryGroup=new THREE.Group();
  private playerRoot=new THREE.Group(); private rig!:Rig; private inspector!:Rig; private dog:any;
  private boardMesh=new THREE.Group(); private jetMesh=new THREE.Group(); private pogoMesh=new THREE.Group();
  private jetFlames:THREE.Mesh[]=[]; private magnetRing!:THREE.Mesh; private starMesh!:THREE.Group;
  private scroll:{tex:THREE.Texture;tile:number;axis:string;dir:number}[]=[];
  private sleepers:THREE.Object3D|null=null; private clouds:THREE.Sprite[]=[];
  private weather:THREE.Points|null=null;
  private coinPool:THREE.Object3D[]=[];
  private sceneryZ=16; private seg=0; private spawnZ=-140; private spawned=0;
  private nextPower=360; private nextToken=190; private nextRare=520;
  private trainVariant=0;
  // player state
  private lane=0; private px=0; private py=0; private vy=0; private grounded=true;
  private slideT=0; private slideQueued=false; private coyote=0; private jumpBuffer=0; private jumpsUsed=0;
  private tilt=0; private flip=0; private flipAngle=0; private stumbleT=0; private overT=0; private crashReason="";
  private slideAmt=0; private airAmt=0; private boardAmt=0;
  private speed=0; private distance=0; private score=0; private coinCount=0; private coinBank=0;
  private keys=0; private boxes=0; private tokens=0;
  private stats:Record<string,number>={};
  private powers=new Map<string,{t:number;max:number}>();
  private boardT=0; private boardMax=0; private boardHits=0; private charges=0;
  private invuln=0; private dangerT=0; private startT=0; private slowT=0;
  private inspZ=12; private inspX=0.6; private dogX=-0.9; private shakeAmp=0; private fov=62;
  private camPos=new THREE.Vector3(2,3,7); private camLook=new THREE.Vector3(0,1.4,-6);
  private hudT=0; private dustT=0; private descent=false; private revives=0;
  // particles
  private pGeo=new THREE.BufferGeometry(); private pPos=new Float32Array(700*3);
  private pCol=new Float32Array(700*3); private pVel=new Float32Array(700*3);
  private pLife=new Float32Array(700); private pGrav=new Float32Array(700); private pHead=0;

  constructor(container:HTMLElement,cfg:EngineConfig,cb:Callbacks){
    this.container=container; this.cfg=cfg; this.cb=cb;
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
    this.renderer.shadowMap.type=THREE.PCFShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure=1.08;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cssText="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
    this.camera=new THREE.PerspectiveCamera(62,1,.1,340);
    this.applyQuality();
    this.rebuildWorld();
    this.resize();
    window.addEventListener("resize",this.resize);
    this.raf=requestAnimationFrame(this.loop);
  }
  dispose(){ cancelAnimationFrame(this.raf); window.removeEventListener("resize",this.resize);
    this.renderer.dispose(); this.renderer.domElement.remove(); }
  private resize=()=>{
    const w=this.container.clientWidth||innerWidth, h=this.container.clientHeight||innerHeight;
    this.renderer.setSize(w,h); this.camera.aspect=w/h; this.camera.updateProjectionMatrix();
  };
  private applyQuality(){
    const q=this.cfg.quality;
    this.renderer.setPixelRatio(q==="low"?1:q==="medium"?Math.min(devicePixelRatio,1.6):Math.min(devicePixelRatio,2.2));
    this.renderer.shadowMap.enabled=q!=="low";
  }
  applyConfig(cfg:EngineConfig){
    const worldChanged=cfg.world.id!==this.cfg.world.id;
    const qChanged=cfg.quality!==this.cfg.quality;
    this.cfg=cfg;
    if(qChanged){ this.applyQuality(); this.resize(); }
    if(this.mode==="running"||this.mode==="paused") return;
    if(worldChanged||qChanged) this.rebuildWorld(); else this.buildPlayer();
  }

  // ═══════════════════ WORLD CONSTRUCTION ═══════════════════
  private rebuildWorld(){
    const w=this.cfg.world;
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color(w.sky);
    this.scene.fog=new THREE.Fog(new THREE.Color(w.fog),42,118);
    this.ents=[]; this.scenery=[]; this.deco=[]; this.scroll=[]; this.clouds=[]; this.coinPool=[];
    this.entGroup=new THREE.Group(); this.sceneryGroup=new THREE.Group();
    this.scene.add(this.sceneryGroup,this.entGroup);
    // lights
    const hemi=new THREE.HemisphereLight(w.night?"#8fb6ff":"#fff2dd",w.night?"#1c2547":"#6d7a66",w.night?1.15:1.0);
    this.scene.add(hemi);
    const sun=new THREE.DirectionalLight(w.night?"#a8c8ff":"#ffe3b3",w.night?1.9:2.6);
    sun.position.set(-16,26,8); sun.castShadow=this.cfg.quality!=="low";
    sun.shadow.mapSize.set(this.cfg.quality==="high"?2048:1024,this.cfg.quality==="high"?2048:1024);
    Object.assign(sun.shadow.camera,{left:-17,right:17,top:24,bottom:-14,near:2,far:75});
    sun.target.position.set(0,0,-14); this.scene.add(sun,sun.target);
    const fill=new THREE.DirectionalLight(w.night?"#f471b5":"#bcd8ff",w.night?1.0:.5);
    fill.position.set(14,10,-20); this.scene.add(fill);
    // sky: sun/moon disc, clouds, stars, layered skyline
    const disc=mesh(new THREE.CircleGeometry(w.night?4.5:7,40),new THREE.MeshBasicMaterial({color:w.sun,fog:false}),-26,w.sunY,-122);
    const halo=mesh(new THREE.CircleGeometry(w.night?7:12,40),new THREE.MeshBasicMaterial({color:w.sun,fog:false,transparent:true,opacity:.25}),-26,w.sunY,-123);
    this.scene.add(halo,disc);
    if(w.night){ const n=420,pos=new Float32Array(n*3);
      for(let i=0;i<n;i++){ pos[i*3]=rand(-110,110); pos[i*3+1]=rand(10,60); pos[i*3+2]=rand(-125,-40); }
      const gg=new THREE.BufferGeometry(); gg.setAttribute("position",new THREE.BufferAttribute(pos,3));
      this.scene.add(new THREE.Points(gg,new THREE.PointsMaterial({color:"#cfe8ff",size:.35,fog:false}))); }
    const back=new THREE.Mesh(new THREE.PlaneGeometry(230,34),
      new THREE.MeshBasicMaterial({map:backdropTex(w),transparent:true,fog:false,depthWrite:false}));
    back.position.set(0,12.5,-118); this.scene.add(back);
    const ct=cloudTex();
    for(let i=0;i<(w.night?4:11);i++){
      const s=new THREE.Sprite(new THREE.SpriteMaterial({map:ct,transparent:true,opacity:w.night?.25:.92,fog:false,depthWrite:false}));
      s.position.set(rand(-60,60),rand(15,30),rand(-115,-35));
      const sc=rand(16,34); s.scale.set(sc,sc*.42,1); this.clouds.push(s); this.scene.add(s);
    }
    this.buildTrack(w);
    // particles
    this.pPos.fill(-999);
    this.pGeo=new THREE.BufferGeometry();
    this.pGeo.setAttribute("position",new THREE.BufferAttribute(this.pPos,3));
    this.pGeo.setAttribute("color",new THREE.BufferAttribute(this.pCol,3));
    const sprite=makeTex("particle",64,64,(g)=>{ const gr=g.createRadialGradient(32,32,2,32,32,30);
      gr.addColorStop(0,"rgba(255,255,255,1)"); gr.addColorStop(.55,"rgba(255,255,255,.95)");
      gr.addColorStop(1,"rgba(255,255,255,0)"); g.fillStyle=gr; g.beginPath(); g.arc(32,32,30,0,7); g.fill(); });
    const pts=new THREE.Points(this.pGeo,new THREE.PointsMaterial({size:.2,map:sprite,vertexColors:true,transparent:true,opacity:.95,depthWrite:false}));
    pts.frustumCulled=false; this.scene.add(pts);
    // falling snow
    this.weather=null;
    if(w.snow){ const n=500,pos=new Float32Array(n*3);
      for(let i=0;i<n;i++){ pos[i*3]=rand(-18,18); pos[i*3+1]=rand(0,16); pos[i*3+2]=rand(-55,10); }
      const gg=new THREE.BufferGeometry(); gg.setAttribute("position",new THREE.BufferAttribute(pos,3));
      this.weather=new THREE.Points(gg,new THREE.PointsMaterial({color:"#ffffff",size:.16,map:sprite,transparent:true,opacity:.9,depthWrite:false}));
      this.weather.frustumCulled=false; this.scene.add(this.weather); }
    // actors
    this.playerRoot=new THREE.Group(); this.scene.add(this.playerRoot);
    this.buildPlayer();
    this.inspector=this.buildPerson({id:"insp",name:"Inspector",cat:"",price:0,skin:"#e8a878",hair:"#4a3728",style:"uniform",
      top:"#24406e",bottom:"#1b2c4e",shoes:"#22201e",accent:"#f2c94c",pack:"#16243f",
      bonus:{type:"coins",value:0,label:""},desc:""} as CharacterDef,{inspector:true});
    this.inspector.root.scale.setScalar(1.09); this.scene.add(this.inspector.root);
    this.dog=this.buildDog(); this.scene.add(this.dog.root);
    // scenery fill
    this.sceneryZ=18; this.seg=0;
    while(this.sceneryZ>-124){ this.spawnSegment(this.sceneryZ); this.sceneryZ-=11; }
    this.resetMenuProps();
  }

  private scrollPlane(wid:number,len:number,tex:THREE.Texture,tile:number,x:number,y:number,z=-52,repX=1){
    const t=tex.clone(); t.needsUpdate=true; t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.repeat.set(repX,len/tile);
    const m=new THREE.Mesh(new THREE.PlaneGeometry(wid,len),new THREE.MeshStandardMaterial({map:t,roughness:.95}));
    m.rotation.x=-Math.PI/2; m.position.set(x,y,z); m.receiveShadow=true; this.scene.add(m);
    this.scroll.push({tex:t,tile,axis:"y",dir:1}); return m;
  }
  private buildTrack(w:WorldDef){
    this.scrollPlane(130,190,groundTex(w),13,0,-.04,-52,10);
    if(w.sea){ const seaTex=makeTex("sea",256,256,(g)=>{ g.fillStyle="#1899c2"; g.fillRect(0,0,256,256);
        const R=seeded(8); for(let i=0;i<130;i++){ g.strokeStyle=i%3?"rgba(255,255,255,.65)":"rgba(125,220,240,.8)"; g.lineWidth=2.5;
          const x=R()*256,y=R()*256; g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x+14,y-5,x+30,y); g.stroke(); } });
      const sea=this.scrollPlane(46,190,seaTex,12,33,.02,-52,4); (sea.material as any).roughness=.35;
      this.scrollPlane(3.4,190,concreteTex(w),7,11.4,.05,-52,1); }
    this.scrollPlane(9.6,190,ballastTex(w),5.5,0,.02,-52,2);
    // platforms + safety lines + edge
    [-1,1].forEach(s=>{
      this.scrollPlane(2.5,190,concreteTex(w),6.5,s*5.95,.17,-52,1);
      const edge=box(.22,.19,190,shade(w.platform,-.18),s*4.72,.08,-52); edge.receiveShadow=true; this.scene.add(edge);
      const line=new THREE.Mesh(new THREE.PlaneGeometry(.24,190),
        new THREE.MeshStandardMaterial({color:w.future?"#22d3ee":"#f2c94c",roughness:.7,emissive:w.future?"#0e7490":"#000000"}));
      line.rotation.x=-Math.PI/2; line.position.set(s*5.05,.185,-52); this.scene.add(line);
      // retaining wall with graffiti (not on the beach)
      if(!(w.sea&&s>0)){
        const t=wallTex(w).clone(); t.needsUpdate=true; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(190/13,1);
        const wall=new THREE.Mesh(new THREE.PlaneGeometry(190,1.35),new THREE.MeshStandardMaterial({map:t,roughness:.9}));
        wall.rotation.y=s<0?Math.PI/2:-Math.PI/2; wall.position.set(s*7.35,.82,-52); this.scene.add(wall);
        this.scroll.push({tex:t,tile:13,axis:"x",dir:s<0?1:-1});
        this.scene.add(box(.3,.14,190,w.snow?"#ffffff":shade(w.platform,-.1),s*7.35,1.55,-52));
      }
    });
    // sleepers (instanced, scrolled by modulo) + polished rails
    const slGeo=boxGeo(1.95,.1,.4);
    const slMat=mat(w.future?"#2b3763":w.snow?"#5a4a3c":"#4c3a2c",.95);
    const per=132, inst=new THREE.InstancedMesh(slGeo,slMat,per*3);
    const d=new THREE.Object3D(); let idx=0;
    LANES.forEach(x=>{ for(let i=0;i<per;i++){ d.position.set(x,.07,14-i*.95); d.updateMatrix(); inst.setMatrixAt(idx++,d.matrix); } });
    inst.receiveShadow=true; this.scene.add(inst); this.sleepers=inst;
    LANES.forEach(x=>[-.72,.72].forEach(o=>{
      const rail=new THREE.Mesh(boxGeo(.085,.13,190),
        new THREE.MeshStandardMaterial({color:w.future?"#67e8f9":"#c7cedb",roughness:.22,metalness:.9,emissive:w.future?"#155e75":"#000000"}));
      rail.position.set(x+o,.16,-52); this.scene.add(rail);
      this.scene.add(box(.16,.05,190,"#3c4450",x+o,.09,-52));
    }));
    // overhead catenary wires
    if(!w.future) LANES.forEach(x=>{
      const wire=mesh(cylGeo(.016,.016,190,5),mat("#2b323c"),x,7.3,-52); wire.rotation.x=Math.PI/2; this.scene.add(wire);
    });
  }

  // ── scenery segments ──
  private building(w:WorldDef,s:number){
    const g=new THREE.Group();
    const ci=Math.floor(rand(0,w.buildings.length)), variant=Math.floor(rand(0,3));
    const h=Math.round((w.future?rand(13,26):w.sea?rand(5,9.5):rand(7,16))*2)/2;
    const wid=pick([6.5,7.5,8.5]), dep=pick([8.6,9.4,10.2]);
    const fac=texMat(facadeTex(w,ci,variant)), facF=texMat(flipped(facadeTex(w,ci,variant),`facf${w.id}${ci}-${variant}`));
    const plain=mat(shade(w.buildings[ci],-.05));
    const roofM=mat(pick(w.roofs));
    const b=new THREE.Mesh(boxGeo(wid,h,dep),fac); void facF; void roofM; void plain;
    b.position.y=h/2; g.add(b);
    g.add(box(wid+.35,.34,dep+.35,pick(w.roofs),0,h+.1,0));
    if(w.snow) g.add(box(wid+.5,.2,dep+.5,"#ffffff",0,h+.34,0));
    if(w.future){ const neon=pick(["#22d3ee","#f471b5","#a3e635","#fbbf24"]);
      g.add(mesh(boxGeo(.14,h,.14),glowMat(neon),-s*(wid/2+.05),h/2,dep/2-.2));
      g.add(mesh(boxGeo(wid+.4,.14,dep+.4),glowMat(neon),0,h+.32,0));
      if(Math.random()>.5){ const ring=mesh(new THREE.TorusGeometry(rand(1.2,2),.06,8,36),glowMat(neon),-s*(wid/2+1.6),h*.72,0);
        ring.rotation.y=Math.PI/2; ring.name="holo"; g.add(ring); }
    } else if(w.industrial&&Math.random()>.45){
      const ch=mesh(cylGeo(.55,.75,rand(7,12),12),mat("#8a5a44"),rand(-2,2),h+4.5,rand(-3,3)); g.add(ch);
      g.add(mesh(cylGeo(.68,.68,.5,12),mat("#5d4536"),ch.position.x,h+9.2,ch.position.z));
    } else if(Math.random()>.55){ // rooftop life: water tower / AC / billboard
      if(Math.random()>.55){ const tx=rand(-2,2),tz=rand(-3,3);
        [[-0.8,-0.8],[0.8,-0.8],[-0.8,0.8],[0.8,0.8]].forEach(([x,z])=>g.add(box(.14,1.6,.14,"#4a4038",tx+x,h+.8,tz+z)));
        const tank=mesh(cylGeo(1.25,1.25,2,16),mat("#a97a56"),tx,h+2.6,tz); g.add(tank);
        g.add(mesh(coneGeo(1.45,1,16),mat("#6d4a34"),tx,h+4.1,tz));
      } else g.add(box(1.8,.9,1.8,"#9aa4ae",rand(-2,2),h+.6,rand(-3,3)));
    }
    g.position.x=s*(10.1+wid/2+rand(0,1.4));
    return g;
  }
  private tree(w:WorldDef){
    const g=new THREE.Group();
    if(w.sea){ // palm
      let x=0,y=0; const lean=rand(-.4,.4);
      for(let i=0;i<5;i++){ const t=mesh(cylGeo(.11,.15,1.1,8),mat("#9a7a56"),x,y+.5,0); t.rotation.z=lean*.4; g.add(t); x+=lean*.35; y+=1; }
      for(let i=0;i<8;i++){ const a=i/8*Math.PI*2;
        const f=mesh(coneGeo(.34,2.6,6),mat(i%2?"#2e8b62":"#37a36f",.9,0,true),x+Math.cos(a)*1,y+.35,Math.sin(a)*1);
        f.rotation.set(Math.sin(a)*1.15,0,-Math.cos(a)*1.15); f.scale.y=1; g.add(f); }
      g.add(sph(.2,"#7a5a34",x+.2,y-.15,.15),sph(.17,"#7a5a34",x-.18,y-.2,-.1));
    } else if(w.snow||Math.random()>.72){ // pine
      g.add(mesh(cylGeo(.13,.19,1.2,8),mat(w.trunk),0,.6,0));
      let y=1.1,r=1.25;
      for(let i=0;i<4;i++){ g.add(mesh(coneGeo(r,1.7,10),mat(shade(w.tree,(i%2)*.04),.95,0,true),0,y+.8,0));
        if(w.snow) g.add(mesh(coneGeo(r*.72,.8,10),mat("#ffffff",.95,0,true),0,y+1.25,0));
        y+=.95; r*=.76; }
    } else {
      const trunk=mesh(cylGeo(.14,.24,2.2,8),mat(w.trunk),0,1.1,0); g.add(trunk);
      [[0,3.4,0,1.5],[.9,2.7,.3,1],[-.9,2.8,-.2,1.05],[.2,4.3,-.4,1.05],[-.4,2.5,.6,.85]].forEach(([x,y,z,r],i)=>{
        const c=mesh(new THREE.IcosahedronGeometry(r,1),mat(shade(w.tree,(i%3-1)*.05),.95,0,true),x,y,z);
        c.scale.y=.88; g.add(c); });
      if(w.future) g.add(mesh(new THREE.TorusGeometry(1.7,.05,8,30),glowMat("#2dd4bf"),0,3.4,0)).children;
    }
    g.scale.setScalar(rand(.85,1.3));
    return g;
  }
  private lamp(w:WorldDef,s:number){
    const g=new THREE.Group();
    g.add(mesh(cylGeo(.06,.09,4.6,8),mat(w.future?"#2b3763":w.lamp,.6,.5),0,2.3,0));
    g.add(mesh(cylGeo(.2,.28,.5,10),mat(w.lamp,.6,.5),0,.25,0));
    const arm=box(1.3,.09,.09,w.lamp,-s*.6,4.55,0); g.add(arm);
    g.add(box(.55,.13,.26,"#232a32",-s*1.2,4.5,0));
    const bulb=sph(.15,"#fff3c4",-s*1.2,4.38,0); (bulb as THREE.Mesh).material=glowMat(w.future?"#67e8f9":"#ffe9b0"); g.add(bulb);
    if(w.night||w.snow){ const cone=mesh(coneGeo(1.5,4.2,18),
      new THREE.MeshBasicMaterial({color:"#ffe9b0",transparent:true,opacity:.10,depthWrite:false,side:THREE.DoubleSide}),-s*1.2,2.3,0);
      g.add(cone); }
    return g;
  }
  private billboard(){
    const g=new THREE.Group();
    [-1.7,1.7].forEach(x=>g.add(mesh(cylGeo(.09,.09,3.4,8),mat("#3c4450",.6,.6),x,1.7,0)));
    const board=new THREE.Mesh(boxGeo(4.6,2.3,.16),mat("#232a32")); board.position.y=4.4; g.add(board);
    const ad=new THREE.Mesh(new THREE.PlaneGeometry(4.4,2.1),
      new THREE.MeshStandardMaterial({map:adTex(Math.floor(rand(0,6))),roughness:.6,emissive:"#ffffff",emissiveIntensity:.14,emissiveMap:adTex(0)}));
    (ad.material as any).emissiveMap=(ad.material as any).map;
    ad.position.set(0,4.4,.1); g.add(ad);
    [-1.5,0,1.5].forEach(x=>{ const l=sph(.09,"#fff3c4",x,5.75,.35); (l as any).material=glowMat("#ffe9b0"); g.add(l); });
    return g;
  }
  private station(w:WorldDef,s:number){
    const g=new THREE.Group();
    const names:any={city:"SUNSET YARD",industrial:"IRONWORKS",beach:"CORAL BAY",snow:"FROSTFALL",future:"NEON CENTRAL"};
    // canopy
    const roof=box(2.9,.16,10.5,w.future?"#252f5e":w.sea?"#0f9b8e":"#37475a",s*6.1,4.15,0,true); g.add(roof);
    g.add(box(3.1,.1,10.7,w.snow?"#ffffff":w.future?"#22d3ee":"#f2c94c",s*6.1,4.3,0));
    for(let z=-4.6;z<=4.6;z+=2.3){ g.add(mesh(cylGeo(.07,.07,4,8),mat("#2f3a4a",.5,.6),s*7.2,2,z));
      const brace=box(1.5,.08,.08,"#2f3a4a",s*6.6,3.75,z); brace.rotation.z=s*.5; g.add(brace); }
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.6,.95),
      new THREE.MeshStandardMaterial({map:signTex(names[w.id],w.future?"#0d1430":"#15324f",w.future?"#22d3ee":"#ffffff"),side:THREE.DoubleSide}));
    sign.position.set(s*5.6,3.45,0); sign.rotation.y=s<0?Math.PI/2:-Math.PI/2; g.add(sign);
    // benches, vending, luggage, clock
    [-3,2.6].forEach(z=>{ const b=new THREE.Group();
      b.add(box(.6,.1,2,"#8a5a34",0,.55,0),box(.1,.55,2,"#8a5a34",s*.3,.95,0),
        box(.55,.5,.12,"#2f3a4a",0,.25,-.85),box(.55,.5,.12,"#2f3a4a",0,.25,.85));
      b.position.set(s*6.7,0,z); g.add(b); });
    const vend=new THREE.Mesh(boxGeo(.8,1.9,1.1),texMat(adTex(0))); vend.position.set(s*7,1.05,.6); g.add(vend);
    g.add(box(.55,.75,.3,"#c94f42",s*6.2,.55,-1.2,true),box(.45,.55,.26,"#1d6fb8",s*6.2,1.2,-1.2,true));
    const clock=new THREE.Group();
    clock.add(mesh(cylGeo(.05,.05,1,8),mat("#2f3a4a"),0,.5,0));
    const face=mesh(cylGeo(.48,.48,.12,24),mat("#fff7e8"),0,0,0); face.rotation.z=Math.PI/2; clock.add(face);
    const rim=mesh(new THREE.TorusGeometry(.48,.06,8,28),mat("#15324f"),0,0,0); rim.rotation.y=Math.PI/2; clock.add(rim);
    const hand=box(.03,.36,.05,"#111827",s*-.08,.1,0); hand.rotation.x=.7; clock.add(hand);
    clock.position.set(s*5.7,3,4.4); g.add(clock);
    return g;
  }
  private spawnSegment(z:number){
    const w=this.cfg.world, g=new THREE.Group(); g.position.z=z;
    const i=this.seg++;
    const isStation=i%7===3, isBridge=i%9===5, isTunnel=i%17===10;
    [-1,1].forEach(s=>{
      if(!(w.sea&&s>0&&Math.random()>.25)) g.add(this.building(w,s));
      if(isStation&&s===(i%14<7?-1:1)) g.add(this.station(w,s));
      else {
        const r=Math.random();
        if(w.sea&&s>0){ // beach side
          if(r>.35){ const t=this.tree(w); t.position.set(rand(8.6,10.5),0,rand(-4,4)); g.add(t); }
          if(Math.random()>.45){ const u=new THREE.Group();
            u.add(mesh(cylGeo(.04,.04,2.2,6),mat("#e8e2d4"),0,1.1,0));
            const can=mesh(coneGeo(1.5,.55,12),mat(pick(["#ff7a59","#0fb5a3","#f2c94c","#f472b6"])),0,2.3,0); u.add(can);
            u.add(box(1.7,.08,.8,"#ffffff",0,.08,.8)); u.position.set(rand(10,14),0,rand(-5,5)); u.rotation.z=.1; g.add(u); }
        } else if(r<.34){ const t=this.tree(w); t.position.set(s*rand(8.3,9.4),0,rand(-4.5,4.5)); g.add(t);
          if(Math.random()>.5){ const t2=this.tree(w); t2.position.set(s*rand(8.3,9.6),0,rand(-5,5)); g.add(t2); } }
        else if(r<.52){ const b=this.billboard(); b.position.set(s*9.4,0,rand(-3,3)); b.rotation.y=-s*.38; g.add(b); }
        else if(r<.68&&w.industrial){ // container stacks / crane
          for(let k=0;k<Math.floor(rand(2,5));k++){
            const c=new THREE.Mesh(boxGeo(2.4,2.3,6),texMat(containerTex(pick(["#b45309","#1d6fb8","#166534","#8a3b2e","#52616b"]))));
            c.position.set(s*rand(9,10.5),1.15+Math.floor(k/2)*2.35,(k%2)*1.2-2); c.castShadow=true; g.add(c); }
        }
        else if(r<.82){ // crates, barrels, cable spools
          const cl=new THREE.Group();
          for(let k=0;k<3;k++){ const c=new THREE.Mesh(boxGeo(.95,.95,.95),texMat(crateTex()));
            c.position.set(rand(-.6,.6),.48+Math.floor(k/2)*.95,rand(-.8,.8)); c.rotation.y=rand(0,1); c.castShadow=true; cl.add(c); }
          cl.add(mesh(cylGeo(.34,.34,.95,14),mat(pick(["#1d6fb8","#c94f42","#52616b"]),.6,.3),1,.48,0));
          cl.position.set(s*8.4,0,rand(-4,4)); g.add(cl);
        }
        else if(w.snow){ const sm=new THREE.Group(); // snowman
          sm.add(sph(.62,"#ffffff",0,.55,0),sph(.45,"#ffffff",0,1.35,0),sph(.32,"#ffffff",0,1.98,0));
          const nose=mesh(coneGeo(.07,.42,8),mat("#f97316"),-s*.36,1.98,0); nose.rotation.z=s*Math.PI/2; sm.add(nose);
          sm.add(mesh(cylGeo(.34,.34,.07,14),mat("#1f2937"),0,2.26,0),mesh(cylGeo(.23,.23,.34,14),mat("#1f2937"),0,2.45,0));
          sm.add(mesh(new THREE.TorusGeometry(.3,.09,8,18),mat("#c94f42"),0,1.72,0)).children;
          sm.children[sm.children.length-1].rotation.x=Math.PI/2;
          sm.position.set(s*8.6,0,rand(-4,4)); g.add(sm);
        }
        if(i%2===0){ const l=this.lamp(w,s); l.position.set(s*7.7,0,5); g.add(l); }
      }
    });
    if(i%4===1&&!isBridge){ // signal gantry
      [-1,1].forEach(s=>{ g.add(mesh(cylGeo(.09,.12,6.4,8),mat("#39434e",.55,.6),s*4.6,3.2,0));
        g.add(box(.7,.3,.7,"#39434e",s*4.6,.15,0)); });
      g.add(box(9.6,.22,.22,"#39434e",0,6.3,0),box(9.6,.12,.12,"#2b323c",0,5.8,0));
      for(let x=-4.4;x<=4.4;x+=1.25){ const d=box(.07,.6,.07,"#2b323c",x,6.05,0); d.rotation.z=.6; g.add(d); }
      LANES.forEach((x,k)=>{ g.add(box(.42,.95,.24,"#141a21",x,5.35,0));
        const on=(i+k)%3!==0;
        const r=sph(.11,"#ff4444",x,5.62,.15); (r as any).material=glowMat(on?"#3a1512":"#ff3b30"); g.add(r);
        const gr=sph(.11,"#2ee66b",x,5.1,.15); (gr as any).material=glowMat(on?"#2ee66b":"#12351e"); g.add(gr); });
    }
    if(isBridge){ // road bridge with parapet + a car
      [-1,1].forEach(s=>{ g.add(box(1.1,7.4,2.6,shade(w.platform,-.12),s*5.4,3.7,0,true));
        g.add(box(1.5,.6,3,shade(w.platform,-.2),s*5.4,7.2,0)); });
      g.add(box(30,.7,4.6,shade(w.platform,-.06),0,7.8,0));
      g.add(box(30,.12,4,"#333a44",0,8.2,0));
      [-1.7,0,1.7].forEach(z=>g.add(box(30,.5,.24,"#39434e",0,7.35,z)));
      for(let x=-10;x<=10;x+=2.5) g.add(box(.22,.5,4.4,"#2b323c",x,7.35,0));
      [-2.15,2.15].forEach(z=>{ g.add(box(30,.75,.2,w.future?"#22d3ee":shade(w.platform,-.15),0,8.6,z)); });
      const bridgeSign=new THREE.Mesh(new THREE.PlaneGeometry(5.4,1),
        new THREE.MeshStandardMaterial({map:signTex(w.future?"SECTOR 7 ✦ MAGLEV":"RAIL RUSH LINE",w.future?"#0d1430":"#15324f",w.future?"#22d3ee":"#f2c94c")}));
      bridgeSign.position.set(0,7.75,2.36); g.add(bridgeSign);
      if(Math.random()>.3){ const car=new THREE.Group(); const cc=pick(["#d8443a","#1d6fb8","#f2c94c","#e2e8f0","#0f9b8e"]);
        const body=box(3.4,.75,1.6,cc,0,.65,0,true); car.add(body);
        car.add(box(1.8,.65,1.45,"#22364c",-.1,1.3,0));
        [[-1.2,-.82],[1.2,-.82],[-1.2,.82],[1.2,.82]].forEach(([x,z])=>{
          const wh=mesh(cylGeo(.38,.38,.22,16),mat("#15181d"),x,.38,z); wh.rotation.x=Math.PI/2; car.add(wh); });
        car.add(mesh(boxGeo(.1,.2,1.3),glowMat("#fff3b0"),1.72,.72,0));
        car.position.set(rand(-9,9),8.25,rand(-.9,.9)); car.name="car"; g.add(car); }
    }
    if(isTunnel){ // covered station / tunnel ribs with lights
      for(let k=0;k<4;k++){ const zz=-7+k*4.7;
        const arch=mesh(new THREE.TorusGeometry(6.6,.135,8,26,Math.PI),
          mat(w.future?"#2b3763":"#6d7a86",.5,.55),0,.4,zz);
        g.add(arch);
        [-4.4,0,4.4].forEach(x=>{ const y=Math.sqrt(Math.max(1,6.6*6.6-x*x))+.2;
          const l=sph(.13,"#ffe9b0",x,y-.35,zz); (l as any).material=glowMat(w.future?"#22d3ee":"#ffe9b0"); g.add(l); });
        if(w.future) g.add(mesh(new THREE.TorusGeometry(6.3,.05,6,26,Math.PI),glowMat("#f471b5"),0,.4,zz));
      }
      [-1,1].forEach(s=>g.add(box(.3,2.4,15,w.future?"#1a2247":"#6b5d54",s*6.5,1.2,0)));
      const tSign=new THREE.Mesh(new THREE.PlaneGeometry(4.2,.85),
        new THREE.MeshStandardMaterial({map:signTex(w.future?"TUNNEL 09":"OLD TUNNEL","#15324f","#f2c94c")}));
      tSign.position.set(0,7.1,7.2); g.add(tSign);
    }
    this.sceneryGroup.add(g); this.scenery.push(g);
  }

  // ═══════════════════ PEOPLE ═══════════════════
  private buildPerson(def:CharacterDef,opts:{inspector?:boolean}={}):Rig{
    const outfit=opts.inspector?{top:null,accent:null,shoes:null}:this.cfg.outfit;
    const top=outfit.top??def.top, accent=outfit.accent??def.accent, shoeC=outfit.shoes??def.shoes;
    const root=new THREE.Group(), body=new THREE.Group(); body.position.y=.9; root.add(body);
    const big=opts.inspector?1.22:1;
    // pelvis + torso (tapered, jacket, belt, stripe)
    body.add(box(.42*big,.26,.29,def.bottom,0,.0,0,true));
    const torso=mesh(cylGeo(.235*big,.27*big,.56,18),mat(top),0,.3,0,true); torso.scale.z=.72; torso.castShadow=true; body.add(torso);
    if(opts.inspector){ const belly=sph(.27,top,0,.16,-.1,true); belly.scale.set(1.05,1,0.95); body.add(belly); }
    const belt=mesh(cylGeo(.275*big,.285*big,.1,18),mat("#26201c"),0,.05,0); belt.scale.z=.74; body.add(belt);
    body.add(box(.12,.08,.03,"#f2c94c",0,.05,-.21*big));
    const stripe=mesh(cylGeo(.262*big,.27*big,.09,18),mat(accent),0,.18,0); stripe.scale.z=.73; body.add(stripe);
    const collar=mesh(new THREE.TorusGeometry(.15,.055,8,18),mat(accent),0,.59,0); collar.rotation.x=Math.PI/2; body.add(collar);
    // chest detail: zip + badge / number
    body.add(box(.035,.42,.02,shade(top,-.25),0,.34,-.185*big));
    if(opts.inspector){ const badge=mesh(cylGeo(.055,.055,.025,6),mat("#f2c94c",.3,.8),-.13,.44,-.18);
      badge.rotation.x=Math.PI/2; body.add(badge);
      body.add(box(.16,.2,.07,"#141a21",.24,.5,-.12)); // radio
      const ant=mesh(cylGeo(.012,.012,.3,5),mat("#141a21"),.29,.72,-.12); body.add(ant);
      [-1,1].forEach(s=>body.add(box(.17,.05,.2,"#f2c94c",s*.3,.57,0))); // epaulettes
    } else if(def.robot){ const core=sph(.085,accent,0,.36,-.19); (core as any).material=glowMat(accent); body.add(core);
      body.add(mesh(new THREE.TorusGeometry(.12,.025,8,20),mat("#94a3b8",.35,.8),0,.36,-.19)); }
    // backpack with spray can / inspector has a satchel
    const pack=new THREE.Group();
    if(!opts.inspector){
      const bp=box(.4,.48,.19,def.pack,0,0,0,true); pack.add(bp);
      pack.add(box(.42,.14,.21,shade(def.pack,-.12),0,.2,0));
      pack.add(box(.28,.24,.07,accent,0,-.08,.13));
      pack.add(box(.3,.05,.05,"#26201c",0,.13,.12));
      const can=mesh(cylGeo(.055,.055,.2,12),mat("#d8dee6",.3,.8),.26,.14,.04); pack.add(can);
      pack.add(mesh(cylGeo(.058,.058,.07,12),mat("#ff5347"),.26,.27,.04));
      [-1,1].forEach(s=>{ const st=box(.09,.4,.03,shade(def.pack,-.15),s*.16,.08,-.14); pack.add(st); });
      pack.position.set(0,.3,.25);
    } else {
      pack.add(box(.3,.36,.13,"#3a2c22",0,0,0,true));
      pack.add(box(.32,.1,.15,"#2a1f18",0,.15,0));
      pack.position.set(-.34,-.02,.12); pack.rotation.z=.1;
    }
    body.add(pack);
    // limbs
    const shoes:THREE.Object3D[]=[];
    const makeArm=(s:number)=>{
      const sh=new THREE.Group(); sh.position.set(s*.30*big,.5,0); body.add(sh);
      sh.add(sph(.115*big,top,0,0,0,true));
      const up=cap(.088*big,.17,top,0,-.15,0); sh.add(up);
      const el=new THREE.Group(); el.position.y=-.31; sh.add(el);
      el.add(cap(.07, .15,def.robot?"#94a3b8":def.skin,0,-.13,0));
      if(def.robot) el.add(sph(.085,"#64748b",0,0,0));
      const hand=sph(.082,def.robot?"#cbd5e1":def.skin,0,-.31,0,true); el.add(hand);
      if(!opts.inspector&&s>0){ const band=mesh(cylGeo(.082,.082,.07,12),mat(accent),0,-.24,0); el.add(band); }
      return {sh,el};
    };
    const makeLeg=(s:number)=>{
      const hip=new THREE.Group(); hip.position.set(s*.14,-.03,0); body.add(hip);
      hip.add(cap(.115*big,.24,def.bottom,0,-.19,0));
      const knee=new THREE.Group(); knee.position.y=-.41; hip.add(knee);
      knee.add(cap(.088,.22,opts.inspector?def.bottom:def.bottom,0,-.17,0));
      knee.add(mesh(cylGeo(.095,.1,.09,12),mat(accent),0,-.34,0)); // sock cuff
      const shoe=new THREE.Group(); shoe.position.set(0,-.43,-.04); knee.add(shoe);
      shoe.add(box(.155,.095,.3,shoeC,0,0,-.02,true));
      shoe.add(box(.17,.05,.325,"#f4f1ea",0,-.055,-.02));
      const toe=sph(.085,shoeC,0,.01,-.19); toe.scale.set(.95,.65,1); shoe.add(toe);
      shoe.add(box(.17,.04,.1,accent,0,.05,-.08));
      shoes.push(shoe);
      return {hip,knee};
    };
    const aL=makeArm(-1),aR=makeArm(1),lL=makeLeg(-1),lR=makeLeg(1);
    // head
    const head=new THREE.Group(); head.position.y=.58; body.add(head);
    head.add(mesh(cylGeo(.07,.085,.14,10),mat(def.robot?"#64748b":def.skin),0,.0,0));
    if(def.robot){
      const skull=box(.38,.36,.35,"#d7dee8",0,.24,0,true); head.add(skull);
      head.add(box(.4,.08,.37,def.accent,0,.44,0));
      const face=box(.31,.22,.03,"#0d1526",0,.25,-.185); head.add(face);
      [-1,1].forEach(s=>{ const e=sph(.045,accent,s*.08,.28,-.21); (e as any).material=glowMat(accent); head.add(e);
        const ear=mesh(cylGeo(.09,.09,.06,14),mat("#94a3b8",.35,.8),s*.21,.24,0); ear.rotation.z=Math.PI/2; head.add(ear); });
      head.add(box(.12,.025,.02,accent,0,.16,-.21));
      head.add(mesh(cylGeo(.014,.014,.26,6),mat("#94a3b8",.3,.8),.12,.6,0));
      const tip=sph(.05,accent,.12,.75,0); (tip as any).material=glowMat(accent); head.add(tip);
      head.add(box(.3,.2,.04,"#94a3b8",0,.25,.185));
    } else {
      const skull=sph(.215,def.skin,0,.24,0,true); skull.scale.set(.94,1.05,.98); head.add(skull);
      [-1,1].forEach(s=>{ head.add(sph(.055,def.skin,s*.2,.22,0));
        head.add(sph(.032,"#1b140f",s*.078,.27,-.2));
        const brow=box(.09,.025,.02,def.hair,s*.08,.345,-.2); brow.rotation.z=s*(opts.inspector?-.4:-.12); head.add(brow); });
      head.add(sph(.035,shade(def.skin,-.06),0,.2,-.215));
      const mouth=mesh(new THREE.TorusGeometry(.055,.014,6,14,Math.PI),mat("#7c3f2e"),0,.14,-.2);
      mouth.rotation.z=opts.inspector?0:Math.PI; head.add(mouth);
      if(opts.inspector){ [-1,1].forEach(s=>{ const m=cap(.045,.1,"#4a3728",s*.07,.165,-.2);
        m.rotation.z=s*1.25; head.add(m); }); // moustache
        head.add(box(.3,.03,.02,"#4a3728",0,.1,-.19)); }
      this.addHair(head,def,accent,top,opts);
    }
    return {root,body,head,armL:aL.sh,armR:aR.sh,foreL:aL.el,foreR:aR.el,
      legL:lL.hip,legR:lR.hip,shinL:lL.knee,shinR:lR.knee,pack,phase:rand(0,6),shoes};
  }
  private addHair(head:THREE.Group,def:CharacterDef,accent:string,top:string,_opts:any){
    const hairC=def.hair, style=def.style;
    const capHair=(r=.228,col=hairC,tilt=.42,theta=2.15)=>{
      const h=mesh(new THREE.SphereGeometry(r,22,16,0,Math.PI*2,0,theta),mat(col,.92),0,.255,.012,true);
      h.rotation.x=tilt; h.scale.set(.97,1.05,1); head.add(h); return h; };
    if(style==="uniform"){
      capHair(.22,hairC,.5,1.7);
      const hat=new THREE.Group(); hat.position.y=.4; head.add(hat);
      const crown=mesh(cylGeo(.23,.2,.17,20),mat("#24406e"),0,.06,0,true); hat.add(crown);
      hat.add(mesh(cylGeo(.215,.215,.06,20),mat("#f2c94c"),0,-.02,0));
      const brim=box(.34,.035,.24,"#141c30",0,-.05,-.26); brim.rotation.x=.12; hat.add(brim);
      const b=mesh(cylGeo(.06,.06,.03,6),mat("#f2c94c",.3,.8),0,.07,-.22); b.rotation.x=Math.PI/2; hat.add(b);
      return;
    }
    if(style==="hood"){
      const h=mesh(new THREE.SphereGeometry(.27,22,16,0,Math.PI*2,0,2.5),mat(top,.95),0,.26,.05,true);
      h.rotation.x=.55; head.add(h);
      head.add(mesh(new THREE.TorusGeometry(.21,.05,8,20),mat(accent),0,.22,-.06)).children;
      head.children[head.children.length-1].rotation.x=.25;
      const tail=cap(.09,.2,top,0,.06,.26); tail.rotation.x=.7; head.add(tail); return;
    }
    capHair();
    if(style==="cap"){ // backwards cap
      const h=mesh(new THREE.SphereGeometry(.242,22,14,0,Math.PI*2,0,1.55),mat(def.pack,.9),0,.28,.01,true);
      h.rotation.x=.18; head.add(h);
      head.add(sph(.05,accent,0,.51,.05));
      const brim=box(.3,.035,.26,accent,0,.34,.3); brim.rotation.x=-.15; head.add(brim);
      head.add(box(.2,.09,.03,"#26201c",0,.36,-.22));
    } else if(style==="visor"){
      head.add(mesh(cylGeo(.225,.225,.09,20),mat(accent),0,.4,0));
      const brim=box(.32,.03,.24,accent,0,.37,-.28); brim.rotation.x=.16; head.add(brim);
    } else if(style==="beanie"){
      const h=mesh(new THREE.SphereGeometry(.245,22,14,0,Math.PI*2,0,1.9),mat(accent,.95),0,.27,.01,true);
      h.rotation.x=.3; head.add(h);
      const rim=mesh(new THREE.TorusGeometry(.22,.055,8,20),mat(shade(accent,-.12)),0,.33,0);
      rim.rotation.x=Math.PI/2-.3; head.add(rim);
      head.add(sph(.09,"#ffffff",0,.56,.1));
    } else if(style==="helmet"){
      const h=mesh(new THREE.SphereGeometry(.26,24,16,0,Math.PI*2,0,2.0),mat(accent,.35,.25),0,.27,.01,true);
      h.rotation.x=.3; head.add(h);
      head.add(box(.09,.05,.5,"#f4f1ea",0,.52,.03));
      const visor=mesh(new THREE.SphereGeometry(.235,20,12,-.9,1.8,.9,1.1),
        new THREE.MeshStandardMaterial({color:"#22364c",roughness:.15,metalness:.4}),0,.25,-.015);
      visor.rotation.y=Math.PI; head.add(visor);
    } else if(style==="crown"){
      const cr=new THREE.Group(); cr.position.y=.47; cr.rotation.x=.1; head.add(cr);
      cr.add(mesh(cylGeo(.2,.17,.15,18),mat("#f2c94c",.25,.9),0,0,0,true));
      for(let i=0;i<7;i++){ const a=i/7*Math.PI*2;
        cr.add(mesh(coneGeo(.055,.17,6),mat("#f2c94c",.25,.9),Math.cos(a)*.18,.15,Math.sin(a)*.18));
        const j=sph(.04,i%2?"#e11d48":"#0ea5e9",Math.cos(a)*.2,0,Math.sin(a)*.2); cr.add(j); }
    } else if(style==="bun"){ head.add(sph(.13,hairC,0,.52,.14,true));
      head.add(mesh(new THREE.TorusGeometry(.09,.035,8,16),mat(accent),0,.47,.12)); }
    else if(style==="pony"){ const p=cap(.09,.34,hairC,0,.22,.28); p.rotation.x=.35; head.add(p);
      head.add(sph(.07,accent,0,.46,.17)); }
    else if(style==="long"){ const back=cap(.19,.4,hairC,0,.02,.17); back.scale.set(1.1,1,.55); head.add(back);
      [-1,1].forEach(s=>{ const st=cap(.06,.26,hairC,s*.19,.08,-.02); head.add(st); }); }
    else if(style==="bob"){ const back=cap(.2,.2,hairC,0,.12,.13); back.scale.set(1.12,1,.7); head.add(back);
      [-1,1].forEach(s=>head.add(cap(.075,.18,hairC,s*.2,.12,-.04))); }
    else if(style==="afro"){ for(let i=0;i<12;i++){ const a=i/12*Math.PI*2;
      head.add(sph(.13,hairC,Math.cos(a)*.15,.42+((i%3)*.05),Math.sin(a)*.15+.03,true)); }
      head.add(sph(.17,hairC,0,.52,.03,true)); }
    else if(style==="mohawk"){ for(let i=0;i<6;i++){ const c=mesh(coneGeo(.09,.3-i*.015,6),mat("#e11d48",.9),0,.52,-.16+i*.07);
      c.scale.x=.4; c.rotation.x=-.25+i*.1; head.add(c); } }
    else if(style==="catears"){ [-1,1].forEach(s=>{ const e=mesh(coneGeo(.11,.24,8),mat(hairC),s*.15,.53,.02,true);
      e.rotation.z=-s*.25; e.scale.z=.6; head.add(e);
      const inn=mesh(coneGeo(.06,.15,8),mat("#f9a8d4"),s*.15,.52,-.03); inn.rotation.z=-s*.25; inn.scale.z=.5; head.add(inn); }); }
    else { for(let i=0;i<6;i++){ const a=(i/5-.5)*1.6; // spikes
      const c=mesh(coneGeo(.085,.26,7),mat(hairC,.92),Math.sin(a)*.16,.5,Math.cos(a)*.06+.02,true);
      c.rotation.set(-.3,0,-a*.55); head.add(c); } }
  }
  private buildDog(){
    const root=new THREE.Group(), body=new THREE.Group(); body.position.y=.52; root.add(body);
    const torso=cap(.21,.42,"#e8e0d0",0,0,0); torso.rotation.x=Math.PI/2; body.add(torso);
    const patch=sph(.2,"#8a5a34",.08,.08,.1); patch.scale.set(.7,.75,1.1); body.add(patch);
    const head=new THREE.Group(); head.position.set(0,.2,-.48); body.add(head);
    head.add(sph(.19,"#e8e0d0",0,0,0,true));
    const snout=box(.18,.15,.24,"#f4ecdc",0,-.05,-.19); head.add(snout);
    head.add(sph(.06,"#22201e",0,-.02,-.32));
    const tongue=box(.09,.02,.18,"#f28ba8",0,-.15,-.24); tongue.rotation.x=.35; head.add(tongue);
    const spot=sph(.11,"#8a5a34",.1,.08,-.1); spot.scale.set(.8,.9,.8); head.add(spot);
    [-1,1].forEach(s=>head.add(sph(.035,"#1b140f",s*.085,.06,-.17)));
    const ears:THREE.Group[]=[];
    [-1,1].forEach(s=>{ const e=new THREE.Group(); e.position.set(s*.15,.15,.02); head.add(e);
      const ear=cap(.07,.16,"#6d4526",s*.05,-.13,0); ear.scale.z=.55; e.add(ear); ears.push(e); });
    const collar=mesh(new THREE.TorusGeometry(.17,.04,8,18),mat("#c94f42"),0,.1,-.36);
    collar.rotation.x=.5; body.add(collar);
    body.add(sph(.05,"#f2c94c",0,-.08,-.42));
    const tail=new THREE.Group(); tail.position.set(0,.14,.46); body.add(tail);
    const t=cap(.055,.3,"#e8e0d0",0,.16,.08); t.rotation.x=-.6; tail.add(t);
    tail.add(sph(.07,"#8a5a34",0,.32,.2));
    const legs:THREE.Group[]=[];
    [[-.14,-.34],[.14,-.34],[-.14,.36],[.14,.36]].forEach(([x,z])=>{
      const l=new THREE.Group(); l.position.set(x,-.14,z); body.add(l);
      l.add(cap(.06,.2,"#e8e0d0",0,-.15,0));
      l.add(box(.11,.07,.18,"#f4ecdc",0,-.36,-.03)); legs.push(l); });
    return {root,body,head,ears,tail,legs,phase:2};
  }

  private buildPlayer(){
    while(this.playerRoot.children.length) this.playerRoot.remove(this.playerRoot.children[0]);
    this.rig=this.buildPerson(this.cfg.char); this.rig.root.scale.setScalar(1.07);
    this.playerRoot.add(this.rig.root);
    // hoverboard: extruded deck with painted art, thrusters, glow rim
    const b=this.cfg.board;
    this.boardMesh=new THREE.Group();
    const shape=new THREE.Shape();
    shape.moveTo(0,.92); shape.bezierCurveTo(.3,.88,.34,.4,.32,-.1);
    shape.bezierCurveTo(.3,-.6,.2,-.88,0,-.9); shape.bezierCurveTo(-.2,-.88,-.3,-.6,-.32,-.1);
    shape.bezierCurveTo(-.34,.4,-.3,.88,0,.92);
    const deckGeo=new THREE.ExtrudeGeometry(shape,{depth:.07,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:2,curveSegments:18});
    deckGeo.rotateX(-Math.PI/2);
    const bt=boardTexture(b).clone(); bt.needsUpdate=true; bt.repeat.set(1/.72,1/1.9); bt.offset.set(.5,.5);
    const deck=new THREE.Mesh(deckGeo,new THREE.MeshStandardMaterial({map:bt,roughness:.35,metalness:.15}));
    deck.castShadow=true; this.boardMesh.add(deck);
    const under=mesh(new THREE.TorusGeometry(.5,.035,8,32),glowMat(b.glow),0,-.05,0);
    under.rotation.x=Math.PI/2; under.scale.set(.62,1.7,1); this.boardMesh.add(under);
    [-1,1].forEach(s=>{ const th=mesh(cylGeo(.09,.12,.3,12),mat("#39434e",.35,.8),s*.17,-.03,.82);
      th.rotation.x=Math.PI/2; this.boardMesh.add(th);
      const fl=mesh(coneGeo(.085,.5,12),new THREE.MeshBasicMaterial({color:b.glow,transparent:true,opacity:.85}),s*.17,-.03,1.2);
      fl.rotation.x=Math.PI/2; fl.name="thruster"; this.boardMesh.add(fl); });
    const lightDisc=mesh(new THREE.CircleGeometry(.75,24),
      new THREE.MeshBasicMaterial({color:b.glow,transparent:true,opacity:.28,depthWrite:false}),0,-.15,0);
    lightDisc.rotation.x=-Math.PI/2; lightDisc.scale.set(.7,1.5,1); this.boardMesh.add(lightDisc);
    this.boardMesh.position.y=.14; this.boardMesh.visible=false;
    this.playerRoot.add(this.boardMesh);
    // jetpack
    this.jetMesh=new THREE.Group(); this.jetFlames=[];
    this.jetMesh.add(box(.42,.52,.16,"#39434e",0,0,0,true));
    [-1,1].forEach(s=>{
      this.jetMesh.add(mesh(cylGeo(.115,.115,.58,16),mat("#d8dee6",.25,.85),s*.16,.04,.1,true));
      const capTop=sph(.115,"#f97316",s*.16,.36,.1); this.jetMesh.add(capTop);
      this.jetMesh.add(mesh(cylGeo(.12,.12,.1,16),mat("#f97316"),s*.16,-.08,.1));
      this.jetMesh.add(mesh(coneGeo(.12,.18,14),mat("#232a32",.4,.7),s*.16,-.34,.1)).children;
      this.jetMesh.children[this.jetMesh.children.length-1].rotation.x=Math.PI;
      const flame=new THREE.Mesh(coneGeo(.13,1.1,14),
        new THREE.MeshBasicMaterial({color:"#ffb703",transparent:true,opacity:.92}));
      flame.position.set(s*.16,-1.0,.1); flame.rotation.x=Math.PI; this.jetMesh.add(flame); this.jetFlames.push(flame);
      const core=new THREE.Mesh(coneGeo(.07,.7,12),new THREE.MeshBasicMaterial({color:"#fff3b0"}));
      core.position.set(s*.16,-.85,.1); core.rotation.x=Math.PI; this.jetMesh.add(core);
    });
    this.jetMesh.add(sph(.07,"#2ee66b",0,.34,.16));
    this.jetMesh.position.set(0,.34,.26); this.jetMesh.visible=false;
    this.rig.body.add(this.jetMesh);
    // pogo stick
    this.pogoMesh=new THREE.Group();
    this.pogoMesh.add(mesh(cylGeo(.035,.035,1.25,10),mat("#c7cedb",.25,.9),0,.68,0));
    this.pogoMesh.add(mesh(cylGeo(.06,.06,.5,12),mat("#a855f7"),0,.42,0));
    for(let i=0;i<5;i++){ const sp=mesh(new THREE.TorusGeometry(.09,.02,6,16),mat("#39434e",.35,.8),0,.12+i*.07,0);
      sp.rotation.x=Math.PI/2; this.pogoMesh.add(sp); }
    this.pogoMesh.add(sph(.09,"#232a32",0,.05,0));
    [-1,1].forEach(s=>{ this.pogoMesh.add(box(.22,.05,.3,"#232a32",s*.16,.36,0));
      const h=mesh(cylGeo(.03,.03,.3,8),mat("#232a32"),s*.16,1.28,0); h.rotation.z=Math.PI/2; this.pogoMesh.add(h); });
    this.pogoMesh.visible=false; this.playerRoot.add(this.pogoMesh);
    // magnet ring + 2x star
    this.magnetRing=mesh(new THREE.TorusGeometry(1.05,.045,8,40),
      new THREE.MeshBasicMaterial({color:"#ff5a4e",transparent:true,opacity:.85}),0,1,0);
    this.magnetRing.rotation.x=Math.PI/2; this.magnetRing.visible=false; this.playerRoot.add(this.magnetRing);
    this.starMesh=new THREE.Group();
    const star=this.starMesh3D(.3,"#ffd23f"); this.starMesh.add(star);
    this.starMesh.position.y=2.35; this.starMesh.visible=false; this.playerRoot.add(this.starMesh);
  }
  private starMesh3D(r:number,color:string){
    const s=new THREE.Shape();
    for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, rad=i%2?r*.48:r;
      i?s.lineTo(Math.cos(a)*rad,-Math.sin(a)*rad):s.moveTo(Math.cos(a)*rad,-Math.sin(a)*rad); }
    s.closePath();
    const g=new THREE.ExtrudeGeometry(s,{depth:.1,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:1});
    return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.25,metalness:.65,emissive:"#7a5200"}));
  }

  // ═══════════════════ TRAINS & OBSTACLES ═══════════════════
  private buildTrain(len:number,oncoming=false){
    const w=this.cfg.world, g=new THREE.Group();
    const ci=Math.floor(rand(0,w.trains.length));
    const color=w.trains[ci], accent=w.accents[ci%w.accents.length];
    const variant=this.trainVariant++;
    const cars=Math.max(1,Math.round(len/8.5)), carLen=len/cars;
    for(let c=0;c<cars;c++){
      const car=new THREE.Group(); car.position.z=len/2-carLen/2-c*carLen;
      const side=texMat(trainSideTex(w,color,accent,variant+c),.5);
      const sideF=side;
      const front=texMat(trainFrontTex(w,color,accent,oncoming&&c===0),.5);
      const back=texMat(trainFrontTex(w,color,accent,false),.5);
      const bodyH=2.18;
      const body=new THREE.Mesh(boxGeo(2.02,bodyH,carLen-.35),
        [side,sideF,texMat(roofTex(w),.7),mat("#232a32"),c===0?front:mat("#232a32"),c===cars-1?back:mat("#232a32")]);
      body.position.y=.48+bodyH/2; body.castShadow=true; body.receiveShadow=true; car.add(body);
      // rounded roof shoulders + pantograph (clear of the running line)
      [-1,1].forEach(s=>{ const sh=mesh(cylGeo(.14,.14,carLen-.4,10),mat(w.snow?"#dbe6ee":"#6d7781",.6,.3),s*.94,ROOF-.05,0);
        sh.rotation.x=Math.PI/2; car.add(sh); });
      if(!w.future&&c%2===0){ const p=new THREE.Group(); p.position.set(0,ROOF,carLen*.28);
        [-1,1].forEach(s=>{ const a=box(.05,1.15,.05,"#39434e",s*.5,.55,0); a.rotation.z=s*.48; p.add(a);
          const b2=box(.05,1.15,.05,"#39434e",s*.5,.55,0); b2.rotation.z=-s*.48; p.add(b2); });
        p.add(box(1.5,.07,.3,"#232a32",0,1.12,0)); car.add(p); }
      // bogies + wheels
      [-1,1].forEach(e=>{ const bz=e*(carLen/2-1.5);
        car.add(box(1.7,.34,2.5,"#1c2129",0,.3,bz));
        [-.8,.8].forEach(dz=>[-.72,.72].forEach(x=>{
          const wh=mesh(cylGeo(.4,.4,.14,18),mat("#2b323c",.35,.8),x,.4,bz+dz);
          wh.rotation.z=Math.PI/2; car.add(wh);
        })); });
      car.add(box(1.5,.3,carLen-2,"#232a32",0,.34,0)); // underframe tanks
      if(c===0){ // cab: headlights, coupler, plow
        [-.68,.68].forEach(x=>{ const l=sph(.14,"#fff3b0",x,1.05,carLen/2-.1);
          (l as any).material=glowMat(oncoming?"#fff7cc":"#e8e2d4"); car.add(l);
          if(oncoming){ const beam=mesh(coneGeo(1.1,7,18),
            new THREE.MeshBasicMaterial({color:"#fff3b0",transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide}),
            x,.9,carLen/2+3.4); beam.rotation.x=-Math.PI/2; car.add(beam); } });
        car.add(box(.3,.24,.6,"#1c2129",0,.55,carLen/2));
        const plow=box(1.9,.55,.14,"#39434e",0,.32,carLen/2-.05); plow.rotation.x=.5; car.add(plow);
      }
      g.add(car);
      if(c<cars-1){ const bellows=box(1.7,1.9,.4,"#232a32",0,1.5,len/2-(c+1)*carLen); g.add(bellows); }
    }
    if(w.future){ const glowStrip=mesh(boxGeo(2.2,.08,len),glowMat(accent),0,.18,0); g.add(glowStrip);
      g.position.y=.22; }
    return g;
  }
  private buildRamp(){
    const g=new THREE.Group(), L=5.4;
    const ang=Math.atan2(ROOF-.12,L);
    const tread=makeTex("ramp",256,256,(g)=>{ g.fillStyle="#46525e"; g.fillRect(0,0,256,256);
      for(let y=8;y<256;y+=26){ g.fillStyle="#333e49"; g.fillRect(18,y,220,9);
        g.fillStyle="rgba(255,255,255,.22)"; g.fillRect(18,y,220,2.5); }
      g.fillStyle="#f2c94c"; g.fillRect(0,0,20,256); g.fillRect(236,0,20,256);
      g.fillStyle="#14213d"; for(let y=0;y<256;y+=32){ g.fillRect(0,y,20,15); g.fillRect(236,y+16,20,15); }
      g.fillStyle="#f2c94c"; [70,150].forEach(y=>{ g.beginPath(); g.moveTo(128,y-26);
        g.lineTo(178,y+12); g.lineTo(148,y+12); g.lineTo(148,y+34); g.lineTo(108,y+34);
        g.lineTo(108,y+12); g.lineTo(78,y+12); g.closePath(); g.fill(); }); });
    const slab=new THREE.Mesh(boxGeo(1.9,.14,Math.hypot(L,ROOF)+.3),
      [mat("#52616b"),mat("#52616b"),texMat(tread,.65),mat("#39434e"),mat("#f2c94c"),mat("#39434e")]);
    slab.position.y=ROOF/2; slab.rotation.x=ang; slab.castShadow=true; slab.receiveShadow=true; g.add(slab);
    [-1,1].forEach(s=>{
      const rail=box(.09,.3,Math.hypot(L,ROOF), "#f2c94c",s*.93,ROOF/2+.18,0); rail.rotation.x=ang; g.add(rail);
      for(let i=0;i<4;i++){ const f=i/3, h=.2+f*(ROOF-.3);
        g.add(box(.12,h,.12,"#39434e",s*.85,h/2,L/2-.4-f*(L-.8))); }
    });
    g.add(box(1.9,.5,.3,"#39434e",0,.25,L/2+.05));
    const arrows=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.8),
      new THREE.MeshStandardMaterial({map:signTex("▲ ▲ ▲","#f2c94c","#15324f"),transparent:false}));
    arrows.position.set(0,.62,L/2+.22); arrows.rotation.x=-.25; g.add(arrows);
    return g;
  }
  private buildBarrier(){
    const g=new THREE.Group(), v=Math.random();
    if(v<.5){ // works barrier
      [-1,1].forEach(s=>{ [-1,1].forEach(f=>{ const leg=box(.08,1.05,.08,"#39434e",s*.78,.5,f*.24);
        leg.rotation.x=f*.42; g.add(leg); }); g.add(box(.3,.08,.7,"#232a32",s*.78,.04,0)); });
      const board=new THREE.Mesh(boxGeo(1.85,.42,.08),
        [mat("#e8e2d4"),mat("#e8e2d4"),mat("#e8e2d4"),mat("#e8e2d4"),texMat(stripeTex("#ff6a1a","#fff7e8"),.6),texMat(stripeTex("#ff6a1a","#fff7e8"),.6)]);
      board.position.y=.88; board.castShadow=true; g.add(board);
      g.add(box(1.7,.1,.06,"#39434e",0,.38,0));
      const lamp=sph(.1,"#ffb703",0,1.22,0); (lamp as any).material=glowMat("#ffb703"); lamp.name="blink"; g.add(lamp);
      g.add(box(.08,.18,.08,"#232a32",0,1.08,0));
    } else if(v<.8){ // cones + toolbox
      [-.65,0,.65].forEach((x,i)=>{ const c=new THREE.Group(); c.position.set(x,0,(i%2)*.2-.1);
        c.add(box(.44,.06,.44,"#d84e12",0,.03,0));
        c.add(mesh(coneGeo(.24,.78,16),mat("#ff6a1a",.7),0,.44,0,true));
        c.add(mesh(cylGeo(.155,.19,.16,16),mat("#fff7e8"),0,.46,0)); g.add(c); });
      g.add(box(.7,.36,.4,"#1d6fb8",.1,.18,.42,true));
      g.add(box(.4,.07,.08,"#15324f",.1,.42,.42));
    } else { // luggage cart
      g.add(box(1.6,.1,.8,"#7d8791",0,.42,0,true));
      [[-.65,-.3],[.65,-.3],[-.65,.3],[.65,.3]].forEach(([x,z])=>{
        const wh=mesh(cylGeo(.19,.19,.09,14),mat("#1c2129"),x,.19,z); wh.rotation.x=Math.PI/2; g.add(wh); });
      [-1,1].forEach(s=>g.add(mesh(cylGeo(.035,.035,1,8),mat("#39434e",.4,.7),s*.78,.9,.36)));
      const hd=mesh(cylGeo(.035,.035,1.56,8),mat("#39434e",.4,.7),0,1.4,.36); hd.rotation.z=Math.PI/2; g.add(hd);
      g.add(box(.72,.55,.55,"#c94f42",-.35,.75,0,true),box(.6,.45,.5,"#1d6fb8",.4,.7,0,true),
        box(.5,.3,.4,"#f2c94c",-.3,1.18,0,true));
    }
    return g;
  }
  private buildOverhead(){
    const g=new THREE.Group();
    [-1,1].forEach(s=>{ g.add(mesh(cylGeo(.07,.09,2.5,10),mat("#39434e",.5,.6),s*1.02,1.25,0,true));
      g.add(box(.42,.14,.42,"#232a32",s*1.02,.07,0));
      const brace=box(.07,1.1,.07,"#39434e",s*1.02,.7,.3); brace.rotation.x=.6; g.add(brace); });
    const panel=new THREE.Mesh(boxGeo(2.1,1.05,.12),
      [mat("#39434e"),mat("#39434e"),mat("#39434e"),mat("#39434e"),
       texMat(makeTex("lowbridge",384,192,(c)=>{ c.fillStyle="#15324f"; c.fillRect(0,0,384,192);
         c.fillStyle="#f2c94c"; for(let x=-30;x<400;x+=48){ c.beginPath(); c.moveTo(x,192); c.lineTo(x+22,158); c.lineTo(x+46,158); c.lineTo(x+24,192); c.fill(); }
         c.beginPath(); c.arc(64,76,46,0,7); c.fillStyle="#fff7e8"; c.fill(); c.lineWidth=9; c.strokeStyle="#d8443a"; c.stroke();
         c.fillStyle="#15324f"; c.font="900 34px Arial"; c.textAlign="center"; c.fillText("1.1m",64,88);
         c.fillStyle="#ffffff"; c.font="900 42px Arial"; c.textAlign="left"; c.fillText("LOW",136,72); c.fillText("SIGNAL",136,118);
         c.fillStyle="#f2c94c"; c.font="900 40px Arial"; c.fillText("▼",322,96); }),.6),
       mat("#2b323c")]);
    panel.position.y=1.78; panel.castShadow=true; g.add(panel);
    [-.6,.6].forEach(x=>{ const l=sph(.09,"#ff3b30",x,2.42,.1); (l as any).material=glowMat("#ff3b30"); l.name="blink"; g.add(l); });
    return g;
  }
  private buildTall(){
    const g=new THREE.Group(), v=Math.random(), w=this.cfg.world;
    if(v<.55){ // crate stack
      [[-.48,.5,0],[.5,.5,.1],[0,1.48,-.05],[-.4,1.44,.45]].forEach(([x,y,z],i)=>{
        if(i===3&&Math.random()>.5) return;
        const c=new THREE.Mesh(boxGeo(.98,.98,.98),texMat(crateTex()));
        c.position.set(x,y,z); c.rotation.y=rand(-.14,.14); c.castShadow=true; c.receiveShadow=true; g.add(c); });
      g.add(mesh(cylGeo(.32,.32,.92,14),mat("#1d6fb8",.55,.35),.78,.46,.55,true));
    } else if(v<.82){ // electrical cabinet + cable spool
      const cab=box(1.15,2.05,.7,w.future?"#252f5e":"#52616b",-.35,1.03,0,true); g.add(cab);
      g.add(box(.95,1.7,.05,shade(w.future?"#252f5e":"#52616b",-.08),-.35,1.05,.38));
      const warn=new THREE.Mesh(new THREE.PlaneGeometry(.55,.55),
        new THREE.MeshStandardMaterial({map:makeTex("volt",128,128,(c)=>{ c.fillStyle="#f2c94c";
          c.beginPath(); c.moveTo(64,8); c.lineTo(120,112); c.lineTo(8,112); c.closePath(); c.fill();
          c.lineWidth=7; c.strokeStyle="#111827"; c.stroke(); c.fillStyle="#111827";
          c.beginPath(); c.moveTo(72,36); c.lineTo(48,78); c.lineTo(64,78); c.lineTo(54,104); c.lineTo(84,66); c.lineTo(67,66); c.closePath(); c.fill(); })}));
      warn.position.set(-.35,1.5,.42); g.add(warn);
      [-.3,-.1,.1,.3].forEach((o,i)=>{ const l=sph(.045,i%2?"#2ee66b":"#ff3b30",-.35+o,1.92,.42);
        (l as any).material=glowMat(i%2?"#2ee66b":"#ff3b30"); g.add(l); });
      [-1,1].forEach(s=>{ const disc=mesh(cylGeo(.72,.72,.1,20),mat("#8a6a48",.9),.62,.72,s*.34);
        disc.rotation.x=Math.PI/2; disc.castShadow=true; g.add(disc); });
      const spool=mesh(cylGeo(.46,.46,.6,18),mat("#232a32"),.62,.72,0); spool.rotation.x=Math.PI/2; g.add(spool);
    } else { // buffer stop
      [-1,1].forEach(s=>{ const leg=box(.18,1.6,.18,"#5d4536",s*.7,.8,-.2,true); leg.rotation.x=-.45; g.add(leg);
        g.add(box(.18,.9,.18,"#5d4536",s*.7,.45,.3)); });
      const beam=new THREE.Mesh(boxGeo(1.9,.55,.3),
        [mat("#6d4f38"),mat("#6d4f38"),mat("#6d4f38"),mat("#6d4f38"),texMat(stripeTex("#d8443a","#fff7e8"),.65),mat("#6d4f38")]);
      beam.position.set(0,1.35,.25); beam.castShadow=true; g.add(beam);
      g.add(box(1.7,.3,1.1,"#4c3a2c",0,.15,0));
      [-.55,.55].forEach(x=>{ const bf=mesh(cylGeo(.24,.24,.2,16),mat("#39434e",.4,.7),x,1.35,.5);
        bf.rotation.x=Math.PI/2; g.add(bf); });
      const sign=new THREE.Mesh(new THREE.PlaneGeometry(.9,.45),
        new THREE.MeshStandardMaterial({map:signTex("STOP","#d8443a","#ffffff"),side:THREE.DoubleSide}));
      sign.position.set(0,2.05,.3); g.add(sign);
      g.add(mesh(cylGeo(.04,.04,.6,8),mat("#39434e"),0,1.8,.25));
    }
    return g;
  }
  private buildCoin(){
    const pooled=this.coinPool.pop(); if(pooled) return pooled;
    const g=new THREE.Group();
    const side=mat("#d99a0a",.28,.85), face:any=texMat(coinTex(),.3);
    if(!face.__glowing){ face.__glowing=1; face.emissive=new THREE.Color("#9a6a00");
      face.emissiveMap=coinTex(); face.emissiveIntensity=.42; }
    const c=new THREE.Mesh(cylGeo(.37,.37,.08,20),face); void side;
    c.rotation.x=Math.PI/2; g.add(c);
    return g;
  }
  private buildPickup(id:string){
    const g=new THREE.Group();
    const colors:any={jetpack:"#f97316",magnet:"#ef4444",sneakers:"#22c55e",multiplier:"#f59e0b",pogo:"#a855f7",key:"#f2c94c",box:"#8b5cf6"};
    const col=colors[id]??"#22d3ee";
    const halo=mesh(new THREE.TorusGeometry(.62,.035,8,32),glowMat(col),0,0,0);
    halo.name="halo"; g.add(halo);
    const disc=mesh(new THREE.CircleGeometry(.6,28),
      new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide}),0,0,-.05);
    g.add(disc);
    const item=new THREE.Group(); item.name="item"; g.add(item);
    if(id==="jetpack"){
      [-1,1].forEach(s=>{ item.add(mesh(cylGeo(.13,.13,.66,14),mat("#d8dee6",.25,.85),s*.17,0,0,true));
        item.add(sph(.13,"#f97316",s*.17,.36,0));
        item.add(mesh(coneGeo(.13,.2,12),mat("#232a32",.4,.7),s*.17,-.42,0)); });
      item.add(box(.2,.4,.14,"#f97316",0,0,-.08));
    } else if(id==="magnet"){
      const u=mesh(new THREE.TorusGeometry(.3,.115,12,26,Math.PI),mat("#d8443a",.35,.3),0,.08,0,true); item.add(u);
      [-1,1].forEach(s=>{ item.add(mesh(cylGeo(.115,.115,.34,14),mat("#d8443a",.35,.3),s*.3,-.08,0));
        item.add(mesh(cylGeo(.12,.12,.14,14),mat("#e8e2d4",.3,.6),s*.3,-.3,0)); });
    } else if(id==="sneakers"){
      [-1,1].forEach(s=>{ const sh=new THREE.Group(); sh.position.set(s*.18,-.05,s*.08); sh.rotation.y=s*.25;
        sh.add(box(.2,.14,.52,"#22c55e",0,.05,0,true)); sh.add(box(.22,.08,.56,"#ffffff",0,-.05,0));
        const toe=sph(.11,"#22c55e",0,.06,-.27); toe.scale.set(.9,.7,1); sh.add(toe);
        sh.add(box(.21,.2,.16,"#15803d",0,.16,.17));
        for(let i=0;i<3;i++){ const wing=mesh(coneGeo(.07,.4-i*.07,6),mat("#f2c94c"),s*.22,.12+i*.06,.2);
          wing.rotation.z=s*1.2; sh.add(wing); }
        item.add(sh); });
    } else if(id==="multiplier"){
      const star=this.starMesh3D(.44,"#ffd23f"); star.position.z=-.05; item.add(star);
      const label=new THREE.Mesh(new THREE.PlaneGeometry(.62,.34),
        new THREE.MeshBasicMaterial({map:makeTex("2x",160,88,(c)=>{ c.clearRect(0,0,160,88);
          c.fillStyle="#7c2d12"; c.font="900 66px Arial Black,Arial"; c.textAlign="center"; c.fillText("2×",80,68); }),transparent:true}));
      label.position.z=.12; item.add(label);
    } else if(id==="pogo"){
      item.rotation.z=.18;
      item.add(mesh(cylGeo(.04,.04,1.05,10),mat("#c7cedb",.25,.9),0,0,0));
      item.add(mesh(cylGeo(.07,.07,.42,12),mat("#a855f7"),0,-.12,0));
      [-1,1].forEach(s=>{ const h=mesh(cylGeo(.035,.035,.3,8),mat("#232a32"),s*.16,.52,0); h.rotation.z=Math.PI/2; item.add(h);
        item.add(box(.2,.05,.26,"#232a32",s*.15,-.28,0)); });
      item.add(sph(.1,"#a855f7",0,-.55,0));
    } else if(id==="key"){
      const ring=mesh(new THREE.TorusGeometry(.22,.06,10,24),mat("#f2c94c",.22,.9),0,.26,0,true); item.add(ring);
      item.add(mesh(cylGeo(.055,.055,.55,10),mat("#f2c94c",.22,.9),0,-.12,0));
      item.add(box(.18,.07,.06,"#f2c94c",.1,-.28,0),box(.14,.07,.06,"#f2c94c",.08,-.42,0));
    } else if(id==="box"){
      const b=new THREE.Mesh(boxGeo(.68,.68,.68),texMat(boxTex(),.55)); b.castShadow=true; item.add(b);
      [-1,1].forEach(s=>{ const bow=mesh(new THREE.TorusGeometry(.13,.05,8,18),mat("#f2c94c",.4,.5),s*.13,.42,0);
        bow.rotation.y=s*.6; item.add(bow); });
    }
    return g;
  }

  // ═══════════════════ SPAWNING (fair patterns) ═══════════════════
  private addEnt(e:Ent){ e.mesh.position.set(e.x,e.kind==="coin"||e.kind==="pickup"||e.kind==="token"?e.y:0,e.z);
    if(e.kind==="train"&&this.cfg.world.future) e.mesh.position.y=.22;
    this.entGroup.add(e.mesh); this.ents.push(e); return e; }
  private coin(lane:number,y:number,z:number){
    this.addEnt({kind:"coin",lane,x:LANES[lane+1],y,z,len:.5,mesh:this.buildCoin(),t:rand(0,6)});
  }
  private coinLine(lane:number,z:number,n:number,y=.9,step=1.7){
    for(let i=0;i<n;i++) this.coin(lane,y,z-i*step);
  }
  private coinArc(lane:number,z:number,baseY=.9,peak=2.4,n=7,span=8){
    for(let i=0;i<n;i++){ const f=i/(n-1);
      this.coin(lane,baseY+Math.sin(f*Math.PI)*(peak-baseY),z+span/2-f*span); }
  }
  private trainAt(lane:number,nearZ:number,lenRaw:number,opts:{ramp?:boolean;oncoming?:boolean;coins?:boolean}={}){
    const len=Math.round(lenRaw);
    if(opts.ramp) this.addEnt({kind:"ramp",lane,x:LANES[lane+1],y:0,z:nearZ+2.7,len:5.4,mesh:this.buildRamp()});
    const t=this.addEnt({kind:"train",lane,x:LANES[lane+1],y:0,z:nearZ-len/2,len,
      mesh:this.buildTrain(len,opts.oncoming),extra:opts.oncoming?3.2:0});
    if(opts.coins){ const n=Math.floor((len-3)/1.7);
      for(let i=0;i<n;i++) this.coin(lane,ROOF+.85,nearZ-2-i*1.7); }
    return t;
  }
  private obstacle(kind:string,lane:number,z:number){
    const meshObj=kind==="barrier"?this.buildBarrier():kind==="overhead"?this.buildOverhead():this.buildTall();
    return this.addEnt({kind,lane,x:LANES[lane+1],y:0,z,len:kind==="tall"?1.2:.7,mesh:meshObj});
  }
  private pickup(id:string,lane:number,z:number,y=1.25){
    this.addEnt({kind:"pickup",sub:id,lane,x:LANES[lane+1],y,z,len:.8,mesh:this.buildPickup(id),t:rand(0,6)});
  }
  private shuffled(){ return [-1,0,1].sort(()=>Math.random()-.5); }

  private spawnPattern(z0:number):number{
    const d=this.spawned;
    // scheduled goodies in the breathing room before the pattern
    if(d>this.nextPower){ this.nextPower=d+rand(240,380);
      this.pickup(pick(["jetpack","magnet","sneakers","multiplier","pogo","magnet","jetpack"]),pick([-1,0,1]),z0-2); }
    else if(d>this.nextToken){ this.nextToken=d+rand(170,260);
      const lane=pick([-1,0,1]);
      const g=new THREE.Group();
      const disc=new THREE.Mesh(cylGeo(.42,.42,.09,24),texMat(tokenTex(this.cfg.world),.4));
      disc.rotation.x=Math.PI/2; g.add(disc);
      g.add(mesh(new THREE.TorusGeometry(.55,.03,8,30),glowMat(this.cfg.world.tokenColor),0,0,0));
      this.addEnt({kind:"token",lane,x:LANES[lane+1],y:1.2,z:z0-2,len:.8,mesh:g,t:0});
    }
    else if(d>this.nextRare){ this.nextRare=d+rand(480,760);
      this.pickup(Math.random()>.45?"box":"key",pick([-1,0,1]),z0-2); }

    const hard=clamp(d/1400,0,1);
    const options:[string,number][]=[
      ["coins",10],["barrier",14],["overhead",11],["rampTrain",16],["train",12],
      ["tall",9],["slalom",9],["mixed",6+hard*7],["twoTrains",5+hard*8],
      ["oncoming",d>500?7+hard*6:0],["roofHop",d>700?7:0],["double",8+hard*6],
    ];
    let total=options.reduce((a,o)=>a+o[1],0), roll=Math.random()*total, kind="barrier";
    for(const [k,wt] of options){ roll-=wt; if(roll<=0){ kind=k; break; } }
    const L=this.shuffled();
    switch(kind){
      case "coins": {
        // zig-zag coin trail, pure reward
        let lane=L[0];
        for(let i=0;i<16;i++){ if(i%5===4) lane=clamp(lane+pick([-1,1]),-1,1);
          this.coin(lane,.9,z0-5-i*1.6); }
        return 34;
      }
      case "barrier": {
        this.obstacle("barrier",L[0],z0-8); this.coinArc(L[0],z0-8);
        if(Math.random()>.4) this.coinLine(L[1],z0-4,7);
        return 19;
      }
      case "double": {
        this.obstacle(Math.random()>.5?"barrier":"overhead",L[0],z0-8);
        this.obstacle(Math.random()>.5?"barrier":"tall",L[1],z0-8);
        this.coinLine(L[2],z0-3,9);
        return 20;
      }
      case "overhead": {
        this.obstacle("overhead",L[0],z0-8);
        for(let i=0;i<5;i++) this.coin(L[0],.5,z0-4.5-i*1.7); // slide coins
        if(Math.random()>.35) this.obstacle("barrier",L[1],z0-15);
        this.coinLine(L[2],z0-12,5);
        return 24;
      }
      case "tall": {
        this.obstacle("tall",L[0],z0-8);
        if(hard>.25) this.obstacle("tall",L[1],z0-16);
        this.coinLine(L[2],z0-4,10);
        return 25;
      }
      case "rampTrain": {
        const len=rand(16,22);
        this.trainAt(L[0],z0-9,len,{ramp:true,coins:true});
        this.coinLine(L[0],z0-1,3);
        if(Math.random()>.3) this.obstacle(pick(["barrier","overhead"]),L[1],z0-16);
        if(Math.random()>.55) this.obstacle("barrier",L[2],z0-26);
        return len+17;
      }
      case "train": {
        const len=rand(14,20);
        this.trainAt(L[0],z0-7,len,{coins:Math.random()>.5});
        this.coinLine(L[1],z0-4,9);
        if(Math.random()>.45) this.obstacle("barrier",L[2],z0-18);
        return len+14;
      }
      case "twoTrains": {
        const len1=rand(16,20), len2=rand(14,18);
        this.trainAt(L[0],z0-8,len1,{ramp:true,coins:true});
        this.trainAt(L[1],z0-14,len2,{coins:Math.random()>.5});
        this.coinLine(L[2],z0-4,8);
        if(hard>.4) this.obstacle("barrier",L[2],z0-24);
        return Math.max(len1+8,len2+14)+9;
      }
      case "oncoming": {
        const len=rand(17,21);
        this.trainAt(L[0],z0-14,len,{oncoming:true});
        this.coinLine(L[1],z0-4,7);
        // generous spacing — it is coming at you, after all
        return len+24;
      }
      case "roofHop": {
        this.trainAt(L[0],z0-9,16,{ramp:true,coins:true});
        this.coinArc(L[0],z0-27.5,ROOF+.9,ROOF+2.2,5,6);
        this.trainAt(L[0],z0-31,15,{coins:true});
        this.coinLine(L[1],z0-5,8);
        return 55;
      }
      case "slalom": {
        let lane=L[0];
        for(let i=0;i<4;i++){ this.obstacle(i%2?"barrier":"tall",lane,z0-8-i*8.5);
          const free=clamp(lane+(lane>=1?-1:lane<=-1?1:pick([-1,1])),-1,1);
          this.coinLine(free,z0-5-i*8.5,3);
          lane=free; }
        return 46;
      }
      default: { // mixed: jump one lane, slide another, third blocked
        this.obstacle("barrier",L[0],z0-9); this.coinArc(L[0],z0-9);
        this.obstacle("overhead",L[1],z0-9);
        this.obstacle("tall",L[2],z0-9);
        this.coinLine(L[1],z0-16,5,.5);
        return 24;
      }
    }
  }
  private scriptedOpening(){
    // hand-authored first 150m: coins → first jump → ramp → roof → magnet swarm
    this.coinLine(0,-12,7);
    this.obstacle("barrier",0,-31); this.coinArc(0,-31);
    this.coinLine(1,-38,5);
    this.trainAt(1,-52,19,{ramp:true,coins:true});
    this.obstacle("barrier",-1,-60);
    this.coinLine(0,-56,6);
    this.pickup("magnet",1,-84);
    [-1,0,1].forEach(l=>this.coinLine(l,-90,8,.9,1.8));
    this.obstacle("overhead",0,-112);
    for(let i=0;i<5;i++) this.coin(0,.5,-108-i*1.7);
    this.obstacle("tall",-1,-112);
    this.coinLine(1,-118,6);
    this.obstacle("barrier",1,-132); this.coinArc(1,-132);
    this.spawnZ=-142; this.spawned=142;
    this.nextPower=380; this.nextToken=210; this.nextRare=540;
  }

  // ═══════════════════ RUN CONTROL ═══════════════════
  startRun(){
    this.ents.forEach(e=>this.entGroup.remove(e.mesh)); this.ents=[];
    this.deco.forEach(d=>this.scene.remove(d.m)); this.deco=[];
    Object.assign(this,{lane:0,px:0,py:0,vy:0,grounded:true,slideT:0,distance:0,score:0,
      coinCount:0,coinBank:0,keys:0,boxes:0,tokens:0,boardT:0,boardHits:0,invuln:0,
      dangerT:0,slowT:0,stumbleT:0,revives:0,descent:false,flip:0});
    this.stats={coins:0,distance:0,leaps:0,trains:0,slides:0,boards:0,jetpacks:0,powerups:0,
      boxesFound:0,tokens:0,runs:1,jumps:0};
    this.powers.clear();
    this.charges=this.cfg.boardCharges;
    this.startT=6.5; this.inspZ=3.4; this.inspX=.55; this.dogX=-.95;
    this.mode="running";
    this.boardMesh.visible=false; this.jetMesh.visible=false; this.pogoMesh.visible=false;
    this.rig.pack.visible=true; this.playerRoot.rotation.set(0,0,0);
    this.scriptedOpening();
    audio.whistle(); setTimeout(()=>audio.bark(),350);
    this.pushHud();
  }
  toMenu(){
    this.mode="menu";
    this.ents.forEach(e=>this.entGroup.remove(e.mesh)); this.ents=[];
    this.powers.clear(); this.boardT=0; this.py=0; this.px=0; this.lane=0; this.slideT=0;
    this.boardMesh.visible=false; this.jetMesh.visible=false; this.pogoMesh.visible=false;
    this.magnetRing.visible=false; this.starMesh.visible=false; this.rig.pack.visible=true;
    this.playerRoot.rotation.set(0,0,0); this.inspZ=13;
    this.resetMenuProps();
  }
  private resetMenuProps(){
    this.deco.forEach(d=>this.scene.remove(d.m)); this.deco=[];
    const t1=this.buildTrain(20); t1.position.set(LANES[2],this.cfg.world.future?.22:0,-16);
    this.scene.add(t1); this.deco.push({m:t1,z:-16,v:1});
    const t2=this.buildTrain(17,true); t2.position.set(LANES[0],this.cfg.world.future?.22:0,-95);
    this.scene.add(t2); this.deco.push({m:t2,z:-95,v:2.4});
  }
  pause(){ if(this.mode==="running") this.mode="paused"; }
  resume(){ if(this.mode==="paused"){ this.mode="running"; this.last=performance.now(); } }
  revive(){
    this.revives++;
    // clear the track ahead so the save feels fair
    this.ents=this.ents.filter(e=>{
      const near=e.z+e.len/2, far=e.z-e.len/2;
      if(e.kind!=="coin"&&e.kind!=="pickup"&&near>-38&&far<10){ this.entGroup.remove(e.mesh); return false; }
      return true; });
    this.py=0; this.vy=0; this.grounded=true; this.slideT=0; this.invuln=2.6;
    this.dangerT=0; this.startT=0; this.inspZ=11; this.stumbleT=0; this.flip=0;
    this.playerRoot.rotation.set(0,0,0);
    this.mode="running"; this.last=performance.now();
    this.emit(this.px,1,0,44,["#22d3ee","#ffffff","#ffd23f"],5,.8,2,-4);
    audio.revive(); this.pushHud();
  }
  result():RunResult{
    this.stats.coins=this.coinCount; this.stats.distance=Math.floor(this.distance);
    this.stats.tokens=this.tokens; this.stats.boxesFound=this.boxes;
    return {score:Math.floor(this.score),coins:this.coinCount,distance:Math.floor(this.distance),
      keys:this.keys,boxes:this.boxes,tokens:this.tokens,reason:this.crashReason,stats:{...this.stats}};
  }

  // ── input ──
  move(dir:number){
    if(this.mode!=="running") return;
    const next=clamp(this.lane+dir,-1,1);
    if(next!==this.lane){ this.lane=next; this.tilt=dir; audio.swing(); }
  }
  jump(){
    if(this.mode!=="running"||this.powers.has("jetpack")||this.powers.has("pogo")) return;
    this.jumpBuffer=.14;
  }
  private doJump(second=false){
    const charJump=1+(this.cfg.char.bonus.type==="jump"?this.cfg.char.bonus.value:0);
    const sneakers=this.powers.has("sneakers");
    const boardSuper=this.boardT>0&&this.cfg.board.ability==="super";
    this.vy=(second?10.4:11.4)*charJump*(sneakers?1.3:1)*(boardSuper?1.2:1);
    this.grounded=false; this.slideT=0; this.coyote=0; this.jumpsUsed++;
    this.stats.jumps++;
    if(sneakers||second) this.flip=1;
    audio.jump(sneakers||boardSuper||second);
    this.emit(this.px,this.py+.15,0,10,["#ffffff","#d8cdb8"],2.4,.5,1,-6);
  }
  slide(){
    if(this.mode!=="running"||this.powers.has("jetpack")||this.powers.has("pogo")) return;
    if(!this.grounded){ this.vy=Math.min(this.vy,-21); this.slideQueued=true; }
    else this.startSlide();
  }
  private startSlide(){
    this.slideT=this.boardT>0&&this.cfg.board.ability==="slide"?1.05:.78;
    audio.slide();
    this.emit(this.px,.15,.4,12,["#e8dcc8","#c9b998"],2.6,.55,1.4,-3);
  }
  activateBoard(){
    if(this.mode!=="running") return;
    if(this.boardT>0||this.powers.has("jetpack")||this.powers.has("pogo")) return;
    if(this.charges<=0){ this.cb.onToast("No hoverboards left — grab a pack in the shop","warn"); audio.denied(); return; }
    this.charges--; this.cb.onBoardUsed();
    const lvl=this.cfg.upgrades.board??1;
    this.boardMax=this.boardT=8+(lvl-1)*1.2+(this.cfg.char.bonus.type==="board"?this.cfg.char.bonus.value:0);
    this.boardHits=this.cfg.board.ability==="armor"?2:1;
    this.boardMesh.visible=true; this.stats.boards++;
    if(!this.grounded) this.jumpsUsed=Math.min(this.jumpsUsed,1);
    audio.boardOn();
    this.emit(this.px,.3,0,30,[this.cfg.board.glow,"#ffffff"],4.5,.7,2,-2);
    this.cb.onToast(`${this.cfg.board.name} · ${ABILITY_LABEL[this.cfg.board.ability]}`,"board");
    this.pushHud();
  }

  // ── particles ──
  emit(x:number,y:number,z:number,n:number,colors:string[],speed=4,life=.7,up=2,grav=-9){
    const c=new THREE.Color();
    for(let i=0;i<n;i++){ const k=this.pHead; this.pHead=(this.pHead+1)%700;
      this.pPos.set([x+rand(-.2,.2),y+rand(-.2,.2),z+rand(-.2,.2)],k*3);
      const a=rand(0,Math.PI*2), r=rand(.3,1)*speed;
      this.pVel.set([Math.cos(a)*r,rand(0,up)+speed*.25,Math.sin(a)*r*.7+1.5],k*3);
      c.set(pick(colors)); this.pCol.set([c.r,c.g,c.b],k*3);
      this.pLife[k]=life*rand(.6,1.15); this.pGrav[k]=grav; }
  }
  private updateParticles(dt:number,worldV:number){
    for(let k=0;k<700;k++){ if(this.pLife[k]<=0) continue;
      this.pLife[k]-=dt;
      if(this.pLife[k]<=0){ this.pPos[k*3+1]=-999; continue; }
      this.pVel[k*3+1]+=this.pGrav[k]*dt;
      this.pPos[k*3]+=this.pVel[k*3]*dt;
      this.pPos[k*3+1]+=this.pVel[k*3+1]*dt;
      this.pPos[k*3+2]+=(this.pVel[k*3+2]+worldV*.55)*dt;
    }
    (this.pGeo.attributes.position as THREE.BufferAttribute).needsUpdate=true;
    (this.pGeo.attributes.color as THREE.BufferAttribute).needsUpdate=true;
  }

  // ═══════════════════ SIMULATION ═══════════════════
  private supportHeight(){
    let g=0;
    for(const e of this.ents){
      if(e.kind==="ramp"&&Math.abs(this.px-e.x)<1.02&&Math.abs(e.z)<=e.len/2+.2){
        const frac=clamp((e.z+e.len/2)/e.len,0,1);
        const h=frac*ROOF;
        if(this.py<=h+.55) g=Math.max(g,h);
      } else if(e.kind==="train"&&Math.abs(this.px-e.x)<1.0&&Math.abs(e.z)<=e.len/2){
        if(this.py>=ROOF-.42) g=Math.max(g,ROOF);
      }
    }
    return g;
  }
  private powerDuration(id:string){
    const base:any={jetpack:5,magnet:7,sneakers:7,multiplier:7,pogo:5};
    const step:any={jetpack:.8,magnet:1.2,sneakers:1.2,multiplier:1.2,pogo:.7};
    const lvl=this.cfg.upgrades[id]??1;
    let v=base[id]+(lvl-1)*step[id];
    if(this.cfg.char.bonus.type==="power") v*=1+this.cfg.char.bonus.value;
    return v;
  }
  private grantPower(id:string){
    const names:any={jetpack:"Jetpack!",magnet:"Coin Magnet!",sneakers:"Super Sneakers!",
      multiplier:"2× Score!",pogo:"Pogo Stick!"};
    this.stats.powerups++;
    if(id==="jetpack") this.stats.jetpacks++;
    const max=this.powerDuration(id);
    this.powers.set(id,{t:max,max});
    this.cb.onToast(names[id]??id,"power");
    if(id==="jetpack"){
      audio.jetpack(); this.slideT=0; this.grounded=false; this.descent=false;
      this.jetMesh.visible=true; this.rig.pack.visible=false;
      // aerial coin river with lane changes baked in
      let lane=this.lane;
      for(let i=0;i<52;i++){ if(i%13===12) lane=clamp(lane+pick([-1,1]),-1,1);
        this.coin(lane,6.35+Math.sin(i*.7)*.35,-16-i*2.1); }
      this.shake(.25);
    } else if(id==="pogo"){
      audio.power(); this.pogoMesh.visible=true; this.grounded=false; this.vy=15.5; this.slideT=0;
      let lane=this.lane;
      for(let i=0;i<24;i++){ if(i%8===7) lane=clamp(lane+pick([-1,1]),-1,1);
        this.coin(lane,2.6+Math.abs(Math.sin(i*1.15))*2.2,-14-i*2.4); }
    } else audio.power();
    this.emit(this.px,this.py+1.2,0,34,["#ffd23f","#ffffff","#22d3ee"],5,.8,3,-3);
    this.pushHud();
  }
  private endPower(id:string){
    if(id==="jetpack"){ this.jetMesh.visible=false; this.rig.pack.visible=true;
      this.descent=true; this.invuln=Math.max(this.invuln,2.2); this.vy=0; }
    if(id==="pogo"){ this.pogoMesh.visible=false; this.invuln=Math.max(this.invuln,1.4); }
  }
  private shake(a:number){ if(this.cfg.shake) this.shakeAmp=Math.max(this.shakeAmp,a); }

  private crash(reason:string){
    if(this.mode!=="running") return;
    this.mode="over"; this.overT=0; this.crashReason=reason;
    this.slideT=0; audio.crash(); setTimeout(()=>audio.whistle(),250);
    this.shake(.85);
    this.emit(this.px,this.py+1,0,50,["#ff6a1a","#ffd23f","#39434e","#ffffff"],7,1,4,-10);
    if(navigator.vibrate) navigator.vibrate(120);
  }
  private stumble(e:Ent,side=false){
    e.hit=true;
    if(this.boardT>0){ // board ploughs through light obstacles
      this.entGroup.remove(e.mesh); e.z=999;
      this.emit(this.px,1,0,30,["#ff6a1a","#fff7e8",this.cfg.board.glow],6,.8,4,-11);
      audio.boardBreak(); this.shake(.35); this.score+=150;
      return;
    }
    this.invuln=1.3; this.stumbleT=.6; this.slowT=.55; this.slideT=0;
    this.shake(.55); audio.stumble();
    this.emit(this.px,.8,0,22,["#e8dcc8","#ff6a1a"],4.5,.7,3,-9);
    if(navigator.vibrate) navigator.vibrate(50);
    if(!side){ this.entGroup.remove(e.mesh); e.z=999; }
    if(this.dangerT>0){ this.crash("Caught! The inspector grabbed you after one stumble too many."); return; }
    this.dangerT=6;
    audio.whistle(); setTimeout(()=>audio.bark(),200);
    this.cb.onToast("The inspector is right on your heels!","warn");
    this.pushHud();
  }
  private deadly(e:Ent,reason:string){
    if(this.boardT>0){
      this.boardHits--; e.hit=true; this.invuln=1.7; this.shake(.8);
      audio.boardBreak();
      this.emit(this.px,.6,0,48,[this.cfg.board.deck,this.cfg.board.glow,"#ffffff","#39434e"],7.5,1,5,-12);
      if(navigator.vibrate) navigator.vibrate(80);
      if(e.kind==="train"){ this.vy=12.5; this.grounded=false; this.flip=1; e.hit=false;
        this.cb.onToast("Board saved you — you're on the roof!","board"); }
      else { this.entGroup.remove(e.mesh); e.z=999; this.vy=Math.max(this.vy,7); this.grounded=false;
        this.cb.onToast("Your board took that hit!","board"); }
      if(this.boardHits<=0){ this.boardT=0; this.boardMesh.visible=false; }
      this.pushHud(); return;
    }
    if(this.powers.has("pogo")){ this.vy=15; this.grounded=false; e.hit=true; return; }
    this.crash(reason);
  }
  private collectCoin(e:Ent){
    e.z=999; this.entGroup.remove(e.mesh); this.coinPool.push(e.mesh);
    const bonus=this.cfg.char.bonus.type==="coins"?this.cfg.char.bonus.value:0;
    this.coinBank+=1+bonus;
    const whole=Math.floor(this.coinBank); this.coinBank-=whole; this.coinCount+=whole;
    this.score+=12*this.multiplier();
    audio.coin();
    this.emit(this.px,this.py+1.1,0,7,["#ffd23f","#fff3b0"],2.6,.5,2.4,-2);
    if(this.coinCount>0&&this.coinCount%100===0) this.cb.onToast(`${this.coinCount} coins!`,"coin");
  }
  private multiplier(){
    return this.cfg.baseMult*(this.powers.has("multiplier")?2:1);
  }

  private collide(){
    const flying=this.powers.has("jetpack");
    for(const e of this.ents){
      if(e.z>14||e.z<-30) continue;
      const dx=Math.abs(this.px-e.x);
      if(e.kind==="coin"){
        if(Math.abs(e.z)<.85&&dx<.8&&Math.abs((this.py+.95)-e.y)<1.25) this.collectCoin(e);
        continue;
      }
      if(e.kind==="pickup"||e.kind==="token"){
        if(Math.abs(e.z)<1&&dx<.95&&Math.abs((this.py+1)-e.y)<1.5){
          e.z=999; this.entGroup.remove(e.mesh);
          if(e.kind==="token"){ this.tokens++; this.score+=400*this.multiplier(); audio.key();
            this.cb.onToast(`${this.cfg.world.token} +1 · event token`,"token");
            this.emit(this.px,this.py+1.2,0,26,[this.cfg.world.tokenColor,"#ffffff"],4.5,.8,3,-3); }
          else if(e.sub==="key"){ this.keys++; audio.key(); this.cb.onToast("Key found!","key");
            this.emit(this.px,this.py+1.2,0,26,["#ffd23f","#ffffff"],4.5,.8,3,-3); }
          else if(e.sub==="box"){ this.boxes++; audio.box(); this.cb.onToast("Mystery Box! Open it after the run","box");
            this.emit(this.px,this.py+1.2,0,34,["#a855f7","#ffd23f","#ffffff"],5,.9,3,-3); }
          else this.grantPower(e.sub!);
          this.pushHud();
        }
        continue;
      }
      if(flying||e.kind==="ramp") continue;
      // passing stats
      if(!e.counted){
        if(e.kind==="train"&&e.z-e.len/2>1){ e.counted=true; this.stats.trains++; this.score+=60*this.multiplier(); }
        else if(e.kind==="barrier"&&e.z>1.2){ e.counted=true; if(dx<1.1&&this.py>.4) this.stats.leaps++; }
        else if(e.kind==="overhead"&&e.z>1.2){ e.counted=true; if(dx<1.1&&this.slideT>0) this.stats.slides++; }
      }
      if(e.hit||this.invuln>0) continue;
      const overlap=Math.abs(e.z)<e.len/2+.3;
      if(!overlap) continue;
      if(this.powers.has("pogo")&&(e.kind==="barrier"||e.kind==="overhead")&&dx<.9&&overlap){
        e.hit=true; this.vy=Math.max(this.vy,14); this.grounded=false;
        this.emit(this.px,1,0,18,["#a855f7","#ff6a1a"],4,.6,3,-8);
      }
      else if(e.kind==="barrier"&&dx<.84&&this.py<.72) this.stumble(e);
      else if(e.kind==="overhead"&&dx<.88&&this.slideT<=0&&this.py<2.15){
        if(this.powers.has("pogo")&&this.py>1.2) continue;
        this.stumble(e,true);
      }
      else if(e.kind==="tall"&&dx<.88&&this.py<1.95)
        this.deadly(e,"You ran straight into a trackside stack.");
      else if(e.kind==="train"&&dx<.98&&this.py<ROOF-.38){
        const nearEdge=e.z+e.len/2;
        if(nearEdge>2.2&&this.grounded){ // clipped the side: bounce off, inspector closes in
          const away=this.px>=e.x?1:-1;
          this.lane=clamp(e.lane+away,-1,1); this.tilt=away;
          this.stumble(e,true); e.hit=false;
        } else this.deadly(e,e.extra?"An oncoming express ended the run.":"You met a stationary train head-on.");
      }
      if(this.mode!=="running") return;
    }
  }

  private updateRun(dt:number){
    // timers
    this.startT=Math.max(0,this.startT-dt);
    this.dangerT=Math.max(0,this.dangerT-dt);
    this.invuln=Math.max(0,this.invuln-dt);
    this.stumbleT=Math.max(0,this.stumbleT-dt);
    this.slowT=Math.max(0,this.slowT-dt);
    for(const [id,p] of [...this.powers]){ p.t-=dt; if(p.t<=0){ this.powers.delete(id); this.endPower(id); this.pushHud(); } }
    if(this.boardT>0){ this.boardT-=dt;
      if(this.boardT<=0){ this.boardMesh.visible=false;
        this.emit(this.px,.3,0,18,[this.cfg.board.glow],3,.6,2,-2); this.pushHud(); } }
    // speed & score
    const boost=this.boardT>0&&this.cfg.board.ability==="boost"?1.13:1;
    this.speed=(12.5+Math.min(12,this.distance/210))*boost*(this.slowT>0?.68:1);
    const step=this.speed*dt;
    this.distance+=step;
    const scoreBonus=1+(this.cfg.char.bonus.type==="score"?this.cfg.char.bonus.value:0);
    this.score+=step*11*this.multiplier()*scoreBonus;
    // lateral
    const swift=this.boardT>0&&this.cfg.board.ability==="swift";
    this.px=damp(this.px,LANES[this.lane+1],swift?19:10.5,dt);
    this.tilt=damp(this.tilt,0,7,dt);
    // jumping with buffer + coyote time
    this.jumpBuffer=Math.max(0,this.jumpBuffer-dt);
    this.coyote=this.grounded?.11:Math.max(0,this.coyote-dt);
    if(this.jumpBuffer>0){
      if(this.grounded||this.coyote>0){ this.jumpBuffer=0; this.doJump(); }
      else if(this.boardT>0&&this.cfg.board.ability==="double"&&this.jumpsUsed<2){
        this.jumpBuffer=0; this.doJump(true);
        this.emit(this.px,this.py,.3,20,[this.cfg.board.glow,"#ffffff"],3.5,.6,1,-2); }
    }
    // vertical
    if(this.powers.has("jetpack")){
      this.py=damp(this.py,5.45,3.2,dt); this.vy=0; this.grounded=false; this.slideT=0;
      this.jetFlames.forEach((f)=>{ f.scale.set(1,rand(.8,1.35),1); });
      this.emit(this.px+rand(-.2,.2),this.py+.2,.6,3,["#f97316","#ffb703","#e8e2d4"],1.4,.7,-2,3);
    } else {
      const g=this.supportHeight();
      if(this.grounded){
        if(g<this.py-.4){ this.grounded=false; this.vy=0; }
        else this.py=g;
      }
      if(!this.grounded){
        let grav=30;
        if(this.boardT>0&&this.cfg.board.ability==="float"&&this.vy<0) grav=15;
        if(this.descent&&this.vy<-7) this.vy=-7; // jetpack parachute descent
        this.vy-=grav*dt; this.py+=this.vy*dt;
        const gg=this.supportHeight();
        if(this.py<=gg&&this.vy<=0){
          this.py=gg;
          if(this.powers.has("pogo")){ this.vy=15.5; audio.jump(true);
            this.emit(this.px,gg+.15,0,16,["#a855f7","#ffffff"],3.4,.6,2,-5); this.shake(.14); }
          else { this.grounded=true; this.jumpsUsed=0; this.descent=false; this.flip=0;
            this.emit(this.px,gg+.12,0,9,["#d8cdb8"],2.2,.45,1.2,-6);
            if(this.slideQueued){ this.slideQueued=false; this.startSlide(); } }
        }
        if(this.py<-2){ this.py=0; this.grounded=true; }
      }
    }
    this.slideT=Math.max(0,this.slideT-dt);
    // world movement
    this.moveWorld(step,dt);
    // magnet pulls coins in
    if(this.powers.has("magnet")){
      for(const e of this.ents) if(e.kind==="coin"&&e.z>-17&&e.z<3){
        const sp=dt*7;
        e.x=lerp(e.x,this.px,Math.min(1,sp)); e.y=lerp(e.y,this.py+1,Math.min(1,sp));
        e.z=lerp(e.z,0,Math.min(1,dt*4.5));
        e.mesh.position.set(e.x,e.y,e.z);
      }
    }
    this.collide();
    // spawn ahead
    this.spawnZ+=step;
    while(this.spawnZ>-132){ const len=this.spawnPattern(this.spawnZ); this.spawnZ-=len; this.spawned+=len; }
    // running dust + board trail
    this.dustT-=dt;
    if(this.dustT<=0){ this.dustT=.14;
      if(this.grounded&&this.boardT<=0) this.emit(this.px+rand(-.15,.15),this.py+.08,.35,2,["#d8cdb8"],.8,.55,.7,-2);
      if(this.grounded) audio.stepSfx();
    }
    if(this.boardT>0) this.emit(this.px+rand(-.18,.18),this.py+.16,.95,2,[this.cfg.board.glow],.7,.5,.4,-1);
    // inspector AI: lags your lane, closes in on mistakes, drops back when you run clean
    const wantZ=this.powers.has("jetpack")?13:this.dangerT>0?3.1:this.startT>0?3.6:11.5;
    this.inspZ=damp(this.inspZ,wantZ,this.dangerT>0?2.6:1.1,dt);
    this.inspX=damp(this.inspX,this.px*.8+.55,2.0,dt);
    this.dogX=damp(this.dogX,this.px*.8-1.0,2.6,dt);
    this.hudT-=dt; if(this.hudT<=0){ this.hudT=.1; this.pushHud(); }
  }
  private moveWorld(step:number,dt:number){
    for(const s of this.scroll){ (s.tex.offset as any)[s.axis]+=step/s.tile*s.dir; }
    if(this.sleepers) this.sleepers.position.z=(this.distance+.001)%0.95;
    this.sceneryZ+=step;
    while(this.sceneryZ>-124){ this.spawnSegment(this.sceneryZ); this.sceneryZ-=11; }
    this.scenery=this.scenery.filter(g=>{ g.position.z+=step;
      if(g.position.z>26){ this.sceneryGroup.remove(g); return false; } return true; });
    for(const e of this.ents){
      let v=step;
      if(e.extra&&e.z>-62){ v+=e.extra*dt;
        if(!e.warned&&this.mode==="running"){ e.warned=true; audio.horn();
          this.cb.onToast("Oncoming train!","danger"); } }
      e.z+=v;
      e.mesh.position.z=e.z;
      if(e.kind==="coin") e.mesh.rotation.y+=dt*4.2;
      else if(e.kind==="pickup"||e.kind==="token"){
        e.t=(e.t??0)+dt;
        e.mesh.position.y=e.y+Math.sin(e.t*3)*.14;
        e.mesh.rotation.y+=dt*1.7;
        const halo=e.mesh.getObjectByName("halo"); if(halo){ halo.rotation.x+=dt*2.4; halo.rotation.y+=dt*1.4; }
      }
    }
    this.ents=this.ents.filter(e=>{
      if(e.z-e.len/2>18||e.z>500){ this.entGroup.remove(e.mesh);
        if(e.kind==="coin"&&e.z<500) this.coinPool.push(e.mesh); return false; }
      return true; });
    this.clouds.forEach(c=>{ c.position.z+=step*.06; c.position.x+=dt*.25;
      if(c.position.z>-18){ c.position.z=-118; c.position.x=rand(-60,60); } });
    if(this.weather){ const p=(this.weather.geometry.attributes.position as THREE.BufferAttribute);
      for(let i=0;i<p.count;i++){ let y=p.getY(i)-dt*3.2, z=p.getZ(i)+step*.85;
        if(y<0) y=16; if(z>11) z=-55; p.setY(i,y); p.setZ(i,z); }
      p.needsUpdate=true; }
    this.sceneryGroup.traverse(o=>{ if(o.name==="holo") o.rotation.z+=dt*.7; if(o.name==="car"){ o.position.x+=dt*7; if(o.position.x>15) o.position.x=-15; } });
    this.entGroup.traverse(o=>{ if(o.name==="blink") o.visible=Math.sin(this.time*7)>-0.2; });
  }
  private pushHud(){
    this.cb.onHud({score:this.score,coins:this.coinCount,distance:this.distance,mult:this.multiplier(),
      speed:this.speed,keys:this.keys,boxes:this.boxes,tokens:this.tokens,danger:this.dangerT>0,
      powers:[...this.powers].map(([id,p])=>({id,t:Math.max(0,p.t),max:p.max})),
      board:{active:this.boardT>0,t:Math.max(0,this.boardT),max:this.boardMax||1,charges:this.charges,hits:this.boardHits}});
  }

  // ── animation ──
  private animatePerson(r:Rig,dt:number,speed:number,pose:any){
    r.phase+=dt*(4.5+speed*.62);
    const p=r.phase, s=Math.sin(p), c=Math.cos(p);
    const P:any={
      y:Math.abs(c)*.085, rx:-.13, rz:s*.055, head:.1, headZ:-s*.04,
      aL:-s*.95-.1, aR:s*.95-.1, aLZ:.16, aRZ:-.16,
      fL:.85+Math.max(0,s)*.55, fR:.85+Math.max(0,-s)*.55,
      lL:s*1.02, lR:-s*1.02,
      sL:-(.28+1.25*Math.max(0,Math.sin(p-2.0))), sR:-(.28+1.25*Math.max(0,Math.sin(p+Math.PI-2.0))),
    };
    const blend=(target:any,amt:number)=>{ if(amt<=0) return;
      for(const k in target) P[k]=lerp(P[k]??0,target[k],amt); };
    if(pose.idle!==undefined) blend({y:Math.sin(this.time*2.2)*.025,rx:-.03,rz:Math.sin(this.time*1.3)*.03,head:0,
      aL:.08+Math.sin(this.time*2.2)*.06,aR:-.08-Math.sin(this.time*2.2)*.06,aLZ:.14,aRZ:-.14,fL:.35,fR:.35,
      lL:.07,lR:-.07,sL:-.08,sR:-.12},pose.idle);
    blend({y:.12,rx:-.2,head:.12,aL:-1.5,aR:.7,aLZ:.75,aRZ:-.6,fL:.4,fR:.9,lL:.75,lR:-.5,sL:-1.25,sR:-.35},pose.air??0);
    blend({y:-.5,rx:.92,head:-.72,aL:-.9,aR:-1.1,aLZ:.5,aRZ:-.5,fL:.3,fR:.3,lL:.14,lR:-.06,sL:-.12,sR:-.3},pose.slide??0);
    blend({y:.1,rx:-.16,rz:0,head:.1,aL:-.35,aR:.35,aLZ:1.05,aRZ:-1.05,fL:.35,fR:.35,lL:.5,lR:-.38,sL:-.55,sR:-.42},pose.board??0);
    if(pose.jet) blend({y:0,rx:-.32,head:.22,aL:.4,aR:.4,aLZ:.85,aRZ:-.85,fL:.2,fR:.2,lL:-.22,lR:-.38,sL:-.5,sR:-.25},1);
    if(pose.pogo) blend({y:.34,rx:-.12,head:.08,aL:.75,aR:.75,aLZ:.35,aRZ:-.35,fL:.25,fR:.25,lL:.35,lR:.35,sL:-.75,sR:-.75},1);
    if(pose.stumble) blend({y:-.06,rx:-.55,rz:Math.sin(this.time*26)*.22,head:.3,
      aL:Math.sin(this.time*24)*1.6,aR:-Math.sin(this.time*24)*1.6,aLZ:1.1,aRZ:-1.1,fL:.4,fR:.4,lL:.4,lR:-.3,sL:-.6,sR:-.4},pose.stumble);
    if(pose.caught) blend({y:0,rx:.06,head:.16,aL:2.9,aR:2.9,aLZ:.5,aRZ:-.5,fL:.25,fR:.25,lL:.05,lR:-.05,sL:-.06,sR:-.06},pose.caught);
    if(pose.grab) blend({y:-.04,rx:-.42,head:.15,aL:1.45,aR:1.6,aLZ:.2,aRZ:-.2,fL:.15,fR:.15,lL:.55,lR:-.4,sL:-.5,sR:-.25},pose.grab);
    r.body.position.y=.9+P.y;
    r.body.rotation.set(P.rx,0,P.rz??0);
    r.head.rotation.set(P.head??0,0,P.headZ??0);
    r.armL.rotation.set(P.aL,0,-P.aLZ); r.armR.rotation.set(P.aR,0,-P.aRZ);
    r.foreL.rotation.x=P.fL; r.foreR.rotation.x=P.fR;
    r.legL.rotation.x=P.lL; r.legR.rotation.x=P.lR;
    r.shinL.rotation.x=P.sL; r.shinR.rotation.x=P.sR;
  }
  private animateDog(dt:number,speed:number,barky=false){
    const d=this.dog; d.phase+=dt*(6+speed*.85);
    const p=d.phase;
    d.body.position.y=.52+Math.abs(Math.sin(p))*.09;
    d.body.rotation.x=Math.sin(p)*.09;
    d.head.rotation.x=barky?Math.sin(this.time*16)*.16:Math.sin(p+1)*.08;
    d.ears.forEach((e:any,i:number)=>e.rotation.x=Math.sin(p+i)*.55-.2);
    d.tail.rotation.z=Math.sin(this.time*(barky?18:10))*.6;
    d.legs[0].rotation.x=Math.sin(p)*1.1; d.legs[1].rotation.x=Math.sin(p+.35)*1.1;
    d.legs[2].rotation.x=Math.sin(p+Math.PI)*1.1; d.legs[3].rotation.x=Math.sin(p+Math.PI+.35)*1.1;
  }

  private loop=(now:number)=>{
    this.raf=requestAnimationFrame(this.loop);
    let dt=Math.min(.05,(now-this.last)/1000); this.last=now;
    if(this.mode==="paused"){ this.renderer.render(this.scene,this.camera); return; }
    this.time+=dt;
    const portrait=this.camera.aspect<.82;
    if(this.mode==="menu"){
      this.speed=7.5; this.distance+=this.speed*dt;
      this.moveWorld(this.speed*dt,dt);
      this.deco.forEach(d=>{ d.z+=this.speed*dt*d.v; d.m.position.z=d.z;
        if(d.z>30){ d.z=d.v>1.5?-105:-80; } });
      this.playerRoot.position.set(0,0,0);
      this.animatePerson(this.rig,dt,8.5,{});
      this.inspector.root.visible=false; this.dog.root.visible=false;
      this.camPos.lerp(new THREE.Vector3(portrait?.6:.75,portrait?3.4:2.95,portrait?9.0:7.0),1-Math.exp(-3*dt));
      this.camLook.lerp(new THREE.Vector3(-.2,1.3,-7),1-Math.exp(-3*dt));
      this.fov=damp(this.fov,portrait?70:58,3,dt);
      this.updateParticles(dt,this.speed);
    } else if(this.mode==="running"||this.mode==="over"){
      if(this.mode==="running") this.updateRun(dt);
      else {
        this.overT+=dt;
        this.speed=damp(this.speed,0,4.5,dt);
        this.moveWorld(this.speed*dt,dt);
        this.py=damp(this.py,0,6,dt); this.slideT=0;
        this.inspZ=damp(this.inspZ,1.25,3.4,dt);
        this.inspX=damp(this.inspX,this.px+.85,3.4,dt);
        this.dogX=damp(this.dogX,this.px-1.05,3.4,dt);
        if(this.overT>1.15&&this.overT<99){ this.overT=100; audio.gameOver(); this.cb.onCrash(this.result()); }
      }
      // player pose
      this.slideAmt=damp(this.slideAmt,this.slideT>0?1:0,13,dt);
      this.airAmt=damp(this.airAmt,!this.grounded&&!this.powers.has("jetpack")?1:0,10,dt);
      this.boardAmt=damp(this.boardAmt,this.boardT>0?1:0,9,dt);
      const caught=this.mode==="over"?clamp((this.overT>50?2:this.overT-.35)*2.4,0,1):0;
      this.animatePerson(this.rig,dt,this.mode==="over"?0:this.speed,{
        air:this.airAmt*(1-this.slideAmt), slide:this.slideAmt,
        board:this.grounded?this.boardAmt*.92:this.boardAmt*.45,
        jet:this.powers.has("jetpack"), pogo:this.powers.has("pogo"),
        stumble:this.stumbleT>0?clamp(this.stumbleT*2.4,0,1):0,
        caught, idle:this.mode==="over"?0:undefined,
      });
      if(this.flip>0&&this.mode==="running"){
        this.flipAngle-=dt*9.2;
        if(this.flipAngle<=-Math.PI*2){ this.flipAngle=0; this.flip=0; }
      } else this.flipAngle=0;
      this.rig.body.rotation.x+=this.flipAngle;
      this.playerRoot.position.set(this.px,this.py+(this.boardT>0?.17:0),0);
      this.playerRoot.rotation.z=-this.tilt*.16;
      this.playerRoot.rotation.y=this.mode==="over"?damp(this.playerRoot.rotation.y,.8,3,dt):-this.tilt*.28;
      this.playerRoot.visible=true;
      this.boardMesh.rotation.z=-this.tilt*.4;
      this.boardMesh.position.y=.14+Math.sin(this.time*6)*.035;
      this.boardMesh.children.forEach(c=>{ if(c.name==="thruster") c.scale.set(1,1,rand(.75,1.3)); });
      this.magnetRing.visible=this.powers.has("magnet");
      if(this.magnetRing.visible){ const sc=1+Math.sin(this.time*6)*.12;
        this.magnetRing.scale.set(sc,sc,1); this.magnetRing.rotation.z+=dt*3;
        (this.magnetRing.material as any).opacity=.55+Math.sin(this.time*6)*.3; }
      this.starMesh.visible=this.powers.has("multiplier");
      if(this.starMesh.visible){ this.starMesh.rotation.y+=dt*4;
        this.starMesh.position.y=2.35+Math.sin(this.time*5)*.12; }
      this.rig.shoes.forEach(s=>s.scale.setScalar(this.powers.has("sneakers")?1.55:1));
      if(this.powers.has("sneakers")&&this.grounded) this.emit(this.px,.15,.2,1,["#22c55e"],1,.45,1,-1);
      // chase actors
      const showChase=this.inspZ<10.5;
      this.inspector.root.visible=showChase; this.dog.root.visible=showChase;
      if(showChase){
        this.inspector.root.position.set(this.inspX,0,this.inspZ);
        this.inspector.root.rotation.y=this.mode==="over"?.5:(this.px-this.inspX)*-.12;
        this.animatePerson(this.inspector,dt,this.mode==="over"?0:this.speed*1.02,{
          grab:this.mode==="over"?1:this.dangerT>0?.45:0,
          idle:this.mode==="over"?.55:undefined,
          stumble:0, air:0, slide:0, board:0,
        });
        this.dog.root.position.set(this.dogX,0,this.inspZ-.55);
        this.dog.root.rotation.y=(this.px-this.dogX)*-.1;
        this.animateDog(dt,this.mode==="over"?0:this.speed,this.mode==="over"||this.dangerT>0);
      }
      // camera
      const flying=this.powers.has("jetpack");
      let wantPos:THREE.Vector3, wantLook:THREE.Vector3;
      if(this.mode==="over"){
        wantPos=new THREE.Vector3(this.px*.45+(portrait?0:.9),3.9,7.4);
        wantLook=new THREE.Vector3(this.px+(portrait?0:1.15),1.15,0);
      } else if(portrait){
        wantPos=new THREE.Vector3(this.px*.42,6.2+this.py*.5,10.0);
        wantLook=new THREE.Vector3(this.px*.68,1.3+this.py*.62,-9);
      } else {
        wantPos=new THREE.Vector3(this.px*.46,4.85+this.py*.62,7.7-(flying?-.9:0));
        wantLook=new THREE.Vector3(this.px*.7,1.2+this.py*.68,-9.5);
      }
      this.camPos.lerp(wantPos,1-Math.exp(-(this.mode==="over"?3.2:6.5)*dt));
      this.camLook.lerp(wantLook,1-Math.exp(-7*dt));
      const baseFov=portrait?74:61;
      this.fov=damp(this.fov,this.mode==="over"?52:baseFov+clamp(this.speed-12.5,0,13)*.42+(flying?4:0),3.5,dt);
      this.updateParticles(dt,this.speed);
    }
    this.shakeAmp=Math.max(0,this.shakeAmp-dt*2.6);
    const sh=this.shakeAmp*this.shakeAmp;
    this.camera.position.copy(this.camPos).add(new THREE.Vector3(
      (Math.random()-.5)*sh*.9,(Math.random()-.5)*sh*.7,0));
    this.camera.lookAt(this.camLook);
    if(Math.abs(this.camera.fov-this.fov)>.05){ this.camera.fov=this.fov; this.camera.updateProjectionMatrix(); }
    this.renderer.render(this.scene,this.camera);
  };
}
