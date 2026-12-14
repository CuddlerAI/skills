#!/usr/bin/env node
// Turns the originals of one ad batch into finished files, on this computer only.
//   node ads.mjs check    <batch folder>              read batch.json: copy limits, proofs, timings, what is still to make
//   node ads.mjs pictures <batch folder> [--only id]  clean/ (no text) and copy/ (text beside the picture), every size
//   node ads.mjs films    <batch folder> [--only id]  films/: cuts, hook, captions, end card, loudness, every size
//   node ads.mjs sheet    <batch folder>              manifest.csv, overview.html and overview.jpg
// Needs Node 18 or newer, ffmpeg and ffprobe; text also needs Chrome, Chromium or Edge (CHROME_PATH overrides the search).
// Exit codes: 0 done, 2 usage or a broken batch.json, 3 a program is missing, 4 something failed or needs fixing.

import { execFile, execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const FPS = 30000 / 1001;
const HOOK_SECONDS = 2.6;
const LOUDNESS = -14; // LUFS
const PEAK = -1.5; // dBTP
const MAX_PICTURE_BYTES = 5 * 1024 * 1024;
const PICTURE_SIZES = ["1200x628", "1200x1200", "1440x1800", "1080x1920"];
const FILM_SIZES = ["1080x1080", "1080x1920"];
const PICTURE_TYPES = [".png", ".jpg", ".jpeg", ".webp"];
const CLIP_TYPES = [".mp4", ".mov", ".m4v", ".webm"];
const SOUND_TYPES = [".mp3", ".wav", ".m4a", ".aac"];
// Google counts a Chinese, Japanese or Korean character as two. `soft`: longer text is accepted but cut off in the feed.
const COPY_LIMITS = {
  headlines: { max: 30, count: 5, wide: true },
  long_headline: { max: 90, wide: true },
  descriptions: { max: 90, count: 5, wide: true },
  primary_text: { max: 125, soft: true },
  social_headline: { max: 40, soft: true },
  linkedin_text: { max: 150, soft: true },
  linkedin_headline: { max: 70, soft: true },
  reddit_title: { max: 300 },
};
// Words a platform or a regulator asks proof for. They pass only when a fact the angle cites says the same.
const STRONG_WORDS = [
  /\b(?:best|fastest|cheapest|safest|strongest|leading|top[- ]rated|award[- ]winning|number one|the only)\b/gi, /(?:\bno\.?\s?1\b|#\s?1\b)/gi,
  /\b(?:guaranteed?|proven|certified|approved|cures?|treats?|heals?|risk[- ]free|free|unlimited|lifetime)\b/gi, /\b(?:better|faster|cheaper|safer|stronger) than\b/gi,
  /(?:第一|唯一|顶级|最佳|最好|最强|最低|首选|保证|根治|治愈|免费|无限|零风险|国家级)/g,
];

class Problem extends Error {
  constructor(message, code = 4) { super(message); this.code = code; }
}
const usage = (message) => { throw new Problem(message, 2); };
const list = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const even = (n) => 2 * Math.round(n / 2);
const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ── programs ────────────────────────────────────────────────────────────────

function need(bin) {
  if (spawnSync(bin, ["-version"], { stdio: "ignore" }).status !== 0) throw new Problem(`${bin} is not installed`, 3);
}

function ffmpeg(args) {
  const run = spawnSync("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Problem(`ffmpeg failed: ${run.stderr.trim().split("\n").slice(-3).join(" | ")}`);
  return run.stderr;
}

const probed = new Map();
function probe(file) {
  if (probed.has(file)) return probed.get(file);
  const run = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,duration:format=duration", "-of", "json", file], { encoding: "utf8" });
  if (run.status !== 0) throw new Problem(`can't read ${basename(file)}: ${run.stderr.trim()}`);
  const { streams = [], format = {} } = JSON.parse(run.stdout);
  const video = streams.find((s) => s.codec_type === "video");
  const info = { w: video?.width, h: video?.height, seconds: Number(video?.duration ?? format.duration) || Number(format.duration) || 0, sound: streams.some((s) => s.codec_type === "audio") };
  probed.set(file, info);
  return info;
}

let browser;
function findBrowser() {
  if (browser !== undefined) return browser;
  const places = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ...[process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean)
      .flatMap((dir) => [join(dir, "Google/Chrome/Application/chrome.exe"), join(dir, "Microsoft/Edge/Application/msedge.exe")]),
  ];
  const onPath = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "chrome-headless-shell"];
  browser = places.find((p) => p && existsSync(p)) ?? onPath.find((bin) => spawnSync(bin, ["--version"], { stdio: "ignore" }).status === 0) ?? null;
  return browser;
}

function runBrowser(work, args) {
  const profile = mkdtempSync(join(work, "profile-"));
  const flags = ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${profile}`];
  // Chrome's own sandbox can't start for root, which is how most containers run.
  if (process.getuid?.() === 0) flags.push("--no-sandbox");
  return new Promise((done, fail) => {
    execFile(findBrowser(), [...flags, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 90_000 }, (error, stdout) =>
      error ? fail(new Problem(`the browser failed: ${String(error.message).split("\n")[0]}`)) : done(stdout));
  });
}

async function pool(items, size, work) {
  const queue = [...items.entries()];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await work(next[1], next[0]);
  }));
}

// ── batch.json ──────────────────────────────────────────────────────────────

function loadBatch(dir) {
  if (!dir) usage("give the batch folder: node ads.mjs check ./out/ads/<batch>");
  const root = resolve(dir);
  const file = join(root, "batch.json");
  if (!existsSync(file)) usage(`no batch.json in ${root}`);
  let batch;
  try { batch = JSON.parse(readFileSync(file, "utf8")); } catch (error) { usage(`batch.json is not valid JSON: ${error.message}`); }
  for (const key of ["facts", "originals", "angles"]) if (!Array.isArray(batch[key])) usage(`batch.json needs a "${key}" list`);
  batch.brand ??= {};
  batch.language ??= "en";
  batch.picture_sizes ??= PICTURE_SIZES;
  batch.film_sizes ??= FILM_SIZES;
  const ids = [...batch.facts, ...batch.originals, ...batch.angles, ...batch.angles.flatMap((a) => [...list(a.pictures), ...list(a.films)])].map((x) => x?.id);
  for (const id of ids) if (typeof id !== "string" || !/^[A-Za-z0-9][\w-]{0,63}$/.test(id)) usage(`every fact, original, angle, picture and film needs an id of letters, digits, - and _ (got ${JSON.stringify(id)})`);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  if (twice) usage(`the id "${twice}" is used twice`);
  return { ...batch, root };
}

/** A file named in batch.json: local, of a known type, inside the batch folder or given as an absolute path. */
function localFile(batch, name, types) {
  if (typeof name !== "string" || /^[a-z][\w+.-]+:/i.test(name)) throw new Problem(`"${name}" is not a local file`);
  const file = isAbsolute(name) ? name : resolve(batch.root, name);
  if (!types.includes(extname(file).toLowerCase())) throw new Problem(`${name}: use ${types.join(", ")}`);
  if (!existsSync(file) || !statSync(file).isFile()) throw new Problem(`${name} is missing`);
  return file;
}

function parseSize(text) {
  const [, w, h] = /^(\d{3,4})x(\d{3,4})$/.exec(text) ?? usage(`"${text}" is not a size like 1200x628`);
  const size = { name: text, w: Number(w), h: Number(h), ratio: w / h };
  if (size.ratio > 2.2 || size.ratio < 0.5) usage(`${text} is too thin for these layouts (between 2.2:1 and 1:2 works)`);
  size.shape = size.ratio >= 1.25 ? "wide" : size.ratio < 0.7 ? "story" : "block";
  // Stories and Reels draw their own buttons over the top 14%, the bottom 35% and 6% on each side.
  size.safe = size.shape === "story" ? { t: 0.14, b: 0.35, x: 0.06 } : { t: 0.06, b: 0.07, x: 0.055 };
  return size;
}

const kind = (file) => (CLIP_TYPES.includes(extname(file).toLowerCase()) ? "clip" : "picture");
const moves = { in: [1, 1.1], out: [1.1, 1], none: [1, 1] };

/** The originals behind a picture or a shot that are made already; the sample pictures are shown before the rest exists. */
function originalsOf(batch, item, types) {
  return list(item.originals).map((id) => batch.originals.find((o) => o.id === id)).filter((o) => o.status === "made").map((original) => {
    const file = localFile(batch, original.file, types);
    const info = probe(file);
    if (!info.w) throw new Problem(`${original.file} has no picture`);
    return { ...original, path: file, kind: kind(file), ...info, ratio: info.w / info.h };
  });
}

/** The original that loses least when it is cropped to this ratio. */
function bestFor(originals, ratio) {
  const kept = (o) => Math.min(o.ratio / ratio, ratio / o.ratio);
  return originals.reduce((best, o) => (kept(o) > kept(best) + 1e-6 ? o : best));
}

// ── check ───────────────────────────────────────────────────────────────────

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/u;
const width = (text, wide) => [...text].reduce((n, c) => n + (wide && WIDE.test(c) ? 2 : 1), 0);
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const numbers = (text) => (String(text).match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));
/** Seconds a person needs to read a line: about three words a second, or six CJK characters. */
const readingSeconds = (text) => {
  const wide = [...text].filter((c) => WIDE.test(c)).length;
  return wide / 6 + text.split(/\s+/).filter((w) => /[^\s]/.test(w) && !WIDE.test(w)).length / 3;
};

function check(batch) {
  const errors = [];
  const warnings = [];
  const today = new Date().toISOString().slice(0, 10);
  const facts = new Map(batch.facts.map((f) => [f.id, f]));
  for (const fact of batch.facts) {
    if (!String(fact.text ?? "").trim()) errors.push(`fact ${fact.id}: no text`);
    if (!String(fact.proof ?? "").trim()) errors.push(`fact ${fact.id}: no proof. Say where it can be checked, or leave it out of the ads`);
    if (fact.until && !/^\d{4}-\d{2}-\d{2}$/.test(fact.until)) errors.push(`fact ${fact.id}: "until" must look like 2027-01-31`);
    else if (fact.until && fact.until < today) errors.push(`fact ${fact.id}: ended on ${fact.until}`);
  }

  const brandName = String(batch.brand.name ?? "").trim();
  for (const original of batch.originals) {
    const where = `original ${original.id}`;
    const status = original.status ?? "planned";
    if (!["planned", "made", "rejected"].includes(status)) errors.push(`${where}: status is planned, made or rejected`);
    if (status === "made") try { localFile(batch, original.file, [...PICTURE_TYPES, ...CLIP_TYPES]); } catch (error) { errors.push(`${where}: ${error.message}`); }
    if (original.prompt && !original.key && status === "planned") warnings.push(`${where}: write its idempotency "key" here before making it, so a repeated call never charges twice`);
    if (brandName.length > 2 && original.prompt && new RegExp(`(?<![\\p{L}\\p{N}])${brandName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(original.prompt))
      errors.push(`${where}: the prompt names the brand. Describe the product and send its photo instead`);
  }
  const keys = batch.originals.map((o) => o.key).filter(Boolean);
  for (const key of new Set(keys.filter((k, i) => keys.indexOf(k) !== i))) errors.push(`two originals share the key ${key}`);

  const listed = (where, item) => {
    if (!list(item.originals).length) errors.push(`${where}: lists no original`);
    for (const id of list(item.originals)) {
      const original = batch.originals.find((o) => o.id === id);
      if (!original) errors.push(`${where}: there is no original "${id}"`);
      else if (original.status === "rejected") errors.push(`${where}: "${id}" is rejected. List its new take instead`);
    }
  };

  for (const angle of batch.angles) {
    const cited = list(angle.facts).map((id) => facts.get(id) ?? (errors.push(`angle ${angle.id}: there is no fact "${id}"`), null)).filter(Boolean);
    if (!cited.length) errors.push(`angle ${angle.id}: cites no fact`);
    const proof = `${cited.map((f) => f.text).join("\n")}\n${brandName}`;
    const provenNumbers = new Set([...numbers(proof), ...NUMBER_WORDS.flatMap((word, n) => (new RegExp(`\\b${word}\\b`, "i").test(proof) ? [String(n)] : []))]);
    /** Every number and every strong word in a line must be in a fact the angle cites. */
    const claim = (where, text) => {
      for (const n of numbers(text)) if (!provenNumbers.has(n)) errors.push(`${where}: "${n}" is in no fact this angle cites ("${text}")`);
      for (const word of STRONG_WORDS.flatMap((re) => text.match(re) ?? []))
        if (!proof.toLowerCase().includes(word.toLowerCase())) errors.push(`${where}: "${word}" needs a fact that says so; use the words of the fact instead ("${text}")`);
    };

    for (const [field, value] of Object.entries(angle.copy ?? {})) {
      const limit = COPY_LIMITS[field];
      const lines = list(value);
      if (!limit) { warnings.push(`angle ${angle.id}: "${field}" is not a copy field this script knows (${Object.keys(COPY_LIMITS).join(", ")})`); }
      if (limit?.count && lines.length > limit.count) errors.push(`angle ${angle.id}: ${lines.length} ${field}, at most ${limit.count}`);
      for (const line of lines) {
        const where = `angle ${angle.id} ${field}`;
        const n = width(String(line), limit?.wide);
        if (limit && n > limit.max) (limit.soft ? warnings : errors).push(`${where}: ${n} of ${limit.max} characters ("${line}")`);
        claim(where, String(line));
      }
    }

    for (const picture of list(angle.pictures)) {
      const where = `picture ${picture.id}`;
      listed(where, picture);
      if (picture.title && picture.title.split(/\s+/).length > 6) warnings.push(`${where}: the title has more than six words`);
      for (const text of [picture.title, picture.line]) if (text) claim(where, text);
    }

    for (const film of list(angle.films)) {
      const where = `film ${film.id}`;
      const shots = list(film.shots);
      const total = shots.reduce((n, s) => n + (Number(s.seconds) || 0), 0) + (Number(film.end?.seconds) || 0);
      if (!shots.length) errors.push(`${where}: has no shots`);
      if (Math.abs(total - film.seconds) > 0.05) errors.push(`${where}: shots and end card add up to ${round(total)} s, not ${film.seconds} s`);
      if (film.hook && readingSeconds(film.hook) > HOOK_SECONDS) warnings.push(`${where}: the hook is too long to read in ${HOOK_SECONDS} s`);
      if (!film.end) warnings.push(`${where}: has no end card`);
      const used = new Map();
      let at = 0;
      for (const [i, shot] of shots.entries()) {
        const name = `${where} shot ${i + 1}`;
        if (!(shot.seconds > 0)) errors.push(`${name}: needs "seconds"`);
        if (shot.move && !moves[shot.move]) errors.push(`${name}: move is ${Object.keys(moves).join(", ")}`);
        const shown = at + shot.seconds - Math.max(at, film.hook ? HOOK_SECONDS : 0);
        if (shot.caption && shown + 0.05 < readingSeconds(shot.caption)) errors.push(`${name}: the caption is on screen for ${round(Math.max(0, shown), 1)} s (it waits for the hook), too short to read`);
        for (const id of list(shot.originals)) {
          const original = batch.originals.find((o) => o.id === id);
          if (!original) continue;
          const from = Number(shot.from) || 0;
          for (const [a, b] of used.get(id) ?? []) if (from < b - 0.05 && from + shot.seconds > a + 0.05) warnings.push(`${name}: shows the same moment of "${id}" twice`);
          used.set(id, [...(used.get(id) ?? []), [from, from + shot.seconds]]);
          if ((original.status ?? "planned") !== "made") continue;
          try {
            const file = localFile(batch, original.file, [...PICTURE_TYPES, ...CLIP_TYPES]);
            if (kind(file) === "clip" && probe(file).seconds + 0.1 < from + shot.seconds) errors.push(`${name}: "${id}" is ${round(probe(file).seconds)} s long and the cut needs ${round(from + shot.seconds)} s`);
          } catch (error) { if (error.code === 3) throw error; }
        }
        listed(name, shot);
        at += shot.seconds;
      }
      for (const text of [film.hook, ...shots.map((s) => s.caption), film.end?.title, film.end?.line, film.end?.button]) if (text) claim(where, text);
    }
  }
  for (const size of [...batch.picture_sizes, ...batch.film_sizes]) parseSize(size);
  return { errors, warnings };
}

