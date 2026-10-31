const DIRECTIONS = [
  "right",
  "up_right",
  "up",
  "up_left",
  "left",
  "down_left",
  "down",
  "down_right",
];

const FRAME_VARIANTS = {
  run: {
    default: { count: 4, version: "v1" },
    down_right: { count: 6, version: "v2" },
  },
};
const PLAYER_SCALE = 0.32;
const PLAYER_SPEED = 315;
const DASH_SPEED = 860;
const SHOT_INTERVAL = 145;
const BULLET_SPEED = 760;
const RENDER_FPS_TARGET = 120;
const ANIMATION_TIMELINE_STEPS = 60;
const RUN_CYCLE_MS = 480;
const ATTACK_CYCLE_MS = 360;
const IDLE_CYCLE_MS = 1200;
const ACTION_PREVIEW_MS = 1600;
const NORMALIZED_WEAPON_WIDTH = 1024;
const NORMALIZED_WEAPON_HEIGHT = 512;
const DEBUG_TOGGLE_KEY = "F2";
const TAU = Math.PI * 2;
const WORLD = { width: 2600, height: 1800 };
const timelineCache = new Map();

const ACTION_DEFS = {
  idle_unarmed: { stance: "unarmed", loop: true, cycle: IDLE_CYCLE_MS, mode: "idle", tier: "P0" },
  run_unarmed: { stance: "unarmed", loop: true, cycle: RUN_CYCLE_MS, mode: "run", tier: "P0" },
  idle_armed_primary: { stance: "primary", loop: true, cycle: IDLE_CYCLE_MS, mode: "idle", tier: "P0" },
  run_armed_primary: { stance: "primary", loop: true, cycle: RUN_CYCLE_MS, mode: "run", tier: "P0" },
  shoot_stand_primary: { stance: "primary", loop: true, cycle: ATTACK_CYCLE_MS, mode: "shoot", tier: "P0" },
  shoot_run_primary: { stance: "primary", loop: true, cycle: RUN_CYCLE_MS, mode: "shoot_run", tier: "P0" },
  switch_to_primary: { stance: "primary", loop: false, cycle: 280, mode: "switch", tier: "P0" },
  idle_armed_secondary: { stance: "secondary", loop: true, cycle: IDLE_CYCLE_MS, mode: "idle", tier: "P1" },
  run_armed_secondary: { stance: "secondary", loop: true, cycle: RUN_CYCLE_MS, mode: "run", tier: "P1" },
  shoot_stand_secondary: { stance: "secondary", loop: true, cycle: ATTACK_CYCLE_MS, mode: "shoot", tier: "P1" },
  shoot_run_secondary: { stance: "secondary", loop: true, cycle: RUN_CYCLE_MS, mode: "shoot_run", tier: "P1" },
  reload_primary: { stance: "primary", loop: false, cycle: 760, mode: "reload", tier: "P1" },
  switch_to_secondary: { stance: "secondary", loop: false, cycle: 240, mode: "switch", tier: "P1" },
  switch_to_melee: { stance: "melee", loop: false, cycle: 240, mode: "switch", tier: "P1" },
  idle_armed_melee: { stance: "melee", loop: true, cycle: IDLE_CYCLE_MS, mode: "idle", tier: "P1" },
  run_armed_melee: { stance: "melee", loop: true, cycle: RUN_CYCLE_MS, mode: "run", tier: "P1" },
  melee_ready: { stance: "melee", loop: true, cycle: IDLE_CYCLE_MS, mode: "melee_ready", tier: "P1" },
  melee_slash_1: { stance: "melee", loop: false, cycle: 310, mode: "melee", tier: "P1" },
  dash: { stance: "any", loop: false, cycle: 250, mode: "dash", tier: "P1" },
  hit_light: { stance: "any", loop: false, cycle: 210, mode: "hit", tier: "P1" },
  reload_secondary: { stance: "secondary", loop: false, cycle: 600, mode: "reload", tier: "P2" },
  charged_shot_primary: { stance: "primary", loop: false, cycle: 800, mode: "charge", tier: "P2" },
  aim_hold_primary: { stance: "primary", loop: true, cycle: IDLE_CYCLE_MS, mode: "aim", tier: "P2" },
  aim_hold_secondary: { stance: "secondary", loop: true, cycle: IDLE_CYCLE_MS, mode: "aim", tier: "P2" },
  melee_slash_2: { stance: "melee", loop: false, cycle: 350, mode: "melee", tier: "P2" },
  melee_dash_slash: { stance: "melee", loop: false, cycle: 420, mode: "melee_dash", tier: "P2" },
  hit_heavy: { stance: "any", loop: false, cycle: 390, mode: "hit_heavy", tier: "P2" },
  knockback: { stance: "any", loop: false, cycle: 440, mode: "knockback", tier: "P2" },
  skill_cast_short: { stance: "any", loop: false, cycle: 640, mode: "skill", tier: "P2" },
  hack_interact: { stance: "any", loop: false, cycle: 840, mode: "hack", tier: "P2" },
  interact: { stance: "any", loop: false, cycle: 440, mode: "interact", tier: "P2" },
  pickup: { stance: "any", loop: false, cycle: 460, mode: "pickup", tier: "P2" },
  holster_weapon: { stance: "unarmed", loop: false, cycle: 280, mode: "switch", tier: "P2" },
  stop_skid: { stance: "any", loop: false, cycle: 240, mode: "skid", tier: "P3" },
  turn_in_place: { stance: "any", loop: false, cycle: 180, mode: "turn", tier: "P3" },
  stun_loop: { stance: "any", loop: true, cycle: 600, mode: "stun", tier: "P3" },
  downed: { stance: "any", loop: false, cycle: 680, mode: "downed", tier: "P3" },
  death: { stance: "unarmed", loop: true, cycle: 900, mode: "death", tier: "P3" },
  revive: { stance: "unarmed", loop: false, cycle: 720, mode: "revive", tier: "P3" },
  skill_cast_long: { stance: "any", loop: false, cycle: 980, mode: "skill_long", tier: "P3" },
  ultimate_start: { stance: "any", loop: false, cycle: 860, mode: "ultimate_start", tier: "P3" },
  ultimate_loop: { stance: "any", loop: true, cycle: 900, mode: "ultimate_loop", tier: "P3" },
  ultimate_end: { stance: "any", loop: false, cycle: 600, mode: "ultimate_end", tier: "P3" },
  taunt: { stance: "any", loop: false, cycle: 820, mode: "taunt", tier: "P3" },
  victory: { stance: "any", loop: false, cycle: 900, mode: "victory", tier: "P3" },
  open_chest: { stance: "any", loop: false, cycle: 820, mode: "open_chest", tier: "P3" },
  use_terminal: { stance: "any", loop: true, cycle: 900, mode: "terminal", tier: "P3" },
};

