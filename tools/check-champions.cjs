// Run from the project root with node tools/check-champions.cjs.
const fs = require('node:fs'), assert = require('node:assert/strict');
const offline = fs.readFileSync('web/rift-arena.html','utf8').split('id="riftServer">')[1].split('</script>')[0];
for (const source of [fs.readFileSync('rift-server.js','utf8'),offline]) {
  const code=source.slice(source.indexOf('const SPEED'),source.indexOf('const server = http.createServer'));
  assert(code.length>10000);
  Function('assert',code+'\n('+test.toString()+')()')(assert);
}
function test(){
  const defs=JSON.parse(DEFS_MSG);
  assert.equal(defs.sp.length,84);
  const names=new Set(defs.sp.slice(0,72).map(a=>a.n));
  for(const a of defs.sp.slice(72)){assert(!names.has(a.n),a.n);names.add(a.n)}
  for(const ch of [7,8,9]){
    for(let slot=0;slot<4;slot++){
      const g=new Game(42);
      const h=g.addHuman({id:10},'player',ch,'support');
      const e=g.heroes.find(q=>q.team!==h.team);
      assert.equal(h.ch,ch);assert.equal(h.role,['mage','jungle','front'][ch-7]);
      const base=defs.ch[ch].book,i=base+slot;
      assert.equal(g.base(h),base);
      assert.equal(defs.sp[i].lv,slot===3?6:1);
      g.phase='play';g.t=20;
      Object.assign(h,{x:0,z:0,lvl:5});Object.assign(e,{x:i===77?6:5.5,z:0,hp:5000,maxhp:5000});
      const mana=h.mp;
      for(let j=0;j<84;j++)if(j<base||j>=base+3)g.cast(h,j,5,0,e.id);
      assert.equal(h.mp,mana);assert(h.cd.every(t=>!t));
      h.lvl=6;g.calc(h);
      g.cast(h,i,i===73?10:5,0,e.id);
      assert(h.mp<mana,'mana '+i);const paid=h.mp;assert(h.cd[i]>20);
      g.cast(h,i,5,0,e.id);assert.equal(h.mp,paid);
      if(i===77){assert(h.dash);h.x=11}
      if(i===78)e.x+=5;
      if(i===81){assert(h.sh[0]>0);g.dealDmg(e,h,100,'p')}
      if(i===82){assert(e.sunSeals.has(h.id));g.basicAttack(h,e)}
      for(let k=0;k<45;k++){g.t+=.05;g.tickProj(.05)}
      assert(e.hp<5000&&e.hp>0,'hit '+i);
      if(i===73)assert(e.root>g.t);
      if(i===82)assert(!e.sunSeals.has(h.id));
      if(i===83)assert(e.stun>g.t);
      assert(g.msg[h.team].some(a=>a.k==='sigil'&&a.i===i));
      assert.equal(g.msg[h.team].filter(a=>a.k==='cast'&&a.i===i).length,1);
      assert.equal(g.q.length,0);
    }
  }
  const g=new Game(9);g.phase='play';
  for(const h of g.heroes){
    const ch=({mage:7,front:9,jungle:8})[h.role];
    if(ch){h.ch=ch;h.lvl=9;g.calc(h)}
  }
  for(let i=0;i<1600;i++)g.tick(.05);
  assert(g.heroes.every(h=>Number.isFinite(h.hp+h.mp+h.x+h.z)));
  console.log('12 spells, role locks, level and cooldown gates, combat and 80 seconds of bot play passed');
}
