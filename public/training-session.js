/* Round bookkeeping has no dependency on Phaser or the DOM. */
(function(root){
  const combat=typeof module!=='undefined'&&module.exports?require('./relay-rules.js'):root.NeonRelayRules;
  const rules={
    initial:(mode='free',options={})=>({mode:['challenge','drone'].includes(mode)?mode:'free',phase:['challenge','drone'].includes(mode)?'briefing':'running',
      duration:mode==='challenge'?60000:0,countdown:['challenge','drone'].includes(mode)?3000:0,
      targetCount:[1,2,3].includes(Number(options.count))?Number(options.count):2,assisted:options.assisted===true,
      hp:100,damageTaken:0,invulnerable:0,
      elapsed:0,shots:0,hits:0,kills:0,resumePhase:null,reason:null}),
    reduce(state,event){
      if(event.type==='start'&&state.phase==='briefing')return {...state,phase:'countdown'};
      if(event.type==='pause'&&['running','countdown'].includes(state.phase))return {...state,phase:'paused',resumePhase:state.phase};
      if(event.type==='resume'&&state.phase==='paused')return {...state,phase:state.resumePhase,resumePhase:null};
      if(event.type==='end'&&state.phase!=='ended')return {...state,phase:'ended',resumePhase:null,reason:event.reason||'manual'};
      const delta=Number.isFinite(event.delta)?Math.max(0,event.delta):0;
      if(event.type==='tick'&&state.phase==='countdown'){
        const countdown=Math.max(0,state.countdown-delta);
        return {...state,countdown,phase:countdown===0?'running':'countdown'};
      }
      if(state.phase!=='running')return state;
      if(event.type==='tick'){
        const elapsed=state.duration?Math.min(state.duration,state.elapsed+delta):state.elapsed+delta;
        return {...state,elapsed,invulnerable:Math.max(0,state.invulnerable-delta),...(state.duration&&elapsed>=state.duration?{phase:'ended',reason:'timeout'}:{})};
      }
      if(event.type==='damage'&&state.mode==='drone'&&!state.assisted){
        const next=combat.damageState(state,event.amount);
        return {...next,damageTaken:state.damageTaken+state.hp-next.hp,...(next.hp===0?{phase:'ended',reason:'lost'}:{})};
      }
      if(event.type==='kill'&&state.mode==='drone'){
        const kills=Math.min(state.targetCount,state.kills+1);
        return {...state,kills,...(kills===state.targetCount?{phase:'ended',reason:'won'}:{})};
      }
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
      on($('training-pause'),'click',()=>scene.pauseTraining(scene.training.phase!=='paused'));
      on($('training-retry'),'click',()=>scene.restartTraining());
      on($('training-end'),'click',()=>scene.endTraining());
      on($('training-free'),'click',()=>scene.restartTraining('free'));
      on($('training-challenge'),'click',()=>scene.restartTraining('challenge'));
      on($('training-drone'),'click',()=>scene.restartTraining('drone'));
      const configure=()=>scene.restartTraining('drone',{count:Number($('training-drone-count').value),assisted:$('training-assisted').checked});
      on($('training-drone-count'),'change',configure);on($('training-assisted'),'change',configure);
      on($('training-start'),'click',()=>scene.startTraining());
      on(window,'blur',()=>scene.pauseTraining(true));
      on(document,'visibilitychange',()=>{if(document.hidden)scene.pauseTraining(true);});
      scene.events.once('shutdown',()=>controller.abort());
      this.update(scene);
    },
    update(scene){
      const s=scene.training;
      const challenge=s.mode==='challenge';
      const drone=s.mode==='drone',assisted=drone&&s.assisted?' · 无敌辅助':'';
      const title=drone?'无人机对练':challenge?'60 秒射击挑战':'自由练习';
      $('training-phase').textContent=(s.phase==='ended'?(s.reason==='won'?'对练完成':s.reason==='lost'?'对练失败':s.reason==='timeout'?'挑战完成':s.mode!=='free'?'本轮已中止':'本轮结束'):
        s.phase==='paused'?`${title} · 已暂停`:s.phase==='briefing'?`${title} · 准备`:s.phase==='countdown'?`准备 · ${Math.ceil(s.countdown/1000)}`:title)+assisted;
      const seconds=challenge?`剩余 ${Math.ceil((s.duration-s.elapsed)/1000)} 秒`:`${Math.floor(s.elapsed/1000)} 秒`;
      $('training-stats').textContent=`${seconds} · 发射 ${s.shots} · 命中 ${s.hits} · 命中率 ${rules.accuracy(s)}% · 击破 ${s.kills}`;
      if(drone)$('training-stats').textContent+=` / ${s.targetCount} · 受伤 ${s.damageTaken} · 生命 ${s.hp}`;
      $('training-free').setAttribute('aria-pressed',String(s.mode==='free'));
      $('training-challenge').setAttribute('aria-pressed',String(challenge));
      $('training-drone').setAttribute('aria-pressed',String(drone));
      $('training-drone-options').hidden=!drone||s.phase!=='briefing';
      $('training-drone-count').value=String(s.targetCount);$('training-assisted').checked=s.assisted;
      $('training-start').hidden=s.phase!=='briefing';
      $('training-start').textContent=drone?'开始对练':'开始挑战';
      $('training-rules').hidden=s.phase!=='briefing';
      $('training-rules').textContent=drone?'击破全部无人机完成对练，生命归零则失败。红线预警会锁定位置，及时横移躲弹，也可利用掩体挡弹。固定步枪，支持移动、射击和冲刺；开始前倒计时3秒。':
        '60秒内尽量击破更多靶子。固定步枪、无限弹药；三处靶位各需命中3次，击破后原位恢复。移动、射击和冲刺可用，换枪及演示动作关闭。开始前倒计时3秒，暂停不扣时间。';
      $('training-pause').hidden=s.phase==='briefing';
      $('training-pause').textContent=s.phase==='paused'?'继续':'暂停';
      $('training-pause').disabled=s.phase==='ended';
      $('training-end').disabled=s.phase==='ended';
      $('training-retry').textContent=drone?'重新对练':challenge?'重新挑战':'重新开始';
      $('training-message').textContent=s.phase==='paused'?'世界与计时已暂停，点击继续。':s.phase==='briefing'?'准备好后点击开始。切换模式会重置本轮。':
        s.phase==='countdown'?'倒计时后开始；WASD 移动，鼠标瞄准，左键或空格射击，Shift 冲刺。':
        s.phase==='ended'?(s.reason==='won'?'全部无人机已击破。':s.reason==='lost'?'生命已耗尽，试试横移躲避预警。':s.reason==='timeout'?'60秒已到，成绩冻结。':s.reason==='lab'?'已进入动作实验室，本轮中止。':'已手动结束本轮。')+' 重新开始会恢复相同初始条件。':
        drone?'观察红线预警，横移躲弹；Esc 暂停，进入实验室会中止本轮。':challenge?'尽量击破更多靶子，同时提高命中率。Esc 暂停；进入实验室会中止挑战。':'Esc 暂停 · 枪械命中单独计分；进入动作实验室会结束本轮。';
    },
  };
})(globalThis);
