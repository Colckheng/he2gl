/* Blender modules retain their ground anchor and one shared display scale. */
(function (root) {
  const G = typeof module !== 'undefined' && module.exports ? require('./action-rules.js') : root.SilverWolfRules;
  const withDrones = typeof module !== 'undefined' && module.exports ? require('./drone-combat.js') : root.withDroneCombat;
  const depth = y => 100 + y / 10;
  const translated = (r, x, y) => ({ x:r.x+x, y:r.y+y, w:r.w, h:r.h });

  function makeLayout(manifest) {
    const a=manifest.modules, fw=a.floor.footprint.w, fh=a.floor.footprint.h;
    const floor={x:1300-fw*4,y:790,w:fw*8,h:fh*6}, objects=[];
    const place=(id,kind,x,y)=> {
      const m=a[kind];
      objects.push({id,kind,x,y,footprint:translated(m.footprint,x,y),
        cover:translated(m.coverRect||m.footprint,x,y),baseline:y+m.occlusionY});
    };
    const nw=a.wall_north.footprint, ww=a.wall_west.footprint;
    for(let i=0;i<Math.ceil(floor.w/nw.w);i++)
      place(`north-${i}`,'wall_north',floor.x+i*nw.w-nw.x,floor.y-nw.y-nw.h);
    for(let i=0;i<Math.ceil(floor.h/ww.h);i++)
      place(`west-${i}`,'wall_west',floor.x-ww.x-ww.w,floor.y+i*ww.h-ww.y);
    place('cover-a','cover',1300-fw*1.5,floor.y+fh*2.5);
    place('cover-b','cover',1300+fw*1.5,floor.y+fh*3.3);
    place('cover-c','cover',1300-fw*3,floor.y+fh*4.8);
    place('cover-d','cover',1300+fw*3,floor.y+fh*2);
    place('console-a','console',floor.x+floor.w-fw*.6,floor.y+fh*1.8);
    return {floor,objects,bounds:{...floor},spawn:{x:1300,y:floor.y+fh*1.9},
      targets:[{x:1300-fw*1.5,y:floor.y+fh*.95},{x:1300+fw*.35,y:floor.y+fh*1.0},
        {x:1300+fw*2.5,y:floor.y+fh*4}],tile:{w:fw,h:fh}};
  }
  function firstCover(objects,a,b,padding=0) {
    let result=null;
    for(const o of objects){
      const t=G.segmentRect(a,b,o.cover,padding);
      if(t!==null&&(!result||t<result.t))result={t,id:o.id};
    }
    return result;
  }
  const api={makeLayout,firstCover,depth};
  root.TrainingEnvironment=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;

  root.createTrainingEnvironmentScene = Base => class TrainingEnvironmentScene extends withDrones(Base) {
    init(data) {
      super.init(data);
      this.environmentReady=false;
      this.environmentLayout=makeLayout(root.SILVERWOLF_TRAINING_ASSETS);
      this.environmentSprites=[];
      this.environmentFailed=false;
      this.training=root.TrainingSession.initial(data?.trainingMode,data?.droneOptions);
      this.enemyShots=[];this.enemySequence=0;
      this.outcomeAnimationElapsed=0;
    }
    preload() {
      super.preload();
      this.load.on('loaderror',file=>{
        if(Object.values(root.SILVERWOLF_TRAINING_ASSETS.modules).some(a=>a.key===file.key))this.environmentFailed=true;
      });
      if(location.protocol!=='file:')for(const a of Object.values(root.SILVERWOLF_TRAINING_ASSETS.modules))
        this.load.image(a.key,a.path);
    }
    async loadFileProtocolTextures() {
      await super.loadFileProtocolTextures();
      await Promise.all(Object.values(root.SILVERWOLF_TRAINING_ASSETS.modules)
        .map(a=>this.textures.exists(a.key)?null:this.loadTextureImage(a.key,a.path)));
    }
    buildGame() {
      if(this.environmentFailed){this.show3DLoadError(new Error('训练场场景资源未加载完整，请刷新页面。'));return;}
      super.buildGame();
      const map=this.environmentLayout,b=map.bounds;
      this.physics.world.setBounds(b.x,b.y,b.w,b.h);
      this.physics.add.collider(this.player,this.environmentSolids);
      this.player.body.reset(map.spawn.x,map.spawn.y);
      this.cameras.main.setBounds(b.x-110,b.y-250,b.w+220,b.h+350);
      this.cameras.main.setFollowOffset(60,80).centerOn(map.spawn.x-60,map.spawn.y-80);
      this.cameras.main.roundPixels=false;
      this.footBefore={...map.spawn};
      this.environmentReady=true;
      root.TrainingSessionUI.bind(this);
      this.events.on('postupdate',this.resolveEnvironmentCollision,this);
      this.events.once('shutdown',()=>this.events.off('postupdate',this.resolveEnvironmentCollision,this));
      super.update(0,0);
      this.updateEnvironmentDepth();
      if(this.training.phase!=='running')this.freezeTraining();
    }
    setBodyRegistration(pose=null) {
      super.setBodyRegistration(pose);
      if(pose?.frameSize){
        const r=root.SilverWolf3DClips.registration(root.SILVERWOLF_CONFIG,pose,0);
        this.player.body.setSize(r.width,r.height,false).setOffset(r.x,r.y);
      }
    }
    drawArena() {
      const map=this.environmentLayout,a=root.SILVERWOLF_TRAINING_ASSETS.modules,f=map.floor;
      this.add.rectangle(1300,900,2600,1800,0x111925).setDepth(0);
      for(let row=0;row<f.h/map.tile.h;row++)for(let col=0;col<f.w/map.tile.w;col++){
        const m=a.floor,x=f.x+col*map.tile.w-m.footprint.x,y=f.y+row*map.tile.h-m.footprint.y;
        this.add.image(x,y,m.key).setOrigin(m.origin.x,m.origin.y).setScale(m.scale).setDepth(1);
      }
      const markings=this.add.graphics().setDepth(2);
      markings.lineStyle(2,0x91cbd1,.5).strokeRect(f.x+40,f.y+35,f.w-80,f.h-70);
      markings.lineStyle(2,0xd6bc72,.65);
      for(let i=0;i<(this.training.mode==='drone'?0:3);i++){
        const x=map.targets[i].x,y=map.targets[i].y;
        markings.strokeCircle(x,y,43);
        markings.lineBetween(x-46,y+54,x+46,y+54);
      }
      markings.lineStyle(3,0x77c5cb,.5).lineBetween(1300,f.y+map.tile.h*2.8,1300,f.y+map.tile.h*3.65);
      const label=(x,y,text,size=15)=>this.add.text(x,y,text,{fontFamily:'Arial, Microsoft YaHei, sans-serif',
        fontSize:`${size}px`,color:'#d9e5e9',resolution:Math.min(2,window.devicePixelRatio||1)}).setDepth(3);
      label(f.x+65,f.y+f.h-60,'SECTOR 01  /  训练区',18);
      label(1300-70,f.y+map.tile.h*3.1,'移动与掩体');
      if(this.training.mode!=='drone')map.targets.forEach((p,i)=>label(p.x-28,p.y+65,`靶位 0${i+1}`,12));
      this.warningOverlay=this.add.graphics().setDepth(370);
      this.environmentSolids=this.physics.add.staticGroup();
      for(const o of map.objects){
        const m=a[o.kind],r=o.footprint;
        if(m.castsRuntimeShadow){
          const shadow=this.add.graphics().setDepth(3.5);
          shadow.fillStyle(0x0b111c,.10).fillRoundedRect(r.x-8,r.y+5,r.w+20,r.h+14,14);
          shadow.fillStyle(0x0b111c,.16).fillRoundedRect(r.x-2,r.y+5,r.w+8,r.h+5,9);
        }
        const sprite=this.add.image(o.x,o.y,m.key).setOrigin(m.origin.x,m.origin.y).setScale(m.scale).setDepth(depth(o.baseline));
        this.environmentSprites.push({id:o.id,sprite,baseline:o.baseline});
        const solid=this.add.rectangle(r.x+r.w/2,r.y+r.h/2,r.w,r.h,0,0);
        this.physics.add.existing(solid,true);this.environmentSolids.add(solid);
      }
    }
    spawnTargets() {
      if(this.training.mode==='drone'){
        const gates=[{x:1300,y:880},{x:1860,y:1080},{x:650,y:1500}];
        for(let i=0;i<this.training.targetCount;i++)this.spawnDrone(gates[i],i);
        return;
      }
      for(const [i,p] of this.environmentLayout.targets.entries()){
        const target=this.add.container(p.x,p.y).setDepth(depth(p.y));
        const shadow=this.add.ellipse(0,5,61,20,0x030a13,.24);
        const ring=this.add.circle(0,-22,27,0x253b50).setStrokeStyle(3,0x85dde0,.9);
        const inner=this.add.circle(0,-22,13,0x60b6c4).setStrokeStyle(2,0xc8f4ee,.8);
        const core=this.add.rectangle(0,-22,5,5,0xe1fffa);
        const stem=this.add.rectangle(0,-4,8,22,0x445d70);
        target.add([shadow,stem,ring,inner,core]);
        Object.assign(target,{hp:3,targetId:i,radius:28,hitOffsetY:-22,home:{...p},hitPulse:0,respawnAt:0});
        this.targets.push(target);
      }
    }
    spawnInteractionProps() {
      const o=this.environmentLayout.objects.find(o=>o.kind==='console');
      this.terminal=this.add.zone(o.x,o.y,1,1);
    }
    update(time,delta) {
      if(!this.environmentReady||!this.player)return;
      if(!['running','countdown'].includes(this.training.phase)){
        this.player.setVelocity(0,0);
        if(this.training.reason==='lost'&&root.SILVERWOLF_3D_ACTIONS){
          const clip=root.SilverWolf3DClips.clip(root.SILVERWOLF_3D_ACTIONS,'death',this.lastDirection);
          if(this.request3DClip(clip))this.outcomeAnimationElapsed=Math.min(clip.cycleMs,this.outcomeAnimationElapsed+Math.min(50,Math.max(0,delta)));
          this.activeActionId='death';this.bodyActionElapsed=this.outcomeAnimationElapsed;
          this.render3DBody('death',this.lastDirection,this.outcomeAnimationElapsed);
          this.weaponSprite.setVisible(false);this.handOverlay.clear();this.weaponPose=null;
          this.updateHud('death',this.lastDirection);
        }
        return;
      }
      delta=Math.min(50,Math.max(0,delta));
      const previousPhase=this.training.phase;
      this.training=root.TrainingSession.reduce(this.training,{type:'tick',delta});
      if(this.training.phase==='ended'){
        this.freezeTraining();root.TrainingSessionUI.update(this);return;
      }
      if(previousPhase==='countdown'){
        if(this.training.phase==='running'){
          this.releaseInput();this.physics.world.resume();this.tweens.resumeAll();
          document.getElementById('game-root').focus({preventScroll:true});
        }
        root.TrainingSessionUI.update(this);return;
      }
      super.update(time,Math.min(50,Math.max(0,delta)));
      if(this.training.mode==='drone')this.actionLabel.setVisible(false);
      this.updateEnvironmentDepth();
      root.TrainingSessionUI.update(this);
    }
    isLabFocused(){return this.training?.phase!=='running'||super.isLabFocused();}
    handleActionInput(time){
      if(this.training.mode==='free')return super.handleActionInput(time);
      if(this.inputSuspended||this.isLabFocused())return;
      if(root.Phaser.Input.Keyboard.JustDown(this.keys.shift))this.beginAction('dash',time);
    }
    freezeTraining(){
      this.releaseInput();this.physics.world.pause();this.tweens.pauseAll();
      if(this.training.phase==='ended'){this.warningOverlay?.clear();this.crosshair?.clear();}
    }
    startTraining(){
      if(this.training.phase!=='briefing')return;
      this.training=root.TrainingSession.reduce(this.training,{type:'start'});
      this.freezeTraining();root.TrainingSessionUI.update(this);
      document.getElementById('game-root').focus({preventScroll:true});
    }
    pauseTraining(value){
      if(!this.environmentReady||this.lab?.active||!['running','countdown','paused'].includes(this.training.phase))return;
      this.training=root.TrainingSession.reduce(this.training,{type:value?'pause':'resume'});
      this.releaseInput();
      if(value||this.training.phase==='countdown'){this.physics.world.pause();this.tweens.pauseAll();}
      else {this.physics.world.resume();this.tweens.resumeAll();}
      if(!value)document.getElementById('game-root').focus({preventScroll:true});
      root.TrainingSessionUI.update(this);
    }
    endTraining(reason='manual'){
      this.training=root.TrainingSession.reduce(this.training,{type:'end',reason});
      this.freezeTraining();
      root.TrainingSessionUI.update(this);
    }
    restartTraining(mode=this.training.mode,droneOptions={count:this.training.targetCount,assisted:this.training.assisted}){
      this.lab?.leave();this.releaseInput();
      root.SilverWolfPlayerUI.setLabOpen(false);
      this.environmentReady=false;
      this.scene.restart({trainingMode:mode,droneOptions});
      document.getElementById('game-root').focus({preventScroll:true});
    }
    updateEnvironmentDepth() {
      this.player.setDepth(depth(this.player.y));
      this.playerBlend.setDepth(this.player.depth+.1);
      this.weaponSprite.setDepth(this.player.depth+(this.weaponPose?.front===false?-.2:.2));
      this.handOverlay.setDepth(this.player.depth+.3);
      this.playerShadow.setDepth(4);
      this.slashOverlay.setDepth(370);this.actionOverlay.setDepth(370);
      this.actionLabel.setDepth(380);this.crosshair.setDepth(400);
      for(const effect of this.fx)effect.setDepth(370);
    }
    resolveEnvironmentCollision() {
      if(!this.environmentReady||!this.player||!this.footBefore)return;
      const start=this.footBefore,end={x:this.player.x,y:this.player.y};
      const hw=this.player.body.width/2,hh=this.player.body.height/2;
      let nearest=null;
      for(const o of this.environmentLayout.objects){
        const r=o.footprint,t=G.segmentRect(start,end,{x:r.x-hw,y:r.y-hh,w:r.w+2*hw,h:r.h+2*hh});
        if(t!==null&&t>0&&(nearest===null||t<nearest))nearest=t;
      }
      if(nearest!==null){
        const t=Math.max(0,nearest-.002);
        this.player.body.reset(start.x+(end.x-start.x)*t,start.y+(end.y-start.y)*t);
        this.playerShadow.setPosition(this.player.x,this.player.y);
      }
      this.footBefore={x:this.player.x,y:this.player.y};
      this.updateEnvironmentDepth();
    }
    shotObstruction(shot) {
      const a={x:this.player.x,y:this.player.y};
      const hit=firstCover(this.environmentLayout.objects,a,shot.origin,5);
      return hit?{x:a.x+(shot.origin.x-a.x)*hit.t,y:a.y+(shot.origin.y-a.y)*hit.t}:null;
    }
    fire(direction,bornAt) {
      const bullet=super.fire(direction,bornAt);
      this.training=root.TrainingSession.reduce(this.training,{type:'shot'});
      bullet.setDepth(370);
      if(bullet.shot.blockedAt)this.combatFeedback('cover',bullet.shot.blockedAt,bullet.shot.vector);
      return bullet;
    }
    updateBullets(delta) {
      if(delta<=0)return;
      for(let i=this.bullets.length-1;i>=0;i--){
        const b=this.bullets[i];
        if(b.life<=0){b.destroy();this.bullets.splice(i,1);continue;}
        const dt=Math.min(delta,b.life,Math.max(0,this.simulationTime-b.bornAt));
        const a={x:b.x,y:b.y},end={x:b.x+b.vx*dt/1000,y:b.y+b.vy*dt/1000};
        let t=firstCover(this.environmentLayout.objects,a,end,5)?.t??null,victim=null;
        for(const target of this.targets){
          // A due respawn is still unavailable until updateTargets restores HP.
          if(!target.active||target.respawnAt>0||target.hp<=0||target.spawnAt>this.simulationTime)continue;
          const hit=G.segmentCircle(a,end,{x:target.x,y:target.y+(this.training.mode==='drone'?-28:target.hitOffsetY||0)},target.radius);
          if(hit!==null&&(t===null||hit<t)){t=hit;victim=target;}
        }
        b.life-=dt;b.setPosition(end.x,end.y);
        if(t!==null){
          const p={x:a.x+(end.x-a.x)*t,y:a.y+(end.y-a.y)*t};
          if(victim)this.hitTarget(victim,p.x,p.y,b.shot.vector);
          else this.combatFeedback('cover',p,b.shot.vector);
        }
        if(t!==null||b.life<=0){b.destroy();this.bullets.splice(i,1);}
      }
    }
    hitTarget(target,x,y,vector=null) {
      if(this.training.mode==='drone')return this.hitDrone(target,x,y,vector);
      if(this.training.phase!=='running'||target.respawnAt>0||target.hp<=0)return;
      // This also gates the inherited melee path: raised blades cannot hit through cover.
      const from=this.weaponPose?.rigPoints?.slashCenter||this.weaponPose?.grip||this.player;
      if(!vector&&firstCover(this.environmentLayout.objects,from,{x,y}))return;
      target.hp--;this.hits++;target.hitPulse=100;
      if(vector)this.training=root.TrainingSession.reduce(this.training,{type:'hit',kill:target.hp<=0});
      this.combatFeedback(target.hp<=0?'kill':'hit',{x,y},vector);
      if(target.hp<=0){target.respawnAt=this.simulationTime+900;target.setAlpha(.18);}
    }
    updateTargets(time,delta) {
      if(this.training.mode==='drone')return this.updateDrones(time,delta);
      for(const t of this.targets){
        if(t.respawnAt&&time>=t.respawnAt){t.hp=3;t.respawnAt=0;t.setAlpha(1);}
        t.hitPulse=Math.max(0,t.hitPulse-delta);
        t.setScale(1+.08*(t.hitPulse/100)*(root.SilverWolfFeedback?.settings.intensity??0));
      }
    }
    footOffset(){return 0;}
    droneMap(){return {bounds:this.environmentLayout.bounds,obstacles:this.environmentLayout.objects.map(o=>o.footprint)};}
    droneCover(a,b,padding=0){return firstCover(this.environmentLayout.objects,a,b,padding)?.t??null;}
    dronePlaying(){return this.training.mode==='drone'&&this.training.phase==='running';}
    droneHit(){this.training=root.TrainingSession.reduce(this.training,{type:'hit'});}
    droneKilled(){
      this.training=root.TrainingSession.reduce(this.training,{type:'kill'});
      if(this.training.phase==='ended')this.freezeTraining();
      root.TrainingSessionUI.update(this);
    }
    droneDamage(amount,vector){
      const before=this.training.hp;
      this.training=root.TrainingSession.reduce(this.training,{type:'damage',amount});
      this.hp=this.training.hp;
      if(this.hp<before){
        if(this.hp>0)this.beginAction('hit_light',this.simulationTime,{keepWeapon:true,damageAlreadyApplied:true});
        else {this.beginAction('death',this.simulationTime);this.freezeTraining();}
        this.combatFeedback('hurt',{x:this.player.x,y:this.player.y-70},vector);
      }
      root.TrainingSessionUI.update(this);
    }
    addAfterimage() {} // Keep occlusion readable while checking the environment sample.
  };
})(globalThis);
