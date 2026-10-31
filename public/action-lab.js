/* Owns the DOM once; the sandbox owns its own Phaser objects and simulation clock. */
globalThis.SilverWolfActionLab = class SilverWolfActionLab {
  constructor(live, createScene) {
    this.live = live;
    this.manager = live.game.scene;
    this.active = null;
    this.direction = "down";
    this.speed = 1;
    this.motionMode = "in_place";
    this.lastReplay = null;
    this.listeners = new AbortController();
    if (!this.manager.keys["action-lab"]) this.manager.add("action-lab", createScene(), false);
    const current = () => this.active || this.live;
    this.api = {
      runAction: (id) => this.enter(id),
      getScene: current,
      getLiveScene: () => this.live,
      getState: () => { const s = current(); return { ...s.state, actionId: s.activeActionId, frame: s.virtualFrame || 0 }; },
      getActionIds: () => ACTION_ORDER.slice(),
      toggleAuto: () => this.ensurePreview().toggleAutoPreview(),
      stop: () => this.leave(),
      pause: () => this.ensurePreview().togglePreviewPause(),
      step: () => this.ensurePreview().stepPreview(),
      setDirection: (direction) => this.setDirection(direction),
      setMotionMode: (mode) => this.setMotionMode(mode),
      resetPosition: () => this.active ? this.active.resetPreviewPosition() : false,
      getMotion: () => this.active ? this.active.getPreviewMotion() : null,
      getPreview: () => { const s = this.active; return { actionId: s?.previewActionId || null,
        elapsedMs: s?.previewElapsed || 0, paused: s?.previewPaused || false,
        direction: this.direction, speed: this.speed, motionMode: this.motionMode, isolated: Boolean(s) }; },
      replay: (script) => this.replay(script),
      getLastReplay: () => this.lastReplay ? structuredClone(this.lastReplay) : null,
      getEvents: () => structuredClone(current().actionEvents),
      get3DAssets: () => this.live.game.character3DCache?.status() || null,
      prepare3DAction: async (actionId, direction = this.direction) => {
        if (!CHARACTER_3D) return false;
        const clip = SilverWolf3DClips.clip(CHARACTER_3D, actionId, direction);
        if (!clip) return false;
        await this.live.ensure3DCache().request(clip);
        return true;
      },
    };
    this.bind();
  }

  bind() {
    const on = (element, event, fn) => element.addEventListener(event, fn, { signal: this.listeners.signal });
    actionUi.select.replaceChildren();
    for (const id of ACTION_ORDER) actionUi.select.add(new Option(`${SilverWolfPlayerUI.actionName(id)} · ${id}`, id));
    actionUi.select.value = this.live.activeActionId;
    actionUi.direction.replaceChildren();
    for (const direction of DIRECTIONS) actionUi.direction.add(new Option(SilverWolfPlayerUI.directionName(direction), direction));
    actionUi.direction.value = this.direction;
    actionUi.speed.value = String(this.speed);
    actionUi.motion.value = this.motionMode;
    on(actionUi.play, "click", () => this.enter(actionUi.select.value));
    for (const button of document.querySelectorAll('[data-chibi-action]'))
      on(button, "click", () => this.previewChibi(button.dataset.chibiAction));
    on(actionUi.auto, "click", () => this.api.toggleAuto());
    on(actionUi.pause, "click", () => this.api.pause());
    on(actionUi.step, "click", () => this.api.step());
    on(actionUi.stop, "click", () => this.leave());
    on(actionUi.motion, "change", () => this.setMotionMode(actionUi.motion.value));
    on(actionUi.origin, "click", () => this.api.resetPosition());
    on(actionUi.direction, "change", () => this.setDirection(actionUi.direction.value));
    on(actionUi.speed, "change", () => {
      this.speed = Number(actionUi.speed.value);
      if (this.active) this.active.previewSpeed = this.speed;
    });
    on(document.querySelector("#action-console"), "pointerdown", (event) => event.stopPropagation());
    const showReplayError = error => { document.querySelector('#replay-status').textContent = `回放失败：${error.message}`; };
    on(document.querySelector("#action-replay"), "click", () => Promise.resolve(this.replay(this.defaultScript())).catch(showReplayError));
    on(document.querySelector("#action-export"), "click", () => this.exportReplay().catch(showReplayError));
  }

  ensurePreview() {
    if (!this.active) this.enter(actionUi.select.value);
    return this.active;
  }

  previewChibi(actionId) {
    if (!CHARACTER_3D && !SilverWolfBodyAnimation.sequence(RUNTIME, actionId, "down_right")) return false;
    if (!CHARACTER_3D) this.setDirection("down_right");
    this.enter(actionId);
    this.active.previewPaused = false;
    return true;
  }

  enter(actionId, seed = 7427) {
    if (!Object.hasOwn(ACTION_DEFS, actionId)) return false;
    if (this.active) return this.active.previewAction(actionId);
    this.live.endTraining?.('lab');
    this.live.input.keyboard.resetKeys();
    this.live.input.keyboard.enabled = false;
    this.manager.pause("combat-preview");
    this.live.sys.setVisible(false);
    this.manager.start("action-lab", { owner: this, actionId, seed });
    this.active = this.manager.getScene("action-lab");
    return true;
  }

  leave() {
    if (!this.active) return;
    this.active.cancelActionTimeline("preview_stopped");
    this.active.input.keyboard.resetKeys();
    this.manager.stop("action-lab");
    this.active = null;
    this.live.input.keyboard.resetKeys();
    this.live.input.keyboard.enabled = true;
    this.live.lastFrameAt = 0;
    this.live.sys.setVisible(true);
    this.manager.resume("combat-preview");
    if (this.live.isLabFocused()) document.activeElement.blur();
    this.live.updateHud(this.live.activeActionId, this.live.lastDirection);
  }

  setDirection(direction) {
    if (!DIRECTIONS.includes(direction)) return false;
    this.direction = direction;
    actionUi.direction.value = direction;
    if (this.active) this.active.setPreviewDirection(direction);
    return true;
  }

  setMotionMode(mode) {
    if (!SilverWolfLabMotion.modes.includes(mode)) return false;
    if (mode === this.motionMode) return true;
    this.motionMode = mode;
    actionUi.motion.value = mode;
    if (this.active) {
      this.active.previewMotionMode = mode;
      this.active.resetPreviewPosition();
    }
    return true;
  }

  defaultScript() {
    return { version: 1, seed: 7427, motionMode: this.motionMode, steps: [
      { actionId: "run_unarmed", direction: "down_right", frames: 60 },
      { actionId: "shoot_run_primary", direction: "right", frames: 60 },
      { actionId: "reload_primary", direction: "down_right", frames: 60 },
      { actionId: "melee_slash_1", direction: "down_right", frames: 60 },
    ] };
  }

  replay(input) {
    // Validate before changing any scene. This is an action-script replay, not a raw-input recording.
    const script = SilverWolfReplay.validate(input, ACTION_DEFS, DIRECTIONS);
    return this.replayPrepared(script);
  }

  async replayPrepared(script) {
    this.leave();
    // Legacy scripts remain in-place regardless of the current panel preference.
    this.setMotionMode(script.motionMode ?? "in_place");
    this.setDirection(script.steps[0].direction);
    this.enter(script.steps[0].actionId, script.seed);
    const scene = this.active;
    const frames = [];
    const stepMs = 1000 / 60;
    scene.replaying = true;
    try {
      for (const [stepIndex, step] of script.steps.entries()) {
        this.setDirection(step.direction);
        scene.previewAction(step.actionId);
        scene.previewPaused = true;
        if (CHARACTER_3D) {
          scene.desired3D = SilverWolf3DClips.clip(CHARACTER_3D, step.actionId, step.direction);
          await scene.ensure3DCache().request(scene.desired3D);
          if (this.active !== scene) throw new Error('预览已停止');
        }
        for (let frame = 0; frame < step.frames; frame++) {
          scene.previewStepMs = stepMs;
          scene.update(0, 0);
          frames.push({ stepIndex, frame, ...SilverWolfReplay.sample(scene) });
        }
      }
      this.lastReplay = { version: 1, kind: "action-script", stepMs, script, frames,
        motionMode: this.motionMode, movementModel: SilverWolfLabMotion.model,
        eventTotal: scene.actionEventId, eventsTruncated: scene.actionEventId > scene.actionEvents.length,
        events: structuredClone(scene.actionEvents) };
      document.querySelector("#replay-status").textContent = `${frames.length} samples · ${this.motionMode === "travel" ? "位移" : "原地"} · 可导出`;
      return structuredClone(this.lastReplay);
    } finally {
      scene.replaying = false;
      scene.previewPaused = true;
      scene.previewStepMs = 0;
    }
  }

  async exportReplay() {
    if (!this.lastReplay) await this.replay(this.defaultScript());
    const blob = new Blob([JSON.stringify(this.lastReplay, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "silverwolf-action-replay.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  destroy() {
    this.listeners.abort();
    if (this.active) this.manager.stop("action-lab");
    this.active = null;
    this.manager.remove("action-lab");
    if (window.silverWolfActionDemo === this.api) delete window.silverWolfActionDemo;
  }
};
