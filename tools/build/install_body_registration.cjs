/* Mechanical metadata installation only. PNGs, Y origins, timing and physics stay untouched. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),file=path.join(ROOT,'public/assets/data/silverwolf_runtime_v1.json');
const bytes=fs.readFileSync(path.join(__dirname,'../data/character_registration_landmarks_20260913.json'));
const landmarks=JSON.parse(bytes),config=JSON.parse(fs.readFileSync(file,'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const approved=['right','up_right','up','up_left','left','down_left','down'];
assert.deepEqual(Object.keys(landmarks.directions),approved);
assert.equal(landmarks.method,'manual-mid-waist-horizontal-registration');
const registrations={};
for(const direction of approved){
  const entry=landmarks.directions[direction],variant=config.frameVariants.run[direction]||config.frameVariants.run.default;
  assert.equal(variant.count,4);assert.equal(variant.version,'restored_v1');
  assert.equal(entry.points.length,4);
  assert.ok(entry.points.every(p=>p.length===2&&p.every(n=>Number.isInteger(n)&&n>=0&&n<768)));
  const sourceHashes=entry.points.map((_,i)=>hash(fs.readFileSync(path.join(ROOT,
    `public/assets/sprites/silverwolf/run/silverwolf_run_${direction}_${String(i).padStart(2,'0')}_${variant.version}.png`))));
  registrations[direction]={sourceVersion:variant.version,method:landmarks.method,anchorXs:entry.points.map(p=>p[0]),
    targetOffsetX:entry.targetOffsetX,sourceHashes,landmarksSha256:hash(bytes),visualAccepted:false};
}
assert.ok(!config.runBodyRegistrations||JSON.stringify(config.runBodyRegistrations)===JSON.stringify(registrations),
  'Existing calibration differs; review and explicitly edit metadata instead of overwriting it');
config.runBodyRegistrations=registrations;
require('../build/build_runtime_config.cjs').generate(config);
if(process.argv.includes('--install'))fs.writeFileSync(file,JSON.stringify(config,null,2)+'\n');
console.log(JSON.stringify({installed:process.argv.includes('--install'),directions:approved.length,frames:28,
  landmarksSha256:hash(bytes),pngsWritten:0,yOriginsChanged:0,downRightChanged:false}));
