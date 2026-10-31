/* Mission UI owns its listeners; scene restart aborts the previous binding. */
(function(root){
  const $ = id => document.getElementById(id);
  const titles = {briefing:'行动简报',approach:'前往中央终端',upload:'守住中继站',extract:'前往撤离点',won:'上传完成 · 撤离成功',lost:'信号中断 · 行动失败'};
  function time(ms){const s=Math.floor(ms/1000);return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
  function bind(scene){
    const controller=new AbortController(), options={signal:controller.signal};
    const on=(node,event,fn)=>node.addEventListener(event,fn,options);
    on($('relay-primary'),'click',()=>{
      if(scene.mission.phase==='briefing')scene.startMission();
      else if(scene.mission.paused)scene.pauseMission(false);
      else scene.scene.restart();
    });
    on($('relay-pause'),'click',()=>scene.pauseMission(true));
    on($('relay-help'),'click',()=>scene.pauseMission(true,true));
    on(document,'keydown',e=>{
      if(e.key==='Escape'&&!e.repeat){e.preventDefault();scene.pauseMission(!scene.mission.paused);}
      // Keep keyboard navigation inside a visible modal, without global key traps.
      if(e.key==='Tab'&&!$('relay-modal').hidden){
        const nodes=[...$('relay-modal').querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),summary')]
          .filter(node=>node.getClientRects().length);
        const first=nodes[0],last=nodes.at(-1),active=document.activeElement;
        if(e.shiftKey && (active===first||!nodes.includes(active))){e.preventDefault();last.focus();}
        else if(!e.shiftKey && (active===last||!nodes.includes(active))){e.preventDefault();first.focus();}
      }
    });
    on(window,'blur',()=>scene.pauseMission(true));
    on(document,'visibilitychange',()=>{if(document.hidden)scene.pauseMission(true);});
    document.querySelectorAll('[data-game-ui]').forEach(node=>{
      on(node,'pointerdown',e=>e.stopPropagation());
      on(node,'focusin',()=>scene.releaseInput());
    });
    scene.events.once('shutdown',()=>controller.abort());
    $('relay-primary').disabled=false;
    update(scene);
  }
  function update(scene){
    const s=scene.mission, modal=s.phase==='briefing'||s.paused||['won','lost'].includes(s.phase);
    const wasHidden=$('relay-modal').hidden;
    $('relay-modal').hidden=!modal;
    $('relay-hud').hidden=modal;
    $('relay-keys').hidden=modal;
    if(modal){
      $('relay-kicker').textContent=s.phase==='briefing'?'OPERATION 07 / 单人任务':s.paused?'TACTICAL PAUSE / 世界已暂停':'MISSION REPORT / 行动结算';
      $('relay-title').textContent=s.phase==='briefing'?'霓虹中继站':s.paused?'行动暂停':s.phase==='won'?'任务完成':'行动失败';
      $('relay-description').textContent=s.phase==='briefing'?'接管中央终端，挡住无人机的反扑。数据上传完成后，前往北侧平台撤离。':s.paused?'暂停期间不会移动、受伤或推进上传。点击继续行动后返回游戏。':s.phase==='won'?'数据已安全送出。中继站重新上线，干得漂亮。':'无人机切断了你的行动。利用设备掩护，看到红色瞄准线时横向移动。';
      $('relay-primary').textContent=s.phase==='briefing'?'开始行动  →':s.paused?'继续行动  →':'重新行动  ↻';
      $('relay-briefing').hidden=s.phase!=='briefing';
      $('relay-controls').hidden=['won','lost'].includes(s.phase);
      $('relay-result').hidden=!['won','lost'].includes(s.phase);
      $('relay-result').textContent=`行动用时 ${time(s.elapsed)}　·　击破 ${s.kills} / 10　·　剩余生命 ${s.hp}`;
      $('relay-short-label').textContent=s.phase==='briefing'?'一次短途行动，一条清晰目标。':'准备好后，重新接入。';
      if(wasHidden) $('relay-primary').focus({preventScroll:true});
    }
    $('relay-hp').textContent=String(s.hp);
    $('relay-health-fill').style.width=`${s.hp}%`;
    $('relay-health').setAttribute('aria-valuenow',String(s.hp));
    $('relay-health').classList.toggle('low-health',s.hp<=30);
    $('relay-objective').textContent=titles[s.phase];
    $('relay-timer').textContent=time(s.elapsed);
    $('relay-stage').textContent=s.phase==='approach'?'01 / 接入':s.phase==='upload'?'02 / 上传':'03 / 撤离';
    const distance=Math.round((scene.objectiveDistance?.()||0)/10);
    $('relay-detail').textContent=s.phase==='approach'?`沿青色导线前进 · 目标 ${distance} m`:s.phase==='extract'?`北侧撤离平台已解锁 · ${distance} m`:
      s.remaining?`入侵 ${s.wave} / 2 · 剩余 ${s.remaining} 架 · 上传 ${Math.floor(s.upload/600)}%`:
      s.wave<2?`下一轮入侵 ${Math.ceil(s.between/1000)} 秒后抵达`:`无人机已清除 · 上传 ${Math.floor(s.upload/600)}%`;
    $('relay-upload').hidden=s.phase!=='upload';
    $('relay-upload-fill').style.width=`${Math.min(100,s.upload/600)}%`;
    $('relay-dash').textContent=scene.dashReadyAt>scene.simulationTime?`冲刺 ${(Math.max(0,scene.dashReadyAt-scene.simulationTime)/1000).toFixed(1)}s`:'冲刺就绪';
    $('relay-prompt').hidden=modal||s.phase!=='approach'||scene.objectiveDistance()>150;
    $('relay-toast').hidden=modal||scene.simulationTime>=scene.toastUntil;
    $('relay-toast').textContent=scene.toastText||'';
    $('relay-hud').classList.toggle('hurt',s.invulnerable>500);
  }
  root.NeonRelayUI={bind,update};
})(globalThis);
