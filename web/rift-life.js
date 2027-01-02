'use strict';

// Small animated wildlife. All geometry and animation records are shared
// across frames. Only submit the schools or plaza in the camera frustum.
const RiftLife=(()=>{
  const {sin,cos,PI,hypot}=Math,TAU=2*PI;
  function school(t){
    const d=dRiv(t);
    const s={t,x:(t+d)/SQ2,z:(t-d)/SQ2};
    s.bound=new THREE.Sphere(new THREE.Vector3(s.x,-3.6,s.z),16);
    return s;
  }
  function mount(own){
    const max=2600,geometry=own(new THREE.BufferGeometry());
    const pos=new THREE.BufferAttribute(new Float32Array(max*3),3).setUsage(THREE.DynamicDrawUsage);
    const tint=new THREE.BufferAttribute(new Uint8Array(max*4),4,true).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',pos);geometry.setAttribute('color',tint);
    const mat=own(new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,transparent:true,depthWrite:false}));
    const batch=new THREE.Mesh(geometry,mat);
    batch.renderOrder=-4;batch.userData.noDrape=1;batch.name='Rift wildlife';batch.frustumCulled=false;world.add(batch);
    const pools=[-130,-86,-45,-17,23,56,92,129].map(school);
    const courts=MAP.nex.map(([x,z],i)=>{
      const pad=basePlat(i);
      return {pad:{x:pad.x,z:pad.z,y:HF(pad.x,pad.z)},core:{x,z,y:HF(x,z)},
        bound:new THREE.Sphere(new THREE.Vector3((pad.x+x)/2,9,(pad.z+z)/2),30)};
    });
    let n=0,X,Y,Z,ux,uz,scale;
    function origin(x,y,z,dx,dz,size){
      const L=hypot(dx,dz)||1;
      X=x;Y=y;Z=z;ux=dx/L;uz=dz/L;scale=size;
    }
    // Local coordinates are forward, lateral and vertical.
    function v(f,l,h,color,alpha=255){
      pos.setXYZ(n,X+(f*ux-l*uz)*scale,Y+h*scale,Z+(f*uz+l*ux)*scale);
      tint.setXYZW(n++,color>>16,(color>>8)&255,color&255,alpha);
    }
    function fish(s,t,j){
      const a=t*.41+s.t+j*.42,along=s.t+7.5*sin(a)+j-1;
      const side=2.8*cos(a)+1.72*(j-1)+.45*sin(a*3+j);
      const d=dRiv(along)+side,x=(along+d)/SQ2,z=(along-d)/SQ2;
      const y=-3.54+sin(a*3)*.05;
      if(HF(x,z)>y-.23)return;
      const speed=7.5*cos(a),cross=-2.8*sin(a)+1.35*cos(a*3+j)+(dRiv(along+.25)-dRiv(along-.25))*2*speed;
      origin(x,y,z,speed+cross,speed-cross,j===1?1.2:.94);
      const tail=sin(t*8.5+a)*.25,back=sin(t*8.5+a+.65)*.092;
      const main=j===0?0xff9738:j===1?0xfef6de:0xffca52;
      const shade=j===1?0x829ca5:0xbe4721,patch=j===1?0xff6029:0xffefb5;
      for(let k=-1;k<=1;k+=2){
        v(.84,0,.01,main);v(.27,.235*k,0,shade);v(.25,0,.18,patch);
        v(.25,0,.18,patch);v(.27,.235*k,0,shade);v(-.27,.156*k+back,0,main);
        v(.25,0,.18,patch);v(-.27,.156*k+back,0,main);v(-.27,back,.12,main);
        v(-.27,back,.12,main);v(-.27,.156*k+back,0,shade);v(-.7,tail,0,patch);
        v(-.61,tail,0,main);v(-1.13,tail*1.47+.29*k,.04,main);v(-.91,tail*1.4,0,shade);
        v(.25,.14*k,0,main);v(-.22,.39*k,-.01,patch);v(-.07,.15*k,0,shade);
        v(.6,.087*k,.071,0x0d2630);v(.45,.14*k,.07,0x0d2630);v(.5,.044*k,.14,0x0d2630);
      }
    }
    function butterfly(b,t,i){
      const a=t*(.54+.034*i)+i*4.67,r=4.1+(i%3)*2.46;
      const x=b.x+r*cos(a)+1.75*sin(a*3),z=b.z+r*sin(a)+1.8*cos(a*2);
      const flap=.55+.79*sin(t*(16+i*.75)+i),c=cos(flap),h=sin(flap);
      const y=b.y+2.55+sin(t*1.85+i)*.6+.48*sin(a*4)+.11*h;
      origin(x,y,z,-r*sin(a)+5.25*cos(3*a),r*cos(a)-3.6*sin(2*a),1.16+(i%3)*.17);
      const edge=0x163149,wing=i%3===0?0x7affeb:i%3===1?0xffb04c:0x8ddfff;
      for(let k=-1;k<=1;k+=2){
        const u=k*c;
        v(.15,0,0,edge);v(.51,.71*u,.71*h,edge);v(-.12,.8*u,.8*h,edge);
        v(.15,0,0,wing);v(-.12,.8*u,.8*h,edge);v(-.27,0,0,edge);
        v(.12,.035*u,.035*h+.015,wing);v(.41,.63*u,.63*h+.015,0xffffff);v(-.12,.7*u,.7*h+.015,wing);
        v(-.13,.05*u,.05*h,edge);v(-.16,.69*u,.69*h,wing);v(-.57,.36*u,.36*h,wing);
        v(-.13,.05*u,.05*h,edge);v(-.57,.36*u,.36*h,wing);v(-.38,.04*u,.04*h,edge);
        v(.26,.53*u,.53*h+.028,0xffffff);v(.14,.67*u,.67*h+.028,0xffffff);v(.07,.54*u,.54*h+.028,0xffffff);
        v(-.37,0,0,edge);v(.21,.068*k,.06,edge);v(.31,0,.03,edge);
      }
    }
    function ember(b,t,i){
      const age=(t*(.15+(i%7)*.013)+i*.61803)%1,phase=i*7.12+age*1.5;
      const r=2.5+i%11,drift=sin(age*7+i)*1.1;
      const x=b.x+r*cos(phase)+drift,z=b.z+r*sin(phase);
      const y=b.y+.55+age*7.3;
      origin(x,y,z,1,0,(.83+.72*sin(i*42)**2)*sin(PI*age));
      // A soft corona fades out over four triangles. The hot fleck has
      // a longer tail near the brazier and shrinks to a point as it rises.
      for(let k=0;k<4;k++){
        const f=k*PI/2;
        v(0,0,0,0xff8612,161);
        v(.56*cos(f),.52*sin(f),-.38*sin(f),0xff3705,0);
        v(-.56*sin(f),.52*cos(f),-.38*cos(f),0xff3705,0);
      }
      const tip=i%2?0xffd36a:0xfff8bd;
      v(.09,0,.2,tip);v(-.14,.05,0,0xff5f15);v(.13,.02,0,tip);
      v(-.14,.05,0,0xff7a24);v(.13,.02,0,0xffd638);v(-.17,.14,-.56,0xd8320d);
    }
    return function draw(time,frustum){
      n=0;
      for(const pool of pools)if(frustum.intersectsSphere(pool.bound))
        for(let j=0;j<3;j++)fish(pool,time,j);
      for(let team=0;team<2;team++){
        const court=courts[team],ally=team===myTeam;
        if(!frustum.intersectsSphere(court.bound))continue;
        for(let i=0;i<(ally?7:45);i++){
          const originAt=i%3===0?court.core:court.pad;
          if(ally)butterfly(originAt,time,i);else ember(originAt,time,i);
        }
      }
      batch.visible=n>0;geometry.setDrawRange(0,n);
      if(n){pos.updateRange.count=n*3;tint.updateRange.count=n*4;pos.needsUpdate=tint.needsUpdate=true}
    };
  }
  return {mount};
})();