// ── text, drawn by a browser onto transparent PNGs ──────────────────────────

/** Dark or light ink, whichever reads better on this colour. */
function inkOn(hex) {
  const value = /^#([0-9a-f]{6})$/i.exec(hex)?.[1] ?? usage(`"${hex}" is not a colour like #0b2a33`);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? "#111111" : "#ffffff";
}

function look(batch) {
  const { brand } = batch;
  const panel = brand.panel ?? "#14171c";
  const accent = brand.accent ?? "#ffffff";
  const fontFile = brand.font && /\.(?:woff2?|ttf|otf)$/i.test(brand.font) ? localFile(batch, brand.font, [".woff", ".woff2", ".ttf", ".otf"]) : null;
  const family = fontFile ? "BatchFont," : brand.font ? `'${brand.font.replace(/[^\w -]/g, "")}',` : "";
  return {
    panel, accent, ink: inkOn(panel), accentInk: inkOn(accent),
    logo: brand.logo ? pathToFileURL(localFile(batch, brand.logo, PICTURE_TYPES)).href : null,
    css: `${fontFile ? `@font-face{font-family:BatchFont;src:url('${pathToFileURL(fontFile).href}')}` : ""}
      *{box-sizing:border-box;margin:0}html,body{background:transparent}
      body{font-family:${family}system-ui,-apple-system,'Segoe UI','Helvetica Neue','Noto Sans','PingFang SC','Noto Sans CJK SC','Microsoft YaHei',sans-serif}
      .card{position:relative;overflow:hidden}.box{position:absolute;display:flex;flex-direction:column;overflow:hidden}
      .t{font-weight:750;line-height:1.12;letter-spacing:-.01em;text-wrap:balance}.l{font-weight:450;line-height:1.35;text-wrap:pretty}
      .t,.l,.btn{word-break:keep-all;overflow-wrap:normal;line-break:strict}
      .brand{display:flex;align-items:center;font-weight:650}.brand img{display:block;width:auto}.btn{font-weight:700;white-space:nowrap;align-self:flex-start}
      .tag{position:absolute;font-weight:500;color:#fff;background:rgba(0,0,0,.5);white-space:nowrap}`,
  };
}

