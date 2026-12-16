// ─────────────────────────────────────────────────────────────────────────────
// RAIL RUSH — game data: runners, hoverboards, worlds, missions, shop
// All characters and the visual identity are original creations.
// ─────────────────────────────────────────────────────────────────────────────

export type BonusType = "coins" | "score" | "jump" | "board" | "power";
export interface CharacterDef {
  id: string; name: string; cat: string; price: number; keys?: number;
  skin: string; hair: string; style: string; top: string; bottom: string;
  shoes: string; accent: string; pack: string;
  bonus: { type: BonusType; value: number; label: string };
  desc: string; robot?: boolean;
}

export const CHARACTERS: CharacterDef[] = [
  { id:"milo", name:"Milo", cat:"Street", price:0, skin:"#f2b98a", hair:"#3a2418", style:"cap", top:"#ff5347", bottom:"#2456a6", shoes:"#ffffff", accent:"#ffd23f", pack:"#1d3557", bonus:{type:"coins",value:.05,label:"+5% coins"}, desc:"Yard kid, spray can always in his pack." },
  { id:"zadie", name:"Zadie", cat:"Street", price:0, skin:"#8c5a3b", hair:"#191410", style:"bun", top:"#0fb5a3", bottom:"#26324d", shoes:"#ffd23f", accent:"#ff7a59", pack:"#ffd23f", bonus:{type:"score",value:.05,label:"+5% score"}, desc:"Freerunner who maps the city by rooftop." },
  { id:"kiko", name:"Kiko", cat:"Sports", price:0, skin:"#f7cfa5", hair:"#151515", style:"visor", top:"#ffd23f", bottom:"#15324f", shoes:"#ff5347", accent:"#15324f", pack:"#ff5347", bonus:{type:"jump",value:.06,label:"+6% jump"}, desc:"Track sprinter. The hurdles never stood a chance." },
  { id:"bea", name:"Bea", cat:"Street", price:500, skin:"#f7cfa5", hair:"#e2543e", style:"bob", top:"#fff3e0", bottom:"#e2543e", shoes:"#1d3557", accent:"#0fb5a3", pack:"#0fb5a3", bonus:{type:"coins",value:.08,label:"+8% coins"}, desc:"Roller-derby captain with unstoppable elbows." },
  { id:"dex", name:"Dex", cat:"Sports", price:650, skin:"#c98a5e", hair:"#241611", style:"helmet", top:"#26324d", bottom:"#374151", shoes:"#a3e635", accent:"#a3e635", pack:"#111827", bonus:{type:"board",value:1.5,label:"+1.5s board"}, desc:"BMX daredevil, permanently helmeted by choice." },
  { id:"omar", name:"Omar", cat:"Sports", price:800, skin:"#a06a42", hair:"#14100d", style:"spike", top:"#16a34a", bottom:"#ffffff", shoes:"#111827", accent:"#ffffff", pack:"#14532d", bonus:{type:"jump",value:.08,label:"+8% jump"}, desc:"Sunday-league striker. Left foot, big dreams." },
  { id:"priya", name:"Priya", cat:"Female", price:950, skin:"#a06a42", hair:"#1c120c", style:"pony", top:"#f471b5", bottom:"#312e81", shoes:"#ffffff", accent:"#ffd23f", pack:"#831843", bonus:{type:"power",value:.12,label:"+12% power-ups"}, desc:"Engineering student who rebuilt her own jetpack." },
  { id:"finn", name:"Finn", cat:"Male", price:1100, skin:"#f2b98a", hair:"#e8b64c", style:"spike", top:"#38bdf8", bottom:"#f97316", shoes:"#ffffff", accent:"#ffffff", pack:"#075985", bonus:{type:"coins",value:.10,label:"+10% coins"}, desc:"Lifeguard, surf champ, allergic to sitting still." },
  { id:"rosa", name:"Rosa", cat:"Female", price:1300, skin:"#c98a5e", hair:"#2a1710", style:"long", top:"#b91c1c", bottom:"#1f2937", shoes:"#ffd23f", accent:"#ffd23f", pack:"#7f1d1d", bonus:{type:"score",value:.10,label:"+10% score"}, desc:"Flamenco dancer. Every dodge lands on the beat." },
  { id:"jax", name:"Jax", cat:"Street", price:1500, skin:"#6b4226", hair:"#111111", style:"afro", top:"#111827", bottom:"#7c3aed", shoes:"#a3e635", accent:"#a3e635", pack:"#a3e635", bonus:{type:"coins",value:.12,label:"+12% coins"}, desc:"Graffiti legend. The trains are his gallery." },
  { id:"suki", name:"Suki", cat:"Special", price:1800, skin:"#f7cfa5", hair:"#191410", style:"hood", top:"#1f2937", bottom:"#111827", shoes:"#ef4444", accent:"#ef4444", pack:"#450a0a", bonus:{type:"jump",value:.12,label:"+12% jump"}, desc:"Silent as platform fog, twice as fast." },
  { id:"elena", name:"Elena", cat:"Sports", price:2100, skin:"#f7cfa5", hair:"#d9a441", style:"beanie", top:"#0ea5e9", bottom:"#0c2d48", shoes:"#ffffff", accent:"#f43f5e", pack:"#f43f5e", bonus:{type:"board",value:2.5,label:"+2.5s board"}, desc:"Alpine snowboarder visiting warmer tracks." },
  { id:"bruno", name:"Bruno", cat:"Male", price:2400, skin:"#c98a5e", hair:"#241611", style:"mohawk", top:"#f59e0b", bottom:"#374151", shoes:"#111827", accent:"#111827", pack:"#92400e", bonus:{type:"score",value:.12,label:"+12% score"}, desc:"Wrestler. Trains move out of his way, mostly." },
  { id:"ivy", name:"Ivy", cat:"Fantasy", price:2800, skin:"#a7c796", hair:"#1e5631", style:"long", top:"#166534", bottom:"#3f2d20", shoes:"#84cc16", accent:"#fde68a", pack:"#14532d", bonus:{type:"power",value:.18,label:"+18% power-ups"}, desc:"Garden spirit who found a railway through the forest." },
  { id:"luna", name:"Luna", cat:"Fantasy", price:3200, skin:"#e8d5f2", hair:"#4c2a85", style:"hood", top:"#312e81", bottom:"#1e1b4b", shoes:"#fde68a", accent:"#fde68a", pack:"#fde68a", bonus:{type:"jump",value:.14,label:"+14% jump"}, desc:"Moonlight courier, delivering dreams before dawn." },
  { id:"vale", name:"Capt. Vale", cat:"Special", price:3600, skin:"#8c5a3b", hair:"#222222", style:"cap", top:"#0f766e", bottom:"#134e4a", shoes:"#78350f", accent:"#fbbf24", pack:"#78350f", bonus:{type:"power",value:.20,label:"+20% power-ups"}, desc:"Retired pilot. Still files a flight plan every run." },
  { id:"momo", name:"Momo", cat:"Fantasy", price:4200, skin:"#f7cfa5", hair:"#f59e0b", style:"catears", top:"#fb923c", bottom:"#7c2d12", shoes:"#ffffff", accent:"#ffffff", pack:"#ffffff", bonus:{type:"coins",value:.16,label:"+16% coins"}, desc:"Nine lives, zero fear of oncoming trains." },
  { id:"atlas", name:"Atlas-7", cat:"Robot", price:4800, skin:"#cbd5e1", hair:"#64748b", style:"robot", top:"#475569", bottom:"#334155", shoes:"#22d3ee", accent:"#22d3ee", pack:"#0f172a", bonus:{type:"board",value:3.5,label:"+3.5s board"}, desc:"Station porter bot who learned to love the rush.", robot:true },
  { id:"pixel", name:"Pixel", cat:"Robot", price:5400, skin:"#e2e8f0", hair:"#111827", style:"robot", top:"#111827", bottom:"#1f2937", shoes:"#f471b5", accent:"#f471b5", pack:"#22d3ee", bonus:{type:"score",value:.16,label:"+16% score"}, desc:"Arcade cabinet escapee, running at a perfect 60fps.", robot:true },
  { id:"nova", name:"Nova", cat:"Special", price:6200, skin:"#6b4226", hair:"#e2e8f0", style:"bun", top:"#e2e8f0", bottom:"#312e81", shoes:"#22d3ee", accent:"#22d3ee", pack:"#22d3ee", bonus:{type:"power",value:.25,label:"+25% power-ups"}, desc:"Neon City courier from the year 2087." },
  { id:"orion", name:"Orion", cat:"Special", price:0, keys:12, skin:"#dbeafe", hair:"#93c5fd", style:"helmet", top:"#f8fafc", bottom:"#cbd5e1", shoes:"#f97316", accent:"#f97316", pack:"#94a3b8", bonus:{type:"jump",value:.18,label:"+18% jump"}, desc:"Astronaut on shore leave. Gravity is a suggestion." },
  { id:"zara", name:"Queen Zara", cat:"Rare", price:0, keys:18, skin:"#6b4226", hair:"#14100d", style:"crown", top:"#7c2d12", bottom:"#451a03", shoes:"#fbbf24", accent:"#fbbf24", pack:"#fbbf24", bonus:{type:"coins",value:.25,label:"+25% coins"}, desc:"Royalty. The royal train simply wasn't fast enough." },
  { id:"bolt", name:"Bolt Prime", cat:"Rare", price:9000, skin:"#fde68a", hair:"#b45309", style:"robot", top:"#b45309", bottom:"#78350f", shoes:"#fde68a", accent:"#fef3c7", pack:"#451a03", bonus:{type:"score",value:.25,label:"+25% score"}, desc:"Solid-gold prototype. Insurance won't cover this.", robot:true },
  { id:"remy", name:"Remy", cat:"Rare", price:11000, skin:"#f2b98a", hair:"#5b3a29", style:"cap", top:"#fef3c7", bottom:"#1d3557", shoes:"#b91c1c", accent:"#b91c1c", pack:"#b91c1c", bonus:{type:"power",value:.35,label:"+35% power-ups"}, desc:"The original rail rusher. A living legend of the yard." },
];

