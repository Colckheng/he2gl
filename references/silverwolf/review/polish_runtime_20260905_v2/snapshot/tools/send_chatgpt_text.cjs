const { execFileSync } = require("child_process");
const path = require("path");

function loadPlaywright() {
  try {
    return require("playwright");
  } catch (firstError) {
    const candidates = [
      process.env.NODE_PATH,
      path.join(path.dirname(process.execPath), "node_modules"),
      "D:\\node\\node-v22.17.1-win-x64\\node_modules",
    ].filter(Boolean);

    try {
      const npm = process.platform === "win32" ? "npm.cmd" : "npm";
      candidates.push(execFileSync(npm, ["root", "-g"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim());
    } catch {
      // Fall through to original require error.
    }

    process.env.NODE_PATH = [...new Set(candidates)].join(
      process.platform === "win32" ? ";" : ":"
    );
    require("module").Module._initPaths();

    try {
      return require("playwright");
    } catch {
      throw firstError;
    }
  }
}

async function findComposer(page) {
  const selectors = [
    "#prompt-textarea",
    "[contenteditable='true'][id='prompt-textarea']",
    "textarea#prompt-textarea",
    "textarea[placeholder*='Message']",
    "[contenteditable='true']",
    "textarea",
  ];

  for (const selector of selectors) {
    const locator = page.locator(selector).last();
    try {
      await locator.waitFor({ state: "visible", timeout: 4000 });
      return locator;
    } catch {
      // Try next composer shape.
    }
  }
  return null;
}

async function main() {
  const text = process.argv.slice(2).join(" ");
  if (!text) {
    throw new Error("Usage: node send_chatgpt_text.cjs <message>");
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages().find((candidate) => candidate.url().includes("chatgpt.com"));
  if (!page) {
    throw new Error("No ChatGPT page found.");
  }

  const composer = await findComposer(page);
  if (!composer) {
    throw new Error("Could not find ChatGPT composer.");
  }

  await composer.click();
  await composer.fill(text);
  const sendButton = page
    .locator("button[data-testid='send-button'], button[aria-label*='Send'], button[aria-label*='发送']")
    .last();
  try {
    await sendButton.waitFor({ state: "visible", timeout: 5000 });
    await sendButton.click();
  } catch {
    await page.keyboard.press("Enter");
  }

  console.log("SENT_TEXT");
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
