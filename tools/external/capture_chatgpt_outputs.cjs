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

async function main() {
  const waitMs = Number(process.argv[2] || "0");
  const outDir = process.argv[3] || "D:/github/he2gl/references/silverwolf/weapon_refs/chatgpt_outputs";
  fs.mkdirSync(outDir, { recursive: true });

  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages().find((candidate) => candidate.url().includes("chatgpt.com"));
  if (!page) {
    throw new Error("No ChatGPT page found.");
  }

  if (waitMs > 0) {
    await page.waitForTimeout(waitMs);
  }

  const text = await page.evaluate(() => document.body.innerText || "");
  fs.writeFileSync(path.join(outDir, "chatgpt_current_text.txt"), text, "utf8");

  const images = await page.evaluate(() =>
    Array.from(document.images).map((img, index) => ({
      index,
      src: img.currentSrc || img.src,
      alt: img.alt || "",
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      width: img.width,
      height: img.height,
    }))
  );
  fs.writeFileSync(path.join(outDir, "chatgpt_images.json"), JSON.stringify(images, null, 2), "utf8");

  await page.screenshot({
    path: path.join(outDir, "chatgpt_current_page.png"),
    fullPage: false,
    timeout: 120000,
  });

  let saved = 0;
  for (const img of images) {
    if (img.naturalWidth < 256 || img.naturalHeight < 256 || !img.src) {
      continue;
    }
    try {
      const payload = await page.evaluate(async (src) => {
        const response = await fetch(src);
        const blob = await response.blob();
        const arrayBuffer = await blob.arrayBuffer();
        let binary = "";
        const bytes = new Uint8Array(arrayBuffer);
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]);
        }
        return {
          type: blob.type || "image/png",
          base64: btoa(binary),
        };
      }, img.src);

      const ext = payload.type.includes("jpeg") || payload.type.includes("jpg") ? "jpg" : "png";
      const name = `chatgpt_image_${String(saved + 1).padStart(2, "0")}_${img.naturalWidth}x${img.naturalHeight}.${ext}`;
      fs.writeFileSync(path.join(outDir, name), Buffer.from(payload.base64, "base64"));
      saved += 1;
    } catch (error) {
      fs.appendFileSync(
        path.join(outDir, "download_errors.txt"),
        `image ${img.index}: ${error.message}\n`,
        "utf8"
      );
    }
  }

  console.log(`TEXT_SAVED=${path.join(outDir, "chatgpt_current_text.txt")}`);
  console.log(`SCREENSHOT_SAVED=${path.join(outDir, "chatgpt_current_page.png")}`);
  console.log(`IMAGE_COUNT=${images.length}`);
  console.log(`SAVED_LARGE_IMAGES=${saved}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