export type Ability = "double"|"super"|"swift"|"slide"|"boost"|"float"|"armor";
export interface BoardDef {
  id:string; name:string; price:number; keys?:number; deck:string; accent:string; glow:string;
  pattern:string; ability:Ability; desc:string;
}
export const ABILITY_LABEL: Record<Ability,string> = {
  double:"Double Jump", super:"Super Jump", swift:"Instant Lane Switch", slide:"Pro Slide",
  boost:"Turbo Speed", float:"Slow Fall", armor:"Double Armor",
};
export const BOARDS: BoardDef[] = [
  { id:"starter", name:"Yard Cruiser", price:0, deck:"#ff5347", accent:"#ffd23f", glow:"#ffb703", pattern:"stripes", ability:"swift", desc:"Scuffed, loyal, and quicker than it looks." },
  { id:"wave", name:"Tide Breaker", price:400, deck:"#0284c7", accent:"#e0f2fe", glow:"#38bdf8", pattern:"wave", ability:"float", desc:"Surfs the slipstream like a breaking wave." },
  { id:"checker", name:"Grand Prix", price:600, deck:"#111827", accent:"#ffffff", glow:"#f8fafc", pattern:"checker", ability:"boost", desc:"Built for the chequered flag, tuned for the yard." },
  { id:"flame", name:"Emberline", price:850, deck:"#7f1d1d", accent:"#f97316", glow:"#fb923c", pattern:"flame", ability:"boost", desc:"Leaves a ribbon of fire down the sleepers." },
  { id:"bolt2", name:"Volt Runner", price:1100, deck:"#1d3557", accent:"#fde047", glow:"#facc15", pattern:"bolt", ability:"double", desc:"Charged coils kick you skyward — twice." },
  { id:"bamboo", name:"Bamboo Glide", price:1300, deck:"#d6a860", accent:"#166534", glow:"#a3e635", pattern:"stripes", ability:"slide", desc:"Hand-laminated. Slides like silk under signals." },
  { id:"star", name:"Stardust", price:1600, deck:"#312e81", accent:"#fde68a", glow:"#c4b5fd", pattern:"stars", ability:"float", desc:"Anti-grav dust keeps every landing gentle." },
  { id:"circuit", name:"Mainframe", price:1900, deck:"#052e16", accent:"#22c55e", glow:"#4ade80", pattern:"circuit", ability:"swift", desc:"Overclocked lane servos. Blink and you've moved." },
  { id:"sunset", name:"Golden Hour", price:2300, deck:"#f97316", accent:"#fde68a", glow:"#fdba74", pattern:"sun", ability:"super", desc:"Catches the last thermal of the day and soars." },
  { id:"tiger", name:"Tigerstripe", price:2700, deck:"#f59e0b", accent:"#111827", glow:"#fbbf24", pattern:"tiger", ability:"armor", desc:"Carbon claws. Shrugs off two crashes." },
  { id:"frost", name:"Glacier", price:3200, deck:"#bae6fd", accent:"#0369a1", glow:"#7dd3fc", pattern:"wave", ability:"slide", desc:"A shard of winter that never stops gliding." },
  { id:"candy", name:"Bubblegum", price:3600, deck:"#f9a8d4", accent:"#ffffff", glow:"#f472b6", pattern:"checker", ability:"double", desc:"Impossibly bouncy. Dentists hate it." },
  { id:"void", name:"Void Walker", price:4400, deck:"#111827", accent:"#a78bfa", glow:"#8b5cf6", pattern:"stars", ability:"super", desc:"Bends local gravity just enough to show off." },
  { id:"phoenix", name:"Phoenix-9", price:5400, deck:"#991b1b", accent:"#fde047", glow:"#f97316", pattern:"flame", ability:"armor", desc:"Rebuilds itself mid-crash. Once. Dramatically." },
  { id:"aurora", name:"Aurora", price:6800, deck:"#04202b", accent:"#2dd4bf", glow:"#5eead4", pattern:"wave", ability:"float", desc:"Northern lights, bottled and board-shaped." },
  { id:"crown", name:"The Crown Jewel", price:0, keys:20, deck:"#78350f", accent:"#fde68a", glow:"#fbbf24", pattern:"sun", ability:"double", desc:"Zara's royal prototype. Handle with awe." },
];

