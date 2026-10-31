const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../../public/character-3d.js');
const config = require('../../public/assets/data/silverwolf_runtime_v1.json');
const manifest = require('../../public/assets/data/silverwolf_3d_actions.json');
const {validate3DManifest} = require('../build/build_runtime_config.cjs');

test('all 47 actions cover eight directions with a single render registration', () => {
  assert.equal(validate3DManifest(config, manifest), 376);
  const first = manifest.clips.idle_unarmed.down;
  for (const clips of Object.values(manifest.clips)) for (const clip of Object.values(clips)) {
    assert.equal(clip.displayScale, first.displayScale);
    assert.deepEqual(clip.origin, first.origin);
    const r = api.registration(config, clip);
    assert.ok(Math.abs(r.width * clip.displayScale - config.bodyCollider.width * config.playerScale) < 1e-8);
    assert.ok(Math.abs(r.height * clip.displayScale - config.bodyCollider.height * config.playerScale) < 1e-8);
    for (const axis of ['x','y']) assert.ok(Math.abs((r[axis] - clip.origin[axis] * clip.frameSize) * clip.displayScale
      - (config.bodyCollider.offset[axis] - config.origin[axis] * config.canvasSize) * config.playerScale) < 1e-8);
    const mission = api.registration(config, clip, 0);
    assert.ok(Math.abs((mission.y + mission.height / 2 - clip.origin.y * clip.frameSize) * clip.displayScale) < 1e-8);
  }
});

test('authored loops wrap and one-shot actions hold final frame forever', () => {
  for (const [action, clips] of Object.entries(manifest.clips)) for (const clip of Object.values(clips)) {
    assert.equal(api.frame(clip, 0), 0);
    for (let frame = 0; frame < clip.count; frame++) {
      const elapsed = frame / (clip.loop ? clip.count : clip.count - 1) * clip.cycleMs;
      assert.equal(api.frame(clip, elapsed), frame, `${action}/${frame}`);
    }
    assert.equal(api.frame(clip, clip.cycleMs * 100), clip.loop ? 0 : clip.count - 1, action);
  }
  assert.equal(manifest.clips.death.down.loop, false);
});

test('weapon sockets use logical canvas, exported root and actual display scale', () => {
  const clip = manifest.clips.shoot_stand_primary.down_right;
  const player = {x: 111, y: 222};
  assert.deepEqual(api.point(clip, player, {x: clip.origin.x * 768, y: clip.origin.y * 768}), player);
  const p = api.point(clip, player, {x: clip.origin.x * 768 + 50, y: clip.origin.y * 768 - 100});
  const sourceToWorld = clip.displayScale * clip.frameSize / clip.logicalSize;
  assert.ok(Math.abs(p.x - player.x - 50 * sourceToWorld) < 1e-8);
  assert.ok(Math.abs(p.y - player.y + 100 * sourceToWorld) < 1e-8);
});

test('loader bounds requests and cache, deduplicates work and protects live texture and afterimage', async () => {
  const items = new Map(), images = [];
  const first = manifest.clips.idle_unarmed.down;
  const fake = i => ({...first, texture: `test_${i}`, path: `test_${i}`, count: 12,
    frameSize:384, packedFrame:undefined, columns:4});
  let protectedKeys = [];
  const cache = new api.Cache({exists: key => items.has(key), addSpriteSheet: (key) => items.set(key, true), remove: key => items.delete(key)},
    {clips: {idle_unarmed: {down: fake(0)}}}, {limit: 3, concurrent: 2, protectedKeys: () => protectedKeys,
      imageFactory: () => { const image = {width: 1536, height: 1152}; images.push(image); return image; }});
  const p0 = cache.request(fake(0)), p1 = cache.request(fake(1)), p2 = cache.request(fake(2));
  assert.equal(images.length, 2); assert.equal(cache.request(fake(1)), p1);
  images[0].onload(); assert.equal(images.length, 3);
  images[1].onload(); images[2].onload(); await Promise.all([p0, p1, p2]);
  protectedKeys = ['test_1'];
  const p3 = cache.request(fake(3)); images[3].onload(); await p3;
  assert.equal(cache.status().loaded, 3);
  assert.ok(items.has('test_0') && items.has('test_1') && items.has('test_3'));
  assert.ok(!items.has('test_2'));
  const p4 = cache.request(fake(4)); images[4].onerror(); await assert.rejects(p4, /Could not load/);
  assert.equal(cache.status().pending, 0); assert.deepEqual(cache.status().failed, ['test_4']);
});

test('loader rejects wrong sheet dimensions before adding texture', async () => {
  let image, added = false;
  const cache = new api.Cache({exists: () => false, addSpriteSheet: () => {added = true;}}, manifest,
    {imageFactory: () => (image = {width: 768, height: 768})});
  const pending = cache.request(manifest.clips.idle_unarmed.down);
  image.onload(); await assert.rejects(pending, /dimensions/); assert.equal(added, false);
});

