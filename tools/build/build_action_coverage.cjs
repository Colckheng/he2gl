// Build an explicit action x direction x compatible weapon audit matrix.
const fs = require('node:fs/promises');
const path = require('node:path');
const {reserveOutput} = require('../harness/capture_silverwolf_baseline.cjs');
const stances={unarmed:'none',primary:'compact_rifle',secondary:'tactical_pistol',melee:'combat_knife'};
async function main() {
  const [captureArg,outputArg,...extra]=process.argv.slice(2);
  if(!captureArg||!outputArg||extra.length) throw new Error('Usage: node tools/build_action_coverage.cjs CAPTURE_DIRECTORY NEW_OUTPUT_DIRECTORY');
  const capture=path.resolve(captureArg),out=path.resolve(outputArg);
  const report=JSON.parse(await fs.readFile(path.join(capture,'baseline.json'),'utf8'));
  const inventory=report.protocols[0].inventory;
  const rows=[];
  const missingStance={melee_recover:'melee',dash_armed_primary:'primary',dash_armed_secondary:'secondary'};
  const ids=[...new Set([...report.specActionIds,...Object.keys(inventory.actions)])];
  for(const id of ids) {
    const action=inventory.actions[id];
    const stance=action?.stance||missingStance[id];
    for(const direction of inventory.directions) for(const [name,weapon] of Object.entries(stances)) {
      if(stance!=='any'&&stance!==name) continue;
      const variant=inventory.variants.run[direction]||inventory.variants.run.default;
      const exact=inventory.staticBodyPoses?.[id]?.[direction];
      const standing=inventory.standingBodyPoses?.[direction]&&['idle','shoot','aim'].includes(action?.mode);
      const protocols={};
      for(const p of report.protocols) {
        const observed=[];
        for(const d of p.directions) for(const state of [d.running,d.standingFire,d.movingFire]) observed.push(state);
        for(const observation of p.observations) for(const state of [observation.pistol,observation.melee]) if(state) observed.push(state);
        const live=observed.find(state=>state.action===id&&state.direction===direction&&state.stance===name);
        const preview=p.actions.find(a=>a.id===id&&a.start.direction===direction&&a.start.stance===name);
        protocols[p.protocol]={liveInputObserved:Boolean(live),previewIdResolved:preview?preview.resolves:null};
      }
      rows.push({action:id,direction,stance:name,weapon,registered:Boolean(action),
        sharedRunFrameCount:exact||standing?0:variant.count,
        bodyResources:exact?'independent single neutral base':standing?'restored standing base':action?'shared run keyframes / procedural pose':'not registered',
        logicAcceptance:'not fully reviewed',visualAcceptance:'pending',protocols});
    }
  }
  await reserveOutput(out);
  const document={capture,created:new Date().toISOString(),matrixCells:rows.length,
    note:'Observed input or resolved preview ID is not full logic/visual acceptance. Null means not probed.',rows};
  await fs.writeFile(path.join(out,'matrix.json'),JSON.stringify(document,null,2)+'\n',{flag:'wx'});
  const header=['action','direction','stance','weapon','registered','source_run_frames','body_resources','file_live_observed','http_live_observed','file_preview_resolved','http_preview_resolved','logic_acceptance','visual_acceptance'];
  const csv=[header.join(','),...rows.map(r=>[r.action,r.direction,r.stance,r.weapon,r.registered,r.sharedRunFrameCount,
    r.bodyResources,r.protocols.file?.liveInputObserved,r.protocols.http?.liveInputObserved,
    r.protocols.file?.previewIdResolved??'NOT_PROBED',r.protocols.http?.previewIdResolved??'NOT_PROBED',r.logicAcceptance,r.visualAcceptance].join(','))].join('\n')+'\n';
  await fs.writeFile(path.join(out,'matrix.csv'),csv,{flag:'wx'});
  const observed=rows.filter(r=>Object.values(r.protocols).some(p=>p.liveInputObserved)).length;
  await fs.writeFile(path.join(out,'README.md'),`# 银狼动作覆盖矩阵\n\n来源：${capture}\n\n- 规格/登记动作合计：${ids.length}。\n- 方向：${inventory.directions.length}。\n- 按兼容姿态展开：${rows.length} 个单元格。\n- 有真实输入观测的单元格：${observed}；其他单元格明确保留未测试状态。\n- [完整 CSV](matrix.csv) / [JSON](matrix.json)。\n- 预览 ID 正确不等于逻辑完成；全部视觉验收保持 pending。\n- 缺少登记的规格动作：${report.missingSpecActions.join(', ')}。\n`,{flag:'wx'});
  console.log(JSON.stringify({out,cells:rows.length,observedLiveCells:observed}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
