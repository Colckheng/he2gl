const { execFileSync } = require("child_process");
const fs = require("fs");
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
      // Keep the original require error if all fallbacks fail.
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

async function uploadFiles(page, files) {
  try {
    await page.setInputFiles("input[type='file']", files, { timeout: 8000 });
    return "input[type=file]";
  } catch {
    // ChatGPT may lazily create the file input after the attachment button is clicked.
  }

  const chooserPromise = page.waitForEvent("filechooser", { timeout: 10000 });
  const attachButton = page
    .locator(
      "button[aria-label*='Attach'], button[aria-label*='Upload'], button[data-testid*='attach'], button[data-testid*='upload']"
    )
    .first();
  await attachButton.click();
  const chooser = await chooserPromise;
  await chooser.setFiles(files);
  return "filechooser";
}

async function sendPrompt(page, text) {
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
}

async function main() {
  const promptPath = process.argv[2];
  const files = process.argv.slice(3);
  if (!promptPath || files.length === 0) {
    throw new Error("Usage: node send_chatgpt_image2_prompt.cjs <prompt.md> <file...>");
  }

  const prompt = fs.readFileSync(promptPath, "utf8");
  for (const file of files) {
    if (!fs.existsSync(file)) {
      throw new Error(`Missing upload file: ${file}`);
    }
  }

  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const context = browser.contexts()[0] || (await browser.newContext());
  let page = context.pages().find((candidate) => candidate.url().includes("chatgpt.com"));
  if (!page) {
    page = await context.newPage();
  }

  await page.goto(process.env.CHATGPT_URL || "https://chatgpt.com/", {
    waitUntil: "domcontentloaded",
  });

  const composer = await findComposer(page);
  if (!composer) {
    await page.screenshot({
      path: "D:/github/he2gl/references/silverwolf/weapon_refs/chatgpt_composer_missing.png",
      fullPage: true,
    });
    throw new Error(
      "Could not find composer. Screenshot saved to references/silverwolf/weapon_refs/chatgpt_composer_missing.png"
    );
  }

  const uploadMethod = await uploadFiles(page, files);
  await page.waitForTimeout(12000);
  await sendPrompt(page, prompt);

  console.log(`SENT_PROMPT_WITH_${files.length}_FILES`);
  console.log(`UPLOAD_METHOD=${uploadMethod}`);
  await page.screenshot({
    path: "D:/github/he2gl/references/silverwolf/weapon_refs/chatgpt_image2_prompt_sent.png",
    fullPage: true,
  });
  if (typeof browser.disconnect === "function") {
    await browser.disconnect();
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