/**
 * Text for the page: escaped, with "5 seconds" and "5-second" kept on one line. Chinese, Japanese and Korean have no
 * spaces to break at, so they get a break point between words; a browser on its own breaks in the middle of a word.
 * A line break in batch.json stays a line break.
 */
function words(text, language) {
  if (/\n/.test(text)) return text.split("\n").map((line) => words(line.trim(), language)).join("<br>");
  const joined = String(text).replace(/(\d)-(?=\p{L})/gu, "$1\u2011").replace(/(\d) (?=\p{L})/gu, "$1\u00a0");
  if (![...joined].some((c) => WIDE.test(c))) return escapeHtml(joined);
  const parts = [...new Intl.Segmenter(language, { granularity: "word" }).segment(joined)].map((p) => p.segment);
  return parts.map((part, i) => {
    const before = parts[i - 1] ?? "";
    const stays = !i || /^[\p{P}\p{S}\u00a0]/u.test(part) || /[\p{Ps}\p{Pi}\u00a0]$/u.test(before) || (/\d$/.test(before) && /^\p{L}/u.test(part));
    return (stays ? "" : "<wbr>") + escapeHtml(part);
  }).join("");
}

const styleOf = (rect, extra = "") => `left:${Math.round(rect.x)}px;top:${Math.round(rect.y)}px;width:${Math.round(rect.w)}px;height:${Math.round(rect.h)}px;${extra}`;