export interface WorldDef {
  id:string; name:string; tag:string; token:string; tokenColor:string;
  sky:string; fog:string; sun:string; sunY:number; ground:string; ballast:string; platform:string;
  buildings:string[]; roofs:string[]; trains:string[]; accents:string[]; tree:string; trunk:string;
  lamp:string; night?:boolean; snow?:boolean; sea?:boolean; future?:boolean; industrial?:boolean;
  root:number; scale:number[]; tempo:number;
}
export const WORLDS: WorldDef[] = [
  { id:"city", name:"Sunset City", tag:"Golden hour over the old yard", token:"Spray Can", tokenColor:"#ff5347",
    sky:"#f7c873", fog:"#f2b879", sun:"#fff0c2", sunY:11, ground:"#7d9b6a", ballast:"#6b5d54", platform:"#b8a894",
    buildings:["#e2725b","#e9b44c","#4f86c6","#e8dcc8","#d96c47","#5d9b8a","#c95d63","#efe6d4"], roofs:["#7c4a3a","#5b4a42","#8a5a44"],
    trains:["#d8443a","#1d6fb8","#0f9b8e","#f2a51a","#374151"], accents:["#ffd23f","#ffffff","#ffd23f","#15324f","#a3e635"],
    tree:"#3f7a44", trunk:"#6b4a2f", lamp:"#2f3a4a", root:220, scale:[0,3,5,7,10,12], tempo:132 },
  { id:"industrial", name:"Ironworks", tag:"Chimneys, cranes & container stacks", token:"Brass Gear", tokenColor:"#f59e0b",
    sky:"#b8c4c2", fog:"#a8b5b2", sun:"#f5edd8", sunY:16, ground:"#6f756b", ballast:"#57534e", platform:"#9a958c",
    buildings:["#8a5a44","#6e7f85","#a0785a","#5d6b73","#94705a","#77828a"], roofs:["#4a4a4a","#5a4636","#3f4a4f"],
    trains:["#52616b","#b45309","#365a4a","#7c2d12","#334155"], accents:["#fbbf24","#e7e5e4","#fbbf24","#e7e5e4","#fb923c"],
    tree:"#4d6350", trunk:"#54443a", lamp:"#334155", industrial:true, root:196, scale:[0,3,5,6,10,12], tempo:124 },
  { id:"beach", name:"Coral Coast", tag:"Palms, boardwalks & sea breeze", token:"Sea Shell", tokenColor:"#fb7185",
    sky:"#7fd4e8", fog:"#a8e2ea", sun:"#fff7cc", sunY:20, ground:"#e8d29a", ballast:"#a98f6f", platform:"#c9a876",
    buildings:["#ffffff","#fde9c8","#f4a988","#a8dcd1","#f7d154","#f2b8c6"], roofs:["#c96f4a","#8a6a4a","#d98a5a"],
    trains:["#0ea5e9","#f7f7f2","#ff7a59","#0fb5a3","#f2c94c"], accents:["#ffffff","#0ea5e9","#ffffff","#ffffff","#075985"],
    tree:"#2e8b62", trunk:"#8a6a4a", lamp:"#ffffff", sea:true, root:261.6, scale:[0,2,4,7,9,12], tempo:138 },
  { id:"snow", name:"Frostfall", tag:"Pine forests & falling snow", token:"Snowflake", tokenColor:"#7dd3fc",
    sky:"#c3d9ec", fog:"#d4e4f0", sun:"#ffffff", sunY:13, ground:"#eef4f8", ballast:"#8d9aa5", platform:"#b9c6cf",
    buildings:["#b85c4a","#e8e2d4","#6b7f8f","#8a5a44","#d9c9a8","#7d94a6"], roofs:["#ffffff","#eef4f8","#ffffff"],
    trains:["#b91c1c","#1d4e6b","#166534","#e2e8f0","#334155"], accents:["#ffffff","#fde68a","#ffffff","#b91c1c","#7dd3fc"],
    tree:"#23523f", trunk:"#5a4232", lamp:"#2f3a4a", snow:true, root:233, scale:[0,2,3,7,9,12], tempo:120 },
  { id:"future", name:"Neon Metropolis", tag:"Maglev lines, 2087", token:"Data Chip", tokenColor:"#22d3ee",
    sky:"#131a33", fog:"#1a2342", sun:"#67e8f9", sunY:18, ground:"#1c2547", ballast:"#232d52", platform:"#2b3763",
    buildings:["#1e2a52","#252f5e","#1a2247","#2b2a5e","#16324f"], roofs:["#22d3ee","#f471b5","#a3e635"],
    trains:["#1e2a52","#e2e8f0","#312e81","#0f2e3d"], accents:["#22d3ee","#f471b5","#22d3ee","#a3e635"],
    tree:"#164e4a", trunk:"#1e2a52", lamp:"#22d3ee", night:true, future:true, root:174.6, scale:[0,3,5,7,10,12], tempo:144 },
];

