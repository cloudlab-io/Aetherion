'use strict';
// A single indexed batch holds all ground splashes and their short sprays.
// Ordinary hits recycle one ring of slots. Death marks have a separate reserve.
const RiftBlood=(()=>{
  const T=THREE,small=MOB?28:48,capacity=small+10,grid=6,drops=9;
  const count=(grid+1)**2+drops*4,slots=Array.from({length:capacity},()=>({until:-1}));
  let time=0,minor=0,major=0,live=0,seed=7301;
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  // White coverage masks. Uneven edges, short fingers and detached droplets.
  function atlas(){
    const cv=document.createElement('canvas');cv.width=cv.height=512;
    const g=cv.getContext('2d');
    function blob(x,y,a,b,angle){
      g.beginPath();g.ellipse(x,y,a,b,angle,0,2*Math.PI);g.fill();
    }
    for(let i=0;i<4;i++){
      g.save();g.translate(128+(i%2)*256,128+(i>>1)*256);
      g.fillStyle='#fff';
      blob(0,0,38,29,0);
      for(let j=0;j<25;j++){
        const a=random()*Math.PI*2,r=14+random()*23;
        blob(Math.cos(a)*r,Math.sin(a)*r*.8,9+random()*17,5+random()*12,a);
      }
      for(let j=0;j<14;j++){
        const a=random()*6.283,r=38+random()*23;
        blob(Math.cos(a)*r,Math.sin(a)*r*.85,10+random()*23,1.2+random()*4,a);
      }
      for(let j=0;j<67;j++){
        const a=random()*6.283,r=35+random()*80,b=.88+random()**3*4.6;
        blob(Math.cos(a)*r,Math.sin(a)*r*.9,b*(1+random()),b,a);
      }
      g.restore();
    }
    const tex=new T.CanvasTexture(cv);tex.minFilter=T.LinearMipmapLinearFilter;return tex;
  }
  const geo=new T.BufferGeometry(),idx=[];
  function attr(name,size){
    const a=new T.BufferAttribute(new Float32Array(capacity*count*size),size);
    geo.setAttribute(name,a.setUsage(T.DynamicDrawUsage));return a;
  }
  const position=attr('position',3),sample=attr('maskUV',2),info=attr('info',4),spray=attr('spray',4);
  for(let s=0;s<capacity;s++){
    const base=s*count;
    for(let j=0;j<grid;j++)for(let i=0;i<grid;i++){
      const a=base+j*(grid+1)+i,b=a+grid+1;
      idx.push(a,b,a+1,a+1,b,b+1);
    }
    for(let j=0;j<drops;j++){
      const a=base+(grid+1)**2+j*4;
      idx.push(a,a+1,a+2,a+2,a+1,a+3);
    }
  }
  geo.setIndex(idx);
  const clock={value:0};
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    uniforms:{clock,mask:{value:atlas()}},
    vertexShader:`
      uniform float clock;
      attribute vec4 info,spray;
      attribute vec2 maskUV;
      varying vec2 st;varying vec3 state;
      void main(){
        float age=clock-info.x,life=info.y;
        st=maskUV;
        state=vec3(age,0.,spray.w);
        if(age<0.||age>=life){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p=position;
        if(spray.w>0.){
          float k=age/life;
          p+=spray.xyz*k;
          p.y+=info.z*k*(1.-k);
          vec4 v=modelViewMatrix*vec4(p,1.);
          v.xy+=maskUV*spray.w*vec2(1.,1.4)*(1.-.5*k);
          gl_Position=projectionMatrix*v;
          state.y=1.-smoothstep(.78,1.,k);
        }else{
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          state.y=info.z*(1.-smoothstep(.55,1.,age/life));
        }
      }`,
    fragmentShader:`
      uniform sampler2D mask;
      varying vec2 st;varying vec3 state;
      void main(){
        float a=state.x;
        if(state.z>0.){
          float k=dot(st,st);
          gl_FragColor=vec4(mix(vec3(.95,.05,.045),vec3(.43,.006,.022),k),state.y*(1.-smoothstep(.54,1.,k)));
        }else{
          vec2 part=floor(st*2.)*.5;
          vec2 p=(st-part-.25)/(.35+.65*smoothstep(0.,.18,a));
          if(max(abs(p.x),abs(p.y))>.248)discard;
          float m=texture2D(mask,part+.25+p).a;
          vec3 red=mix(vec3(.29,.006,.024),vec3(.65,.018,.048),.78-.5*smoothstep(.2,1.9,a));
          gl_FragColor=vec4(red,state.y*m);
        }
      }`
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=1;mesh.userData.noDrape=1;
  const height=(x,z)=>Math.max(-3.1,HF(x,z))+.105;
  function place(x,z,id,death,src){
    if(!SET.fx||!Number.isFinite(x+z))return;
    const h=ent.h[id];
    // Split physical/magic hits in a single simulation tick share a splash.
    if(!death&&h){
      if(h.bloodAt!=null&&time>=h.bloodAt&&time-h.bloodAt<.06)return;
      h.bloodAt=time;
    }
    const j=death?small+major++%10:minor++%small,base=j*count;
    const r=death?2.95+random()*.44:1.02+random()*.34;
    const attacker=ent.h[src]||ent.m[src]||ent.j[src]||bldObjs[src];
    const angle=attacker&&attacker.x!=null?Math.atan2(z-attacker.z,x-attacker.x):random()*6.283;
    const forward=Math.cos(angle),side=Math.sin(angle);
    const cx=x+(death?0:forward*.65),cz=z+(death?0:side*.65);
    const water=HF(cx,cz)<-3.15,life=water?.85:death?8.5:2.75;
    const turn=angle+random()-.5,c=Math.cos(turn),s=Math.sin(turn);
    const variant=random()*4|0,u=.5*(variant&1),v=.5*(variant>>1);
    let a=base;
    for(let k=0;k<=grid;k++)for(let l=0;l<=grid;l++,a++){
      const dx=r*(2*l/grid-1),dz=r*(2*k/grid-1)*(death?.88:.71);
      const X=cx+dx*c-dz*s,Z=cz+dx*s+dz*c;
      position.setXYZ(a,X,height(X,Z),Z);
      sample.setXY(a,u+.001+.498*l/grid,v+.001+.498*k/grid);
      info.setXYZW(a,time+.048,life,water?.52:death?.97:.88,0);
    }
    const y=height(x,z)+(death?1.18:1.52);
    for(let k=0;k<drops;k++){
      const a0=angle+(random()-.5)*(death?6.28:2.1),d=r*(.4+.62*random());
      const dx=d*Math.cos(a0),dz=d*Math.sin(a0),dy=height(x+dx,z+dz)-y;
      const size=(.038+.065*random())*(death?1.5:1),t=.16+.14*random(),rise=1.5+random()*3;
      for(let l=0;l<4;l++,a++){
        position.setXYZ(a,x,y,z);sample.setXY(a,l&1?1:-1,l&2?1:-1);
        info.setXYZW(a,time,!death&&k>=4?0:t,rise,0);
        spray.setXYZW(a,dx,dy,dz,size);
      }
    }
    slots[j].until=time+.048+life;
    position.needsUpdate=sample.needsUpdate=info.needsUpdate=spray.needsUpdate=true;
  }
  function reset(){
    for(const p of slots)p.until=-1;
    info.array.fill(0);info.needsUpdate=true;
    mesh.visible=false;live=minor=major=0;
  }
  function update(dt){
    clock.value=time+=dt;
    if(!SET.fx){if(live||minor||major)reset();return}
    live=0;
    for(let i=0;i<capacity;i++)if(slots[i].until>time)live++;
    mesh.visible=live>0;
  }
  return {mesh,place,update,reset,capacity,get count(){return live}};
})();