/** A text block that the page shrinks from `max` to `min` (both the title size in px) until it fits its box. */
const block = (rect, inner, { max, min, style = "" }) => `<div class="box fit" data-max="${Math.round(max)}" data-min="${Math.round(min)}" style="${styleOf(rect, `--u:${Math.round(max)}px;${style}`)}">${inner}</div>`;

const FIT_SCRIPT = `for(const card of document.querySelectorAll('.card')){card.dataset.over='';for(const box of card.querySelectorAll('.fit')){
  let u=+box.dataset.max;const min=+box.dataset.min;const over=()=>box.scrollHeight>box.clientHeight+1||[box,...box.querySelectorAll('*')].some(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline');
  while(over()&&u>min){u-=1;box.style.setProperty('--u',u+'px')}
  if(over())card.dataset.over+=box.textContent.trim().slice(0,60)+' | '}}`;

const page = (batch, style, body, script = "") => `<!doctype html><html lang="${escapeHtml(batch.language)}"><meta charset="utf-8"><style>${style.css}</style><body>${body}${script ? `<script>document.fonts.ready.then(()=>{${script}})</script>` : ""}</body></html>`;

/** Draws cards ({ name, w, h, html }) to PNGs. Text that doesn't fit even at its smallest size is an error. */
async function drawCards(batch, style, cards, work) {
  if (!cards.length) return;
  if (!findBrowser()) throw new Problem("no Chrome, Chromium or Edge found to draw the text (set CHROME_PATH if it is somewhere else)", 3);
  const body = (card) => `<div class="card" data-name="${escapeHtml(card.name)}" style="width:${card.w}px;height:${card.h}px">${card.html}</div>`;
  const measure = join(work, "measure.html");
  writeFileSync(measure, page(batch, style, cards.map(body).join(""), FIT_SCRIPT));
  const dom = await runBrowser(work, ["--virtual-time-budget=8000", "--dump-dom", pathToFileURL(measure).href]);
  const over = [...dom.matchAll(/data-name="([^"]*)"[^>]*data-over="([^"]+)"/g)].map((m) => `${m[1]}: ${m[2].replace(/ \| $/, "").replace(/\s+/g, " ")}`);
  if (over.length) throw new Problem(`text doesn't fit; shorten it:\n  ${over.join("\n  ")}`);
  await pool(cards, 4, async (card, i) => {
    const html = join(work, `card-${i}.html`);
    card.png = join(work, `card-${i}.png`);
    writeFileSync(html, page(batch, style, body(card), FIT_SCRIPT));
    await runBrowser(work, ["--virtual-time-budget=8000", "--default-background-color=00000000", `--window-size=${card.w},${card.h}`, `--screenshot=${card.png}`, pathToFileURL(html).href]);
    if (!existsSync(card.png)) throw new Problem(`the browser drew nothing for ${card.name}`);
  });
}

const brandRow = (batch, style, u) => {
  if (!style.logo && !batch.brand.name) return "";
  return `<div class="brand" style="gap:calc(${u}*.3);font-size:calc(${u}*.42);line-height:1.2">${style.logo ? `<img src="${style.logo}" style="height:calc(${u}*.8)">` : escapeHtml(batch.brand.name)}</div>`;
};

/** The small "AI-generated" note on the picture in `rect`: bottom left, or top left in a story, where the app covers the bottom. */
function aiTag(batch, size, rect) {
  const label = batch.ai_label ?? "AI-generated";
  if (!label) return "";
  const story = size.shape === "story";
  const px = Math.max(16, Math.round(Math.min(size.w, size.h * 1.5) * 0.018));
  const x = rect.x + (story ? size.w * size.safe.x : px);
  const y = story ? `top:${Math.round(Math.max(rect.y + px, size.h * size.safe.t))}px` : `bottom:${Math.round(size.h - rect.y - rect.h + px)}px`;
  return `<div class="tag" style="left:${Math.round(x)}px;${y};font-size:${px}px;padding:${Math.round(px * 0.3)}px ${Math.round(px * 0.6)}px;border-radius:${Math.round(px * 0.3)}px">${escapeHtml(label)}</div>`;
}

// ── pictures ────────────────────────────────────────────────────────────────

const cover = (w, h, focus = [0.5, 0.5]) => {
  const [x, y] = focus.map((v) => Math.min(1, Math.max(0, Number(v) || 0)));
  const r = w / h;
  return `crop=w='min(iw,ih*${r})':h='min(ih,iw/${r})':x='clip(${x}*iw-ow/2,0,iw-ow)':y='clip(${y}*ih-oh/2,0,ih-oh)',scale=${w}:${h}:flags=lanczos,setsar=1`;
};

/** Where the picture and its words go: side by side when wide, words on top otherwise. The words never lie on the picture. */
function copyLayout(size) {
  const { w, h, safe } = size;
  if (size.shape === "wide") {
    const panel = even(w * 0.42);
    return { picture: { x: panel, y: 0, w: w - panel, h }, panel: { x: 0, y: 0, w: panel, h }, words: { x: w * safe.x, y: h * 0.1, w: panel - w * safe.x * 1.7, h: h * 0.8 }, max: h * 0.13, min: h * 0.062 };
  }
  const top = size.shape === "story" ? even(h * 0.37) : even(h * 0.3);
  const start = size.shape === "story" ? h * safe.t : h * safe.t * 0.8;
  return { picture: { x: 0, y: top, w, h: h - top }, panel: { x: 0, y: 0, w, h: top }, words: { x: w * safe.x, y: start, w: w * (1 - 2 * safe.x), h: top - start - h * 0.025 }, max: w * 0.085, min: w * 0.042 };
}

function copyCard(batch, style, size, picture) {
  const at = copyLayout(size);
  const inner = `${brandRow(batch, style, "var(--u)")}
    <div class="t" style="font-size:var(--u)">${words(picture.title, batch.language)}</div>
    ${picture.line ? `<div class="l" style="font-size:calc(var(--u)*.5)">${words(picture.line, batch.language)}</div>` : ""}`;
  return `<div class="box" style="${styleOf(at.panel, `background:${style.panel}`)}"></div>
    ${block(at.words, inner, { max: at.max, min: at.min, style: `color:${style.ink};gap:calc(var(--u)*.34);justify-content:center` })}
    ${aiTag(batch, size, at.picture)}`;
}

