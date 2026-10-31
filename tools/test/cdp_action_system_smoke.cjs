const fs = require("node:fs/promises");
const path = require("node:path");

const CDP = "http://127.0.0.1:9222";
const URL = "file:///D:/github/he2gl/public/training.html";
const OUT_DIR = path.resolve("references", "silverwolf", "review", "action_system_runtime_v1");

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createTarget(url) {
  const response = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: "PUT" });
  if (!response.ok) throw new Error(`Could not create CDP target: ${response.status}`);
  return response.json();
}

function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  const pending = new Map();
  let nextId = 1;

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result || {});
  });

  return {
    opened: new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    }),
    send(method, params = {}) {
      const id = nextId++;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    close() {
      socket.close();
    },
  };
}

async function evaluate(page, expression) {
  const result = await page.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "Runtime evaluation failed");
  return result.result?.value;
}

async function waitForScene(page) {
  for (let i = 0; i < 100; i += 1) {
    const ready = await evaluate(page, "Boolean(window.silverWolfActionDemo?.getActionIds && window.silverWolfPrototype?.scene?.getScene('combat-preview')?.player)");
    if (ready) return;
    await delay(100);
  }
  throw new Error("Timed out waiting for Silver Wolf action demo");
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const target = await createTarget(URL);
  const page = connect(target.webSocketDebuggerUrl);
  await page.opened;
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.navigate", { url: URL });
  await waitForScene(page);

  const coverage = await evaluate(page, "(() => ({ actionIds: window.silverWolfActionDemo.getActionIds(), optionCount: document.querySelector('#action-select')?.options.length || 0 }))()");
  if (coverage.optionCount !== coverage.actionIds.length) {
    throw new Error(`Action lab has ${coverage.optionCount} options for ${coverage.actionIds.length} registered actions`);
  }

  const failures = [];
  for (const actionId of coverage.actionIds) {
    await evaluate(page, `window.silverWolfActionDemo.runAction(${JSON.stringify(actionId)})`);
    await delay(80);
    const active = await evaluate(page, "window.silverWolfActionDemo.getState().actionId");
    if (active !== actionId) failures.push({ actionId, active });
  }
  if (failures.length) throw new Error(`Action resolution mismatches: ${JSON.stringify(failures)}`);

  await evaluate(page, "window.silverWolfActionDemo.runAction('ultimate_loop')");
  await delay(120);
  const screenshot = await page.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  await fs.writeFile(path.join(OUT_DIR, "action_system_ultimate_loop.png"), Buffer.from(screenshot.data, "base64"));

  const state = await evaluate(page, "(() => ({ action: window.silverWolfActionDemo.getState(), options: document.querySelector('#action-select').options.length, canvas: Boolean(document.querySelector('canvas')) }))()");
  await page.send("Page.close").catch(() => undefined);
  page.close();
  console.log(JSON.stringify({ actionCount: coverage.actionIds.length, ...state }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
