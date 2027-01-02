'use strict';
// Optional local overrides. Only load models used by an active match.
// Instances share geometry and textures, but animate independently.
window.RiftModels=(()=>{
  const cache=new Map(),pending=new Map();
  function load(id,length,chunks){
    const bytes=new Uint8Array(length);
    let pos=0;
    for(const chunk of chunks){
      const text=atob(chunk);
      for(let i=0;i<text.length;i++)bytes[pos++]=text.charCodeAt(i);
    }
    const {resolve,reject}=pending.get(id);
    pending.delete(id);
    try{new THREE.GLTFLoader().parse(bytes.buffer,'',resolve,reject)}catch(err){reject(err)}
  }
  function request(id){
    if(!cache.has(id))cache.set(id,new Promise((resolve,reject)=>{
      pending.set(id,{resolve,reject});
      const script=document.createElement('script');
      script.src='heroes/custom-'+id+'.js';
      script.onload=()=>script.remove();
      script.onerror=()=>{pending.delete(id);script.remove();reject(new Error('Model unavailable'))};
      document.head.appendChild(script);
    }));
    return cache.get(id);
  }
  function cloneRig(root){
    const copy=root.clone(true),links=new Map();
    function link(a,b){links.set(a,b);a.children.forEach((child,i)=>link(child,b.children[i]))}
    link(root,copy);
    for(const [src,dst] of links)if(src.isSkinnedMesh){
      dst.skeleton=src.skeleton.clone();
      dst.skeleton.bones=src.skeleton.bones.map(b=>links.get(b));
      dst.bind(dst.skeleton,src.bindMatrix);
    }
    return copy;
  }
  function attach(ch,H,fallback){
    if(!DEF||!window.RiftSkins?.includes(ch))return;
    request(ch).then(({scene,animations})=>{
      const model=cloneRig(scene),pivot=new THREE.Group();
      model.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(model);
      if(box.isEmpty())return;
      const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
      const scale=Math.min(5.2/size.y,7.3/Math.max(size.x,size.z));
      if(!Number.isFinite(scale)||scale<=0)return;
      model.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));pivot.scale.setScalar(scale);
      pivot.add(model);
      const mixer=new THREE.AnimationMixer(model);
      const clips=re=>animations.filter(a=>a.duration>0&&re.test(a.name)).map(a=>mixer.clipAction(a));
      const idle=clips(/idle|breathe/i)[0],walk=clips(/walk|run|move/i)[0];
      const strikes=clips(/attack|slash|swing|strike|cleave|melee/i),casts=clips(/cast|magic|spell|skill|ultimate/i);
      let previous=null,serial=-1;
      H.imported=(dt,s)=>{
        if(!s)return;
        const moving=s.weight>.16,base=(moving&&walk)||idle;
        const set=s.casting&&casts.length?casts:strikes;
        const slot=s.casting?s.index%4:(s.combo||0);
        const action=s.age<s.duration&&set.length?set[slot%set.length]:null;
        const next=action||base;
        if(next!==previous||(action&&serial!==s.action)){
          if(next!==previous)previous?.fadeOut(.09);
          if(next){
            next.reset();
            if(action){
              // Fit the entire swing, including recovery, inside the combat animation.
              next.setLoop(THREE.LoopOnce,1).setDuration(s.duration);
              next.clampWhenFinished=true;
            }
            next.fadeIn(action ? .052 : .11).play();
          }
          serial=s.action;previous=next;
        }
        if(next===walk&&walk)walk.timeScale=.7+.56*s.weight;
        mixer.update(dt);
        const power=action ? .2 : 1;
        pivot.position.y=(ch===7?.25+.11*Math.sin(s.clock*2):.045*Math.abs(Math.sin(s.phase))*s.weight)+.16*s.spell;
        pivot.position.z=power*(.42*s.attack-.11*s.load);
        pivot.rotation.set(.08*s.weight+power*(.19*s.attack-.09*s.load),
          power*((s.side||1)*(.4*s.load-.72*s.attack)+.28*s.spell),.038*Math.sin(s.phase)*s.weight);
      };
      H.mesh.add(pivot);fallback.visible=false;
    }).catch(err=>console.warn('Keeping the built-in rig',ch,err));
  }
  return {load,attach};
})();