function encodePicture(out, filter, inputs) {
  mkdirSync(join(out, ".."), { recursive: true });
  for (const q of [2, 3, 5, 8, 12]) {
    ffmpeg(["-v", "error", ...inputs.flatMap((i) => ["-i", i]), "-filter_complex", filter, "-map", "[out]", "-frames:v", "1", "-q:v", String(q), "-update", "1", out]);
    if (statSync(out).size <= MAX_PICTURE_BYTES) return;
  }
  throw new Problem(`${basename(out)} stays over 5 MB`);
}

const selected = (batch, field, only) => batch.angles.flatMap((angle) => list(angle[field]).map((item) => ({ angle, item }))).filter(({ item }) => !only || item.id === only);

async function pictures(batch, only, work) {
  need("ffmpeg"); need("ffprobe");
  const style = look(batch);
  const jobs = [];
  for (const { item } of selected(batch, "pictures", only)) {
    const originals = originalsOf(batch, item, PICTURE_TYPES);
    if (!originals.length) { console.log(`${item.id}: skipped, none of its originals is made yet`); continue; }
    for (const size of batch.picture_sizes.map(parseSize)) {
      const whole = { x: 0, y: 0, w: size.w, h: size.h };
      jobs.push({ item, size, layer: "clean", rect: whole, originals, card: { name: `${item.id} clean ${size.name}`, w: size.w, h: size.h, html: aiTag(batch, size, whole) } });
      if (item.title) jobs.push({ item, size, layer: "copy", rect: copyLayout(size).picture, originals, card: { name: `${item.id} copy ${size.name}`, w: size.w, h: size.h, html: copyCard(batch, style, size, item) } });
    }
  }
  if (!jobs.length) throw new Problem(only ? `no picture "${only}" with a made original` : "the batch has no pictures to render yet", 2);
  const drawable = Boolean(findBrowser());
  const wanted = drawable ? jobs : jobs.filter((j) => j.layer === "clean");
  if (drawable) await drawCards(batch, style, wanted.map((j) => j.card), work);
  const rows = wanted.map((job) => {
    const { size, rect } = job;
    const original = bestFor(job.originals, rect.w / rect.h);
    const kept = Math.min(original.ratio / (rect.w / rect.h), rect.w / rect.h / original.ratio);
    const scale = Math.max(rect.w / original.w, rect.h / original.h);
    const file = `${job.layer}/${job.item.id}-${size.name}.jpg`;
    const canvas = `[0:v]${cover(rect.w, rect.h, original.focus)},format=rgba,pad=${size.w}:${size.h}:${rect.x}:${rect.y}:color=${style.panel}`;
    const filter = drawable ? `${canvas}[p];[p][1:v]overlay=format=rgb,format=yuvj444p[out]` : `${canvas},format=yuvj444p[out]`;
    encodePicture(join(batch.root, file), filter, [original.path, ...(drawable ? [job.card.png] : [])]);
    const notes = [];
    if (scale > 1.05) notes.push(`enlarged ${round(scale)}×, may look soft`);
    if (kept < 0.6) notes.push(`keeps only ${Math.round(kept * 100)}% of the original: check the subject`);
    return { file, kind: "picture", item: job.item.id, layer: job.layer, size: size.name, originals: [original.id], notes };
  });
  report(batch, rows);
  if (!drawable) throw new Problem("only the clean layer was made: no Chrome, Chromium or Edge to draw text with, and no AI label on it", 3);
}

// ── films ───────────────────────────────────────────────────────────────────

/** Where the clip, the hook and the captions go. A clip that carries a corner mark is always shown whole. */
function filmLayout(size, clip) {
  const { w, h, safe } = size;
  const inner = { x: w * safe.x, y: h * safe.t, w: w * (1 - 2 * safe.x), h: h * (1 - safe.t - safe.b) };
  const full = { clip: { x: 0, y: 0, w, h }, hook: { ...inner, h: h * 0.24 }, caption: { ...inner, y: inner.y + inner.h - h * 0.2, h: h * 0.17 } };
  // In a story the lowest free line runs through the subject, so captions take the hook's place once it is gone.
  if (size.shape === "story") { full.hook.y += h * 0.03; full.hook.h = h * 0.2; full.caption = { ...full.hook, top: true }; inner.y += h * 0.03; inner.h -= h * 0.03; }
  if (!clip.marked) return full;
  if (Math.abs(clip.ratio / size.ratio - 1) < 0.03) return { ...full, hook: { ...full.hook, w: w * 0.62 } };
  const gap = h * 0.018;
  if (clip.ratio > size.ratio) {
    const ch = even(Math.min(w / clip.ratio, inner.h * 0.7));
    const cw = even(ch * clip.ratio);
    const y = even(inner.y + (inner.h - ch) / 2);
    return { clip: { x: even((w - cw) / 2), y, w: cw, h: ch }, hook: { ...inner, h: y - gap - inner.y }, caption: { ...inner, y: y + ch + gap, h: inner.y + inner.h - y - ch - gap } };
  }
  const cw = even(Math.min(h * clip.ratio, w * 0.56));
  const ch = even(cw / clip.ratio);
  const column = { x: inner.x, w: w - cw - inner.x - w * 0.035 };
  return { clip: { x: w - cw, y: even((h - ch) / 2), w: cw, h: ch }, hook: { ...column, y: inner.y, h: inner.h * 0.5 }, caption: { ...column, y: inner.y + inner.h * 0.55, h: inner.h * 0.45 } };
}

/** Words on a film: a solid plate in the brand colour, so they read on any picture. */
function plate(batch, style, rect, text, { max, min, bottom }) {
  return block(rect, `<div class="t" style="font-size:var(--u);background:${style.panel};color:${style.ink};padding:.42em .6em;border-radius:.28em;align-self:flex-start;max-width:100%">${words(text, batch.language)}</div>`,
    { max, min, style: `justify-content:${bottom ? "flex-end" : "flex-start"}` });
}

