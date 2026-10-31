const test=require('node:test'),assert=require('node:assert/strict');
const motion=require('../../public/lab-motion.js'),config=require('../../public/assets/data/silverwolf_runtime_v1.json');
const start={x:1300,y:900},near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
test('eight directions have the same configured run speed, including diagonals',()=>{
  for(const direction of config.directions){const result=motion.advance(config,'run_unarmed',direction,0,1000,start);near(result.distance,315);assert.equal(result.blocked,false);}
  const diagonal=motion.advance(config,'run_unarmed','down_right',0,1000,start).position;
  near(diagonal.x-start.x,315/Math.SQRT2);near(diagonal.y-start.y,315/Math.SQRT2);
});
test('only the six run/shoot-run and two dash actions translate',()=>{
  let moving=0;
  for(const [id,def] of Object.entries(config.actions)){
    const result=motion.advance(config,id,'right',0,50,start);
    const speed=['run','shoot_run'].includes(def.mode)?315:['dash','melee_dash'].includes(def.mode)?860:0;
    near(result.distance,speed*.05);if(speed)moving++;
  }assert.equal(moving,8);
});
test('one-shot movement stops exactly at its duration for fine, coarse and late steps',()=>{
  for(const [id,distance] of [['dash',215],['melee_dash_slash',361.2]]){
    const coarse=motion.advance(config,id,'right',0,1000,start);near(coarse.distance,distance);
    let position={...start},total=0;
    for(let i=0;i<60;i++){const step=motion.advance(config,id,'right',i*1000/60,(i+1)*1000/60,position);position=step.position;total+=step.distance;}
    near(total,distance);near(position.x,coarse.position.x);
    near(motion.advance(config,id,'right',1000,1100,position).distance,0);
  }
});
test('stationary and backwards clocks never translate',()=>{
  for(const [from,to] of [[0,0],[400,400],[400,50]])assert.deepEqual(motion.advance(config,'run_unarmed','right',from,to,start).position,start);
});
test('nominal collider bounds stop the whole ray without sliding or wrapping',()=>{
  const bounds=motion.bounds(config),position={x:bounds.maxX-10,y:900};
  const result=motion.advance(config,'run_unarmed','down_right',0,1000,position);
  near(result.position.x,bounds.maxX);near(result.position.y,910);near(result.distance,10*Math.SQRT2);assert.equal(result.blocked,true);
  const again=motion.advance(config,'run_unarmed','down_right',1000,2000,result.position);
  near(again.distance,0);assert.equal(again.blocked,true);
  const away=motion.advance(config,'run_unarmed','left',2000,2100,result.position);near(away.distance,31.5);assert.equal(away.blocked,false);
  near(bounds.minX,17.6);near(bounds.maxX,2582.4);
});
test('boundary crossing is independent of time partitioning',()=>{
  const direct=motion.advance(config,'run_unarmed','down_right',0,10000,start);
  let position={...start},distance=0;
  for(let i=0;i<600;i++){const next=motion.advance(config,'run_unarmed','down_right',i*1000/60,(i+1)*1000/60,position);position=next.position;distance+=next.distance;}
  near(position.x,direct.position.x);near(position.y,direct.position.y);near(distance,direct.distance);
});
test('rules read configured values and never mutate input positions',()=>{
  const custom={...config,playerSpeed:100,dashSpeed:200},position=Object.freeze({...start});
  near(motion.advance(custom,'run_unarmed','right',0,1000,position).distance,100);
  near(motion.advance(custom,'dash','right',0,1000,position).distance,50);
  assert.deepEqual(position,start);
});
test('malformed motion requests are rejected',()=>{
  for(const args of [['missing','right',0,20,start],['run_unarmed','toString',0,20,start],['run_unarmed','right',NaN,20,start],
    ['run_unarmed','right',0,Infinity,start],['run_unarmed','right',-1,20,start],['run_unarmed','right',0,20,{x:NaN,y:0}]])assert.throws(()=>motion.advance(config,...args));
});