const ACTION_ORDER = Object.keys(ACTION_DEFS);
const STANCE_WEAPON = {
  primary: "compact_rifle",
  secondary: "tactical_pistol",
  melee: "combat_knife",
};

const WEAPON_ORDER = ["compact_rifle", "tactical_pistol", "combat_knife"];
const WEAPON_SET_PATH = "assets/sprites/weapons/universal_set_v1";
const WEAPONS = {
  compact_rifle: {
    label: "RIFLE",
    type: "gun",
    texture: "weapon_compact_rifle",
    path: `${WEAPON_SET_PATH}/universal_primary_compact_rifle_right_v1.png`,
    scale: 0.145,
    grip: { x: 426, y: 318 },
    muzzle: { x: 824, y: 210 },
    support: { x: 585, y: 282 },
    shotInterval: 118,
    bulletSpeed: 820,
    recoilDistance: 4,
    recoilAngle: 0.035,
    muzzleFxScale: 1,
  },
  tactical_pistol: {
    label: "PISTOL",
    type: "gun",
    texture: "weapon_tactical_pistol",
    path: `${WEAPON_SET_PATH}/universal_secondary_tactical_pistol_right_v1.png`,
    scale: 0.13,
    grip: { x: 395, y: 330 },
    muzzle: { x: 778, y: 160 },
    support: null,
    shotInterval: 210,
    bulletSpeed: 900,
    recoilDistance: 5,
    recoilAngle: 0.075,
    muzzleFxScale: 0.78,
  },
  combat_knife: {
    label: "KNIFE",
    type: "melee",
    texture: "weapon_combat_knife",
    path: `${WEAPON_SET_PATH}/universal_melee_combat_knife_right_v1.png`,
    scale: 0.15,
    grip: { x: 270, y: 260 },
    muzzle: { x: 820, y: 220 },
    support: null,
    shotInterval: 260,
    bulletSpeed: 0,
    recoilDistance: 0,
    recoilAngle: 0,
    slashRange: 104,
  },
};

const AIM_POSES = {
  right: { grip: { x: 35, y: -42 }, front: true },
  up_right: { grip: { x: 25, y: -58 }, front: false },
  up: { grip: { x: 2, y: -66 }, front: false },
  up_left: { grip: { x: -25, y: -58 }, front: false },
  left: { grip: { x: -35, y: -42 }, front: true },
  down_left: { grip: { x: -27, y: -31 }, front: true },
  down: { grip: { x: 0, y: -27 }, front: true },
  down_right: { grip: { x: 27, y: -31 }, front: true },
};

