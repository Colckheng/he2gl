const fs = require("node:fs/promises");
const path = require("node:path");

const CDP = "http://127.0.0.1:9222";
const URL = "file:///D:/github/he2gl/public/training.html";
const OUT_DIR = path.resolve(
  "references",
  "silverwolf",
  "generated",
  "action_v2_down_right_image2_option2",
  "demo"
);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createTarget(url) {
  const response = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, {
    method: "PUT",
  });
  if (!response.ok) {
    throw new Error(`Could not create CDP target: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result || {});
      return;
    }

    const callbacks = listeners.get(message.method);
    if (callbacks) {
      for (const callback of callbacks) callback(message.params || {});
    }
  });

  const opened = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    opened,
    send(method, params = {}) {
      const id = nextId++;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    once(method, timeoutMs = 10000) {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${method}`)), timeoutMs);
        const callback = (params) => {
          clearTimeout(timeout);
          const callbacks = listeners.get(method) || [];
          listeners.set(
            method,
            callbacks.filter((item) => item !== callback)
          );
          resolve(params);
        };
        const callbacks = listeners.get(method) || [];
        callbacks.push(callback);
        listeners.set(method, callbacks);
      });
    },
    close() {
      socket.close();
    },
  };
}

async function waitForRuntime(page, expression, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await page.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.result && result.result.value) return result.result.value;
    await delay(150);
  }
  throw new Error(`Timed out waiting for expression: ${expression}`);
}

async function screenshot(page, filename) {
  const result = await page.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  await fs.writeFile(path.join(OUT_DIR, filename), Buffer.from(result.data, "base64"));
}

async function playerScreenPoint(page, dx = 0, dy = 0) {
  const result = await page.send("Runtime.evaluate", {
    expression: `(() => {
      const scene = window.silverWolfPrototype.scene.getScene("combat-preview");
      const camera = scene.cameras.main;
      return {
        x: Math.round(scene.player.x - camera.scrollX + ${dx}),
        y: Math.round(scene.player.y - camera.scrollY + ${dy})
      };
    })()`,
    returnByValue: true,
  });
  return result.result.value;
}

