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
      // Preserve original require error if fallback fails.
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
  const outDir = process.argv[2] || "D:/github/he2gl/references/silverwolf/generated/weapons_hacker_handcannon_image2_v3";
  fs.mkdirSync(outDir, { recursive: true });

  const { chromium } = loadPlaywright();
  const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages().find((candidate) => candidate.url().includes("chatgpt.com"));
  if (!page) {
    throw new Error("No ChatGPT page found.");
  }

  const generatedImages = await page.evaluate(() => {
    const generatedAltPrefix = "\u5df2\u751f\u6210\u56fe\u7247";
    return Array.from(document.images)
      .map((img, index) => ({
        index,
        src: img.currentSrc || img.src,
        alt: img.alt || "",
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      }))
      .filter(
        (img) =>
          (img.naturalWidth >= 700 || img.naturalHeight >= 700) &&
          img.alt.startsWith(generatedAltPrefix)
      );
  });

  const unique = [];
  const seen = new Set();
  for (const img of generatedImages) {
    if (!seen.has(img.src)) {
      seen.add(img.src);
      unique.push(img);
    }
  }

  let saved = 0;
  for (const img of unique) {
    const payload = await page.evaluate(async (src) => {
      const response = await fetch(src, { credentials: "include" });
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      const blob = await response.blob();
      const arrayBuffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const chunkSize = 0x8000;
      let binary = "";
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      return {
        type: blob.type || "image/png",
        base64: btoa(binary),
      };
    }, img.src);

    const ext = payload.type.includes("jpeg") || payload.type.includes("jpg") ? "jpg" : "png";
    const filename = `chatgpt_generated_option_${saved + 1}_${img.naturalWidth}x${img.naturalHeight}.${ext}`;
    fs.writeFileSync(path.join(outDir, filename), Buffer.from(payload.base64, "base64"));
    console.log(path.join(outDir, filename));
    saved += 1;
  }

  console.log(`SAVED=${saved}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