const WEAPON_DIRECTION_POINTS = {
  compact_rifle: {
    right: { muzzleForward: 84, muzzleSide: -2, supportForward: 31, supportSide: 9 },
    up_right: { muzzleForward: 66, muzzleSide: -3, supportForward: 25, supportSide: 7 },
    up: { muzzleForward: 48, muzzleSide: -1, supportForward: 18, supportSide: 5 },
    up_left: { muzzleForward: 66, muzzleSide: 3, supportForward: 25, supportSide: -7 },
    left: { muzzleForward: 84, muzzleSide: 2, supportForward: 31, supportSide: -9 },
    down_left: { muzzleForward: 66, muzzleSide: 3, supportForward: 25, supportSide: -7 },
    down: { muzzleForward: 49, muzzleSide: 0, supportForward: 18, supportSide: -5 },
    down_right: { muzzleForward: 66, muzzleSide: -3, supportForward: 25, supportSide: 7 },
  },
  tactical_pistol: {
    right: { muzzleForward: 58, muzzleSide: -2 },
    up_right: { muzzleForward: 47, muzzleSide: -2 },
    up: { muzzleForward: 35, muzzleSide: -1 },
    up_left: { muzzleForward: 47, muzzleSide: 2 },
    left: { muzzleForward: 58, muzzleSide: 2 },
    down_left: { muzzleForward: 47, muzzleSide: 2 },
    down: { muzzleForward: 36, muzzleSide: 0 },
    down_right: { muzzleForward: 47, muzzleSide: -2 },
  },
};

const MELEE_DIRECTION_POINTS = {
  combat_knife: {
    right: { tipForward: 58, tipSide: -2, slashForward: 42, slashSide: 0, slashRadius: 72 },
    up_right: { tipForward: 48, tipSide: -3, slashForward: 36, slashSide: -4, slashRadius: 66 },
    up: { tipForward: 38, tipSide: 0, slashForward: 30, slashSide: 0, slashRadius: 58 },
    up_left: { tipForward: 48, tipSide: 3, slashForward: 36, slashSide: 4, slashRadius: 66 },
    left: { tipForward: 58, tipSide: 2, slashForward: 42, slashSide: 0, slashRadius: 72 },
    down_left: { tipForward: 48, tipSide: 3, slashForward: 36, slashSide: 4, slashRadius: 66 },
    down: { tipForward: 38, tipSide: 0, slashForward: 30, slashSide: 0, slashRadius: 58 },
    down_right: { tipForward: 48, tipSide: -3, slashForward: 36, slashSide: -4, slashRadius: 66 },
  },
};

const RUN_AIM_OFFSETS = {
  right: [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: -1 },
    { x: -1, y: 1 },
  ],
  left: [
    { x: 0, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: -1 },
    { x: 1, y: 1 },
  ],
  down: [
    { x: 0, y: 1 },
    { x: 1, y: 2 },
    { x: 0, y: -1 },
    { x: -1, y: 2 },
  ],
  up: [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: -2 },
    { x: -1, y: 0 },
  ],
  down_right: [
    { x: 0, y: 1 },
    { x: 1, y: 2 },
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: -1, y: 1 },
    { x: 0, y: 2 },
  ],
  down_left: [
    { x: 0, y: 1 },
    { x: -1, y: 2 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
    { x: 1, y: 1 },
    { x: 0, y: 2 },
  ],
  up_right: [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 1, y: -2 },
    { x: 0, y: -1 },
  ],
  up_left: [
    { x: 0, y: -1 },
    { x: -1, y: 0 },
    { x: -1, y: -2 },
    { x: 0, y: -1 },
  ],
};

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
  if (action === "run" && count === 4) return [1.25, 0.85, 1.25, 0.85];
  if (action === "run" && count === 6) return [1.12, 0.92, 1.04, 1.12, 0.92, 1.04];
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
  const count = frameCount(action, direction);
  const weights = frameWeights(action, count);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const wrapped = ((phase % cycleMs) + cycleMs) % cycleMs;
  const position = (wrapped / cycleMs) * total;
  let cursor = 0;

  for (let frame = 0; frame < count; frame += 1) {
    const start = cursor;
    const end = cursor + weights[frame];
    cursor = end;

    if (position <= end || frame === count - 1) {
      const local = (position - start) / Math.max(weights[frame], 0.0001);
      const nextFrame = (frame + 1) % count;
      const blend = smoothstep((local - 0.55) / 0.45);
      return { frame, nextFrame, blend };
    }
  }

  return { frame: 0, nextFrame: 0, blend: 0 };
}

