'use strict';

// Additive poses are applied after the original mixer and undone before its
// next tick. A moving hero can aim or cast without restarting the foot cycle.
const RiftMotion=(()=>{
  const {sin,cos,PI,abs,min,max}=Math,TAU=2*PI;
  const q=new THREE.Quaternion(),rot=new THREE.Euler();
  const rigs=[
    // stride distance, reach, knee lift, arm swing, forward lean, hip shift
    null,
    [3.28,.43,.52,.32,.055,.092], // Glacia, measured, arms held clear of coat
    [4.18,.5,.74,.59,.22,.066],   // Volt, quick low running stance
    [3.84,.49,.62,.46,.13,.16],   // Terra, planted steps
    [3.44,.46,.54,.38,.075,.106]  // Lumi, light steps and open palms
  ];
  function bind(H){
    const c=H.maykr?6:H.ch,parts=[],j={};
    const state={c,j,parts,phase:0,weight:0,clock:0,turn:0,side:1,age:1,duration:0,attack:0,spell:0,load:0};
    if(c>=5)return state;
    // Each model has a different bind orientation. Express rotations in
    // character axes, transformed once into the joint parent's coordinates.
    H.mesh.updateMatrixWorld(true);
    function joint(k,i){
      const b=H.bones[i];if(!b)return;
      const basis=new THREE.Quaternion();
      for(let p=b.parent;p?.isBone;p=p.parent)basis.premultiply(p.quaternion);
      const node={b,basis,inv:basis.clone().invert(),base:b.quaternion.clone()};
      j[k]=node;parts.push(node);
    }
    if(c===0){
      joint('neck',24);joint('jaw',26);joint('chest',14);
      joint('wl',40);joint('wr',47);joint('tl',54);joint('tip',56);
      joint('legL',2);joint('legR',7);joint('clawL',17);joint('clawR',33);
    }else{
      const knight=c===2;
      joint('hip',knight?2:1);joint('chest',knight?6:3);joint('head',knight?18:5);
      joint('armL',knight?9:7);joint('armR',knight?13:11);
      joint('elbowL',knight?10:8);joint('elbowR',knight?14:12);
      joint('legL',knight?74:14);joint('legR',knight?79:18);
      joint('kneeL',knight?75:15);joint('kneeR',knight?80:19);
      joint('footL',knight?76:16);joint('footR',knight?81:20);
      joint('drape',knight?19:c===1?24:c===3?25:22);
      if(c!==2)joint('locks',c===4?23:22);
    }
    return state;
  }
  function pose(o,x=0,y=0,z=0){
    if(!o)return;
    rot.set(x,y,z,'YXZ');
    q.setFromEuler(rot).premultiply(o.inv).multiply(o.basis);
    o.b.quaternion.premultiply(q);
  }
  function begin(H,e,dt,rc){
    const s=H.motion||(H.motion=bind(H));
    for(const o of s.parts)o.b.quaternion.copy(o.base);
    const cast=e.castReq;
    // One additive reaction per hit, independent of the current action.
    if(e.hitReq){s.hurt=e.hitReq;s.hitAge=0;e.hitReq=0}
    if(s.hurt){
      s.hitAge+=dt;
      if(s.hitAge>=.24||rc||e.dead)s.hurt=0;
    }
    s.recoil=s.hurt?sin(s.hitAge*PI/.24)*s.hurt*(1-s.hitAge/.24):0;
    if(rc||e.dead){s.duration=0;s.age=1}
    else if(cast!==undefined){
      s.casting=true;s.age=0;s.index=cast;s.action=(s.action||0)+1;
      s.heavy=!!(DEF.sp[cast]?.cd>=35);
      s.duration=s.heavy?.94:cast===1?.99:.64;
    }else if(e.basicReq&&(s.age>=s.duration*.53||!s.casting)){
      s.casting=false;s.age=0;s.side*=-1;
      s.combo=s.clock-(s.lastAttack??-10)>2.3?0:(s.combo+1)%3;
      s.lastAttack=s.clock;s.action=(s.action||0)+1;
      s.duration=s.c===9?.57:s.c===8?.48:s.c===7?.46:s.c===3?.45:s.c===2?.32:.39;
    }
    e.castReq=undefined;e.basicReq=false;
    s.age+=dt;s.clock+=dt;
    const t=s.duration?min(1,s.age/s.duration):1;
    // Attacks have a short wind-up, fast contact and long follow through.
    const release=s.casting?(s.index===1?.77:.43):s.c===2?.33:.29;
    s.load=t>=release?0:sin(PI*t/release);
    const v=max(0,min(1,(t-release*.48)/(1-release*.48)));
    const intensity=sin(PI*Math.pow(v,.64));
    s.attack=s.casting?0:intensity;s.spell=s.casting?intensity*(s.heavy?1.16:1):0;
    const mv=rc||e.dead?0:min(e.mv||0,13);
    s.weight+=(min(1,mv/3.3)-s.weight)*(1-Math.exp(-12*dt));
    if(s.f!==undefined){
      const delta=(e.f||0)-s.f;
      s.turn+=(max(-1,min(1,Math.atan2(sin(delta),cos(delta))/max(.001,dt)*.17))-s.turn)*(1-Math.exp(-7*dt));
    }
    s.f=e.f||0;
    const walk=rigs[s.c];
    s.phase=(s.phase+TAU*dt*min(2.9,mv/(walk?walk[0]:5.2)))%TAU;
    // The four walkers use their breathing clip as a base. Their limbs
    // continue to cycle based on distance even during a spell or strike.
    const flying=!!(e.fl&256)||(!walk&&mv>9);
    const next=rc&&H.act.Recall?'Recall':flying?'Fly':!walk&&mv>.8?'Walk':'Idle';
    H.go(next,.16);
    if(H.act.Walk)H.act.Walk.timeScale=.74+min(1.06,mv*.085);
    if(H.F)H.act[next].timeScale=(next==='Idle'?.65:1.3)+s.attack*.62+s.spell;
    return s;
  }
  function limb(s,left,style){
    const j=s.j,sign=left?1:-1,c=s.c;
    const p=s.phase+(left?0:PI),w=s.weight,step=cos(p),lift=max(0,-sin(p));
    const reach=style[1]*step,fold=style[2]*lift*lift;
    const thigh=-reach-.51*fold-.055;
    const knee=fold+.12+.09*max(0,sin(p));
    pose(left?j.legL:j.legR,w*thigh,sign*.03*w,-sign*.032*w);
    pose(left?j.kneeL:j.kneeR,w*knee);
    pose(left?j.footL:j.footR,w*(-thigh-knee+.37*lift-.12*step));
    const a=s.attack,b=s.spell,l=s.load,free=1-min(1,a+b+l*.72);
    const lead=(c===2||c===3)?s.side===sign:!left;
    let pitch=style[3]*step*w*free,roll=(c===4?.17:c===1?.085:0)*w,yaw=0;
    let elbow=-(c===2?.66:c===3?.38:.21)*w*free;
    if(s.casting){
      // An ice fan, crossed charge, overhead slam and open-handed blessing.
      roll+=l*.42+b*(c===4?.92:c===1?.68:c===3?.32:.08);
      pitch-=l*.43+b*(c===4?1.46:c===3?1.82:c===1?1.16:1.38);
      elbow-=l*.9+b*.16;
      yaw=-sign*b*(c===2?.49:.16);
    }else if(lead){
      pitch+=(c===3?-1.72:c===2?-.46:.4)*l-a*(c===3?1.1:1.3);
      yaw=sign*(l*.84-a*(c===2?.82:.37));
      roll+=l*.48+a*(c===1?.32:.08);
      elbow-=l*.86+.14*a;
    }else{
      pitch+=a*.4-.3*l;elbow-=a*.34;roll+=a*.21;
    }
    pose(left?j.armL:j.armR,pitch,yaw,sign*roll);
    pose(left?j.elbowL:j.elbowR,elbow);
  }
  function finish(H,e,dt){
    const s=H.motion,c=s.c,j=s.j,w=s.weight,p=s.phase,k=cos(p),a=s.attack,b=s.spell,l=s.load;
    const m=H.mesh;
    if(c!==6)H.mixer.update(dt);
    // Reapply after recall lift is set. Avoid accumulating a reaction in the bind pose.
    if(c>=7){m.rotation.x=-.2*s.recoil;m.position.z=-.26*s.recoil;return}
    for(const o of s.parts)o.base.copy(o.b.quaternion);
    m.position.x=m.position.z=m.rotation.x=m.rotation.z=0;
    if(e.dead||H.rc)return;
    m.rotation.x=-.17*s.recoil;m.position.z=-.23*s.recoil;
    if(c===6){
      const st=H.maykr.userData.st;
      st.strike=a;st.load=l+.42*s.recoil;st.invoke=b;st.turn=s.turn;st.move=w;st.side=s.side;
    }else if(c===5){
      // The phoenix has separate skeletons for both forms. Layer a diving
      // peck and a rising fan over the live wing beats of either form.
      m.position.y+=.78*b-.39*a+.15*l;m.position.z+=.8*a-.27*l;
      m.rotation.x+=.4*a-.32*b;m.rotation.z=.34*s.turn+.13*s.side*a;
    }else if(c===0){
      const flap=.14*w*sin(p)+.32*b-.19*a;
      pose(j.wl,0,0,flap);pose(j.wr,0,0,-flap);
      pose(j.chest,.22*a-.18*b,0,.12*s.turn);
      pose(j.neck,.39*a-.4*l-.22*b,.13*sin(p)*w);pose(j.jaw,.29*b+.14*a);
      pose(j.tl,0,.28*sin(p-.4)*w-.32*s.turn);pose(j.tip,0,.32*sin(p-1.4)*w);
      pose(j.legL,-.34*k*w);pose(j.legR,.34*k*w);
      pose(j.clawL,.25*k*w-.42*a);pose(j.clawR,-.25*k*w-.42*a);
      m.position.z+=.76*a-.24*l;m.position.y+=b*.54+w*.11*sin(p*2);
    }else{
      const style=rigs[c],swing=w*k,wind=s.casting?0:s.side*(.44*l-.55*a);
      m.position.x=style[5]*w*sin(p);
      m.position.y+=w*(.07-.13*k*k)-.12*l+(c===4?.22:.06)*b;
      m.position.z+=(c===2?.66:c===3?.46:.22)*a-.13*l;
      pose(j.hip,0,-.115*swing,.056*w*sin(p));
      pose(j.chest,style[4]*w+.18*a-.13*l-.09*b,.26*swing+wind,.17*s.turn*w-.05*w*sin(p));
      pose(j.head,-style[4]*w*.65-.11*a,-.11*swing-.6*wind,-.09*s.turn*w);
      pose(j.drape,w*(.22+.13*sin(p-.72))+.2*a,.18*s.turn,.09*w*sin(p));
      pose(j.locks,.07*w*sin(2*p-1),-.2*s.turn,.12*w*cos(p-.44));
      limb(s,true,style);limb(s,false,style);
    }
  }
  return {begin,finish};
})();