test('manifest rejects incomplete directions, drifting scale and looping death', () => {
  for (const mutate of [m => delete m.clips.death.up, m => m.clips.death.up.loop = true,
    m => m.clips.run_unarmed.up.displayScale *= 1.1, m => m.clips.run_unarmed.up.origin.y = .8]) {
    const bad = structuredClone(manifest); mutate(bad); assert.throws(() => validate3DManifest(config, bad));
  }
});

test('gait advances by actual distance and preserves normalized phase across direction durations', () => {
  for (const stance of ['unarmed','primary','secondary','melee']) {
    for (const action of api.locomotionActions(stance)) assert.ok(manifest.clips[action], `${stance}/${action}`);
  }
  const horizontal = {cycleMs:610,locomotion:{stridePixels:192.15}};
  const vertical = {cycleMs:305,locomotion:{stridePixels:96.075}};
  let phase = api.advancePhase(.25, horizontal.locomotion.stridePixels/4, horizontal,315);
  assert.ok(Math.abs(phase-.5)<1e-10);
  phase = api.advancePhase(phase,0,vertical,315);
  assert.equal(phase,.5);
  phase = api.advancePhase(phase,vertical.locomotion.stridePixels/8,vertical,315);
  assert.ok(Math.abs(phase-.625)<1e-10);
});

test('stop selects circular nearest entry pose, stays in its variant and holds its last frame', () => {
  const stop={cycleMs:120,framesPerVariant:7,startingPhases:Array.from({length:8},(_,i)=>i/8)};
  assert.equal(api.stopVariant(stop,.98),0);
  assert.equal(api.stopVariant(stop,.49),4);
  for(let variant=0;variant<8;variant++) {
    assert.equal(api.stopFrame(stop,variant,0),variant*7);
    assert.equal(api.stopFrame(stop,variant,60),variant*7+3);
    assert.equal(api.stopFrame(stop,variant,9999),variant*7+6);
  }
});

test('current stance idle/run remain pinned while unrelated action sheets can be evicted', async () => {
  const items=new Map(),images=[];
  const fake=(texture)=>({texture,path:texture,count:12,frameSize:384});
  const m={clips:{idle_unarmed:{down:fake('base')},idle_armed_primary:{down:fake('idle')},
    run_armed_primary:{down:fake('run')},taunt:{down:fake('taunt')}}};
  const cache=new api.Cache({exists:k=>items.has(k),addSpriteSheet:k=>items.set(k,true),remove:k=>items.delete(k)},m,
    {limit:3,concurrent:8,imageFactory:()=>{const image={width:1536,height:1152};images.push(image);return image;}});
  const loaded=cache.initial();images.forEach(i=>i.onload());await loaded;
  assert.deepEqual(new Set(items.keys()),new Set(['base','idle','run']));
  const extra=cache.request(m.clips.taunt.down);images.at(-1).onload();await extra;
  assert.ok(items.has('run')&&items.has('idle')&&items.has('base'));
  assert.equal(items.size,3);
});

test('trimmed HD atlas preserves full source canvas and individual frame rectangles', async () => {
  const c={texture:'hd',path:'hd.png',frameSize:768,count:56,columns:7,
    packedFrame:{x:112,y:156,width:544,height:512}};
  let image, atlas;
  const cache=new api.Cache({exists:()=>false,addAtlasJSONArray:(key,source,data)=>{atlas=data;},remove:()=>{}},
    {clips:{idle_unarmed:{}}},{imageFactory:()=>image={width:3808,height:4096}});
  const pending=cache.request(c);image.onload();await pending;
  assert.equal(atlas.frames.length,56);
  for(const [i,f] of atlas.frames.entries()) {
    assert.deepEqual(f.sourceSize,{w:768,h:768});
    assert.deepEqual(f.spriteSourceSize,{x:112,y:156,w:544,h:512});
    assert.deepEqual(f.frame,{x:i%7*544,y:Math.floor(i/7)*512,w:544,h:512});
    assert.equal(f.filename,String(i));assert.equal(f.trimmed,true);
  }
});

test('doubling native pixels preserves world collider, display span and weapon sockets', () => {
  const old={...manifest.clips.run_armed_primary.down,frameSize:384,displayScale:1.0926829268292684};
  const hd={...old,frameSize:768,displayScale:old.displayScale/2,
    packedFrame:{x:224,y:172,width:310,height:388}};
  assert.equal(hd.frameSize*hd.displayScale,old.frameSize*old.displayScale);
  const p={x:123,y:456},socket={x:444,y:411};
  assert.deepEqual(api.point(old,p,socket),api.point(hd,p,socket));
  const a=api.registration(config,old,0),b=api.registration(config,hd,0);
  for(const key of ['width','height','x','y']) assert.ok(Math.abs(a[key]*old.displayScale-b[key]*hd.displayScale)<1e-8);
});
