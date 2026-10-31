/* Pure, nominal straight-line movement for the isolated lab. Not Arcade physics. */
(function (root) {
  const vectors = { right:[1,0], up_right:[1,-1], up:[0,-1], up_left:[-1,-1],
    left:[-1,0], down_left:[-1,1], down:[0,1], down_right:[1,1] };
  const rules = {
    model: 'lab-linear-v1',
    modes: ['in_place', 'travel'],
    bounds(config) {
      const {origin,canvasSize,bodyCollider:body,playerScale:scale,world}=config;
      return {minX:(origin.x*canvasSize-body.offset.x)*scale,
        minY:(origin.y*canvasSize-body.offset.y)*scale,
        maxX:world.width-(body.offset.x+body.width-origin.x*canvasSize)*scale,
        maxY:world.height-(body.offset.y+body.height-origin.y*canvasSize)*scale};
    },
    speed(config, actionId) {
      if (!Object.hasOwn(config.actions, actionId)) throw new Error('Unknown motion action');
      const mode=config.actions[actionId].mode;
      return ['run','shoot_run'].includes(mode) ? config.playerSpeed :
        ['dash','melee_dash'].includes(mode) ? config.dashSpeed : 0;
    },
    advance(config, actionId, direction, fromMs, toMs, position) {
      if (!Object.hasOwn(vectors,direction) || ![fromMs,toMs,position?.x,position?.y].every(Number.isFinite) || fromMs<0 || toMs<0)
        throw new Error('Invalid motion interval or position');
      const speed=rules.speed(config,actionId),def=config.actions[actionId];
      const limit=def.loop?Infinity:def.cycle;
      const elapsed=Math.max(0,Math.min(toMs,limit)-Math.min(fromMs,limit));
      const requestedDistance=speed*elapsed/1000;
      const [vx,vy]=vectors[direction],length=Math.hypot(vx,vy);
      const dx=vx/length*requestedDistance,dy=vy/length*requestedDistance,bounds=rules.bounds(config);
      // Stop at the first boundary on this ray; do not slide, wrap, or teleport.
      let fraction=1;
      if(dx>0)fraction=Math.min(fraction,(bounds.maxX-position.x)/dx);
      if(dx<0)fraction=Math.min(fraction,(bounds.minX-position.x)/dx);
      if(dy>0)fraction=Math.min(fraction,(bounds.maxY-position.y)/dy);
      if(dy<0)fraction=Math.min(fraction,(bounds.minY-position.y)/dy);
      fraction=Math.max(0,Math.min(1,fraction));
      const end={x:position.x+dx*fraction,y:position.y+dy*fraction};
      return {position:end,requestedDistance,distance:Math.hypot(end.x-position.x,end.y-position.y),blocked:fraction<1};
    },
  };
  root.SilverWolfLabMotion=rules;
  if (typeof module !== 'undefined' && module.exports) module.exports=rules;
})(globalThis);