function endCard(batch, style, size, end) {
  const { w, h, safe } = size;
  const unit = Math.min(w, h);
  const box = { x: w * safe.x * 1.4, y: h * safe.t, w: w * (1 - 2.8 * safe.x), h: h * (1 - safe.t - safe.b) };
  const inner = `${brandRow(batch, style, "var(--u)")}<div class="t" style="font-size:var(--u)">${words(end.title ?? batch.brand.name ?? "", batch.language)}</div>
    ${end.line ? `<div class="l" style="font-size:calc(var(--u)*.48)">${words(end.line, batch.language)}</div>` : ""}
    ${end.button ? `<div class="btn" style="font-size:calc(var(--u)*.46);background:${style.accent};color:${style.accentInk};padding:.7em 1.3em;border-radius:99em;margin-top:.4em">${words(end.button, batch.language)}</div>` : ""}`;
  return `<div class="box" style="${styleOf({ x: 0, y: 0, w, h }, `background:${style.panel}`)}"></div>${block(box, inner, { max: unit * 0.1, min: unit * 0.045, style: `color:${style.ink};gap:calc(var(--u)*.4);justify-content:center` })}`;
}

function loudness(args) {
  const text = ffmpeg([...args, "-af", "loudnorm=print_format=json", "-f", "null", "-"]);
  const found = JSON.parse(text.slice(text.lastIndexOf("{"), text.lastIndexOf("}") + 1));
  return { lufs: Number(found.input_i), peak: Number(found.input_tp) };
}

/** One sound track for the film: every shot brought to the same level first, so one loud clip doesn't set the rest. */
function filmSound(batch, film, shots, total, work, notes) {
  const sound = film.sound ?? "clips";
  if (sound === "none") return null;
  const raw = join(work, `${film.id}-raw.wav`);
  const form = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
  if (sound !== "clips") {
    const file = localFile(batch, sound, SOUND_TYPES);
    if (probe(file).seconds + 0.05 < total) notes.push(`the sound file ends ${round(total - probe(file).seconds, 1)} s before the picture`);
    ffmpeg(["-v", "error", "-i", file, "-af", `${form},apad,atrim=duration=${total}`, raw]);
  } else {
    const inputs = [];
    let silent = film.end ? total - shots.reduce((n, s) => n + s.length, 0) : 0;
    const chains = shots.map((shot, i) => {
      const clip = shot.sound;
      const last = i === shots.length - 1 && film.end;
      if (!clip || shot.mute) { inputs.push("-f", "lavfi", "-t", String(shot.length), "-i", "anullsrc=r=48000:cl=stereo"); return `[${i}:a]${form}[a${i}]`; }
      // The last shot's sound carries on under the end card for as long as the clip lasts.
      const length = last ? Math.min(shot.length + silent, Math.max(shot.length, shot.soundLeft)) : shot.length;
      if (last) silent -= length - shot.length;
      const source = ["-ss", String(shot.from), "-t", String(length), "-i", clip];
      const { lufs } = loudness(source);
      const gain = Number.isFinite(lufs) && lufs > -50 ? Math.max(-15, Math.min(12, -20 - lufs)) : 0;
      inputs.push(...source);
      return `[${i}:a]${form},volume=${round(gain)}dB,afade=t=in:d=0.02,apad,atrim=duration=${length},afade=t=out:st=${Math.max(0, length - (last ? 0.7 : 0.04))}:d=${last ? 0.7 : 0.04}[a${i}]`;
    });
    ffmpeg(["-v", "error", ...inputs, "-filter_complex", `${chains.join(";")};${shots.map((_, i) => `[a${i}]`).join("")}concat=n=${shots.length}:v=0:a=1,apad,atrim=duration=${total}[out]`, "-map", "[out]", raw]);
    if (silent > 0.5) notes.push(`the last ${round(silent, 1)} s are silent: let the last shot's clip run longer, or add a sound file`);
  }
  const { lufs, peak } = loudness(["-i", raw]);
  if (!Number.isFinite(lufs)) { notes.push("the sound is silent"); return null; }
  const limiting = peak + (LOUDNESS - lufs) - PEAK;
  if (limiting > 6) notes.push(`one peak had to be pressed down ${round(limiting, 1)} dB: listen for pumping, or mute the shot that causes it`);
  const done = join(work, `${film.id}.wav`);
  // Raised to the target, then limited at four times the sample rate so that no peak hides between samples.
  // Limiting takes a little loudness away, so measure and correct.
  for (let pass = 0, gain = LOUDNESS - lufs; pass < 4; pass++) {
    ffmpeg(["-v", "error", "-i", raw, "-af", `volume=${round(gain)}dB,aresample=192000,alimiter=limit=${round(10 ** ((PEAK - 0.5) / 20), 4)}:attack=3:release=80:level=false,aresample=48000`, done]);
    const off = LOUDNESS - loudness(["-i", done]).lufs;
    if (Math.abs(off) < 0.4) break;
    gain += off;
  }
  return done;
}

