/* Read-only candidate/source/runtime audit, with new-file-only evidence. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),base='references/silverwolf/review',out=process.argv[2];
assert.ok(out,'Usage: node tools/verify_right_stance_package.cjs NEW_JSON_FILE');
const read=p=>JSON.parse(fs.readFileSync(path.join(ROOT,p),'utf8'));
const hash=p=>createHash('sha256').update(fs.readFileSync(path.join(ROOT,p))).digest('hex');
const checks=[],evidence=[];const check=(id,pass,detail)=>checks.push({id,pass:Boolean(pass),detail});
for(const version of [1,2]){
  const dir=`${base}/right_stance_20260913_v${version}`,metadata=read(`${dir}/output_metadata.json`)[0];
  check(`candidate_${version}_original_hash_preserved`,hash(`${dir}/candidate.png`)===metadata.sha256);
  check(`candidate_${version}_rgb_rejection_recorded`,metadata.mode==='RGB'&&metadata.transparent_fraction===0&&metadata.size.every(n=>n===1254));
  evidence.push({file:`${dir}/prompt.md`,sha256:hash(`${dir}/prompt.md`)});
}
const batch=`${base}/right_stance_mask_20260913_v1`,recipeFile='tools/right_stance_masks_20260913_v1.json';
const report=read(`${batch}/report.json`),recipe=read(recipeFile)[0],row=report.items[0];
check('recipe_hash_matches_frozen_processing',report.recipeHash===hash(recipeFile));
check('processing_tool_unchanged',report.scriptHash===hash('tools/restore_character_assets.py'));
check('source_and_byte_copy_preserved',hash(recipe.source)===recipe.sha256&&hash(`${batch}/sources/${recipe.name}`)===recipe.sha256);
check('mask_and_output_match_reviewed_hashes',hash(`${batch}/frames/${recipe.name}`)===row.outputHash&&hash(`${batch}/masks/${recipe.name}`)===row.maskHash);
check('no_resize_translation_or_global_edge_deletion',recipe.offset.every(n=>n===0)&&recipe.canvas.every(n=>n===1254)&&recipe.exterior_white_band===0&&(recipe.scale??1)===1);
const inspected=`${base}/right_stance_mask_inspect_20260913_v1`,inspection=read(`${inspected}/report.json`);
check('five_pixel_integrity_checks_passed',inspection.summary.checks===5&&inspection.summary.failed.length===0);
check('inspected_bytes_match_final_mask',inspection.imageSha256===row.outputHash&&inspection.maskSha256===row.maskHash&&inspection.sourceSha256===recipe.sha256);
const transition=`${base}/right_stance_transition_20260913_v1/report.json`,t=read(transition);
check('transition_preview_is_same_sources_and_current_config',Object.entries(t.sourceHashes).every(([p,h])=>hash(p)===h)
  &&t.configSha256===hash('public/assets/data/silverwolf_runtime_v1.json')&&t.registrationSha256===hash('tools/right_stance_review_registration_20260913.json'));
check('preview_has_no_runtime_promotion',t.runtimeModified===false&&t.registration.visualAccepted===false&&t.trace.length===50);
const frozen=`${base}/polish_runtime_20260913_v14`,manifest=read(`${frozen}/snapshot_manifest.json`);
function files(dir){return fs.readdirSync(path.join(ROOT,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(`${dir}/${e.name}`):[`${dir}/${e.name}`]);}
const current=files('public').sort(),previous=manifest.filter(r=>r.path.startsWith('public/'));
check('all_161_public_files_unchanged',current.length===previous.length&&previous.length===161&&previous.every(r=>hash(r.path)===r.sha256));
check('all_142_public_pngs_unchanged',previous.filter(r=>r.path.endsWith('.png')).length===142&&current.filter(r=>r.endsWith('.png')).length===142&&previous.filter(r=>r.path.endsWith('.png')).every(r=>hash(r.path)===r.sha256));
const pyLog=`${inspected}/python_tests.txt`,py=fs.readFileSync(path.join(ROOT,pyLog),'utf8');
check('28_python_tests_passed',/Ran 28 tests/.test(py)&&/\nOK\s*$/.test(py));
const nodeLog=`${inspected}/node_tests.tap`,node=fs.readFileSync(path.join(ROOT,nodeLog),'utf8');
check('43_node_tests_passed',/# tests 43\r?\n/.test(node)&&/# fail 0\r?\n/.test(node));
for(const file of [recipeFile,`${batch}/report.json`,`${inspected}/report.json`,transition,pyLog,nodeLog])evidence.push({file,sha256:hash(file)});
const audit={createdAt:new Date().toISOString(),scope:'New masked candidate only; current playable build unchanged.',checks,evidence,
  summary:{checks:checks.length,failed:checks.filter(c=>!c.pass).map(c=>c.id),nodeTests:43,pythonTests:28,runtimeModified:false}};
fs.writeFileSync(path.resolve(ROOT,out),JSON.stringify(audit,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(audit.summary));if(audit.summary.failed.length)process.exitCode=1;
