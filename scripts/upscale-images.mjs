// AI-upscales the legacy site's low-resolution images in place (Real-ESRGAN "high-fidelity"
// model from the Upscayl app), then resamples to a target width and re-encodes as high
// quality JPEG/PNG. Aspect ratios and file names are unchanged, so nothing else moves.
// The weekly flyer is deliberately left out: upscaling can invent detail, and on a flyer
// that means price digits. Usage: node scripts/upscale-images.mjs   (needs /Applications/Upscayl.app)
import { execFileSync } from "node:child_process";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const U = "/Applications/Upscayl.app/Contents/Resources";
const dir = "public/images";
const jobs = [
  // photos (shown up to ~45vw, or full width on a phone)
  ["photos/first-store-1994.jpg", 2400],
  ["photos/indican-spice-aisle.jpg", 2400],
  ["photos/mango-curry.jpg", 2400],
  ["photos/bcch-miracle-weekend-2016.jpg", 2400],
  ["photos/tony-singh.jpg", 524],
  ["photos/anesthesia-monitor.jpg", 1244],
  ["photos/welcoming-refugees.jpg", 1300],
  // banners and page heroes (full container width: 2880 covers 1440px at 2x)
  ...["diwali-giveaway-2026", "diwali-giveaway", "diwali", "happy-diwali", "now-open-south-surrey", "farm-to-table", "indican", "locations", "our-company", "presidents-message", "quality-lowest-prices", "weekly-specials", "page-commitmenttoquality", "page-company", "page-employment", "page-farmtotable", "page-indican", "page-inthecommunity", "page-storelocator", "page-weeklyspecials"].map((n) => [`banners/${n}.jpg`, 2880]),
  ["banners/lentils.jpg", 2880],
  ["banners/spices.jpg", 2880],
  // video posters
  ["campaign/yt-_DLaXnY2sGY.jpg", 1920],
  ["campaign/yt-oQ5fHG3SdMU.jpg", 1440],
  ["campaign/yt-lhDf7fSrhyw.jpg", 1920],
];

const tmp = mkdtempSync(join(tmpdir(), "fr-up-"));
for (const [file, width] of jobs) {
  const src = join(dir, file);
  const meta = await sharp(src).metadata();
  if (meta.width >= width) { console.log(`skip ${file} (already ${meta.width}px)`); continue; }
  const up = join(tmp, file.replace(/\//g, "_") + ".png");
  execFileSync(`${U}/bin/upscayl-bin`, ["-i", src, "-o", up, "-m", `${U}/models`, "-n", "high-fidelity-4x", "-s", "4"], { stdio: "ignore" });
  let img = sharp(up).resize({ width, kernel: "lanczos3" });
  img = file.endsWith(".png")
    ? img.png({ compressionLevel: 9, adaptiveFiltering: true })
    : img.jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" });
  const buf = await img.toBuffer();
  await sharp(buf).toFile(src);
  const out = await sharp(src).metadata();
  console.log(`${file}: ${meta.width}x${meta.height} -> ${out.width}x${out.height} (${Math.round(statSync(src).size / 1024)}KB)`);
}