export interface MissionDef { id:string; label:string; stat:string; target:number; coins:number; keys?:number; boards?:number; boxes?:number; unit:string }
export const MISSIONS: MissionDef[] = [
  { id:"m1", label:"Collect 300 coins", stat:"coins", target:300, coins:250, unit:"coins" },
  { id:"m2", label:"Run 3,000 m in total", stat:"distance", target:3000, coins:300, unit:"m" },
  { id:"m3", label:"Leap 30 obstacles", stat:"leaps", target:30, coins:350, boards:2, unit:"leaps" },
  { id:"m4", label:"Pass 20 trains", stat:"trains", target:20, coins:400, unit:"trains" },
  { id:"m5", label:"Slide under 15 signals", stat:"slides", target:15, coins:400, unit:"slides" },
  { id:"m6", label:"Activate a hoverboard 5 times", stat:"boards", target:5, coins:500, boards:3, unit:"boards" },
  { id:"m7", label:"Fly with 5 jetpacks", stat:"jetpacks", target:5, coins:600, keys:1, unit:"flights" },
  { id:"m8", label:"Grab 25 power-ups", stat:"powerups", target:25, coins:650, unit:"power-ups" },
  { id:"m9", label:"Collect 2,000 coins", stat:"coins", target:2000, coins:900, boxes:1, unit:"coins" },
  { id:"m10", label:"Run 15,000 m in total", stat:"distance", target:15000, coins:1000, keys:2, unit:"m" },
  { id:"m11", label:"Pass 100 trains", stat:"trains", target:100, coins:1200, boxes:1, unit:"trains" },
  { id:"m12", label:"Find 10 mystery boxes", stat:"boxesFound", target:10, coins:1500, keys:3, unit:"boxes" },
  { id:"m13", label:"Gather 30 event tokens", stat:"tokens", target:30, coins:1800, keys:2, unit:"tokens" },
  { id:"m14", label:"Finish 40 runs", stat:"runs", target:40, coins:2000, boxes:2, unit:"runs" },
  { id:"m15", label:"Run 50,000 m in total", stat:"distance", target:50000, coins:4000, keys:5, unit:"m" },
];

