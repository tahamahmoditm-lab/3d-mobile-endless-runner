import { useEffect, useId, useRef, useState } from "react";
import {
  BatteryCharging, Check, ChevronsUp, Crown, Footprints, Gift, Globe, Home, Key, Lock,
  Magnet, Music, Package, Pause, Play, Plus, Rocket, RotateCcw, Settings, Shield,
  ShoppingBag, Sparkles, Star, Target, TrainFront, Trash2, Trophy, Volume2, VolumeX, X, Zap,
  Keyboard, Hand, Route, CircleHelp, Download, Users, Gauge,
} from "lucide-react";
import { RunnerEngine, type HudState, type RunResult } from "./game/engine";
import { audio } from "./game/audio";
import {
  ABILITY_LABEL, BOARDS, BUNDLES, CHARACTERS, MISSIONS, OUTFITS, POWERUPS, WORLDS,
  boardById, charById, fmt, upgradePrice, worldById,
  type BoardDef, type CharacterDef, type WorldDef,
} from "./game/data";

// ─── save ────────────────────────────────────────────────────────────────────
interface RunRecord { score:number; dist:number; coins:number; world:string; char:string; date:string }
interface Save {
  coins:number; keys:number; boards:number; boxes:number; best:number; bestDist:number;
  char:string; board:string; world:string; outfit:string;
  unlockedChars:string[]; unlockedBoards:string[]; unlockedOutfits:string[];
  upgrades:Record<string,number>; claimed:string[]; stats:Record<string,number>;
  settings:{ music:boolean; sfx:boolean; quality:string; shake:boolean };
  runs:RunRecord[]; lastDaily:string; eventTier:number;
}
const DEFAULT_SAVE: Save = {
  coins:2500, keys:5, boards:12, boxes:2, best:0, bestDist:0,
  char:"milo", board:"starter", world:"city", outfit:"classic",
  unlockedChars:["milo","zadie","kiko"], unlockedBoards:["starter"], unlockedOutfits:["classic"],
  upgrades:{ jetpack:1, magnet:1, sneakers:1, multiplier:1, pogo:1, board:1 },
  claimed:[], stats:{}, settings:{ music:true, sfx:true, quality:"high", shake:true },
  runs:[], lastDaily:"", eventTier:0,
};
const SAVE_KEY = "rail-rush-3d-save-v1";
function loadSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, settings:{ ...DEFAULT_SAVE.settings,
      quality: window.matchMedia?.("(pointer: coarse)").matches ? "medium" : "high" } };
    const p = JSON.parse(raw);
    return { ...DEFAULT_SAVE, ...p,
      upgrades:{ ...DEFAULT_SAVE.upgrades, ...p.upgrades },
      settings:{ ...DEFAULT_SAVE.settings, ...p.settings },
      stats:p.stats ?? {}, runs:p.runs ?? [] };
  } catch { return DEFAULT_SAVE; }
}
const EVENT_TIERS = [
  { target:20, coins:1000, keys:2 }, { target:50, coins:2500, keys:4 }, { target:100, coins:6000, keys:8 },
];
const RIVALS = [
  { name:"Zadie “Rooftop”", score:88200 }, { name:"Inspector's Nephew", score:61400 },
  { name:"Momo", score:47850 }, { name:"Platform Pete", score:32900 },
  { name:"Nova_2087", score:22150 }, { name:"Bea (Derby)", score:12400 }, { name:"Signal Sam", score:6100 },
];

