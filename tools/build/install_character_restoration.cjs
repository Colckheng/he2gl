/* Installs only the hash-locked, visually reviewed batch. Never overwrites PNGs. */
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const batch=path.join(root,'references/silverwolf/review/player_asset_restore_20260913_v2');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=fs.readFileSync(path.join(batch,'report.json'));
assert.equal(hash(bytes),'27819b3cf4b1d78698e1a4ad516ecf8447cd69a479bcd4ec5a6d0c747ae4622d','Unreviewed restoration report');
const report=JSON.parse(bytes);
assert.equal(report.items.length,36);
// Manually estimated midpoint of planted shoe soles, in the output canvas.
// Origins place this point at the existing shadow (world y+48), not a bbox fit.
const soles={down:[384,699],right:[403,668],up:[384,697],left:[384,668],
  down_right:[426,645],up_right:[320,625],up_left:[346,545],down_left:[328,572]};
const poses={};
const copies=report.items.map(item=>{
  assert.equal(hash(fs.readFileSync(path.join(root,item.source))),item.sha256,'Source changed');
  const source=path.join(batch,'frames',item.name),bytes=fs.readFileSync(source);
  assert.equal(hash(bytes),item.outputHash,'Reviewed output changed');
  const match=/^silverwolf_(run|idle)_([a-z_]+)_\d{2}_restored_v1\.png$/.exec(item.name);
  assert.ok(match,'Invalid restoration filename');
  const [,kind,direction]=match;
  const relative=`assets/sprites/silverwolf/${kind}/${item.name}`;
  const destination=path.join(root,'public',relative);
  if(fs.existsSync(destination))assert.equal(hash(fs.readFileSync(destination)),item.outputHash,'Refusing PNG overwrite');
  if(kind==='idle')poses[direction]={texture:`idle_standing_${direction}_0`,path:relative,sha256:item.outputHash,
    origin:{x:soles[direction][0]/768,y:(soles[direction][1]-150)/768},stage:'restored-standing-base',visualAccepted:false,
    note:'Source-restored planted base for idle/standing fire/aim; no authored breathing or weapon-arm animation.',
    registrationNote:`Manual sole midpoint ${soles[direction].join(',')}; collider offset compensates origin. No silhouette fitting.`};
  return {source,destination};
});
if(process.argv.includes('--install')){
  for(const {source,destination} of copies)if(!fs.existsSync(destination))fs.copyFileSync(source,destination,fs.constants.COPYFILE_EXCL);
  const file=path.join(root,'public/assets/data/silverwolf_runtime_v1.json');
  const config=JSON.parse(fs.readFileSync(file,'utf8'));
  config.frameVariants.run.default.version='restored_v1';
  config.standingBodyPoses=poses;
  config.delivery.bodySource='source-restored crisp run keyframes; planted standing bases; procedural action placeholders';
  fs.writeFileSync(file,JSON.stringify(config,null,2)+'\n');
}
console.log(JSON.stringify({mode:process.argv.includes('--install')?'installed':'validated',assets:copies.length,standingDirections:Object.keys(poses)}));
