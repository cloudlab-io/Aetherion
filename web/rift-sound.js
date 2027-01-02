'use strict';

// The bank is packed with the game. One asynchronous decode, then one
// shared AudioBuffer. Only AudioBufferSourceNodes are one-shot in Web Audio.
const RiftSound=(()=>{
  const limit=MOB?10:16,slots=[],last=Object.create(null);
  let ctx,bank,bus,loading=false;
  function warm(){
    if(loading||bank)return;
    ctx=ac();if(!ctx)return;
    loading=true;
    const bytes=atob(RiftSamples.wav),data=new Uint8Array(bytes.length);
    for(let i=0;i<data.length;i++)data[i]=bytes.charCodeAt(i);
    ctx.decodeAudioData(data.buffer,b=>{
      bus=ctx.createGain();
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-12;limiter.knee.value=8;limiter.ratio.value=5;
      limiter.attack.value=.004;limiter.release.value=.108;
      bus.connect(limiter);limiter.connect(ctx.destination);
      for(let i=0;i<limit;i++){
        const gain=ctx.createGain(),pan=ctx.createStereoPanner?.();
        if(pan){gain.connect(pan);pan.connect(bus)}else gain.connect(bus);
        slots.push({gain,pan,source:null});
      }
      bank=b;sync();
    },err=>{loading=false;console.warn('Combat audio unavailable',err)});
  }
  function sync(){
    if(!bus)return;
    const value=muted||document.hidden?0:SET.sfx*.01;
    bus.gain.setTargetAtTime(value,ctx.currentTime,.008);
  }
  function reset(){
    for(const v of slots)if(v.source){v.source.stop();v.source.disconnect();v.source=null}
    for(const key in last)delete last[key];
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();sync()});
  function play(key,x,z,gain=.5,pitch=1,priority=1,offset=0){
    if(!key||!bank||ctx.state!=='running'||muted||document.hidden||!SET.sfx||!SET.master)return;
    if(!Number.isFinite(x+z))return;
    const hero=SPEC?null:ent.h[myId],dx=x-(hero?.x??camX),dz=z-(hero?.z??camZ);
    const max=priority===0?38:priority===1?55:82;
    const falloff=1-Math.hypot(dx,dz)/max;
    if(falloff<=.04)return;
    const now=ctx.currentTime+offset;
    const gap=priority===0?.13:priority===1?.069:.032;
    if(now-(last[key]??-10)<gap&&priority<3)return;
    // Hold the final three channels for nearby spells, towers and the player.
    const available=limit-(priority<2?3:priority<3?1:0);
    let v;
    for(let i=0;i<available;i++)if(!slots[i].source){v=slots[i];break}
    if(!v)return;
    const cue=RiftSamples.cues[key];
    if(!cue)return;
    last[key]=now;
    const node=ctx.createBufferSource();node.buffer=bank;
    node.playbackRate.value=pitch*(.954+Math.random()*.092);
    v.gain.gain.value=gain*falloff*falloff;
    if(v.pan)v.pan.pan.value=Math.max(-.72,Math.min(.72,dx*CAMSGN/33));
    node.connect(v.gain);v.source=node;
    node.onended=()=>{node.disconnect();if(v.source===node)v.source=null};
    node.start(now,cue[0],cue[1]);
  }
  // These groups mirror the match's ordered spell catalogue. Variations
  // in pitch and the release sound separate spells from the same school.
  const casts=[
    'flame','ward','surge','void','arc','ice','wind','ward','wind','flame','wind','void',
    'light','light','surge','ward','ward','ward','void','void','wind','light','wind','light',
    'bow','bow','cannon','ward','cannon','bow','void','bow','void','bow','blade','bow',
    'wind','void','wind','ward','arc','arc','void','ward','stone','blade','stone','wind',
    'flame','flame','light','wind','ward','ward','flame','beam','flame','void','flame','void',
    'arc','flame','wind','light','void','surge','ward','void','light','ward','beam','void',
    'shard','ward','arc','light','blade','wind','void','claw','strike','ward','flame','cannon'
  ];
  const speeds=[1.05,.9,1.14,.84,1.18,.97,1.32,.88,1.04,.75,.76,.83];
  function cast(e){
    const sk=DEF.sp[e.i];
    if(!sk)return;
    const priority=e.id===myId?3:2;
    play(casts[e.i]||'bolt',e.x,e.z,.69,speeds[e.i%12],priority);
    if(e.i===1)play('beam',e.x,e.z,.66,1.08,priority,sk.chg||.8);
    if(e.i===26||e.i===35){
      play('bow',e.x,e.z,.36,1.23,priority,.105);
      play('bow',e.x,e.z,.29,1.16,priority,.21);
    }
  }
  const releases={flame:'burst',surge:'splash',ice:'shard',stone:'stone',arc:'spark',
    wind:'wind',ward:'spark',bow:'strike',light:'shard',beam:'burst',blade:'spark',void:'burst'};
  const events={heal:'light',purify:'light',springland:'splash',drainend:'spark',crit:'spark',
    crack:'stone',hook:'spark',volley:'bow',zap:'arc',hurend:'wind',ph_fb_hit:'ember',
    ph_mark_pop:'shard',ph_shell_end:'burst',ph_rect_go:'flame',ph_clone_end:'shard',ph_fd_go:'ember'};
  function event(e){
    if(e.k==='sup'){
      play(events[e.f],e.x,e.z,.44,e.f==='crack'?.85:1.08);
    }else if(e.k==='m2'){
      // Maykr events send a spell color. The public catalogue omits mx.
      const i=DEF.sp.findIndex((s,index)=>index>=DEF.m2&&s.col===e.c);
      if(e.f==='cast'&&DEF.sp[i]?.k==='dash')return; // Time Step also sends a normal cast.
      if(e.f==='cast')play(casts[i]||'void',e.x,e.z,.67,e.big?.8:1,2);
      else if(e.f==='zap')play('arc',e.tx,e.tz,.38,1.22);
      else if(e.f==='hit')play(releases[casts[i]]||'burst',e.x,e.z,.5,.94);
    }
  }
  function impact(e,i){
    play(releases[casts[i]]||'burst',e.x,e.z,e.big?.61:.42,e.big?.83:1.17);
  }
  const attacks=['ember','shard','blade','wind','bolt','ember','bolt','shard','blade','blade'];
  function attack(s,hit){
    const p=s.src===myId||s.id===myId?3:s.tower?2:s.creep?0:1;
    const loud=s.tower?.56:s.creep?.18:s.big?.51:s.monster?.33:.4;
    const x=hit?s.tx:s.x,z=hit?s.tz:s.z;
    let sample;
    if(hit)sample=s.tower||s.big?'burst':s.crit?'spark':s.monster||!s.ranged||s.arrow?'strike':'spark';
    else sample=s.tower?'cannon':s.monster?'claw':s.arrow?'bow':s.creep?(s.ranged?'bolt':'blade'):attacks[s.ch]||'bolt';
    play(sample,x,z,loud*(hit?.85:1),s.tower?1.17-s.stage*.085:s.big?.73:s.creep?1.39:s.ch===6?.79:1.08,p);
  }
  return {warm,sync,reset,play,attack,event,cast,impact,limit,get ready(){return !!bank},
    get active(){return slots.reduce((n,v)=>n+Number(!!v.source),0)}};
})();
