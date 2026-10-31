/* Pure mission state and geometry shared by gameplay and tests. No Phaser/DOM. */
(function (root) {
  const shared = typeof module !== 'undefined' && module.exports ? require('./action-rules.js') : root.SilverWolfRules;
  const map = {
    bounds: { x: 200, y: 200, w: 2200, h: 1400 },
    spawn: { x: 530, y: 1290 }, terminal: { x: 1300, y: 820 },
    exit: { x: 2170, y: 410 }, interactRadius: 150, exitRadius: 100,
    uploadDuration: 60000, waveDelay: 5500, waveSizes: [4, 6],
    obstacles: [
      { x: 540, y: 520, w: 280, h: 140, kind: 'server', label: '01 / POWER' },
      { x: 920, y: 1080, w: 220, h: 115, kind: 'crate', label: 'CARGO / 02' },
      { x: 1600, y: 1030, w: 290, h: 135, kind: 'server', label: '03 / COOLANT' },
      { x: 1710, y: 480, w: 210, h: 115, kind: 'crate', label: 'CARGO / 04' },
      { x: 1200, y: 690, w: 200, h: 110, kind: 'relay', label: 'RELAY / 07' },
      { x: 460, y: 1000, w: 175, h: 105, kind: 'crate', label: 'SUPPLY' }
    ],
    gates: [{x:360,y:350},{x:2240,y:920},{x:740,y:1490},{x:1470,y:330},{x:2080,y:1420},{x:360,y:790}]
  };
  function initial() {
    return { phase: 'briefing', paused: false, elapsed: 0, upload: 0, wave: 0,
      remaining: 0, between: 0, kills: 0, hp: 100, invulnerable: 0 };
  }
  const playing = s => ['approach', 'upload', 'extract'].includes(s.phase) && !s.paused;
  function damageState(state,amount){
    if(state.invulnerable>0||!Number.isFinite(amount)||amount<=0)return state;
    return {...state,hp:Math.max(0,state.hp-amount),invulnerable:750};
  }
  function reduce(state, event) {
    const s = { ...state };
    if (event.type === 'start' && s.phase === 'briefing') return { ...s, phase: 'approach' };
    if (event.type === 'pause' && ['approach','upload','extract'].includes(s.phase)) return { ...s, paused: !!event.value };
    if (!playing(s)) return s;
    if (event.type === 'activate' && s.phase === 'approach' && event.distance <= map.interactRadius)
      return { ...s, phase: 'upload', wave: 1, remaining: map.waveSizes[0] };
    if (event.type === 'kill' && s.phase === 'upload' && s.remaining > 0) {
      s.kills++; s.remaining--;
      if (!s.remaining && s.wave < map.waveSizes.length) s.between = map.waveDelay;
    }
    if (event.type === 'damage' && s.invulnerable <= 0 && Number.isFinite(event.amount) && event.amount > 0) {
      Object.assign(s,damageState(s,event.amount));
      if (!s.hp) s.phase = 'lost';
    }
    if (event.type === 'tick') {
      const dt = Number.isFinite(event.delta) ? Math.max(0, event.delta) : 0;
      s.elapsed += dt; s.invulnerable = Math.max(0, s.invulnerable - dt);
      if (s.phase === 'upload') {
        s.upload = Math.min(map.uploadDuration, s.upload + dt);
        if (!s.remaining && s.wave < map.waveSizes.length) {
          s.between = Math.max(0, s.between - dt);
          if (!s.between) { s.wave++; s.remaining = map.waveSizes[s.wave - 1]; }
        }
      }
    }
    if (s.phase === 'upload' && s.wave === map.waveSizes.length && !s.remaining && s.upload >= map.uploadDuration)
      s.phase = 'extract';
    if (event.type === 'extract' && s.phase === 'extract' && event.distance <= map.exitRadius) s.phase = 'won';
    return s;
  }
  const segmentRect = shared.segmentRect;
  const segmentCircle = shared.segmentCircle;
  function coverRect(r) { return { x:r.x, y:r.y-42, w:r.w, h:r.h+42 }; }
  function firstCover(a,b,padding=0) {
    return map.obstacles.reduce((nearest,r) => {
      const t=segmentRect(a,b,coverRect(r),padding);
      return t!==null && (nearest===null || t<nearest) ? t : nearest;
    },null);
  }
  function route(start, destination, padding=36, arena=map) {
    const clear=(a,b)=>arena.obstacles.every(r=>segmentRect(a,b,r,padding)===null);
    const freePoint=point=>{
      const p={...point};
      for(const r of arena.obstacles)if(segmentRect(p,p,r,padding)!==null){
        const choices=[{x:r.x-padding-2,y:p.y},{x:r.x+r.w+padding+2,y:p.y},
          {x:p.x,y:r.y-padding-2},{x:p.x,y:r.y+r.h+padding+2}];
        choices.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
        Object.assign(p,choices[0]);
      }
      return p;
    };
    const a=freePoint(start),b=freePoint(destination);
    const escape=Math.hypot(a.x-start.x,a.y-start.y)>.01;
    if(escape)return [a];
    if(clear(a,b))return [b];
    const nodes=[a,b];
    for(const r of arena.obstacles){
      for(const x of [r.x-padding-2,r.x+r.w+padding+2])
        for(const y of [r.y-padding-2,r.y+r.h+padding+2]){
          const p={x,y};if(clear(p,p))nodes.push(p);
        }
    }
    const costs=nodes.map(()=>Infinity),previous=nodes.map(()=>-1),visited=new Set();costs[0]=0;
    for(let n=0;n<nodes.length;n++){
      let at=-1;
      for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&(at<0||costs[i]<costs[at]))at=i;
      if(at<0||!Number.isFinite(costs[at]))break;
      if(at===1){
        const path=[];for(let i=1;i!==0;i=previous[i])path.unshift(nodes[i]);return path;
      }
      visited.add(at);
      for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&clear(nodes[at],nodes[i])){
        const value=costs[at]+Math.hypot(nodes[at].x-nodes[i].x,nodes[at].y-nodes[i].y);
        if(value<costs[i]){costs[i]=value;previous[i]=at;}
      }
    }
    return [];
  }
  const api = { map, initial, reduce, playing, damageState, segmentRect, segmentCircle, firstCover, coverRect, route };
  root.NeonRelayRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
