const RUNTIME = globalThis.SILVERWOLF_CONFIG;
const CHARACTER_3D = globalThis.SILVERWOLF_3D_ACTIONS || null;
const RELATIVE_GAITS = globalThis.SILVERWOLF_RELATIVE_GAITS || null;
if (!RUNTIME) throw new Error("Missing runtime config. Run node tools/build_runtime_config.cjs.");
const DIRECTIONS = RUNTIME.directions;
const FRAME_VARIANTS = RUNTIME.frameVariants;
const PLAYER_SCALE = RUNTIME.playerScale;
const PLAYER_SPEED = RUNTIME.playerSpeed;
const DASH_SPEED = RUNTIME.dashSpeed;
const SHOT_INTERVAL = RUNTIME.shotInterval;
const BULLET_SPEED = RUNTIME.bulletSpeed;
const RENDER_FPS_TARGET = RUNTIME.renderTargetFps;
const ANIMATION_TIMELINE_STEPS = RUNTIME.timelineSteps;
const RUN_CYCLE_MS = RUNTIME.runCycleMs;
const ATTACK_CYCLE_MS = RUNTIME.attackCycleMs;
const IDLE_CYCLE_MS = RUNTIME.idleCycleMs;
const ACTION_PREVIEW_MS = RUNTIME.previewMs;
const NORMALIZED_WEAPON_WIDTH = RUNTIME.weaponWidth;
const NORMALIZED_WEAPON_HEIGHT = RUNTIME.weaponHeight;
const DEBUG_TOGGLE_KEY = "F2";
const TAU = Math.PI * 2;
const WORLD = RUNTIME.world;
const timelineCache = new Map();
const ACTION_DEFS = RUNTIME.actions;
const ACTION_ORDER = Object.keys(ACTION_DEFS);
const STANCE_WEAPON = RUNTIME.stanceWeapon;
const WEAPON_ORDER = RUNTIME.weaponOrder;
const WEAPONS = RUNTIME.weapons;
const AIM_POSES = RUNTIME.aimPoses;
const WEAPON_DIRECTION_POINTS = RUNTIME.gunDirectionPoints;
const MELEE_DIRECTION_POINTS = RUNTIME.meleeDirectionPoints;
const RUN_AIM_OFFSETS = RUNTIME.runAimOffsets;

const hud = {
  hp: document.querySelector("#hud-hp"),
  action: document.querySelector("#hud-action"),
  stance: document.querySelector("#hud-stance"),
  dir: document.querySelector("#hud-dir"),
  weapon: document.querySelector("#hud-weapon"),
  frame: document.querySelector("#hud-frame"),
  fps: document.querySelector("#hud-fps"),
  debug: document.querySelector("#hud-debug"),
  hits: document.querySelector("#hud-hits"),
};

const actionUi = {
  select: document.querySelector("#action-select"),
  play: document.querySelector("#action-play"),
  auto: document.querySelector("#action-auto"),
  direction: document.querySelector("#action-direction"),
  pause: document.querySelector("#action-pause"),
  step: document.querySelector("#action-step"),
  stop: document.querySelector("#action-stop"),
  speed: document.querySelector("#action-speed"),
  status: document.querySelector("#action-status"),
  motion: document.querySelector("#action-motion"),
  origin: document.querySelector("#action-origin"),
  motionStatus: document.querySelector("#motion-status"),
};

function angleToDirection(dx, dy) {
  if (dx === 0 && dy === 0) return "down";
  const deg = Phaser.Math.RadToDeg(Math.atan2(dy, dx));
  if (deg >= -22.5 && deg < 22.5) return "right";
  if (deg >= 22.5 && deg < 67.5) return "down_right";
  if (deg >= 67.5 && deg < 112.5) return "down";
  if (deg >= 112.5 && deg < 157.5) return "down_left";
  if (deg >= 157.5 || deg < -157.5) return "left";
  if (deg >= -157.5 && deg < -112.5) return "up_left";
  if (deg >= -112.5 && deg < -67.5) return "up";
  return "up_right";
}

function directionToVector(direction) {
  const vectors = {
    right: [1, 0],
    up_right: [1, -1],
    up: [0, -1],
    up_left: [-1, -1],
    left: [-1, 0],
    down_left: [-1, 1],
    down: [0, 1],
    down_right: [1, 1],
  };
  const [x, y] = vectors[direction];
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

function weaponConfig(id) {
  return WEAPONS[id] || WEAPONS[WEAPON_ORDER[0]];
}

function directionAngle(direction) {
  const vector = directionToVector(direction);
  return Math.atan2(vector.y, vector.x);
}

function rotatePoint(point, angle, scale = 1) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: (point.x * cos - point.y * sin) * scale,
    y: (point.x * sin + point.y * cos) * scale,
  };
}

function isWeaponFront(direction) {
  return (AIM_POSES[direction] || AIM_POSES.down).front;
}

function perpendicular(vector) {
  return { x: -vector.y, y: vector.x };
}

function directionPointsForWeapon(weaponId, direction) {
  const profile = WEAPON_DIRECTION_POINTS[weaponId] || {};
  return profile[direction] || profile.down || {
    muzzleForward: 64,
    muzzleSide: 0,
    supportForward: 0,
    supportSide: 0,
  };
}

function meleePointsForWeapon(weaponId, direction) {
  const profile = MELEE_DIRECTION_POINTS[weaponId] || {};
  return profile[direction] || profile.down || {
    tipForward: 48,
    tipSide: 0,
    slashForward: 36,
    slashSide: 0,
    slashRadius: 64,
  };
}

function runAimOffset(direction, frame) {
  const offsets = RUN_AIM_OFFSETS[direction] || RUN_AIM_OFFSETS.down;
  return offsets[frame % offsets.length] || { x: 0, y: 0 };
}

function frameVariant(action, direction) {
  return FRAME_VARIANTS[action][direction] || FRAME_VARIANTS[action].default;
}

function frameCount(action, direction) {
  return frameVariant(action, direction).count;
}

function spritePath(action, direction, index) {
  const variant = frameVariant(action, direction);
  return `assets/sprites/silverwolf/${action}/silverwolf_${action}_${direction}_${String(index).padStart(2, "0")}_${variant.version}.png`;
}

function frameWeights(action, count) {
  if (action === "run" && RUNTIME.frameWeights[count]) return RUNTIME.frameWeights[count];
  return Array.from({ length: count }, () => 1);
}

function buildTimeline(action, direction) {
  const count = frameCount(action, direction);
  const key = `${action}:${direction}:${count}`;
  if (timelineCache.has(key)) return timelineCache.get(key);

  const weights = frameWeights(action, count);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const timeline = [];

  for (let step = 0; step < ANIMATION_TIMELINE_STEPS; step += 1) {
    const target = ((step + 0.5) / ANIMATION_TIMELINE_STEPS) * total;
    let cursor = 0;
    let frame = count - 1;
    for (let i = 0; i < count; i += 1) {
      cursor += weights[i];
      if (target <= cursor) {
        frame = i;
        break;
      }
    }
    timeline.push(frame);
  }

  timelineCache.set(key, timeline);
  return timeline;
}

function timelineFrame(action, direction, phase, cycleMs) {
  const timeline = buildTimeline(action, direction);
  const wrapped = ((phase % cycleMs) + cycleMs) % cycleMs;
  const step = Math.floor((wrapped / cycleMs) * ANIMATION_TIMELINE_STEPS);
  return timeline[Math.min(step, timeline.length - 1)];
}

