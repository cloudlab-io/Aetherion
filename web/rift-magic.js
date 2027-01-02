'use strict';

// One persistent indexed strip buffer for all the short-lived 3D spell
// ornaments. Telegraphs, targeting, damage and hit times stay with the game.
const RiftMagic=(()=>{
  const {sin,cos,PI}=Math, turn=2*PI;
  const capacity=MOB?16:32, strands=10, segments=16, stride=segments+1;
  const slots=Array.from({length:capacity},()=>({}));
  const geometry=new THREE.BufferGeometry(), count=capacity*strands*stride*2;
  const buffer=(name,n)=>{
    const a=new THREE.BufferAttribute(new Float32Array(n*count),n);
    geometry.setAttribute(name,a.setUsage(THREE.DynamicDrawUsage));return a;
  };
  const position=buffer('position',3), tangent=buffer('axis',4), tint=buffer('tint',4);
  const channels=[position,tangent,tint];
  const indices=new Uint16Array(capacity*strands*segments*6);
  for(let i=0,k=0;i<capacity*strands;i++)for(let j=0;j<segments;j++){
    const p=2*(i*stride+j);
    indices[k++]=p;indices[k++]=p+1;indices[k++]=p+2;
    indices[k++]=p+2;indices[k++]=p+1;indices[k++]=p+3;
  }
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  const material=new THREE.ShaderMaterial({
    transparent:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute vec4 tint,axis;
      varying float across; varying vec4 colorBand;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        vec2 dir=(modelViewMatrix*vec4(axis.xyz,0.)).xy;
        v.xy+=vec2(-dir.y,dir.x)*axis.w/max(.0001,length(dir));
        gl_Position=projectionMatrix*v;
        across=sign(axis.w);colorBand=tint;
      }`,
    fragmentShader:`
      varying float across; varying vec4 colorBand;
      void main(){
        float u=abs(across);
        float glow=(1.-u)*(1.-u);
        float core=1.-smoothstep(0.,.19,u);
        float edge=1.-smoothstep(.01,.065,abs(u-.48));
        vec3 ink=colorBand.rgb*(.98*glow+.25*edge)+mix(colorBand.rgb,vec3(1.),.74)*core;
        gl_FragColor=vec4(ink,colorBand.a);
      }`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;mesh.renderOrder=2;mesh.visible=false;mesh.userData.noDrape=1;
  const palette=[0xff3206,0x16caff,0xffbc12,0x73ff9c,0xffc264,0xff371e,0x9741ff];
  const color=new THREE.Color(),accent=new THREE.Color(),sphere=new THREE.Sphere();
  let active=0,drawn=0;
  function start(kind,x,z,radius,angle,hue,variant){
    if(!SET.fx||!Number.isFinite(x+z+radius+angle)||radius<=0)return;
    // Keep room for new casts even during overlapping area hits.
    if(kind===7&&active>=capacity-4)return;
    let i=active;
    if(i===capacity){
      i=0;
      for(let j=1;j<active;j++)if(slots[j].age>slots[i].age)i=j;
    }else active++;
    const p=slots[i];
    p.kind=kind;p.age=0;p.life=kind===7?.51:.73+variant*.035;
    p.x=x;p.z=z;p.y=Math.max(-3.12,GY(x,z))+.33;
    p.r=radius;p.angle=angle;p.hue=hue;p.variation=variant;
  }
  function cast(e){
    const maykr=e.k==='m2',sk=maykr?null:DEF.sp[e.i];
    if(!maykr&&!sk)return;
    const id=maykr?6:(e.c??ent.h[e.id]?.ch??0);
    const kind=id>=0&&id<7?id:0;
    const big=maykr?e.big:sk.cd>=20;
    const variant=maykr?(big?3:1):e.i%4;
    const angle=Math.atan2(e.dz||0,e.dx||0);
    const hue=maykr?e.c:sk.col;
    start(kind,e.x,e.z,big?4.6:3.35+.2*variant,angle,hue,variant);
    RiftVisuals.particles.emit(e.x,1,e.z,palette[kind],big?20:10,6,.65,.135,1.5,9);
  }
  function impact(x,z,r,c){start(7,x,z,Math.min(6,r),0,c,0)}
  function ribbon(p,k,progress,spread,alpha){
    const id=p.kind, side=k%2?1:-1, pair=k>>1, angle=p.angle;
    const seed=.5+.5*sin(k*9.676+p.variation*4.1),phase=k*turn/strands+angle;
    const scale=p.r*spread, spin=progress*(1.85+p.variation*.26);
    const ca=cos(angle),sa=sin(angle);
    const first=drawn++*stride*2;
    for(let j=0;j<=segments;j++){
      const t=j/segments, arc=sin(PI*t);
      let a=phase,r=t,h=.1,w=.11,dx,dz;
      if(id===0){
        // Hot plumes coil inward as the embers rise.
        a=k*2.4+spin*2.9+angle+(t-1)*3.25;
        r=(1-.54*t)*(.6+seed*.61)+.05*sin(t*16+spin*3);
        h=.08+t*(.59+.92*seed)+progress*.45;
        w=.11+.105*seed;
      }else if(id===1){
        // Tapered blue blades break out from a low ring of frost.
        a+=.19*spin+.15*t*t;
        r=.31+t*(.55+.47*seed);
        h=.09+t*t*(.3+.87*seed)+progress*.32;
        w=.24*(1-.88*t);
      }else if(id===2){
        const flick=Math.floor(progress*13);
        a+=.05*spin+sin(j*23.8+8*k+flick)*arc*.26;
        r=.18+t*(.83+seed*.5);
        h=.04+(1-t)*(.22+seed)+.18*arc*sin(flick+17*j+k);
        w=.062;
      }else if(id===3){
        // Ridges of verdant stone and gold. Each segment rises in sequence.
        a+=(t-.5)*.595;
        r=.84+.16*seed;
        h=.11+.66*(1-Math.abs(2*t-1))*(.31+seed)+.16*sin(spin+k);
        w=.175;
      }else if(id===4){
        // Luminous pointed petals unfolding around the caster.
        a+=spin*.6+side*arc*.26;
        r=.26+.91*sin(PI*t);
        h=.1+t*(.57+seed*.6)+progress*.35;
        w=.092;
      }else if(id===5){
        // The two fans follow the actual firing direction.
        const along=.18+arc*.31-t*(.49+.17*pair);
        const across=side*(.22+t*(1.46-.178*pair));
        h=.14+arc*.47+t*t*(1.16-.21*pair)+progress*.39;
        dx=ca*along-sa*across;dz=sa*along+ca*across;
        w=.176;
      }else if(id===6){
        a=side*(spin*1.74+t*2.56)+pair*1.2566;
        r=.78+.24*seed;
        h=.72+sin(a*1.5+side*spin+pair)*(.28+.37*seed);
        w=.077;
      }else{
        // An outward shock with a different rise on each spoke.
        a+=.24*t+.08*spin;
        r=.22+t*(.5+.48*seed);
        h=.06+arc*(.18+.49*seed)*(1-progress)+.15*t;
        w=.108;
      }
      if(id!==5){dx=cos(a)*r;dz=sin(a)*r}
      const v=first+j*2,x=p.x+dx*scale,y=p.y+h*scale,z=p.z+dz*scale;
      const width=p.r*w*(.009+arc)*(.97-.34*progress);
      const mix=.14+.72*t+.12*seed;
      const red=color.r+(accent.r-color.r)*mix,green=color.g+(accent.g-color.g)*mix,blue=color.b+(accent.b-color.b)*mix;
      const gain=alpha*(.35+.65*arc);
      position.setXYZ(v,x,y,z);position.setXYZ(v+1,x,y,z);
      tint.setXYZW(v,red,green,blue,gain);tint.setXYZW(v+1,red,green,blue,gain);
      // The two neighbours give a continuous normal even at a sharp bend.
      const n=j? v-2 : v;
      const old=j>1?v-4:first;
      if(j){
        const tx=x-position.getX(old),ty=y-position.getY(old),tz=z-position.getZ(old),w0=tangent.getW(n);
        tangent.setXYZW(n,tx,ty,tz,w0);tangent.setXYZW(n+1,tx,ty,tz,-w0);
      }
      tangent.setXYZW(v,x-position.getX(n),y-position.getY(n),z-position.getZ(n),width);
      tangent.setXYZW(v+1,tangent.getX(v),tangent.getY(v),tangent.getZ(v),-width);
    }
  }
  function update(dt,frustum){
    drawn=0;
    for(let i=0;i<active;){
      const p=slots[i];p.age+=dt;
      if(p.age>=p.life||!SET.fx){slots[i]=slots[--active];slots[active]=p;continue}
      i++;
      sphere.center.set(p.x,p.y+2,p.z);sphere.radius=2.1*p.r;
      if(!frustum.intersectsSphere(sphere))continue;
      const u=p.age/p.life,spread=1-.76*(1-u)**4;
      const alpha=(1-u*u)*Math.min(1,u*14)*SET.fx*.009;
      color.set(p.kind===7?p.hue:palette[p.kind]);
      accent.set(p.hue).lerp(color,.19);
      for(let k=0;k<strands;k++)ribbon(p,k,u,spread,alpha);
    }
    mesh.visible=drawn>0;
    geometry.setDrawRange(0,drawn*segments*6);
    if(drawn)for(const a of channels){a.updateRange.count=drawn*stride*2*a.itemSize;a.needsUpdate=true}
  }
  return {mesh,cast,impact,update,capacity,get count(){return active},reset(){active=0;mesh.visible=false}};
})();
