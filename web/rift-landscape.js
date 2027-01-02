'use strict';

// Environment construction is deterministic. The simulation owns all positions,
// walkable cells and sight blockers. No decorative prop adds a collider.
const RiftLand = (() => {
  const tau=Math.PI*2, {sin,cos,hypot}=Math;
  const courts=[
    {stone:0x688281,shadow:0x233e4a,ivory:0xb4c9b1,gold:0xc99a50,light:0x6cffe2,gem:0x26aac1,
      leaf:0x238356,tip:0xa4cd57,flower:0xffbddb,glow:'#55fdda'},
    {stone:0x583949,shadow:0x211d30,ivory:0x955044,gold:0xd27a39,light:0xffbc52,gem:0xe03225,
      leaf:0x922238,tip:0xff6624,flower:0xffac40,glow:'#ff592b'}
  ];
  // Route the painted footpaths through open map cells. Shorten each path
  // by line of sight, testing four samples per cell including at corners.
  function routes(nodes,gaps) {
    const {gn:n,go,cs}=MAP, len=n*n, wall=new Uint8Array(len);
    let i=0,bit=0;
    for(const run of MAP.blk){if(bit)wall.fill(1,i,i+run);i+=run;bit^=1}
    MAP.vb=wall.slice();
    // Only the decorative trail search excludes roads and outer verges.
    // Collision and player navigation keep the server's original grid.
    const inside=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<125&&laneDist(x,z)>MAP.lw/2+1;
    for(let k=0;k<len;k++)if(!inside((k%n+.5)*cs-go,(Math.floor(k/n)+.5)*cs-go))wall[k]=1;
    nodes=nodes.filter(p=>inside(...p));
    const cell=(x,z)=>Math.floor((x+go)/cs)+n*Math.floor((z+go)/cs);
    const pos=k=>[(k%n+.5)*cs-go,(Math.floor(k/n)+.5)*cs-go];
    const queue=new Int32Array(len), parent=new Int32Array(len),paths=[];
    function clear(a,b) {
      const dx=b[0]-a[0],dz=b[1]-a[1],steps=Math.ceil(hypot(dx,dz)*4/cs);
      for(let j=0;j<=steps;j++){
        const t=j/(steps||1),x=a[0]+dx*t,z=a[1]+dz*t;
        if(wall[cell(x,z)]||wall[cell(x+.2,z+.2)]||wall[cell(x-.2,z-.2)]||
          wall[cell(x-.2,z+.2)]||wall[cell(x+.2,z-.2)])return false;
      }
      return true;
    }
    const moves=[1,-1,n,-n,1+n,1-n,-1+n,-1-n];
    function connect(a,b){
      const start=cell(...a), end=cell(...b);
      if(start===end||wall[start]||wall[end])return;
      if(clear(a,b)){paths.push([a,b]);return}
      parent.fill(-1);parent[start]=start;queue[0]=start;
      for(let head=0,tail=1;head<tail&&parent[end]===-1;head++){
        const k=queue[head];
        for(const d of moves){
          if(parent[k+d]!==-1||wall[k+d])continue;
          if(Math.abs(d)>1&&Math.abs(d)!==n){
            const v=Math.sign(d)*n;
            if(wall[k+v]||wall[k+d-v])continue;
          }
          parent[k+d]=k;queue[tail++]=k+d;
        }
      }
      if(parent[end]===-1)return;
      const p=[b];
      for(let k=parent[end];k!==start;k=parent[k])p.push(pos(k));
      if(p.length*cs>hypot(a[0]-b[0],a[1]-b[1])*1.8+10)return;
      p.push(a);
      const result=[a];
      for(let j=p.length-1;j>0;){
        let m=0;while(m<j-1&&!clear(p[j],p[m]))m++;
        result.push(p[m]);j=m;
      }
      paths.push(result);
    }
    const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
    const closest=p=>nodes.filter(q=>(q[0]-q[1])*(p[0]-p[1])>0).sort((a,b)=>dist(a,p)-dist(b,p));
    const used=new Set();
    for(const a of nodes)for(const b of closest(a).slice(1,3)){
      const key=Math.min(cell(...a),cell(...b))*len+Math.max(cell(...a),cell(...b));
      if(!used.has(key)&&dist(a,b)<59){used.add(key);connect(a,b)}
    }
    for(const [x,z,dx,dz] of gaps){
      const q=riverQ(x,z);
      if(q.rd<q.hw+7)continue;
      const at=d=>[x+dx*d,z+dz*d];
      const start=at(.95),landing=at(12.25),camp=closest(start)[0];
      if(!camp||dist(start,camp)>65)continue;
      // Enter perpendicular to the road where possible. Bend only on the
      // upper landing, so the entire width of the stair meets the lane.
      const before=paths.length;
      if(clear(start,landing)&&dist(landing,camp)<dist(start,camp)&&
         laneDist(...landing)>20&&Math.abs(landing[0])<142&&Math.abs(landing[1])<142){
        connect(landing,camp);
        if(paths.length>before){paths[before].unshift(start);continue}
      }
      connect(start,camp);
    }
    for(const [c,,side] of RAMPT)if(side){
      const p=bankPt(c,side,2), b=closest(p)[0];
      if(b)connect(p,b);
    }
    T2.stairRoutes=paths;
    T2.finishRoutes=stairs=>weatherPaths(paths,clear,stairs);
  }

  // Insert flights down from the jungle shelves to the road. Both the
  // carved terrain and unit elevation consume the same stair parameterization.
  function jungleSteps(stairs) {
    const accepted=[];
    // Search each straight section from its low end, including bends after
    // the lane entrance. Reject stairs over camp centres or blocked cells.
    const spans=[];
    for(const trail of T2.stairRoutes)for(let j=1;j<trail.length;j++){
      let a=trail[j-1],b=trail[j];
      if(HF(...a)>HF(...b))[a,b]=[b,a];
      const len=hypot(b[0]-a[0],b[1]-a[1]);
      if(len<7.5)continue;
      const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
      const point=(d,v)=>[a[0]+dx*d-dz*v,a[1]+dz*d+dx*v];
      for(let d=.25;d+7<=len;d+=.75){
        const bottom=point(d,0),top=point(d+7,0),mid=point(d+3.5,0);
        const rise=HF(...top)-HF(...bottom);
        if(rise<1.36||laneDist(...bottom)<11||laneDist(...top)<17||HF(...top)>3.4)continue;
        let ok=true;
        for(let k=0;ok&&k<=8;k++)for(let v=-2.5;v<=2.5;v+=.5){
          const [x,z]=point(d+k-.5,v),q=riverQ(x,z);
          if(q.rd<q.hw+6||MAP.vb[Math.floor((x+MAP.go)/MAP.cs)+MAP.gn*Math.floor((z+MAP.go)/MAP.cs)]||
            MAP.camps.some(c=>hypot(x-c[1],z-c[2])<5.2)){ok=false;break}
        }
        if(ok)spans.push({rise,mid,P:(u,v)=>point(d+7*(1-u),v)});
      }
    }
    for(const {mid,P} of spans.sort((a,b)=>b.rise-a.rise)){
      if(accepted.some(p=>hypot(mid[0]-p[0],mid[1]-p[1])<14))continue;
      stairs.push({jungle:true,W:2.48,P});
      accepted.push(mid);
    }
    T2.trails=T2.finishRoutes(stairs.filter(s=>s.jungle));
    T2.finishRoutes=null;
  }

  // Pin both ends of each stair. Bend open ground into sweeping arcs,
  // reducing the bend near rocks and rounding turns only on clear cells.
  function weatherPaths(paths,clear,stairs){
    const rand=lbRnd(52115),result=[];
    const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    for(const path of paths){
      let out=[path[0]];
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],L=hypot(dx,dz);
        if(L<.01)continue;
        const ux=dx/L,uz=dz/L,pins=[];
        for(const s of stairs){
          const p=s.P(.5,0),x=p[0]-a[0],z=p[1]-a[1],d=x*ux+z*uz;
          if(d>=3.49&&d<=L-3.49&&Math.abs(x*uz-z*ux)<.01)pins.push(d);
        }
        let start=0;
        const bend=end=>{
          const len=end-start;
          if(len<.01)return;
          const point=d=>[a[0]+ux*d,a[1]+uz*d];
          const side=rand()>.5?1:-1,segments=Math.ceil(len/2.2);
          for(const f of [1,-1,.58,-.58,.28,-.28]){
            const pts=[];
            let last=out[out.length-1];
            for(let j=1;j<=segments;j++){
              const t=j/segments,d=start+len*t;
              const offset=side*f*Math.min(4.7,len*.14)*sin(Math.PI*t)**2*
                (len>20?sin(t*tau*(len>40?1.55:1)+.46):1);
              const p=[a[0]+ux*d-uz*offset,a[1]+uz*d+ux*offset];
              if(!clear(last,p))break;
              pts.push(p);last=p;
            }
            if(pts.length===segments){out.push(...pts);return}
          }
          out.push(point(end));
        };
        for(const d of pins.sort((a,b)=>a-b)){
          bend(d-3.5);
          out[out.length-1].pin=true;
          start=d+3.5;
          const p=mix(a,b,start/L);p.pin=true;out.push(p);
        }
        bend(L);
      }
      // Clip corners without cutting across blocked cells.
      const smooth=[out[0]];
      for(let i=1;i<out.length-1;i++){
        const p=out[i],a=mix(p,out[i-1],.27),b=mix(p,out[i+1],.27);
        if(!p.pin&&clear(a,b))smooth.push(a,b);else smooth.push(p);
      }
      if(out.length>1){smooth.push(out[out.length-1]);result.push(smooth)}
    }
    return result;
  }

  // Bake the dirt, eroded shoulders, embedded stone and leaf litter into the
  // existing terrain atlas. No per-pebble geometry or per-frame path work.
  function footpaths(g,polygon){
    const rng=lbRnd(52931);
    const edge=[-1,-.34,-.48,-.89,.48,-.94,1,-.28,.74,.61,.04,.88,-.75,.71];
    const green=['#81785f','#787064','#716053','#908875'];
    const ash=['#887b77','#a18a7b','#746875','#8d8182'];
    for(const route of T2.trails){
      const dark=route[0][0]>route[0][1],slabs=dark?ash:green;
      const rims=[[],[]],samples=[];
      let walk=0;
      for(let i=1;i<route.length;i++){
        const a=route[i-1],b=route[i],dx=b[0]-a[0],dz=b[1]-a[1],L=hypot(dx,dz);
        if(L<.01)continue;
        const ux=dx/L,uz=dz/L;
        for(let j=0;j<Math.ceil(L);j++){
          const d=L*j/Math.ceil(L),x=a[0]+d*ux,z=a[1]+d*uz;
          const width=1.87+.25*sin(.53*(walk+d))+.24*sin(x*.66-z*.43);
          samples.push({x,z,ux,uz,width,d:walk+d});
          for(let k=0;k<2;k++){
            const w=(k?1:-1)*(width+rng()*.49);
            rims[k].push(x-uz*w,z+ux*w);
          }
        }
        walk+=L;
      }
      if(!samples.length)continue;
      g.save();
      const outline=rims[0];
      for(let i=rims[1].length-2;i>=0;i-=2)outline.push(rims[1][i],rims[1][i+1]);
      polygon(g,outline,dark?'#553e42ad':'#68482fc6');
      g.lineJoin=g.lineCap='round';
      g.beginPath();
      for(const p of samples)g.lineTo(p.x,p.z);
      g.lineTo(...route[route.length-1]);
      g.strokeStyle=dark?'#a588796b':'#9f846263';g.lineWidth=2.78;g.stroke();
      g.strokeStyle=dark?'#b39a874a':'#bd997451';g.lineWidth=1.5;g.stroke();
      let next=rng();
      for(const p of samples){
        const {x,z,ux,uz,width,d}=p;
        g.save();g.translate(x,z);g.rotate(Math.atan2(uz,ux));
        for(const sign of [-1,1]){
          for(let j=0;j<4;j++){
            const lat=sign*(width+rng()*1.18-.45),u=rng()-.5;
            const r=.12+rng()*.46;
            g.fillStyle=dark?(j%2?'#593336a6':'#32243c95'):(j%2?'#53652696':'#203b27a3');
            g.beginPath();g.ellipse(u,lat,r*1.5,r,rng()-.5,0,tau);g.fill();
            g.fillStyle=dark?'#e78755b3':'#bfbc54bb';
            g.fillRect(u,lat,r*.68,.12);
          }
        }
        // Discontinuous stone courses, with a dark contact edge and worn lip.
        if(d>=next){
          next=d+.82+rng()*1.37;
          const count=sin(d*.39+x*.14)>.06?2:1;
          for(let k=0;k<count;k++){
            g.save();g.translate(rng()*.3-.15,count===2?(k-.5)*1.5:rng()*1.6-.8);
            g.rotate(rng()*.64-.32);g.scale(.35+rng()*.52,.29+rng()*.67);
            polygon(g,edge,'#30212ac4');g.translate(-.08,-.16);
            polygon(g,edge,slabs[rng()*4|0]);
            polygon(g,[-1,-.34,-.48,-.89,.48,-.94,.71,-.66,-.42,-.62,-.78,-.28,-.75,.56],'#fff1cb66');
            if(rng()<.28)polygon(g,[.12,-.89,.37,-.07,.11,.04,.19,.53,-.06,-.09,.23,-.23],'#312d2c86');
            g.restore();
          }
        }
        for(let k=0;k<8;k++){
          g.fillStyle=k%2?'#49312668':'#e8c68a8c';
          g.fillRect(rng()-.5,(rng()-.5)*4,.08+.2*rng(),.09+.15*rng());
        }
        g.restore();
      }
      g.restore();
    }
    // Keep even loose gravel and leaves off the lanes.
    g.save();g.globalCompositeOperation='destination-out';g.lineJoin=g.lineCap='round';
    for(const poly of Object.values(MAP.lanes)){
      g.beginPath();for(const [x,z] of poly)g.lineTo(x,z);
      g.lineWidth=MAP.lw+1.2;g.strokeStyle='#000';g.stroke();
    }
    g.restore();
  }

  // Follow the two outside normals. These trees are decorative, never cover.
  function outerTrees(trees,okAt){
    const rand=lbRnd(45191),added=[];
    for(const name of ['top','bot']){
      const lane=MAP.lanes[name],side=name==='top'?-1:1;
      let next=12;
      for(let i=1;i<lane.length;i++){
        const a=lane[i-1],b=lane[i],len=hypot(b[0]-a[0],b[1]-a[1]);
        const ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len;
        for(;next<len;next+=13+rand()*7){
          const count=rand()<.55?2:1;
          for(let k=0;k<count;k++){
            const t=next+k*4.6,off=(11.96+rand()*1.86)*side;
            if(t>=len)continue;
            const x=a[0]+ux*t-uz*off,z=a[1]+uz*t+ux*off;
            if(!okAt(x,z,1.2)||onStair(x,z,4)||trees.some(q=>hypot(x-q.x,z-q.z)<4.15))continue;
            const tree={x,z,s:(k?.78:1.11)+rand()*.3};
            added.push(tree);trees.push(tree);
          }
        }
        next-=len;
      }
    }
    // Mirror sparse sections when the opposite lane also has a free verge.
    for(const t of added.slice()){
      const x=-t.x,z=-t.z;
      if(!okAt(x,z,1.2)||onStair(x,z,4)||trees.some(q=>hypot(x-q.x,z-q.z)<6))continue;
      const tree={x,z,s:t.s*.96};trees.push(tree);added.push(tree);
    }
    T2.outerTrees=added;
  }

  function paint(g,rand,halo,circle,polygon,torches){
    for(let t=0;t<2;t++){
      const [x,z]=MAP.nex[t], theme=courts[t];
      g.save();g.translate(x,z);
      halo(g,0,0,48,t?'#281725ef':'#16464ded');
      for(let j=0;j<13;j++){
        const rad=j*2.75+8,steps=16+j*5;
        for(let i=0;i<steps;i++){
          const a=i*tau/steps+j*.35,px=x+rad*cos(a),pz=z+rad*sin(a);
          const wear=sstep(23,44,rad)*(laneDist(px,pz)<8?.34:1);
          if(rand()<wear*.64)continue;
          const tile=t?['#482f3b','#573947','#60414c','#784744']:['#7b9887','#73908d','#729698','#96a899'];
          g.globalAlpha=(.66+.26*rand())*(1-wear*.68);
          circle(g,rad,2.56,tile[Math.floor(rand()*4)],a,a+tau/steps-.009);
          circle(g,rad+1.19,.15,t?'#e79372':'#efe7cb',a,a+tau/steps-.012);
        }
      }
      g.globalAlpha=.82;
      for(const r of [10,18,31.5,39.5]){
        circle(g,r,.68,'#1a1d26');circle(g,r,.35,'#af8646');circle(g,r,.15,theme.glow);
      }
      for(let i=0;i<32;i++){
        g.rotate(tau/32);
        polygon(g,[0,-34,1.15,-31.5,0,-29,-1.15,-31.5],'#594634');
        polygon(g,[0,-33.4,.68,-31.5,0,-29.6,-.68,-31.5],theme.glow);
      }
      g.restore();
    }
    for(const [x,,z,s] of torches){
      halo(g,x,z,s*6.4,'#ff7b1961');
      halo(g,x+.53,z-.62,s*2.1,'#201324bb');
    }
  }

  // The texture sits on the river floor, below a separate translucent surface.
  // Draw wrapped cobbles with a shaded lip and finer gravel between them.
  function gravel(canvas,polygon) {
    const g=canvas(512), rng=lbRnd(17263);
    g.fillStyle='#456361';g.fillRect(0,0,512,512);
    const palette=['#8e9981','#6d8679','#496c71','#849b8a','#baa882','#8c8d7c','#5e797c','#9a9d84'];
    for(let i=0;i<3600;i++){
      const x=rng()*512,z=rng()*512,r=i<3200?1+rng()*5:5+Math.pow(rng(),2)*19;
      const c=palette[rng()*palette.length|0],q=.55+rng()*.52,angle=rng()*tau;
      const edge=[];
      for(let j=0;j<10;j++){const a=j*tau/10,l=.85+rng()*.22;edge.push(l*cos(a),l*sin(a))}
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
        const px=x+512*u,pz=z+512*v;
        if(px<-38||pz<-38||px>550||pz>550)continue;
        g.save();g.translate(px,pz);g.rotate(angle);g.scale(r,r*q);
        const dx=cos(.77-angle),dz=sin(.77-angle);
        g.translate(.24*dx,.3*dz);polygon(g,edge,'#142e37b0');g.translate(-.24*dx,-.3*dz);
        const h=g.createLinearGradient(-dx,-dz,dx,dz);
        h.addColorStop(0,'#c5ceb0');h.addColorStop(.23,c);h.addColorStop(.61,c);h.addColorStop(1,'#273f45');
        polygon(g,edge,h);g.restore();
      }
    }
    const tex=new THREE.CanvasTexture(g.canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    return tex;
  }

  // Rounded stones break up the flat bed at different depths. Use one
  // instanced shape, then compact it with the other visible scenery.
  function riverStones(own) {
    const rng=lbRnd(5334),list=[];
    const shades=[0x7e9995,0x4f7074,0x839077,0xa39b80,0x506476,0x63857d];
    for(let i=0;i<570;i++){
      const t=rng()*355-177,d=dRiv(t),a=hwRiv(t)*(rng()-.5)*1.86;
      const x=(t+d+a)/SQ2,z=(t-d-a)/SQ2;
      if(HF(x,z)>-3.62||onStair(x,z,.4)||MAP.camps.some(c=>hypot(x-c[1],z-c[2])<12))continue;
      for(let j=0;j<5;j++){
        const px=x+(rng()-.5)*3,pz=z+(rng()-.5)*3,y=HF(px,pz);
        if(y>-3.59)continue;
        const s=(j===0?.54:.16)+rng()*(j===0?.8:.47);
        list.push([px,y,pz,s,Math.min(-3.29-y,s*.6),s*(.56+rng()*.45),rng()*tau,shades[rng()*6|0]]);
      }
    }
    const geo=own(new THREE.DodecahedronGeometry(1,0)),pos=geo.attributes.position;
    // Smooth normals at the edges of the worn pebbles.
    geo.setAttribute('normal',pos.clone());
    const stones=own(new THREE.InstancedMesh(geo,MB(0xffffff),list.length));
    const o=new THREE.Object3D(),c=new THREE.Color();
    list.forEach(([x,y,z,a,b,d,angle,tint],i)=>{
      o.position.set(x,y+.03,z);o.rotation.y=angle;o.scale.set(a,b,d);o.updateMatrix();
      stones.setMatrixAt(i,o.matrix);stones.setColorAt(i,c.setHex(tint));
    });
    world.add(stones);
  }

  function medallion(t,canvas,circle,polygon,halo,own) {
    const g=canvas(1024),theme=courts[t],rng=lbRnd(178);
    g.translate(512,512);
    const accents=t?['#442539','#582d3b','#753a38','#422637']:['#415f63','#5c8280','#648785','#648d84'];
    g.fillStyle=t?'#1c1429':'#132f3b';g.fillRect(-512,-512,1024,1024);
    for(let j=0;j<11;j++){
      const n=j*5+6;
      for(let i=0;i<n;i++){
        const a=i*tau/n+j*.7,b=a+tau/n-.009;
        circle(g,j*44+22,41,accents[rng()*4|0],a,b);
        circle(g,j*44+41,2,t?'#ec846980':'#c7e9ca75',a,b);
      }
    }
    const gold=t?'#ed9757':'#e6cc89',light=theme.glow;
    for(const r of [91,226,349,391,456,479,498]){
      circle(g,r,13,'#171a28');circle(g,r,7,gold);circle(g,r,2,'#fff3cd');
    }
    const count=t?6:8;
    for(let i=0;i<count;i++){
      g.rotate(tau/count);
      if(t){
        polygon(g,[-145,-337,-9,-287,100,-390,31,-217,65,-177,-20,-89,-4,-216],gold);
        polygon(g,[-114,-318,-7,-275,83,-364,17,-216,54,-179,-11,-119,6,-220],'#341931');
        polygon(g,[-41,-257,4,-239,63,-332,7,-167,-6,-217],light);
      }else{
        g.beginPath();g.moveTo(0,-92);
        g.bezierCurveTo(-175,-221,-2,-336,0,-379);g.bezierCurveTo(5,-316,157,-207,0,-92);
        g.fillStyle='#133f49';g.fill();g.lineWidth=6;g.strokeStyle=gold;g.stroke();
        g.beginPath();g.moveTo(0,-106);g.quadraticCurveTo(-56,-202,0,-338);g.quadraticCurveTo(44,-199,0,-106);
        g.fillStyle='#287478';g.fill();g.strokeStyle=light;g.lineWidth=3;g.stroke();
        polygon(g,[0,-146,-10,-225,0,-292,10,-225],light);
      }
      halo(g,0,-230,90,light+'55');
      for(const sign of [-1,1]){
        g.save();g.scale(sign,1);
        g.beginPath();g.moveTo(0,-114);g.quadraticCurveTo(116,-204,98,-302);
        g.strokeStyle=gold;g.lineWidth=3;g.stroke();g.restore();
      }
    }
    for(let i=0;i<48;i++){
      g.rotate(tau/48);
      polygon(g,[-13,-427,0,-449,13,-427,0,-400],gold);
      polygon(g,[-7,-427,0,-440,7,-427,0,-409],i%3?'#192030':light);
      circle(g,470,4,light,.014,.116);
    }
    const shade=g.createRadialGradient(0,0,6,0,0,89);
    shade.addColorStop(0,t?'#ffd46b':'#efffff');shade.addColorStop(.5,light);shade.addColorStop(1,t?'#9a3025':'#206578');
    g.fillStyle=shade;g.beginPath();g.arc(0,0,85,0,tau);g.fill();
    halo(g,0,0,249,light+'69');
    for(let i=0;i<26000;i++){
      g.fillStyle=i%2?'#00001020':'#ffffff19';
      g.fillRect(rng()*1024-512,rng()*1024-512,1+rng()*3,rng()*2);
    }
    const tex=own(new THREE.CanvasTexture(g.canvas));tex.anisotropy=2;
    return own(new THREE.MeshBasicMaterial({map:tex}));
  }

  // Bake tapered masonry, roots, foliage and gilded trim into spatial batches.
  // Each profile is a series of [height,radius,radialOffset] sections.
  function masonry(own) {
    const chunks=new Map(),c=new THREE.Color();
    function profile(x,y,z,angle,sides,width,depth,rows,tone,lit=false) {
      const id=Math.floor(x/40)*1024+Math.floor(z/40);
      let ch=chunks.get(id);
      if(!ch)chunks.set(id,ch={p:[],c:[],idx:[],light:[]});
      const k=ch.p.length/3,ca=cos(angle),sa=sin(angle);
      c.setHex(tone);
      for(let j=0;j<rows.length;j++){
        const [h,r,shift=0]=rows[j];
        for(let i=0;i<sides;i++){
          const a=tau*(i+.5)/sides,u=width*r*cos(a)+shift,v=depth*r*sin(a);
          ch.p.push(x+ca*u-sa*v,y+h,z+sa*u+ca*v);
          const shade=lit?1:.65+.33*j/(rows.length-1)+.09*sin(i*9.1);
          ch.c.push(c.r*shade,c.g*shade,c.b*shade);
          ch.light.push(lit?1:0);
          const p=k+j*sides+i,q=k+j*sides+(i+1)%sides;
          if(j)ch.idx.push(p-sides,p,q,q,q-sides,p-sides);
          if(j===rows.length-1&&i>0&&i<sides-1)ch.idx.push(p-i,q,p);
        }
      }
    }
    function finish(){
      const mat=own(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
      mat.onBeforeCompile=sh=>{
        sh.uniforms.grain={value:T2.tex[1]};
        sh.vertexShader='attribute float shine; varying vec3 stoneUV; varying float luster;\n'+sh.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nstoneUV=position; luster=shine;');
        sh.fragmentShader='uniform sampler2D grain; varying vec3 stoneUV; varying float luster;\n'+sh.fragmentShader;
        sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 p=stoneUV.xz*.105+stoneUV.y*vec2(.027,.135);
          float noiseValue=texture2D(grain,p).r;
          diffuseColor.rgb*=.78+.5*noiseValue;
          diffuseColor.rgb+=luster*vColor.rgb*.85;
        `);
      };
      for(const b of chunks.values()){
        const g=own(new THREE.BufferGeometry());
        g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
        g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3));
        g.setAttribute('shine',new THREE.Float32BufferAttribute(b.light,1));
        g.setIndex(b.idx);g.computeVertexNormals();
        const o=new THREE.Mesh(g,mat);o.matrixAutoUpdate=false;world.add(o);
      }
    }
    return {profile,finish};
  }

  function architecture(own,canvas,circle,polygon,halo) {
    const {profile,finish}=masonry(own),rand=lbRnd(828),torches=[];
    function torch(x,y,z,s,L) {
      const piece=(a,b,r,q,c,n=8)=>profile(x,y,z,0,n,s,s,[[a*s,r],[b*s,q]],c);
      piece(-.45,.34,.89,.72,L.shadow);
      piece(.32,.49,.79,.79,L.gold);
      piece(.47,1.99,.54,.36,L.stone);
      piece(.53,.69,.59,.57,L.ivory);
      piece(1.75,2.06,.5,.6,L.gold);
      piece(2,2.54,.55,1.04,L.shadow,12);
      piece(2.47,2.61,1.11,1.07,L.gold,12);
      piece(2.62,2.69,.94,.94,0xff540f,12);
      for(let i=0;i<6;i++){
        const a=i*tau/6;
        profile(x+s*cos(a),y+2.47*s,z+s*sin(a),a,4,s*.13,s*.15,[[0,1],[.62*s,.01,.13*s]],L.shadow);
      }
      torches.push([x,y+2.64*s,z,s]);
    }
    function planting(x,z,s,t){
      const L=courts[t],y=HF(x,z);
      for(let i=0;i<9;i++){
        const a=i*2.4,s1=s*(.62+rand()*.74);
        profile(x,y-.18,z,a,4,s1*.21,s1*.35,[[0,.4],[.59*s1,1,.42*s1],[s1*(.7+rand()*.75),.01,1.26*s1]],i%3?L.leaf:L.tip);
      }
      for(let i=0;i<3;i++){
        const a=rand()*tau,h=s*(.62+rand()*.7),xx=x+.6*s*cos(a),zz=z+.6*s*sin(a);
        profile(xx,y,zz,a,4,.04,.04,[[0,1],[h,.6]],L.leaf);
        profile(xx,y+h,zz,a,5,.17*s,.17*s,[[-.2*s,.18],[0,1],[.17*s,.5]],L.flower,true);
      }
    }
    // Rising ivory petals in the spring court, forked obsidian blades in the ash court.
    function tower(x,z,a,t,size){
      const L=courts[t],y=HF(x,z);
      const piece=(r,d,rows,color,lit=false,n=8)=>profile(x,y,z,a,n,r*size,d*size,
        rows.map(([h,w,u])=>[h*size,w,(u||0)*size]),color,lit);
      piece(2.4,2.4,[[-1,1],[.5,1],[.8,.8]],L.shadow);
      piece(2,2,[[.77,1],[1.05,1]],L.gold);
      piece(1.8,1.8,[[1,1],[2,.82],[4.6,.56],[5.2,.9]],L.stone);
      piece(1.6,1.6,[[5,1],[5.5,1],[5.7,.75]],L.gold);
      piece(.9,.9,[[5.65,.08],[7.2,1],[9.2,.04]],L.gem,true,6);
      piece(.56,.56,[[6.3,.15],[7.2,1],[8.6,.01]],L.light,true,6);
      for(const sign of [-1,1]){
        const rows=t?[[1,1,sign],[4.4,.78,sign*1.4],[6.3,.76,sign*1.9],[10,.02,sign*2.2]]:
          [[1,1,sign],[4.6,.65,sign*1.5],[6.4,.51,sign*1.88],[8.2,.03,sign*1.35]];
        piece(1.08,.91,rows,t?L.shadow:L.ivory,false,5);
        piece(1.14,.96,[[4.3,.72,sign*1.47],[4.56,.72,sign*1.49]],L.gold,false,5);
      }
      for(let i=0;i<5;i++)planting(x+cos(i*1.25)*2*size,z+sin(i*1.25)*2*size,1+rand(),t);
    }
    for(let t=0;t<2;t++){
      const L=courts[t],bp=basePlat(t),[nx,nz]=MAP.nex[t],x=bp.x,z=bp.z,y=HF(x,z),face=-Math.PI/4+t*Math.PI;
      const radius=PLAT_R-.1;
      const slab=(x,y,z,r,h,thickness,tone)=>{
        profile(x,y,z,0,64,r,r,[[h-thickness,1],[h-.05,1],[h,.985]],tone);
      };
      slab(x,y,z,radius,.025,1.25,L.shadow);
      slab(x,y,z,radius-.57,.085,.18,L.gold);
      slab(x,y,z,radius-.85,.14,.1,L.stone);
      const pad=mesh(G.disc,medallion(t,canvas,circle,polygon,halo,own),radius-1.27,radius-1.27,1,x,y+.17,z);
      pad.rotation.x=-Math.PI/2;world.add(pad);
      const low=HF(nx,nz);
      for(let j=0;j<4;j++)slab(nx,low,nz,8.2-.54*j,.16+j*.16,.28,[L.shadow,L.gold,L.stone,L.ivory][j]);
      for(let j=0;j<12;j++){
        const a=face+tau*j/12,xx=nx+6.68*cos(a),zz=nz+6.68*sin(a);
        profile(xx,low+.5,zz,a,5,.55,.88,[[0,.95],[1.18,.73,.32],[2.14,.01,.1]],L.gem,true);
      }
      // Open front, planted terraces at the back. Keep every exit clear.
      for(let i=0;i<46;i++){
        const a=face+tau*i/46;
        if(Math.cos(a-face)>.32)continue;
        const px=x+cos(a)*radius,pz=z+sin(a)*radius;
        profile(px,y,pz,a,4,1.1,1.56,[[-1.3,1],[.56,1],[.78,.89]],i%2?L.stone:L.ivory);
        if(i%3===0)planting(px+cos(a),pz+sin(a),1.65,t);
        if(i%5===0)torch(px,y+.78,pz,.88,L);
      }
      for(const a of bp.ramps){
        for(const side of [-1,1]){
          const px=x+cos(a)*16.4-sin(a)*side*6.45,pz=z+sin(a)*16.4+cos(a)*side*6.45;
          torch(px,HF(px,pz),pz,.88,L);
          planting(px+side*sin(a)*-.83,pz+side*cos(a)*.83,1.26,t);
        }
      }
      // The three pairs of sentinels flank the lane mouths. No wall crosses the lane.
      for(const [lx,lz,dir] of [[-125,80,-Math.PI/2],[-96,96,-Math.PI/4],[-80,125,0]]){
        for(const side of [-1,1]){
          const s=t?-1:1,px=s*(lx-sin(dir)*side*11.7),pz=s*(lz+cos(dir)*side*11.7);
          if(laneDist(px,pz)<9.5)continue;
          tower(px,pz,dir+Math.PI/2,t,.94);
          torch(px+s*cos(dir)*3.5,HF(px+s*cos(dir)*3.5,pz+s*sin(dir)*3.5),pz+s*sin(dir)*3.5,.84,L);
        }
      }
      // Old trees grow through radial garden beds between the raised lanes.
      for(const sign of [-1,1]){
        for(let i=0;i<12;i++){
          const a=face+sign*(.47+rand()*.38),r=29+rand()*16;
          const px=nx+r*cos(a),pz=nz+r*sin(a);
          if(laneDist(px,pz)>10&&bldInfo.every(b=>hypot(b.x-px,b.z-pz)>5))planting(px,pz,.8+rand(),t);
        }
      }
    }
    for(const s of STAIRS){
      if(s.base)continue;
      for(const sign of [-1,1]){
        const [x,z]=s.P(-.06,sign*(s.W+.53));
        if(!Number.isFinite(x+z)||HF(x,z)<-1.5)continue;
        torch(x,HF(x,z),z,s.jungle?.66:.85,courts[x<z?0:1]);
      }
    }
    finish();
    fireBatch(torches,own);
    return torches;
  }

  // One camera-facing sheet per bowl. Smoke and sparks share the flame's
  // scroll clock and noise texture, without a particle emitter per torch.
  function fireBatch(torches,own){
    const geo=own(new THREE.BufferGeometry()),pos=[],uv=[],index=[];
    for(const [x,y,z,s] of torches){
      const k=pos.length/3;
      for(let j=0;j<4;j++){pos.push(x,y,z);uv.push(j%2,j>>1,s)}
      index.push(k,k+1,k+3,k,k+3,k+2);
    }
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('fire',new THREE.Float32BufferAttribute(uv,3));
    geo.setIndex(index);
    const mat=own(new THREE.ShaderMaterial({
      uniforms:{clock:LILYT,noiseMap:{value:T2.tex[1]}},
      vertexShader:`
        attribute vec3 fire;
        varying vec2 p; varying float seed;
        void main(){
          p=vec2((fire.x-.5)*6.,fire.y*9.-1.25);
          seed=position.x*3.71+position.z*1.734;
          vec4 v=modelViewMatrix*vec4(position,1.);
          v.xy+=p*fire.z;
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`
        uniform float clock; uniform sampler2D noiseMap;
        varying vec2 p; varying float seed;
        void main(){
          float t=clock+seed,y=p.y;
          float x=p.x-.23*sin(2.7*t-y*2.)*smoothstep(.1,2.,y);
          vec2 uv=vec2(x*.32+seed,y*.21-t*.76);
          float n=texture2D(noiseMap,uv).r,m=texture2D(noiseMap,uv*1.76+vec2(.13*t,.27*t)).g;
          float h=y/(2.9+.26*sin(7.*t));
          float d=abs(x+(n-.42)*(.63+h))+.83*h+.37*(m-.5);
          float tongue=abs(x+.55*sin(1.7*y-t*4.)+.14)+h+.3*m;
          d=min(d,tongue);
          float flame=(1.-smoothstep(.64,.89,d))*smoothstep(-.27,.12,y);
          float core=1.-smoothstep(.1,.8,d+.23*h);
          vec3 heat=mix(vec3(1.,.15,.01),vec3(1.,.85,.13),core);
          heat+=vec3(.1,.37,.93)*smoothstep(.67,.94,core);
          float glow=.58*max(0.,1.-length(vec2(p.x*.36,(y-.98)*.43)));
          float drift=p.x-.17*(y-2.)-.4*sin(1.6*t-1.4*y);
          float fog=texture2D(noiseMap,vec2(drift*.33+seed,y*.19-t*.32)).r;
          float billow=.53+.34*sin(y*3.3-t*4.6+n*4.)+.65*fog;
          float smoke=smoothstep(1.65,3.1,y)*(1.-smoothstep(3.65,7.56,y))*
            (1.-smoothstep(.1,1.55,abs(drift)+(.48-fog)*1.7))*clamp(billow,.22,1.)*.64;
          float u=fract(t*.84),v=fract(.73*t+.52);
          float ember=1.-smoothstep(.035,.132,min(length(vec2(x-.58*sin(t*4.),(y-5.5*u)*.49)),
            length(vec2(x+.86*cos(t*2.),(y-3.7*v)*.48))));
          vec3 ash=mix(vec3(.22,.18,.18),vec3(.62,.6,.55),smoothstep(2.4,5.7,y)+fog*.16);
          vec3 col=mix(ash,vec3(1.,.29,.028),glow/(glow+smoke+.001));
          gl_FragColor=vec4(mix(mix(col,heat,flame),vec3(1.,.84,.34),ember),
            min(1.,max(ember,smoke+glow+flame)));
        }`,
      transparent:true,depthWrite:false
    }));
    const flames=new THREE.Mesh(geo,mat);flames.renderOrder=1;world.add(flames);
  }
  return {routes,jungleSteps,outerTrees,footpaths,paint,gravel,riverStones,architecture};
})();
