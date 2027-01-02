// Exercise the actual client joints, clocks and CPU-side effect buffers without WebGL.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),THREE=require('../web/three.min.js');
const env={
  THREE,window:{},CHN:Array.from({length:10},()=>[0,0,0,true]),HERO_SC:[],HERO_LIFT:[],CH_H:[],
  TEAMC:[0x335577,0x772211],mkHero(){},shadow:()=>new THREE.Group(),RCFX:{make:()=>({g:new THREE.Group()})},
  MOB:true,SET:{fx:100},HF:(x,z)=>.08*x+.043*z,GY:()=>0,
  ent:{h:{},m:{},j:{}},bldObjs:{},DEF:{sp:Array.from({length:84},(_,i)=>({cd:i%4===3?60:7}))},
  document:{createElement:()=>({getContext:()=>({save(){},translate(){},beginPath(){},ellipse(){},fill(){},restore(){}})})},
  RiftSound:{attack(){}},myId:7
};
vm.createContext(env);
for(const name of ['motion','champions','attacks','blood']){
  const path='web/rift-'+name+'.js';
  vm.runInContext(fs.readFileSync(path,'utf8'),env,{filename:path});
}
const [motion,attacks,blood]=vm.runInContext('[RiftMotion,RiftAttacks,RiftBlood]',env);
const visible={intersectsSphere:()=>true};
for(const ch of [7,8,9]){
  const g=env.mkHero(ch,0),H=g.userData.hr;
  const e=env.ent.h[ch]={g,ch,id:ch,x:0,z:0,mv:0,fl:0,f:0};
  const rig=H.rig;
  function tick(dt){
    motion.begin(H,e,dt,false);motion.finish(H,e,dt);g.updateMatrixWorld(true);
    g.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
    attacks.update(dt,visible);
  }
  for(let i=0;i<3;i++){
    // A missing target still triggers the pose on a lethal attack.
    attacks.launch({k:'at',c:ch,a:ch,b:1234,x:0,z:0,ps:ch===7?41:0});
    for(let j=0;j<6;j++)tick(.02);
    assert.equal(H.motion.combo,i);
    if(rig.weapon){
      const point=rig.tip.clone().applyMatrix4(rig.weapon.matrixWorld);
      assert(point.z>2.6,'melee contact must reach forward');
      assert(attacks.trails.visible);
      const positions=attacks.trails.geometry.attributes.position;
      const previous=new THREE.Vector3().fromBufferAttribute(positions,3);
      assert(previous.distanceTo(point)>.04,'the ribbon must retain distinct blade positions');
      const grip=new THREE.Vector3(.02,-.72,.45).applyMatrix4(rig.bracers[0].matrixWorld);
      assert(grip.distanceTo(new THREE.Vector3().setFromMatrixPosition(rig.weapon.matrixWorld))<.001);
    }
    for(let j=0;j<33;j++)tick(.02);
    assert(!attacks.trails.visible);
  }
  e.hitReq=.82;tick(.035);assert(H.motion.recoil>0);
  for(let slot=0;slot<4;slot++){
    e.castReq=72+4*(ch-7)+slot;
    for(let j=0;j<75;j++){e.mv=j<36?7:0;tick(1/60)}
    assert.equal(H.motion.recoil,0);
    assert(H.motion.spell<.001);
  }
  e.hidden=true;
}
for(let i=0;i<10;i++){
  const h=env.ent.h[i]||{};env.ent.h[i]=h;
  blood.place(10,9,i,false);blood.place(10,9,i,false);
}
blood.update(.1);assert.equal(blood.count,10);
for(let i=0;i<10;i++)blood.place(i,12,i,true);
for(let i=0;i<140;i++)blood.place(i,15,100+i,false);
blood.update(.1);assert.equal(blood.count,blood.capacity);
const pos=blood.mesh.geometry.attributes.position;
for(let i=0;i<10;i++){
  const center=(blood.capacity-10+i)*85+24;
  assert.equal(pos.getX(center),i);assert.equal(pos.getZ(center),12);
  assert(Math.abs(pos.getY(center)-env.HF(i,12)-.105)<1e-5);
}
blood.update(3);assert.equal(blood.count,10);
blood.update(6);assert(!blood.mesh.visible);
blood.place(0,0,7,true);env.SET.fx=0;blood.update(.1);assert.equal(blood.count,0);
console.log('Passed attack contact, grip alignment, hit reactions, casts, terrain heights, pooling and expiry');