class CombatPreviewScene extends Phaser.Scene {
  constructor() {
    super("combat-preview");
    this.lastDirection = "down";
    this.runPhase = 0;
    this.attackPhase = 0;
    this.idlePhase = 0;
    this.actionPhase = 0;
    this.nextShotAt = 0;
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
    this.previewActionId = null;
    this.previewUntil = 0;
    this.autoPreview = false;
    this.autoPreviewIndex = 0;
    this.autoPreviewAt = 0;
    this.dashVector = { x: 0, y: 1 };
    this.meleeCombo = 0;
    this.isDead = false;
    this.hp = 100;
    this.lastFrameAt = 0;
    this.measuredFps = RENDER_FPS_TARGET;
    this.actionFxTime = 0;
    this.lastAfterimageAt = 0;
    this.recoilTime = 0;
    this.slashTime = 0;
    this.weaponPose = null;
    this.debugRig = new URLSearchParams(location.search).has("rigdebug") || location.hash.includes("rigdebug");
  }

  preload() {
    if (location.protocol === "file:") return;

    for (const direction of DIRECTIONS) {
      for (let i = 0; i < frameCount("run", direction); i += 1) {
        this.load.image(`run_${direction}_${i}`, spritePath("run", direction, i));
      }

    }

    for (const weapon of Object.values(WEAPONS)) {
      this.load.image(weapon.texture, weapon.path);
    }
  }

  create() {
    if (location.protocol === "file:") {
      this.loadFileProtocolTextures()
        .then(() => this.buildGame())
        .catch((error) => console.error("Failed to load file:// textures", error));
      return;
    }

    this.buildGame();
  }

