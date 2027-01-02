'use strict';

// A single batch of camera-facing strips for weapon swings, projectiles,
// contact flares and shock rings. All coordinates include terrain elevation.
const RiftAttacks=(()=>{
  const capacity=MOB?64:112, segments=10;
  const slots=Array.from({length:capacity},()=>({}));
  const geo=new THREE.InstancedBufferGeometry(),vertices=[],indices=[];
  for(let i=0;i<=segments;i++){
    vertices.push(i/segments,-1,0,i/segments,1,0);
    if(i){const v=i*2;indices.push(v-2,v-1,v,v,v-1,v+1)}
  }
  geo.setIndex(indices);geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  function channel(name){
    const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4*4),4);
    geo.setAttribute(name,a.setUsage(THREE.DynamicDrawUsage));return a;
  }
  const start=channel('fromPos'),end=channel('toPos'),colors=channel('shade'),styles=channel('style');
  const channels=[start,end,colors,styles];
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`
      attribute vec4 fromPos,toPos,shade,style;
      varying vec4 hue; varying vec2 uv0,opt;
      void main(){
        float t=position.x,side=position.y;
        vec4 a=viewMatrix*vec4(fromPos.xyz,1.),b=viewMatrix*vec4(toPos.xyz,1.);
        vec4 v=mix(a,b,t);
        vec2 axis=b.xy-a.xy; float len=length(axis);
        axis=len>.005?axis/len:vec2(1.,0.);
        vec2 up=vec2(-axis.y,axis.x);
        if(style.x>=2.&&style.x<4.){
          v.xy+=vec2(t*2.-1.,side)*fromPos.w;
        }else{
          float bend=toPos.w;
          vec2 tangent=axis*len+up*4.*bend*(1.-2.*t);
          vec2 normal=vec2(-tangent.y,tangent.x)/max(.01,length(tangent));
          v.xy+=up*(4.*t*(1.-t)*bend)+normal*(side*fromPos.w);
        }
        // Lift contact flashes toward the camera without shifting their
        // screen anchor. Keep depth testing so terrain still occludes them.
        if(style.z>0.){
          float scale=max(.5,1.-style.z/max(1.,-v.z));
          v.xyz*=scale;
        }
        hue=shade;uv0=vec2(t,side);opt=style.xy;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec4 hue; varying vec2 uv0,opt;
      void main(){
        float t=uv0.x,y=abs(uv0.y),phase=opt.y;
        vec2 p=vec2(t*2.-1.,uv0.y);
        float core,glow,edge;
        if(opt.x>3.5){
          // Fletching, illuminated shaft and a broad diamond head.
          float tip=max(0.,1.-abs(t-.84)*6.25);
          float vane=max(0.,1.-abs(t-.14)*7.);
          float width=.09+.78*tip+.38*vane;
          core=1.-smoothstep(.03,.105,y);
          glow=1.-smoothstep(width*.77,width+.12,y);
          edge=(1.-smoothstep(.0,.11,abs(y-width*.66)))*tip;
        }else if(opt.x<.5){
          // Pointed forward tip, white heart and elongated tapered wake.
          float d=length(vec2((t-.79)*4.8,y));
          float trail=abs(uv0.y+.12*sin(t*10.-phase*12.)*(1.-t))/(.035+.55*t);
          float wake=smoothstep(.0,.68,t)*(1.-smoothstep(.75,.98,t));
          core=max(1.-smoothstep(.08,.39,d),wake*(1.-smoothstep(.0,.36,trail)));
          glow=max(1.-smoothstep(.15,1.,d),wake*(1.-smoothstep(.25,1.77,trail)));
          edge=smoothstep(.58,.85,t)*(1.-smoothstep(.85,1.,t))*(1.-smoothstep(.0,.44,y));
        }else if(opt.x<1.5){
          float width=max(.005,4.*t*(1.-t));
          float q=y/width;
          core=1.-smoothstep(.025,.25,q);glow=1.-smoothstep(.08,1.,q);
          edge=(1.-smoothstep(.01,.13,abs(q-.48)))*width;
        }else if(opt.x<2.5){
          float d=length(p);
          float rays=min(abs(p.x),abs(p.y));
          edge=(1.-smoothstep(.0,.063,rays))*(1.-smoothstep(.04,.97,d));
          core=1.-smoothstep(.025,.28,d);glow=(1.-smoothstep(.04,.93,d));
        }else{
          float d=length(p*vec2(1.,1.37));
          float ring=abs(d-.82);
          core=1.-smoothstep(.002,.046,ring);
          glow=1.-smoothstep(.0,.17,ring);edge=0.;
        }
        float coverage=clamp(core+glow*.88+edge,0.,1.);
        vec3 c=mix(hue.rgb*(.46+.71*glow),vec3(1.,.99,.9),clamp(core+.5*edge,0.,1.));
        gl_FragColor=vec4(c,hue.a*coverage);
      }`
  });
  const mesh=new THREE.Mesh(geo,mat);
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=3;mesh.userData.noDrape=1;
  let live=0,n=0;
  const palette=[0xff560d,0x24cfff,0xffdb25,0x84f38b,0xffce64,0xff7526,0xb676ff,0x83ffb0,0xb355ff,0xffb331];
  const sphere=new THREE.Sphere();
  // One ribbon batch for all ten heroes. Blade samples stay in world space
  // while the hero moves, with a hard cutoff on turns across a teleport.
  const depth=14,total=10*depth*2;
  const trailGeo=new THREE.BufferGeometry();
  const edge=new THREE.BufferAttribute(new Float32Array(total*3),3).setUsage(THREE.DynamicDrawUsage);
  const trailColor=new THREE.BufferAttribute(new Float32Array(total*4),4).setUsage(THREE.DynamicDrawUsage);
  trailGeo.setAttribute('position',edge);trailGeo.setAttribute('paint',trailColor);
  const trailIndex=[];
  for(let k=0;k<10;k++)for(let j=0;j<depth-1;j++){
    const a=(depth*k+j)*2;
    trailIndex.push(a,a+1,a+2,a+2,a+1,a+3);
  }
  trailGeo.setIndex(trailIndex);
  const trails=new THREE.Mesh(trailGeo,new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec4 paint; varying vec4 shade;
      void main(){shade=paint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec4 shade;
      void main(){
        float r=shade.a;
        gl_FragColor=vec4(shade.rgb*(.45+r)+vec3(.36)*smoothstep(.72,1.,r),r);
      }
    `
  }));
  trails.userData.noDrape=true;trails.visible=false;trails.renderOrder=3;trails.frustumCulled=false;
  const paths=Array.from({length:10},()=>({owner:null,len:0,history:Array.from({length:depth},()=>({
    tip:new THREE.Vector3(),hilt:new THREE.Vector3(),age:0
  }))}));
  const trailHue=new THREE.Color();
  function updateTrails(dt,frustum){
    let row=0;
    for(const id in ent.h){
      const unit=ent.h[id],H=unit.g?.userData.hr,rig=H?.rig;
      if(!rig?.weapon||H.imported||row>=10)continue;
      if(!SET.fx||unit.dead||unit.hidden||!unit.g.visible||H.rc)continue;
      const path=paths[row];
      if(path.owner!==rig){path.owner=rig;path.len=0}
      sphere.center.copy(unit.g.position);sphere.radius=9;
      if(!frustum.intersectsSphere(sphere)){path.len=0;continue}
      const samples=path.history;
      for(let i=0;i<path.len;i++)samples[i].age+=dt;
      while(path.len&&samples[path.len-1].age>.16)path.len--;
      if(rig.trail){
        rig.weapon.updateWorldMatrix(true,false);
        const first=samples[Math.min(path.len,depth-1)];
        for(let j=Math.min(path.len,depth-1);j>0;j--)samples[j]=samples[j-1];
        samples[0]=first;first.age=0;
        first.tip.copy(rig.tip).applyMatrix4(rig.weapon.matrixWorld);
        first.hilt.setFromMatrixPosition(rig.weapon.matrixWorld).lerp(first.tip,.22);
        if(path.len&&first.tip.distanceToSquared(samples[1].tip)>55)path.len=0;
        path.len=Math.min(depth,path.len+1);
      }
      // Empty rows stay assigned so overlapping swings never exchange history.
      const start=row++*depth*2;
      if(path.len<2){
        for(let i=start;i<start+depth*2;i++)trailColor.setW(i,0);
        continue;
      }
      const col=RiftColors[H.ch];
      for(let i=0;i<depth;i++){
        const v=start+2*i,h=samples[Math.min(i,path.len-1)];
        edge.setXYZ(v,h.hilt.x,h.hilt.y,h.hilt.z);
        edge.setXYZ(v+1,h.tip.x,h.tip.y,h.tip.z);
        const power=i>=path.len?0:(1-h.age/.16)**1.48*Math.min(1,SET.fx*.012);
        trailHue.set(col.trail);
        trailColor.setXYZW(v,trailHue.r,trailHue.g,trailHue.b,.015*power);
        trailHue.set(col.light);
        trailColor.setXYZW(v+1,trailHue.r,trailHue.g,trailHue.b,.93*power);
      }
    }
    for(let j=row;j<paths.length;j++)paths[j].len=0;
    let last=row;while(last&&paths[last-1].len<2)last--;
    trails.visible=last>0;trailGeo.setDrawRange(0,last*(depth-1)*6);
    if(last){edge.needsUpdate=true;trailColor.needsUpdate=true}
  }
  function unit(id){return ent.h[id]||ent.m[id]||ent.j[id]||bldObjs[id]}
  function height(u){
    if(!u)return 1.55;
    if(u.kind)return u.kind==='n'?4.6:3.5;
    if(u.type)return (MSZ[u.type]||1)*1.42;
    if(u.kd!=null)return u.kd===2?1.8:1.26;
    return 2.25*(u.sc||1)+(u.fl&256?3:0);
  }
  function ground(x,z){return Math.max(-3.18,GY(x,z))}
  function seen(u){return u&&!u.hidden&&!u.dead&&u.alive!==false&&u.x!=null&&u.z!=null}
  function launch(e){
    const tower=e.k==='tat',a=unit(e.a),b=unit(e.b);
    // A victim killed in this snapshot may already be gone. Keep the attack pose.
    if(!tower&&e.c>=0&&seen(a))a.basicReq=true;
    if(!tower&&(!seen(b)||a?.hidden))return;
    const x=seen(a)?a.x:e.x,z=seen(a)?a.z:e.z;
    const tx=seen(b)?b.x:e.tx,tz=seen(b)?b.z:e.tz;
    if(!Number.isFinite(x+z+tx+tz))return;
    const monster=e.c===-9,creep=!tower&&!monster&&e.c<0;
    if(monster&&seen(a))a.lunge=.44;
    const ranged=tower||e.ps>0;
    const priority=tower||e.a===myId||e.b===myId?3:creep?1:2;
    let i=live;
    if(live===capacity){
      i=0;
      for(let j=1;j<live;j++){
        if(slots[j].priority<slots[i].priority||
          (slots[j].priority===slots[i].priority&&slots[j].age>slots[i].age))i=j;
      }
      if(priority<slots[i].priority)return;
    }else live++;
    const s=slots[i],dist=Math.hypot(tx-x,tz-z);
    s.ch=e.c;s.priority=priority;s.id=e.b;s.src=e.a;s.age=0;
    s.tower=tower;s.creep=creep;s.monster=monster;s.ranged=ranged;s.crit=!!e.cr;s.arrow=!!e.ar;
    s.big=monster&&(a?.type==='dragon'||a?.type==='drovalt');
    s.stage=tower?Math.min(3,e.s||1):0;
    s.x=x;s.z=z;s.tx=tx;s.tz=tz;
    s.y=ground(x,z)+(tower?(a?.lane==='nex'?7.6:11.2):height(a));
    s.ty=ground(tx,tz)+height(b);
    s.px=x;s.py=s.y;s.pz=z;s.done=false;
    // Mirror server attack delays. Only the aim follows the moving target.
    const d=tower?Math.hypot(e.tx-e.x,e.tz-e.z):Math.hypot((b.tx??tx)-e.x,(b.tz??tz)-e.z);
    s.flight=ranged?Math.max(.035,(Number.isFinite(d)?d:dist)/(tower?40:e.ps)):monster?.25:creep?.2:.12;
    s.life=tower?.265:s.crit||s.big?.23:creep?.14:.18;
    s.width=(tower?.9+.08*s.stage:creep?(e.c===-3?.7:.46):s.big?1.16:monster?.72:.81)*(s.crit?1.23:1);
    const team=tower?e.tm:a?.team;
    s.tint=RiftColors[e.c]?.trail??(e.cr?0xffbb37:tower?(team===myTeam?0x39caff:0xff491a):monster?(s.big?MCOL[a.type]:0xff9951):
      creep?(team===myTeam?0x54dfff:0xff6756):palette[e.c]||0xffd981);
    s.blade=!ranged&&!!a?.g?.userData.hr?.rig?.weapon&&!a.g.userData.hr.imported;
    if(e.c===7)s.y+=.74;
    s.direction=(e.a&1)?1:-1;
    RiftSound.attack(s,false);
  }
  function strip(s,x,y,z,tx,ty,tz,w,bend,mode,opacity,phase,lift=0){
    start.setXYZW(n,x,y,z,w);end.setXYZW(n,tx,ty,tz,bend);
    colors.setXYZW(n,(s.tint>>16)/255,((s.tint>>8)&255)/255,(s.tint&255)/255,opacity);
    styles.setXYZW(n++,mode,phase,lift,0);
  }
  function flash(s,x,y,z,r,alpha,mode=2,lift=0){
    strip(s,x,y,z,x,y,z,r,0,mode,alpha,0,lift);
  }
  function drawFlight(s,p,fade=1){
    const dx=s.tx-s.x,dz=s.tz-s.z,L=Math.hypot(dx,dz)||1;
    if(s.ranged){
      const h=s.tower?.36:s.arrow?.48:.24;
      const x=s.px,y=s.py+4*h*p*(1-p),z=s.pz;
      const tx=x-s.x,ty=y-s.y,tz=z-s.z;
      const length=Math.hypot(tx,ty,tz)||.001;
      const f=Math.min(1,(s.tower?6.2:s.arrow?5:s.creep?2.8:4.35)/length);
      strip(s,x-tx*f,y-ty*f,z-tz*f,x+tx*f*.22,y+ty*f*.22,z+tz*f*.22,s.width,0,s.arrow?4:0,fade,p);
      if(s.ch===7){
        s.tint=RiftColors[7].light;
        strip(s,x-tx*f,y-ty*f,z-tz*f,x,y,z,.27,.48,1,.85*fade,p);
        s.tint=RiftColors[7].trail;
      }
      if(!s.creep&&!s.done)flash(s,x,y,z,s.width*1.47,s.arrow?.51:.84);
      if(!s.done&&s.age<.135)flash(s,s.x,s.y,s.z,s.width*(1.55+7*s.age),1-s.age/.135);
    }else{
      // Sweep across the attacker's facing direction, with three separate
      // claw tracks for jungle monsters and a broader stroke for champions.
      const side=s.direction,w=Math.min(3.7,L*.57+.6),fan=side*(p-.63)*1.42;
      const nx=dx/L,nz=dz/L,reach=L*(.36+.61*p);
      const x=s.x+nx*reach-nz*fan,z=s.z+nz*reach+nx*fan;
      const y=s.y+(s.ty-s.y)*p+.32;
      const count=s.monster?3:s.creep?1:2;
      for(let j=0;j<count;j++){
        const offset=(j-(count-1)/2)*.45;
        strip(s,x+nz*w-nx*offset,y+.6+offset,z-nx*w-nz*offset,
          x-nz*w-nx*offset,y-.35+offset,z+nx*w-nz*offset,
          s.width*(j?.48:.85),side*w*.52,1,(j?.75:1)*Math.min(1,p*5),p);
      }
    }
  }
  function update(dt,frustum){
    updateTrails(dt,frustum);
    n=0;
    for(let i=0;i<live;){
      const s=slots[i],old=s.age;
      s.age+=dt;
      if(s.age>=s.flight+s.life){slots[i]=slots[--live];slots[live]=s;continue}
      i++;
      if(!s.done){
        const b=unit(s.id);
        if(seen(b)){s.tx=b.x;s.tz=b.z;s.ty=ground(b.x,b.z)+height(b)}
        const k=Math.min(1,dt/Math.max(.0001,s.flight-old));
        s.px+=(s.tx-s.px)*k;s.py+=(s.ty-s.py)*k;s.pz+=(s.tz-s.pz)*k;
        if(s.tower&&bldObjs[s.src]?.alive===false){s.age=Infinity;continue}
        if(s.age>=s.flight){
          s.done=true;RiftSound.attack(s,true);
          if(SET.fx){
            sphere.center.set(s.tx,s.ty,s.tz);sphere.radius=5;
            if(frustum.intersectsSphere(sphere)){
              RiftVisuals.particles.emit(s.tx,s.ty-ground(s.tx,s.tz),s.tz,s.tint,
                s.tower?5+s.stage:s.crit?7:s.creep?2:4,s.tower?11:8,.29,.14,1,20);
            }
          }
        }
      }
      if(!SET.fx)continue;
      sphere.center.set(s.ranged?s.px:s.tx,s.ranged?s.py:s.ty,s.ranged?s.pz:s.tz);
      sphere.radius=9;
      if(!frustum.intersectsSphere(sphere))continue;
      if(!s.done){if(!s.blade)drawFlight(s,s.age/s.flight)}
      else{
        const p=(s.age-s.flight)/s.life,r=s.width;
        const lift=s.big?2.9:1.84;
        if(s.ranged&&p<.38)drawFlight(s,1,1-p/.38);
        flash(s,s.tx,s.ty,s.tz,r*(2.05+.74*p),(1-p)*(1-p),2,lift);
        if(s.tower||s.crit||s.big)flash(s,s.tx,s.ty-.12,s.tz,r*(.84+2.02*p),.88*(1-p),3,lift);
      }
    }
    mesh.visible=n>0;geo.instanceCount=n;
    if(n)for(const a of channels){a.updateRange.count=n*4;a.needsUpdate=true}
  }
  return {mesh,trails,launch,update,capacity,get count(){return live},reset(){for(const path of paths){path.len=0;path.owner=null}trails.visible=false;live=0;n=0;geo.instanceCount=0;mesh.visible=false}};
})();
