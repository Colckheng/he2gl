/* A playable mission built on the existing, shared character controller. */
(function(root){
  const R=root.NeonRelayRules, M=R.map;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const depth=y=>100+y/10;
  root.createNeonRelayScene = Base => class NeonRelayScene extends Base {
    constructor(){super(false);this.isMission=true;}
    init(data){
      super.init(data);this.mission=R.initial();this.enemyShots=[];this.spawnedWave=0;
      this.enemySequence=0;this.dashReadyAt=0;this.toastUntil=0;this.toastText='';
      this.ready=false;this.debugRig=false;this.outcomeAnimationElapsed=0;
    }
    preload(){
      super.preload();
      this.load.on('loaderror',()=>this.showLoadError());
      if(location.protocol!=='file:')this.load.image('relay_floor','./assets/world/neon-relay/floor_v1.png');
    }
    async loadFileProtocolTextures(){
      try{await super.loadFileProtocolTextures();await this.loadTextureImage('relay_floor','./assets/world/neon-relay/floor_v1.png');}
      catch(error){this.showLoadError();throw error;}
    }
    loadTextureImage(key,src){return this.textures.exists(key)?Promise.resolve():super.loadTextureImage(key,src);}
    showLoadError(){
      this.assetFailed=true;
      document.getElementById('relay-description').textContent='场景资源加载失败。请确认 assets 文件夹完整，再刷新页面。';
      document.getElementById('relay-primary').textContent='加载失败，请刷新';
      document.getElementById('relay-primary').disabled=true;
    }
    buildGame(){
      if(this.assetFailed)return;
      super.buildGame();
      this.player.body.reset(M.spawn.x,M.spawn.y);
      this.cameras.main.setBounds(100,100,2400,1600);
      this.physics.world.setBounds(M.bounds.x,M.bounds.y,M.bounds.w,M.bounds.h);
      this.cameras.main.roundPixels=false;
      this.cameras.main.centerOn(this.player.x,this.player.y);
      this.physics.add.collider(this.player,this.solids);
      this.events.on('postupdate',this.resolveFootCollision,this);
      this.ready=true;
      this.footBefore={x:this.player.x,y:this.player.y+this.footOffset()};
      super.update(0,0);
      this.physics.world.pause();
      root.neonRelay={getScene:()=>this};
      root.NeonRelayUI.bind(this);
      this.events.once('shutdown',()=>{
        this.events.off('postupdate',this.resolveFootCollision,this);
        this.releaseInput();this.enemyShots=[];
      });
    }
    spawnTargets(){}
    spawnInteractionProps(){}
    aimPose(direction,moving,vector){
      const pose=super.aimPose(direction,moving,vector);
      // Keep this mission's rifle below the face; sockets follow the same pose.
      pose.grip.y+=22;
      return pose;
    }
    setBodyRegistration(pose=null){
      super.setBodyRegistration(pose);
      if(pose?.frameSize)return;
      // Mission collision is at the feet; fixed offset, never accumulated per frame.
      const reg=root.SilverWolfBodyAnimation.registration(root.SILVERWOLF_CONFIG,pose);
      this.player.body.setOffset(reg.offset.x,reg.offset.y+184);
    }
    footOffset(){return root.SILVERWOLF_3D_ACTIONS?0:48;}
    releaseInput(){
      super.releaseInput();
    }
    startMission(){
      if(this.mission.phase!=='briefing')return;
      this.dispatch({type:'start'});this.releaseInput();this.physics.world.resume();
      document.getElementById('game-root').focus({preventScroll:true});
      this.toast('沿青色导线找到中央终端，靠近后按 E。',4200);
    }
    pauseMission(value){
      if(!['approach','upload','extract'].includes(this.mission.phase))return;
      this.dispatch({type:'pause',value});this.releaseInput();
      if(value)this.physics.world.pause();
      else {this.physics.world.resume();document.getElementById('game-root').focus({preventScroll:true});}
      root.NeonRelayUI.update(this);
    }
    dispatch(event){
      const previous=this.mission;
      this.mission=R.reduce(this.mission,event);this.hp=this.mission.hp;
      if(this.mission.wave>this.spawnedWave){
        this.spawnedWave=this.mission.wave;this.spawnWave(this.spawnedWave);
        this.toast(`警戒：第 ${this.spawnedWave} / 2 轮无人机进入站区`,3200);
      }
      if(previous.phase!==this.mission.phase){
        if(this.mission.phase==='extract'){
          this.toast('上传完成！沿绿色导线前往北侧平台撤离。',4500);
          for(const b of this.enemyShots)b.destroy();this.enemyShots=[];
        }
        if(['won','lost'].includes(this.mission.phase)){
          this.isDead=this.mission.phase==='lost';
          this.outcomeAnimationElapsed=0;
          this.cancelActionTimeline('mission_ended');this.releaseInput();this.physics.world.pause();
          this.crosshair?.clear();this.warningOverlay?.clear();
        }
      }
      if(this.mission.hp<previous.hp){
        if(!this.isDead)this.beginAction('hit_light',this.simulationTime,{keepWeapon:true,damageAlreadyApplied:true});
        this.combatFeedback('hurt', {x:this.player.x,y:this.player.y-70},event.vector||null);
      }
    }
    toast(text,ms=2600){this.toastText=text;this.toastUntil=this.simulationTime+ms;}
    objectivePoint(){return this.mission.phase==='extract'?M.exit:M.terminal;}
    objectiveDistance(){return distance({x:this.player?.x||0,y:(this.player?.y||0)+this.footOffset()},this.objectivePoint());}
    isLabFocused(){return !R.playing(this.mission)||Boolean(document.activeElement?.closest('[data-game-ui]'));}
    handleActionInput(time){
      if(this.inputSuspended||this.isLabFocused())return;
      if(Phaser.Input.Keyboard.JustDown(this.keys.shift)&&time>=this.dashReadyAt){
        const move=this.readMoveInput();
        if(this.beginAction('dash',time)){
          if(move.x||move.y)this.dashVector=move;
          this.dashReadyAt=time+1400;
        }
      }
      if(Phaser.Input.Keyboard.JustDown(this.keys.e)&&this.mission.phase==='approach'){
        const d=this.objectiveDistance();
        if(d<=M.interactRadius)this.dispatch({type:'activate',distance:d});
        else this.toast('再靠近中央终端一些，青色光环内可接入。');
      }
    }
    update(time,delta){
      if(!this.ready||!this.player)return;
      if(!R.playing(this.mission)){
        this.player.setVelocity(0,0);
        if(root.SILVERWOLF_3D_ACTIONS&&['won','lost'].includes(this.mission.phase)){
          // Outcome motion has its own clock: combat and the mission timer remain frozen.
          const action=this.mission.phase==='lost'?'death':'victory';
          const clip=root.SilverWolf3DClips.clip(root.SILVERWOLF_3D_ACTIONS,action,this.lastDirection);
          if(this.request3DClip(clip))this.outcomeAnimationElapsed=Math.min(clip.cycleMs,
            this.outcomeAnimationElapsed+Math.min(50,Math.max(0,delta)));
          this.activeActionId=action;this.bodyActionElapsed=this.outcomeAnimationElapsed;
          this.render3DBody(action,this.lastDirection,this.outcomeAnimationElapsed);
          this.weaponSprite.setVisible(false);this.handOverlay.clear();this.weaponPose=null;
          this.playerShadow.setPosition(this.player.x,this.player.y);
        }
        root.NeonRelayUI.update(this);return;
      }
      // Bound a stalled browser frame; mission, projectiles and actors share this delta.
      delta=Math.min(50,Math.max(0,delta));
      super.update(time,delta);
      this.dispatch({type:'tick',delta});
      if(this.mission.phase==='extract')this.dispatch({type:'extract',distance:this.objectiveDistance()});
      this.drawNavigation();
      this.player.setDepth(depth(this.player.y+this.footOffset()));
      this.playerBlend.setDepth(this.player.depth+.1);
      this.weaponSprite.setDepth(this.player.depth+(this.weaponPose?.front===false?-.2:.2));
      this.handOverlay.setDepth(this.player.depth+.3);
      this.playerShadow.setDepth(5);
      if(this.mission.invulnerable>0)this.player.setAlpha(.6+.4*Math.sin(this.simulationTime/45)**2);
      else this.player.setAlpha(1);
      this.actionLabel.setVisible(false);
      for(const fx of this.fx)fx.setDepth(350);
      root.NeonRelayUI.update(this);
    }
    updateHud(){} // Formal HUD never writes to the training/lab DOM.
    addAfterimage(){} // Keep the silhouette clear even during a mission dash.
    resolveFootCollision(){
      if(!this.ready||!this.player||!this.footBefore||!R.playing(this.mission))return;
      // Arcade is discrete. Sweep the foot center as a second guard against dash tunnelling.
      const end={x:this.player.x,y:this.player.y+this.footOffset()},start=this.footBefore;
      let nearest=null;
      for(const r of M.obstacles){
        const t=R.segmentRect(start,end,r,21);
        if(t!==null&&t>0&&(nearest===null||t<nearest))nearest=t;
      }
      if(nearest!==null){
        const t=Math.max(0,nearest-.002);
        this.player.body.reset(start.x+(end.x-start.x)*t,start.y+(end.y-start.y)*t-this.footOffset());
      }
      this.footBefore={x:this.player.x,y:this.player.y+this.footOffset()};
    }
    shotObstruction(shot){
      // Use the collision-safe foot registration. A raised grip can overlap the
      // wall's screen projection even when the muzzle is exposed on our side.
      const anchor={x:this.player.x,y:this.player.y+this.footOffset()};
      const t=R.firstCover(anchor,shot.origin,5);
      return t===null?null:{x:anchor.x+(shot.origin.x-anchor.x)*t,y:anchor.y+(shot.origin.y-anchor.y)*t};
    }
    fire(direction,bornAt){
      const bullet=super.fire(direction,bornAt);
      bullet.setDepth(360);
      if(bullet.shot.blockedAt){
        const p=bullet.shot.blockedAt;this.combatFeedback('cover',p,bullet.shot.vector);
      }else bullet.life=950;
      return bullet;
    }
    updateBullets(delta){
      if(delta<=0)return;
      for(let i=this.bullets.length-1;i>=0;i--){
        const b=this.bullets[i];
        if(b.life<=0){b.destroy();this.bullets.splice(i,1);continue;}
        const dt=Math.min(delta,b.life,Math.max(0,this.simulationTime-b.bornAt));
        const a={x:b.x,y:b.y},end={x:b.x+b.vx*dt/1000,y:b.y+b.vy*dt/1000};
        let t=R.firstCover(a,end,5),victim=null;
        if(b.life>0)for(const e of this.targets){
          if(!e.active||e.spawnAt>this.simulationTime)continue;
          const hit=R.segmentCircle(a,end,{x:e.x,y:e.y-28},32);
          if(hit!==null&&(t===null||hit<t)){t=hit;victim=e;}
        }
        b.life-=dt;b.setPosition(end.x,end.y);
        if(t!==null){
          const p={x:a.x+(end.x-a.x)*t,y:a.y+(end.y-a.y)*t};
          if(victim&&b.life+dt>0)this.hitTarget(victim,p.x,p.y,b.shot?.vector);
          else this.combatFeedback('cover',p,b.shot?.vector);
        }
        if(t!==null||b.life<=0){b.destroy();this.bullets.splice(i,1);}
      }
    }
    hitTarget(target,x,y,vector=null){
      if(!target.active||!R.playing(this.mission))return;
      target.hp--;this.hits++;target.flashUntil=this.simulationTime+100;
      this.combatFeedback(target.hp<=0?'kill':'hit',{x,y},vector);
      if(target.hp<=0){
        target.destroy();
        this.targets=this.targets.filter(e=>e!==target);this.dispatch({type:'kill'});
      }else if(vector){
        const length=Math.hypot(vector.x,vector.y)||1;
        const a={x:target.x,y:target.y},b={x:a.x+vector.x/length*8,y:a.y+vector.y/length*8};
        const free=M.obstacles.every(r=>R.segmentRect(a,b,r,34)===null);
        if(free&&b.x>=M.bounds.x+34&&b.x<=M.bounds.x+M.bounds.w-34&&b.y>=M.bounds.y+34&&b.y<=M.bounds.y+M.bounds.h-34){
          target.setPosition(b.x,b.y);
        }
      }
    }
    spark(x,y,color,radius){
      const ring=this.add.circle(x,y,radius,color,.3).setStrokeStyle(2,color,.9).setDepth(350);
      ring.life=ring.duration=240;this.fx.push(ring);
    }
    spawnWave(wave){
      for(let i=0;i<M.waveSizes[wave-1];i++){
        // Deterministic free gates; choose away from the player before revealing a drone.
        const candidates=M.gates.map((g,j)=>({g,j,d:distance(g,this.player)}));
        const preferred=candidates[(i+wave-1)%candidates.length];
        const spawn=preferred.d>=280?preferred.g:candidates.sort((a,b)=>b.d-a.d)[0].g;
        const ranged=i%2===0,e=this.add.container(spawn.x,spawn.y).setDepth(depth(spawn.y));
        const shell=this.add.graphics();
        shell.fillStyle(0x030a12,.5).fillEllipse(0,11,67,19);
        shell.fillStyle(ranged?0x623846:0x4b365d,1).fillPoints([{x:-31,y:-29},{x:-19,y:-48},{x:19,y:-48},{x:31,y:-29},{x:19,y:-8},{x:-19,y:-8}],true);
        shell.lineStyle(2,0xffab9d,.8).strokeCircle(0,-28,20);
        shell.fillStyle(0x1a2533).fillRect(-47,-33,18,12).fillRect(29,-33,18,12);
        shell.fillStyle(0xff8e7d,.85).fillRect(-44,-30,12,5).fillRect(32,-30,12,5);
        const core=this.add.circle(0,-28,9,ranged?0xff977e:0xd79dff);
        const hpBar=this.add.graphics();e.add([shell,core,hpBar]);
        Object.assign(e,{hp:ranged?5:4,maxHp:ranged?5:4,radius:32,ranged,core,hpBar,
          targetId:++this.enemySequence,spawnAt:this.simulationTime+1600+i*350,
          nextAttack:this.simulationTime+2800+i*400,flashUntil:0,windup:null});
        this.targets.push(e);
      }
    }
    moveEnemy(e,dt){
      const start={x:e.x,y:e.y},goal={x:this.player.x,y:this.player.y+this.footOffset()};
      if(!e.route||this.simulationTime>=e.repathAt){
        e.route=R.route(start,goal);e.repathAt=this.simulationTime+650;
      }
      while(e.route.length&&distance(start,e.route[0])<4)e.route.shift();
      if(!e.route.length)return;
      const next=e.route[0],len=distance(start,next),step=Math.min(len,(e.ranged?88:123)*dt/1000);
      const p={x:e.x+(next.x-e.x)/len*step,y:e.y+(next.y-e.y)/len*step};
      if(M.obstacles.every(r=>R.segmentRect(start,p,r,34)===null))e.setPosition(p.x,p.y);
      else e.repathAt=0;
    }
    updateTargets(time,delta){
      if(!this.warningOverlay||delta<=0)return;
      this.warningOverlay.clear();
      for(const e of this.targets){
        if(!e.active)continue;
        if(time<e.spawnAt){
          e.setAlpha(.22);this.warningOverlay.lineStyle(2,0xf49cae,.65).strokeCircle(e.x,e.y,45+5*Math.sin(time/80));continue;
        }
        e.setAlpha(1);e.setDepth(depth(e.y));
        e.hpBar.clear().fillStyle(0x15222a).fillRect(-23,-62,46,4).fillStyle(0xffb0a0).fillRect(-23,-62,46*e.hp/e.maxHp,4);
        e.core.setScale(e.flashUntil>time?1+.5*(root.SilverWolfFeedback?.settings.intensity??0):1);
        const origin={x:e.x,y:e.y-28},aim={x:this.player.x,y:this.player.y-25};
        const dx=aim.x-origin.x,dy=aim.y-origin.y,len=Math.max(1,Math.hypot(dx,dy));
        if(e.windup){
          const locked=e.windup.point;
          this.warningOverlay.lineStyle(2,0xff826f,.55).lineBetween(origin.x,origin.y,locked.x,locked.y);
          this.warningOverlay.lineStyle(2,0xffb09b,.7).strokeCircle(locked.x,locked.y,23);
          if(time>=e.windup.until){this.enemyFire(e,locked);e.windup=null;e.nextAttack=time+(e.ranged?1700:1350);}
        }else{
          const lineClear=R.firstCover(origin,aim)===null;
          const desired=e.ranged?280:130;
          if(len>desired||!lineClear)this.moveEnemy(e,delta);
          if(len<520&&lineClear&&time>=e.nextAttack)e.windup={point:aim,until:time+(e.ranged?900:700)};
        }
      }
      for(let i=this.enemyShots.length-1;i>=0;i--){
        const b=this.enemyShots[i];
        if(b.life<=0){b.destroy();this.enemyShots.splice(i,1);continue;}
        const dt=Math.min(delta,b.life,Math.max(0,time-b.bornAt));
        const a={x:b.x,y:b.y},end={x:b.x+b.vx*dt/1000,y:b.y+b.vy*dt/1000};
        const wall=R.firstCover(a,end,7),hit=R.segmentCircle(a,end,{x:this.player.x,y:this.player.y-25},25);
        if(hit!==null&&(wall===null||hit<wall))this.dispatch({type:'damage',amount:12,vector:{x:b.vx,y:b.vy}});
        b.life-=dt;b.setPosition(end.x,end.y);
        if(wall!==null||hit!==null||b.life<=0){b.destroy();this.enemyShots.splice(i,1);}
      }
    }
    enemyFire(e,point){
      if(!R.playing(this.mission))return;
      const y=e.y-28,dx=point.x-e.x,dy=point.y-y,len=Math.max(1,Math.hypot(dx,dy));
      const b=this.add.circle(e.x,y,7,0xff9580).setStrokeStyle(2,0xffe5c4).setDepth(360);
      b.vx=dx/len*240;b.vy=dy/len*240;b.life=3300;b.bornAt=this.simulationTime;this.enemyShots.push(b);
    }
    drawArena(){
      this.add.rectangle(1300,900,2600,1800,0x080f1b).setDepth(0);
      const floor=this.add.graphics().setDepth(1);
      // A raised, finite deck instead of the old endless debug grid.
      floor.fillStyle(0x01050b,.75).fillRoundedRect(183,201,2240,1460,30);
      floor.fillStyle(0x253747).fillRoundedRect(185,169,2230,1455,25);
      floor.fillStyle(0x132330).fillRect(200,200,2200,1400);
      for(let y=200;y<1600;y+=100)for(let x=200;x<2400;x+=100){
        const shade=((x/100+y/100)%3===0)?0x1a2e3d:0x182a38;
        floor.fillStyle(shade).fillRect(x+2,y+2,96,96);
        floor.lineStyle(1,0x314553,.35).lineBetween(x+3,y+3,x+95,y+3);
        floor.fillStyle(0x47606a,.45).fillCircle(x+10,y+10,1.5).fillCircle(x+90,y+90,1.5);
      }
      if(this.textures.exists('relay_floor')){
        const material=this.add.tileSprite(1300,900,2200,1400,'relay_floor').setDepth(1.1).setAlpha(.34);
        material.setTileScale(.48);
      }
      floor.lineStyle(3,0x67adbb,.5).strokeRect(200,200,2200,1400);
      for(let x=260;x<2390;x+=140){floor.fillStyle(0x9ec9cd,.6).fillRect(x,192,52,5).fillRect(x,1603,52,5);}
      for(let y=270;y<1570;y+=150){floor.fillStyle(0x6599a8,.5).fillRect(192,y,5,55).fillRect(2403,y,5,55);}
      const bay=(x,y,w,h,color)=>{
        floor.fillStyle(color,.14).fillRoundedRect(x,y,w,h,16);
        floor.lineStyle(2,color,.38).strokeRoundedRect(x,y,w,h,16);
      };
      bay(355,1200,370,285,0x53bcae);bay(1070,550,490,500,0x9a84c8);bay(2010,260,320,290,0x6496a8);
      const text=(x,y,t,size=19,color='#68899b')=>this.add.text(x,y,t,{fontFamily:'Consolas, Microsoft YaHei, sans-serif',fontSize:`${size}px`,color,letterSpacing:2}).setDepth(3);
      text(380,1470,'01 / 接入区',20);text(1090,525,'07   NEON RELAY',25,'#93a2c1');text(2040,575,'03 / 撤离平台',18);
      text(855,1490,'SECTOR 07    /    AUTHORIZED PERSONNEL ONLY',14,'#446675');
      for(const gate of M.gates){
        floor.lineStyle(2,0xaa7279,.35).strokeCircle(gate.x,gate.y,62);
        floor.lineStyle(1,0x887887,.3).strokeCircle(gate.x,gate.y,54);
        text(gate.x-25,gate.y+64,'GATE',11,'#8f727d');
      }
      this.solids=this.physics.add.staticGroup();
      for(const r of M.obstacles){
        const solid=this.add.rectangle(r.x+r.w/2,r.y+r.h/2,r.w,r.h,0,0);
        this.physics.add.existing(solid,true);this.solids.add(solid);
        this.drawDevice(r);
      }
      this.terminal=this.add.container(M.terminal.x,M.terminal.y);
      this.navigation=this.add.graphics().setDepth(4);
      this.warningOverlay=this.add.graphics().setDepth(7);
      this.marker=this.add.container(0,0).setDepth(370);
      const arrow=this.add.triangle(0,0,0,16,32,16,16,0,0x9affdc);
      this.markerText=this.add.text(0,26,'终端',{fontSize:'13px',fontFamily:'Microsoft YaHei',color:'#c6fff1',backgroundColor:'#102b31',padding:{x:7,y:4}}).setOrigin(.5,0);
      this.marker.add([arrow,this.markerText]);
      this.drawNavigation();
    }
    drawDevice(r){
      const g=this.add.graphics().setDepth(depth(r.y+r.h));
      const color=r.kind==='relay'?0x9c8bd7:0x70b8c3;
      g.fillStyle(0x020710,.42).fillRoundedRect(r.x-10,r.y+15,r.w+24,r.h+18,10);
      g.fillStyle(0x101a25).fillRoundedRect(r.x,r.y-42,r.w,r.h+42,9);
      g.fillStyle(0x304655).fillRoundedRect(r.x+3,r.y-42,r.w-6,r.h,8);
      g.lineStyle(2,0x526e7e,.8).strokeRoundedRect(r.x+3,r.y-42,r.w-6,r.h,8);
      g.fillStyle(0x0d1824).fillRect(r.x+12,r.y-30,r.w-24,r.h-26);
      if(r.kind==='server'){
        for(let x=r.x+23;x<r.x+r.w-15;x+=31){
          g.fillStyle(0x263e4e).fillRect(x,r.y-18,20,r.h-45);
          g.fillStyle(color,.85).fillRect(x+4,r.y-13,12,4);
          for(let y=r.y+7;y<r.y+r.h-50;y+=12)g.fillStyle(0x4e6f7f,.5).fillRect(x+4,y,12,3);
        }
      }else if(r.kind==='relay'){
        g.fillStyle(0x6655a1,.4).fillCircle(r.x+r.w/2,r.y+8,48);
        g.lineStyle(3,color,.9).strokeCircle(r.x+r.w/2,r.y+8,39);
        g.lineStyle(1,0xd7c3ff,.7).strokeCircle(r.x+r.w/2,r.y+8,26);
        g.fillStyle(0xe1d4ff,.9).fillRect(r.x+r.w/2-7,r.y-8,14,33);
      }else{
        g.fillStyle(0x405867).fillRect(r.x+28,r.y-19,r.w-56,r.h-46);
        g.lineStyle(5,0x233645).lineBetween(r.x+29,r.y-19,r.x+r.w-29,r.y+r.h-65);
        g.fillStyle(0xa0aea4,.55).fillRect(r.x+r.w-48,r.y-15,12,21);
      }
      g.fillStyle(color,.8).fillRect(r.x+13,r.y+r.h-5,r.w-26,4);
      this.add.text(r.x+14,r.y+r.h-31,r.label,{fontFamily:'Consolas',fontSize:'12px',color:'#a5bac7'}).setDepth(g.depth+.01);
      for(let x=r.x+12;x<r.x+r.w-8;x+=26){
        g.fillStyle(0xb89c66,.65).fillRect(x,r.y+r.h+6,12,4);
      }
    }
    drawNavigation(){
      if(!this.navigation)return;
      const g=this.navigation;g.clear();
      const extraction=this.mission.phase==='extract'||this.mission.phase==='won',color=extraction?0x98f6b4:0x79d4d6;
      const pts=extraction?[[1300,900],[1530,900],[2050,750],[2170,680],[2170,410]]:[[540,1360],[770,1360],[800,975],[1300,975],[1300,820]];
      for(const width of [9,2]){
        g.lineStyle(width,color,width===9?.06:.4);
        for(let i=1;i<pts.length;i++)g.lineBetween(...pts[i-1],...pts[i]);
      }
      const p=extraction?M.exit:M.terminal, pulse=.6+.15*Math.sin(this.simulationTime/260);
      g.lineStyle(3,color,pulse).strokeCircle(p.x,p.y,extraction?100:63);
      g.lineStyle(1,color,.3).strokeCircle(p.x,p.y,extraction?110:72);
      g.lineStyle(2,extraction?0x98f6b4:0x506779,.65).strokeRect(M.exit.x-105,M.exit.y-80,210,160);
      if(this.mission.phase==='upload'){
        g.lineStyle(5,0xbda2ff,.9).beginPath();g.arc(M.terminal.x,M.terminal.y,82,-Math.PI/2,-Math.PI/2+Math.PI*2*this.mission.upload/M.uploadDuration);g.strokePath();
      }
      if(this.marker&&this.player){
        this.marker.setVisible(this.objectiveDistance()>220);
        const cam=this.cameras.main,view=cam.worldView;
        const marginX=Math.min(125,view.width*.2),marginY=Math.min(160,view.height*.25);
        const x=Phaser.Math.Clamp(p.x,view.x+marginX,view.right-marginX);
        const y=Phaser.Math.Clamp(p.y-110,view.y+marginY,view.bottom-marginY);
        this.marker.setPosition(x,y);
        this.markerText.setText(`${extraction?'撤离点':'中央终端'} · ${Math.round(this.objectiveDistance()/10)} m`);
      }
    }
  };
})(globalThis);