function smoothstep(value) {
  const t = Phaser.Math.Clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function animationSample(action, direction, phase, cycleMs) {
  return SilverWolfBodyAnimation.sample(RUNTIME, action, direction, phase, cycleMs);
}

class CombatPreviewScene extends Phaser.Scene {
  constructor(isLab = false) {
    super(isLab ? "action-lab" : "combat-preview");
    this.isLab = isLab;
  }

  init(data = {}) {
    this.loadGeneration = (this.loadGeneration || 0) + 1;
    this.player = null;
    this.labOwner = data.owner || null;
    this.initialPreview = data.actionId || null;
    this.simulationTime = 0;
    this.random = this.isLab ? SilverWolfReplay.createRandom(data.seed ?? 7427) : Math.random;
    this.lastDirection = "down";
    this.runPhase = 0;
    this.attackPhase = 0;
    this.idlePhase = 0;
    this.actionPhase = 0;
    this.nextShotAt = 0;
    this.hurtFeedbackUntil = 0;
    this.feedbackWarmDirection = null;
    this.hits = 0;
    this.currentWeaponIndex = 0;
    this.currentWeaponId = WEAPON_ORDER[0];
    this.state = {
      movement: "idle",
      stance: "primary",
      action: "none",
      direction: "down",
    };
    this.activeActionId = "idle_armed_primary";
    this.actionLock = null;
    this.previewTimeline = null;
    this.actionInstanceId = 0;
    this.actionEventId = 0;
    this.actionEvents = [];
    this.eventProgress = null;
    this.previewActionId = null;
    this.previewUntil = 0;
    this.previewElapsed = 0;
    this.previewPaused = false;
    this.previewStepMs = 0;
    this.previewSpeed = 1;
    this.previewDirection = "down";
    this.previewCompleted = false;
    this.previewMotionMode = this.labOwner?.motionMode || "in_place";
    this.previewMotion = null;
    this.previewMotionStep = null;
    this.hasPointerAim = false;
    this.pointerAimValid = false;
    this.pointerFireActive = false;
    this.inputSuspended = false;
    this.aimState = SilverWolfAimInput.initial(this.lastDirection);
    this.autoPreview = false;
    this.autoPreviewIndex = 0;
    this.autoPreviewAt = 0;
    this.dashVector = { x: 0, y: 1 };
    this.dashReadyAt = 0;
    this.meleeCombo = 0;
    this.isDead = false;
    this.hp = 100;
    this.lastFrameAt = 0;
    this.measuredFps = 0;
    this.actionFxTime = 0;
    this.lastAfterimageAt = 0;
    this.recoilTime = 0;
    this.slashTime = 0;
    this.weaponPose = null;
    this.displayed3D = null;
    this.desired3D = null;
    this.bodyActionId = null;
    this.bodyActionElapsed = 0;
    this.locomotionPhase = 0;
    this.locomotionPosition = null;
    this.locomotionStop = null;
    this.locomotionStopMisses = 0;
    this.locomotionStance = null;
    this.relativeMovementDirection = null;
    this.relativeBodyDirection = null;
    this.clipLoadError = null;
    this.debugRig = new URLSearchParams(location.search).has("rigdebug") || location.hash.includes("rigdebug");
  }

  preload() {
    if (this.isLab) return;
    if (location.protocol === "file:") return;
    if (CHARACTER_3D) {
      for (const weapon of Object.values(WEAPONS)) this.load.image(weapon.texture, weapon.path);
      return;
    }

    for (const direction of DIRECTIONS) {
      for (let i = 0; i < frameCount("run", direction); i += 1) {
        this.load.image(`run_${direction}_${i}`, spritePath("run", direction, i));
      }

    }

    for (const weapon of Object.values(WEAPONS)) {
      this.load.image(weapon.texture, weapon.path);
    }
    for (const pose of SilverWolfBodyAnimation.staticAssets(RUNTIME)) this.load.image(pose.texture, pose.path);
    for (const frame of SilverWolfBodyAnimation.sequenceAssets(RUNTIME)) this.load.image(frame.texture, frame.path);
  }

  create() {
    const generation = this.loadGeneration;
    this.events.once("shutdown", () => {
      this.cancelActionTimeline("scene_shutdown");
      this.loadGeneration += 1; this.player = null;
    });
    if (this.isLab) { this.buildGame(); return; }
    if (CHARACTER_3D) {
      const load = location.protocol === "file:" ? this.loadFileProtocolTextures() : this.ensure3DCache().initial();
      load.then(() => { if (this.loadGeneration === generation) this.buildGame(); })
        .catch((error) => { console.error(error); this.show3DLoadError(error); });
      return;
    }
    if (location.protocol === "file:") {
      this.loadFileProtocolTextures()
        .then(() => { if (this.loadGeneration === generation) this.buildGame(); })
        .catch((error) => console.error("Failed to load file:// textures", error));
      return;
    }

    this.buildGame();
  }

  async loadFileProtocolTextures() {
    if (CHARACTER_3D) {
      await Promise.all([this.ensure3DCache().initial(), ...Object.values(WEAPONS)
        .map(weapon => this.loadTextureImage(weapon.texture, weapon.path))]);
      return;
    }
    const tasks = [];

    for (const direction of DIRECTIONS) {
      for (let i = 0; i < frameCount("run", direction); i += 1) {
        tasks.push(this.loadTextureImage(`run_${direction}_${i}`, spritePath("run", direction, i)));
      }

    }

    for (const weapon of Object.values(WEAPONS)) {
      tasks.push(this.loadTextureImage(weapon.texture, weapon.path));
    }
    for (const pose of SilverWolfBodyAnimation.staticAssets(RUNTIME)) tasks.push(this.loadTextureImage(pose.texture, pose.path));
    for (const frame of SilverWolfBodyAnimation.sequenceAssets(RUNTIME)) tasks.push(this.loadTextureImage(frame.texture, frame.path));

    await Promise.all(tasks);
  }

  loadTextureImage(key, src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        if (!this.textures.exists(key)) {
          this.textures.addImage(key, image);
        }
        resolve();
      };
      image.onerror = () => reject(new Error(`Could not load ${src}`));
      image.src = src;
    });
  }

  ensure3DCache() {
    if (!this.game.character3DCache) this.game.character3DCache = new SilverWolf3DClips.Cache(this.textures, CHARACTER_3D, {
      limit: 32,
      relativeManifest: RELATIVE_GAITS,
      protectedKeys: () => this.game.scene.scenes.flatMap(scene => [scene.desired3D?.texture,
        scene.player?.texture?.key, scene.playerBlend?.texture?.key,
        ...(scene.fx || []).map(item => item.texture?.key)]).filter(Boolean),
    });
    return this.game.character3DCache;
  }

  show3DLoadError(error) {
    this.clipLoadError = error.message;
    const status = document.querySelector('#character-asset-status');
    if (status) status.textContent = '动作资源加载失败，请检查 assets 文件夹后刷新。';
    if (this.isMission) this.showLoadError();
  }

  request3DClip(clip, priority = true) {
    const cache = this.ensure3DCache();
    if (cache.has(clip)) { cache.touch(clip); return true; }
    cache.request(clip, priority).catch(error => this.show3DLoadError(error));
    return false;
  }

  render3DBody(actionId, direction, elapsed, visual = null, selectedClip = null) {
    const desired = selectedClip || SilverWolf3DClips.clip(CHARACTER_3D, actionId, direction);
    this.desired3D = desired;
    const ready = this.request3DClip(desired);
    const cache = this.ensure3DCache();
    const locomotionFallback = ACTION_DEFS[actionId]?.mode.includes('run')
      ? SilverWolf3DClips.clip(CHARACTER_3D, SilverWolf3DClips.locomotionActions(this.state.stance)[1], direction) : null;
    const relativeFallback = desired.movementDirection && SilverWolf3DClips.relativeFallback(
      RELATIVE_GAITS, actionId, direction, desired.movementDirection, candidate => cache.has(candidate));
    const armedIdle = desired.movementDirection && SilverWolf3DClips.clip(CHARACTER_3D, 'idle_armed_primary', direction);
    const fallback = relativeFallback || (cache.has(locomotionFallback) ? locomotionFallback
      : cache.has(armedIdle) ? armedIdle : SilverWolf3DClips.clip(CHARACTER_3D, 'idle_unarmed', direction));
    const clip = visual?.clip || (ready ? desired : fallback);
    const fallbackElapsed = fallback === locomotionFallback || fallback === relativeFallback
      ? elapsed / desired.cycleMs * fallback.cycleMs : this.idlePhase;
    const frame = visual?.frame ?? SilverWolf3DClips.frame(clip, ready ? elapsed : fallbackElapsed);
    this.displayed3D = {clip, frame, loading: !ready};
    this.player.setTexture(clip.texture, frame).setOrigin(clip.origin.x, clip.origin.y)
      .setScale(clip.displayScale).setRotation(0).setAlpha(1).setTint(0xffffff);
    this.setBodyRegistration(clip);
    this.playerBlend.setAlpha(0);
    const status = document.querySelector('#character-asset-status');
    if (status) status.textContent = ready ? '3D 动作已就绪 · 8 个方向' : this.clipLoadError
      ? '动作资源加载失败，请检查 assets 文件夹后刷新。' : '正在载入这个动作…';
    cache.trim();
  }

  update3DLocomotion(actionId, direction, delta, preview, input = {x:0,y:0}) {
    let clip = SilverWolf3DClips.clip(CHARACTER_3D, actionId, direction);
    const running = ACTION_DEFS[actionId]?.mode.includes('run');
    const previousRunning = ACTION_DEFS[this.bodyActionId]?.mode.includes('run');
    const previous = this.locomotionPosition;
    const displacement = previous ? {x:this.player.x - previous.x, y:this.player.y - previous.y} : {x:0,y:0};
    const distance = Math.hypot(displacement.x, displacement.y);
    const validDistance = distance <= PLAYER_SPEED * Math.max(delta, 50) / 1000 * 2;
    this.locomotionPosition = {x:this.player.x, y:this.player.y};
    const relative = Boolean(RELATIVE_GAITS && !this.isLab && !preview && this.state.stance === 'primary');
    const cache = this.ensure3DCache();
    const cacheStance = `${this.state.stance}/${relative ? 'relative' : 'legacy'}`;
    if (this.locomotionStance !== this.state.stance || cache.locomotionKey !== cacheStance) {
      this.locomotionStance = this.state.stance;
      cache.warmLocomotion(this.state.stance, relative).catch(error => this.show3DLoadError(error));
    }
    if (preview) { this.locomotionStop = null; return {elapsed:this.previewElapsed}; }
    if (relative && running && RELATIVE_GAITS.clips[actionId]) {
      this.relativeMovementDirection = SilverWolf3DClips.movementDirection(
        validDistance ? displacement : {x:0,y:0}, input, this.relativeMovementDirection || direction);
      this.relativeBodyDirection = direction;
      clip = SilverWolf3DClips.relativeClip(RELATIVE_GAITS, actionId, direction, this.relativeMovementDirection);
    }
    if (relative) {
      const body = this.relativeBodyDirection || direction, movement = this.relativeMovementDirection || direction;
      if (cache.relativeWarmKey !== `${body}/${movement}`)
        cache.warmRelative(body, movement).catch(error => this.show3DLoadError(error));
    }
    const stop = relative ? RELATIVE_GAITS.stops?.[this.relativeBodyDirection]?.[this.relativeMovementDirection]
      : CHARACTER_3D.locomotionStops?.[this.state.stance]?.[direction];
    if (stop && (running || !this.bodyActionId)) this.request3DClip(stop, false);
    // Root distance is measured after the previous physics/collision step. Direction changes
    // keep the same normalized gait phase, even when authored cycle durations differ.
    if (previousRunning && validDistance)
      this.locomotionPhase = SilverWolf3DClips.advancePhase(this.locomotionPhase, distance,
        running ? clip : this.desired3D, PLAYER_SPEED);
    if (running) {
      this.locomotionStop = null;
      return {elapsed:this.locomotionPhase * clip.cycleMs, clip};
    }
    const idle = SilverWolf3DClips.locomotionActions(this.state.stance)[0] === actionId;
    if (previousRunning && idle && !this.actionLock && stop) {
      if (this.request3DClip(stop)) this.locomotionStop = {clip:stop,
        direction:stop.bodyDirection || direction, movementDirection:stop.movementDirection || null,
        variant:SilverWolf3DClips.stopVariant(stop,this.locomotionPhase), elapsed:0};
      else { this.locomotionStop = null; this.locomotionStopMisses++; }
    } else if (this.locomotionStop) {
      if (!idle || this.actionLock || (!relative && this.locomotionStop.direction !== direction)) this.locomotionStop = null;
      else this.locomotionStop.elapsed += delta;
    }
    const transition = this.locomotionStop;
    if (transition && transition.elapsed >= transition.clip.cycleMs) {
      this.locomotionStop = null;
      this.bodyActionElapsed = 0;
    }
    return {visual:this.locomotionStop ? {clip:transition.clip,
      frame:SilverWolf3DClips.stopFrame(transition.clip,transition.variant,transition.elapsed)} : null};
  }

  buildGame() {
    const measureRender = () => {
      if (!this.sys.isActive()) return;
      const now = performance.now();
      if (this.lastFrameAt) {
        const fps = 1000 / Math.max(now - this.lastFrameAt, 1);
        this.measuredFps = this.measuredFps ? Phaser.Math.Linear(this.measuredFps, fps, 0.06) : fps;
      }
      this.lastFrameAt = now;
      if (hud.fps) hud.fps.textContent = this.measuredFps ? `${Math.round(this.measuredFps)} RENDER` : "-- RENDER";
    };
    this.game.events.on("postrender", measureRender);
    this.events.once("shutdown", () => this.game.events.off("postrender", measureRender));
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);

    this.drawArena();

    this.playerShadow = this.add.ellipse(0, 0, 116, 34, 0x03040a, 0.28);
    this.playerShadow.setDepth(6);

    const initialClip = CHARACTER_3D && SilverWolf3DClips.clip(CHARACTER_3D, 'idle_unarmed', 'down');
    const initialTexture = initialClip?.texture || "run_down_0";
    this.player = this.physics.add.image(WORLD.width / 2, WORLD.height / 2, initialTexture, initialClip ? 0 : undefined);
    this.player.setScale(PLAYER_SCALE);
    this.player.setOrigin(RUNTIME.origin.x, RUNTIME.origin.y);
    this.player.setDepth(10);
    this.player.body.setSize(RUNTIME.bodyCollider.width, RUNTIME.bodyCollider.height);
    this.player.body.setOffset(RUNTIME.bodyCollider.offset.x, RUNTIME.bodyCollider.offset.y);
    this.player.setCollideWorldBounds(true);

    this.playerBlend = this.add.image(this.player.x, this.player.y, initialTexture, initialClip ? 0 : undefined);
    this.playerBlend.setScale(PLAYER_SCALE);
    this.playerBlend.setOrigin(RUNTIME.origin.x, RUNTIME.origin.y);
    this.playerBlend.setDepth(11);
    this.playerBlend.setAlpha(0);

    this.weaponSprite = this.add.image(this.player.x, this.player.y, weaponConfig(this.currentWeaponId).texture);
    this.weaponSprite.setDepth(12);
    this.weaponSprite.setAlpha(1);

    this.handOverlay = this.add.graphics();
    this.handOverlay.setDepth(13);

    this.slashOverlay = this.add.graphics();
    this.slashOverlay.setDepth(22);

    this.actionOverlay = this.add.graphics();
    this.actionOverlay.setDepth(23);
    this.actionLabel = this.add.text(0, 0, "", {
      fontFamily: "Consolas, monospace",
      fontSize: "13px",
      resolution: renderDensity(),
      color: "#e8fbff",
      backgroundColor: "rgba(6, 10, 20, 0.58)",
      padding: { x: 6, y: 3 },
    });
    this.actionLabel.setOrigin(0.5, 1);
    this.actionLabel.setDepth(30);
    this.actionLabel.setAlpha(0);

    this.rigDebugOverlay = this.add.graphics();
    this.rigDebugOverlay.setDepth(90);
    this.rigDebugText = this.add.text(0, 0, "", {
      fontFamily: "Consolas, monospace",
      fontSize: "12px",
      resolution: renderDensity(),
      color: "#dffbff",
      backgroundColor: "rgba(5, 8, 18, 0.72)",
      padding: { x: 6, y: 4 },
    });
    this.rigDebugText.setDepth(91);
    this.rigDebugText.setVisible(false);

    this.cameras.main.startFollow(this.player, true, 0.09, 0.09);
    this.cameras.main.setZoom(renderDensity());

    this.keys = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      arrowUp: Phaser.Input.Keyboard.KeyCodes.UP,
      arrowLeft: Phaser.Input.Keyboard.KeyCodes.LEFT,
      arrowDown: Phaser.Input.Keyboard.KeyCodes.DOWN,
      arrowRight: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      one: Phaser.Input.Keyboard.KeyCodes.ONE,
      two: Phaser.Input.Keyboard.KeyCodes.TWO,
      three: Phaser.Input.Keyboard.KeyCodes.THREE,
      q: Phaser.Input.Keyboard.KeyCodes.Q,
      x: Phaser.Input.Keyboard.KeyCodes.X,
      r: Phaser.Input.Keyboard.KeyCodes.R,
      shift: Phaser.Input.Keyboard.KeyCodes.SHIFT,
      f: Phaser.Input.Keyboard.KeyCodes.F,
      e: Phaser.Input.Keyboard.KeyCodes.E,
      g: Phaser.Input.Keyboard.KeyCodes.G,
      h: Phaser.Input.Keyboard.KeyCodes.H,
      j: Phaser.Input.Keyboard.KeyCodes.J,
      k: Phaser.Input.Keyboard.KeyCodes.K,
      l: Phaser.Input.Keyboard.KeyCodes.L,
      c: Phaser.Input.Keyboard.KeyCodes.C,
      v: Phaser.Input.Keyboard.KeyCodes.V,
      b: Phaser.Input.Keyboard.KeyCodes.B,
      n: Phaser.Input.Keyboard.KeyCodes.N,
      m: Phaser.Input.Keyboard.KeyCodes.M,
      z: Phaser.Input.Keyboard.KeyCodes.Z,
      t: Phaser.Input.Keyboard.KeyCodes.T,
      y: Phaser.Input.Keyboard.KeyCodes.Y,
      rigDebug: Phaser.Input.Keyboard.KeyCodes[DEBUG_TOGGLE_KEY],
    });

    this.bullets = [];
    this.targets = [];
    this.fx = [];
    this.crosshair = this.add.graphics();
    this.crosshair.setDepth(40);

    this.spawnTargets();
    this.spawnInteractionProps();
    this.bindGameplayInput();
    const feedbackChanged = () => {
      const settings = globalThis.SilverWolfFeedback?.settings;
      if (!settings?.shake || !settings.intensity) this.cameras.main.shakeEffect?.reset();
      if (!settings?.intensity) {
        this.hurtFeedbackUntil = 0;
        this.player.clearTint();
        for (let i = this.fx.length - 1; i >= 0; i--) if (this.fx[i].combatFeedbackFx) {
          this.fx[i].destroy(); this.fx.splice(i, 1);
        }
      }
    };
    window.addEventListener('silverwolf-feedback-change', feedbackChanged);
    this.events.once('shutdown', () => {
      window.removeEventListener('silverwolf-feedback-change', feedbackChanged);
      globalThis.SilverWolfFeedback?.silence();
    });
    if (this.isLab) {
      this.physics.world.pause();
      this.cameras.main.stopFollow();
      // startFollow enabled integer scroll rounding; stopFollow alone does not clear it.
      this.cameras.main.roundPixels = false;
      this.motionOverlay = this.add.graphics().setDepth(5);
      this.clearPreviewMotion();
      this.previewDirection = this.labOwner.direction;
      this.previewSpeed = this.labOwner.speed;
      this.previewAction(this.initialPreview);
      this.update(0, 0);
      this.cameras.main.centerOn(this.player.x, this.player.y);
    } else {
      if (this.isMission) return;
      this.lab = new SilverWolfActionLab(this, () => new CombatPreviewScene(true));
      window.silverWolfActionDemo = this.lab.api;
      this.events.once("shutdown", () => this.lab.destroy());
      if (new URLSearchParams(location.search).get("sample") === "chibi3d") {
        this.time.delayedCall(0, () => this.lab.previewChibi("idle_unarmed"));
      }
    }
  }

  drawArena() {
    this.add.rectangle(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, 0x10121d).setDepth(0);

    const grid = this.add.graphics();
    grid.setDepth(1);
    grid.lineStyle(1, 0x29304a, 0.58);
    for (let x = 0; x <= WORLD.width; x += 80) {
      grid.lineBetween(x, 0, x, WORLD.height);
    }
    for (let y = 0; y <= WORLD.height; y += 80) {
      grid.lineBetween(0, y, WORLD.width, y);
    }

    grid.lineStyle(2, 0x2df2ff, 0.13);
    for (let x = -WORLD.height; x < WORLD.width; x += 280) {
      grid.lineBetween(x, WORLD.height, x + WORLD.height, 0);
    }
    for (let x = 0; x < WORLD.width + WORLD.height; x += 280) {
      grid.lineBetween(x, 0, x - WORLD.height, WORLD.height);
    }

    const pads = [
      [520, 420, 280, 120],
      [1820, 420, 360, 130],
      [760, 1280, 430, 130],
      [1900, 1280, 310, 110],
    ];
    for (const [x, y, w, h] of pads) {
      const pad = this.add.rectangle(x, y, w, h, 0x171b2a, 0.9);
      pad.setStrokeStyle(2, 0x55e7ff, 0.28);
      pad.setDepth(2);
    }
  }

  releaseInput() {
    globalThis.SilverWolfFeedback?.silence();
    this.cameras?.main?.shakeEffect?.reset();
    this.input?.keyboard?.resetKeys();
    this.input?.activePointer?.reset();
    this.pointerAimValid = false;
    this.pointerFireActive = false;
    this.inputSuspended = true;
    if (this.aimState) this.aimState.target = null;
    this.player?.setVelocity(0, 0);
    // An interrupted user attack must not emit a delayed shot after returning.
    if (['dash', 'melee_dash_slash', 'charged_shot_primary', 'melee_slash_1', 'melee_slash_2'].includes(this.actionLock?.id)) {
      this.cancelActionTimeline('input_released');
    }
  }

  bindGameplayInput() {
    const controller = new AbortController(), canvas = this.game.canvas;
    const on = (node, type, fn, capture = false) => node.addEventListener(type, fn, { signal: controller.signal, capture });
    const release = () => this.releaseInput();
    const validCanvasEvent = event => event.target === canvas && !document.hidden;
    const activatePointer = event => {
      if (!validCanvasEvent(event) || this.isLabFocused()) return;
      this.hasPointerAim = true;
      this.pointerAimValid = true;
      this.inputSuspended = false;
    };
    on(canvas, 'pointermove', activatePointer);
    on(canvas, 'pointerdown', event => {
      if (!validCanvasEvent(event)) return;
      document.getElementById('game-root').focus({ preventScroll: true });
      activatePointer(event);
      if (event.button === 0 && this.pointerAimValid) this.pointerFireActive = true;
    });
    on(window, 'pointerup', event => { if (event.button === 0) this.pointerFireActive = false; }, true);
    on(canvas, 'pointerleave', release);
    on(canvas, 'pointercancel', release);
    on(window, 'blur', release);
    on(document, 'visibilitychange', () => { if (document.hidden) release(); });
    on(document, 'pointermove', event => {
      if (event.target !== canvas && !this.inputSuspended) release();
    }, true);
    on(document, 'pointerdown', event => {
      if (event.target !== canvas) release();
    }, true);
    on(document, 'focusin', event => { if (event.target.closest?.('[data-game-ui]')) release(); }, true);
    on(window, 'keydown', event => {
      if (document.hidden || this.isLabFocused()) return;
      // Phaser tracks held keys itself. OS repeat must not resurrect a key reset by blur/UI.
      if (event.repeat) { event.stopImmediatePropagation(); return; }
      this.inputSuspended = false;
    }, true);
    this.events.once('shutdown', () => controller.abort());
  }

  resolveLiveAim(move, pointer = this.input.activePointer.positionToCamera(this.cameras.main)) {
    this.aimState = SilverWolfAimInput.resolve(this.aimState, {
      origin: this.player, pointer, move, armed: this.state.stance !== 'unarmed',
      pointerValid: this.pointerAimValid && !this.inputSuspended && !this.isLabFocused(),
      hasPointerAim: this.hasPointerAim,
    });
    return this.aimState;
  }

  spawnTargets() {
    const points = [
      [880, 600],
      [1680, 640],
      [720, 1120],
      [1520, 1180],
      [2020, 940],
    ];

    for (const [x, y] of points) {
      const target = this.add.container(x, y);
      const shadow = this.add.ellipse(0, 22, 82, 24, 0x02040b, 0.22);
      const ring = this.add.circle(0, 0, 34, 0x102136, 0.92);
      const core = this.add.circle(0, 0, 18, 0x75f7ff, 0.86);
      const eye = this.add.rectangle(0, 0, 46, 8, 0xd665ff, 0.88);
      ring.setStrokeStyle(2, 0x80f5ff, 0.65);
      target.add([shadow, ring, core, eye]);
      target.setDepth(8);
      target.hp = 3;
      target.targetId = this.targets.length;
      target.radius = 44;
      target.pulse = this.random() * Math.PI * 2;
      this.targets.push(target);
    }
  }

  update(time, delta) {
    if (!this.player) return;
    if (!this.isLab) {
      this.simulationTime += delta;
      time = this.simulationTime;
    }
    if (this.isLab && !this.replaying) this.updateAutoPreview(this.simulationTime);

    const input = this.readMoveInput();
    const uiFocused = this.isLabFocused();
    const pointer = this.input.activePointer;
    const pointerWorld = pointer.positionToCamera(this.cameras.main);
    const liveFireHeld = !uiFocused && !this.inputSuspended &&
      ((this.pointerFireActive && this.pointerAimValid && pointer.leftButtonDown()) || this.keys.space.isDown);
    if (this.isLab && !this.replaying && (input.x || input.y || liveFireHeld)) {
      this.stopPreview();
      return;
    }
    const previewDef = ACTION_DEFS[this.previewActionId];
    const previousPreviewElapsed = this.previewElapsed;
    const waitingClip = CHARACTER_3D && previewDef && SilverWolf3DClips.clip(CHARACTER_3D, this.previewActionId, this.previewDirection);
    const waitingFor3D = waitingClip && !this.request3DClip(waitingClip);
    const visualDelta = waitingFor3D ? 0 : previewDef ? (this.previewPaused ? this.previewStepMs : delta * this.previewSpeed) : delta;
    this.previewStepMs = 0;
    if (previewDef) this.previewElapsed += visualDelta;
    if (this.isLab) this.simulationTime += visualDelta;
    const visualTime = previewDef ? this.previewElapsed : time;
    this.recoilTime = Math.max(0, this.recoilTime - visualDelta);
    this.slashTime = Math.max(0, this.slashTime - visualDelta);
    this.actionFxTime = Math.max(0, this.actionFxTime - visualDelta);
    this.idlePhase += visualDelta;
    const aim = previewDef ? { direction: this.previewDirection, vector: directionToVector(this.previewDirection) }
      : this.resolveLiveAim(input, pointerWorld);
    const aimVector = aim.vector;
    if (!previewDef) this.lastDirection = aim.direction;
    const previewFiring = previewDef?.loop && previewDef.mode.includes("shoot");
    if (this.isLab && previewDef) this.advancePreviewMotion(previousPreviewElapsed, this.previewElapsed);
    this.advanceActionTimeline(this.simulationTime);
    if (!this.isLab) {
      this.handleActionInput(time);
      if (liveFireHeld && !this.isDead && !this.actionLock && this.state.stance === "melee") {
        this.beginAction("melee_slash_1", time);
      }
    }
    const fireHeld = previewDef ? Boolean(previewFiring) : liveFireHeld && !this.isDead && !this.actionLock;
    const blocked = this.isActionMovementLocked();
    const moving = !this.isDead && !blocked && (input.x !== 0 || input.y !== 0);

    if (previewDef || this.isDead || blocked || this.inputSuspended) {
      this.player.setVelocity(0, 0);
    } else if (this.actionLock?.id === "dash" || this.actionLock?.id === "melee_dash_slash") {
      this.player.setVelocity(this.dashVector.x * DASH_SPEED, this.dashVector.y * DASH_SPEED);
    } else if (moving) {
      this.player.setVelocity(input.x * PLAYER_SPEED, input.y * PLAYER_SPEED);
    } else {
      this.player.setVelocity(0, 0);
    }

    const activeDirection = previewDef ? this.previewDirection : this.lastDirection;
    if (CHARACTER_3D && !this.isLab && this.feedbackWarmDirection !== activeDirection) {
      this.feedbackWarmDirection = activeDirection;
      this.ensure3DCache().request(SilverWolf3DClips.clip(CHARACTER_3D, 'hit_light', activeDirection))
        .catch(error => this.show3DLoadError(error));
    }
    this.lastDirection = activeDirection;
    this.state.direction = activeDirection;
    this.state.movement = moving || previewDef?.mode.includes("run") ? "run" : "idle";
    if (fireHeld) this.attackPhase += visualDelta;
    else this.attackPhase = 0;
    this.actionPhase += visualDelta;

    const actionId = this.resolveAction(moving, fireHeld, time);
    this.activeActionId = actionId;
    const actionDef = ACTION_DEFS[actionId];
    const visualMoving = actionDef.mode.includes("run") || actionDef.mode === "dash" || actionDef.mode === "melee_dash" || moving;
    if (visualMoving) {
      const bodyDelta = this.isLab && this.previewMotionMode === "travel" && !actionDef.loop
        ? Math.max(0, Math.min(this.previewElapsed, actionDef.cycle) - Math.min(previousPreviewElapsed, actionDef.cycle))
        : visualDelta;
      this.runPhase += bodyDelta;
    }
    const bodyPhase = visualMoving ? this.runPhase : this.idlePhase;
    const bodySequence = SilverWolfBodyAnimation.sequence(RUNTIME, actionId, activeDirection);
    const bodyCycle = bodySequence?.cycleMs || (visualMoving ? RUN_CYCLE_MS : IDLE_CYCLE_MS);
    this.virtualFrame = Math.floor((((bodyPhase % bodyCycle) + bodyCycle) % bodyCycle / bodyCycle) * ANIMATION_TIMELINE_STEPS);

    if (CHARACTER_3D) {
      const locomotion = this.update3DLocomotion(actionId, activeDirection, visualDelta, previewDef, input);
      if (this.bodyActionId !== actionId) { this.bodyActionId = actionId; this.bodyActionElapsed = 0; }
      else this.bodyActionElapsed += visualDelta;
      const elapsed = locomotion.elapsed ?? (previewDef ? this.previewElapsed : this.actionLock?.id === actionId
        ? Math.max(0, this.simulationTime - this.actionLock.startedAt) : this.bodyActionElapsed);
      this.render3DBody(actionId, activeDirection, elapsed, locomotion.visual, locomotion.clip);
      const clip = this.desired3D;
      const visualPhase = clip.loop ? elapsed % clip.cycleMs : Math.min(clip.cycleMs, elapsed);
      this.virtualFrame = Math.min(ANIMATION_TIMELINE_STEPS - 1, Math.floor(visualPhase / clip.cycleMs * ANIMATION_TIMELINE_STEPS));
    } else if (bodySequence) {
      const frame = SilverWolfBodyAnimation.sequenceFrame(bodySequence, bodyPhase);
      this.setCharacterTexture(`${bodySequence.texturePrefix}_${frame}`, bodySequence);
    } else if (visualMoving) {
      this.setCharacterAnimation("run", activeDirection, this.runPhase, RUN_CYCLE_MS);
    } else {
      const pose = SilverWolfBodyAnimation.staticPose(RUNTIME, actionId, activeDirection);
      this.setCharacterTexture(pose?.texture || `run_${activeDirection}_0`, pose);
    }

    this.applyAnimationPolish(actionId, visualMoving, fireHeld, visualTime);
    if (CHARACTER_3D) {
      if (!this.isDead && this.simulationTime < this.hurtFeedbackUntil) this.player.setTint(0xffa5b6);
      else this.player.clearTint();
    }
    this.syncPlayerBlend();
    this.playerShadow.setPosition(this.player.x, this.player.y + (CHARACTER_3D || bodySequence ? 0 : 48));
    this.updateWeaponRig(activeDirection, visualMoving, fireHeld, visualTime, actionId, aimVector);

    const canFire = fireHeld && ["shoot_stand_primary", "shoot_run_primary", "shoot_stand_secondary", "shoot_run_secondary"].includes(actionId);
    if (canFire && visualDelta > 0 && visualTime >= this.nextShotAt) {
      const weapon = weaponConfig(this.currentWeaponId);
      this.fire(activeDirection);
      this.nextShotAt = visualTime + weapon.shotInterval;
    }
    this.updateBullets(visualDelta);
    this.updateTargets(visualTime, visualDelta);
    this.updateFx(visualDelta);
    this.updateSlashFx(activeDirection);
    this.updateActionFx(actionId, visualTime);
    if (this.isLab) {
      if (this.previewMotionMode === "travel") this.player.body.reset(this.player.x, this.player.y);
      this.drawPreviewMotion();
      // No camera easing after a paused/manual step. Live keeps its original camera.
      this.cameras.main.centerOn(this.player.x, this.player.y);
    }
    if (this.isLab || !this.pointerAimValid) this.crosshair.clear();
    else this.drawCrosshair(pointerWorld);
    this.updateHud(actionId, activeDirection);
  }

  readMoveInput() {
    if (this.replaying || this.inputSuspended || this.isLabFocused()) return { x: 0, y: 0 };
    let x = 0;
    let y = 0;
    if (this.keys.left.isDown || this.keys.arrowLeft.isDown) x -= 1;
    if (this.keys.right.isDown || this.keys.arrowRight.isDown) x += 1;
    if (this.keys.up.isDown || this.keys.arrowUp.isDown) y -= 1;
    if (this.keys.down.isDown || this.keys.arrowDown.isDown) y += 1;
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  handleActionInput(time) {
    if (Phaser.Input.Keyboard.JustDown(this.keys.rigDebug)) {
      this.debugRig = !this.debugRig;
    }
    if (this.inputSuspended || this.isLabFocused()) { this.input.keyboard.resetKeys(); return; }
    if (Phaser.Input.Keyboard.JustDown(this.keys.one)) this.selectWeapon(0, time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.two)) this.selectWeapon(1, time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.three)) this.selectWeapon(2, time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.q)) {
      this.selectWeapon((this.currentWeaponIndex + 1) % WEAPON_ORDER.length, time);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.x)) this.beginAction("holster_weapon", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.r)) this.beginAction(this.state.stance === "secondary" ? "reload_secondary" : "reload_primary", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.shift)) this.beginAction("dash", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.f)) {
      if (this.beginAction(this.keys.shift.isDown ? "melee_dash_slash" : this.meleeCombo ? "melee_slash_2" : "melee_slash_1", time)) {
        this.meleeCombo = (this.meleeCombo + 1) % 2;
      }
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.e)) this.beginAction("hack_interact", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.g)) this.beginAction("interact", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.h)) this.beginAction("hit_light", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.j)) this.beginAction("hit_heavy", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.c)) this.beginAction("charged_shot_primary", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.v)) this.beginAction("skill_cast_short", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.b)) this.beginAction("skill_cast_long", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.n)) this.beginAction("ultimate_start", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.m)) this.beginAction("ultimate_loop", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.z)) this.beginAction("ultimate_end", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.t)) this.beginAction("taunt", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.y)) this.beginAction("victory", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.k)) this.beginAction("death", time);
    if (Phaser.Input.Keyboard.JustDown(this.keys.l)) this.beginAction("revive", time);
  }

  selectWeapon(index, time) {
    const nextId = WEAPON_ORDER[Phaser.Math.Wrap(index, 0, WEAPON_ORDER.length)];
    const weapon = weaponConfig(nextId);
    const stance = weapon.type === "melee" ? "melee" : nextId === "tactical_pistol" ? "secondary" : "primary";
    const action = stance === "primary" ? "switch_to_primary" : stance === "secondary" ? "switch_to_secondary" : "switch_to_melee";
    if (!this.beginAction(action, time)) return false;
    this.recoilTime = 0;
    this.slashTime = 0;
    return true;
  }

  runFrame(direction) {
    return timelineFrame("run", direction, this.runPhase, RUN_CYCLE_MS);
  }

  setBodyRegistration(pose = null) {
    if (pose?.frameSize) {
      const reg = SilverWolf3DClips.registration(RUNTIME, pose, this.isMission ? 0 : null);
      this.player.body.setSize(reg.width, reg.height, false).setOffset(reg.x, reg.y);
      return;
    }
    const {origin, offset} = SilverWolfBodyAnimation.registration(RUNTIME, pose);
    if (this.player.originX === origin.x && this.player.originY === origin.y) return;
    this.player.setOrigin(origin.x, origin.y);
    this.player.body.setOffset(offset.x, offset.y);
    // Equal origin/offset compensation keeps the existing physics position valid.
    // Do not reset it from the render object: physics may already have stepped this frame.
  }

  setCharacterTexture(textureKey, pose = null) {
    this.player.setTexture(textureKey);
    this.setBodyRegistration(pose || SilverWolfBodyAnimation.texturePose(RUNTIME, textureKey));
    this.blendBodyPose = null;
    this.player.setAlpha(1);
    this.playerBlend.setAlpha(0);
  }

  setCharacterAnimation(action, direction, phase, cycleMs) {
    const sample = SilverWolfBodyAnimation.sample(RUNTIME, action, direction, phase, cycleMs, this.activeActionId);
    const currentKey = `${action}_${direction}_${sample.frame}`;
    const nextKey = `${action}_${direction}_${sample.nextFrame}`;
    this.player.setTexture(currentKey);
    this.setBodyRegistration(SilverWolfBodyAnimation.texturePose(RUNTIME, currentKey));
    this.blendBodyPose = null;
    this.player.setAlpha(1);

    if (sample.overlayAlpha > 0 && nextKey !== currentKey && this.textures.exists(nextKey)) {
      this.playerBlend.setTexture(nextKey);
      this.blendBodyPose = SilverWolfBodyAnimation.texturePose(RUNTIME, nextKey);
      this.playerBlend.setAlpha(sample.overlayAlpha);
    } else {
      this.playerBlend.setAlpha(0);
    }
  }

  syncPlayerBlend() {
    this.playerBlend.setPosition(this.player.x, this.player.y);
    this.playerBlend.setScale(this.player.scaleX, this.player.scaleY);
    this.playerBlend.setRotation(this.player.rotation);
    const origin = this.playerBlend.alpha > 0
      ? SilverWolfBodyAnimation.registration(RUNTIME, this.blendBodyPose).origin
      : {x: this.player.originX, y: this.player.originY};
    this.playerBlend.setOrigin(origin.x, origin.y);
  }

  applyAnimationPolish(actionId, moving, fireHeld, time) {
    if (CHARACTER_3D) {
      this.playerBlend.setAlpha(0);
      this.playerShadow.setScale(1);
      return;
    }
    // The rendered model already contains its body motion. Keep its camera scale and ground root intact.
    if (SilverWolfBodyAnimation.sequence(RUNTIME, actionId, this.lastDirection)) {
      this.player.setScale(PLAYER_SCALE).setRotation(0).setAlpha(1).setTint(0xffffff);
      this.playerBlend.setAlpha(0).setTint(0xffffff);
      this.playerShadow.setScale(1);
      return;
    }
    const runCycle = (this.runPhase % RUN_CYCLE_MS) / RUN_CYCLE_MS;
    const idleCycle = (this.idlePhase % IDLE_CYCLE_MS) / IDLE_CYCLE_MS;
    const attackCycle = (this.attackPhase % ATTACK_CYCLE_MS) / ATTACK_CYCLE_MS;
    const footPulse = moving ? Math.sin(runCycle * TAU * 2) : 0;
    const bodySway = moving ? Math.sin(runCycle * TAU) : Math.sin(idleCycle * TAU) * 0.28;
    const recoil = fireHeld ? Math.max(0, Math.sin(attackCycle * TAU)) : 0;
    const lock = this.actionLock;
    const lockedProgress = this.actionProgress(time);
    let scaleX = PLAYER_SCALE * (1 + footPulse * 0.012 - recoil * 0.006);
    let scaleY = PLAYER_SCALE * (1 - footPulse * 0.01 - recoil * 0.008);
    let rotation = bodySway * 0.012;
    // This is a planted single-pose baseline, not a procedural breathing animation.
    if (SilverWolfBodyAnimation.staticPose(RUNTIME, actionId, this.lastDirection)) rotation = 0;
    let alpha = 1;
    let tint = 0xffffff;

    if (actionId.includes("shoot")) rotation -= directionToVector(this.lastDirection).x * recoil * 0.018;
    if (actionId === "dash" || actionId === "melee_dash_slash") {
      scaleX *= 1.1;
      scaleY *= 0.9;
      rotation += directionToVector(this.lastDirection).x * 0.08;
    }
    if (actionId.startsWith("hit") || actionId === "knockback") {
      const kick = Math.sin(lockedProgress * Math.PI) * 0.11;
      rotation -= directionToVector(this.lastDirection).x * kick;
      tint = actionId === "hit_heavy" ? 0xffb6e8 : 0xd9fbff;
    }
    if (actionId === "downed" || actionId === "death") {
      rotation = directionToVector(this.lastDirection).x * 1.22 + 1.14;
      scaleY *= 0.62;
      alpha = actionId === "death" ? 0.72 : 0.9;
      tint = 0x9ca3ba;
    }
    if (actionId === "revive") {
      const rise = 1 - lockedProgress;
      rotation = directionToVector(this.lastDirection).x * rise * 1.12 + rise * 1.05;
      scaleY *= 0.62 + lockedProgress * 0.38;
    }
    if (actionId.includes("skill") || actionId.includes("ultimate") || actionId === "hack_interact") {
      tint = 0xf0c4ff;
      scaleX *= 1 + Math.sin(time / 70) * 0.012;
      scaleY *= 1 - Math.sin(time / 70) * 0.01;
    }
    if (actionId === "taunt" || actionId === "victory") rotation = Math.sin(time / 130) * 0.045;

    this.player.setScale(scaleX, scaleY);
    this.player.setRotation(rotation);
    this.player.setAlpha(alpha);
    this.player.setTint(tint);
    this.playerBlend.setTint(tint);
    this.playerShadow.setScale(1 + footPulse * 0.045, 1 - footPulse * 0.025);
  }

  aimPose(direction, moving, aimVector = null) {
    const base = AIM_POSES[direction] || AIM_POSES.down;
    const vector = aimVector || directionToVector(direction);
    const side = perpendicular(vector);
    const runCycle = (this.runPhase / RUN_CYCLE_MS) * TAU;
    const bob = moving ? Math.sin(runCycle * 2) : 0;
    const sway = moving ? Math.sin(runCycle) : 0;
    const runFrame = moving ? animationSample("run", direction, this.runPhase, RUN_CYCLE_MS).frame : 0;
    const frameOffset = moving ? runAimOffset(direction, runFrame) : { x: 0, y: 0 };

    return {
      direction,
      vector,
      side,
      front: base.front,
      runFrame,
      grip: {
        x: this.player.x + vector.x * 35 + frameOffset.x + side.x * sway * 1.1,
        y: this.player.y - 47 + vector.y * 20 + frameOffset.y + bob * 1.3 + side.y * sway * 1.1,
      },
    };
  }

  weaponSocket(direction, moving) {
    return this.aimPose(direction, moving).grip;
  }

  calibratedWeaponPoints(weapon, pose, recoilDistance) {
    if (weapon.type === "melee") {
      const melee = meleePointsForWeapon(this.currentWeaponId, pose.direction);
      const attackPoint = {
        x: pose.grip.x + pose.vector.x * melee.tipForward + pose.side.x * melee.tipSide,
        y: pose.grip.y + pose.vector.y * melee.tipForward + pose.side.y * melee.tipSide,
      };
      const slashCenter = {
        x: pose.grip.x + pose.vector.x * melee.slashForward + pose.side.x * melee.slashSide,
        y: pose.grip.y + pose.vector.y * melee.slashForward + pose.side.y * melee.slashSide,
      };
      return {
        muzzle: attackPoint,
        attackPoint,
        support: null,
        melee,
        slashCenter,
      };
    }

    const points = directionPointsForWeapon(this.currentWeaponId, pose.direction);
    const reach = points.muzzleForward - recoilDistance;
    const muzzle = {
      x: pose.grip.x + pose.vector.x * reach + pose.side.x * (points.muzzleSide || 0),
      y: pose.grip.y + pose.vector.y * reach + pose.side.y * (points.muzzleSide || 0),
    };
    const support =
      weapon.support && points.supportForward
        ? {
            x:
              pose.grip.x +
              pose.vector.x * points.supportForward +
              pose.side.x * (points.supportSide || 0),
            y:
              pose.grip.y +
              pose.vector.y * points.supportForward +
              pose.side.y * (points.supportSide || 0),
          }
        : null;

    return { muzzle, support, points };
  }

  updateWeaponRig(direction, moving, fireHeld, time, actionId, aimVector) {
    const weapon = weaponConfig(this.currentWeaponId);
    if (CHARACTER_3D) {
      this.weaponSprite.setVisible(false);
      this.handOverlay.clear();
      const clip = this.eventProgress !== null ? SilverWolf3DClips.clip(CHARACTER_3D, actionId, direction)
        : this.displayed3D?.clip || SilverWolf3DClips.clip(CHARACTER_3D, actionId, direction);
      const frame = this.eventProgress !== null ? SilverWolf3DClips.frame(clip,this.eventProgress * clip.cycleMs)
        : this.displayed3D?.frame ?? SilverWolf3DClips.frame(clip,this.previewElapsed);
      const sockets = clip.weaponFrames?.[frame];
      if (!sockets || !this.isWeaponVisible(actionId)) { this.weaponPose = null; this.drawRigDebug(null); return; }
      const toWorld = p => SilverWolf3DClips.point(clip, this.player, p);
      const grip = toWorld(sockets.grip), muzzle = toWorld(sockets.muzzle), support = toWorld(sockets.support);
      const vector = aimVector || directionToVector(direction), side = perpendicular(vector);
      this.weaponPose = {weapon, direction, vector, side, angle: Math.atan2(vector.y, vector.x),
        runFrame: frame, grip, muzzle, support, attackPoint: muzzle,
        front: AIM_POSES[direction]?.front !== false,
        rigPoints: {muzzle, support, attackPoint: muzzle, slashCenter: grip}};
      this.drawRigDebug(this.weaponPose);
      return;
    }
    if (!this.isWeaponVisible(actionId)) {
      this.weaponSprite.setVisible(false);
      this.handOverlay.clear();
      this.weaponPose = null;
      this.drawRigDebug(null);
      return;
    }

    this.weaponSprite.setVisible(true);
    const pose = this.aimPose(direction, moving, aimVector);
    const recoilRatio = this.recoilTime > 0 ? this.recoilTime / 95 : 0;
    const recoilDistance = (weapon.recoilDistance || 0) * recoilRatio;
    const angleKick = (weapon.recoilAngle || 0) * recoilRatio;
    const lock = this.actionLock;
    const progress = this.actionProgress(time);
    let actionAngle = 0;
    let actionLift = 0;
    if (actionId.includes("reload")) {
      actionAngle = Math.sin(progress * Math.PI) * 0.62;
      actionLift = Math.sin(progress * Math.PI) * 14;
    }
    if (actionId.includes("switch") || actionId === "holster_weapon") {
      actionAngle = Math.sin(progress * Math.PI) * 0.9;
      actionLift = Math.sin(progress * Math.PI) * 28;
    }
    if (actionId.includes("melee")) actionAngle = Math.sin(progress * Math.PI) * 1.25;
    if (actionId === "charged_shot_primary") actionLift = -Math.sin(progress * Math.PI) * 9;
    const angle = Math.atan2(pose.vector.y, pose.vector.x) - angleKick + actionAngle;
    const grip = {
      x: pose.grip.x - pose.vector.x * recoilDistance + pose.side.x * actionLift,
      y: pose.grip.y - pose.vector.y * recoilDistance + pose.side.y * actionLift,
    };
    const adjustedPose = { ...pose, grip };
    const rigPoints = this.calibratedWeaponPoints(weapon, adjustedPose, recoilDistance);
    const weaponAlpha = actionId === "holster_weapon" ? 1 - progress : weapon.type === "melee" && !ACTION_DEFS[actionId].meleeWindow && !fireHeld ? 0.76 : 1;

    this.weaponSprite.setTexture(weapon.texture);
    this.weaponSprite.setOrigin(weapon.grip.x / NORMALIZED_WEAPON_WIDTH, weapon.grip.y / NORMALIZED_WEAPON_HEIGHT);
    this.weaponSprite.setScale(weapon.scale);
    this.weaponSprite.setRotation(angle);
    this.weaponSprite.setPosition(grip.x, grip.y);
    this.weaponSprite.setDepth(pose.front ? 12 : 9);
    this.weaponSprite.setAlpha(weaponAlpha);

    // All sockets follow the actual image transform, including lift and recoil.
    const toWorld = (point) => SilverWolfRules.imagePoint(point, weapon.grip,
      this.weaponSprite.scaleX, this.weaponSprite.scaleY, angle, grip.x, grip.y);
    const muzzle = toWorld(weapon.muzzle);
    const support = weapon.support ? toWorld(weapon.support) : null;
    rigPoints.muzzle = muzzle;
    rigPoints.support = support;
    if (weapon.type === "melee") rigPoints.attackPoint = muzzle;

    this.weaponPose = {
      weapon,
      direction,
      vector: pose.vector,
      side: pose.side,
      angle,
      runFrame: pose.runFrame,
      grip,
      muzzle,
      attackPoint: rigPoints.attackPoint || muzzle,
      support,
      rigPoints,
      front: pose.front,
    };
    this.drawHandOverlay(grip, support, angle, weapon.type, pose.front, time, actionId);
    this.drawRigDebug(this.weaponPose);
  }

  drawHandOverlay(grip, support, angle, type, front, time, actionId) {
    this.handOverlay.clear();
    this.handOverlay.setDepth(front ? 13 : 11.5);

    const actionPulse = actionId.includes("shoot") ? 0.12 : actionId.includes("reload") ? 0.08 : 0;
    const pulse = 0.85 + Math.sin(time / 90) * (0.05 + actionPulse);
    const drawGlove = (point, radius) => {
      this.handOverlay.fillStyle(0x1d1b26, 0.98);
      this.handOverlay.fillEllipse(point.x, point.y, radius * 1.42 * pulse, radius * 1.02 * pulse);
      this.handOverlay.lineStyle(2, 0x7eecff, 0.36);
      this.handOverlay.strokeEllipse(point.x, point.y, radius * 1.42 * pulse, radius * 1.02 * pulse);
      this.handOverlay.fillStyle(0x8067bf, 0.62);
      this.handOverlay.fillCircle(point.x + Math.cos(angle) * radius * 0.34, point.y + Math.sin(angle) * radius * 0.34, radius * 0.24);
    };

    drawGlove(grip, type === "melee" ? 6.5 : 7.5);
    if (support) drawGlove(support, 5.8);

    const wristBack = rotatePoint({ x: -20, y: 4 }, angle, 1);
    this.handOverlay.lineStyle(type === "melee" ? 5 : 6, 0x252131, 0.92);
    this.handOverlay.lineBetween(grip.x + wristBack.x, grip.y + wristBack.y, grip.x, grip.y);
    this.handOverlay.lineStyle(2, 0xbe96ff, 0.42);
    this.handOverlay.lineBetween(grip.x + wristBack.x, grip.y + wristBack.y, grip.x + wristBack.x * 0.32, grip.y + wristBack.y * 0.32);
  }

  drawRigDebug(pose) {
    this.rigDebugOverlay.clear();
    if (!this.debugRig || !pose) {
      this.rigDebugText.setVisible(false);
      return;
    }

    const drawCross = (point, color, size = 7) => {
      this.rigDebugOverlay.lineStyle(2, color, 0.95);
      this.rigDebugOverlay.lineBetween(point.x - size, point.y, point.x + size, point.y);
      this.rigDebugOverlay.lineBetween(point.x, point.y - size, point.x, point.y + size);
    };

    this.rigDebugOverlay.lineStyle(1, 0xffffff, 0.42);
    this.rigDebugOverlay.strokeCircle(this.player.x, this.player.y, 5);
    const targetPoint = pose.weapon.type === "melee" ? pose.attackPoint : pose.muzzle;

    this.rigDebugOverlay.lineStyle(3, 0x6cf8ff, 0.65);
    this.rigDebugOverlay.lineBetween(pose.grip.x, pose.grip.y, targetPoint.x, targetPoint.y);
    this.rigDebugOverlay.lineStyle(2, 0xffe066, 0.68);
    this.rigDebugOverlay.lineBetween(
      pose.grip.x,
      pose.grip.y,
      pose.grip.x + pose.vector.x * 116,
      pose.grip.y + pose.vector.y * 116
    );

    drawCross({ x: this.player.x, y: this.player.y }, 0xffffff, 5);
    drawCross(pose.grip, 0xff4fd8, 8);
    drawCross(targetPoint, 0x5cf7ff, 10);
    if (pose.support) drawCross(pose.support, 0x8cff7a, 7);

    this.rigDebugText.setVisible(true);
    this.rigDebugText.setPosition(pose.grip.x + 14, pose.grip.y - 62);
    this.rigDebugText.setText([
      `dir ${pose.direction}`,
      `weapon ${pose.weapon.label}`,
      `runFrame ${pose.runFrame ?? 0}`,
      `grip ${Math.round(pose.grip.x)},${Math.round(pose.grip.y)}`,
      `${pose.weapon.type === "melee" ? "tip" : "muzzle"} ${Math.round(targetPoint.x)},${Math.round(targetPoint.y)}`,
    ]);
  }

  muzzlePoint(direction) {
    if (this.weaponPose && this.weaponPose.direction === direction) {
      return {
        x: this.weaponPose.muzzle.x,
        y: this.weaponPose.muzzle.y,
        vector: this.weaponPose.vector,
      };
    }

    const vector = directionToVector(direction);
    return {
      x: this.player.x + vector.x * 72,
      y: this.player.y + vector.y * 72 - 36,
      vector,
    };
  }

  resolveShot(direction) {
    const muzzle = this.muzzlePoint(direction);
    const aim = this.isLab ? null : this.aimState;
    const resolved = SilverWolfAimInput.resolveShot({ muzzle, vector: muzzle.vector,
      target: aim?.target, near: aim?.near });
    return { ...resolved, origin: { x: muzzle.x, y: muzzle.y } };
  }

  shotObstruction() { return null; }

  fire(direction, bornAt = this.simulationTime) {
    const weapon = weaponConfig(this.currentWeaponId);
    const shot = this.resolveShot(direction);
    shot.blockedAt = this.shotObstruction(shot);
    const { x: startX, y: startY } = shot.origin, { vector } = shot;
    const bullet = this.add.circle(startX, startY, 5, 0x7bf9ff, 1);
    bullet.setStrokeStyle(2, 0xffffff, 0.85);
    bullet.setDepth(18);
    bullet.vx = vector.x * (weapon.bulletSpeed || BULLET_SPEED);
    bullet.vy = vector.y * (weapon.bulletSpeed || BULLET_SPEED);
    bullet.life = shot.blockedAt ? 0 : SilverWolfRules.combat.projectileLifeMs;
    bullet.setVisible(!shot.blockedAt);
    bullet.bornAt = bornAt;
    bullet.spawn = { x: startX, y: startY };
    bullet.weaponId = this.currentWeaponId;
    bullet.shot = shot;
    this.bullets.push(bullet);
    this.recoilTime = 95;
    this.combatFeedback('shot', shot.origin, vector);

    if (shot.blockedAt) {
      this.events.emit('weaponfire', { bullet, trail: null, flash: null, shot });
      return bullet;
    }

    const trail = this.add.line(0, 0, startX, startY, startX - vector.x * 38, startY - vector.y * 38, 0x62eaff, 0.65);
    trail.setLineWidth(3);
    trail.setDepth(17);
    trail.life = 95;
    this.fx.push(trail);

    const flash = this.add.graphics();
    flash.setDepth(21);
    const flashScale = weapon.muzzleFxScale || 1;
    flash.fillStyle(0xffffff, 0.88);
    flash.fillCircle(startX, startY, 8 * flashScale);
    flash.lineStyle(2, 0x6cf8ff, 0.95);
    const flashLine = { from: { x: startX, y: startY },
      to: { x: startX + vector.x * 28 * flashScale, y: startY + vector.y * 28 * flashScale } };
    flash.lineBetween(flashLine.from.x, flashLine.from.y, flashLine.to.x, flashLine.to.y);
    flash.shotLine = flashLine;
    flash.life = 70;
    this.fx.push(flash);
    this.events.emit('weaponfire', { bullet, trail, flash, shot });
    return bullet;
  }

  meleeAttack(direction, instance, event) {
    if (!instance || !event) return;
    const weapon = weaponConfig(this.currentWeaponId);
    const vector = directionToVector(direction);
    const origin = this.weaponPose?.rigPoints?.slashCenter || this.weaponPose?.grip || this.player;

    for (const target of this.targets) {
      if (!target.active) continue;
      const dx = target.x - origin.x;
      const dy = target.y - origin.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 0.001) continue;
      if (distance > (weapon.slashRange || 96)) continue;
      const dot = (dx / distance) * vector.x + (dy / distance) * vector.y;
      if (dot > 0.42 && SilverWolfTimeline.claimHit(instance, target.targetId)) {
        this.hitTarget(target, target.x, target.y);
        this.recordActionEvent(instance, { ...event, type: "hit", targetId: target.targetId });
      }
    }
  }

  updateBullets(delta) {
    if (delta <= 0) return;
    for (let i = this.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = this.bullets[i];
      if (bullet.life <= 0) { bullet.destroy(); this.bullets.splice(i, 1); continue; }
      const elapsed = Math.min(delta, bullet.life, Math.max(0, this.simulationTime - bullet.bornAt));
      const start = { x: bullet.x, y: bullet.y };
      const end = { x: start.x + bullet.vx * elapsed / 1000, y: start.y + bullet.vy * elapsed / 1000 };
      bullet.life -= elapsed;

      let nearest = null, victim = null;
      for (const target of this.targets) {
        if (!target.active) continue;
        const t = SilverWolfRules.segmentCircle(start, end, target, target.radius);
        if (t !== null && (nearest === null || t < nearest)) { nearest = t; victim = target; }
      }
      bullet.setPosition(end.x, end.y);
      if (victim) this.hitTarget(victim, start.x + (end.x - start.x) * nearest, start.y + (end.y - start.y) * nearest, bullet.shot?.vector);

      if (
        victim ||
        bullet.life <= 0 ||
        bullet.x < 0 ||
        bullet.x > WORLD.width ||
        bullet.y < 0 ||
        bullet.y > WORLD.height
      ) {
        bullet.destroy();
        this.bullets.splice(i, 1);
      }
    }
  }

  combatFeedback(kind, point, vector = null) {
    if (this.isLab) return;
    const settings = globalThis.SilverWolfFeedback?.settings || { intensity: 0, shake: false };
    const strength = settings.intensity;
    const sound = globalThis.SilverWolfFeedback?.play(kind) || false;
    const p = point || { x: this.player.x, y: this.player.y - 70 };
    let shook = false;
    if (kind === 'hurt') {
      this.hurtFeedbackUntil = strength > 0 ? this.simulationTime + 140 : 0;
      if (settings.shake && strength > 0) {
        this.cameras.main.shake(120, .0014 * strength, false);
        shook = true;
      }
    }
    if (kind !== 'shot' && strength > 0) {
      const color = { hit: 0xa4ffdd, cover: 0x92a9bc, kill: 0xffc887, hurt: 0xff8caa }[kind] || 0xa4ffdd;
      const burst = this.add.graphics().setDepth(370);
      burst.lineStyle(2, color, .85 * strength);
      const angle = vector ? Math.atan2(vector.y, vector.x) : 0;
      const count = kind === 'kill' ? 7 : kind === 'hurt' ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const a = kind === 'kill' || kind === 'hurt' ? i * TAU / count : angle + (i - 1) * .65;
        const inner = 4, outer = (kind === 'kill' ? 25 : 16) * (.5 + .5 * strength);
        burst.lineBetween(p.x + Math.cos(a) * inner, p.y + Math.sin(a) * inner,
          p.x + Math.cos(a) * outer, p.y + Math.sin(a) * outer);
      }
      if (kind === 'kill') burst.strokeCircle(p.x, p.y, 12);
      burst.life = burst.duration = kind === 'kill' ? 210 : 130;
      burst.combatFeedbackFx = true;
      this.fx.push(burst);
    }
    this.events.emit('combatfeedback', { kind, x: p.x, y: p.y, vector, time: this.simulationTime,
      intensity: strength, sound, shake: shook });
  }

  hitTarget(target, x, y, vector = null) {
    target.hp -= 1;
    this.hits += 1;
    const intensity = globalThis.SilverWolfFeedback?.settings.intensity ?? 0;
    target.setScale(1 + .12 * intensity);
    target.hitPulse = 90;
    this.combatFeedback(target.hp <= 0 ? 'kill' : 'hit', { x, y }, vector);

    if (target.hp <= 0) {
      target.hp = 3;
      target.setPosition(
        360 + Math.floor(this.random() * (WORLD.width - 719)),
        300 + Math.floor(this.random() * (WORLD.height - 599))
      );
    }
  }

  updateTargets(time, delta) {
    if (delta <= 0) return;
    for (const target of this.targets) {
      const offset = Math.sin(time / 280 + target.pulse) * 4;
      target.y += offset * 0.012 * delta / (1000 / 60);
      target.rotation = Math.sin(time / 900 + target.pulse) * 0.08;
      if (target.hitPulse > 0) {
        target.hitPulse = Math.max(0, target.hitPulse - delta);
        target.setScale(1 + 0.12 * (globalThis.SilverWolfFeedback?.settings.intensity ?? 0) * (target.hitPulse / 90) ** 2);
      }
    }
  }

  updateFx(delta) {
    if (delta <= 0) return;
    for (let i = this.fx.length - 1; i >= 0; i -= 1) {
      const item = this.fx[i];
      item.life -= delta;
      item.alpha = Phaser.Math.Clamp(item.life / (item.duration || 130), 0, 1) * (item.startAlpha ?? 1);
      if (item.ghostScale) {
        const scale = 0.92 + 0.08 * item.life / item.duration;
        item.setScale(item.ghostScale.x * scale, item.ghostScale.y * scale);
      }
      if (item.life <= 0) {
        item.destroy();
        this.fx.splice(i, 1);
      }
    }
  }

  updateSlashFx(direction) {
    this.slashOverlay.clear();
    const instance = this.isLab ? this.previewTimeline : this.actionLock;
    const window = ACTION_DEFS[instance?.id]?.meleeWindow;
    if (!window || instance.status !== "active" || instance.elapsed < window.startMs || instance.elapsed >= window.endMs) return;
    const weapon = weaponConfig(this.currentWeaponId);
    if (weapon.type !== "melee") return;

    const progress = (instance.elapsed - window.startMs) / (window.endMs - window.startMs);
    const baseAngle = directionAngle(direction);
    const pose = this.weaponPose;
    const slashCenter = pose?.rigPoints?.slashCenter || { x: this.player.x, y: this.player.y - 34 };
    const radius = pose?.rigPoints?.melee?.slashRadius || 72;
    const centerX = slashCenter.x;
    const centerY = slashCenter.y;
    const start = baseAngle - 0.8 + progress * 0.45;
    const end = baseAngle + 0.58 + progress * 0.45;
    const alpha = Math.sin(progress * Math.PI);

    this.slashOverlay.lineStyle(12, 0x76f5ff, 0.18 * alpha);
    this.slashOverlay.beginPath();
    this.slashOverlay.arc(centerX, centerY, radius, start, end);
    this.slashOverlay.strokePath();

    this.slashOverlay.lineStyle(4, 0xffffff, 0.65 * alpha);
    this.slashOverlay.beginPath();
    this.slashOverlay.arc(centerX, centerY, radius + 7, start + 0.12, end - 0.06);
    this.slashOverlay.strokePath();
  }

  drawCrosshair(pointerWorld) {
    this.crosshair.clear();
    this.crosshair.lineStyle(2, 0x8dfaff, 0.88);
    this.crosshair.strokeCircle(pointerWorld.x, pointerWorld.y, 13);
    this.crosshair.lineBetween(pointerWorld.x - 20, pointerWorld.y, pointerWorld.x - 7, pointerWorld.y);
    this.crosshair.lineBetween(pointerWorld.x + 7, pointerWorld.y, pointerWorld.x + 20, pointerWorld.y);
    this.crosshair.lineBetween(pointerWorld.x, pointerWorld.y - 20, pointerWorld.x, pointerWorld.y - 7);
    this.crosshair.lineBetween(pointerWorld.x, pointerWorld.y + 7, pointerWorld.x, pointerWorld.y + 20);
  }

  spawnInteractionProps() {
    const terminal = this.add.container(1320, 700);
    const shadow = this.add.ellipse(0, 32, 92, 24, 0x03040a, 0.26);
    const body = this.add.rectangle(0, 0, 68, 78, 0x121d31, 0.96);
    const screen = this.add.rectangle(0, -8, 52, 34, 0x64efff, 0.2);
    const scan = this.add.rectangle(0, -8, 42, 3, 0xd875ff, 0.88);
    body.setStrokeStyle(2, 0x6aefff, 0.5);
    screen.setStrokeStyle(1, 0xb2fbff, 0.55);
    terminal.add([shadow, body, screen, scan]);
    terminal.setDepth(7);
    terminal.pulse = 0.7;
    this.terminal = terminal;

    const pickup = this.add.container(1160, 1010);
    const pickupShadow = this.add.ellipse(0, 15, 46, 14, 0x02040b, 0.28);
    const chip = this.add.rectangle(0, 0, 22, 34, 0xb670ff, 0.94);
    chip.setStrokeStyle(2, 0x82f6ff, 0.82);
    pickup.add([pickupShadow, chip]);
    pickup.setDepth(7);
    pickup.pulse = 1.2;
    this.pickupProp = pickup;
  }

  isLabFocused() {
    return Boolean(document.activeElement?.closest("[data-game-ui]"));
  }

  actionProgress(time) {
    if (this.eventProgress !== null) return this.eventProgress;
    if (this.previewActionId) {
      const def = ACTION_DEFS[this.previewActionId];
      return SilverWolfRules.progress(this.previewElapsed, def.cycle, def.loop);
    }
    return this.actionLock ? SilverWolfRules.progress(time - this.actionLock.startedAt, this.actionLock.duration, false) : 0;
  }

  setPreviewDirection(direction) {
    if (!this.isLab) return this.lab.setDirection(direction);
    if (!DIRECTIONS.includes(direction)) return false;
    if (CHARACTER_3D && ACTION_DEFS[this.previewActionId]?.mode.includes('run')) {
      const from = SilverWolf3DClips.clip(CHARACTER_3D, this.previewActionId, this.previewDirection);
      const to = SilverWolf3DClips.clip(CHARACTER_3D, this.previewActionId, direction);
      if (from && to) this.previewElapsed *= to.cycleMs / from.cycleMs;
    }
    this.previewDirection = direction;
    if (actionUi.direction) actionUi.direction.value = direction;
    return true;
  }

  togglePreviewPause() {
    if (!this.isLab) return this.lab.ensurePreview().togglePreviewPause();
    if (!this.previewActionId) this.previewAction(actionUi.select.value);
    this.previewPaused = !this.previewPaused;
    if (this.previewPaused) {
      this.autoPreview = false;
      // Commit pending pose changes without advancing the simulation before declaring it paused.
      this.update(0, 0);
    }
    return this.previewPaused;
  }

  clearPreviewMotion() {
    const position = {x:this.player.x,y:this.player.y};
    this.previewMotion = {origin:position,distance:0,blocked:false,trace:[{...position}],truncated:false};
    this.previewMotionStep = null;
  }

  resetPreviewPosition() {
    if (!this.isLab) return false;
    const paused = this.previewPaused;
    this.autoPreview = false;
    this.player.body.reset(WORLD.width / 2, WORLD.height / 2);
    this.clearPreviewMotion();
    this.previewAction(this.previewActionId);
    this.previewPaused = paused;
    this.update(0, 0);
    return true;
  }

  advancePreviewMotion(fromMs, toMs) {
    this.previewMotionStep = null;
    if (this.previewMotionMode !== "travel") return;
    const position = {x:this.player.x,y:this.player.y};
    const result = SilverWolfLabMotion.advance(RUNTIME, this.previewActionId, this.previewDirection, fromMs, toMs, position);
    this.previewMotionStep = {position,fromMs,toMs,actionId:this.previewActionId,direction:this.previewDirection};
    this.player.setPosition(result.position.x, result.position.y);
    this.previewMotion.distance += result.distance;
    if (result.requestedDistance > 0) this.previewMotion.blocked = result.blocked;
    if (result.distance > 1e-8) {
      this.previewMotion.trace.push({...result.position});
      if (this.previewMotion.trace.length > 240) {this.previewMotion.trace.shift();this.previewMotion.truncated=true;}
    }
  }

  getPreviewMotion() {
    const motion = this.previewMotion;
    return {mode:this.previewMotionMode,model:SilverWolfLabMotion.model,origin:{...motion.origin},
      position:{x:this.player.x,y:this.player.y},distance:motion.distance,
      displacement:{x:this.player.x-motion.origin.x,y:this.player.y-motion.origin.y},
      blocked:motion.blocked,tracePoints:motion.trace.length,traceTruncated:motion.truncated};
  }

  drawPreviewMotion() {
    const overlay = this.motionOverlay, motion = this.previewMotion;
    overlay.clear();
    if (this.previewMotionMode !== "travel") return;
    const footOffset = CHARACTER_3D ? 0 : 48;
    overlay.lineStyle(2,0x81ead5,.65);
    for(let i=1;i<motion.trace.length;i++)overlay.lineBetween(motion.trace[i-1].x,motion.trace[i-1].y+footOffset,motion.trace[i].x,motion.trace[i].y+footOffset);
    const {x,y}=motion.origin;
    overlay.lineStyle(2,0xf0bb7e,.95);
    overlay.strokeCircle(x,y+footOffset,12);overlay.lineBetween(x-20,y+footOffset,x+20,y+footOffset);overlay.lineBetween(x,y+footOffset-20,x,y+footOffset+20);
  }

  stepPreview() {
    if (!this.isLab) return this.lab.ensurePreview().stepPreview();
    if (!this.previewActionId) this.previewAction(actionUi.select.value);
    this.previewPaused = true;
    this.autoPreview = false;
    this.previewStepMs += 1000 / 60;
  }

  stopPreview() {
    return (this.labOwner || this.lab).leave();
  }

  toggleAutoPreview() {
    if (!this.isLab) return this.lab.ensurePreview().toggleAutoPreview();
    this.autoPreview = !this.autoPreview;
    this.autoPreviewAt = 0;
    if (actionUi.auto) actionUi.auto.classList.toggle("is-active", this.autoPreview);
  }

  updateAutoPreview(time) {
    if (!this.autoPreview || time < this.autoPreviewAt) return;
    this.previewAction(ACTION_ORDER[this.autoPreviewIndex]);
    this.autoPreviewIndex = (this.autoPreviewIndex + 1) % ACTION_ORDER.length;
    const clip = CHARACTER_3D && SilverWolf3DClips.clip(CHARACTER_3D, this.previewActionId, this.previewDirection);
    this.autoPreviewAt = time + Math.max(ACTION_PREVIEW_MS, clip?.cycleMs || ACTION_DEFS[this.previewActionId].cycle) + 260;
  }

  previewAction(actionId) {
    if (!this.isLab) return this.lab.enter(actionId);
    const def = ACTION_DEFS[actionId];
    if (!def) return false;
    this.cancelActionTimeline("preview_replaced");
    for (const item of [...this.bullets, ...this.fx]) item.destroy();
    this.bullets = [];
    this.fx = [];
    this.lastAfterimageAt = 0;
    this.isDead = false;
    this.actionLock = null;
    this.previewActionId = actionId;
    this.previewUntil = Infinity;
    this.previewElapsed = 0;
    this.previewPaused = false;
    this.previewStepMs = 0;
    this.previewCompleted = false;
    this.previewMotionStep = null;
    this.runPhase = 0;
    this.idlePhase = 0;
    this.attackPhase = 0;
    this.nextShotAt = 0;
    this.recoilTime = 0;
    this.slashTime = 0;
    this.actionPhase = 0;
    this.applyStance(def.stance);
    this.previewTimeline = this.createActionInstance(actionId, this.simulationTime, def.loop && actionId !== "death");
    if (actionUi.select) actionUi.select.value = actionId;
    return true;
  }

  applyStance(stance) {
    if (stance && stance !== "any") {
      this.state.stance = stance;
      if (CHARACTER_3D && this.game.character3DCache && this.locomotionStance !== stance) {
        this.locomotionStance = stance;
        this.ensure3DCache().warmLocomotion(stance, Boolean(RELATIVE_GAITS && !this.isLab && stance === 'primary'))
          .catch(error => this.show3DLoadError(error));
      }
      if (STANCE_WEAPON[stance]) {
        this.currentWeaponId = STANCE_WEAPON[stance];
        this.currentWeaponIndex = WEAPON_ORDER.indexOf(this.currentWeaponId);
        if (this.weaponSprite) this.weaponSprite.setTexture(weaponConfig(this.currentWeaponId).texture);
      }
    }
  }

  beginAction(actionId, time, options = {}) {
    const def = ACTION_DEFS[actionId];
    if (!def) return false;
    if (this.isLab) {
      const live = this.labOwner.live;
      this.stopPreview();
      return live.beginAction(actionId, undefined, options);
    }
    const startedAt = time ?? this.simulationTime;
    if (actionId === 'dash' && startedAt < this.dashReadyAt) return false;
    this.advanceActionTimeline(startedAt);
    if (!SilverWolfRules.canStart(ACTION_DEFS, this.actionLock, actionId, startedAt, this.isDead)) return false;
    this.cancelActionTimeline("interrupted", startedAt, actionId);
    if (actionId === "reload_primary" && this.state.stance === "unarmed") this.applyStance("primary");
    if (actionId === "reload_secondary" && this.state.stance === "unarmed") this.applyStance("secondary");
    if (actionId.startsWith("melee")) this.applyStance("melee");
    if (!options.keepWeapon) this.applyStance(def.stance);

    if (actionId === "death") { this.isDead = true; this.hp = 0; }
    if (!options.damageAlreadyApplied) {
      if (actionId === "hit_light") this.hp = Math.max(1, this.hp - 5);
      if (actionId === "hit_heavy" || actionId === "knockback") this.hp = Math.max(1, this.hp - 12);
      if (["hit_light", "hit_heavy", "knockback"].includes(actionId)) this.combatFeedback('hurt');
    }

    const vector = directionToVector(this.lastDirection);
    this.dashVector = vector;
    if (actionId === 'dash') {
      const movement = this.readMoveInput();
      if (movement.x || movement.y) this.dashVector = movement;
      this.dashReadyAt = startedAt + SilverWolfRules.combat.dashCooldownMs;
    }
    this.previewActionId = null;
    this.previewUntil = 0;
    this.actionPhase = 0;
    this.actionFxTime = def.cycle;
    this.actionLock = this.createActionInstance(actionId, startedAt);
    return true;
  }

  createActionInstance(actionId, time, loop = false) {
    const instance = SilverWolfTimeline.create(ACTION_DEFS, actionId, time, ++this.actionInstanceId, { loop });
    instance.weaponId = this.currentWeaponId;
    this.recordActionEvent(instance, { type: "enter", at: time, phaseMs: 0 });
    return instance;
  }

  recordActionEvent(instance, event) {
    const row = { sequence: ++this.actionEventId, instanceId: instance.instanceId, actionId: instance.id,
      ...event, processedAt: this.simulationTime };
    this.actionEvents.push(row);
    if (this.actionEvents.length > 256) this.actionEvents.shift();
    return row;
  }

  cancelActionTimeline(reason, time = this.simulationTime, nextActionId = null) {
    const instance = this.isLab ? this.previewTimeline : this.actionLock;
    const event = SilverWolfTimeline.cancel(instance, time, reason);
    if (event) this.recordActionEvent(instance, { ...event, nextActionId });
    if (this.isLab) this.previewTimeline = null;
    else this.actionLock = null;
    this.slashTime = 0;
    this.slashOverlay?.clear();
  }

  readActionAim() {
    if (this.isLab) return { direction: this.previewDirection, vector: directionToVector(this.previewDirection) };
    return this.resolveLiveAim(this.readMoveInput());
  }

  advanceActionTimeline(time) {
    const instance = this.isLab ? this.previewTimeline : this.actionLock;
    const events = SilverWolfTimeline.advance(ACTION_DEFS, instance, time);
    for (const event of events) {
      if (event.type === "fire" || event.type === "melee_sample") {
        const finalPosition = {x:this.player.x,y:this.player.y};
        const motionStep = this.isLab ? this.previewMotionStep : null;
        if (motionStep) {
          const eventPhase = Math.max(motionStep.fromMs, Math.min(event.phaseMs, motionStep.toMs));
          const sampled = SilverWolfLabMotion.advance(RUNTIME, motionStep.actionId, motionStep.direction,
            motionStep.fromMs, eventPhase, motionStep.position);
          this.player.setPosition(sampled.position.x, sampled.position.y);
        }
        const aim = this.readActionAim();
        const mode = ACTION_DEFS[instance.id].mode;
        const moving = mode.includes("run") || mode === "dash" || mode === "melee_dash";
        this.lastDirection = aim.direction;
        // Refresh the old action's sockets before any new action can switch its weapon.
        this.eventProgress = event.phaseMs / instance.duration;
        try {
          this.updateWeaponRig(aim.direction, moving, false, event.at, instance.id, aim.vector);
          if (event.type === "fire") {
            const bullet = this.fire(aim.direction, event.at);
            this.nextShotAt = (this.isLab ? this.previewElapsed : time) + weaponConfig(this.currentWeaponId).shotInterval;
            this.recordActionEvent(instance, { ...event, weaponId: bullet.weaponId, direction: aim.direction,
              muzzle: { ...bullet.spawn }, vector: { ...bullet.shot.vector },
              target: bullet.shot.target, shotReason: bullet.shot.reason, blockedAt: bullet.shot.blockedAt });
          } else this.meleeAttack(aim.direction, instance, event);
        } finally {
          this.eventProgress = null;
          if (motionStep) this.player.setPosition(finalPosition.x, finalPosition.y);
        }
      } else {
        if (event.type === "revive") { this.isDead = false; this.hp = 100; }
        this.recordActionEvent(instance, event);
      }
    }
    if (instance?.status === "completed") {
      if (this.isLab) this.previewCompleted = true;
      else this.actionLock = null;
    }
  }

  resolveAction(moving, fireHeld, time) {
    if (this.isDead && this.actionLock?.id !== "revive") {
      this.state.action = "death";
      return "death";
    }

    if (this.actionLock) {
      this.state.action = ACTION_DEFS[this.actionLock.id].mode;
      return this.actionLock.id;
    }

    if (this.previewActionId && time < this.previewUntil) {
      this.state.action = ACTION_DEFS[this.previewActionId].mode;
      return this.previewActionId;
    }
    this.previewActionId = null;

    if (fireHeld && this.state.stance === "primary") {
      this.state.action = "shoot";
      return moving ? "shoot_run_primary" : "shoot_stand_primary";
    }
    if (fireHeld && this.state.stance === "secondary") {
      this.state.action = "shoot";
      return moving ? "shoot_run_secondary" : "shoot_stand_secondary";
    }
    if (fireHeld && this.state.stance === "melee") {
      this.state.action = "melee";
      return "melee_slash_1";
    }
    if (this.state.stance === "unarmed") {
      this.state.action = "none";
      return moving ? "run_unarmed" : "idle_unarmed";
    }
    if (this.state.stance === "primary") {
      this.state.action = "none";
      return moving ? "run_armed_primary" : "idle_armed_primary";
    }
    if (this.state.stance === "secondary") {
      this.state.action = "none";
      return moving ? "run_armed_secondary" : "idle_armed_secondary";
    }
    this.state.action = "none";
    return moving ? "run_armed_melee" : "idle_armed_melee";
  }

  isActionMovementLocked() {
    if (!this.actionLock) return false;
    return !["dash", "melee_dash_slash", "hit_light", "hit_heavy", "knockback"].includes(this.actionLock.id);
  }

  isWeaponVisible(actionId) {
    if (this.isDead || ["death", "downed", "revive"].includes(actionId)) return false;
    if (actionId === "holster_weapon" && this.actionLock) return true;
    return this.state.stance !== "unarmed";
  }

  addAfterimage(color = 0x80f6ff) {
    const ghost = this.add.image(this.player.x, this.player.y, this.player.texture.key, this.player.frame.name);
    ghost.setOrigin(this.player.originX, this.player.originY);
    ghost.setScale(this.player.scaleX, this.player.scaleY);
    ghost.setRotation(this.player.rotation);
    ghost.setDepth(7);
    ghost.setTint(color);
    ghost.setAlpha(0.22);
    ghost.life = ghost.duration = 170;
    ghost.startAlpha = 0.22;
    ghost.ghostScale = { x: ghost.scaleX, y: ghost.scaleY };
    this.fx.push(ghost);
  }

  updateActionFx(actionId, time) {
    this.actionOverlay.clear();
    const def = ACTION_DEFS[actionId];
    const lock = this.actionLock;
    const progress = this.actionLock || this.previewActionId ? this.actionProgress(time) : ((this.actionPhase % def.cycle) / def.cycle);
    const center = { x: this.player.x, y: this.player.y - 28 };
    const vector = directionToVector(this.lastDirection);
    const pulse = Math.sin(time / 80) * 0.5 + 0.5;

    if (["dash", "melee_dash_slash"].includes(actionId)) {
      this.actionOverlay.lineStyle(7, 0x84f6ff, 0.32 * (1 - progress));
      this.actionOverlay.lineBetween(center.x - vector.x * 88, center.y - vector.y * 88, center.x - vector.x * 16, center.y - vector.y * 16);
      if (time - this.lastAfterimageAt > 42 && !(this.isLab && this.previewMotionMode === "travel" && this.previewCompleted)) {
        this.addAfterimage(actionId === "melee_dash_slash" ? 0xeb91ff : 0x81f8ff);
        this.lastAfterimageAt = time;
      }
    }
    if (actionId.includes("reload")) {
      const point = this.weaponPose?.grip || center;
      this.actionOverlay.lineStyle(3, 0x9af8ff, 0.78);
      this.actionOverlay.beginPath();
      this.actionOverlay.arc(point.x, point.y, 28, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
      this.actionOverlay.strokePath();
    }
    if (actionId.includes("switch") || actionId === "holster_weapon") {
      this.actionOverlay.lineStyle(2, 0xe79bff, 0.7 * Math.sin(progress * Math.PI));
      this.actionOverlay.strokeCircle(center.x, center.y, 34 + progress * 46);
    }
    if (actionId === "charged_shot_primary") {
      this.actionOverlay.fillStyle(0xa985ff, 0.12 + progress * 0.22);
      this.actionOverlay.fillCircle(center.x + vector.x * 32, center.y + vector.y * 32, 12 + progress * 42);
      this.actionOverlay.lineStyle(2, 0xcdfaff, 0.88);
      this.actionOverlay.strokeCircle(center.x + vector.x * 32, center.y + vector.y * 32, 12 + progress * 42);
    }
    if (actionId.includes("skill") || actionId.includes("ultimate") || actionId === "hack_interact") {
      const radius = 42 + pulse * 20;
      this.actionOverlay.lineStyle(3, actionId.includes("ultimate") ? 0xf0a0ff : 0x7df7ff, 0.7);
      this.actionOverlay.strokeCircle(center.x, center.y, radius);
      this.actionOverlay.lineStyle(1, 0xffffff, 0.58);
      this.actionOverlay.lineBetween(center.x - radius, center.y, center.x + radius, center.y);
      this.actionOverlay.lineBetween(center.x, center.y - radius, center.x, center.y + radius);
    }
    if (actionId === "hit_light" || actionId === "hit_heavy" || actionId === "knockback") {
      this.actionOverlay.lineStyle(actionId === "hit_heavy" ? 7 : 4, 0xffc0ec, 0.7 * (1 - progress));
      this.actionOverlay.lineBetween(center.x - vector.x * 20, center.y - vector.y * 20, center.x + vector.x * 46, center.y + vector.y * 46);
    }
    if (["interact", "pickup", "open_chest", "use_terminal"].includes(actionId)) {
      const prop = actionId === "pickup" ? this.pickupProp : this.terminal;
      if (prop) {
        this.actionOverlay.lineStyle(2, 0x82f8ff, 0.74);
        this.actionOverlay.strokeCircle(prop.x, prop.y, 52 + pulse * 8);
      }
    }

    const showLabel = this.actionLock || this.previewActionId;
    this.actionLabel.setPosition(this.player.x, this.player.y -
      (CHARACTER_3D || SilverWolfBodyAnimation.sequence(RUNTIME, actionId, this.lastDirection) ? 182 : 132));
    this.actionLabel.setText(actionId.toUpperCase());
    this.actionLabel.setAlpha(showLabel ? 0.84 : 0);
  }

  updateHud(actionId, direction) {
    hud.hp.textContent = String(Math.max(0, this.hp));
    hud.action.textContent = actionId.toUpperCase();
    hud.stance.textContent = this.state.stance.toUpperCase();
    hud.dir.textContent = direction.toUpperCase();
    hud.weapon.textContent = this.state.stance === "unarmed" ? "NONE" : weaponConfig(this.currentWeaponId).label;
    hud.frame.textContent = `${String(this.virtualFrame || 0).padStart(2, "0")} / 60`;
    hud.fps.textContent = this.measuredFps ? `${Math.round(this.measuredFps)} RENDER` : "-- RENDER";
    hud.debug.textContent = this.debugRig ? "ON" : "OFF";
    hud.hits.textContent = String(this.hits);
    if (actionUi.status) actionUi.status.textContent = this.previewActionId
      ? `${this.previewPaused ? "已暂停" : "正在预览"} · ${Math.round(this.previewElapsed)} ms · ${this.previewSpeed}× · 实战已暂停`
      : "正在试玩 · 选择动作后点击播放";
    if (actionUi.pause) actionUi.pause.textContent = this.previewPaused ? "继续" : "暂停";
    if (actionUi.auto) actionUi.auto.classList.toggle("is-active", this.autoPreview);
    actionUi.origin.disabled = !this.isLab;
    if (this.isLab && this.previewMotionMode === "travel") {
      const motion = this.getPreviewMotion();
      actionUi.motionStatus.textContent = `路程 ${motion.distance.toFixed(1)} px · Δ(${motion.displacement.x.toFixed(1)}, ${motion.displacement.y.toFixed(1)})${motion.blocked ? " · 边界停止" : ""}${this.previewCompleted ? " · 动作结束" : ""}${motion.traceTruncated ? " · 轨迹取近 240 点" : ""}`;
    } else actionUi.motionStatus.textContent = this.isLab ? "原地预览 · 切换模式会回起点重播" : "仅实验室 · 名义直线模型";
    SilverWolfPlayerUI.update(this, actionId);
  }
}

