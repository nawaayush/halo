import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mediaDir = path.join(root, "media");
const catalogPath = path.join(root, "js", "catalog.js");

const PALETTES = [
  ["#241610", "#c46a45", "#f3d2b8"],
  ["#10181c", "#1f6f78", "#d5efe8"],
  ["#1a1218", "#7a3e62", "#f0c9d8"],
  ["#14160f", "#5d6b32", "#e6e8c8"],
  ["#1c160e", "#a67c3d", "#f3e2c0"],
  ["#10141a", "#3d5a80", "#d6e2f0"],
  ["#1a1010", "#8c3a3a", "#f0d0c8"],
  ["#161310", "#6e5a4a", "#efe6da"],
  ["#12161a", "#3e6b5a", "#d7eee4"],
  ["#1a140f", "#9a6238", "#f0dcc4"],
];

const SECTION_META = {
  "Christmas and New Year": {
    id: "midwinter",
    title: "Midwinter",
    kicker: "Long night",
    blurb: "Carols kept close. Real instruments, words arriving in time.",
  },
  "Birthdays and toasts": {
    id: "toasts",
    title: "Toasts",
    kicker: "Raise a glass",
    blurb: "Short songs for a loud table.",
  },
  "Sung together": {
    id: "fireside",
    title: "Fireside",
    kicker: "By heart",
    blurb: "The ones a room can sing without a book.",
  },
  "Russian songs": {
    id: "farther",
    title: "Farther",
    kicker: "Across",
    blurb: "Melodies that travelled further than their words.",
  },
};

function parseKfn(buf) {
  let o = 4;
  while (o + 9 <= buf.length) {
    const name = buf.toString("latin1", o, o + 4);
    const type = buf[o + 4];
    if (type === 1) {
      o += 9;
      if (name === "ENDH") break;
    } else if (type === 2) {
      const len = buf.readUInt32LE(o + 5);
      o += 9 + len;
    } else {
      throw new Error(`Bad KFN chunk ${name} type ${type} at ${o}`);
    }
  }
  const count = buf.readUInt32LE(o);
  o += 4;
  const files = [];
  for (let i = 0; i < count; i++) {
    const nlen = buf.readUInt32LE(o);
    o += 4;
    const fname = buf.toString("utf8", o, o + nlen);
    o += nlen;
    o += 4;
    const length = buf.readUInt32LE(o);
    o += 4;
    const offset = buf.readUInt32LE(o);
    o += 4;
    o += 8;
    files.push({ fname, length, offset });
  }
  const base = o;
  for (const file of files) {
    const start = base + file.offset;
    const end = start + file.length;
    if (end > buf.length) throw new Error(`Truncated ${file.fname}`);
    file.data = buf.subarray(start, end);
  }
  return files;
}

function pickMelody(files) {
  const mp3s = files.filter((file) => file.fname.toLowerCase().endsWith(".mp3"));
  const full = mp3s.find((file) => !/backing/i.test(file.fname));
  const chosen = full || mp3s[0];
  if (!chosen) throw new Error("No mp3 inside KFN");
  const head = chosen.data[0];
  const id3 = chosen.data.slice(0, 3).toString() === "ID3";
  if (!id3 && head !== 0xff) throw new Error(`Not audio: ${chosen.fname}`);
  return chosen;
}

function mp3Duration(buf) {
  let o = 0;
  if (buf.slice(0, 3).toString() === "ID3" && buf.length > 10) {
    const size =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    o = 10 + size;
  }
  const limit = Math.min(buf.length - 4, o + 8192);
  while (o < limit && !(buf[o] === 0xff && (buf[o + 1] & 0xe0) === 0xe0)) o += 1;
  if (o >= limit) return null;
  const bitrateTable = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const b2 = buf[o + 2];
  const version = (buf[o + 1] >> 3) & 3;
  const bitrate = bitrateTable[(b2 >> 4) & 0xf] * 1000;
  if (!bitrate || version === 1) return null;
  return Math.round(((buf.length - o) * 8) / bitrate);
}

function parseLrc(text) {
  let title = "";
  let artist = "";
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const ti = raw.match(/^\[ti:(.*)\]/i);
    const ar = raw.match(/^\[ar:(.*)\]/i);
    if (ti) title = ti[1].trim();
    if (ar) artist = ar[1].trim();
    const tags = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!tags.length) continue;
    const lyric = raw.replace(/\[[^\]]+\]/g, "").trim();
    if (!lyric) continue;
    for (const tag of tags) {
      lines.push({ t: Number(tag[1]) * 60 + Number(tag[2]), text: lyric });
    }
  }
  lines.sort((a, b) => a.t - b.t);
  return { title, artist, lines };
}

