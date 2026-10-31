const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../../public/character-3d.js');
const manifest = require('../../public/assets/data/silverwolf_relative_gaits.json');

test('collision displacement chooses the visible gait; start and release retain useful direction', () => {
  assert.equal(api.movementDirection({x:4,y:0},{x:1,y:1},'down'),'right');
  assert.equal(api.movementDirection({x:0,y:0},{x:-1,y:1},'right'),'down_left');
  assert.equal(api.movementDirection({x:0,y:0},{x:0,y:0},'up'),'up');
});

test('cold fallback stays on the same body and chooses the nearest loaded travel direction', () => {
  const loaded = new Set([
    manifest.clips.run_armed_primary.right.down.texture,
    manifest.clips.shoot_run_primary.right.up_right.texture,
    manifest.clips.run_armed_primary.up.right.texture,
  ]);
  const fallback = api.relativeFallback(manifest,'run_armed_primary','right','right',c=>loaded.has(c.texture));
  assert.equal(fallback.bodyDirection,'right');
  assert.equal(fallback.movementDirection,'up_right');
  assert.equal(api.relativeFallback(manifest,'run_armed_primary','left','right',c=>loaded.has(c.texture)),null);
});