// Phaser 3.90 has no renderer resolution option. Render in device pixels, then
// compensate with the canvas and camera scales so one world unit stays one CSS pixel.
function renderDensity() { return Math.min(2, Math.max(1, window.devicePixelRatio || 1)); }

const config = {
  type: location.protocol === "file:" ? Phaser.CANVAS : Phaser.AUTO,
  parent: "game-root",
  backgroundColor: "#080913",
  scale: {
    mode: Phaser.Scale.NONE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: Math.round(window.innerWidth * renderDensity()),
    height: Math.round(window.innerHeight * renderDensity()),
    zoom: 1 / renderDensity(),
  },
  physics: {
    default: "arcade",
    arcade: { debug: false },
  },
  fps: {
    target: RENDER_FPS_TARGET,
    min: 30,
    forceSetTimeOut: false,
    smoothStep: true,
  },
  render: {
    pixelArt: false,
    antialias: true,
    roundPixels: false,
  },
  scene: window.createNeonRelayScene ? window.createNeonRelayScene(CombatPreviewScene)
    : window.createTrainingEnvironmentScene ? window.createTrainingEnvironmentScene(CombatPreviewScene) : CombatPreviewScene,
};

window.silverWolfPrototype = new Phaser.Game(config);

function resizeDisplay() {
  const game = window.silverWolfPrototype;
  if (!game.isBooted) return;
  const density = renderDensity(), width = Math.round(window.innerWidth * density),
    height = Math.round(window.innerHeight * density);
  const cameras = game.scene.getScenes(false).flatMap(scene => scene.cameras?.cameras || []);
  const centers = cameras.map(camera => ({camera, x:camera.midPoint.x, y:camera.midPoint.y}));
  game.scale.zoom = 1 / density;
  game.scale.resize(width, height);
  for (const {camera, x, y} of centers) {
    camera.setSize(width, height).setZoom(density).centerOn(x, y);
  }
  for (const scene of game.scene.getScenes(false)) {
    for (const text of [scene.actionLabel, scene.rigDebugText]) {
      // Stopped lab scenes retain fields pointing to destroyed Text objects.
      // Paused live scenes still need resizing, so check the object lifetime.
      if (!text?.scene || !text.frame?.source || text.style.resolution === density) continue;
      text.setResolution(density);
      // Phaser's setter updates the canvas, but not its texture density.
      text.frame.source.resolution = density;
    }
  }
}
window.addEventListener('resize', resizeDisplay);
// Density can change when moving between displays without a CSS resize event.
window.silverWolfPrototype.events.on('prestep', () => {
  if (window.silverWolfPrototype.scale.zoom !== 1 / renderDensity()) resizeDisplay();
});
window.silverWolfPrototype.events.once('destroy', () => window.removeEventListener('resize', resizeDisplay));