async function getBuffer(url) {
  let last = "no response";
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    last = `${res.status} ${url}`;
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
  }
  throw new Error(last);
}

async function getText(url) {
  const buf = await getBuffer(url);
  return buf.toString("utf8");
}

function sectionMeta(name) {
  if (SECTION_META[name]) return SECTION_META[name];
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "songs";
  return { id, title: name, kicker: "Collection", blurb: name };
}

async function catalogFromPage() {
  const html = await getText("https://rocketkaraoke.com/songs/");
  const parts = html.split(/<h2[^>]*>/).slice(1);
  const sections = [];
  for (const part of parts) {
    const name = (part.match(/^([^<]+)/)?.[1] || "").trim();
    if (!name || /the player/i.test(name)) continue;
    const slugs = [...part.matchAll(/updates\.rocketkaraoke\.com\/songs\/([a-z0-9-]+)\/\1\.mp3/g)].map((match) => match[1]);
    const unique = [...new Set(slugs)];
    if (!unique.length) continue;
    sections.push({ name, slugs: unique });
  }
  if (!sections.length) throw new Error("No songs found on the catalog page");
  return sections;
}

function writeCatalog(tracks, playlists) {
  const body =
    `export const tracks = ${JSON.stringify(tracks, null, 2)};\n\n` +
    `export const playlists = ${JSON.stringify(playlists, null, 2)};\n`;
  fs.mkdirSync(path.dirname(catalogPath), { recursive: true });
  fs.writeFileSync(catalogPath, body);
}

async function main() {
  fs.mkdirSync(mediaDir, { recursive: true });
  const probe = path.join(mediaDir, "_probe.kfn");
  if (fs.existsSync(probe)) {
    const files = parseKfn(fs.readFileSync(probe));
    const melody = pickMelody(files);
    if (!melody.data.slice(0, 3).equals(Buffer.from("ID3"))) {
      throw new Error("Probe extract did not start with ID3");
    }
    console.log(`probe ok ${melody.fname} ${melody.data.length}`);
  }

  const sections = await catalogFromPage();
  const jobs = [];
  for (const section of sections) {
    for (const slug of section.slugs) jobs.push({ slug, section: section.name });
  }
  console.log(`songs ${jobs.length}`);

  const built = [];
  let palette = 0;
  const queue = jobs.slice();
  async function worker() {
    while (queue.length) {
      const job = queue.shift();
      const dest = path.join(mediaDir, `${job.slug}.mp3`);
      try {
        let audio;
        if (fs.existsSync(dest) && fs.statSync(dest).size > 20000) {
          audio = fs.readFileSync(dest);
        } else {
          const kfn = await getBuffer(`https://updates.rocketkaraoke.com/songs/${job.slug}/${job.slug}.kfn`);
          audio = Buffer.from(pickMelody(parseKfn(kfn)).data);
          fs.writeFileSync(dest, audio);
        }
        const lrc = parseLrc(await getText(`https://updates.rocketkaraoke.com/songs/${job.slug}/${job.slug}.lrc`));
        const track = {
          id: job.slug,
          title: lrc.title || job.slug,
          artist: lrc.artist || "Traditional",
          album: sectionMeta(job.section).title,
          section: job.section,
          src: `media/${job.slug}.mp3`,
          dur: mp3Duration(audio) || 0,
          palette: PALETTES[palette % PALETTES.length],
          lines: lrc.lines,
        };
        palette += 1;
        built.push(track);
        console.log(`ok ${job.slug} ${track.dur}s ${track.lines.length} lines`);
      } catch (error) {
        console.error(`fail ${job.slug}: ${error.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: 4 }, () => worker()));

  const order = new Map(jobs.map((job, index) => [job.slug, index]));
  built.sort((a, b) => order.get(a.id) - order.get(b.id));

  const playlists = [];
  for (const section of sections) {
    const meta = sectionMeta(section.name);
    const ids = built.filter((track) => track.section === section.name).map((track) => track.id);
    if (!ids.length) continue;
    playlists.push({ ...meta, ids });
  }

  if (!built.length) throw new Error("No tracks downloaded");
  writeCatalog(built, playlists);

  for (const junk of ["_probe.kfn", "_probe.zip", "a-full.mp3", "a-back.mp3", "_url.mp3"]) {
    const file = path.join(mediaDir, junk);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  console.log(`catalog ${built.length} tracks, ${playlists.length} playlists`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
