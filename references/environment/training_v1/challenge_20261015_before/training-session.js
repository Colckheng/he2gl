/* Round bookkeeping has no dependency on Phaser or the DOM. */
(function(root){
  const rules={
    initial:()=>({phase:'running',elapsed:0,shots:0,hits:0,kills:0}),
    reduce(state,event){
      if(event.type==='pause'&&state.phase==='running')return {...state,phase:'paused'};
      if(event.type==='resume'&&state.phase==='paused')return {...state,phase:'running'};
      if(event.type==='end'&&state.phase!=='ended')return {...state,phase:'ended'};
      if(state.phase!=='running')return state;
      if(event.type==='tick')return {...state,elapsed:state.elapsed+Math.max(0,event.delta)};
      if(event.type==='shot')return {...state,shots:state.shots+1};
      if(event.type==='hit')return {...state,hits:state.hits+1,kills:state.kills+(event.kill?1:0)};
      return state;
    },
    accuracy:s=>s.shots?Math.round(s.hits/s.shots*100):0,
  };
  root.TrainingSession=rules;
  if(typeof module!=='undefined'&&module.exports)module.exports=rules;
  const $=id=>document.getElementById(id);
  root.TrainingSessionUI={
    bind(scene){
      const controller=new AbortController();
      const on=(node,event,fn)=>node.addEventListener(event,fn,{signal:controller.signal});
      on($('training-pause'),'click',()=>scene.pauseTraining(scene.training.phase==='running'));
      on($('training-retry'),'click',()=>scene.restartTraining());
      on($('training-end'),'click',()=>scene.endTraining());
      on(window,'blur',()=>scene.pauseTraining(true));
      on(document,'visibilitychange',()=>{if(document.hidden)scene.pauseTraining(true);});
      scene.events.once('shutdown',()=>controller.abort());
      this.update(scene);
    },
    update(scene){
      const s=scene.training;
      $('training-phase').textContent={running:'自由练习',paused:'已暂停',ended:'本轮结束'}[s.phase];
      $('training-stats').textContent=`${Math.floor(s.elapsed/1000)} 秒 · 发射 ${s.shots} · 命中 ${s.hits} · 命中率 ${rules.accuracy(s)}% · 击破 ${s.kills}`;
      $('training-pause').textContent=s.phase==='paused'?'继续':'暂停';
      $('training-pause').disabled=s.phase==='ended';
      $('training-end').disabled=s.phase==='ended';
      $('training-message').textContent=s.phase==='paused'?'世界与计时已暂停，点击继续返回训练。':s.phase==='ended'?'成绩已冻结；重新开始会恢复角色、靶子和全部状态。':'Esc 暂停 · 枪械命中单独计分；进入动作实验室会结束本轮。';
    },
  };
})(globalThis);
