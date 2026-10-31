/* Read-only final audit; writes one new report, never replaces evidence or images. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),base='references/silverwolf/review';
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),'utf8'));
const hash=file=>createHash('sha256').update(fs.readFileSync(path.join(ROOT,file))).digest('hex');
const out=process.argv[2];assert.ok(out,'Usage: node tools/verify_body_registration_package.cjs NEW_JSON_FILE');
const checks=[],evidence=[];
const check=(id,pass,detail)=>checks.push({id,pass:Boolean(pass),detail});
for(const [folder,count] of [['registration_browser_20260913_v2',60],['registration_player_20260913_v2',66],
  ['registration_events_20260913_v1',46],['registration_lab_20260913_v1',46],
  ['registration_travel_20260913_v1',62],['registration_motion_20260913_v1',46]]){
  const file=`${base}/${folder}/report.json`,r=read(file);
  check(`${folder}:complete_and_passed`,r.protocols.length===2&&r.summary.checks===count&&r.summary.failed.length===0&&!r.error);
  const mismatch=Object.entries(r.sourceHashes).filter(([p,expected])=>hash(`public/${p}`)!==expected).map(x=>x[0]);
  check(`${folder}:sources_match_current`,mismatch.length===0,mismatch);
  evidence.push({file,sha256:hash(file),checks:count});
}
const frozen=`${base}/polish_runtime_20260913_v14`,baseline=read(`${frozen}/baseline.json`),manifest=read(`${frozen}/snapshot_manifest.json`);
check('frozen_baseline_passed',baseline.summary.checks===82&&baseline.summary.failed.length===0);
const broken=manifest.filter(row=>hash(`${frozen}/snapshot/${row.path}`)!==row.sha256).map(x=>x.path);
check('entire_snapshot_integrity',broken.length===0,{files:manifest.length,broken});
const pub=manifest.filter(row=>row.path.startsWith('public/'));
function list(dir){return fs.readdirSync(path.join(ROOT,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(`${dir}/${e.name}`):[`${dir}/${e.name}`]);}
const currentFiles=list('public').sort();
check('current_public_matches_frozen_version',pub.length===currentFiles.length&&pub.every(row=>hash(row.path)===row.sha256),{files:pub.length});
const previous=`${base}/polish_runtime_20260913_v13`,oldManifest=read(`${previous}/snapshot_manifest.json`);
const pngs=oldManifest.filter(row=>row.path.startsWith('public/')&&row.path.endsWith('.png'));
const currentPngs=currentFiles.filter(p=>p.endsWith('.png'));
check('all_142_public_pngs_unchanged_no_added_or_deleted_pngs',pngs.length===142&&pngs.length===currentPngs.length&&pngs.every(row=>hash(row.path)===row.sha256),{count:pngs.length});
const runtime='public/assets/data/silverwolf_runtime_v1.json',old=read(`${previous}/snapshot/${runtime}`),current=read(runtime),without=structuredClone(current);
delete without.runBodyRegistrations;
let equal=false;try{assert.deepEqual(without,old);equal=true;}catch{}
check('only_runtime_config_delta_is_horizontal_registration',equal);
check('seven_directions_28_frames_right_down_untouched',Object.keys(current.runBodyRegistrations).length===7
  &&Object.values(current.runBodyRegistrations).reduce((n,e)=>n+e.anchorXs.length,0)===28&&!current.runBodyRegistrations.down_right);
const landmarkFile='tools/character_registration_landmarks_20260913.json',landmarks=read(landmarkFile);
check('runtime_matches_reviewed_landmarks_and_source_hashes',Object.entries(current.runBodyRegistrations).every(([direction,e])=>
  e.landmarksSha256===hash(landmarkFile)&&e.targetOffsetX===landmarks.directions[direction].targetOffsetX
  &&e.anchorXs.every((x,i)=>x===landmarks.directions[direction].points[i][0])
  &&e.sourceHashes.every((expected,i)=>hash(`public/assets/sprites/silverwolf/run/silverwolf_run_${direction}_${String(i).padStart(2,'0')}_${e.sourceVersion}.png`)===expected)));
const comparison=`${base}/registration_comparison_20260913_v1/report.json`,c=read(comparison);
check('visual_comparison_uses_same_current_images_and_config',c.afterConfigSha256===hash(runtime)
  &&c.beforeConfigSha256===hash(`${previous}/snapshot/${runtime}`)&&Object.entries(c.files).every(([p,expected])=>hash(`public/${p}`)===expected));
const logBase=`${base}/registration_20260913_after`,nodeLog=`${logBase}/node_tests.tap`,pythonLog=`${logBase}/python_tests.txt`;
const node=fs.readFileSync(path.join(ROOT,nodeLog),'utf8'),py=fs.readFileSync(path.join(ROOT,pythonLog),'utf8');
check('saved_node_tests_passed',/# tests 43\r?\n/.test(node)&&/# fail 0\r?\n/.test(node));
check('saved_python_tests_passed',/Ran 24 tests/.test(py)&&/\nOK\s*$/.test(py));
for(const file of [nodeLog,pythonLog,landmarkFile,comparison,`${frozen}/baseline.json`,`${frozen}/snapshot_manifest.json`])evidence.push({file,sha256:hash(file)});
const result={createdAt:new Date().toISOString(),scope:'Same public build and unchanged artwork. Horizontal manual registration only; no art acceptance.',checks,evidence,
  summary:{checks:checks.length,failed:checks.filter(c=>!c.pass).map(c=>c.id),browserChecks:408,nodeTests:43,pythonTests:24,unchangedPublicPngs:142}};
fs.writeFileSync(path.resolve(ROOT,out),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result.summary));if(result.summary.failed.length)process.exitCode=1;
