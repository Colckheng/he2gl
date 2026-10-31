const test=require('node:test'),assert=require('node:assert/strict');
const T=require('../../public/training-session.js'),R=require('../../public/relay-rules.js');
const running=options=>T.reduce(T.reduce(T.initial('drone',options),{type:'start'}),{type:'tick',delta:3000});
test('drone damage shares mission cooldown, freezes when paused and ends on lethal damage',()=>{
  let s=running({count:2});s=T.reduce(s,{type:'damage',amount:12});
  assert.equal(s.hp,88);assert.equal(s.damageTaken,12);assert.equal(s.invulnerable,750);
  assert.deepEqual(T.reduce(s,{type:'damage',amount:12}),s);
  const paused=T.reduce(s,{type:'pause'});assert.deepEqual(T.reduce(paused,{type:'damage',amount:99}),paused);
  s=T.reduce(s,{type:'tick',delta:750});s=T.reduce(s,{type:'damage',amount:999});
  assert.equal(s.hp,0);assert.equal(s.damageTaken,100);assert.equal(s.reason,'lost');
  assert.deepEqual(T.reduce(s,{type:'kill'}),s);
});
test('assistance is explicit and preserved by configured retry; victory requires every drone',()=>{
  let s=running({count:3,assisted:true});assert.deepEqual(T.reduce(s,{type:'damage',amount:12}),s);
  s=T.reduce(s,{type:'kill'});s=T.reduce(s,{type:'kill'});assert.equal(s.phase,'running');
  s=T.reduce(s,{type:'kill'});assert.equal(s.reason,'won');assert.equal(s.kills,3);
  assert.equal(T.initial('drone',{count:s.targetCount,assisted:s.assisted}).assisted,true);
  assert.equal(T.initial('drone',{count:99}).targetCount,2);
});
test('expanded arena is twice as wide and 1.5 times as deep with valid enemy routes',()=>{
  require('../../public/assets/world/training-v1/manifest.js');
  const L=require('../../public/training-environment.js').makeLayout(globalThis.SILVERWOLF_TRAINING_ASSETS);
  assert.equal(L.floor.w,2560);assert.equal(L.floor.h,960);
  const arena={bounds:L.bounds,obstacles:L.objects.map(o=>o.footprint)};
  for(const start of [{x:1300,y:880},{x:1860,y:1080},{x:650,y:1500}]){
    const route=R.route(start,L.spawn,36,arena);assert.ok(route.length);
    let previous=start;for(const next of route){for(const r of arena.obstacles)assert.equal(R.segmentRect(previous,next,r,34),null);previous=next;}
  }
});
test('shared hostile projectile sweep stops at cover before player and respects paused play',()=>{
  const Scene=require('../../public/drone-combat.js')(class {}),s=new Scene();
  const environment=require('../../public/training-environment.js');
  const L=environment.makeLayout(globalThis.SILVERWOLF_TRAINING_ASSETS),r=L.objects.find(o=>o.id==='cover-a').cover;
  let damage=0,playing=true;
  Object.assign(s,{targets:[],warningOverlay:{clear(){}},player:{x:r.x+r.w+50,y:r.y+35},
    dronePlaying:()=>playing,droneDamage:()=>damage++,droneCover:(a,b,p)=>environment.firstCover(L.objects,a,b,p)?.t??null});
  const bullet=()=>({x:r.x-50,y:r.y+10,vx:5000,vy:0,life:1000,bornAt:0,setPosition(x,y){this.x=x;this.y=y;},destroy(){this.destroyed=true;}});
  s.enemyShots=[bullet()];s.updateDrones(100,100);assert.equal(damage,0);assert.equal(s.enemyShots.length,0);
  s.droneCover=()=>null;s.enemyShots=[bullet()];s.updateDrones(100,100);assert.equal(damage,1);assert.equal(s.enemyShots.length,0);
  playing=false;s.enemyShots=[bullet()];s.updateDrones(100,100);assert.equal(damage,1);assert.equal(s.enemyShots[0].x,r.x-50);
});
