/* Read-only closeout verification; creates one new audit JSON, never replaces it. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),base='references/silverwolf/review';
const hash=file=>createHash('sha256').update(fs.readFileSync(path.join(ROOT,file))).digest('hex');
const read=file=>JSON.parse(fs.readFileSync(path.join(ROOT,file),'utf8'));
const out=process.argv[2];assert.ok(out,'Usage: node tools/verify_player_feedback_package.cjs NEW_JSON_FILE');
const checks=[],evidence=[];
function check(id,pass,detail){checks.push({id,pass:Boolean(pass),detail});}
for(const [folder,count] of [['player_experience_20260913_v1',66],['player_feedback_events_20260913_v1',46],
  ['player_feedback_lab_20260913_v1',46],['player_feedback_travel_20260913_v1',62],['player_feedback_motion_20260913_v2',46]]){
  const file=`${base}/${folder}/report.json`,r=read(file);
  check(`${folder}:complete_and_passed`,r.protocols.length===2&&r.summary.checks===count&&r.summary.failed.length===0&&!r.error);
  const mismatches=Object.entries(r.sourceHashes).filter(([p,expected])=>hash(`public/${p}`)!==expected).map(x=>x[0]);
  check(`${folder}:source_hashes_match_current`,mismatches.length===0,mismatches);
  evidence.push({file,sha256:hash(file),checks:count});
}
const frozen=`${base}/polish_runtime_20260913_v13`,baseline=read(`${frozen}/baseline.json`),manifest=read(`${frozen}/snapshot_manifest.json`);
check('frozen_baseline_passed',baseline.summary.checks===82&&baseline.summary.failed.length===0);
const broken=manifest.filter(row=>hash(`${frozen}/snapshot/${row.path}`)!==row.sha256).map(x=>x.path);
check('entire_snapshot_integrity',broken.length===0,{files:manifest.length,broken});
const publicRows=manifest.filter(row=>row.path.startsWith('public/'));
check('current_public_matches_frozen_version',publicRows.every(row=>hash(row.path)===row.sha256),{files:publicRows.length});
const assetFile=`${base}/player_asset_restore_20260913_v2/audit.json`,assets=read(assetFile);
check('asset_recovery_checks_passed',assets.summary.checks===138&&assets.summary.failed.length===0&&assets.summary.historicalPngsPreserved===106);
evidence.push({file:assetFile,sha256:hash(assetFile),checks:138});
const nodeLog=`${base}/player_experience_20260913_v1/node_tests.tap`,pythonLog=`${base}/player_experience_20260913_v1/python_tests_v2.txt`;
check('saved_node_tests_passed',/# tests 40\r?\n/.test(fs.readFileSync(path.join(ROOT,nodeLog),'utf8'))&&/# fail 0\r?\n/.test(fs.readFileSync(path.join(ROOT,nodeLog),'utf8')));
const py=fs.readFileSync(path.join(ROOT,pythonLog),'utf8');check('saved_python_tests_passed',/Ran 24 tests/.test(py)&&/\nOK\s*$/.test(py));
for(const file of [nodeLog,pythonLog,`${frozen}/baseline.json`,`${frozen}/snapshot_manifest.json`])evidence.push({file,sha256:hash(file)});
const result={createdAt:new Date().toISOString(),scope:'Same public build; snapshot plus actual test evidence. No visual acceptance promotion.',
  checks,evidence,summary:{checks:checks.length,failed:checks.filter(c=>!c.pass).map(c=>c.id),browserChecks:348,nodeTests:40,pythonTests:24,assetChecks:138}};
fs.writeFileSync(path.resolve(ROOT,out),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result.summary));if(result.summary.failed.length)process.exitCode=1;