export const POWERUPS = [
  { id:"jetpack", name:"Jetpack", color:"#f97316", desc:"Blast above the yard and sweep aerial coin trails.", base:5, step:.8, unit:"s flight" },
  { id:"magnet", name:"Coin Magnet", color:"#ef4444", desc:"Pulls every coin from all three lanes straight to you.", base:7, step:1.2, unit:"s" },
  { id:"sneakers", name:"Super Sneakers", color:"#22c55e", desc:"Sky-high jumps that clear trains from the ground.", base:7, step:1.2, unit:"s" },
  { id:"multiplier", name:"2× Multiplier", color:"#f59e0b", desc:"Doubles your score multiplier while it lasts.", base:7, step:1.2, unit:"s" },
  { id:"pogo", name:"Pogo Stick", color:"#a855f7", desc:"Bounce clean over the chaos, collecting as you go.", base:5, step:.7, unit:"s" },
  { id:"board", name:"Board Battery", color:"#06b6d4", desc:"Longer hoverboard rides on every board you own.", base:8, step:1.2, unit:"s ride" },
] as const;
export const upgradePrice = (level:number) => [0,400,750,1300,2200,3600][level] ?? 3600;

export const OUTFITS = [
  { id:"classic", name:"Classic", price:0, top:null as string|null, accent:null as string|null, shoes:null as string|null },
  { id:"sunset", name:"Sunset Crew", price:300, top:"#f97316", accent:"#fde68a", shoes:"#7f1d1d" },
  { id:"midnight", name:"Midnight", price:450, top:"#111827", accent:"#22d3ee", shoes:"#22d3ee" },
  { id:"forest", name:"Forest Ranger", price:450, top:"#166534", accent:"#fde68a", shoes:"#78350f" },
  { id:"candy", name:"Bubblegum Pop", price:650, top:"#f472b6", accent:"#ffffff", shoes:"#ffffff" },
  { id:"varsity", name:"Varsity Red", price:650, top:"#991b1b", accent:"#f8fafc", shoes:"#f8fafc" },
  { id:"gold", name:"Champion Gold", price:1500, top:"#d97706", accent:"#fef3c7", shoes:"#fef3c7" },
  { id:"ghost", name:"Ghost Ops", price:2000, top:"#e2e8f0", accent:"#0ea5e9", shoes:"#0f172a" },
];

