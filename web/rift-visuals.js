'use strict';

// Render-only resources for the arena. Coordinates and cover indices always come
// from the match. The same renderer serves both the worker and online matches.
const RiftVisuals = (() => {
  const TAU = 2 * Math.PI;
  const owned = new Set();
  function own(resource) { owned.add(resource); return resource; }
  const frustum = new THREE.Frustum(), projection = new THREE.Matrix4();
  const matrix = new THREE.Matrix4(), sphere = new THREE.Sphere(), color = new THREE.Color();
  const batches = [], hidden = [];
  let tickLandscape = null;

  // r128 doesn't cull instanced meshes. Give each scenery batch one reusable
  // draw buffer. Never reorder the source matrices used by destructible trees.
  function prepareBatch(src) {
    const capacity = src.instanceMatrix.count;
    if (!capacity || !src.geometry.attributes.position) return;
    if (!src.geometry.boundingSphere) src.geometry.computeBoundingSphere();
    const dst = own(new THREE.InstancedMesh(src.geometry, src.material, capacity));
    dst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (src.instanceColor) {
      dst.setColorAt(0, color);
      dst.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    dst.onBeforeRender = src.onBeforeRender;
    dst.renderOrder = src.renderOrder;
    dst.frustumCulled = false;
    dst.matrixAutoUpdate = false;
    dst.userData.noDrape = 1;
    src.layers.set(31);
    src.add(dst);
    batches.push({src, dst, bounds: new Float32Array(capacity * 4),
      visible: new Int32Array(capacity), version: -1, tint: -1});
  }

  function submit(batch) {
    const {src, dst, bounds, visible} = batch;
    if (!src.visible || !src.parent) return;
    const colors = src.instanceColor;
    const moved = src.instanceMatrix.version !== batch.version;
    let dirty = moved || (colors && batch.tint !== colors.version);
    if (moved) {
      batch.version = src.instanceMatrix.version;
      for (let i = 0; i < src.instanceMatrix.count; ++i) {
        src.getMatrixAt(i, matrix);
        sphere.copy(src.geometry.boundingSphere).applyMatrix4(matrix);
        const j = i * 4;
        sphere.center.toArray(bounds, j);
        bounds[j+3] = sphere.radius + 1.2; // shader wind and bobbing
      }
    }
    if (colors) batch.tint = colors.version;
    let n = 0;
    for (let i = 0; i < src.count; ++i) {
      const j = i * 4;
      sphere.center.fromArray(bounds, j);
      sphere.radius = bounds[j+3];
      if (!frustum.intersectsSphere(sphere)) continue;
      if (dirty || n >= dst.count || visible[n] !== i) {
        dirty = true;
        visible[n] = i;
        src.getMatrixAt(i, matrix);
        dst.setMatrixAt(n, matrix);
        if (colors) { src.getColorAt(i, color); dst.setColorAt(n, color); }
      }
      n++;
    }
    dst.visible = n > 0;
    dst.count = n;
    if (dirty && n) {
      dst.instanceMatrix.updateRange.count = n * 16;
      dst.instanceMatrix.needsUpdate = true;
      if (colors) {
        dst.instanceColor.updateRange.count = n * 3;
        dst.instanceColor.needsUpdate = true;
      }
    }
  }

  // Tile indices share the original vertex buffers, including edge normals.
  function terrainTiles(geo, mat, N) {
    const group = new THREE.Group(), stride = (N-1)/10;
    group.userData.t2 = 1;
    own(mat);
    for (let row = 0; row < N-1; row += stride) {
      for (let col = 0; col < N-1; col += stride) {
        const tile = own(new THREE.BufferGeometry()), ids = [];
        for (const key in geo.attributes) tile.setAttribute(key, geo.attributes[key]);
        for (let z = row; z < row+stride; ++z) {
          const start = (z*(N-1)+col)*6;
          for (let i = start; i < start+stride*6; ++i) ids.push(geo.index.array[i]);
        }
        tile.setIndex(ids);
        // computeBoundingSphere would include all the shared vertices.
        const box = new THREE.Box3(), p = new THREE.Vector3();
        for (let i = row; i <= row+stride; i++)
          for (let j = col; j <= col+stride; j++)
            box.expandByPoint(p.fromBufferAttribute(geo.attributes.position, i*N+j));
        tile.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        group.add(new THREE.Mesh(tile, mat));
      }
    }
    return group;
  }

  function draw(dt, time) {
    cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (let i = 0; i < batches.length; ++i) submit(batches[i]);
    if (tickLandscape) tickLandscape(time);
    particles.update(dt);
    marks.update(dt);
    RiftMagic.update(dt,frustum);
    // Skinned models have no accurate built-in bounds in this Three version.
    // Hide only during submission, leaving simulation, animations and UI intact.
    for (const kind of unitKinds) {
      const list = ent[kind];
      for (const id in list) {
        const obj = list[id].g;
        if (!obj || !obj.visible) continue;
        sphere.center.copy(obj.position);
        sphere.center.y += 3;
        sphere.radius = kind === 'm' ? 8 : kind === 'j' ? 20 : 15;
        if (!frustum.intersectsSphere(sphere)) { obj.visible = false; hidden.push(obj); }
      }
    }
    try { R.render(scene, cam); }
    finally {
      for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      hidden.length = 0;
    }
  }
  const unitKinds = ['h','j','m'];

  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c.getContext('2d');
  }
  function circle(ctx, radius, width, style, start=0, end=TAU) {
    ctx.beginPath(); ctx.arc(0,0,radius,start,end);
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
  }
  function polygon(ctx, points, style) {
    ctx.beginPath();
    for (let i=0; i<points.length; i+=2) ctx.lineTo(points[i],points[i+1]);
    ctx.closePath(); ctx.fillStyle=style; ctx.fill();
  }
  function halo(ctx, x, z, r, tint) {
    const gr = ctx.createRadialGradient(x,z,0,x,z,r);
    gr.addColorStop(0,tint); gr.addColorStop(1,tint.slice(0,7)+'00');
    ctx.fillStyle=gr; ctx.fillRect(x-r,z-r,r*2,r*2);
  }

  // One instanced billboard draw for common bursts, trails, and impact flashes.
  // Slots form a dense live prefix. Swap expired slots to the end for reuse.
  const particles = (() => {
    const capacity = MOB ? 480 : 960;
    const slots = Array.from({length: capacity}, () => ({}));
    const geo = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(2,2);
    geo.setIndex(plane.index); geo.setAttribute('position',plane.attributes.position);
    function channel(key) {
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(4*capacity),4);
      geo.setAttribute(key,attr.setUsage(THREE.DynamicDrawUsage)); return attr;
    }
    const pos=channel('origin'), tint=channel('tint'), velocity=channel('motion');
    const mat = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
      vertexShader:`
        attribute vec4 origin,tint,motion;
        varying vec4 shade; varying vec2 v; varying float flare;
        void main(){
          vec4 p=modelViewMatrix*vec4(origin.xyz,1.);
          vec2 dir=(viewMatrix*vec4(motion.xyz,0.)).xy;
          float speed=length(dir);
          vec2 axis=speed>.01?dir/speed:vec2(1.,0.);
          float stretch=1.+min(3.8,speed*.15);
          p.xy+=origin.w*(axis*position.x*stretch+vec2(-axis.y,axis.x)*position.y);
          v=position.xy; shade=tint; flare=motion.w;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec4 shade; varying vec2 v; varying float flare;
        void main(){
          float d=dot(v,v), a=max(0.,1.-d);
          float core=1.-smoothstep(.0,.13,d);
          float star=flare*(1.-smoothstep(.0,.028,min(abs(v.x),abs(v.y))))*a*a;
          vec3 col=shade.rgb*(a*a*a*.64+star)+mix(shade.rgb,vec3(1.),.78)*core;
          gl_FragColor=vec4(col,shade.a);
        }`
    });
    const mesh = new THREE.Mesh(geo,mat);
    mesh.frustumCulled=false; mesh.renderOrder=3; mesh.visible=false;
    let count=0;
    function emit(x,y,z,c,n,speed,life,size,up,gravity,flash=false) {
      if (!SET.fx || !Number.isFinite(x+y+z) || life<=0) return;
      const intensity=SET.fx*.01;
      const limit = Math.floor(capacity*(SET.quality==='low'?.58:1));
      const amount = flash ? 1 : Math.min(limit-12-count,
        Math.round(n*intensity*window.QF+Math.random()-.5));
      if (amount<=0 || count>=limit) return;
      color.set(c);
      const base = Math.max(-3.18,GY(x,z))+y;
      for (let i=0;i<amount;i++) {
        const p=slots[count++], a=Math.random()*TAU;
        const s=speed*(.28+.75*Math.random());
        p.x=x; p.y=base; p.z=z; p.t=0; p.life=life*(flash?1:.72+Math.random()*.45);
        p.vx=s*Math.cos(a); p.vz=s*Math.sin(a); p.vy=speed*(.1+Math.random()*.92)*up;
        p.g=gravity==null?2*p.vy/p.life:gravity;
        p.r=color.r; p.b=color.b; p.gn=color.g;
        p.flash=flash; p.alpha=flash?intensity:.92;
        p.size=flash?size:Math.min(.88,size*(.95+Math.random()*1.7));
      }
    }
    function update(dt) {
      for (let i=0;i<count;) {
        const p=slots[i];
        p.t+=dt;
        if (p.t>=p.life) { slots[i]=slots[--count]; slots[count]=p; continue; }
        const t=p.t, k=t/p.life;
        pos.setXYZW(i,p.x+t*p.vx,p.y+t*(p.vy-.5*t*p.g),p.z+t*p.vz,
          p.size*(p.flash?.6+.6*k:1-.65*k));
        tint.setXYZW(i,p.r,p.gn,p.b,p.alpha*(1-k)*(p.flash?1-k:1));
        velocity.setXYZW(i,p.vx,p.vy-p.g*t,p.vz,p.flash?1:0);
        i++;
      }
      mesh.visible=count>0; geo.instanceCount=count;
      if (!count) return;
      for (const attr of channels) { attr.updateRange.count=count*4; attr.needsUpdate=true; }
    }
    const channels=[pos,tint,velocity];
    return {mesh, emit, update, reset(){count=0;update(0)}, get count(){return count},capacity};
  })();

  // Each role gets a distinct edge motif. All casts reuse the same four masks.
  function sealTexture(mode) {
    const g=canvas(256); g.translate(128,128);
    const white='#ffffff';
    halo(g,0,0,125,'#ffffff50');
    circle(g,113,13,'#ffffff32'); circle(g,114,2.5,white);
    circle(g,80,1.6,'#ffffffbc');
    const n=[8,6,4,12][mode],step=TAU/n;
    for(let i=0;i<n;i++){
      g.rotate(step);
      circle(g,102,4,white,.069,step-.069);
      circle(g,91,2,white,.12,step-.12);
      if(mode===0) polygon(g,[0,-125,8,-99,0,-64,-6,-99],white);
      if(mode===1) {
        polygon(g,[0,-123,9,-100,0,-34,-9,-100],white);
        polygon(g,[0,-58,24,-80,0,-44,-24,-80],white);
      }
      if(mode===2) {
        g.beginPath();g.moveTo(0,-110);g.bezierCurveTo(46,-88,22,-56,0,-39);
        g.bezierCurveTo(-22,-56,-46,-88,0,-110);g.lineWidth=4;g.stroke();
      }
      if(mode===3) polygon(g,[-9,-119,2,-104,14,-119,3,-82],white);
      polygon(g,[-3,-94,0,-108,3,-94,0,-87],'#ffffff');
    }
    return new THREE.CanvasTexture(g.canvas);
  }

  // Pooled, terrain-conforming decals. Vertex heights are sampled just once
  // per stamp. Rotation and propagation happen in UV space in the shader.
  const marks = (() => {
    const masks=[0,1,2,3].map(sealTexture), slots=[];
    for(let i=0;i<(MOB?12:24);i++){
      const geo=new THREE.PlaneGeometry(2,2,14,14);
      geo.rotateX(-Math.PI/2);
      geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
      const u={mask:{value:masks[0]},hue:{value:new THREE.Color()},progress:{value:0},impact:{value:0}};
      const mat=new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
        blending:THREE.AdditiveBlending, polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
        vertexShader:`varying vec2 v; void main(){v=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`
          uniform sampler2D mask; uniform vec3 hue; uniform float progress,impact;
          varying vec2 v;
          void main(){
            float k=progress,s=1.-k, r=length(v),a=s*s*(.46-impact*.36);
            vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*v;
            float edge=abs(r-(.99-.92*s*s));
            float wave=(1.-smoothstep(.008,.086,edge))*s;
            float glyph=texture2D(mask,.5+.5*q/(1.-.27*s*s)).a;
            vec3 c=hue*glyph*(1.-.65*impact)+mix(hue,vec3(1.),.52)*wave;
            gl_FragColor=vec4(c,1.-smoothstep(.22,1.,k));
          }`});
      const mesh=new THREE.Mesh(geo,mat);
      mesh.visible=false;mesh.renderOrder=1;
      slots.push({mesh,u});
    }
    function place(x,z,r,c,mode,impact) {
      if(!SET.fx || !Number.isFinite(x+z+r) || r<=0) return;
      const p=slots.find(free);
      if(!p)return;
      const {mesh,u}=p, pos=mesh.geometry.attributes.position;
      mesh.position.set(x,0,z); mesh.scale.set(r,1,r);
      for(let i=0;i<pos.count;i++){
        const y=HF(x+pos.getX(i)*r,z+pos.getZ(i)*r);
        pos.setY(i,Math.max(-3.15,y)+.24);
      }
      pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();
      p.t=0;p.life=impact?.54:.64;mesh.visible=true;
      u.hue.value.set(c).multiplyScalar(SET.fx*.01);u.mask.value=masks[mode];
      u.progress.value=0;u.impact.value=impact?1:0;
    }
    function free(p){return !p.mesh.visible}
    function update(dt){
      for (let i=0;i<slots.length;i++){
        const p=slots[i];if (!p.mesh.visible) continue;
        p.t+=dt;p.u.progress.value=p.t/p.life;
        if(p.t>=p.life)p.mesh.visible=false;
      }
    }
    return {slots,place,update,rune:masks[0]};
  })();

  // The travelling head and curling wake share a single transparent quad.
  // Project the velocity into camera space to support either side and low pitch.
  const shots=[];
  function comet(sp,hue,size=1) {
    if(!shots[sp]){
      const shape=new THREE.PlaneGeometry(1,1);
      shape.boundingSphere=new THREE.Sphere(new THREE.Vector3(),10*size);
      const material=new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{clock:LILYT,radius:{value:size},water:{value:sp===2?1:0},custom:{value:sp===0||sp===2?0:1},
          tone:{value:new THREE.Color(hue??0xffffff)}},
        vertexShader:`
          varying vec2 v; uniform float radius;
          void main(){
            vec4 center=modelViewMatrix[3];
            vec2 d=modelViewMatrix[0].xy;
            float len=length(d);
            vec2 axis=len>.001?d/len:vec2(1.,0.);
            v=vec2(uv.x*12.-9.,(uv.y-.5)*6.);
            center.xy+=radius*(max(.61,len)*axis*v.x+vec2(-axis.y,axis.x)*v.y);
            gl_Position=projectionMatrix*center;
          }`,
        fragmentShader:`
          varying vec2 v;uniform float clock,water,custom;uniform vec3 tone;
          void main(){
            float t=clock*mix(13.,7.,water),x=v.x;
            float f=clamp(-x/8.7,0.,1.),w=1.-f;
            float y=v.y+f*(.5*sin(x*1.3+t)+.22*sin(x*3.+t*1.3));
            float bend=sin(x*2.4+t*1.4+v.y*3.)*.16;
            float edge=abs(y+bend*(.32+f)) / (.12+.91*w);
            float tail=w*(1.-smoothstep(-.5,.6,x));
            float plasma=(1.-smoothstep(.08,1.38,edge))*tail;
            float line=abs(y-.77*sin(x*1.37+t)*(.4+w*.6));
            float curl=(1.-smoothstep(.01,.19,line))*tail;
            float d=length(v);
            float rim=abs(d-1.04+.09*sin(v.y*4.+t)*sin(x*3.-t));
            float corona=1.-smoothstep(.03,.22,rim);
            float ball=1.-smoothstep(.68,1.3,d);
            float core=1.-smoothstep(.04,.78,length(v-vec2(.18,.08)));
            float halo=max(0.,1.-d/2.95);
            vec3 outer=mix(vec3(1.,.15,.015),vec3(.035,.37,1.),water);
            vec3 inner=mix(vec3(1.,.75,.055),vec3(.08,1.,1.),water);
            outer=mix(outer,tone*tone*.87,custom);
            inner=mix(inner,mix(tone,vec3(1.),.32),custom);
            float heat=plasma+.67*ball+.39*corona+.44*curl;
            vec3 c=mix(outer,inner,min(1.,heat));
            c=mix(c,vec3(1.,.99,.92),min(1.,core*1.4+plasma*plasma*.6+curl*.48+corona*.5));
            float a=ball+.58*corona+halo*halo+plasma*1.12+curl*.94;
            gl_FragColor=vec4(c,min(1.,a));
          }`
      });
      shots[sp]={shape,material};
    }
    const shot=new THREE.Mesh(shots[sp].shape,shots[sp].material);
    shot.userData.comet=1;shot.renderOrder=2;
    return shot;
  }

  function cast(x,z,c,spell=0) {
    const style = spell>=24?3:spell>=12||spell===6?2:spell===2||spell===5?1:0;
    marks.place(x,z,3.4,c,style,false);
    particles.emit(x,1.3,z,c,1,0,.27,3,0,0,true);
  }
  function impact(x,y,z,c,r) {
    RiftMagic.impact(x,z,r,c);
    marks.place(x,z,Math.min(r,8),c,3,true);
    particles.emit(x,y,z,c,1,0,.32,Math.min(7,r*1.12),0,0,true);
    particles.emit(x,y,z,c,Math.min(36,12+r*3),Math.min(24,r*3.4),.55,.265,.78,22);
  }

  // One atlas for chipped paving, moss, ash, shadows and ground lighting.
  // Coordinates are world x/z. Bake once; no extra passes or shadow maps.
  function groundAtlas(torches) {
    const size=MOB?1024:2048, g=canvas(size), random=lbRnd(86455);
    g.translate(size/2,size/2);g.scale(size/320,size/320);
    const stone=['#817a67','#786f60','#958b71','#70675a','#887f6e'];
    const slate=['#74686a','#605763','#867467','#74625e','#665964'];
    for(const lane of Object.values(MAP.lanes)){
      for(let i=1;i<lane.length;i++){
        const [x,z]=lane[i-1], dx=lane[i][0]-x,dz=lane[i][1]-z;
        const len=Math.hypot(dx,dz);
        g.save();g.translate(x,z);g.rotate(Math.atan2(dz,dx));
        for(let row=-3;row<=3;row++){
          const border=Math.abs(row)===3;
          for(let t=random();t<len;){
            const w=border?2.4+random():1.5+random()*2.1, h=border?.68:1.5+random()*.53;
            const s=t+w*.5,v=row*2.14+(random()-.5)*.42;
            t+=w+.08;
            const px=x+(s*dx-v*dz)/len,pz=z+(s*dz+v*dx)/len;
            const wear=fbm(px*.15,pz*.15,9);
            if(HF(px,pz)<-.45 || random()>(border?.85:.14+wear*.98))continue;
            g.save();g.translate(s,v);g.rotate((random()-.5)*.22);
            g.scale(w/2,h/2);
            const shape=[-.98,-.55,-.74,-1,.65,-.94,1,-.55,.94,.71,.66,.93,-.7,1,-.96,.54];
            g.globalAlpha=border?.78:.36+random()*.37;
            polygon(g,shape,'#171724');g.translate(-.04,-.17);
            polygon(g,shape,(px>pz?slate:stone)[Math.floor(random()*5)]);
            polygon(g,[-.98,-.55,-.74,-1,.65,-.94,.75,-.8,-.63,-.81,-.88,-.42,-.96,.54],'#fff0c255');
            if(random()<.25)polygon(g,[.3,.96,.15,.29,.4,.5,.14,-.27,.51,.58,.24,.43,.39,.98],'#221e2e9a');
            g.restore();
          }
        }
        g.restore();
      }
    }
    for(let i=0;i<1050;i++){
      const x=random()*302-151,z=random()*302-151;
      if(laneDist(x,z)<8.2)continue;
      const dark=biomeAt(x,z)>0;
      halo(g,x,z,random()*5+2,dark?(i%2?'#b03f1852':'#26173268'):(i%2?'#acbd3e45':'#07263362'));
      if(!dark || i%4!==1)continue;
      g.save();g.translate(x,z);g.rotate(random()*TAU);
      g.beginPath();g.moveTo(0,0);
      for(let j=1;j<=5;j++)g.lineTo(j*.84,random()*1.42-.71);
      g.strokeStyle='#211524a8';g.lineWidth=.44;g.stroke();
      g.strokeStyle='#fa613dcb';g.lineWidth=.14;g.stroke();g.restore();
    }
    RiftLand.paint(g,random,halo,circle,polygon,torches);
    for(const [x,z,r] of MAP.rocks){
      halo(g,x+.65*r,z-.55*r,r*2.4,'#0a101cce');
      halo(g,x,z,r*1.55,'#070c18cf');
    }
    for(const c of MAP.camps)halo(g,c[1],c[2],8,'#49232667');
    for(const id in bldObjs){
      const b=bldObjs[id];
      halo(g,b.x,b.z,5,'#161429a0');
      halo(g,b.x+2,b.z-2.5,5,'#10132a93');
      halo(g,b.x,b.z,3.4,b.team?'#ff5722a0':'#47cbff96');
    }
    // The high cover can fall and regrow. Shade only the permanent scenery.
    for(const o of world.children){
      if(!o.isInstancedMesh || o.userData.cover || o.userData.rock || o.userData.lily)continue;
      const geom=o.geometry;
      if(!geom.boundingBox)geom.computeBoundingBox();
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix);
        const e=matrix.elements,h=geom.boundingBox.max.y*Math.abs(e[5]);
        if(h<3||h>26)continue;
        halo(g,e[12]+h*.23,e[14]-h*.27,h*.62,'#0d12237a');
        halo(g,e[12],e[14],h*.29,'#060917a9');
      }
    }
    const tex=own(new THREE.CanvasTexture(g.canvas));
    tex.flipY=false;
    return tex;
  }

  const landFragment=`
    vec2 uv=vWP.xz;
    vec3 rock=texture2D(tR,uv*.051).rgb;
    // In the deep channel skip the path, foliage and cliff texture reads.
    if(vWP.y> -3.58){
      vec3 moss=texture2D(tM,uv*.048).rgb;
      vec3 dirt=texture2D(tP,uv*.058).rgb;
      float biomeMix=dot(texture2D(tM,uv*.013).rgb,vec3(.28,.52,.2));
      float grass=.28+dot(moss,vec3(.24,.33,.14));
      vec3 cm=grass*mix(vec3(.105,.295,.24),vec3(.54,.63,.24),smoothstep(.21,.74,biomeMix));
      vec3 cr=(.24+.68*rock)*mix(vec3(.27,.245,.355),vec3(.56,.315,.295),biomeMix);
      vec3 cp=mix(dirt,vec3(.51,.42,.34),.53)*vec3(.83,.9,.99);
      vec3 cc=texture2D(tR,vec2(vWP.x+vWP.z,vWP.y*2.4)*.06).rgb*vec3(.52,.59,.73);
      vec4 w=vSp;
      vec3 land=(cm*w.x+cr*w.y+cp*w.z+cc*w.w)/(dot(w,vec4(1.))+.0001);
      vec4 paint=texture2D(atlas,uv/320.+.5);
      diffuseColor.rgb=mix(land,paint.rgb*(.77+.38*rock.r),paint.a);
    }
    if(vWP.y< -3.02){
      float depth=1.-smoothstep(-5.7,-3.02,vWP.y);
      vec2 sway=sin(uv.yx*1.6+riverTime*1.4+rock.r*2.);
      vec3 stones=texture2D(gravel,uv*.052+sway*.0032).rgb;
      float wave=sin(uv.x*2.1+sway.y+riverTime)+cos(uv.y*1.86+sway.x-riverTime*.76);
      float caustic=1.-smoothstep(.01,.18,abs(wave));
      stones*=mix(vec3(.91,1.11,1.12),vec3(.43,.86,1.),depth);
      stones+=vec3(.13,.24,.22)*caustic*(1.-depth*.6);
      diffuseColor.rgb=mix(diffuseColor.rgb,stones,1.-smoothstep(-3.58,-3.02,vWP.y));
    }
  `;
  let atlas=null;
  function terrainMaterial(moss,rock,path) {
    const bed=own(RiftLand.gravel(canvas,polygon));
    const mat=new THREE.MeshLambertMaterial({vertexColors:true});
    mat.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,{tM:{value:moss},tR:{value:rock},tP:{value:path},atlas:{value:atlas},gravel:{value:bed},riverTime:LILYT});
      const vary='varying vec4 vSp; varying vec3 vWP;\n';
      sh.vertexShader='attribute vec4 splat;'+vary+sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvSp=splat;vWP=position;');
      sh.fragmentShader='uniform sampler2D tM,tR,tP,atlas,gravel;uniform float riverTime;'+vary+
        sh.fragmentShader.replace('#include <map_fragment>',landFragment);
    };
    return mat;
  }

  // Flow follows arc length down the river. Two scrolling samples replace the
  // separate animated foam mesh and its per-pixel procedural noise.
  function waterMaterial(time,rock) {
    return own(new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:time,noiseMap:{value:rock}},
      vertexShader:`varying vec2 flow;void main(){flow=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`
        uniform sampler2D noiseMap; uniform float t;
        varying vec2 flow;
        void main(){
          float edge=abs(flow.y*2.-1.);
          vec2 u=flow*vec2(.038,2.7);
          float a=texture2D(noiseMap,u+vec2(-.043*t,.018*t)).r;
          float b=texture2D(noiseMap,u.yx*1.8+vec2(.013*t,-.052*t)+.07*a).g;
          float ripple=a*.59+b*.41;
          float shallows=smoothstep(.02,1.1,edge+ripple*.29);
          vec3 col=mix(vec3(.026,.145,.215),vec3(.085,.5,.465),shallows);
          col+=vec3(.11,.25,.24)*(ripple-.38);
          float crest=abs(fract(edge*5.4+a*.65+.23*sin(flow.x*1.14+t*.75)-t*.4)-.5);
          float foam=(1.-smoothstep(.008,.085,crest))*smoothstep(.35,.94,edge)*smoothstep(.29,.51,b);
          float line=abs(sin(flow.y*68.+flow.x*.44+5.*a+t*1.22));
          float glint=smoothstep(.48,.67,ripple)*(.47+1.54*(1.-smoothstep(.03,.31,line)));
          col+=vec3(.58,.88,.93)*(foam*.52+glint*.68);
          col+=vec3(.16,.35,.27)*smoothstep(.8,.97,edge+b*.08);
          gl_FragColor=vec4(col,min(.93,.54-.18*edge+.19*foam+.19*glint)*(1.-smoothstep(.91,1.,edge)));
        }`
    }));
  }

  // Verge vegetation: cluster leaves around rocks and along lane and river
  // margins. Vertex-coloured fans share one material and are culled in patches.
  function verges() {
    const cells=new Map(), rand=lbRnd(56643);
    const mat=own(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
    mat.onBeforeCompile=sh=>{
      sh.uniforms.wind=LILYT;
      sh.vertexShader='uniform float wind; attribute float sway;\n'+sh.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x+=sway*sin(wind*1.7+position.z*.55+position.x*.24);');
    };
    function plant(x,z,s) {
      const y=HF(x,z), water=y< -2.5;
      if(y< -3.75||onStair(x,z,1)||laneDist(x,z)<8.35)return;
      const dark=!water&&biomeAt(x,z)>0;
      const key=Math.floor(x/36)*128+Math.floor(z/36);
      if(!cells.has(key))cells.set(key,{p:[],c:[],wind:[]});
      const data=cells.get(key);
      const leaf=(px,py,pz,tint,wind)=>{
        data.p.push(px,py,pz);color.setHex(tint);
        data.c.push(color.r,color.g,color.b);data.wind.push(wind);
      };
      const mid=dark?0x632c38:water?0x206962:0x306235;
      const root=dark?0x251a2a:0x103629;
      const crown=dark?(rand()<.48?0xb93a26:0xea6a32):water?0x74d8ac:rand()<.45?0x92bb45:0x5caa65;
      const h=water?1.9:dark?1.15:1;
      for(let j=0;j<9;j++){
        const a=j*2.4+rand()*.5,dx=Math.cos(a),dz=Math.sin(a);
        const l=(.45+rand()*.9)*s,w=(.09+rand()*.16)*s;
        const u=x+dx*l*.41,v=z+dz*l*.41,m=y+l*h*.56;
        leaf(x,y-.12,z,root,0);leaf(u-w*dz,m,v+w*dx,mid,.025);leaf(u+w*dz,m,v-w*dx,mid,.025);
        leaf(u-w*dz,m,v+w*dx,mid,.025);leaf(u+w*dz,m,v-w*dx,mid,.025);
        leaf(x+dx*l,y+l*h*(.6+rand()*.76),z+dz*l,j===0?(dark?0xffb54b:0xfbee9e):crown,.12);
      }
    }
    for(let i=0;i<4700;i++){
      const x=rand()*292-146,z=rand()*292-146;
      const dl=laneDist(x,z);
      if(dl<8.4 || HF(x,z)>3.5)continue;
      const q=riverQ(x,z);
      if(dl>14&&Math.abs(q.rd-q.hw)>3&&rand()>.12)continue;
      const k=Math.round((z-T2.x0)/T2.S*(T2.N-1))*T2.N+Math.round((x-T2.x0)/T2.S*(T2.N-1));
      if(T2.PM[k]>.28)continue;
      plant(x,z,.78+rand()*.72);
      plant(x+rand()*2-1,z+rand()*2-1,.4+rand()*.64);
    }
    for (const [x,z,r] of MAP.rocks) {
      for(let i=0;i<3;i++){
        const a=rand()*TAU;
        plant(x+Math.cos(a)*r*1.15,z+Math.sin(a)*r*1.15,.6+rand()*.85);
      }
    }
    const patches=[];
    for(const data of cells.values()){
      const g=own(new THREE.BufferGeometry());
      g.setAttribute('position',new THREE.Float32BufferAttribute(data.p,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(data.c,3));
      g.setAttribute('sway',new THREE.Float32BufferAttribute(data.wind,1));
      g.computeBoundingSphere();g.boundingSphere.radius+=.2;
      const o=new THREE.Mesh(g,mat);o.matrixAutoUpdate=false;world.add(o);patches.push(o);
    }
    let last=0;
    return ()=>{
      const density=SET.quality==='low'?.36:SET.quality==='med'?.72:1;
      const level=Math.min(density,window.AQ<.55?.48:MOB?.7:1);
      if(last===level)return;
      for(const p of patches)p.geometry.setDrawRange(0,54*Math.ceil(level*p.geometry.attributes.position.count/54));
      last=level;
    };
  }

  // Engraved stone discs for the two sanctuaries and three river jewels.
  function mosaic(hex,base) {
    const g=canvas(512),rand=lbRnd(87),accent='#'+hex.toString(16).padStart(6,'0');
    g.translate(256,256);
    g.fillStyle='#151d29';g.fillRect(-256,-256,512,512);
    for(let j=0;j<6;j++){
      const n=6+j*5,step=TAU/n;
      for(let i=0;i<n;i++){
        const a=i*step+j*.45;
        const b=32+Math.floor(rand()*21);
        circle(g,j*40+21,38,'rgb('+b+','+(b+10)+','+(b+18)+')',a+.006,a+step-.006);
        circle(g,j*40+39,2,'#bbcaba4a',a+.01,a+step-.01);
      }
    }
    halo(g,0,0,242,accent+'9c');
    for(const r of [58,138,185,226,239])circle(g,r,3,'#b9985e');
    circle(g,180,3,accent);circle(g,230,3,accent);
    for(let i=0;i<16;i++){
      g.rotate(TAU/16);
      polygon(g,[0,-224,14,-202,0,-188,-14,-202],'#d5bc7c');
      polygon(g,[0,-218,8,-202,0,-193,-8,-202],accent);
      if(i%2)continue;
      polygon(g,[0,-176,32,-94,0,-38,-32,-94],'#ac935f');
      polygon(g,[0,-166,27,-94,0,-46,-27,-94],'#203549');
      polygon(g,[0,-151,8,-91,0,-65,-8,-91],accent);
      polygon(g,[0,-139,3,-96,0,-75,-3,-96],'#fff5c9');
    }
    circle(g,44,6,accent);circle(g,34,2,'#f6dcac');
    if(base)halo(g,0,0,78,accent+'bc');
    const t=own(new THREE.CanvasTexture(g.canvas));
    return own(new THREE.MeshBasicMaterial({map:t}));
  }
  // Camp braziers and boss sanctums. Leave each boss's river-facing arc open.
  function sanctums() {
    const rng=lbRnd(882), stones=[],gold=[],crystals=[],motes=[],tints=[];
    const colors={dragon:0xff8139,drovalt:0xb985ff,blue:0x69baff,red:0xff5044,sprites:0x55ffd6};
    const stamp=canvas(512);
    stamp.translate(256,256);
    halo(stamp,0,0,255,'#ffffff88');
    for(const r of [167,216,221])circle(stamp,r,2,'#ffffffbc');
    for(let i=0;i<24;i++){
      stamp.rotate(TAU/24);
      circle(stamp,198,6,'#fff',.026,.225);
      polygon(stamp,[-7,-184,0,-216,7,-184,0,-174],'#ffffff');
      if(i%3===0)polygon(stamp,[-20,-158,0,-96,20,-158,0,-140],'#ffffffb8');
    }
    const seal=own(new THREE.CanvasTexture(stamp.canvas));
    for(const [type,x,z] of MAP.camps) {
      const boss=type==='dragon'||type==='drovalt',hex=colors[type]||0xffca74;
      const n=boss?14:6,rad=boss?11.4:6.2;
      const floor=mesh(G.disc,own(new THREE.MeshBasicMaterial({
        map:seal,color:hex,transparent:true,opacity:boss?.8:.47,depthWrite:false,
        blending:THREE.AdditiveBlending
      })),rad,rad,1,x,Math.max(-3.17,HF(x,z))+.1,z);
      floor.rotation.x=-Math.PI/2;floor.renderOrder=-1;world.add(floor);
      for(let i=0;i<n;i++){
        const a=TAU*i/n,px=x+Math.cos(a)*rad,pz=z+Math.sin(a)*rad;
        if(boss&&nestArc(x,z,px,pz)<.52)continue;
        const y=Math.max(-3.12,HF(px,pz)),h=boss?(i%2?1.7:2.55):.82;
        const s=boss?.92:.56;
        stones.push([px,y+h*.43,pz,s*.8,h*1.16,a,0x393742],[px,y+.18,pz,s*1.18,.45,a,0x545162]);
        gold.push([px,y+h*.86,pz,s*.94,.15,a,0xd69356],[px,y+h,pz,s*1.12,.2,a,0x87603a]);
        crystals.push([px,y+h+s,pz,s*.55,s*1.15,a,hex]);
        for(let j=0;j<(boss?7:2);j++){
          motes.push(px+rng()*1.7-.85,y+h+.7,pz+rng()*1.7-.85);
          color.setHex(hex);tints.push(color.r,color.g,color.b);
        }
      }
    }
    function place(list,geometry,lit) {
      const batch=own(new THREE.InstancedMesh(geometry,lit?MB(0xffffff):MBB(0xffffff),list.length));
      const dummy=new THREE.Object3D();
      list.forEach(([x,y,z,w,h,a,c],i)=>{
        dummy.position.set(x,y,z);dummy.rotation.y=-a;dummy.scale.set(w,h,w);dummy.updateMatrix();
        batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,color.setHex(c));
      });
      world.add(batch);
    }
    place(stones,G.cyl,true);place(gold,G.cyl,true);place(crystals,G.oct,false);
    const geo=own(new THREE.BufferGeometry());
    geo.setAttribute('position',new THREE.Float32BufferAttribute(motes,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
    const mat=own(new THREE.ShaderMaterial({
      uniforms:{time:LILYT},vertexColors:true,transparent:true,depthWrite:false,
      blending:THREE.AdditiveBlending,
      vertexShader:`
        varying vec4 tint;uniform float time;
        void main(){
          float seed=position.x*29.3+position.z*11.4;
          float p=fract(time*.37+seed);
          vec3 pp=position+vec3(sin(seed+time)*.47,p*2.9,cos(seed+time)*.47);
          vec4 view=modelViewMatrix*vec4(pp,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(220./max(1.,-view.z),1.,12.);
          tint=vec4(color,sin(p*3.14159));
        }`,
      fragmentShader:`varying vec4 tint;
        void main(){float a=max(0.,1.-length(gl_PointCoord-.5)*2.);
        gl_FragColor=vec4(tint.rgb+a*a,tint.a*a);}`
    }));
    const sparks=new THREE.Points(geo,mat);sparks.renderOrder=2;world.add(sparks);
    return sparks;
  }

  function landmarks(){
    const jewels=[], ctx=canvas(64);
    halo(ctx,32,32,32,'#fffffffd');
    const glowMap=own(new THREE.CanvasTexture(ctx.canvas));
    for(const [x,z,hex] of [[0,0,0xb588ff],[-60,-60,0x55efbd],[60,60,0xffb654]]){
      const y=Math.max(-3.13,HF(x,z)+.12);
      const plate=mesh(G.disc,mosaic(hex,false),3.35,3.35,1,x,y,z);
      plate.rotation.x=-Math.PI/2;
      const gem=mesh(G.oct,MB(hex,{emissive:hex,emissiveIntensity:.42,transparent:true,opacity:.86,depthWrite:false}),.75,1.38,.75,x,y+1.9,z);
      const glow=new THREE.Sprite(own(new THREE.SpriteMaterial({map:glowMap,color:hex,
        transparent:true,opacity:.67,blending:THREE.AdditiveBlending,depthWrite:false})));
      glow.scale.set(5,5,1);glow.renderOrder=1;
      const ring=mesh(G.disc,own(new THREE.MeshBasicMaterial({map:marks.rune,color:hex,
        transparent:true,opacity:.65,depthWrite:false,blending:THREE.AdditiveBlending})),5,5,1,x,y+.05,z);
      ring.rotation.x=-Math.PI/2;
      const base=mesh(G.cyl,MB(0x374450),3.4,.48,3.4,x,y-.25,z);
      world.add(base,plate,gem,glow,ring);
      jewels.push({gem,glow,ring,y});
    }
    return time=>{
      for(const q of jewels){
        q.ring.rotation.z=time*.24;
        q.gem.rotation.y=time*1.46;q.gem.position.y=q.y+1.95+Math.sin(time*2)*.27;
        q.glow.position.copy(q.gem.position);
      }
    };
  }
  function reset(){
    for(const obj of owned)obj.dispose();
    owned.clear();batches.length=0;atlas=null;tickLandscape=null;
    particles.reset();marks.update(10);RiftMagic.reset();
  }
  function mount(){
    const torches=RiftLand.architecture(own,canvas,circle,polygon,halo);
    atlas=groundAtlas(torches);
    RiftLand.riverStones(own);
    const vegetation=verges(), shrines=landmarks(), sparks=sanctums();
    tickLandscape=time=>{
      LILYT.value=time;vegetation();shrines(time);
      sparks.visible=SET.quality!=='low'&&window.AQ>.46;
    };
    for(const obj of world.children) {
      if(obj.isInstancedMesh&&obj.instanceMatrix.usage!==THREE.DynamicDrawUsage
        &&obj.position.lengthSq()===0&&obj.scale.x===1&&obj.scale.y===1&&obj.scale.z===1
        &&obj.quaternion.w===1&&!Array.isArray(obj.material))prepareBatch(obj);
    }
    world.add(particles.mesh,RiftMagic.mesh);
    for(const p of marks.slots)world.add(p.mesh);
  }
  return {reset,mount,draw,terrainMaterial,terrainTiles,waterMaterial,particles,cast,impact,comet};
})();
