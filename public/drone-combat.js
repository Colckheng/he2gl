/* Shared enemy visuals, navigation, warnings, projectiles and hit feedback. */
(function(root){
  const R=typeof module!=='undefined'&&module.exports?require('./relay-rules.js'):root.NeonRelayRules;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),depth=y=>100+y/10;
  const withDroneCombat=Base=>class extends Base {
    spawnDrone(spawn,i=0){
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
      return e;
    }
    hitDrone(target,x,y,vector=null){
      if(!target.active||!this.dronePlaying())return;
      this.droneHit();
      target.hp--;this.hits++;target.flashUntil=this.simulationTime+100;
      this.combatFeedback(target.hp<=0?'kill':'hit',{x,y},vector);
      if(target.hp<=0){
        target.destroy();
        this.targets=this.targets.filter(e=>e!==target);this.droneKilled();
      }else if(vector){
        const length=Math.hypot(vector.x,vector.y)||1;
        const a={x:target.x,y:target.y},b={x:a.x+vector.x/length*8,y:a.y+vector.y/length*8};
        const free=this.droneMap().obstacles.every(r=>R.segmentRect(a,b,r,34)===null);
        if(free&&b.x>=this.droneMap().bounds.x+34&&b.x<=this.droneMap().bounds.x+this.droneMap().bounds.w-34&&b.y>=this.droneMap().bounds.y+34&&b.y<=this.droneMap().bounds.y+this.droneMap().bounds.h-34){
          target.setPosition(b.x,b.y);
        }
      }
    }
    moveEnemy(e,dt){
      const start={x:e.x,y:e.y},goal={x:this.player.x,y:this.player.y+this.footOffset()};
      if(!e.route||this.simulationTime>=e.repathAt){
        e.route=R.route(start,goal,36,this.droneMap());e.repathAt=this.simulationTime+650;
      }
      while(e.route.length&&distance(start,e.route[0])<4)e.route.shift();
      if(!e.route.length)return;
      const next=e.route[0],len=distance(start,next),step=Math.min(len,(e.ranged?88:123)*dt/1000);
      const p={x:e.x+(next.x-e.x)/len*step,y:e.y+(next.y-e.y)/len*step};
      if(this.droneMap().obstacles.every(r=>R.segmentRect(start,p,r,34)===null))e.setPosition(p.x,p.y);
      else e.repathAt=0;
    }
    updateDrones(time,delta){
      if(!this.dronePlaying()||!this.warningOverlay||delta<=0)return;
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
          const lineClear=this.droneCover(origin,aim)===null;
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
        const wall=this.droneCover(a,end,7),hit=R.segmentCircle(a,end,{x:this.player.x,y:this.player.y-25},25);
        if(hit!==null&&(wall===null||hit<wall))this.droneDamage(12,{x:b.vx,y:b.vy});
        b.life-=dt;b.setPosition(end.x,end.y);
        if(wall!==null||hit!==null||b.life<=0){b.destroy();this.enemyShots.splice(i,1);}
      }
    }
    enemyFire(e,point){
      if(!this.dronePlaying())return;
      const y=e.y-28,dx=point.x-e.x,dy=point.y-y,len=Math.max(1,Math.hypot(dx,dy));
      const b=this.add.circle(e.x,y,7,0xff9580).setStrokeStyle(2,0xffe5c4).setDepth(360);
      b.vx=dx/len*240;b.vy=dy/len*240;b.life=3300;b.bornAt=this.simulationTime;this.enemyShots.push(b);
    }
  };
  root.withDroneCombat=withDroneCombat;
  if(typeof module!=='undefined'&&module.exports)module.exports=withDroneCombat;
})(globalThis);