  async loadFileProtocolTextures() {
    const tasks = [];

    for (const direction of DIRECTIONS) {
      for (let i = 0; i < frameCount("run", direction); i += 1) {
        tasks.push(this.loadTextureImage(`run_${direction}_${i}`, spritePath("run", direction, i)));
      }

    }

    for (const weapon of Object.values(WEAPONS)) {
      tasks.push(this.loadTextureImage(weapon.texture, weapon.path));
    }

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

  buildGame() {
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);

    this.drawArena();

    this.playerShadow = this.add.ellipse(0, 0, 116, 34, 0x03040a, 0.28);
    this.playerShadow.setDepth(6);

    this.player = this.physics.add.image(WORLD.width / 2, WORLD.height / 2, "run_down_0");
    this.player.setScale(PLAYER_SCALE);
    this.player.setOrigin(0.5, 0.7);
    this.player.setDepth(10);
    this.player.body.setSize(110, 130);
    this.player.body.setOffset(329, 438);
    this.player.setCollideWorldBounds(true);

    this.playerBlend = this.add.image(this.player.x, this.player.y, "run_down_0");
    this.playerBlend.setScale(PLAYER_SCALE);
    this.playerBlend.setOrigin(0.5, 0.7);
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
      color: "#dffbff",
      backgroundColor: "rgba(5, 8, 18, 0.72)",
      padding: { x: 6, y: 4 },
    });
    this.rigDebugText.setDepth(91);
    this.rigDebugText.setVisible(false);

    this.cameras.main.startFollow(this.player, true, 0.09, 0.09);
    this.cameras.main.setZoom(1);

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
    this.bindActionLab();
    window.silverWolfActionDemo = {
      runAction: (actionId) => this.previewAction(actionId),
      getState: () => ({ ...this.state, actionId: this.activeActionId, frame: this.virtualFrame || 0 }),
      getActionIds: () => ACTION_ORDER.slice(),
      toggleAuto: () => this.toggleAutoPreview(),
    };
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
      target.radius = 44;
      target.pulse = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.targets.push(target);
    }
  }

  update(time, delta) {
    if (!this.player) return;

    this.handleActionInput(time);
    this.updateAutoPreview(time);
    this.recoilTime = Math.max(0, this.recoilTime - delta);
    this.slashTime = Math.max(0, this.slashTime - delta);
    this.actionFxTime = Math.max(0, this.actionFxTime - delta);
    this.idlePhase += delta;

    const input = this.readMoveInput();
    const pointer = this.input.activePointer;
    const pointerWorld = pointer.positionToCamera(this.cameras.main);
    const pointerDirection = angleToDirection(pointerWorld.x - this.player.x, pointerWorld.y - this.player.y);
    const pointerDistance = Phaser.Math.Distance.Between(pointerWorld.x, pointerWorld.y, this.player.x, this.player.y);
    const aimVector = pointerDistance > 1
      ? { x: (pointerWorld.x - this.player.x) / pointerDistance, y: (pointerWorld.y - this.player.y) / pointerDistance }
      : directionToVector(this.lastDirection);
    const fireHeld = (pointer.isDown || this.keys.space.isDown) && !this.isDead && !this.actionLock;
    const moving = input.x !== 0 || input.y !== 0;
    const blocked = this.isActionMovementLocked();

    if (this.isDead || blocked) {
      this.player.setVelocity(0, 0);
    } else if (this.actionLock?.id === "dash" || this.actionLock?.id === "melee_dash_slash") {
      this.player.setVelocity(this.dashVector.x * DASH_SPEED, this.dashVector.y * DASH_SPEED);
    } else if (moving) {
      this.player.setVelocity(input.x * PLAYER_SPEED, input.y * PLAYER_SPEED);
      if (!fireHeld) this.lastDirection = angleToDirection(input.x, input.y);
    } else {
      this.player.setVelocity(0, 0);
    }

    const activeDirection = fireHeld || this.state.stance !== "unarmed" ? (pointer.isDown ? pointerDirection : this.lastDirection) : this.lastDirection;
    this.lastDirection = activeDirection;
    this.state.direction = activeDirection;
    this.state.movement = moving ? "run" : "idle";
    if (moving || this.actionLock?.id === "dash" || this.actionLock?.id === "melee_dash_slash") this.runPhase += delta;
    if (fireHeld) this.attackPhase += delta;
    else this.attackPhase = 0;
    this.actionPhase += delta;

    const actionId = this.resolveAction(moving, fireHeld, time);
    this.activeActionId = actionId;
    const actionDef = ACTION_DEFS[actionId];
    const visualMoving = actionDef.mode.includes("run") || actionDef.mode === "dash" || actionDef.mode === "melee_dash" || moving;
    const bodyPhase = visualMoving ? this.runPhase : this.idlePhase;
    const bodyCycle = visualMoving ? RUN_CYCLE_MS : IDLE_CYCLE_MS;
    this.virtualFrame = Math.floor((((bodyPhase % bodyCycle) + bodyCycle) % bodyCycle / bodyCycle) * ANIMATION_TIMELINE_STEPS);

    if (visualMoving) {
      this.setCharacterAnimation("run", activeDirection, this.runPhase, RUN_CYCLE_MS);
    } else {
      this.setCharacterTexture(`run_${activeDirection}_0`);
    }

    this.applyAnimationPolish(actionId, visualMoving, fireHeld, time);
    this.syncPlayerBlend();
    this.playerShadow.setPosition(this.player.x, this.player.y + 48);
    this.updateWeaponRig(activeDirection, visualMoving, fireHeld, time, actionId, aimVector);

    const canFire = fireHeld && ["shoot_stand_primary", "shoot_run_primary", "shoot_stand_secondary", "shoot_run_secondary", "melee_slash_1"].includes(actionId);
    if (canFire && time >= this.nextShotAt) {
      const weapon = weaponConfig(this.currentWeaponId);
      if (weapon.type === "melee") {
        this.meleeAttack(activeDirection);
      } else {
        this.fire(activeDirection);
      }
      this.nextShotAt = time + weapon.shotInterval;
    } else if (!fireHeld) {
      this.nextShotAt = time;
    }

    this.updateBullets(delta);
    this.updateTargets(time);
    this.updateFx(delta);
    this.updateSlashFx(activeDirection);
    this.updateActionFx(actionId, time, delta);
    this.drawCrosshair(pointerWorld);
    this.measuredFps = Phaser.Math.Linear(this.measuredFps, Math.min(120, 1000 / Math.max(delta, 1)), 0.06);
    this.updateHud(actionId, activeDirection);
  }

  readMoveInput() {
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
      this.beginAction(this.keys.shift.isDown ? "melee_dash_slash" : this.meleeCombo ? "melee_slash_2" : "melee_slash_1", time);
      this.meleeCombo = (this.meleeCombo + 1) % 2;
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

  selectWeapon(index, time = 0) {
    this.currentWeaponIndex = Phaser.Math.Wrap(index, 0, WEAPON_ORDER.length);
    this.currentWeaponId = WEAPON_ORDER[this.currentWeaponIndex];
    const weapon = weaponConfig(this.currentWeaponId);
    this.weaponSprite.setTexture(weapon.texture);
    this.recoilTime = 0;
    this.slashTime = 0;
    const stance = weapon.type === "melee" ? "melee" : this.currentWeaponId === "tactical_pistol" ? "secondary" : "primary";
    this.state.stance = stance;
    const action = stance === "primary" ? "switch_to_primary" : stance === "secondary" ? "switch_to_secondary" : "switch_to_melee";
    this.beginAction(action, time, { keepWeapon: true });
  }

  runFrame(direction) {
    return timelineFrame("run", direction, this.runPhase, RUN_CYCLE_MS);
  }

  setCharacterTexture(textureKey) {
    this.player.setTexture(textureKey);
    this.player.setAlpha(1);
    this.playerBlend.setAlpha(0);
  }

  setCharacterAnimation(action, direction, phase, cycleMs) {
    const sample = animationSample(action, direction, phase, cycleMs);
    const currentKey = `${action}_${direction}_${sample.frame}`;
    const nextKey = `${action}_${direction}_${sample.nextFrame}`;
    this.player.setTexture(currentKey);
    this.player.setAlpha(1);

    if (sample.blend > 0.02 && nextKey !== currentKey && this.textures.exists(nextKey)) {
      this.playerBlend.setTexture(nextKey);
      this.playerBlend.setAlpha(sample.blend * 0.55);
    } else {
      this.playerBlend.setAlpha(0);
    }
  }

  syncPlayerBlend() {
    this.playerBlend.setPosition(this.player.x, this.player.y);
    this.playerBlend.setScale(this.player.scaleX, this.player.scaleY);
    this.playerBlend.setRotation(this.player.rotation);
    this.playerBlend.setOrigin(this.player.originX, this.player.originY);
  }

  applyAnimationPolish(actionId, moving, fireHeld, time) {
    const runCycle = (this.runPhase % RUN_CYCLE_MS) / RUN_CYCLE_MS;
    const idleCycle = (this.idlePhase % IDLE_CYCLE_MS) / IDLE_CYCLE_MS;
    const attackCycle = (this.attackPhase % ATTACK_CYCLE_MS) / ATTACK_CYCLE_MS;
    const footPulse = moving ? Math.sin(runCycle * TAU * 2) : 0;
    const bodySway = moving ? Math.sin(runCycle * TAU) : Math.sin(idleCycle * TAU) * 0.28;
    const recoil = fireHeld ? Math.max(0, Math.sin(attackCycle * TAU)) : 0;
    const lock = this.actionLock;
    const lockedProgress = lock ? Phaser.Math.Clamp((time - lock.startedAt) / lock.duration, 0, 1) : 0;
    let scaleX = PLAYER_SCALE * (1 + footPulse * 0.012 - recoil * 0.006);
    let scaleY = PLAYER_SCALE * (1 - footPulse * 0.01 - recoil * 0.008);
    let rotation = bodySway * 0.012;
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
    const progress = lock ? Phaser.Math.Clamp((time - lock.startedAt) / lock.duration, 0, 1) : 0;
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
    const { muzzle, support } = rigPoints;
    const weaponAlpha = actionId === "holster_weapon" ? 1 - progress : weapon.type === "melee" && !fireHeld && this.slashTime <= 0 ? 0.76 : 1;

    this.weaponSprite.setTexture(weapon.texture);
    this.weaponSprite.setOrigin(weapon.grip.x / NORMALIZED_WEAPON_WIDTH, weapon.grip.y / NORMALIZED_WEAPON_HEIGHT);
    this.weaponSprite.setScale(weapon.scale);
    this.weaponSprite.setRotation(angle);
    this.weaponSprite.setPosition(grip.x, grip.y);
    this.weaponSprite.setDepth(pose.front ? 12 : 9);
    this.weaponSprite.setAlpha(weaponAlpha);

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

  fire(direction) {
    const weapon = weaponConfig(this.currentWeaponId);
    const { x: startX, y: startY, vector } = this.muzzlePoint(direction);
    const bullet = this.add.circle(startX, startY, 5, 0x7bf9ff, 1);
    bullet.setStrokeStyle(2, 0xffffff, 0.85);
    bullet.setDepth(18);
    bullet.vx = vector.x * (weapon.bulletSpeed || BULLET_SPEED);
    bullet.vy = vector.y * (weapon.bulletSpeed || BULLET_SPEED);
    bullet.life = 620;
    this.bullets.push(bullet);
    this.recoilTime = 95;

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
    flash.lineBetween(startX, startY, startX + vector.x * 28 * flashScale, startY + vector.y * 28 * flashScale);
    flash.life = 70;
    this.fx.push(flash);
  }

  meleeAttack(direction) {
    const weapon = weaponConfig(this.currentWeaponId);
    const vector = directionToVector(direction);
    const origin = this.weaponPose?.rigPoints?.slashCenter || this.weaponPose?.grip || this.player;
    this.slashTime = weapon.shotInterval;
    this.recoilTime = 60;

    for (const target of this.targets) {
      if (!target.active) continue;
      const dx = target.x - origin.x;
      const dy = target.y - origin.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 0.001) continue;
      if (distance > (weapon.slashRange || 96)) continue;
      const dot = (dx / distance) * vector.x + (dy / distance) * vector.y;
      if (dot > 0.42) {
        this.hitTarget(target, target.x, target.y);
      }
    }
  }

  updateBullets(delta) {
    for (let i = this.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = this.bullets[i];
      bullet.x += (bullet.vx * delta) / 1000;
      bullet.y += (bullet.vy * delta) / 1000;
      bullet.life -= delta;

      let consumed = false;
      for (const target of this.targets) {
        if (!target.active) continue;
        const distance = Phaser.Math.Distance.Between(bullet.x, bullet.y, target.x, target.y);
        if (distance < target.radius) {
          this.hitTarget(target, bullet.x, bullet.y);
          consumed = true;
          break;
        }
      }

      if (
        consumed ||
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

  hitTarget(target, x, y) {
    target.hp -= 1;
    this.hits += 1;
    target.setScale(1.12);
    this.tweens.add({ targets: target, scale: 1, duration: 90, ease: "Quad.easeOut" });

    const spark = this.add.circle(x, y, 18, 0x71f5ff, 0.45);
    spark.setStrokeStyle(2, 0xffffff, 0.65);
    spark.setDepth(25);
    spark.life = 130;
    this.fx.push(spark);

    if (target.hp <= 0) {
      target.hp = 3;
      target.setPosition(
        Phaser.Math.Between(360, WORLD.width - 360),
        Phaser.Math.Between(300, WORLD.height - 300)
      );
    }
  }

  updateTargets(time) {
    for (const target of this.targets) {
      const offset = Math.sin(time / 280 + target.pulse) * 4;
      target.y += offset * 0.012;
      target.rotation = Math.sin(time / 900 + target.pulse) * 0.08;
    }
  }

  updateFx(delta) {
    for (let i = this.fx.length - 1; i >= 0; i -= 1) {
      const item = this.fx[i];
      item.life -= delta;
      item.alpha = Phaser.Math.Clamp(item.life / 130, 0, 1);
      if (item.life <= 0) {
        item.destroy();
        this.fx.splice(i, 1);
      }
    }
  }

  updateSlashFx(direction) {
    this.slashOverlay.clear();
    if (this.slashTime <= 0) return;

    const weapon = weaponConfig(this.currentWeaponId);
    if (weapon.type !== "melee") return;

    const progress = 1 - this.slashTime / weapon.shotInterval;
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

  bindActionLab() {
    if (!actionUi.select || !actionUi.play || !actionUi.auto) return;
    actionUi.select.replaceChildren();
    for (const actionId of ACTION_ORDER) {
      const option = document.createElement("option");
      option.value = actionId;
      option.textContent = `${ACTION_DEFS[actionId].tier}  ${actionId}`;
      actionUi.select.append(option);
    }
    actionUi.select.value = this.activeActionId;
    actionUi.play.addEventListener("click", () => this.previewAction(actionUi.select.value));
    actionUi.auto.addEventListener("click", () => this.toggleAutoPreview());
  }

  toggleAutoPreview() {
    this.autoPreview = !this.autoPreview;
    this.autoPreviewAt = 0;
    if (actionUi.auto) actionUi.auto.classList.toggle("is-active", this.autoPreview);
  }

  updateAutoPreview(time) {
    if (!this.autoPreview || time < this.autoPreviewAt) return;
    this.previewAction(ACTION_ORDER[this.autoPreviewIndex]);
    this.autoPreviewIndex = (this.autoPreviewIndex + 1) % ACTION_ORDER.length;
    this.autoPreviewAt = time + ACTION_PREVIEW_MS + 260;
  }

  previewAction(actionId) {
    const def = ACTION_DEFS[actionId];
    if (!def) return;
    this.actionLock = null;
    this.previewActionId = actionId;
    this.previewUntil = this.time.now + Math.max(ACTION_PREVIEW_MS, def.cycle + 180);
    this.actionPhase = 0;
    this.applyStance(def.stance);
    if (actionUi.select) actionUi.select.value = actionId;
  }

  applyStance(stance) {
    if (stance && stance !== "any") {
      this.state.stance = stance;
      if (STANCE_WEAPON[stance]) {
        this.currentWeaponId = STANCE_WEAPON[stance];
        this.currentWeaponIndex = WEAPON_ORDER.indexOf(this.currentWeaponId);
        if (this.weaponSprite) this.weaponSprite.setTexture(weaponConfig(this.currentWeaponId).texture);
      }
    }
  }

  beginAction(actionId, time, options = {}) {
    const def = ACTION_DEFS[actionId];
    if (!def) return;
    if (this.isDead && actionId !== "revive") return;
    if (actionId === "reload_primary" && this.state.stance === "unarmed") this.applyStance("primary");
    if (actionId === "reload_secondary" && this.state.stance === "unarmed") this.applyStance("secondary");
    if (actionId.startsWith("melee")) this.applyStance("melee");
    if (!options.keepWeapon) this.applyStance(def.stance);

    if (actionId === "death") this.isDead = true;
    if (actionId === "revive") {
      this.isDead = false;
      this.hp = 100;
    }
    if (actionId === "hit_light") this.hp = Math.max(1, this.hp - 5);
    if (actionId === "hit_heavy" || actionId === "knockback") this.hp = Math.max(1, this.hp - 12);

    const vector = directionToVector(this.lastDirection);
    this.dashVector = vector;
    this.previewActionId = null;
    this.previewUntil = 0;
    this.actionPhase = 0;
    this.actionFxTime = def.cycle;
    this.actionLock = { id: actionId, startedAt: time || this.time.now, duration: def.cycle };

    if (actionId === "charged_shot_primary") {
      this.applyStance("primary");
    }
    if (actionId === "melee_slash_1" || actionId === "melee_slash_2" || actionId === "melee_dash_slash") {
      this.slashTime = def.cycle;
      this.recoilTime = 80;
    }
  }

  completeLockedAction(actionId) {
    if (actionId === "charged_shot_primary") {
      this.recoilTime = 170;
      this.fire(this.lastDirection);
    }
    if (actionId === "melee_slash_1" || actionId === "melee_slash_2" || actionId === "melee_dash_slash") {
      this.meleeAttack(this.lastDirection);
    }
    if (actionId === "revive") this.isDead = false;
  }

  resolveAction(moving, fireHeld, time) {
    if (this.isDead && this.actionLock?.id !== "revive") {
      this.state.action = "death";
      return "death";
    }

    if (this.actionLock) {
      const lock = this.actionLock;
      if (time < lock.startedAt + lock.duration) {
        this.state.action = ACTION_DEFS[lock.id].mode;
        return lock.id;
      }
      this.completeLockedAction(lock.id);
      this.actionLock = null;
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
    const ghost = this.add.image(this.player.x, this.player.y, this.player.texture.key);
    ghost.setOrigin(this.player.originX, this.player.originY);
    ghost.setScale(this.player.scaleX, this.player.scaleY);
    ghost.setRotation(this.player.rotation);
    ghost.setDepth(7);
    ghost.setTint(color);
    ghost.setAlpha(0.22);
    this.tweens.add({
      targets: ghost,
      alpha: 0,
      scaleX: ghost.scaleX * 0.92,
      scaleY: ghost.scaleY * 0.92,
      duration: 170,
      ease: "Quad.easeOut",
      onComplete: () => ghost.destroy(),
    });
  }

  updateActionFx(actionId, time) {
    this.actionOverlay.clear();
    const def = ACTION_DEFS[actionId];
    const lock = this.actionLock;
    const progress = lock ? Phaser.Math.Clamp((time - lock.startedAt) / lock.duration, 0, 1) : ((this.actionPhase % def.cycle) / def.cycle);
    const center = { x: this.player.x, y: this.player.y - 28 };
    const vector = directionToVector(this.lastDirection);
    const pulse = Math.sin(time / 80) * 0.5 + 0.5;

    if (["dash", "melee_dash_slash"].includes(actionId)) {
      this.actionOverlay.lineStyle(7, 0x84f6ff, 0.32 * (1 - progress));
      this.actionOverlay.lineBetween(center.x - vector.x * 88, center.y - vector.y * 88, center.x - vector.x * 16, center.y - vector.y * 16);
      if (time - this.lastAfterimageAt > 42) {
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
    this.actionLabel.setPosition(this.player.x, this.player.y - 132);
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
    hud.fps.textContent = `${Math.round(this.measuredFps || RENDER_FPS_TARGET)} RENDER`;
    hud.debug.textContent = this.debugRig ? "ON" : "OFF";
    hud.hits.textContent = String(this.hits);
  }
}

const config = {
  type: location.protocol === "file:" ? Phaser.CANVAS : Phaser.AUTO,
  parent: "game-root",
  backgroundColor: "#080913",
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight,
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
  scene: CombatPreviewScene,
};

window.silverWolfPrototype = new Phaser.Game(config);