// ─── little art components ───────────────────────────────────────────────────
const CoinIcon = ({ size=18 }:{ size?:number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0 drop-shadow-[0_2px_0_rgba(8,12,28,.5)]">
    <circle cx="12" cy="12" r="10.5" fill="#ffd23f" stroke="#c98a08" strokeWidth="2.4"/>
    <path d="M12 5.4l2 4.3 4.7.6-3.5 3.2.9 4.6L12 15.9l-4.1 2.2.9-4.6-3.5-3.2 4.7-.6z" fill="#e6a80e"/>
  </svg>
);

export function CharacterArt({ c, outfitTop, outfitAccent, className="" }:
  { c:CharacterDef; outfitTop?:string|null; outfitAccent?:string|null; className?:string }) {
  const top = outfitTop ?? c.top, accent = outfitAccent ?? c.accent;
  return (
    <svg viewBox="0 0 120 150" className={className} role="img" aria-label={c.name}>
      <ellipse cx="60" cy="140" rx="34" ry="6" fill="rgba(8,12,28,.35)"/>
      {/* backpack */}
      <rect x="76" y="56" width="20" height="34" rx="7" fill={c.pack}/>
      <rect x="79" y="74" width="14" height="11" rx="3" fill={accent}/>
      <rect x="91" y="46" width="7" height="14" rx="2" fill="#d8dee6"/><rect x="91" y="43" width="7" height="5" rx="2" fill="#ff5347"/>
      {/* back arm + back leg */}
      <path d="M76 62 L94 72 L89 56" fill="none" stroke={c.robot?"#94a3b8":c.skin} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M76 62 L94 72" fill="none" stroke={top} strokeWidth="12" strokeLinecap="round"/>
      <path d="M68 90 L86 103 L100 94" fill="none" stroke={c.bottom} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/>
      <g transform="rotate(-24 102 94)"><rect x="92" y="88" width="22" height="10" rx="5" fill={c.shoes}/><rect x="92" y="96" width="22" height="4" rx="2" fill="#fff"/></g>
      {/* torso */}
      <path d="M40 56 Q60 47 80 56 L84 90 Q60 99 36 90 Z" fill={top}/>
      <path d="M37 80 Q60 88 83 80 L84 90 Q60 99 36 90 Z" fill={accent}/>
      <rect x="58.4" y="54" width="3.2" height="34" fill="rgba(0,0,0,.28)"/>
      <path d="M47 53 Q60 62 73 53 L73 48 Q60 44 47 48Z" fill={accent}/>
      {c.robot && <circle cx="60" cy="68" r="7" fill={accent} stroke="#94a3b8" strokeWidth="3"/>}
      {/* front leg + arm */}
      <path d="M52 91 L36 108 L44 130" fill="none" stroke={c.bottom} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/>
      <g transform="rotate(8 44 132)"><rect x="32" y="126" width="24" height="11" rx="5" fill={c.shoes}/><rect x="32" y="134" width="24" height="4.5" rx="2" fill="#fff"/></g>
      <path d="M43 62 L27 78 L36 94" fill="none" stroke={c.robot?"#94a3b8":c.skin} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M43 62 L27 78" fill="none" stroke={top} strokeWidth="12" strokeLinecap="round"/>
      {/* head */}
      {c.robot ? (<>
        <line x1="72" y1="16" x2="76" y2="4" stroke="#94a3b8" strokeWidth="3"/><circle cx="76" cy="4" r="4.5" fill={accent}/>
        <rect x="39" y="13" width="42" height="40" rx="10" fill="#d7dee8"/>
        <rect x="39" y="13" width="42" height="9" rx="5" fill={accent}/>
        <rect x="45" y="26" width="30" height="20" rx="6" fill="#0d1526"/>
        <circle cx="54" cy="35" r="3.6" fill={accent}/><circle cx="66" cy="35" r="3.6" fill={accent}/>
        <rect x="54" y="42" width="12" height="2.6" rx="1" fill={accent}/>
        <circle cx="37" cy="34" r="6" fill="#94a3b8"/><circle cx="83" cy="34" r="6" fill="#94a3b8"/>
      </>) : (<>
        {(c.style==="long"||c.style==="bob") && <path d="M38 24 Q36 66 44 72 L76 72 Q84 66 82 24 Q60 8 38 24Z" fill={c.hair}/>}
        {c.style==="hood" && <path d="M34 58 Q28 12 60 8 Q92 12 86 58 Q74 48 84 30 Q60 16 36 30 Q46 48 34 58Z" fill={top}/>}
        <circle cx="60" cy="34" r="20" fill={c.skin}/>
        <circle cx="40" cy="36" r="4.5" fill={c.skin}/><circle cx="80" cy="36" r="4.5" fill={c.skin}/>
        <circle cx="53" cy="35" r="2.7" fill="#1b140f"/><circle cx="67" cy="35" r="2.7" fill="#1b140f"/>
        <path d="M48 29 Q53 26.5 58 29M62 29 Q67 26.5 72 29" stroke={c.hair} strokeWidth="2.6" fill="none" strokeLinecap="round"/>
        <path d="M54 43 Q60 48 66 43" stroke="#7c3f2e" strokeWidth="2.6" fill="none" strokeLinecap="round"/>
        <circle cx="46" cy="42" r="3.4" fill="rgba(244,114,182,.5)"/><circle cx="74" cy="42" r="3.4" fill="rgba(244,114,182,.5)"/>
        {c.style!=="hood" && <path d="M40 32 Q38 12 60 12 Q82 12 80 32 Q72 20 60 21 Q48 20 40 32Z" fill={c.hair}/>}
        {c.style==="cap" && (<><path d="M39 28 Q39 9 60 9 Q81 9 81 28 Q60 19 39 28Z" fill={c.pack}/>
          <rect x="74" y="22" width="22" height="6" rx="3" fill={accent} transform="rotate(10 85 25)"/><circle cx="60" cy="9" r="4" fill="#14213d"/></>)}
        {c.style==="visor" && (<><rect x="39" y="20" width="42" height="8" rx="4" fill={accent}/>
          <path d="M38 28 Q20 30 16 36 Q34 38 42 33Z" fill={accent}/></>)}
        {c.style==="beanie" && (<><path d="M38 30 Q38 8 60 8 Q82 8 82 30Z" fill={accent}/>
          <rect x="37" y="26" width="46" height="8" rx="4" fill="#14213d" opacity=".25"/><circle cx="60" cy="7" r="7" fill="#fff"/></>)}
        {c.style==="helmet" && (<><path d="M37 38 Q34 8 60 7 Q86 8 83 38 L74 38 Q76 20 60 19 Q44 20 46 38Z" fill={accent}/>
          <rect x="56" y="6" width="8" height="14" rx="3" fill="#fff"/><path d="M44 31 Q60 25 76 31 L74 40 Q60 35 46 40Z" fill="#22364c" opacity=".9"/></>)}
        {c.style==="bun" && <><circle cx="76" cy="13" r="10" fill={c.hair}/><circle cx="76" cy="13" r="10" fill="none" stroke={accent} strokeWidth="3" strokeDasharray="8 55"/></>}
        {c.style==="pony" && <path d="M78 16 Q96 30 88 62 Q78 50 76 30Z" fill={c.hair}/>}
        {c.style==="afro" && <g fill={c.hair}>{[[44,18],[56,10],[70,11],[79,20],[38,28],[82,30],[60,16]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={11}/>)}</g>}
        {c.style==="mohawk" && <path d="M52 18 L56 2 L60 14 L64 1 L68 18 Q60 12 52 18Z" fill="#e11d48"/>}
        {c.style==="catears" && <g><path d="M42 18 L40 2 L56 10Z" fill={c.hair}/><path d="M78 18 L80 2 L64 10Z" fill={c.hair}/>
          <path d="M45 14 L44 7 L52 11Z" fill="#f9a8d4"/><path d="M75 14 L76 7 L68 11Z" fill="#f9a8d4"/></g>}
        {c.style==="crown" && <g><path d="M42 20 L42 4 L52 13 L60 2 L68 13 L78 4 L78 20Z" fill="#f2c94c" stroke="#c98a08" strokeWidth="2"/>
          <circle cx="60" cy="15" r="3.4" fill="#e11d48"/><circle cx="48" cy="16" r="2.6" fill="#0ea5e9"/><circle cx="72" cy="16" r="2.6" fill="#0ea5e9"/></g>}
        {c.style==="spike" && <path d="M40 22 L44 6 L50 16 L56 4 L61 15 L68 5 L72 17 L79 9 L80 24 Q60 13 40 22Z" fill={c.hair}/>}
      </>)}
    </svg>
  );
}

export function BoardArt({ b, className="" }:{ b:BoardDef; className?:string }) {
  const id = useId().replace(/[:]/g,"");
  const deck = "M8 62 Q6 44 34 40 L132 34 Q172 32 186 46 Q192 52 184 60 Q164 76 120 79 L40 82 Q12 82 8 62Z";
  return (
    <svg viewBox="0 0 200 110" className={className} role="img" aria-label={b.name}>
      <defs><clipPath id={id}><path d={deck}/></clipPath></defs>
      <ellipse cx="100" cy="96" rx="74" ry="7" fill={b.glow} opacity=".4"/>
      <ellipse cx="100" cy="96" rx="46" ry="4.5" fill={b.glow} opacity=".65"/>
      <g transform="rotate(-5 100 58)">
        <path d={deck} fill="rgba(8,12,28,.65)" transform="translate(0 7)"/>
        <g clipPath={`url(#${id})`}>
          <rect width="200" height="110" fill={b.deck}/>
          {b.pattern==="stripes" && [0,1,2,3,4,5].map(i=><path key={i} d={`M${-20+i*38} 95 L${16+i*38} 20 L${34+i*38} 20 L${-2+i*38} 95Z`} fill={b.accent}/>)}
          {b.pattern==="checker" && Array.from({length:40}).map((_,i)=>{ const x=(i%10)*20,y=26+Math.floor(i/10)*17;
            return (i%10+Math.floor(i/10))%2===0 ? <rect key={i} x={x} y={y} width="20" height="17" fill={b.accent}/> : null; })}
          {b.pattern==="wave" && [0,1,2,3].map(i=><path key={i} d={`M0 ${42+i*13} Q28 ${30+i*13} 55 ${42+i*13} T110 ${42+i*13} T165 ${42+i*13} T220 ${42+i*13}`}
            fill="none" stroke={b.accent} strokeWidth="6.5"/>)}
          {b.pattern==="flame" && <><path d="M184 82 L184 34 Q150 52 158 40 Q126 66 132 42 Q98 70 106 48 Q70 74 82 56 Q48 78 60 82Z" fill={b.accent}/>
            <path d="M184 82 L184 48 Q158 62 162 52 Q140 72 146 58 Q120 76 128 66 Q104 80 112 82Z" fill="#fde047"/></>}
          {b.pattern==="bolt" && <path d="M112 26 L72 66 L96 66 L82 94 L132 50 L104 50Z" fill={b.accent} stroke="#111827" strokeWidth="3.5"/>}
          {b.pattern==="stars" && [[30,52,9],[66,42,6],[92,66,11],[128,48,7],[158,64,9],[52,72,6],[178,46,6],[112,40,5]].map(([x,y,r],i)=>
            <path key={i} d={`M${x} ${y-r} l${r*.32} ${r*.68} ${r*.72} ${r*.1} -${r*.53} ${r*.5} ${r*.14} ${r*.72} -${r*.65} -${r*.35} -${r*.65} ${r*.35} ${r*.14} -${r*.72} -${r*.53} -${r*.5} ${r*.72} -${r*.1}Z`} fill={b.accent}/>)}
          {b.pattern==="circuit" && <g stroke={b.accent} strokeWidth="3.4" fill="none">
            <path d="M14 48 H60 V70 H110"/><path d="M186 44 H140 V64 H104"/><path d="M40 82 V60 H84"/><path d="M170 80 H126 V58"/>
            <rect x="88" y="48" width="26" height="22" fill="#052e16"/>
            {[[14,48],[186,44],[40,82],[170,80]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4.5" fill={b.accent}/>)}
          </g>}
          {b.pattern==="sun" && <><circle cx="140" cy="54" r="19" fill={b.accent}/>
            {Array.from({length:10}).map((_,i)=>{ const a=i*Math.PI/5;
              return <line key={i} x1={140+Math.cos(a)*23} y1={54+Math.sin(a)*23} x2={140+Math.cos(a)*30} y2={54+Math.sin(a)*30} stroke={b.accent} strokeWidth="4.5"/>; })}
            <rect x="8" y="62" width="86" height="7" fill={b.accent}/><rect x="8" y="74" width="64" height="5" fill={b.accent}/></>}
          {b.pattern==="tiger" && [0,1,2,3,4,5,6].map(i=><path key={i}
            d={`M${16+i*27} 28 Q${30+i*27} 52 ${20+i*27} 62 Q${8+i*27} 50 ${6+i*27} 28Z M${28+i*27} 90 Q${20+i*27} 68 ${30+i*27} 60 Q${40+i*27} 72 ${40+i*27} 90Z`} fill={b.accent}/>)}
        </g>
        <path d={deck} fill="none" stroke="#111827" strokeWidth="4.5"/>
        <circle cx="34" cy="62" r="11" fill="#111827"/>
        <text x="34" y="66.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#fff">RR</text>
        <rect x="6" y="52" width="12" height="8" rx="3" fill="#39434e"/>
        <path d="M8 56 L-14 50 L-8 56 L-14 63Z" fill={b.glow}/>
      </g>
    </svg>
  );
}

export function WorldArt({ w, className="" }:{ w:WorldDef; className?:string }) {
  let s = w.id.length*997+7; const R = () => { s=(s*16807)%2147483647; return (s-1)/2147483646; };
  const buildings = Array.from({length:11}).map((_,i)=>({
    x:i*29-8+R()*6, h:34+R()*(w.future?72:48), wd:22+R()*10,
    c:w.buildings[Math.floor(R()*w.buildings.length)], roof:w.roofs[Math.floor(R()*w.roofs.length)],
  }));
  return (
    <svg viewBox="0 0 300 150" className={className} preserveAspectRatio="xMidYMid slice" role="img" aria-label={w.name}>
      <rect width="300" height="150" fill={w.sky}/>
      <circle cx="52" cy="34" r={w.night?13:19} fill={w.sun}/>
      {w.night && Array.from({length:36}).map((_,i)=><circle key={i} cx={(i*83)%300} cy={(i*37)%70+4} r="1.5" fill="#cfe8ff"/>)}
      {!w.night && <g fill="#fffaf0" opacity=".95"><ellipse cx="205" cy="26" rx="34" ry="10"/><ellipse cx="228" cy="20" rx="24" ry="9"/><ellipse cx="120" cy="16" rx="24" ry="8"/></g>}
      {w.sea && <><rect x="212" y="88" width="88" height="62" fill="#1899c2"/>
        {[98,112,128].map(y=><path key={y} d={`M218 ${y} q10 -5 20 0 t20 0 t20 0`} stroke="#fff" strokeWidth="2.4" fill="none" opacity=".8"/>)}</>}
      {buildings.map((b,i)=>(<g key={i}>
        <rect x={b.x} y={102-b.h} width={b.wd} height={b.h} fill={b.c}/>
        <rect x={b.x-2} y={100-b.h} width={b.wd+4} height="5" fill={w.snow?"#fff":b.roof}/>
        {w.future && <rect x={b.x} y={100-b.h} width={b.wd} height="3" fill={i%2?"#22d3ee":"#f471b5"}/>}
        {w.industrial && i%4===1 && <><rect x={b.x+14} y={52-b.h*.4} width="9" height={50+b.h*.4} fill="#8a5a44"/>
          <g fill="rgba(255,255,255,.65)"><circle cx={b.x+22} cy={44-b.h*.4} r="8"/><circle cx={b.x+36} cy={36-b.h*.4} r="11"/></g></>}
        {Array.from({length:12}).map((_,k)=>(
          <rect key={k} x={b.x+4+(k%3)*((b.wd-6)/3)} y={108-b.h+Math.floor(k/3)*(b.h/4.4)} width="5" height="7"
            fill={w.night?(k%3?"#fde68a":"#22d3ee"):k%4?"#33506b":"#f7c873"} opacity=".95"/>))}
      </g>))}
      <rect y="100" width="300" height="50" fill={w.ground}/>
      <path d="M86 150 L136 100 H164 L214 150Z" fill={w.ballast}/>
      {[106,116,130,148].map((y,i)=><rect key={y} x={150-(18+i*11)} y={y} width={36+i*22} height={3+i*1.6} fill="#4c3a2c"/>)}
      <path d="M112 150 L142 100M188 150 L158 100" stroke={w.future?"#67e8f9":"#c7cedb"} strokeWidth="4"/>
      {(w.snow||w.sea) && [30,262].map((x,i)=> w.sea ? (
        <g key={i}><path d={`M${x} 128 Q${x+4} 96 ${x+10} 84`} stroke="#9a7a56" strokeWidth="6" fill="none"/>
          {[0,1,2,3,4].map(k=><path key={k} d={`M${x+10} 84 Q${x-24+k*17} ${64+Math.abs(k-2)*5} ${x-30+k*20} ${80+Math.abs(k-2)*4}`} stroke="#2e8b62" strokeWidth="5" fill="none" strokeLinecap="round"/>)}</g>
      ) : (
        <g key={i} fill={w.tree}><path d={`M${x} 62 L${x+20} 104 H${x-20}Z`}/><path d={`M${x} 78 L${x+24} 124 H${x-24}Z`}/>
          <path d={`M${x} 62 L${x+11} 84 H${x-11}Z`} fill="#fff"/></g>
      ))}
      {/* train */}
      <g>
        <rect x="176" y="76" width="104" height="42" rx="8" fill={w.trains[0]}/>
        <rect x="176" y="76" width="104" height="7" fill="#39434e"/>
        {[186,212,246].map(x=><rect key={x} x={x} y="88" width="20" height="15" rx="3" fill={w.night?"#f7d9a0":"#2c4a66"}/>)}
        <rect x="176" y="108" width="104" height="6" fill={w.accents[0]}/>
        <circle cx="198" cy="122" r="8" fill="#232a32"/><circle cx="256" cy="122" r="8" fill="#232a32"/>
      </g>
      {w.snow && Array.from({length:40}).map((_,i)=><circle key={i} cx={(i*71)%300} cy={(i*43)%140} r="2" fill="#fff"/>)}
    </svg>
  );
}

const BoxArt = ({ className="" }:{ className?:string }) => (
  <svg viewBox="0 0 140 140" className={className}>
    <ellipse cx="70" cy="126" rx="46" ry="8" fill="rgba(8,12,28,.4)"/>
    <path d="M22 44 L70 26 L118 44 L118 112 L70 128 L22 112Z" fill="#5b21b6"/>
    <path d="M22 44 L70 26 L118 44 L70 62Z" fill="#7e35c2"/>
    <path d="M22 44 L70 62 L70 128 L22 112Z" fill="#6d28a8"/>
    <path d="M118 44 L70 62 L70 128 L118 112Z" fill="#4c1d95"/>
    <path d="M61 30 L79 30 L79 125 L61 125Z" fill="#f7b731" opacity=".95"/>
    <path d="M22 74 L118 74 L118 88 L22 88Z" fill="#f7b731" opacity=".9"/>
    <g fill="none" stroke="#ffd23f" strokeWidth="7">
      <ellipse cx="52" cy="20" rx="16" ry="10" transform="rotate(-24 52 20)"/>
      <ellipse cx="88" cy="20" rx="16" ry="10" transform="rotate(24 88 20)"/>
    </g>
    <circle cx="70" cy="81" r="21" fill="#fff3d6" stroke="#c98a08" strokeWidth="3.5"/>
    <text x="70" y="95" textAnchor="middle" fontSize="34" fontWeight="900" fill="#6d28a8" fontFamily="Bungee, sans-serif">?</text>
  </svg>
);

const POWER_META: Record<string,{ icon:any; name:string; color:string }> = {
  jetpack:{ icon:Rocket, name:"Jetpack", color:"#f97316" },
  magnet:{ icon:Magnet, name:"Coin Magnet", color:"#ef4444" },
  sneakers:{ icon:Footprints, name:"Super Sneakers", color:"#22c55e" },
  multiplier:{ icon:Star, name:"2× Score", color:"#f59e0b" },
  pogo:{ icon:ChevronsUp, name:"Pogo Stick", color:"#a855f7" },
  board:{ icon:BatteryCharging, name:"Board Battery", color:"#06b6d4" },
};

// ─── app ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [save, setSave] = useState<Save>(loadSave);
  const [phase, setPhase] = useState<"menu"|"playing"|"paused"|"over">("menu");
  const [panel, setPanel] = useState<string|null>(null);
  const [shopTab, setShopTab] = useState("power");
  const [hud, setHud] = useState<HudState|null>(null);
  const [result, setResult] = useState<RunResult|null>(null);
  const [revives, setRevives] = useState(0);
  const [toasts, setToasts] = useState<{ id:number; msg:string; kind:string }[]>([]);
  const [charFilter, setCharFilter] = useState("All");
  const [boxModal, setBoxModal] = useState<any>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [installEvt, setInstallEvt] = useState<any>(null);

  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<RunnerEngine|null>(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const saveRef = useRef(save); saveRef.current = save;
  const creditedRef = useRef({ keys:0, boxes:0 });
  const finalizedRef = useRef(false);
  const touchRef = useRef<{ x:number; y:number; t:number; moved:boolean }|null>(null);
  const lastTapRef = useRef(0);

  const world = worldById(save.world), char = charById(save.char), board = boardById(save.board);
  const outfit = OUTFITS.find(o=>o.id===save.outfit) ?? OUTFITS[0];
  const baseMult = Math.min(6, 1 + Math.floor(save.claimed.length/3));
  const claimable = MISSIONS.filter(m=>!save.claimed.includes(m.id) && (save.stats[m.stat]??0) >= m.target).length;
  const today = new Date().toISOString().slice(0,10);
  const dailyReady = save.lastDaily !== today;

  const toast = (msg:string, kind="info") => {
    const id = Date.now()+Math.random();
    setToasts(t=>[...t.slice(-2), { id, msg, kind }]);
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)), 2300);
  };
  const configFor = (s:Save) => ({
    world:worldById(s.world), char:charById(s.char), board:boardById(s.board),
    outfit:OUTFITS.find(o=>o.id===s.outfit) ?? OUTFITS[0],
    quality:s.settings.quality, shake:s.settings.shake,
    upgrades:s.upgrades, baseMult:Math.min(6,1+Math.floor(s.claimed.length/3)), boardCharges:s.boards,
  });

  useEffect(()=>{
    if (!mountRef.current || engineRef.current) return;
    const eng = new RunnerEngine(mountRef.current, configFor(saveRef.current), {
      onHud:setHud,
      onToast:(m,k)=>toast(m,k),
      onBoardUsed:()=>setSave(s=>({ ...s, boards:Math.max(0,s.boards-1) })),
      onCrash:(r)=>{
        // credit keys/boxes straight away so they can pay for the revive
        const dk = r.keys-creditedRef.current.keys, db = r.boxes-creditedRef.current.boxes;
        creditedRef.current = { keys:r.keys, boxes:r.boxes };
        if (dk||db) setSave(s=>({ ...s, keys:s.keys+dk, boxes:s.boxes+db }));
        setResult(r); setPhase("over");
        if (r.score > saveRef.current.best && r.score > 0) setTimeout(()=>audio.record(), 350);
      },
    });
    engineRef.current = eng;
    (window as any).__railRush = eng; // handy for debugging / automated playtests
    // deliberately no teardown: the canvas lives for the page's life
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(()=>{ try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} }, [save]);
  useEffect(()=>{ engineRef.current?.applyConfig(configFor(save));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.char, save.board, save.world, save.outfit, save.settings.quality, save.settings.shake, save.upgrades, save.claimed]);
  useEffect(()=>{ audio.setMusic(save.settings.music); audio.setSfx(save.settings.sfx); }, [save.settings.music, save.settings.sfx]);
  useEffect(()=>{ audio.intensity = phase==="playing" ? 1 : 0; }, [phase]);
  useEffect(()=>{
    const onVis = () => { if (document.hidden && phaseRef.current==="playing") pauseGame(); };
    const onInstall = (e:any) => { e.preventDefault(); setInstallEvt(e); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("beforeinstallprompt", onInstall);
    return ()=>{ document.removeEventListener("visibilitychange", onVis); window.removeEventListener("beforeinstallprompt", onInstall); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── run flow ──
  const wakeAudio = () => { audio.init(); audio.setMusic(saveRef.current.settings.music);
    audio.setSfx(saveRef.current.settings.sfx); audio.startMusic(worldById(saveRef.current.world)); };
  const finalize = () => {
    if (!result || finalizedRef.current) return;
    finalizedRef.current = true;
    setSave(s=>{
      const stats = { ...s.stats };
      Object.entries(result.stats).forEach(([k,v])=>{ stats[k]=(stats[k]??0)+v; });
      return { ...s, coins:s.coins+result.coins, stats,
        best:Math.max(s.best,result.score), bestDist:Math.max(s.bestDist,result.distance),
        runs:[{ score:result.score, dist:result.distance, coins:result.coins,
          world:worldById(s.world).name, char:charById(s.char).name, date:new Date().toISOString().slice(0,10) },
          ...s.runs].slice(0,40) };
    });
  };
  const startRun = () => {
    finalize();
    creditedRef.current = { keys:0, boxes:0 }; finalizedRef.current = false;
    setResult(null); setRevives(0); setPanel(null); setHud(null);
    engineRef.current?.applyConfig(configFor(saveRef.current));
    engineRef.current?.startRun();
    setPhase("playing"); wakeAudio(); audio.intensity = 1;
  };
  const goHome = () => {
    finalize(); setResult(null); setPanel(null);
    engineRef.current?.toMenu(); setPhase("menu");
  };
  function pauseGame(){ if (phaseRef.current==="playing"){ engineRef.current?.pause(); setPhase("paused"); } }
  const resumeGame = () => { engineRef.current?.resume(); setPhase("playing"); };
  const reviveCost = revives+1;
  const doRevive = () => {
    if (save.keys < reviveCost){ toast(`You need ${reviveCost} key${reviveCost>1?"s":""} to revive`,"warn"); audio.denied(); return; }
    setSave(s=>({ ...s, keys:s.keys-reviveCost }));
    setRevives(r=>r+1); setPhase("playing");
    engineRef.current?.revive();
  };

  // ── input ──
  useEffect(()=>{
    const onKey = (e:KeyboardEvent) => {
      const eng = engineRef.current; if (!eng) return;
      const k = e.key.toLowerCase();
      if ([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k)) e.preventDefault();
      if (e.repeat) return;
      wakeAudio();
      if (phaseRef.current==="playing"){
        if (k==="arrowleft"||k==="a") eng.move(-1);
        else if (k==="arrowright"||k==="d") eng.move(1);
        else if (k==="arrowup"||k==="w"||k===" ") eng.jump();
        else if (k==="arrowdown"||k==="s") eng.slide();
        else if (k==="b"||k==="shift"||k==="x") eng.activateBoard();
        else if (k==="p"||k==="escape") pauseGame();
      } else if (phaseRef.current==="paused"){
        if (k==="p"||k==="escape"||k===" ") resumeGame();
        else if (k==="r") startRun();
      } else if (phaseRef.current==="over"){
        if (k==="r"||k==="enter") startRun();
        else if (k==="escape") goHome();
      } else if (phaseRef.current==="menu" && !panelRef.current){
        if (k==="enter"||k===" ") startRun();
      }
      if (k==="m") setSave(s=>({ ...s, settings:{ ...s.settings, music:!s.settings.music } }));
    };
    window.addEventListener("keydown", onKey);
    return ()=>window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, revives]);
  const panelRef = useRef(panel); panelRef.current = panel;

  const onPointerDown = (e:React.PointerEvent) => {
    touchRef.current = { x:e.clientX, y:e.clientY, t:performance.now(), moved:false };
  };
  const onPointerMove = (e:React.PointerEvent) => {
    const t = touchRef.current, eng = engineRef.current;
    if (!t || !eng || phaseRef.current!=="playing") return;
    const dx = e.clientX-t.x, dy = e.clientY-t.y;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    t.moved = true;
    if (Math.abs(dx) > Math.abs(dy)) eng.move(dx>0?1:-1);
    else if (dy < 0) eng.jump(); else eng.slide();
    t.x = e.clientX; t.y = e.clientY; // allow chained swipes in one touch
  };
  const onPointerUp = () => {
    const t = touchRef.current; touchRef.current = null;
    if (!t || t.moved || performance.now()-t.t > 260 || phaseRef.current!=="playing") return;
    const now = performance.now();
    if (now-lastTapRef.current < 340){ engineRef.current?.activateBoard(); lastTapRef.current = 0; }
    else lastTapRef.current = now;
  };

  // ── economy ──
  const pay = (coins=0, keys=0) => {
    if (save.coins < coins){ toast(`Not enough coins — you need ${fmt(coins-save.coins)} more`,"warn"); audio.denied(); return false; }
    if (save.keys < keys){ toast(`Not enough keys — you need ${keys-save.keys} more`,"warn"); audio.denied(); return false; }
    return true;
  };
  const buyCharacter = (c:CharacterDef) => {
    if (save.unlockedChars.includes(c.id)){ setSave(s=>({ ...s, char:c.id })); audio.click(); return; }
    if (!pay(c.price, c.keys??0)) return;
    setSave(s=>({ ...s, coins:s.coins-c.price, keys:s.keys-(c.keys??0),
      unlockedChars:[...s.unlockedChars,c.id], char:c.id }));
    audio.purchase(); toast(`${c.name} joined the crew!`,"reward");
  };
  const buyBoard = (b:BoardDef) => {
    if (save.unlockedBoards.includes(b.id)){ setSave(s=>({ ...s, board:b.id })); audio.click(); return; }
    if (!pay(b.price, b.keys??0)) return;
    setSave(s=>({ ...s, coins:s.coins-b.price, keys:s.keys-(b.keys??0),
      unlockedBoards:[...s.unlockedBoards,b.id], board:b.id, boards:s.boards+2 }));
    audio.purchase(); toast(`${b.name} unlocked — 2 charges included`,"reward");
  };
  const buyOutfit = (o:typeof OUTFITS[number]) => {
    if (save.unlockedOutfits.includes(o.id)){ setSave(s=>({ ...s, outfit:o.id })); audio.click(); return; }
    if (!pay(o.price)) return;
    setSave(s=>({ ...s, coins:s.coins-o.price, unlockedOutfits:[...s.unlockedOutfits,o.id], outfit:o.id }));
    audio.purchase(); toast(`${o.name} outfit equipped`,"reward");
  };
  const upgrade = (id:string) => {
    const lvl = save.upgrades[id] ?? 1; if (lvl>=5) return;
    const price = upgradePrice(lvl); if (!pay(price)) return;
    setSave(s=>({ ...s, coins:s.coins-price, upgrades:{ ...s.upgrades, [id]:lvl+1 } }));
    audio.purchase(); toast(`${POWER_META[id].name} upgraded to level ${lvl+1}`,"reward");
  };
  const claimMission = (m:typeof MISSIONS[number]) => {
    setSave(s=>({ ...s, claimed:[...s.claimed,m.id], coins:s.coins+m.coins,
      keys:s.keys+(m.keys??0), boards:s.boards+(m.boards??0), boxes:s.boxes+(m.boxes??0) }));
    audio.purchase(); toast(`Mission complete · +${fmt(m.coins)} coins`,"reward");
  };
  const claimDaily = () => {
    if (!dailyReady){ toast("Today's reward is already collected — come back tomorrow","info"); return; }
    setSave(s=>({ ...s, lastDaily:today, coins:s.coins+600, boxes:s.boxes+1, boards:s.boards+3 }));
    audio.box(); toast("Daily reward: 600 coins, a mystery box and 3 boards","reward");
  };
  const rollBox = () => {
    const lockedChars = CHARACTERS.filter(c=>!save.unlockedChars.includes(c.id) && !c.keys);
    const lockedBoards = BOARDS.filter(b=>!save.unlockedBoards.includes(b.id) && !b.keys);
    const r = Math.random();
    if (r<.07 && lockedChars.length){ const c=lockedChars[Math.floor(Math.random()*lockedChars.length)];
      return { kind:"char", id:c.id, title:c.name, sub:"A new runner hops out of the box!" }; }
    if (r<.14 && lockedBoards.length){ const b=lockedBoards[Math.floor(Math.random()*lockedBoards.length)];
      return { kind:"boarditem", id:b.id, title:b.name, sub:"A hoverboard, still smelling of the factory." }; }
    if (r<.30) return { kind:"keys", amount:2+Math.floor(Math.random()*2), title:"Keys", sub:"Good for revives and rare unlocks." };
    if (r<.46) return { kind:"boards", amount:6, title:"Hoverboard charges", sub:"Six crash-free rides, on the house." };
    if (r<.56) return { kind:"coins", amount:2200, title:"Jackpot!", sub:"The conductor's lost change jar." };
    return { kind:"coins", amount:350+Math.floor(Math.random()*750), title:"Coins", sub:"Fresh from the ticket machine." };
  };
  const openBox = () => {
    if (save.boxes<=0){ toast("No mystery boxes — find them on the tracks or buy one","warn"); audio.denied(); return; }
    const reward = rollBox();
    setSave(s=>({ ...s, boxes:s.boxes-1 }));
    setBoxModal({ reward, open:false }); audio.click();
  };
  const revealBox = () => {
    const r = boxModal.reward;
    setSave(s=>{
      if (r.kind==="coins") return { ...s, coins:s.coins+r.amount };
      if (r.kind==="keys") return { ...s, keys:s.keys+r.amount };
      if (r.kind==="boards") return { ...s, boards:s.boards+r.amount };
      if (r.kind==="char") return { ...s, unlockedChars:[...s.unlockedChars,r.id], char:r.id };
      return { ...s, unlockedBoards:[...s.unlockedBoards,r.id], board:r.id, boards:s.boards+2 };
    });
    setBoxModal({ ...boxModal, open:true }); audio.record();
  };

  // ── shared UI pieces ──
  const Currencies = ({ compact=false }:{ compact?:boolean }) => (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <button onClick={()=>{ setShopTab("bundles"); setPanel("shop"); audio.click(); }}
        className="pill flex items-center gap-1.5 rounded-full py-1 pl-2.5 pr-1 text-sm font-black">
        <CoinIcon size={19}/><span className="tabular-nums">{fmt(save.coins)}</span>
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[#22c55e] text-white"><Plus size={13} strokeWidth={3.4}/></span>
      </button>
      <div className="pill flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-black">
        <Key size={16} className="text-[#ffd23f]"/><span className="tabular-nums">{save.keys}</span>
      </div>
      {!compact && <div className="pill hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-black sm:flex">
        <Zap size={16} className="text-[#22d3ee]"/><span className="tabular-nums">{save.boards}</span>
      </div>}
    </div>
  );
  const Price = ({ coins, keys }:{ coins:number; keys?:number }) => keys
    ? <span className="inline-flex items-center gap-1.5"><Key size={16} className="text-[#ffd23f]"/>{keys}</span>
    : <span className="inline-flex items-center gap-1.5"><CoinIcon size={17}/>{fmt(coins)}</span>;

  const CharacterGrid = () => {
    const list = CHARACTERS.filter(c=>charFilter==="All" || c.cat===charFilter);
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {list.map(c=>{
          const owned = save.unlockedChars.includes(c.id), active = save.char===c.id;
          return (
            <article key={c.id} className={`card overflow-hidden rounded-3xl ${active?"outline-3 outline-[#ffd23f]":""}`}>
              <div className="dots relative" style={{ backgroundColor:`${c.top}2e` }}>
                <CharacterArt c={c} className="mx-auto h-36 sm:h-40"/>
                <span className="absolute left-2 top-2 rounded-full bg-[#0d142a]/85 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#ffd23f]">{c.cat}</span>
                {active && <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#ffd23f] text-[#14213d]"><Check size={16} strokeWidth={3.4}/></span>}
                {!owned && <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#0d142a]/85 text-white/80"><Lock size={13}/></span>}
              </div>
              <div className="p-3">
                <h3 className="font-display text-[15px] leading-tight">{c.name}</h3>
                <p className="mt-0.5 line-clamp-2 min-h-8 text-[11.5px] font-bold leading-tight text-white/60">{c.desc}</p>
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#0fb5a3]/18 px-2 py-0.5 text-[11px] font-black text-[#2dd4bf]">
                  <Sparkles size={11}/>{c.bonus.label}</span>
                <button onClick={()=>buyCharacter(c)} disabled={active}
                  className={`btn3d mt-2.5 w-full rounded-xl py-2 text-sm font-black ${active?"bg-[#33436e] text-white/70":owned?"bg-[#0fb5a3] text-[#052e2a]":"bg-[#ffd23f] text-[#4a3200]"}`}>
                  {active ? "Selected" : owned ? "Run as "+c.name.split(" ")[0] : <Price coins={c.price} keys={c.keys}/>}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  };
  const BoardGrid = () => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {BOARDS.map(b=>{
        const owned = save.unlockedBoards.includes(b.id), active = save.board===b.id;
        return (
          <article key={b.id} className={`card overflow-hidden rounded-3xl ${active?"outline-3 outline-[#ffd23f]":""}`}>
            <div className="dots relative bg-[#16224a] px-3 pt-2">
              <BoardArt b={b} className="mx-auto h-24"/>
              {active && <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#ffd23f] text-[#14213d]"><Check size={16} strokeWidth={3.4}/></span>}
              {!owned && <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#0d142a]/85 text-white/80"><Lock size={13}/></span>}
            </div>
            <div className="p-3">
              <h3 className="font-display text-[15px] leading-tight">{b.name}</h3>
              <p className="mt-0.5 line-clamp-2 min-h-8 text-[11.5px] font-bold leading-tight text-white/60">{b.desc}</p>
              <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-black"
                style={{ backgroundColor:`${b.glow}26`, color:b.glow }}>
                <Zap size={11}/>{ABILITY_LABEL[b.ability]}</span>
              <button onClick={()=>buyBoard(b)} disabled={active}
                className={`btn3d mt-2.5 w-full rounded-xl py-2 text-sm font-black ${active?"bg-[#33436e] text-white/70":owned?"bg-[#0fb5a3] text-[#052e2a]":"bg-[#ffd23f] text-[#4a3200]"}`}>
                {active ? "Equipped" : owned ? "Equip board" : <Price coins={b.price} keys={b.keys}/>}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );

  const hint = phase==="playing" && hud && (save.stats.runs??0) < 3
    ? hud.distance < 22 ? "Swipe or use ← → to change lanes"
      : hud.distance < 46 ? "Swipe up or press Space to jump"
      : hud.distance < 82 ? "Take the ramp and ride the train roof"
      : hud.distance < 128 ? "Swipe down or press ↓ to slide"
      : hud.distance < 185 ? "Double-tap or press B for your hoverboard" : null
    : null;

  const level = 1 + Math.floor((save.stats.distance??0)/4000) + Math.floor(save.claimed.length/5);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#14213d]" onPointerDown={wakeAudio}>
      <div ref={mountRef} className="absolute inset-0"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={()=>{ touchRef.current=null; }}/>
      <div className="pointer-events-none absolute inset-0" style={{ boxShadow:"inset 0 0 130px rgba(8,12,28,.42)" }}/>
      {phase==="playing" && hud?.danger && (
        <div className="anim-danger pointer-events-none absolute inset-0 z-10"
          style={{ boxShadow:"inset 0 0 90px 18px rgba(220,38,38,.75)" }}/>
      )}

      {/* toasts */}
      <div className="pointer-events-none absolute left-1/2 top-[74px] z-[70] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-1.5 px-4 sm:top-20">
        {toasts.map(t=>(
          <div key={t.id} className={`anim-toast flex items-center gap-2 rounded-full border-2 px-4 py-1.5 text-[13px] font-black shadow-[0_4px_0_rgba(8,12,28,.5)]
            ${t.kind==="danger"||t.kind==="warn" ? "border-[#7c1d16] bg-[#ff5347] text-white"
              : t.kind==="power" ? "border-[#7c5200] bg-[#ffd23f] text-[#4a3200]"
              : t.kind==="board" ? "border-[#0e5a6d] bg-[#22d3ee] text-[#06303d]"
              : t.kind==="reward"||t.kind==="key"||t.kind==="box"||t.kind==="token"||t.kind==="coin" ? "border-[#0a5c51] bg-[#0fb5a3] text-[#042b27]"
              : "border-white/20 bg-[#1d2c50] text-[#fff6e5]"}`}>
            {t.kind==="danger" ? <TrainFront size={15}/> : t.kind==="warn" ? <Shield size={15}/>
              : t.kind==="power" ? <Sparkles size={15}/> : t.kind==="coin" ? <CoinIcon size={15}/>
              : t.kind==="key" ? <Key size={15}/> : t.kind==="box" ? <Package size={15}/> : <Check size={15} strokeWidth={3.2}/>}
            {t.msg}
          </div>
        ))}
      </div>

      {/* ══════════ HUD ══════════ */}
      {(phase==="playing"||phase==="paused") && hud && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <button onClick={pauseGame} aria-label="Pause"
                className="btn3d pointer-events-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#1d2c50]/92 text-white">
                <Pause size={20} strokeWidth={3}/>
              </button>
              <div>
                <div className="hud-num font-display text-[clamp(24px,5.4vw,40px)] leading-none text-white tabular-nums">{fmt(hud.score)}</div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className={`rounded-lg px-2 py-0.5 text-[12px] font-black shadow-[0_3px_0_rgba(8,12,28,.5)]
                    ${hud.powers.some(p=>p.id==="multiplier") ? "bg-[#f59e0b] text-[#4a2a00]" : "bg-[#1d2c50]/92 text-[#ffd23f]"}`}>
                    ×{hud.mult} MULTIPLIER</span>
                  <span className="rounded-lg bg-[#1d2c50]/80 px-2 py-0.5 text-[12px] font-black text-white/85 tabular-nums">{fmt(hud.distance)} m</span>
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <div className="pill flex items-center gap-2 rounded-full px-3 py-1.5">
                <CoinIcon size={22}/><span className="font-display text-lg leading-none tabular-nums">{hud.coins}</span>
              </div>
              {(hud.keys>0||hud.boxes>0||hud.tokens>0) && (
                <div className="pill flex items-center gap-2.5 rounded-full px-3 py-1 text-[12px] font-black">
                  {hud.keys>0 && <span className="flex items-center gap-1"><Key size={13} className="text-[#ffd23f]"/>{hud.keys}</span>}
                  {hud.boxes>0 && <span className="flex items-center gap-1"><Package size={13} className="text-[#c4b5fd]"/>{hud.boxes}</span>}
                  {hud.tokens>0 && <span className="flex items-center gap-1"><Sparkles size={13} style={{ color:world.tokenColor }}/>{hud.tokens}</span>}
                </div>
              )}
            </div>
          </div>

          {/* active power-ups */}
          <div className="mt-3 flex flex-col gap-1.5">
            {hud.board.active && (
              <div className="flex w-44 items-center gap-2 rounded-xl bg-[#0d142a]/78 px-2 py-1.5 backdrop-blur-sm">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ backgroundColor:board.glow }}>
                  <Zap size={15} className="text-[#14213d]"/></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10.5px] font-black uppercase tracking-wide">{board.name}{hud.board.hits>1?" · armor ×2":""}</div>
                  <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-white/18">
                    <div className="h-full rounded-full transition-[width] duration-100" style={{ width:`${hud.board.t/hud.board.max*100}%`, backgroundColor:board.glow }}/>
                  </div>
                </div>
              </div>
            )}
            {hud.powers.map(p=>{
              const M = POWER_META[p.id]; if (!M) return null; const Icon = M.icon;
              return (
                <div key={p.id} className="anim-toast flex w-44 items-center gap-2 rounded-xl bg-[#0d142a]/78 px-2 py-1.5 backdrop-blur-sm">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ backgroundColor:M.color }}>
                    <Icon size={15} className="text-[#14213d]"/></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-[10.5px] font-black uppercase tracking-wide">
                      <span className="truncate">{M.name}</span><span className="tabular-nums">{p.t.toFixed(0)}s</span></div>
                    <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-white/18">
                      <div className="h-full rounded-full transition-[width] duration-100" style={{ width:`${p.t/p.max*100}%`, backgroundColor:M.color }}/>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {hud.danger && (
            <div className="absolute left-1/2 top-[max(0.9rem,env(safe-area-inset-top))] -translate-x-1/2">
              <span className="anim-danger flex items-center gap-1.5 rounded-full bg-[#dc2626] px-3 py-1 text-[11px] font-black uppercase tracking-widest text-white shadow-[0_3px_0_rgba(8,12,28,.5)]">
                <Shield size={12}/>Inspector close
              </span>
            </div>
          )}

          <div className="mt-auto flex items-end justify-between gap-3 pb-[env(safe-area-inset-bottom)]">
            <div className="min-h-6">
              {hint && (
                <div className="anim-toast flex items-center gap-2 rounded-2xl bg-[#0d142a]/82 px-3.5 py-2.5 text-[13px] font-black backdrop-blur-sm">
                  <Hand size={16} className="anim-swipe text-[#ffd23f]"/>{hint}
                </div>
              )}
              {!hint && <div className="hidden items-center gap-1.5 rounded-full bg-[#0d142a]/55 px-3 py-1 text-[11px] font-black text-white/70 md:flex">
                <Gauge size={12}/>{Math.round(hud.speed*3.6)} km/h · {world.name}</div>}
            </div>
            <button onClick={()=>engineRef.current?.activateBoard()} aria-label="Activate hoverboard"
              className={`btn3d pointer-events-auto relative grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full border-4 sm:h-[84px] sm:w-[84px]
                ${hud.board.active ? "border-white/30 bg-[#33436e]/90" : hud.board.charges>0 ? "border-[#fff6e5] text-[#14213d]" : "border-white/25 bg-[#33436e]/90 text-white/50"}`}
              style={!hud.board.active && hud.board.charges>0 ? { backgroundColor:board.glow } : undefined}>
              <span className="flex flex-col items-center leading-none">
                <Zap size={26} strokeWidth={2.8}/>
                <span className="mt-0.5 text-[9px] font-black uppercase tracking-wide">{hud.board.active?"Riding":"Board"}</span>
              </span>
              <span className="absolute -right-1 -top-1 grid h-7 min-w-7 place-items-center rounded-full border-2 border-[#14213d] bg-[#ff5347] px-1 text-[12px] font-black text-white">
                {hud.board.charges}</span>
            </button>
          </div>
        </div>
      )}

      {/* ══════════ MAIN MENU ══════════ */}
      {phase==="menu" && !panel && (
        <div className="absolute inset-0 z-20 flex flex-col p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5">
          <header className="anim-fade flex items-start justify-between gap-3">
            <button onClick={()=>{ setPanel("records"); audio.click(); }}
              className="pill flex items-center gap-2.5 rounded-2xl py-1.5 pl-1.5 pr-3 text-left">
              <span className="dots grid h-10 w-10 place-items-end justify-center overflow-hidden rounded-xl" style={{ backgroundColor:world.sky }}>
                <CharacterArt c={char} outfitTop={outfit.top} outfitAccent={outfit.accent} className="h-11 translate-y-1.5 scale-125"/>
              </span>
              <span className="leading-tight">
                <span className="block text-[12.5px] font-black">{char.name} <span className="text-[#ffd23f]">· Lv {level}</span></span>
                <span className="mt-1 block h-1.5 w-24 overflow-hidden rounded-full bg-white/18">
                  <span className="block h-full rounded-full bg-[#0fb5a3]"
                    style={{ width:`${Math.min(100,((save.stats.distance??0)%4000)/40+6)}%` }}/>
                </span>
              </span>
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Currencies/>
              <button onClick={()=>{ setPanel("settings"); audio.click(); }} aria-label="Settings"
                className="btn3d grid h-10 w-10 place-items-center rounded-full bg-[#1d2c50]/92 text-white">
                <Settings size={18}/>
              </button>
            </div>
          </header>

          <div className="pointer-events-none mt-2 sm:mt-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#14213d] px-3 py-1 text-[10px] font-black uppercase tracking-[.14em] text-[#ffd23f]">
              <TrainFront size={12}/>Five worlds · One furious inspector
            </span>
            <h1 className="font-display mt-1.5 leading-[.86]">
              <span className="logo-line block text-[clamp(40px,9.5vw,88px)]">RAIL</span>
              <span className="block text-[clamp(40px,9.5vw,88px)]">
                <span className="logo-coral">RUSH</span>
                <span className="ml-2 inline-block -rotate-6 rounded-xl bg-[#ffd23f] px-2 py-0.5 align-top text-[clamp(15px,3.4vw,30px)] text-[#14213d] shadow-[0_4px_0_rgba(8,12,28,.5)]">3D</span>
              </span>
            </h1>
            <p className="mt-2 hidden max-w-xs text-[14px] font-extrabold leading-snug text-white drop-shadow-[0_2px_3px_rgba(8,12,28,.8)] sm:block">
              Spray the yard, dodge the expresses and don't let the inspector — or his dog — get a hand on you.
            </p>
            {save.best>0 && (
              <div className="pointer-events-auto mt-2.5 inline-flex items-center gap-2 rounded-full bg-[#0d142a]/85 px-3 py-1.5 text-[12.5px] font-black">
                <Trophy size={14} className="text-[#ffd23f]"/>Best {fmt(save.best)}
                <span className="text-white/50">·</span><span className="text-white/75">{fmt(save.bestDist)} m</span>
                <span className="rounded-md bg-[#ffd23f] px-1.5 text-[#4a3200]">×{baseMult}</span>
              </div>
            )}
          </div>

          {/* side actions */}
          <div className="absolute right-3 top-[26%] flex flex-col gap-2.5 sm:right-5">
            {[
              { label:"Daily", icon:Gift, bg:"#ff5347", fn:claimDaily, badge:dailyReady?"!":null },
              { label:"Boxes", icon:Package, bg:"#7e35c2", fn:()=>{ save.boxes>0?openBox():(setShopTab("boxes"),setPanel("shop")); }, badge:save.boxes>0?String(save.boxes):null },
              { label:"League", icon:Trophy, bg:"#d97706", fn:()=>{ setPanel("records"); audio.click(); }, badge:null },
              { label:"How to", icon:CircleHelp, bg:"#1d6fb8", fn:()=>{ setPanel("help"); audio.click(); }, badge:null },
            ].map(a=>(
              <button key={a.label} onClick={a.fn} className="group relative flex flex-col items-center gap-1">
                <span className="btn3d grid h-12 w-12 place-items-center rounded-2xl border-2 border-white/25 text-white sm:h-14 sm:w-14" style={{ backgroundColor:a.bg }}>
                  <a.icon size={22}/>
                </span>
                <span className="rounded-md bg-[#0d142a]/80 px-1.5 text-[9.5px] font-black uppercase tracking-wide text-white">{a.label}</span>
                {a.badge && <span className="anim-wiggle absolute -right-1 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-[#dc2626] px-1 text-[11px] font-black text-white">{a.badge}</span>}
              </button>
            ))}
          </div>

          <div className="mt-auto pb-[env(safe-area-inset-bottom)]">
            <div className="mx-auto flex w-full max-w-4xl items-end justify-center gap-2.5 sm:gap-4">
              {/* world card */}
              <button onClick={()=>{ setPanel("worlds"); audio.click(); }}
                className="card anim-rise hidden w-44 shrink-0 overflow-hidden rounded-3xl text-left transition hover:-translate-y-1 min-[520px]:block">
                <WorldArt w={world} className="h-[74px] w-full"/>
                <span className="flex items-center justify-between px-3 py-2">
                  <span className="leading-tight">
                    <span className="block font-display text-[12.5px]">{world.name}</span>
                    <span className="block text-[10.5px] font-black text-white/55">{world.tag}</span>
                  </span>
                  <Globe size={16} className="shrink-0 text-[#22d3ee]"/>
                </span>
              </button>
              <div className="flex flex-col items-center">
                <button onClick={startRun}
                  className="btn3d anim-play group relative flex items-center gap-3 rounded-[26px] border-4 border-[#fff6e5] bg-[#ff5347] px-9 py-4 text-white shadow-[0_8px_0_rgba(8,12,28,.55)] sm:px-14 sm:py-5">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-[#ff5347] sm:h-12 sm:w-12">
                    <Play size={24} fill="currentColor" className="ml-0.5"/>
                  </span>
                  <span className="font-display text-[clamp(26px,6vw,40px)] leading-none tracking-wide">RUN!</span>
                </button>
                <span className="mt-2 rounded-full bg-[#0d142a]/72 px-3 py-1 text-[11px] font-black text-white/90">
                  {world.name} · {char.name} · {board.name}
                </span>
              </div>
              {/* loadout */}
              <button onClick={()=>{ setPanel("boards"); audio.click(); }}
                className="card anim-rise hidden w-44 shrink-0 overflow-hidden rounded-3xl text-left transition hover:-translate-y-1 min-[520px]:block">
                <span className="dots block bg-[#16224a] px-2 pt-1"><BoardArt b={board} className="mx-auto h-[74px]"/></span>
                <span className="flex items-center justify-between px-3 py-2">
                  <span className="leading-tight">
                    <span className="block font-display text-[12.5px]">{board.name}</span>
                    <span className="block text-[10.5px] font-black" style={{ color:board.glow }}>{ABILITY_LABEL[board.ability]} · ×{save.boards}</span>
                  </span>
                  <Zap size={16} className="shrink-0 text-[#ffd23f]"/>
                </span>
              </button>
            </div>

            <nav className="card mx-auto mt-3 grid w-full max-w-2xl grid-cols-5 gap-1 rounded-[26px] p-1.5 sm:mt-4">
              {[
                { id:"chars", label:"Runners", icon:Users, color:"#ff7a59", badge:null as string|null },
                { id:"boards", label:"Boards", icon:Zap, color:"#22d3ee", badge:null },
                { id:"worlds", label:"Worlds", icon:Globe, color:"#2dd4bf", badge:null },
                { id:"shop", label:"Shop", icon:ShoppingBag, color:"#ffd23f", badge:null },
                { id:"missions", label:"Missions", icon:Target, color:"#f471b5", badge:claimable?String(claimable):null },
              ].map(n=>(
                <button key={n.id} onClick={()=>{ setPanel(n.id); audio.click(); }}
                  className="relative flex flex-col items-center gap-1 rounded-[20px] py-2.5 transition hover:bg-white/8 active:scale-95 sm:py-3">
                  <n.icon size={23} style={{ color:n.color }}/>
                  <span className="text-[10.5px] font-black uppercase tracking-wide text-white/90 sm:text-[11.5px]">{n.label}</span>
                  {n.badge && <span className="absolute right-2 top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#dc2626] px-1 text-[10px] font-black text-white">{n.badge}</span>}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* ══════════ PAUSE ══════════ */}
      {phase==="paused" && !panel && (
        <div className="anim-fade absolute inset-0 z-30 grid place-items-center bg-[#0d142a]/72 p-4 backdrop-blur-[3px]">
          <div className="card anim-pop w-full max-w-sm overflow-hidden rounded-[28px]">
            <div className="stripes h-2.5"/>
            <div className="p-5">
              <h2 className="font-display text-center text-3xl">PAUSED</h2>
              <p className="mt-1 text-center text-[13px] font-black text-white/60">
                {hud ? `${fmt(hud.score)} points · ${fmt(hud.distance)} m · ${world.name}` : world.name}
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button onClick={resumeGame} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#0fb5a3] py-3.5 font-display text-lg text-[#042b27]">
                  <Play size={20} fill="currentColor"/>KEEP RUNNING</button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button onClick={startRun} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#ffd23f] py-3 font-black text-[#4a3200]">
                    <RotateCcw size={17}/>Restart</button>
                  <button onClick={()=>setPanel("settings")} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#33436e] py-3 font-black text-white">
                    <Settings size={17}/>Settings</button>
                </div>
                <button onClick={goHome} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#33436e] py-3 font-black text-white">
                  <Home size={17}/>Back to the yard</button>
              </div>
              <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11.5px] font-bold text-white/50">
                <Keyboard size={13}/>Arrows / WASD to move · B for board · P to pause
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ GAME OVER ══════════ */}
      {phase==="over" && result && !panel && (
        <div className="anim-fade absolute inset-0 z-30 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5 md:items-center md:justify-end">
          <div className="card anim-pop max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[28px] scrollthin md:mr-6">
            <div className="stripes h-2.5"/>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[30px] leading-none text-[#ff7a59]">CAUGHT!</h2>
                  <p className="mt-1.5 max-w-[260px] text-[12.5px] font-bold leading-snug text-white/62">{result.reason}</p>
                </div>
                {result.score>save.best && result.score>0 && (
                  <span className="anim-wiggle flex shrink-0 -rotate-6 items-center gap-1 rounded-xl bg-[#ffd23f] px-2.5 py-1.5 text-[12px] font-black text-[#4a3200] shadow-[0_4px_0_rgba(8,12,28,.45)]">
                    <Crown size={14}/>NEW RECORD</span>
                )}
              </div>
              <div className="mt-4 rounded-2xl bg-[#0d142a]/70 px-4 py-3 text-center">
                <div className="text-[10px] font-black uppercase tracking-[.18em] text-white/50">Score</div>
                <div className="font-display text-[42px] leading-none tabular-nums">{fmt(result.score)}</div>
                <div className="mt-1 text-[12px] font-black text-white/55">
                  Best {fmt(Math.max(save.best,result.score))} · ×{baseMult} multiplier
                </div>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  { v:fmt(result.distance)+"m", l:"Distance", icon:<Route size={15} className="mx-auto text-[#22d3ee]"/> },
                  { v:String(result.coins), l:"Coins", icon:<span className="flex justify-center"><CoinIcon size={16}/></span> },
                  { v:String(result.tokens), l:world.token+"s", icon:<Sparkles size={15} className="mx-auto" style={{ color:world.tokenColor }}/> },
                  { v:String(result.boxes+result.keys), l:"Loot", icon:<Package size={15} className="mx-auto text-[#c4b5fd]"/> },
                ].map(x=>(
                  <div key={x.l} className="rounded-2xl bg-white/6 px-1 py-2.5">
                    {x.icon}<div className="mt-1 text-[15px] font-black leading-none tabular-nums">{x.v}</div>
                    <div className="mt-1 truncate text-[9.5px] font-black uppercase tracking-wide text-white/50">{x.l}</div>
                  </div>
                ))}
              </div>
              {claimable>0 && (
                <button onClick={()=>{ finalize(); setPanel("missions"); }}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f471b5]/16 py-2.5 text-[13px] font-black text-[#f9a8d4]">
                  <Target size={15}/>{claimable} mission reward{claimable>1?"s":""} waiting to claim
                </button>
              )}
              <div className="mt-4 flex flex-col gap-2.5">
                <button onClick={doRevive}
                  className={`btn3d flex items-center justify-center gap-2.5 rounded-2xl py-3.5 font-display text-[17px] ${save.keys>=reviveCost?"bg-[#0fb5a3] text-[#042b27]":"bg-[#33436e] text-white/55"}`}>
                  <Key size={19}/>REVIVE · {reviveCost} KEY{reviveCost>1?"S":""}
                  <span className="rounded-lg bg-[#0d142a]/35 px-2 py-0.5 font-sans text-[12px] font-black text-white">you have {save.keys}</span>
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button onClick={startRun} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#ff5347] py-3.5 font-display text-[15px] text-white">
                    <RotateCcw size={17}/>RUN AGAIN</button>
                  <button onClick={goHome} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#33436e] py-3.5 font-black text-white">
                    <Home size={17}/>The yard</button>
                </div>
                {save.boxes>0 && (
                  <button onClick={openBox} className="btn3d flex items-center justify-center gap-2 rounded-2xl bg-[#7e35c2] py-3 font-black text-white">
                    <Package size={17}/>Open a mystery box ({save.boxes} owned)</button>
                )}
              </div>
              <p className="mt-3 text-center text-[11px] font-bold text-white/45">Press R to run again instantly</p>
            </div>
          </div>
        </div>
      )}

      {/* ══════════ PANELS ══════════ */}
      {panel && (
        <div className="anim-fade absolute inset-0 z-40 flex flex-col bg-[#101a36]">
          <div className="stripes h-2 shrink-0"/>
          <header className="mx-auto flex w-full max-w-6xl shrink-0 flex-wrap items-center gap-3 px-4 py-3.5 sm:px-6">
            <h2 className="font-display text-[clamp(20px,4.5vw,32px)] leading-none">
              {{ chars:"RUNNERS", boards:"HOVERBOARDS", worlds:"WORLD TOUR", shop:"YARD SHOP",
                 missions:"MISSIONS", records:"LEAGUE & RECORDS", settings:"SETTINGS", help:"HOW TO RUN" }[panel] ?? panel}
            </h2>
            <div className="ml-auto flex items-center gap-2">
              <Currencies compact/>
              <button onClick={()=>{ setPanel(null); audio.click(); }} aria-label="Close"
                className="btn3d grid h-10 w-10 place-items-center rounded-full bg-[#ff5347] text-white">
                <X size={19} strokeWidth={3}/>
              </button>
            </div>
          </header>
          <main className="scrollthin mx-auto w-full max-w-6xl flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">

            {panel==="chars" && (<div className="anim-rise">
              <div className="card mb-4 flex flex-col gap-4 overflow-hidden rounded-[26px] p-4 sm:flex-row sm:items-center">
                <div className="dots mx-auto w-36 shrink-0 rounded-3xl sm:mx-0" style={{ backgroundColor:world.sky }}>
                  <CharacterArt c={char} outfitTop={outfit.top} outfitAccent={outfit.accent} className="h-40 w-full"/>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-2xl">{char.name}</h3>
                    <span className="rounded-full bg-[#0fb5a3]/18 px-2.5 py-0.5 text-[11.5px] font-black text-[#2dd4bf]">{char.bonus.label}</span>
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11.5px] font-black text-white/70">{save.unlockedChars.length} / {CHARACTERS.length} unlocked</span>
                  </div>
                  <p className="mt-1 text-[13.5px] font-bold text-white/65">{char.desc} Every runner has their own 3D model, animations and a real gameplay bonus.</p>
                  <div className="mt-3 text-[11px] font-black uppercase tracking-widest text-white/50">Outfit — {outfit.name}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {OUTFITS.map(o=>(
                      <button key={o.id} title={`${o.name}${save.unlockedOutfits.includes(o.id)?"":` · ${fmt(o.price)} coins`}`}
                        onClick={()=>buyOutfit(o)}
                        className={`relative h-10 w-10 rounded-full border-3 transition active:scale-90 ${save.outfit===o.id?"border-[#ffd23f] scale-110":"border-white/25"}`}
                        style={{ backgroundColor:o.top ?? char.top }}>
                        <span className="absolute inset-x-1 bottom-1 h-2.5 rounded-full" style={{ backgroundColor:o.accent ?? char.accent }}/>
                        {!save.unlockedOutfits.includes(o.id) && <Lock size={11} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow"/>}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="scrollthin mb-3.5 flex gap-1.5 overflow-x-auto pb-1">
                {["All","Street","Female","Male","Sports","Fantasy","Robot","Special","Rare"].map(f=>(
                  <button key={f} onClick={()=>setCharFilter(f)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-black transition ${charFilter===f?"bg-[#ffd23f] text-[#4a3200]":"bg-white/8 text-white/75 hover:bg-white/14"}`}>{f}</button>
                ))}
              </div>
              <CharacterGrid/>
            </div>)}

            {panel==="boards" && (<div className="anim-rise">
              <div className="card mb-4 flex flex-col items-center gap-3 rounded-[26px] p-4 sm:flex-row">
                <div className="dots w-52 shrink-0 rounded-3xl bg-[#16224a] px-2"><BoardArt b={board} className="h-28 w-full"/></div>
                <div className="flex-1 text-center sm:text-left">
                  <h3 className="font-display text-2xl">{board.name}</h3>
                  <p className="mt-1 text-[13.5px] font-bold text-white/65">
                    Double-tap, press B or hit the glowing button to ride. Your board takes a crash for you —
                    and this one brings <b style={{ color:board.glow }}>{ABILITY_LABEL[board.ability]}</b> along for the ride.
                  </p>
                  <div className="mt-2.5 flex flex-wrap justify-center gap-2 sm:justify-start">
                    <span className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-black">{save.boards} charges in your pack</span>
                    <button onClick={()=>{ if(!pay(350)) return; setSave(s=>({ ...s, coins:s.coins-350, boards:s.boards+6 })); audio.purchase(); toast("+6 hoverboard charges","reward"); }}
                      className="btn3d rounded-full bg-[#ffd23f] px-3.5 py-1 text-[12.5px] font-black text-[#4a3200]">+6 charges · 350</button>
                  </div>
                </div>
              </div>
              <BoardGrid/>
            </div>)}

            {panel==="worlds" && (<div className="anim-rise">
              <p className="mb-4 max-w-2xl text-[14px] font-bold text-white/65">
                Five fully-built lines, each with its own trains, scenery, soundtrack and event token. Pick one and the yard
                rebuilds itself behind this menu — go on, close the panel and look.
              </p>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {WORLDS.map(w=>(
                  <article key={w.id} className={`card overflow-hidden rounded-[26px] ${save.world===w.id?"outline-3 outline-[#ffd23f]":""}`}>
                    <div className="relative">
                      <WorldArt w={w} className="h-36 w-full sm:h-40"/>
                      {save.world===w.id && <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-[#ffd23f] px-2.5 py-1 text-[11px] font-black text-[#4a3200]"><Check size={12} strokeWidth={3.4}/>YOU ARE HERE</span>}
                    </div>
                    <div className="p-4">
                      <h3 className="font-display text-lg leading-tight">{w.name}</h3>
                      <p className="text-[12.5px] font-bold text-white/60">{w.tag}</p>
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-black"
                        style={{ backgroundColor:`${w.tokenColor}26`, color:w.tokenColor }}>
                        <Sparkles size={12}/>Event token: {w.token}</span>
                      <button disabled={save.world===w.id}
                        onClick={()=>{ setSave(s=>({ ...s, world:w.id })); audio.setWorld(w); audio.purchase(); toast(`Next stop: ${w.name}`,"reward"); }}
                        className={`btn3d mt-3 w-full rounded-xl py-2.5 text-sm font-black ${save.world===w.id?"bg-[#33436e] text-white/65":"bg-[#0fb5a3] text-[#042b27]"}`}>
                        {save.world===w.id ? "Current line" : "Run this line"}
                      </button>
                    </div>
                  </article>
                ))}
                <article className="card flex flex-col justify-center rounded-[26px] bg-[#7c2d12] p-5">
                  <Sparkles className="text-[#ffd23f]"/>
                  <h3 className="font-display mt-2 text-lg">GRAND TOUR EVENT</h3>
                  <p className="mt-1 text-[13px] font-bold text-white/80">
                    Spray cans, gears, shells, snowflakes and data chips all count. Gather tokens on any line and
                    claim the tiers on the missions board.
                  </p>
                  <button onClick={()=>setPanel("missions")} className="btn3d mt-3 rounded-xl bg-[#ffd23f] py-2.5 text-sm font-black text-[#4a3200]">
                    {save.stats.tokens??0} tokens gathered · view rewards</button>
                </article>
              </div>
            </div>)}

            {panel==="shop" && (<div className="anim-rise">
              <div className="scrollthin mb-4 flex gap-1.5 overflow-x-auto pb-1">
                {[["power","Power-Ups"],["chars","Characters"],["boards","Hoverboards"],["outfits","Outfits"],["bundles","Bundles"],["boxes","Mystery Boxes"]].map(([id,label])=>(
                  <button key={id} onClick={()=>{ setShopTab(id); audio.click(); }}
                    className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-black transition ${shopTab===id?"bg-[#ffd23f] text-[#4a3200]":"bg-white/8 text-white/75 hover:bg-white/14"}`}>{label}</button>
                ))}
              </div>
              {shopTab==="power" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {POWERUPS.map(p=>{
                    const lvl = save.upgrades[p.id] ?? 1, M = POWER_META[p.id], Icon = M.icon;
                    const now = p.base+(lvl-1)*p.step, next = p.base+lvl*p.step;
                    return (
                      <article key={p.id} className="card flex gap-3.5 rounded-[24px] p-4">
                        <span className="dots grid h-16 w-16 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor:`${p.color}2e` }}>
                          <Icon size={32} style={{ color:p.color }}/></span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-[15px]">{p.name}</h3>
                            <span className="flex gap-1">{[1,2,3,4,5].map(i=>
                              <span key={i} className="h-2.5 w-4 rounded-full" style={{ backgroundColor:i<=lvl?p.color:"rgba(255,255,255,.15)" }}/>)}</span>
                          </div>
                          <p className="mt-0.5 text-[12px] font-bold leading-snug text-white/60">{p.desc}</p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[12px] font-black text-white/75">
                              {now.toFixed(1)}{p.unit}{lvl<5 && <span className="text-[#2dd4bf]"> → {next.toFixed(1)}{p.unit}</span>}
                            </span>
                            <button disabled={lvl>=5} onClick={()=>upgrade(p.id)}
                              className={`btn3d rounded-xl px-3.5 py-2 text-[13px] font-black ${lvl>=5?"bg-[#33436e] text-white/60":"bg-[#ffd23f] text-[#4a3200]"}`}>
                              {lvl>=5 ? "MAXED" : <Price coins={upgradePrice(lvl)}/>}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {shopTab==="chars" && <CharacterGrid/>}
              {shopTab==="boards" && <BoardGrid/>}
              {shopTab==="outfits" && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {OUTFITS.map(o=>{
                    const owned = save.unlockedOutfits.includes(o.id), active = save.outfit===o.id;
                    return (
                      <article key={o.id} className={`card overflow-hidden rounded-3xl ${active?"outline-3 outline-[#ffd23f]":""}`}>
                        <div className="dots" style={{ backgroundColor:`${o.top ?? char.top}2e` }}>
                          <CharacterArt c={char} outfitTop={o.top} outfitAccent={o.accent} className="mx-auto h-36"/>
                        </div>
                        <div className="p-3">
                          <h3 className="font-display text-[13.5px] leading-tight">{o.name}</h3>
                          <p className="text-[11px] font-bold text-white/55">Shown on {char.name} — fits the whole crew.</p>
                          <button onClick={()=>buyOutfit(o)} disabled={active}
                            className={`btn3d mt-2 w-full rounded-xl py-2 text-sm font-black ${active?"bg-[#33436e] text-white/70":owned?"bg-[#0fb5a3] text-[#052e2a]":"bg-[#ffd23f] text-[#4a3200]"}`}>
                            {active?"Wearing it":owned?"Wear it":<Price coins={o.price}/>}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {shopTab==="bundles" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {BUNDLES.map((b:any)=>(
                    <article key={b.id} className="card rounded-[24px] p-4">
                      <span className="dots grid h-14 w-14 place-items-center rounded-2xl bg-[#ffd23f]/16">
                        <Gift size={28} className="text-[#ffd23f]"/></span>
                      <h3 className="font-display mt-2.5 text-[15px]">{b.name}</h3>
                      <p className="min-h-9 text-[12.5px] font-bold text-white/62">{b.desc}</p>
                      <button onClick={()=>{
                          if (!pay(b.costCoins??0, b.costKeys??0)) return;
                          setSave(s=>({ ...s, coins:s.coins-(b.costCoins??0)+(b.give.coins??0),
                            keys:s.keys-(b.costKeys??0)+(b.give.keys??0),
                            boards:s.boards+(b.give.boards??0), boxes:s.boxes+(b.give.boxes??0) }));
                          audio.purchase(); toast(`${b.name} added to your pack`,"reward");
                        }}
                        className="btn3d mt-2 w-full rounded-xl bg-[#ffd23f] py-2.5 text-sm font-black text-[#4a3200]">
                        <Price coins={b.costCoins??0} keys={b.costKeys}/>
                      </button>
                    </article>
                  ))}
                </div>
              )}
              {shopTab==="boxes" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="card dots flex flex-col items-center rounded-[26px] bg-[#241447] p-6 text-center">
                    <BoxArt className="anim-bob h-44"/>
                    <h3 className="font-display mt-2 text-xl">MYSTERY BOX</h3>
                    <p className="mt-1 max-w-xs text-[13px] font-bold text-white/70">
                      Coins, keys, board charges — and now and then a whole runner or hoverboard climbs out.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                      <button onClick={openBox} className="btn3d rounded-2xl bg-[#a855f7] px-5 py-3 font-display text-[15px] text-white">
                        OPEN ({save.boxes})</button>
                      <button onClick={()=>{ if(!pay(500)) return; setSave(s=>({ ...s, coins:s.coins-500, boxes:s.boxes+1 })); audio.purchase(); }}
                        className="btn3d flex items-center gap-2 rounded-2xl bg-[#ffd23f] px-5 py-3 font-black text-[#4a3200]">
                        Buy one · <Price coins={500}/></button>
                    </div>
                  </div>
                  <div className="card rounded-[26px] p-5">
                    <h3 className="font-display text-[15px]">WHAT'S INSIDE?</h3>
                    <ul className="mt-3 flex flex-col gap-2.5 text-[13.5px] font-bold text-white/75">
                      {[
                        ["A locked runner joins your crew","7%",Users,"#ff7a59"],
                        ["A hoverboard you don't own yet","7%",Zap,"#22d3ee"],
                        ["2–3 keys for revives","16%",Key,"#ffd23f"],
                        ["6 hoverboard charges","16%",BatteryCharging,"#2dd4bf"],
                        ["The conductor's 2,200-coin jackpot","10%",Crown,"#f59e0b"],
                        ["A satisfying pile of coins","44%",Sparkles,"#ffd23f"],
                      ].map(([label,pct,Icon,color]:any)=>(
                        <li key={label} className="flex items-center gap-3 rounded-2xl bg-white/5 px-3 py-2.5">
                          <Icon size={17} style={{ color }}/><span className="flex-1">{label}</span>
                          <span className="font-black text-white/50">{pct}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-[12px] font-bold text-white/50">Boxes also float above the tracks mid-run. Keep your eyes peeled after the 500 m mark.</p>
                  </div>
                </div>
              )}
            </div>)}

            {panel==="missions" && (<div className="anim-rise mx-auto max-w-3xl">
              <div className="card mb-4 overflow-hidden rounded-[26px]">
                <div className="flex flex-wrap items-center gap-4 bg-[#7c2d12] p-5">
                  <Sparkles size={34} className="text-[#ffd23f]"/>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-lg">GRAND TOUR EVENT</h3>
                    <p className="text-[13px] font-bold text-white/82">
                      {save.stats.tokens??0} event tokens gathered across all five lines.
                      {save.eventTier<3 ? ` Next tier at ${EVENT_TIERS[save.eventTier].target}: ${fmt(EVENT_TIERS[save.eventTier].coins)} coins + ${EVENT_TIERS[save.eventTier].keys} keys.` : " Every tier claimed — tour legend."}
                    </p>
                    <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#0d142a]/55">
                      <div className="h-full rounded-full bg-[#ffd23f] transition-all"
                        style={{ width:`${Math.min(100,(save.stats.tokens??0)/(EVENT_TIERS[Math.min(2,save.eventTier)].target)*100)}%` }}/>
                    </div>
                  </div>
                  {save.eventTier<3 && (
                    <button disabled={(save.stats.tokens??0) < EVENT_TIERS[save.eventTier].target}
                      onClick={()=>{ const t=EVENT_TIERS[save.eventTier];
                        setSave(s=>({ ...s, eventTier:s.eventTier+1, coins:s.coins+t.coins, keys:s.keys+t.keys }));
                        audio.record(); toast(`Event tier claimed · +${fmt(t.coins)} coins, +${t.keys} keys`,"reward"); }}
                      className="btn3d rounded-2xl bg-[#ffd23f] px-5 py-3 font-display text-[14px] text-[#4a3200]">CLAIM</button>
                  )}
                </div>
                <p className="px-5 py-3 text-[12.5px] font-bold text-white/62">
                  Every three missions you claim raises your permanent score multiplier. You're at <b className="text-[#ffd23f]">×{baseMult}</b>
                  {baseMult<6 ? ` — ${3-(save.claimed.length%3)} more for ×${baseMult+1}.` : " — the maximum. Show-off."}
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                {MISSIONS.map(m=>{
                  const v = Math.min(m.target, save.stats[m.stat]??0);
                  const done = (save.stats[m.stat]??0) >= m.target, claimed = save.claimed.includes(m.id);
                  return (
                    <article key={m.id} className={`card flex items-center gap-3.5 rounded-[22px] p-3.5 ${claimed?"opacity-55":""}`}>
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${claimed?"bg-[#0fb5a3] text-[#042b27]":done?"bg-[#ffd23f] text-[#4a3200]":"bg-white/8 text-white/60"}`}>
                        {claimed ? <Check size={20} strokeWidth={3.2}/> : <Target size={20}/>}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-[14.5px] font-black">{m.label}</h3>
                          <span className="text-[12px] font-black tabular-nums text-white/55">{fmt(v)} / {fmt(m.target)} {m.unit}</span>
                        </div>
                        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#0d142a]/70">
                          <div className={`h-full rounded-full transition-all ${claimed?"bg-[#0fb5a3]":"bg-[#ffd23f]"}`} style={{ width:`${v/m.target*100}%` }}/>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] font-black text-white/60">
                          <span className="flex items-center gap-1"><CoinIcon size={13}/>{fmt(m.coins)}</span>
                          {m.keys && <span className="flex items-center gap-1"><Key size={12} className="text-[#ffd23f]"/>{m.keys}</span>}
                          {m.boards && <span className="flex items-center gap-1"><Zap size={12} className="text-[#22d3ee]"/>{m.boards} boards</span>}
                          {m.boxes && <span className="flex items-center gap-1"><Package size={12} className="text-[#c4b5fd]"/>{m.boxes} box</span>}
                        </div>
                      </div>
                      {done && !claimed && (
                        <button onClick={()=>claimMission(m)} className="btn3d anim-wiggle shrink-0 rounded-xl bg-[#ffd23f] px-4 py-2.5 text-[13px] font-black text-[#4a3200]">CLAIM</button>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>)}

            {panel==="records" && (<div className="anim-rise">
              <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  [fmt(save.best),"Best score",Trophy,"#ffd23f"],[fmt(save.bestDist)+" m","Longest run",Route,"#22d3ee"],
                  [fmt(save.stats.distance??0)+" m","All-time distance",Gauge,"#2dd4bf"],[fmt(save.stats.coins??0),"Coins collected",Sparkles,"#ffd23f"],
                  [String(save.stats.trains??0),"Trains passed",TrainFront,"#ff7a59"],[String(save.stats.runs??0),"Runs finished",RotateCcw,"#f471b5"],
                ].map(([v,l,Icon,color]:any)=>(
                  <div key={l} className="card rounded-[22px] p-3.5 text-center">
                    <Icon size={19} className="mx-auto" style={{ color }}/>
                    <div className="font-display mt-1.5 truncate text-[16px] tabular-nums">{v}</div>
                    <div className="text-[10px] font-black uppercase tracking-wide text-white/50">{l}</div>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="card rounded-[26px] p-5">
                  <h3 className="font-display text-[15px]">YARD LEAGUE</h3>
                  <p className="text-[12px] font-bold text-white/55">The local leaderboard. Your best run puts you on the board — online leagues plug into the same table later.</p>
                  <ol className="mt-3 flex flex-col gap-1.5">
                    {[...RIVALS, { name:`You (${char.name})`, score:save.best, you:true } as any]
                      .sort((a,b)=>b.score-a.score).map((r:any,i:number)=>(
                      <li key={r.name} className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 ${r.you?"bg-[#ffd23f] text-[#4a3200]":"bg-white/5"}`}>
                        <span className={`font-display w-7 text-center text-[15px] ${i===0?"text-[#f59e0b]":""}`}>{i+1}</span>
                        {i===0 && <Crown size={16} className="text-[#f59e0b]"/>}
                        <span className="flex-1 truncate text-[14px] font-black">{r.name}</span>
                        <span className="text-[14px] font-black tabular-nums">{r.score?fmt(r.score):"—"}</span>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className="card rounded-[26px] p-5">
                  <h3 className="font-display text-[15px]">YOUR BEST RUNS</h3>
                  {save.runs.length===0 ? (
                    <div className="mt-6 text-center">
                      <TrainFront size={36} className="mx-auto text-white/30"/>
                      <p className="mx-auto mt-2 max-w-xs text-[13.5px] font-bold text-white/60">Nothing here yet. The inspector is already tying his shoes, though.</p>
                      <button onClick={startRun} className="btn3d mt-4 rounded-2xl bg-[#ff5347] px-6 py-3 font-display text-[14px] text-white">FIRST RUN</button>
                    </div>
                  ) : (
                    <ol className="mt-3 flex flex-col gap-1.5">
                      {[...save.runs].sort((a,b)=>b.score-a.score).slice(0,8).map((r,i)=>(
                        <li key={i} className="flex items-center gap-3 rounded-2xl bg-white/5 px-3.5 py-2.5">
                          <span className="font-display w-6 text-center text-[14px] text-white/60">{i+1}</span>
                          <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate text-[13.5px] font-black">{r.world} · {r.char}</span>
                            <span className="block text-[11px] font-bold text-white/50">{fmt(r.dist)} m · {r.coins} coins · {r.date}</span>
                          </span>
                          <span className="font-display text-[15px] tabular-nums text-[#ffd23f]">{fmt(r.score)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </div>)}

            {panel==="settings" && (<div className="anim-rise mx-auto max-w-xl">
              <div className="card flex flex-col divide-y divide-white/8 rounded-[26px] px-5">
                {[
                  { label:"Music", sub:"A different driving track on every line", icon:Music,
                    value:save.settings.music, fn:(v:boolean)=>setSave(s=>({ ...s, settings:{ ...s.settings, music:v } })) },
                  { label:"Sound effects", sub:"Coins, whistles, horns and one very keen dog", icon:save.settings.sfx?Volume2:VolumeX,
                    value:save.settings.sfx, fn:(v:boolean)=>setSave(s=>({ ...s, settings:{ ...s.settings, sfx:v } })) },
                  { label:"Screen shake", sub:"Impact thumps and jetpack rumble", icon:Zap,
                    value:save.settings.shake, fn:(v:boolean)=>setSave(s=>({ ...s, settings:{ ...s.settings, shake:v } })) },
                ].map(row=>(
                  <div key={row.label} className="flex items-center gap-3.5 py-4">
                    <row.icon size={20} className="text-[#22d3ee]"/>
                    <div className="flex-1">
                      <div className="text-[15px] font-black">{row.label}</div>
                      <div className="text-[12px] font-bold text-white/55">{row.sub}</div>
                    </div>
                    <button role="switch" aria-checked={row.value} aria-label={row.label}
                      onClick={()=>{ row.fn(!row.value); audio.click(); }}
                      className={`relative h-8 w-14 shrink-0 rounded-full transition ${row.value?"bg-[#0fb5a3]":"bg-[#33436e]"}`}>
                      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${row.value?"left-7":"left-1"}`}/>
                    </button>
                  </div>
                ))}
                <div className="py-4">
                  <div className="text-[15px] font-black">Graphics quality</div>
                  <p className="text-[12px] font-bold text-white/55">Low drops shadows and resolution for older phones. High aims for a crisp 60 fps.</p>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#0d142a]/70 p-1.5">
                    {[["low","Low"],["medium","Medium"],["high","High"]].map(([id,label])=>(
                      <button key={id} onClick={()=>{ setSave(s=>({ ...s, settings:{ ...s.settings, quality:id } })); audio.click(); }}
                        className={`rounded-xl py-2.5 text-[13px] font-black transition ${save.settings.quality===id?"bg-[#ffd23f] text-[#4a3200]":"text-white/65 hover:bg-white/8"}`}>{label}</button>
                    ))}
                  </div>
                </div>
              </div>
              {installEvt && (
                <button onClick={async()=>{ installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); }}
                  className="btn3d mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0fb5a3] py-3.5 font-black text-[#042b27]">
                  <Download size={17}/>Install Rail Rush — it works offline, too</button>
              )}
              <button onClick={()=>setPanel("help")} className="btn3d mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#33436e] py-3.5 font-black text-white">
                <CircleHelp size={17}/>How to play</button>
              {!confirmReset ? (
                <button onClick={()=>setConfirmReset(true)} className="mt-5 flex w-full items-center justify-center gap-2 py-2 text-[13px] font-black text-[#ff8a80]">
                  <Trash2 size={14}/>Reset all progress</button>
              ) : (
                <div className="mt-4 rounded-[22px] bg-[#7c1d16] p-4 text-center">
                  <p className="text-[13.5px] font-black">Coins, runners, boards, records — all of it goes. Really?</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button onClick={()=>{ localStorage.removeItem(SAVE_KEY); setSave(DEFAULT_SAVE); setConfirmReset(false);
                        engineRef.current?.toMenu(); setPhase("menu"); setPanel(null); toast("Fresh start. The yard forgives you.","info"); }}
                      className="btn3d rounded-xl bg-[#ff5347] py-2.5 font-black text-white">Yes, wipe it</button>
                    <button onClick={()=>setConfirmReset(false)} className="btn3d rounded-xl bg-[#33436e] py-2.5 font-black text-white">Keep my loot</button>
                  </div>
                </div>
              )}
              <p className="mt-4 text-center text-[11.5px] font-bold text-white/40">
                Rail Rush 3D · an original endless runner · progress saves on this device automatically
              </p>
            </div>)}

            {panel==="help" && (<div className="anim-rise mx-auto max-w-3xl">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  ["Change lanes","Swipe ← → or press A / D. You can switch mid-jump, and chained swipes register instantly.",Hand,"#22d3ee"],
                  ["Jump & slide","Swipe up to jump, down to slide. Swiping down in the air slams you to the sleepers.",ChevronsUp,"#22c55e"],
                  ["Ride the trains","Yellow ramps launch you onto rooftops. Super Sneakers get you up there from the ground.",TrainFront,"#ff7a59"],
                  ["Hoverboard","Double-tap, press B or tap the glowing button. It wrecks small barriers and eats one big crash.",Zap,"#ffd23f"],
                  ["The inspector","Clip a barrier and he's suddenly breathing down your neck. Stumble again while he's close and the run's over.",Shield,"#ff5347"],
                  ["Oncoming expresses","A horn means something big is coming down your line. Move first, admire it later.",Gauge,"#f471b5"],
                ].map(([t,d,Icon,color]:any)=>(
                  <article key={t} className="card flex gap-3.5 rounded-[24px] p-4">
                    <span className="dots grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor:`${color}24` }}>
                      <Icon size={23} style={{ color }}/></span>
                    <div><h3 className="font-display text-[14.5px]">{t}</h3>
                      <p className="mt-0.5 text-[12.5px] font-bold leading-snug text-white/65">{d.trim()}</p></div>
                  </article>
                ))}
              </div>
              <h3 className="font-display mb-2.5 mt-6 text-[15px]">POWER-UPS ON THE TRACKS</h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {POWERUPS.filter(p=>p.id!=="board").map(p=>{
                  const Icon = POWER_META[p.id].icon;
                  return (
                    <div key={p.id} className="card flex items-center gap-3 rounded-[20px] p-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ backgroundColor:p.color }}>
                        <Icon size={19} className="text-[#14213d]"/></span>
                      <div className="text-[12.5px] font-bold leading-snug text-white/70"><b className="text-white">{p.name}.</b> {p.desc}</div>
                    </div>
                  );
                })}
              </div>
              <button onClick={startRun} className="btn3d mt-6 w-full rounded-2xl bg-[#ff5347] py-4 font-display text-[16px] text-white">
                ENOUGH READING — RUN</button>
            </div>)}
          </main>
        </div>
      )}

      {/* ══════════ MYSTERY BOX ══════════ */}
      {boxModal && (
        <div className="anim-fade absolute inset-0 z-[80] grid place-items-center bg-[#0d142a]/85 p-4 backdrop-blur-[3px]">
          <div className="card anim-pop relative w-full max-w-sm overflow-hidden rounded-[30px] bg-[#241447] p-6 text-center">
            {!boxModal.open ? (<>
              <h2 className="font-display text-2xl">MYSTERY BOX</h2>
              <p className="mt-1 text-[13px] font-bold text-white/65">It's rattling. That's usually a good sign.</p>
              <button onClick={revealBox} className="mx-auto mt-4 block transition active:scale-95" aria-label="Open the box">
                <BoxArt className="anim-box h-48"/>
              </button>
              <span className="font-display text-[13px] text-[#ffd23f]">TAP THE BOX</span>
            </>) : (<>
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {Array.from({length:26}).map((_,i)=>(
                  <span key={i} className="absolute left-1/2 top-1/3 h-2.5 w-2.5 rounded-[3px]"
                    style={{ backgroundColor:["#ffd23f","#ff5347","#22d3ee","#a3e635","#f471b5"][i%5],
                      ["--bx" as any]:`${Math.cos(i*2.4)*(90+((i*37)%110))}px`,
                      ["--by" as any]:`${Math.sin(i*2.4)*(70+((i*53)%120))}px`,
                      animation:`burst .95s cubic-bezier(.1,.8,.3,1) ${(i%5)*40}ms both` }}/>
                ))}
              </div>
              <span className="rounded-full bg-[#ffd23f] px-3 py-1 text-[11px] font-black uppercase tracking-widest text-[#4a3200]">You found</span>
              <div className="anim-pop mx-auto mt-4 grid h-44 place-items-center">
                {boxModal.reward.kind==="char"
                  ? <CharacterArt c={charById(boxModal.reward.id)} className="h-44"/>
                  : boxModal.reward.kind==="boarditem"
                  ? <BoardArt b={boardById(boxModal.reward.id)} className="w-64"/>
                  : boxModal.reward.kind==="keys"
                  ? <Key size={92} className="text-[#ffd23f] drop-shadow-[0_6px_0_rgba(8,12,28,.5)]"/>
                  : boxModal.reward.kind==="boards"
                  ? <Zap size={92} className="text-[#22d3ee] drop-shadow-[0_6px_0_rgba(8,12,28,.5)]"/>
                  : <CoinIcon size={104}/>}
              </div>
              <h2 className="font-display text-[26px] leading-tight">
                {boxModal.reward.amount ? `${fmt(boxModal.reward.amount)} ${boxModal.reward.title}` : boxModal.reward.title}
              </h2>
              <p className="mt-1 text-[13.5px] font-bold text-white/68">{boxModal.reward.sub}</p>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button onClick={()=>setBoxModal(null)} className="btn3d rounded-2xl bg-[#33436e] py-3 font-black text-white">Lovely</button>
                <button disabled={save.boxes<=0} onClick={openBox} className="btn3d rounded-2xl bg-[#a855f7] py-3 font-black text-white">
                  Another ({save.boxes})</button>
              </div>
            </>)}
          </div>
        </div>
      )}
    </div>
  );
}
