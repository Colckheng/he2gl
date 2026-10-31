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
      // Use the original require error if fallback fails.
    }
    process.env.NODE_PATH = [...new Set(candidates)].join(process.platform === "win32" ? ";" : ":");
    require("module").Module._initPaths();
    try {
      return require("playwright");
    } catch {
      throw firstError;
    }
  }
}

async function main() {
  const outDir = process.argv[2] || "D:/github/he2gl/references/silverwolf/weapon_refs/chatgpt_state";
  fs.mkdirSync(outDir, { recursive: true });
  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages().find((candidate) => candidate.url().includes("chatgpt.com"));
  if (!page) throw new Error("No ChatGPT page found.");
  const text = await page.evaluate(() => document.body.innerText || "");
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
  fs.writeFileSync(path.join(outDir, "state_text.txt"), text, "utf8");
  fs.writeFileSync(path.join(outDir, "state_images.json"), JSON.stringify(images, null, 2), "utf8");
  console.log(`TEXT=${path.join(outDir, "state_text.txt")}`);
  console.log(`IMAGES=${path.join(outDir, "state_images.json")}`);
  console.log(`IMAGE_COUNT=${images.length}`);
  console.log(
    images
      .filter((img) => img.naturalWidth >= 1000 || img.alt)
      .map((img) => `${img.index}\t${img.naturalWidth}x${img.naturalHeight}\t${img.alt}`)
      .join("\n")
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
