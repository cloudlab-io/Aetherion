'use strict';
// Armoured rigs built once per silhouette. Each moving part is a single vertex-coloured batch.
const RiftColors={
  7:{dark:0x0d1018,steel:0x25243a,rim:0x7841b6,light:0x97ff9b,accent:0xc177ff,trail:0xb963ff},
  8:{dark:0x0e0d16,steel:0x393949,rim:0x797390,light:0xc272ff,accent:0x7b19e6,trail:0x8630e9},
  9:{dark:0x0b0f16,steel:0x252935,rim:0xc58932,light:0xffcd65,accent:0xff5514,trail:0xff9522}
};
(()=>{
  const T=THREE,{sin,cos,PI}=Math,TAU=PI*2,cache=new Map();
  const material=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:42,specular:0x17171d});
  const V=p=>new T.Vector3(...p);
  function sculpt(ch,key,build){
    const id=ch+key;
    if(!cache.has(id)){
      const positions=[],colors=[];
      const tri=(a,b,c,t,u=t,v=t)=>{
        for(const p of [a,b,c])positions.push(...p);
        for(const col of [t,u,v]){const q=new T.Color(col);colors.push(q.r,q.g,q.b)}
      };
      // Tapered armour, with its broad edge in the plane of the silhouette.
      function bar(a,b,w,r,col,end=col,depth=1,n=6){
        const axis=V(b).sub(V(a)).normalize(),u=new T.Vector3(-axis.y,axis.x,0);
        if(u.lengthSq()<.001)u.set(1,0,0);
        u.normalize();
        const v=axis.clone().cross(u).multiplyScalar(depth);
        const point=(p,h,i)=>V(p).addScaledVector(u,h*cos(i*TAU/n)).addScaledVector(v,h*sin(i*TAU/n)).toArray();
        for(let i=0;i<n;i++){
          const a1=point(a,w,i),a2=point(a,w,i+1),b1=point(b,r,i),b2=point(b,r,i+1);
          if(w)tri(a1,a2,b1,col,col,end);
          if(r)tri(b1,a2,b2,end,col,end);
        }
      }
      function jewel(a,b,width,c,d=c,depth=.58,k=.42){
        const p=V(a).lerp(V(b),k).toArray();
        bar(a,p,0,width,c,d,depth);bar(p,b,width,0,d,c,depth);
      }
      function arc(x,y,z,r,half,angle,broad,body,edge){
        const at=(a,d,h=0)=>[x+d*cos(a),y+d*sin(a),z+h];
        for(let i=0;i<36;i++){
          const a=angle+half*(i/18-1),b=a+half/18;
          const q=i=>half===PI?1:sin(PI*i/36);
          const p=at(a,r),t=at(b,r),u=at(a,r-broad*q(i)),v=at(b,r-broad*q(i+1));
          tri(u,p,t,body,body,body);tri(u,t,v,body,body,body);
          bar(p,t,.042,.042,edge,edge,1,4);
          if(i%3===0&&q(i)>.3)jewel(at(a,r-.09),at(a,r+(i%6?.14:.34)),.084,edge,body,1,.2);
        }
      }
      build(bar,jewel,arc,tri);
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
      cache.set(id,geo);
    }
    return new T.Mesh(cache.get(id),material);
  }
  function rig(ch){
    const x=ch===7,n=ch===8,s=ch===9;
    const {dark,steel,rim,light,accent}=RiftColors[ch];
    const root=new T.Group(),torso=new T.Group(),arms=[],legs=[],wings=[],knees=[],bracers=[];
    root.add(torso);torso.position.y=2.06;
    function part(parent,key,p,build){
      const m=sculpt(ch,key,build);parent.add(m);m.position.set(...p);return m;
    }
    const both=[-1,1];
    part(torso,'chest',[0,0,0],(b,j,arc)=>{
      b([0,-.2,0],[0,1.34,0],.38,.72,dark,steel,.7,10);
      for(let i=0;i<4;i++){
        const y=i*.28;
        b([0,y-.08,0],[0,y+.31,0],.32+y*.23,.5+y*.37,dark,steel,.65,8);
        for(const d of both)j([0,y-.03,.32+y*.18],[d*(.4+.32*y),y+.3,.21],.055,steel,x?(i%2?light:accent):s?rim:steel);
      }
      for(const d of both){
        j([d*.2,.18,0],[d*.92,-.98,.1],.34,dark,steel,.78);
        j([d*.26,.12,.25],[d*.8,-.65,.45],.05,rim,steel);
        j([0,1,.42],[d*.96,1.54,.11],.28,steel,dark);
        b([0,1.08,.51],[d*.73,1.48,.36],.055,.018,light,rim);
        for(let k=0;k<3;k++){
          const h=.39+k*.24;
          j([d*.13,h,-.41],[d*(.46+k*.1),h+.25,-.31],.055,steel,x?light:rim);
        }
        if(x)j([d*.04,1.04,.57],[d*.67,1.03,.34],.049,light,0x71ee91);
        if(s)j([d*.1,.26,.38],[d*.71,-.61,.46],.046,0xffd066,rim);
      }
      if(s){
        for(let i=0;i<12;i++)j([0,1.1,.55],[.53*cos(i*PI/6),1.1+.53*sin(i*PI/6),.55],.058,rim,light);
        b([0,1.1,.49],[0,1.1,.68],.25,.18,rim,light,1,10);
        j([0,1.1,.6],[0,1.1,.85],.17,accent,rim,1);
        j([0,.12,.33],[0,-1.45,.53],.32,rim,dark,.18);
      }else j([0,.78,.5],[0,1.54,.5],.16,accent,light,1);
    });
    const head=part(torso,'helm',[0,1.54,.06],(b,j)=>{
      b([0,-.17,0],[0,.48,0],.27,.355,dark,steel,1,10);
      b([0,.48,0],[0,.74,-.06],.355,0,steel,dark,1,10);
      for(const d of both){
        j([0,-.14,.32],[d*.34,.48,.19],.14,dark,steel);
        j([0,.25,.38],[d*.42,.56,.15],.1,rim,steel);
        j([d*.026,.17,.387],[d*.26,.284,.31],.046,accent,light);
        const p=[d*.46,.66,-.04];
        b([d*.24,.27,0],p,.15,.09,dark,s?rim:steel);
        b(p,[d*(s?.52:.32),1.08,-.14],.09,0,s?rim:steel,s?light:rim);
        if(n)for(let k=0;k<5;k++)j([0,.63,-.21],[d*(.45+.13*k),-.89+.23*k,-.82],.18,0xaba5bd,0xe3dcee);
      }
      j([0,.04,.44],[0,s?1.27:.81,.26],s?.112:.073,rim,s?light:accent,.8);
    });
    const crest=part(torso,'crest',[0,1.54,-.77],(b,j,arc)=>{
      if(x)arc(0,.24,0,.59,PI,0,.08,dark,steel);
      if(n)arc(.18,.05,0,1.7,2.76,.21,.6,0x18131e,0x7528ae);
      if(s){arc(0,-.09,0,1.48,PI,0,.46,dark,rim);arc(0,-.09,0,1.07,PI,0,.045,steel,0xffd763)}
    });
    for(const d of both){
      const arm=part(torso,'arm'+d,[d*.84,1.26,0],(b,j)=>{
        b([0,.12,0],[d*.23,-.68,.05],.3,.21,steel,dark);
        j([d*.24,-.93,.06],[d*.22,-.38,.06],.228,steel,dark,1);
        for(let k=0;k<3;k++){
          const p=[d*(.24-.11*k),.07+k*.116,0];
          j([d*.02,-.36,0],[d*(.61-k*.17),.26+.26*k,0],.26,steel,dark,1.27);
          j(p,[d*(.67-k*.24),.36+.22*k,0],.082,steel,s?rim:steel);
        }
        for(let k=0;k<2;k++)j([0,-.27+k*.15,.31],[d*.54,.02+k*.15,.23],.054,rim,k?light:rim);
      });
      const elbow=new T.Group();elbow.position.set(d*.23,-.68,.05);arm.add(elbow);
      part(elbow,'bracer'+d,[-d*.23,.68,-.05],(b,j)=>{
        b([d*.23,-.65,.05],[d*.21,-1.38,.38],.27,.17,steel,dark);
        for(let k=0;k<3;k++)b([d*.21,-.88-k*.19,.13+.09*k],[d*.21,-.94-k*.19,.16+.09*k],.26-.02*k,.25-.02*k,steel,rim);
        j([d*.21,-.86,.26],[d*.48,-.43,.09],.12,dark,rim);
        j([d*.16,-1.14,.5],[d*.34,-.63,.31],.06,light,rim);
        j([d*.21,-1.15,.27],[d*.19,-1.65,.49],.19,dark,steel,1);
        for(let k=0;k<3;k++)j([d*(.11+.082*k),-1.42,.44],[d*(.08+.085*k),-1.72,.58],.053,steel,rim);
      });
      arms.push(arm);bracers.push(elbow);
      const leg=part(root,'leg'+d,[d*.34,2,0],(b,j)=>{
        b([0,.1,0],[d*.17,-.94,.14],.32,.24,steel,dark);
        j([d*.17,-1.23,.14],[d*.17,-.68,.14],.24,dark,steel,1);
      });
      const knee=new T.Group();knee.position.set(d*.17,-.94,.14);leg.add(knee);knees.push(knee);
      part(knee,'boot'+d,[-d*.17,.94,-.14],(b,j)=>{
        b([d*.17,-.87,.14],[d*.25,-1.78,0],.26,.17,steel,dark);
        j([d*.12,-1.34,.29],[d*.27,-.57,.36],.23,dark,steel);
        if(x){
          b([d*.21,-1.62,.17],[d*.17,-1.23,.34],.021,.032,rim,light);
          j([d*.17,-1.28,.34],[d*.42,-.96,.27],.043,light,light);
        }
        for(let k=0;k<3;k++)j([d*.17,-1.56+.33*k,.25],[d*.43,-1.32+.33*k,.13],.069,rim,steel);
        j([d*.25,-1.77,-.29],[d*.42,-1.94,.72],.26,dark,steel,.62);
        for(let k=0;k<3;k++)j([d*(.21+.12*k),-1.83,.15],[d*(.23+.13*k),-1.98,.58],.082,steel,s?rim:steel);
      });legs.push(leg);
      if(x)wings.push(part(torso,'wing'+d,[d*.4,1,-.43],(b,j)=>{
        const peak=[d*1.36,1.62,-.36];
        b([0,0,0],[d*1.0,.34,-.23],.21,.11,dark,rim);
        b([d*1,.34,-.23],peak,.16,.1,steel,rim);
        j([d*1.78,1.26,-.34],[d*1.06,2.12,-.33],.17,rim,0xf1a5ff);
        for(let k=0;k<9;k++){
          const r=k/8,p=[d*(.25+1.14*r),.12+1.58*r*r,-.16-.23*r];
          const end=[d*(.57+1.9*sin(1.67*r)),-.48-1.72*sin(PI*r)+1.35*r*r,-.35-.39*r];
          const mid=V(p).lerp(V(end),.45).toArray(),w=.16+.155*r;
          b(p,mid,.04,w,steel,r<.61?0x66c699:rim,.48);
          b(mid,end,w,0,r<.51?0x70d6a4:rim,0xe98fff,.48);
          j([p[0],p[1],p[2]+.07],[end[0],end[1]+.12,end[2]+.07],w*.27,rim,r<.66?light:0xf3beff);
        }
      }));
    }
    const mantle=part(torso,'train',[0,x?.14:1.23,-.32],(b,j,arc,tri)=>{
      if(x){
        let p=[0,0,0];
        for(let k=1;k<=18;k++){
          const t=k/18,a=t*PI*1.55,q=[1.35*(cos(a)-cos(2*a)*.4-.6)*.6,-1.62*sin(t*1.98),-1.42*sin(a*.67)-.87*t];
          b(p,q,.2-.11*t,.19-.11*t,dark,steel);j(p,[q[0],q[1]+.26,q[2]-.15],.1,steel,dark);p=q;
        }
      }else{
        for(let k=-6;k<6;k++){
          const edge=(i,t)=>[i/6*(.76+1.51*t*t),-t*(3.18-.24*Math.abs(i)/6+(n?.23:.06)*sin(i*8)),-t*(1.74-.64*i*i/36+.16*cos(i*PI))];
          for(let u=0;u<4;u++){
            const p=edge(k,u/4),q=edge(k+1,u/4),l=edge(k,(u+1)/4),r=edge(k+1,(u+1)/4);
            const c=k%2?dark:(s?0x181c25:0x271737),tail=n?0x5f168f:0x191c23;
            tri(p,q,l,c,c,tail);tri(q,r,l,c,tail,tail);
            if(k===-6||k%3===0)b(p,l,.023,.032,dark,rim,1,4);
            if(k===5)b(q,r,.03,.036,rim,rim,1,4);
            if(u===3&&s)b(l,r,.033,.034,rim,rim,1,4);
          }
        }
      }
    });
    const weapon=x?null:part(torso,'weapon',[-1.05,-.14,.5],(b,j,arc)=>{
      const guard=[-.56,-.27,.19],tip=[-2.84,-1.22,1.12];
      b([.66,.32,-.23],guard,.068,.104,steel,rim);
      if(s){
        j([-.24,-.1,.1],tip,.55,rim,rim,.41,.61);
        j([-.28,-.12,.22],[-2.7,-1.15,1.22],.43,dark,steel,.49,.61);
        j([-.54,-.24,.56],[-2.67,-1.12,1.32],.11,0xffd15a,accent,.65,.66);
        j([-.22,-1,.3],[-.92,.45,.28],.15,rim,light);
        arc(-.56,-.26,.38,.24,PI,0,.16,dark,rim);
        for(const k of both)j([-.64,-.3,.42],[-2.36,-1.0+k*.21,1.23],.038,accent,0xffb034);
        j([-.54,-.24,.46],[-2.67,-1.12,1.2],.11,0xffd15a,accent,.65,.66);
      }else{
        b(guard,[-1.45,-.75,.72],.089,.064,steel,rim);
        arc(-1,.26,.72,1.22,1.86,3.47,.38,0x261537,0x9d49f1);
        for(let k=0;k<8;k++){
          const a=k*PI/4;
          j([-1.45,-.75,.72],[-1.45+.47*cos(a),-.75+.47*sin(a),.77],.07,rim,steel);
        }
        j([-1.6,-1.18,.82],[-1.33,-.35,.82],.23,accent,light);
      }
    });
    // Solve both segments to the grip. The elbow tracks an outward pole, so
    // the free hand can meet the pommel without detaching a wrist.
    const upper=both.map(d=>V([d*.23,-.68,.05]).normalize());
    const lower=both.map(d=>V([-d*.02,-.72,.45]).normalize());
    const reach=new T.Vector3(),pole=new T.Vector3(),bend=new T.Vector3(),q=new T.Quaternion();
    const palms=[new T.Vector3(),new T.Vector3()];
    const A=Math.hypot(.23,.68,.05),B=Math.hypot(.02,.72,.45);
    function solve(k){
      const arm=arms[k],target=palms[k],fore=bracers[k];
      reach.subVectors(target,arm.position);
      const len=Math.min(A+B-.002,Math.max(.23,reach.length()));
      reach.normalize();target.copy(arm.position).addScaledVector(reach,len);
      const h=(A*A-B*B+len*len)/2/len;
      pole.set(k?.62:-.62,-.72,-1);
      pole.addScaledVector(reach,-pole.dot(reach)).normalize();
      bend.copy(reach).multiplyScalar(h).addScaledVector(pole,Math.sqrt(Math.max(0,A*A-h*h)));
      reach.multiplyScalar(len).sub(bend);
      arm.quaternion.setFromUnitVectors(upper[k],bend.normalize());
      q.copy(arm.quaternion).invert();
      fore.quaternion.setFromUnitVectors(lower[k],reach.normalize().applyQuaternion(q));
    }
    const angles=new T.Euler(0,0,0,'YXZ'),pommel=new T.Vector3();
    const tip=n?V([-2.20,.11,.72]):V([-2.84,-1.22,1.12]);
    const bindYaw=Math.atan2(tip.x,tip.z),bindPitch=Math.asin(tip.y/tip.length());
    const inverse=new T.Quaternion().setFromEuler(angles.set(-bindPitch,bindYaw,0)).invert();
    const curve=(a,b,t)=>{const k=Math.min(1,Math.max(0,(t-a)/(b-a)));return k*k*(3-2*k)};
    const lerp=(a,b,u)=>a+(b-a)*u;
    // Local blade yaw, elevation and roll through wind-up, contact and follow-through.
    // Numeric times are seconds, so the blade crosses forward at the melee hit time.
    const cuts=[
      [-1.95,.36,-.35, 0,-.16,-.92, 1.32,-.39,-1.21],
      [1.29,-.31,.91, 0,.02,.67, -1.59,.69,1.18],
      [-.36,1.18,.04, 0,-.2,.12, .35,-.88,.13],
      [-1.8,.1,-1.16, 0,-.06,-1.3, 2.36,.12,-1.68],
      [.16,.85,-.23, -.19,.78,-.16, -.46,.52,-.4]
    ];
    const scratch=new T.Vector3(),grip=new T.Vector3(),oldPose=new T.Quaternion();
    let lastAction=0,blendAge=1;
    const nodes=[torso,head,...arms,...bracers,...wings,crest,mantle];
    if(weapon)nodes.push(weapon);
    const prior=nodes.map(()=>new T.Quaternion());
    const model={root,weapon,tip,torso,arms,bracers,legs,knees,wings,trail:0,animate(t,m,dt){
      const f=m?.phase||0,w=m?.weight||0,turn=m?.turn||0;
      const age=m?.age??1,len=m?.duration||0,u=len?Math.min(1,age/len):1;
      const skill=m?.casting?m.index%4:-1,combo=m?.combo||0;
      const active=u<1,spell=skill>=0,ult=skill===3;
      const meet=spell?(ult?.39:skill===1?.23:.2):.12;
      const ready=meet*(spell?.62:.39),follow=meet+(spell?.17:n?.091:.127);
      const wind=curve(0,ready,age),inCut=curve(ready,meet,age),outCut=curve(meet,follow,age);
      const fall=curve(follow,len,age),power=active?wind*(1-fall):0;
      const load=active?wind*(1-inCut):0,release=active?inCut*(1-fall):0;
      const guard=spell&&(n?skill===2:skill===1||skill===2),slam=ult||(!spell&&combo===2)||s&&skill===0;
      const pattern=guard?4:slam?2:n&&skill===0?3:spell?0:combo;
      const side=pattern===1?-1:1;
      const stride=cos(f)*w,breath=sin(2.38*t),sway=sin(t*1.62);
      const speed=n?1.08:s?.82:1;
      const flurry=n&&skill===1?release:0;
      if(m&&m.action&&lastAction!==m.action){
        lastAction=m.action;blendAge=0;grip.copy(weapon?weapon.position:torso.position);
        for(let i=0;i<nodes.length;i++)prior[i].copy(nodes[i].quaternion);
      }
      root.position.y=x?.36+.14*breath+.36*release:.035+.072*stride*stride;
      root.position.z=(s?.31:n?.49:.19)*release-.13*load;
      const twist=guard?-.21*power:side*(-.52*load+.26*release+outCut*power*.46);
      torso.position.y=2.06+.043*breath-.16*load-.35*flurry+(ult?.18*load:0);
      torso.rotation.set((n?.21:.09)*w+.19*release-.145*load+.24*flurry,
        .11*stride+twist*(x?.54:1),-.095*turn+.082*stride-.096*side*release);
      head.rotation.set(.042*breath-.1*release-.08*w,-torso.rotation.y*.63+.058*sway,.035*sin(t*1.8));
      crest.rotation.z=(s?t*.17:sin(t)*.09)+power*(n?-.35:.32);
      crest.position.y=1.54+.06*sway+.26*power;
      crest.rotation.x=-.15*w-.11*power;
      mantle.rotation.set(.26*w+.062*sin(2*t)+.14*release,.16*sin(t*2)+.13*stride-.34*twist,.07*turn);
      for(let k=0;k<2;k++){
        const d=k?1:-1,p=f+k*PI,step=cos(p),lift=Math.max(0,-sin(p));
        const fold=(x?.24:.67)*lift*lift*w;
        legs[k].rotation.set(-step*w*speed*(x?.23:.51)-.48*fold+(x?.21:0)+d*.21*release,.03*d,-d*(.03+.062*power));
        knees[k].rotation.x=fold+.044+(x?.24+.12*sway:.05*power);
        legs[k].position.y=2+lift*.098*w;
        const palm=palms[k];
        palm.set(d*(1.13+.042*sway),-.083+.045*breath+(x?.15:0),.46+step*w*(k?.55:.29)+.04*sway);
        if(x){
          // Twin rays extend both hands. Cage pulls inward. Refraction passes
          // palm to palm. The ultimate opens the wings above the crown.
          const lead=combo===2||k===combo;
          const use=spell||lead?power:.28*power;
          const split=skill===0?.92:skill===1?.33:skill===2?.68:ult?1.43:.45;
          const high=ult?2.48:skill===1?.64:skill===2?1.24+d*.6*(1-2*outCut):1.18;
          palm.lerp(scratch.set(d*(1.44*load+split*release),lerp(.51,high,inCut),
            .42+release*(ult?.48:1.0)),use);
          const flap=sin(t*3.88+.14*d);
          wings[k].rotation.set(.105*breath-.2*release,d*(.33+.31*flap+.29*load-.68*release),
            d*(.09*sway+.21*w+release*(ult?.62:.27)));
          wings[k].position.y=1+.074*flap+.13*load;
          solve(k);
        }
      }
      if(weapon){
        const keys=cuts[pattern];
        function key(i){return lerp(lerp(keys[i],keys[i+3],inCut),keys[i+6],outCut)}
        const yaw=lerp(bindYaw+.08*sway,key(0)-torso.rotation.y+.11,power);
        const pitch=lerp(bindPitch+.052*breath+.22*w,key(1)+(s&&skill===2?.56:0),power);
        const roll=lerp(.09*stride,key(2),power);
        const y=guard?(skill===2?1.52:.51):slam?lerp(2.31,.82,inCut):.99+.32*load-.18*outCut;
        const x0=guard?(skill===2?-.86:-.19):slam?-.18:side*lerp(-1.23,.14,inCut)+.46*side*outCut;
        palms[0].lerp(scratch.set(x0,y,guard?1:slam?.97:.36+.98*inCut),power);
        solve(0);
        weapon.position.copy(palms[0]);
        weapon.quaternion.setFromEuler(angles.set(-pitch,yaw,roll)).multiply(inverse);
        if(s||slam){
          pommel.set(.58,.26,-.22).applyQuaternion(weapon.quaternion).add(weapon.position);
          palms[1].lerp(pommel,power);
        }else palms[1].lerp(scratch.set(guard?.64:1.33,guard?1.42:.91,guard?1.28:-.49),power);
        solve(1);
      }
      blendAge+=dt;
      const blend=curve(0,spell?.088:.055,blendAge);
      if(blend<1){
        for(let i=0;i<nodes.length;i++){
          oldPose.copy(nodes[i].quaternion);
          nodes[i].quaternion.copy(prior[i]).slerp(oldPose,blend);
        }
        if(weapon)weapon.position.lerp(grip,1-blend);
      }
      model.trail=!guard&&active&&age>=ready*.8&&age<follow+.04?1:0;
    }};
    return model;
  }
  const old=mkHero;
  mkHero=function(ch,team){
    if(!CHN[ch]?.[3])return old(ch,team);
    const w=new T.Group(),mesh=new T.Group(),model=rig(ch);
    mesh.add(model.root);w.add(mesh);
    const ring=new T.Mesh(new T.RingGeometry(1.5,1.85,40),new T.MeshBasicMaterial({color:TEAMC[team],transparent:true,opacity:.75,side:T.DoubleSide}));
    ring.rotation.x=-PI/2;ring.position.y=.06;w.add(ring,shadow(1.7));
    let t=Math.random()*2;
    const H={ch,mesh,rig:model,lift:0,spin:0,rcT:0,castT:0,act:{},go(anim){this.cur=anim},fx:RCFX.make(ch,1),
      mixer:{update(dt){
        t+=dt;
        if(H.imported)H.imported(dt,H.motion);
        else model.animate(t,H.motion,dt);
      }}};
    H.mixer.update(0);w.add(H.fx.g);
    w.userData={inner:mesh,hr:H,body:w};
    if(window.RiftModels)RiftModels.attach(ch,H,model.root);
    return w;
  };
  for(let i=7;i<10;i++){HERO_SC[i]=1;HERO_LIFT[i]=1.4;CH_H[i]=2.5}
})();
