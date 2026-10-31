/* Player-facing copy and panels. Existing lab IDs/APIs remain available for audits. */
(function (root) {
  const directions = {right:'右',up_right:'右上',up:'上',up_left:'左上',left:'左',down_left:'左下',down:'下',down_right:'右下'};
  const stances = {unarmed:'徒手',primary:'步枪',secondary:'手枪',melee:'近战刀'};
  const actions = {
    idle_unarmed:'徒手站立',run_unarmed:'徒手奔跑',idle_armed_primary:'持步枪站立',run_armed_primary:'持步枪奔跑',
    shoot_stand_primary:'步枪射击',shoot_run_primary:'步枪移动射击',switch_to_primary:'切换步枪',
    idle_armed_secondary:'持手枪站立',run_armed_secondary:'持手枪奔跑',shoot_stand_secondary:'手枪射击',shoot_run_secondary:'手枪移动射击',
    switch_to_secondary:'切换手枪',switch_to_melee:'切换近战刀',idle_armed_melee:'持刀站立',run_armed_melee:'持刀奔跑',
    reload_primary:'步枪换弹演示',reload_secondary:'手枪换弹演示',melee_ready:'近战准备',melee_slash_1:'第一刀',melee_slash_2:'第二刀',
    melee_dash_slash:'突进斩',dash:'冲刺',hit_light:'轻受击',hit_heavy:'重受击',knockback:'击退演示',
    charged_shot_primary:'蓄力射击',aim_hold_primary:'步枪瞄准',aim_hold_secondary:'手枪瞄准',
    skill_cast_short:'短技能演示',skill_cast_long:'长技能演示',hack_interact:'骇入演示',interact:'交互演示',pickup:'拾取演示',
    holster_weapon:'收起武器',stop_skid:'急停演示',turn_in_place:'转向演示',stun_loop:'眩晕演示',downed:'倒地演示',death:'死亡',revive:'复活',
    ultimate_start:'大招起手演示',ultimate_loop:'大招持续演示',ultimate_end:'大招收尾演示',taunt:'挑衅演示',victory:'胜利演示',
    open_chest:'开箱演示',use_terminal:'终端演示'
  };
  const byId = id => document.getElementById(id);
  let bound = false;
  function releaseKeys() {
    const api = root.silverWolfActionDemo;
    for (const s of new Set([api?.getScene(),api?.getLiveScene()])) s?.releaseInput();
  }
  function setLabOpen(open) {
    byId('action-console').hidden = !open;
    byId('hud').hidden = !open;
    byId('lab-toggle').setAttribute('aria-expanded',String(open));
  }
  function returnToPlay() {
    root.silverWolfActionDemo?.stop();
    releaseKeys();
    setLabOpen(false);
    byId('game-root').focus({preventScroll:true});
  }
  function bind() {
    if (bound) return;
    bound = true;
    byId('lab-toggle').addEventListener('click',()=>{
      const open=byId('action-console').hidden;
      if (open) {releaseKeys();setLabOpen(true);byId('action-select').focus();}
      else returnToPlay();
    });
    byId('lab-close').addEventListener('click',returnToPlay);
    byId('return-play').addEventListener('click',returnToPlay);
    byId('guide-toggle').addEventListener('click',()=>{
      const open=byId('play-guide').hidden;
      byId('play-guide').hidden=!open;
      byId('guide-toggle').setAttribute('aria-expanded',String(open));
      byId('guide-toggle').textContent=open?'收起按键提示':'按键帮助';
      releaseKeys();
      byId('game-root').focus({preventScroll:true});
    });
    document.addEventListener('keydown',event=>{
      if (event.key==='Escape'&&!event.repeat) {
        event.preventDefault();
        const live=root.silverWolfActionDemo?.getLiveScene();
        if(root.silverWolfActionDemo?.getScene()?.isLab||!byId('action-console').hidden)returnToPlay();
        else if(live?.pauseTraining)live.pauseTraining(live.training.phase!=='paused');
        else returnToPlay();
      }
    });
    document.querySelectorAll('[data-game-ui]').forEach(element=>{
      element.addEventListener('pointerdown',event=>event.stopPropagation());
      element.addEventListener('focusin',releaseKeys);
    });
  }
  function update(scene, actionId) {
    byId('player-hp').textContent=String(Math.max(0,scene.hp));
    byId('player-weapon').textContent=stances[scene.state.stance] || scene.state.stance;
    byId('player-action').textContent=actions[actionId] || actionId;
    byId('player-hits').textContent=String(scene.hits);
    byId('mode-label').textContent=scene.isLab?'动作预览 · 实战已暂停':scene.training?.phase==='ended'?'本轮已结束':scene.training?.mode==='drone'?'无人机对练':scene.training?.mode==='challenge'?'射击挑战':'自由试玩';
    if(byId('training-controls'))byId('training-controls').hidden=scene.isLab;
    byId('mode-label').classList.toggle('is-preview',scene.isLab);
    byId('return-play').hidden=!scene.isLab;
    byId('player-notice').textContent=scene.isLab?'这里在展示指定动作，不受松开移动键控制；返回试玩后即可正常操作。':
      scene.training?.mode==='drone'?(scene.training.phase==='ended'?'本轮已结束。点击「重新对练」恢复状态，再试一次。':'观察红线预警，横移躲弹，利用掩体；击破全部无人机完成对练。'):
      scene.isDead?'角色已倒下。按 L 复活，再继续试玩。':scene.environmentReady?
        'WASD 移动 · 鼠标瞄准 · 左键射击。绕过掩体观察遮挡；靶子击破后原地恢复。':
        '向圆形训练靶射击，观察命中反馈。当前为角色动作原型，部分技能仅作演示。';
    if(scene.isLab) setLabOpen(true);
  }
  root.SilverWolfPlayerUI={bind,update,setLabOpen,returnToPlay,actionName:id=>actions[id]||id,directionName:id=>directions[id]||id};
  bind();
})(globalThis);