async function films(batch, only, work) {
  need("ffmpeg"); need("ffprobe");
  const style = look(batch);
  const wanted = selected(batch, "films", only).map(({ item }) => item);
  if (!wanted.length) throw new Problem(only ? `no film "${only}"` : "the batch has no films", 2);
  const sizes = batch.film_sizes.map(parseSize);
  const jobs = wanted.map((film) => {
    let at = 0;
    const shots = list(film.shots).map((shot) => {
      const start = Math.round(at * FPS);
      at += shot.seconds;
      const originals = originalsOf(batch, shot, [...PICTURE_TYPES, ...CLIP_TYPES]);
      if (!originals.length) throw new Problem(`film ${film.id}: none of the originals for the shot at ${round(at - shot.seconds)} s is made yet (${list(shot.originals).join(", ")})`);
      const heard = originals.find((o) => o.kind === "clip" && o.sound);
      return { ...shot, soundLeft: heard ? heard.seconds - (Number(shot.from) || 0) : 0, from: Number(shot.from) || 0, originals, start, frames: Math.round(at * FPS) - start, get length() { return this.frames / FPS; }, sound: heard?.path };
    });
    const filmed = shots.reduce((n, s) => n + s.frames, 0);
    const total = Math.round(film.seconds * FPS);
    const cards = sizes.map((size) => {
      const layouts = shots.map((shot) => filmLayout(size, bestFor(shot.originals, size.ratio)));
      const unit = Math.min(size.w, size.h);
      const found = [];
      const add = (name, html, from, to) => found.push({ name: `${film.id} ${size.name} ${name}`, w: size.w, h: size.h, html, from, to });
      const label = aiTag(batch, size, { x: 0, y: 0, w: size.w, h: size.h * (size.shape === "story" ? 1 : 0.995) });
      if (label) add("label", label, 0, filmed / FPS);
      if (film.hook) add("hook", plate(batch, style, layouts[0].hook, film.hook, { max: unit * 0.078, min: unit * 0.04 }), 0, HOOK_SECONDS);
      for (const [i, shot] of shots.entries()) if (shot.caption)
        add(`caption ${i + 1}`, plate(batch, style, layouts[i].caption, shot.caption, { max: unit * 0.05, min: unit * 0.034, bottom: layouts[i].clip.w === size.w && layouts[i].clip.h === size.h && !layouts[i].caption.top }), Math.max(shot.start / FPS, film.hook ? HOOK_SECONDS : 0), (shot.start + shot.frames) / FPS);
      if (film.end) add("end card", endCard(batch, style, size, film.end), filmed / FPS, total / FPS + 1);
      return found;
    });
    return { film, shots, filmed, total, cards };
  });
  await drawCards(batch, style, jobs.flatMap((j) => j.cards.flat()), work);

  const rows = [];
  for (const { film, shots, filmed, total, cards } of jobs) {
    const soundNotes = [];
    const sound = filmSound(batch, film, shots, total / FPS, work, soundNotes);
    for (const [s, size] of sizes.entries()) {
      const notes = s ? [] : [...soundNotes];
      const used = [];
      const inputs = [];
      const filters = shots.map((shot, i) => {
        const original = bestFor(shot.originals, size.ratio);
        const { clip } = filmLayout(size, original);
        used.push(original.id);
        const kept = Math.min(original.ratio / size.ratio, size.ratio / original.ratio);
        if (!original.marked && kept < 0.5) notes.push(`shot ${i + 1} keeps ${Math.round(kept * 100)}% of its picture`);
        const scale = Math.max(clip.w / original.w, clip.h / original.h);
        if (scale > 1.6) notes.push(`shot ${i + 1} is enlarged ${round(scale, 1)}×`);
        let frame;
        if (original.kind === "clip") {
          inputs.push("-ss", String(shot.from), "-i", original.path);
          frame = `[${i}:v]fps=30000/1001,${original.marked ? `scale=${clip.w}:${clip.h}:flags=lanczos,setsar=1` : cover(clip.w, clip.h, original.focus)},tpad=stop_mode=clone:stop=6`;
        } else {
          inputs.push("-i", original.path);
          const [a, b] = moves[shot.move ?? "in"];
          // Enlarged first, so the slow push moves by fractions of a pixel instead of jumping.
          frame = `[${i}:v]${cover(clip.w * 2, clip.h * 2, original.focus)},zoompan=z='${a}+(${round(b - a, 4)})*on/${shot.frames}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=${shot.frames}:s=${clip.w}x${clip.h}:fps=30000/1001`;
        }
        return `${frame},trim=end_frame=${shot.frames},setpts=PTS-STARTPTS,pad=${size.w}:${size.h}:${clip.x}:${clip.y}:color=${style.panel},scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1[v${i}]`;
      });
      filters.push(`${shots.map((_, i) => `[v${i}]`).join("")}concat=n=${shots.length}:v=1:a=0,fps=30000/1001,tpad=stop_mode=clone:stop=${total - filmed + 6},trim=end_frame=${total},setpts=PTS-STARTPTS[c0]`);
      cards[s].forEach((card, i) => {
        inputs.push("-i", card.png);
        filters.push(`[${shots.length + i}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[o${i}]`, `[c${i}][o${i}]overlay=enable='between(t,${round(card.from, 3)},${round(card.to - 0.01, 3)})'[c${i + 1}]`);
      });
      if (sound) inputs.push("-i", sound);
      const file = `films/${film.id}-${size.name}.mp4`;
      mkdirSync(join(batch.root, "films"), { recursive: true });
      const part = join(work, `${film.id}-${size.name}.mp4`);
      ffmpeg(["-v", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", `[c${cards[s].length}]`, ...(sound ? ["-map", `${shots.length + cards[s].length}:a`, "-c:a", "aac", "-b:a", "192k", "-ac", "2"] : []),
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-r", "30000/1001", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", "-t", String(round(total / FPS, 4)), part]);
      moveFile(part, join(batch.root, file));
      const made = probe(join(batch.root, file));
      if (Math.abs(made.seconds - film.seconds) > 0.1) throw new Problem(`${file} is ${made.seconds} s, not ${film.seconds} s`);
      rows.push({ file, kind: "film", item: film.id, layer: "copy", size: size.name, seconds: film.seconds, originals: [...new Set(used)], notes });
    }
  }
  report(batch, rows);
}

function moveFile(from, to) {
  rmSync(to, { force: true });
  try { renameSync(from, to); } catch { writeFileSync(to, readFileSync(from)); rmSync(from); }
}

// ── report, manifest, overview ──────────────────────────────────────────────

const reportPath = (batch) => join(batch.root, "report.json");
const readReport = (batch) => (existsSync(reportPath(batch)) ? JSON.parse(readFileSync(reportPath(batch), "utf8")) : []);

/** Merges new rows into report.json, so rendering one item again keeps the rest. */
function report(batch, rows) {
  const items = new Set(rows.map((r) => r.item));
  writeFileSync(reportPath(batch), `${JSON.stringify([...readReport(batch).filter((r) => !items.has(r.item)), ...rows], null, 1)}\n`);
  for (const row of rows) console.log(`${row.file}${row.notes.length ? `  ! ${row.notes.join("; ")}` : ""}`);
  console.log(`${rows.length} files. Look at them, then: node ads.mjs sheet`);
}

/** A CSV cell that a spreadsheet won't run as a formula. */
const cell = (value) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