export const BUNDLES = [
  { id:"b1", name:"Board Pack", desc:"6 hoverboard charges", costCoins:350, give:{ boards:6 } },
  { id:"b2", name:"Key Exchange", desc:"Trade 1 key for 900 coins + 3 boards", costKeys:1, give:{ coins:900, boards:3 } },
  { id:"b3", name:"Lucky Crate", desc:"3 mystery boxes at a discount", costCoins:1200, give:{ boxes:3 } },
  { id:"b4", name:"Marathon Kit", desc:"15 boards, 2 boxes and 1,500 coins", costKeys:3, give:{ boards:15, boxes:2, coins:1500 } },
  { id:"b5", name:"Vault Key", desc:"1 key for revives and rare unlocks", costCoins:1800, give:{ keys:1 } },
  { id:"b6", name:"Grand Tour", desc:"5,000 coins, 10 boards, 3 boxes", costKeys:6, give:{ coins:5000, boards:10, boxes:3 } },
] as const;

export const charById = (id:string) => CHARACTERS.find(c=>c.id===id) ?? CHARACTERS[0];
export const boardById = (id:string) => BOARDS.find(b=>b.id===id) ?? BOARDS[0];
export const worldById = (id:string) => WORLDS.find(w=>w.id===id) ?? WORLDS[0];
export const fmt = (n:number) => Math.floor(n).toLocaleString("en-US");
