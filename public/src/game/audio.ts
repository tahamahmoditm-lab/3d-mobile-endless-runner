// Procedural WebAudio sound: per-world music loop + full SFX kit.
// No external audio files, so the game works offline from first load.
import type { WorldDef } from "./data";

class GameAudio {
  ctx: AudioContext | null = null;
  musicGain!: GainNode; sfxGain!: GainNode;
  musicOn = true; sfxOn = true;
  private timer: number | null = null;
  private step = 0; private nextNote = 0;
  private world: WorldDef | null = null;
  private coinStreak = 0; private lastCoin = 0;
  intensity = 0; // 0 menu · 1 running

  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = .5; this.musicGain.connect(comp);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = .9; this.sfxGain.connect(comp);
    } catch { /* audio unavailable */ }
  }
  setMusic(on:boolean){ this.musicOn=on; if(this.musicGain) this.musicGain.gain.value = on?.5:0; }
  setSfx(on:boolean){ this.sfxOn=on; if(this.sfxGain) this.sfxGain.gain.value = on?.9:0; }

  private tone(freq:number, t:number, dur:number, type:OscillatorType, vol:number, dest?:GainNode, slideTo?:number){
    if(!this.ctx) return;
    const o=this.ctx.createOscillator(), g=this.ctx.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo), t+dur);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(vol,t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g); g.connect(dest??this.sfxGain);
    o.start(t); o.stop(t+dur+.05);
  }
  private noise(t:number,dur:number,vol:number,freq=1200,q=.7,dest?:GainNode){
    if(!this.ctx) return;
    const n=Math.floor(this.ctx.sampleRate*dur);
    const buf=this.ctx.createBuffer(1,n,this.ctx.sampleRate);
    const d=buf.getChannelData(0);
    for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
    const s=this.ctx.createBufferSource(); s.buffer=buf;
    const f=this.ctx.createBiquadFilter(); f.type="bandpass"; f.frequency.value=freq; f.Q.value=q;
    const g=this.ctx.createGain(); g.gain.value=vol;
    s.connect(f); f.connect(g); g.connect(dest??this.sfxGain); s.start(t);
  }
  private now(){ return this.ctx?.currentTime ?? 0; }

  // ── SFX ──
  click(){ if(!this.ctx)return; this.tone(660,this.now(),.09,"triangle",.18); this.tone(990,this.now()+.03,.08,"triangle",.12); }
  coin(){
    if(!this.ctx)return; const t=this.now();
    this.coinStreak = t-this.lastCoin<.45 ? Math.min(12,this.coinStreak+1) : 0; this.lastCoin=t;
    const f=1180*Math.pow(2,this.coinStreak/12);
    this.tone(f,t,.12,"sine",.16); this.tone(f*1.5,t+.035,.16,"sine",.13);
  }
  jump(big=false){ if(!this.ctx)return; const t=this.now(); this.tone(big?300:380,t,.22,"triangle",.16,undefined,big?980:760); this.noise(t,.12,.05,900); }
  slide(){ if(!this.ctx)return; this.noise(this.now(),.32,.14,650,.6); }
  swing(){ if(!this.ctx)return; this.noise(this.now(),.1,.06,1800,.8); }
  stumble(){ if(!this.ctx)return; const t=this.now(); this.noise(t,.18,.22,300); this.tone(120,t,.2,"square",.1,undefined,70); }
  crash(){ if(!this.ctx)return; const t=this.now(); this.noise(t,.5,.4,180,.5); this.tone(90,t,.55,"sawtooth",.18,undefined,45); this.noise(t+.05,.3,.2,2400); }
  boardBreak(){ if(!this.ctx)return; const t=this.now(); this.noise(t,.3,.3,2600); this.tone(1400,t,.25,"square",.08,undefined,300); }
  boardOn(){ if(!this.ctx)return; const t=this.now(); [440,660,880].forEach((f,i)=>this.tone(f,t+i*.05,.18,"triangle",.14)); this.noise(t,.25,.05,3200); }
  power(){ if(!this.ctx)return; const t=this.now(); [523,659,784,1047].forEach((f,i)=>this.tone(f,t+i*.06,.24,"triangle",.16)); }
  jetpack(){ if(!this.ctx)return; const t=this.now(); this.noise(t,.7,.2,500,.4); this.tone(160,t,.7,"sawtooth",.07,undefined,420); }
  key(){ if(!this.ctx)return; const t=this.now(); [1568,2093].forEach((f,i)=>this.tone(f,t+i*.07,.3,"sine",.16)); }
  box(){ if(!this.ctx)return; const t=this.now(); [784,988,1175,1568].forEach((f,i)=>this.tone(f,t+i*.07,.3,"triangle",.15)); }
  whistle(){ if(!this.ctx)return; const t=this.now(); for(let i=0;i<2;i++){ this.tone(2350,t+i*.22,.16,"sine",.1,undefined,2500);} }
  horn(){ if(!this.ctx)return; const t=this.now(); [233,294].forEach(f=>this.tone(f,t,.7,"sawtooth",.07)); }
  bark(){ if(!this.ctx)return; const t=this.now(); this.tone(300,t,.09,"square",.12,undefined,160); this.tone(320,t+.14,.09,"square",.1,undefined,170); }
  stepSfx(){ if(!this.ctx||Math.random()<.4)return; this.noise(this.now(),.05,.025,500); }
  purchase(){ if(!this.ctx)return; const t=this.now(); [659,784,1047].forEach((f,i)=>this.tone(f,t+i*.07,.3,"triangle",.16)); }
  denied(){ if(!this.ctx)return; const t=this.now(); this.tone(220,t,.15,"square",.08); this.tone(185,t+.1,.18,"square",.08); }
  gameOver(){ if(!this.ctx)return; const t=this.now(); [392,330,262,196].forEach((f,i)=>this.tone(f,t+i*.18,.4,"triangle",.16)); }
  record(){ if(!this.ctx)return; const t=this.now(); [523,659,784,1047,1319].forEach((f,i)=>this.tone(f,t+i*.09,.45,"triangle",.16)); }
  revive(){ if(!this.ctx)return; const t=this.now(); [262,392,523,784].forEach((f,i)=>this.tone(f,t+i*.06,.3,"triangle",.16)); }

  // ── Music: original driving loop, re-harmonised per world ──
  startMusic(world:WorldDef){
    this.init(); if(!this.ctx) return;
    this.world=world;
    if(this.timer!==null) return;
    this.step=0; this.nextNote=this.ctx.currentTime+.06;
    const bassLine=[0,0,12,0, 0,0,10,0, 3,3,15,3, 5,5,7,10];
    const chordRoots=[0,0,3,5];
    const melody=[12,-1,15,19,-1,17,15,-1,12,-1,15,12,10,-1,12,-1,
                  15,-1,19,22,-1,19,17,15,17,-1,15,12,10,12,-1,-1];
    this.timer=window.setInterval(()=>{
      if(!this.ctx||!this.world) return;
      const w=this.world, spb=60/w.tempo/2; // 8th notes
      while(this.nextNote < this.ctx.currentTime+.18){
        const t=this.nextNote, s=this.step, run=this.intensity>0;
        const bar=Math.floor(s/16)%4, root=w.root*Math.pow(2,chordRoots[bar]/12);
        // bass
        const b=bassLine[s%16];
        this.tone(root/2*Math.pow(2,b/12), t, spb*.95, w.future?"sawtooth":"triangle", run?.20:.12, this.musicGain);
        // drums when running
        if(run){
          if(s%4===0) this.tone(120,t,.16,"sine",.5,this.musicGain,48);
          if(s%8===4) this.noise(t,.12,.14,1900,.7,this.musicGain);
          if(s%2===1) this.noise(t,.04,.045,7000,1,this.musicGain);
          // train-track clack
          if(s%8===6) this.noise(t,.05,.06,900,2,this.musicGain);
        } else if(s%8===0) this.tone(120,t,.16,"sine",.18,this.musicGain,52);
        // pluck chords on off-beats
        if(s%4===2) [0,3,7].forEach(iv=>this.tone(root*2*Math.pow(2,iv/12),t,.22,w.sea?"triangle":"square",w.sea?.07:.035,this.musicGain));
        // melody (only every other cycle in menu)
        const cyc=Math.floor(s/32);
        if(run || cyc%2===0){
          const m=melody[s%32];
          if(m>=0) this.tone(w.root*2*Math.pow(2,m/12), t, spb*1.7, w.snow||w.sea?"sine":"triangle", .11, this.musicGain);
        }
        // sparkle arp in snow / future
        if((w.snow||w.future) && s%2===0){
          const iv=w.scale[(s*3)%w.scale.length]+12;
          this.tone(w.root*4*Math.pow(2,iv/12),t,.3,"sine",.035,this.musicGain);
        }
        this.nextNote+=spb; this.step++;
      }
    },40);
  }
  setWorld(w:WorldDef){ this.world=w; }
  stopMusic(){ if(this.timer!==null){ clearInterval(this.timer); this.timer=null; } }
}
export const audio = new GameAudio();