async function sheet(batch, work) {
  need("ffmpeg"); need("ffprobe");
  const items = batch.angles.flatMap((a) => [...list(a.pictures), ...list(a.films)]).map((x) => x.id);
  const rows = readReport(batch).filter((r) => items.includes(r.item) && existsSync(join(batch.root, r.file)));
  if (!rows.length) throw new Problem("nothing is rendered yet: run pictures or films first", 2);
  const style = look(batch);
  const facts = new Map(batch.facts.map((f) => [f.id, f]));
  mkdirSync(join(batch.root, "thumbs"), { recursive: true });
  const csv = [["file", "angle", "item", "kind", "layer", "size", "seconds", "bytes", "status", "facts", "proof", "text", "originals", "models", "cuddler_ids", "prompts", "notes"]];
  const sections = batch.angles.map((angle) => {
    const cited = list(angle.facts).map((id) => facts.get(id)).filter(Boolean);
    const tiles = [...list(angle.pictures), ...list(angle.films)].map((item) => rows.filter((r) => r.item === item.id).map((row) => {
      const file = join(batch.root, row.file);
      const thumb = `thumbs/${basename(row.file).replace(/\.\w+$/, "")}-${row.layer}.jpg`;
      // A film is shown by four moments: the first frame, the hook, the middle and the end card.
      if (row.kind === "film") {
        const at = [0.1, 1.5, row.seconds * 0.55, row.seconds - 0.4];
        ffmpeg(["-v", "error", ...at.flatMap((t) => ["-ss", String(round(t)), "-i", file]), "-filter_complex", `${at.map((_, i) => `[${i}:v]trim=end_frame=1,scale=-2:400,setsar=1[f${i}]`).join(";")};${at.map((_, i) => `[f${i}]`).join("")}hstack=inputs=4[out]`, "-map", "[out]", "-frames:v", "1", "-q:v", "4", "-update", "1", join(batch.root, thumb)]);
      } else ffmpeg(["-v", "error", "-i", file, "-vf", "scale=-2:400", "-frames:v", "1", "-q:v", "4", "-update", "1", join(batch.root, thumb)]);
      const from = row.originals.map((id) => batch.originals.find((o) => o.id === id)).filter(Boolean);
      const text = row.kind === "film" ? [item.hook, ...list(item.shots).map((s) => s.caption), item.end?.title, item.end?.line, item.end?.button] : row.layer === "copy" ? [item.title, item.line] : [];
      csv.push([row.file, angle.id, row.item, row.kind, row.layer, row.size, row.seconds, statSync(file).size, item.status ?? "draft", cited.map((f) => f.text).join(" | "), cited.map((f) => f.proof).join(" | "), text.filter(Boolean).join(" | "),
        row.originals.join(" "), [...new Set(from.map((o) => o.model))].join(" "), from.map((o) => o.cuddler_id).join(" "), from.map((o) => o.prompt).join(" | "), row.notes.join("; ")]);
      return `<figure><a href="${escapeHtml(row.file)}"><img src="${escapeHtml(thumb)}"></a><figcaption>${escapeHtml(row.item)} · ${row.layer} · ${row.size}${row.seconds ? ` · ${row.seconds} s` : ""}${item.status ? ` · ${escapeHtml(item.status)}` : ""}${row.notes.length ? `<br><b>${escapeHtml(row.notes.join("; "))}</b>` : ""}</figcaption></figure>`;
    }));
    const copy = Object.entries(angle.copy ?? {}).map(([field, value]) => `<tr><th>${escapeHtml(field)}</th><td>${list(value).map(escapeHtml).join("<br>")}</td></tr>`).join("");
    return `<section><h2>${escapeHtml(angle.id)}</h2><ul>${cited.map((f) => `<li>${escapeHtml(f.text)} <i>${escapeHtml(f.proof)}${f.until ? `, until ${escapeHtml(f.until)}` : ""}</i></li>`).join("")}</ul><table>${copy}</table>${tiles.map((row) => `<div class="tiles">${row.join("")}</div>`).join("")}</section>`;
  });
  writeFileSync(join(batch.root, "manifest.csv"), `\ufeff${csv.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`);
  const css = `body{font:15px/1.45 system-ui,sans-serif;margin:32px;width:1536px;color:#16181d;background:#fff}h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:34px 0 6px;border-top:1px solid #ddd;padding-top:18px}ul{margin:0 0 8px;padding-left:20px}i{color:#667}table{border-collapse:collapse;margin:0 0 14px}th{text-align:left;font-weight:600;vertical-align:top;padding:2px 18px 2px 0;color:#667}.tiles{display:flex;flex-wrap:wrap;gap:16px;margin:0 0 22px}figure{margin:0}img{height:230px;max-width:1500px;display:block;border:1px solid #ddd}figcaption{font-size:12px;color:#556;margin-top:4px;max-width:420px}b{color:#a33}`;
  const html = `<!doctype html><html lang="${escapeHtml(batch.language)}"><meta charset="utf-8"><title>${escapeHtml(batch.name ?? "Ad batch")}</title><style>${css}</style><body><h1>${escapeHtml(batch.name ?? "Ad batch")}</h1>${rows.length} files, ${batch.angles.length} angles. Drafts until a person has looked at every picture and listened to every film.${sections.join("")}</body></html>`;
  const overview = join(batch.root, "overview.html");
  writeFileSync(overview, html);
  console.log(`manifest.csv (${csv.length - 1} rows)\noverview.html`);
  if (!findBrowser()) throw new Problem("overview.jpg was not made: no Chrome, Chromium or Edge", 3);
  const measured = join(batch.root, ".measure.html");
  const shot = join(work, "overview.png");
  try {
    writeFileSync(measured, html.replace("</body>", "<script>onload=()=>{document.documentElement.dataset.height=document.documentElement.scrollHeight}</script></body>"));
    const dom = await runBrowser(work, ["--virtual-time-budget=15000", "--window-size=1600,800", "--dump-dom", pathToFileURL(measured).href]);
    const height = Math.min(16000, Number(/data-height="(\d+)"/.exec(dom)?.[1]) + 32 || 4000);
    await runBrowser(work, ["--virtual-time-budget=15000", `--window-size=1600,${height}`, `--screenshot=${shot}`, pathToFileURL(overview).href]);
    if (height === 16000) console.log("overview.jpg shows the first part only: the page is longer than a picture can be");
  } finally { rmSync(measured, { force: true }); }
  ffmpeg(["-v", "error", "-i", shot, "-q:v", "3", "-update", "1", join(batch.root, "overview.jpg")]);
  console.log("overview.jpg");
}

// ── command line ────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const flag = args.indexOf("--only");
  const only = flag >= 0 ? args.splice(flag, 2)[1] ?? usage("--only needs an id") : null;
  const [command, dir, ...rest] = args;
  if (!["check", "pictures", "films", "sheet"].includes(command) || rest.length) usage("usage: node ads.mjs check|pictures|films|sheet <batch folder> [--only id]");
  const batch = loadBatch(dir);
  const { errors, warnings } = check(batch);
  if (command === "check" || errors.length) {
    for (const w of warnings) console.log(`warning  ${w}`);
    for (const e of errors) console.log(`ERROR    ${e}`);
    const by = (status) => batch.originals.filter((o) => (o.status ?? "planned") === status);
    console.log(`originals: ${by("made").length} made, ${by("rejected").length} rejected, ${by("planned").length} to make${by("planned").length ? ` (${by("planned").map((o) => o.id).join(", ")})` : ""}`);
    if (errors.length) throw new Problem(`${errors.length} to fix before rendering`);
    console.log("batch.json is fine");
    return;
  }
  const work = mkdtempSync(join(tmpdir(), "product-ads-"));
  try {
    if (command === "pictures") await pictures(batch, only, work);
    else if (command === "films") await films(batch, only, work);
    else await sheet(batch, work);
  } finally { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

main().catch((error) => {
  console.error(error instanceof Problem ? error.message : error.stack);
  process.exitCode = error instanceof Problem ? error.code : 4;
});