async function rigSnapshot(page) {
  const result = await page.send("Runtime.evaluate", {
    expression: `(() => {
      const scene = window.silverWolfPrototype.scene.getScene("combat-preview");
      const pose = scene.weaponPose;
      if (!pose) return null;
      const target = pose.weapon.type === "melee" ? pose.attackPoint : pose.muzzle;
      return {
        weapon: pose.weapon.label,
        type: pose.weapon.type,
        direction: pose.direction,
        front: pose.front,
        vector: pose.vector,
        grip: pose.grip,
        target,
        player: { x: scene.player.x, y: scene.player.y, depth: scene.player.depth },
        weaponDepth: scene.weaponSprite.depth,
        handDepth: scene.handOverlay.depth,
      };
    })()`,
    returnByValue: true,
  });
  return result.result.value;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function assertRigSnapshot(snapshot, label) {
  if (!snapshot) {
    throw new Error(`${label}: missing weaponPose`);
  }

  const reach = distance(snapshot.grip, snapshot.target);
  if (reach < 24 || reach > 104) {
    throw new Error(`${label}: unexpected target reach ${reach.toFixed(1)}`);
  }

  const aim = {
    x: (snapshot.target.x - snapshot.grip.x) / reach,
    y: (snapshot.target.y - snapshot.grip.y) / reach,
  };
  const dot = aim.x * snapshot.vector.x + aim.y * snapshot.vector.y;
  if (dot < 0.78) {
    throw new Error(`${label}: target direction diverged from aim vector ${dot.toFixed(2)}`);
  }

  if (snapshot.front && snapshot.weaponDepth <= snapshot.player.depth) {
    throw new Error(`${label}: front weapon depth ${snapshot.weaponDepth} is behind player ${snapshot.player.depth}`);
  }
  if (!snapshot.front && snapshot.weaponDepth >= snapshot.player.depth) {
    throw new Error(`${label}: back weapon depth ${snapshot.weaponDepth} is in front of player ${snapshot.player.depth}`);
  }
}

async function assertRigContinuity(page, label) {
  const samples = [];
  for (let i = 0; i < 7; i += 1) {
    samples.push(await rigSnapshot(page));
    await delay(70);
  }

  let maxJump = 0;
  for (let i = 1; i < samples.length; i += 1) {
    if (!samples[i - 1] || !samples[i]) continue;
    maxJump = Math.max(maxJump, distance(samples[i - 1].target, samples[i].target));
  }

  if (maxJump > 46) {
    throw new Error(`${label}: muzzle/tip jumped ${maxJump.toFixed(1)}px between sampled moving-shoot frames`);
  }
}

async function key(page, type, code, keyValue, windowsVirtualKeyCode) {
  await page.send("Input.dispatchKeyEvent", {
    type,
    code,
    key: keyValue,
    windowsVirtualKeyCode,
    nativeVirtualKeyCode: windowsVirtualKeyCode,
  });
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const target = await createTarget(URL);
  const page = connect(target.webSocketDebuggerUrl);
  await page.opened;

  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Input.setIgnoreInputEvents", { ignore: false });
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const load = page.once("Page.loadEventFired", 15000).catch(() => undefined);
  await page.send("Page.navigate", { url: URL });
  await load;

  const state = await waitForRuntime(
    page,
    `(() => {
      const scene = window.silverWolfPrototype?.scene?.getScene("combat-preview");
      if (!scene?.player) return false;
      return {
        hasCanvas: !!document.querySelector("canvas"),
        run5: scene.textures.exists("run_down_right_5"),
        rifle: scene.textures.exists("weapon_compact_rifle"),
        pistol: scene.textures.exists("weapon_tactical_pistol"),
        knife: scene.textures.exists("weapon_combat_knife"),
        rigDebug: scene.debugRig === false,
      };
    })()`
  );

  await screenshot(page, "game_down_right_v2_idle.png");

  await key(page, "keyDown", "F2", "F2", 113);
  await key(page, "keyUp", "F2", "F2", 113);
  await delay(180);
  await screenshot(page, "game_weapon_rig_debug_overlay.png");
  await key(page, "keyDown", "F2", "F2", 113);
  await key(page, "keyUp", "F2", "F2", 113);
  await delay(120);

  await key(page, "keyDown", "KeyD", "d", 68);
  await key(page, "keyDown", "KeyS", "s", 83);
  await delay(700);
  await screenshot(page, "game_down_right_v2_run.png");

  const downRightTarget = await playerScreenPoint(page, 240, 160);
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: downRightTarget.x,
    y: downRightTarget.y,
    button: "none",
  });
  await page.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: downRightTarget.x,
    y: downRightTarget.y,
    button: "left",
    clickCount: 1,
  });
  await delay(700);
  await screenshot(page, "game_down_right_v2_shoot.png");
  assertRigSnapshot(await rigSnapshot(page), "down_right rifle shoot");

  await page.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: downRightTarget.x,
    y: downRightTarget.y,
    button: "left",
    clickCount: 1,
  });
  await key(page, "keyUp", "KeyD", "d", 68);
  await key(page, "keyUp", "KeyS", "s", 83);

  await key(page, "keyDown", "KeyS", "s", 83);
  await delay(350);
  // Keep the pointer beyond the player's 700 ms travel distance so this samples
  // same-direction moving fire rather than an intentional 180-degree aim turn.
  const downTarget = await playerScreenPoint(page, 0, 520);
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: downTarget.x,
    y: downTarget.y,
    button: "none",
  });
  await page.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: downTarget.x,
    y: downTarget.y,
    button: "left",
    clickCount: 1,
  });
  await delay(700);
  await screenshot(page, "game_down_moving_shoot_runtime_fx.png");
  assertRigSnapshot(await rigSnapshot(page), "down rifle moving shoot");
  await assertRigContinuity(page, "down rifle moving shoot continuity");
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: downTarget.x,
    y: downTarget.y,
    button: "left",
    clickCount: 1,
  });
  await key(page, "keyUp", "KeyS", "s", 83);

  await key(page, "keyDown", "Digit2", "2", 50);
  await key(page, "keyUp", "Digit2", "2", 50);
  await delay(250);
  await screenshot(page, "game_weapon_rig_pistol.png");
  assertRigSnapshot(await rigSnapshot(page), "pistol idle rig");

  await key(page, "keyDown", "Digit3", "3", 51);
  await key(page, "keyUp", "Digit3", "3", 51);
  await delay(250);
  const meleeTarget = await playerScreenPoint(page, 220, 0);
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: meleeTarget.x,
    y: meleeTarget.y,
    button: "none",
  });
  await page.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: meleeTarget.x,
    y: meleeTarget.y,
    button: "left",
    clickCount: 1,
  });
  await delay(260);
  await screenshot(page, "game_weapon_rig_knife_slash.png");
  assertRigSnapshot(await rigSnapshot(page), "knife slash rig");
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: meleeTarget.x,
    y: meleeTarget.y,
    button: "left",
    clickCount: 1,
  });

  await page.send("Page.close").catch(() => undefined);
  page.close();

  console.log(JSON.stringify(state, null, 2));
  console.log(OUT_DIR);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
