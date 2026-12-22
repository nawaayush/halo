import { tracks, playlists } from "./catalog.js";
import { browseTracks, searchTracks } from "./jamendo.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const el = {
  side: $("#side"),
  view: $("#view"),
  stage: $("#stage"),
  stageCover: $("#stage-cover"),
  stageKicker: $("#stage-kicker"),
  stageTitle: $("#stage-title"),
  stageArtist: $("#stage-artist"),
  lyrics: $("#lyrics"),
  queue: $("#queue"),
  queueList: $("#queue-list"),
  dockCover: $("#dock-cover"),
  dockTitle: $("#dock-title"),
  dockArtist: $("#dock-artist"),
  play: $("#play"),
  prev: $("#prev"),
  next: $("#next"),
  shuffle: $("#shuffle"),
  repeat: $("#repeat"),
  seek: $("#seek"),
  seekFill: $("#seek-fill"),
  cur: $("#cur"),
  dur: $("#dur"),
  vol: $("#vol"),
  mute: $("#mute"),
  like: $("#like"),
  lyricsBtn: $("#lyrics-btn"),
  queueBtn: $("#queue-btn"),
  openStage: $("#open-stage"),
  toast: $("#toast"),
  viz: $("#viz"),
  wash: $("#wash"),
  rate: $("#rate"),
};

const known = new Map(tracks.map((t) => [t.id, t]));

const state = {
  list: tracks,
  index: 0,
  playing: false,
  shuffle: false,
  repeat: "off", // off | all | one
  queue: [...tracks],
  queuePos: 0,
  liked: new Set(),
  view: "library",
  filter: "",
  browse: [],
  results: null,
  searching: false,
  searchError: "",
  browseError: "",
};

let audio = new Audio();
audio.preload = "auto";
audio.volume = 0.9;

/* ---------- helpers ---------- */
function fmt(s) {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}
function remember(list) {
  for (const t of list) known.set(t.id, t);
  return list;
}
function restoreLikes() {
  try {
    const saved = JSON.parse(localStorage.getItem("halo-liked") || "[]");
    if (!Array.isArray(saved)) return;
    for (const t of saved) {
      if (!t || !t.id || !t.src) continue;
      known.set(t.id, { lines: [], ...t });
      state.liked.add(t.id);
    }
  } catch { /* ignore broken storage */ }
}
function persistLikes() {
  const saved = [...state.liked].map((id) => known.get(id)).filter(Boolean);
  localStorage.setItem("halo-liked", JSON.stringify(saved));
}
function paletteOf(track) { return track.palette || ["#241610", "#c46a45", "#f3d2b8"]; }
function applyWash(track) {
  const p = paletteOf(track);
  el.wash.style.setProperty("--wash-1", p[1]);
  el.wash.style.setProperty("--wash-2", p[2]);
}
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  el.toast.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.toast.classList.remove("show");
    setTimeout(() => { el.toast.hidden = true; }, 220);
  }, 2200);
}

/* ---------- playlist persistence ---------- */
function persistPlaylists() {
  localStorage.setItem("halo-playlists", JSON.stringify(playlists));
}
function restorePlaylists() {
  try {
    const raw = localStorage.getItem("halo-playlists");
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return;
    for (const s of saved) {
      const existing = playlists.find((p) => p.id === s.id);
      if (existing) {
        existing.title = s.title;
        existing.kicker = s.kicker;
        existing.blurb = s.blurb;
        existing.ids = s.ids || existing.ids;
      } else {
        playlists.push(s);
      }
    }
  } catch { /* ignore broken storage */ }
}

/* ---------- side nav ---------- */
function renderSide() {
  const total = tracks.reduce((a, t) => a + t.lines.length, 0);
  const jam = state.browse.length;
  el.side.innerHTML = `
    <div class="brand">
      <div class="mark">
        <svg viewBox="0 0 24 24" fill="none" stroke="#14100d" stroke-width="2" stroke-linecap="round">
          <circle cx="12" cy="12" r="7"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>
        </svg>
      </div>
      <div>
        <div class="name">halo - we up!</div>
        <div class="sub">slow songs, close words</div>
      </div>
    </div>
    <nav class="nav" id="nav">
      <button data-view="library" class="${state.view === "library" ? "active" : ""}">
        <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
        Library
      </button>
      <button data-view="liked" class="${state.view === "liked" ? "active" : ""}">
        <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.35-7-9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7 3.5C19 15.65 12 20 12 20z"/></svg>
        Liked
      </button>
      <button data-view="queue" class="${state.view === "queue" ? "active" : ""}">
        <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h10"/></svg>
        Queue
      </button>
      <button data-view="playlists" class="${state.view === "playlists" ? "active" : ""}">
        <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="3" width="20" height="18" rx="2" transform="rotate(90 12 12)"/><line x1="16" y1="6" x2="16" y2="6.01"/><line x1="16" y1="12" x2="16" y2="12.01"/><line x1="16" y1="18" x2="16" y2="18.01"/></svg>
        Playlists
      </button>
    </nav>
    <div class="side-actions">
      <button id="pl-new" class="text-btn" title="New playlist">New playlist</button>
      <button id="pl-edit" class="text-btn" title="Edit playlists" ${!playlists.length ? "disabled" : ""}>Edit playlists</button>
    </div>
    <div class="side-foot">${jam ? `${jam} from Jamendo · ` : ""}${tracks.length} on device · ${total} lines</div>
  `;
  $$("#nav button").forEach((b) =>
    b.addEventListener("click", () => {
      state.view = b.dataset.view;
      renderSide();
      renderView();
    })
  );
  $("#pl-new")?.addEventListener("click", () => openPlaylistEditor());
  $("#pl-edit")?.addEventListener("click", () => openPlaylistEditor());
}

/* ---------- playlist editor dialog ---------- */
function openPlaylistEditor(editId = null) {
  const dialog = document.createElement("dialog");
  dialog.className = "pl-editor";
  const existing = editId ? playlists.find((p) => p.id === editId) : null;
  dialog.innerHTML = `
    <div class="pl-editor-inner">
      <div class="pl-editor-head">
        <h2>${editId ? "Edit playlist" : "New playlist"}</h2>
        <button class="pl-close" aria-label="Close">✕</button>
      </div>
      <div class="pl-editor-body">
        <div class="pl-form">
          <label class="type-label">Name</label>
          <input id="pl-name" type="text" value="${existing ? esc(existing.title) : ""}" placeholder="Playlist name">
        </div>
        <div class="pl-form">
          <label class="type-label">Kicker</label>
          <input id="pl-kicker" type="text" value="${existing ? esc(existing.kicker) : ""}" placeholder="Short tagline">
        </div>
        <div class="pl-form">
          <label class="type-label">Description</label>
          <textarea id="pl-blurb" rows="3" placeholder="What is this playlist about?">${existing ? esc(existing.blurb) : ""}</textarea>
        </div>
        <div class="pl-list-head">
          <span class="type-label">Tracks in playlist</span>
          <button id="pl-add-track" class="text-btn pl-add-track">Add track</button>
        </div>
        <div id="pl-list" class="pl-list"></div>
      </div>
      <div class="pl-editor-foot">
        ${editId ? `<button id="pl-delete" class="text-btn pl-delete">Delete playlist</button>` : ""}
        <button id="pl-cancel" class="text-btn">Cancel</button>
        <button id="pl-save" class="text-btn pl-save">Save</button>
      </div>
    </div>
  `;

  const nameInput = dialog.querySelector("#pl-name");
  const kickerInput = dialog.querySelector("#pl-kicker");
  const blurbInput = dialog.querySelector("#pl-blurb");
  const listEl = dialog.querySelector("#pl-list");
  const addTrackBtn = dialog.querySelector("#pl-add-track");
  const saveBtn = dialog.querySelector("#pl-save");
  const cancelBtn = dialog.querySelector("#pl-cancel");
  const closeBtn = dialog.querySelector(".pl-close");
  const deleteBtn = dialog.querySelector("#pl-delete");

  let ids = existing ? [...existing.ids] : [];

  function renderTrackList() {
    listEl.innerHTML = ids.map((id, i) => {
      const t = known.get(id);
      if (!t) return `<div class="pl-item missing"><span>Unknown track (${esc(id)})</span><button class="pl-remove" data-i="${i}">✕</button></div>`;
      const p = paletteOf(t);
      return `
        <div class="pl-item" style="--c1:${esc(p[0])};--c2:${esc(p[1])}">
          <div class="pl-cover" style="background:linear-gradient(140deg,var(--c1),var(--c2))"></div>
          <div class="pl-meta">
            <div class="pl-title">${esc(t.title)}</div>
            <div class="pl-artist">${esc(t.artist)}</div>
          </div>
          <button class="pl-remove" data-i="${i}" aria-label="Remove ${esc(t.title)}">✕</button>
        </div>`;
    }).join("");
    $$(".pl-remove", listEl).forEach((b) => {
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        ids.splice(Number(b.dataset.i), 1);
        renderTrackList();
      });
    });
  }
  renderTrackList();

  let addDialog = null;
  addTrackBtn.addEventListener("click", () => {
    if (addDialog) return;
    addDialog = document.createElement("dialog");
    addDialog.className = "pl-add-dialog";
    const available = tracks.filter((t) => !ids.includes(t.id));
    addDialog.innerHTML = `
      <div class="pl-editor-inner pl-narrow">
        <div class="pl-editor-head">
          <h2>Add track</h2>
          <button class="pl-close" aria-label="Close">✕</button>
        </div>
        <div class="pl-editor-body" style="padding:0">
          <div style="padding:16px;">
            <label class="type-label" style="display:block;margin-bottom:8px">Choose from library</label>
            <div class="pl-available" style="display:flex;flex-direction:column;gap:8px;max-height:300px;overflow:auto">
              ${available.map((t) => {
                const p = paletteOf(t);
                return `<button class="pl-available-item" data-id="${esc(t.id)}" style="display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--color-border-base);border-radius:8px;background:none;color:inherit;cursor:pointer;text-align:left">
                  <div style="width:36px;height:36px;border-radius:6px;flex:0 0 auto;background:linear-gradient(140deg,${esc(p[0])},${esc(p[1])})"></div>
                  <span>${esc(t.title)}</span>
                </button>`;
              }).join("") || `<p style="color:var(--color-text-secondary);font-size:12px;padding:8px 10px">No available tracks.</p>`}
            </div>
          </div>
        </div>
        <div class="pl-editor-foot" style="border-top:none;padding:10px 16px;justify-content:flex-end">
          <button class="pl-close text-btn">Close</button>
        </div>
      </div>
    `;
    document.body.appendChild(addDialog);
    addDialog.showModal();
    const addClose = addDialog.querySelector(".pl-close");
    const closeAdd = () => { addDialog.close(); document.body.removeChild(addDialog); addDialog = null; };
    addClose.addEventListener("click", closeAdd);
    addDialog.addEventListener("click", (e) => { if (e.target === addDialog) closeAdd(); });
    $$(".pl-available-item", addDialog).forEach((b) => {
      b.addEventListener("click", () => {
        ids.push(b.dataset.id);
        renderTrackList();
        closeAdd();
      });
    });
  });

  saveBtn.addEventListener("click", () => {
    const name = nameInput.value.trim();
    if (!name) { nameInput.focus(); return; }
    const id = editId || `pl-${Date.now()}`;
    const entry = { id, title: name, kicker: kickerInput.value.trim(), blurb: blurbInput.value.trim(), ids };
    if (editId) {
      const i = playlists.findIndex((p) => p.id === editId);
      if (i >= 0) playlists[i] = entry;
    } else {
      playlists.push(entry);
    }
    persistPlaylists();
    renderSide();
    renderView();
    dialog.close();
    document.body.removeChild(dialog);
    toast("Playlist saved");
  });

  cancelBtn.addEventListener("click", () => {
    dialog.close();
    document.body.removeChild(dialog);
  });
  closeBtn.addEventListener("click", () => {
    dialog.close();
    document.body.removeChild(dialog);
  });
  deleteBtn?.addEventListener("click", () => {
    const idx = playlists.findIndex((p) => p.id === editId);
    if (idx >= 0) playlists.splice(idx, 1);
    persistPlaylists();
    renderSide();
    renderView();
    dialog.close();
    document.body.removeChild(dialog);
    toast("Playlist deleted");
  });

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) { dialog.close(); document.body.removeChild(dialog); }
  });

  document.body.appendChild(dialog);
  dialog.showModal();
}

/* ---------- library / view ---------- */
function cardHTML(track) {
  const p = paletteOf(track);
  const playing = state.list[state.index]?.id === track.id && state.playing;
  const cover = track.image
    ? `<img src="${esc(track.image)}" alt="">`
    : `<span class="glyph">✦</span>`;
  return `
    <div class="card ${playing ? "playing" : ""}" data-id="${esc(track.id)}" style="--c1:${p[0]};--c2:${p[1]}">
      <div class="cover">${cover}</div>
      <button class="play-on-hover" aria-label="Play ${esc(track.title)}">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      </button>
      <div class="meta">
        <p class="title">${esc(track.title)}</p>
        <p class="artist">${esc(track.artist)}</p>
      </div>
    </div>`;
}

function sectionHTML(section, list) {
  return `
    <section class="section">
      <div class="section-head">
        <div>
          <h2>${esc(section.title)}</h2>
          <p class="blurb" style="margin:4px 0 0">${esc(section.blurb || "")}</p>
        </div>
        <span class="kicker" style="margin-left:auto">${esc(section.kicker || "")}</span>
      </div>
      <div class="grid" data-group="${esc(section.id)}">${list.map(cardHTML).join("")}</div>
    </section>`;
}

function renderView() {
  const v = state.view;
  if (v === "playlists") {
    const withTracks = playlists.filter((p) => p.ids.map((id) => known.get(id)).filter(Boolean).length > 0);
    el.view.innerHTML = `
      <div class="view-head">
        <div>
          <p class="kicker" style="color:var(--accent);font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 6px">Your collections</p>
          <h1>Playlists</h1>
          <p>Create and edit your own playlists from the side panel.</p>
        </div>
      </div>
      ${withTracks.length ? `<div class="grid" data-group="playlists">${withTracks.map((p) => {
        const list = p.ids.map((id) => known.get(id)).filter(Boolean);
        const first = list[0];
        return cardHTML({ ...first, id: p.id, title: p.title, artist: `${first?.artist || ""} · ${list.length} track${list.length !== 1 ? "s" : ""}`, image: first?.image, palette: first?.palette });
      }).join("")}</div>` : `<p style="color:var(--muted)">No playlists yet. Create one from the side panel.</p>`}
    `;
    $$("[data-id^='pl-']").forEach((card) => {
      const id = card.dataset.id;
      card.addEventListener("click", () => {
        const p = playlists.find((x) => x.id === id);
        if (!p) return;
        const list = p.ids.map((i) => known.get(i)).filter(Boolean);
        state.list = list;
        state.index = 0;
        loadTrack(0, true);
        state.view = "library";
        renderSide();
        renderView();
      });
    });
    return;
  }
  if (v === "liked") {
    const liked = [...state.liked].map((id) => known.get(id)).filter(Boolean);
    el.view.innerHTML = `
      <div class="view-head">
        <div>
          <p class="kicker" style="color:var(--accent);font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 6px">Your picks</p>
          <h1>Liked</h1>
        </div>
      </div>
      ${liked.length ? `<div class="grid" data-group="liked">${liked.map(cardHTML).join("")}</div>` : `<p style="color:var(--muted)">Nothing liked yet. Tap the heart in the dock.</p>`}
    `;
    bindCards();
    return;
  }
  if (v === "queue") {
    el.view.innerHTML = `
      <div class="view-head">
        <div>
          <p class="kicker" style="color:var(--accent);font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 6px">Up next</p>
          <h1>Queue</h1>
        </div>
      </div>
      <div class="grid" data-group="queue">${state.queue.map(cardHTML).join("")}</div>
    `;
    bindCards();
    return;
  }
  const q = state.filter.trim();
  if (q) {
    const results = state.results || [];
    const status = state.searching
      ? "Searching Jamendo…"
      : state.searchError || `${results.length} result${results.length === 1 ? "" : "s"}`;
    el.view.innerHTML = `
      <div class="view-head">
        <div>
          <p class="kicker" style="color:var(--accent);font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 6px">Search</p>
          <h1>Results</h1>
          <p>${esc(status)}</p>
        </div>
      </div>
      ${!state.searching && results.length ? sectionHTML({ id: "search", title: "Jamendo", kicker: status, blurb: "Independent tracks. Streamed from Jamendo." }, results) : ""}
    `;
    bindCards();
    return;
  }
  const sections = [];
  for (const p of playlists) {
    const list = p.ids.map((id) => known.get(id)).filter(Boolean);
    if (list.length) sections.push({ meta: p, list });
  }
  const tagged = new Set(playlists.flatMap((p) => p.ids));
  const rest = tracks.filter((t) => !tagged.has(t.id));
  if (rest.length) sections.push({ meta: { id: "others", title: "More", kicker: "Everything else", blurb: "" }, list: rest });
  const jamendo = state.browse.length
    ? sectionHTML({
        id: "jamendo",
        title: "Jamendo",
        kicker: `${state.browse.length} tracks`,
        blurb: "Full tracks, streamed from Jamendo. Search above for more.",
      }, state.browse)
    : `<section class="section"><p class="blurb">${esc(state.browseError || "Loading Jamendo…")}</p></section>`;
  el.view.innerHTML = `
    <div class="view-head">
      <div>
        <p class="kicker" style="color:var(--accent);font-size:11px;letter-spacing:.18em;text-transform:uppercase;margin:0 0 6px">Library</p>
        <h1>${state.browse.length ? "Jamendo" : "Slow songs"}</h1>
        <p>${state.browse.length ? "Click a cover to play. The search box looks up the whole Jamendo catalog." : "Loading the Jamendo catalog…"}</p>
      </div>
    </div>
    ${jamendo}
    ${sections.map((s) => sectionHTML(s.meta, s.list)).join("")}
  `;
  bindCards();
}

function listFor(group) {
  if (group === "search") return state.results || [];
  if (group === "jamendo") return state.browse;
  if (group === "liked") return [...state.liked].map((id) => known.get(id)).filter(Boolean);
  if (group === "queue") return state.queue;
  const section = playlists.find((p) => p.id === group);
  if (section) return section.ids.map((id) => known.get(id)).filter(Boolean);
  if (group === "others") {
    const tagged = new Set(playlists.flatMap((p) => p.ids));
    return tracks.filter((t) => !tagged.has(t.id));
  }
  return state.list;
}

function bindCards() {
  $$(".card").forEach((c) => {
    const play = (e) => {
      e?.stopPropagation();
      const track = known.get(c.dataset.id);
      const group = c.closest("[data-group]")?.dataset.group;
      if (track) playTrack(track, listFor(group));
    };
    c.addEventListener("click", (e) => {
      if (e.target.closest(".play-on-hover")) return;
      play(e);
    });
    const btn = c.querySelector(".play-on-hover");
    if (btn) btn.addEventListener("click", play);
  });
}

/* ---------- playback ---------- */
function paintArt(node, track) {
  const p = paletteOf(track);
  node.style.setProperty("--c1", p[0]);
  node.style.setProperty("--c2", p[1]);
  if (track.image) {
    node.style.backgroundImage = `url("${track.image.replace(/"/g, "")}")`;
    node.classList.add("has-image");
  } else {
    node.style.backgroundImage = "";
    node.classList.remove("has-image");
  }
}

function playTrack(track, list) {
  const same = state.list[state.index]?.id === track.id && audio.src;
  state.list = list.length ? list : [track];
  state.queue = state.list.slice();
  const i = state.list.findIndex((t) => t.id === track.id);
  if (i < 0) return;
  if (same) {
    state.index = i;
    togglePlay();
    renderView();
    return;
  }
  loadTrack(i);
}

function loadTrack(i, autoplay = true) {
  const t = state.list[i];
  if (!t) return;
  state.index = i;
  state.queuePos = i;
  audio.src = t.src;
  audio.playbackRate = 1;
  el.dockTitle.textContent = t.title;
  el.dockArtist.textContent = t.artist;
  paintArt(el.dockCover, t);

  applyWash(t);
  el.stageKicker.textContent = t.album || "";
  el.stageTitle.textContent = t.title;
  el.stageArtist.textContent = t.artist;
  paintArt(el.stageCover, t);
  el.like.classList.toggle("on", state.liked.has(t.id));
  renderLyrics(t);
  renderView();
  if (autoplay) {
    audio.play().catch(() => {
      state.playing = false;
      updatePlayBtn();
    });
  }
  state.playing = true;
  updatePlayBtn();
  el.seekFill.style.width = "0%";
  el.cur.textContent = "0:00";
  el.dur.textContent = fmt(t.dur);
}

function playIndex(i) {
  if (i === state.index && audio.src) {
    togglePlay();
    return;
  }
  loadTrack(i);
}

function togglePlay() {
  if (!audio.src) {
    loadTrack(0);
    return;
  }
  if (audio.paused) {
    audio.play().catch(() => {});
    state.playing = true;
  } else {
    audio.pause();
    state.playing = false;
  }
  updatePlayBtn();
}

function updatePlayBtn() {
  const playing = state.playing && !audio.paused;
  el.play.innerHTML = playing
    ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>'
    : '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  el.play.setAttribute("aria-label", playing ? "Pause" : "Play");
}

function nextTrack() {
  if (state.shuffle) {
    let i = state.index;
    while (i === state.index && state.list.length > 1) i = Math.floor(Math.random() * state.list.length);
    loadTrack(i);
  } else if (state.index < state.list.length - 1) loadTrack(state.index + 1);
  else if (state.repeat === "all") loadTrack(0);
  else loadTrack(0);
}

function prevTrack() {
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  loadTrack(Math.max(0, state.index - 1));
}

/* ---------- lyrics ---------- */
let lyricEls = [];
function renderLyrics(track) {
  if (!el.lyrics) return;
  el.lyrics.innerHTML = "";
  if (!track.lines?.length) {
    el.lyrics.innerHTML = `<p class="faint">No synced lyrics for this track. It is streaming from ${esc(track.page ? "Jamendo" : "the library")}.</p>`;
    lyricEls = [];
    return;
  }
  lyricEls = (track.lines || []).map((l, i) => {
    const d = document.createElement("div");
    d.className = "lyric-line";
    d.textContent = l.text;
    el.lyrics.appendChild(d);
    return d;
  });
}

function updateLyrics(t) {
  if (!el.lyrics) return;
  const lines = state.list[state.index]?.lines || [];
  if (!lines.length) return;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (t.currentTime >= lines[i].t) active = i;
    else break;
  }
  lyricEls.forEach((elNode, i) => {
    elNode.classList.toggle("active", i === active);
    elNode.classList.toggle("past", i < active);
    elNode.classList.toggle("upcoming", i > active);
  });
  if (active >= 0 && lyricEls[active]) {
    const target = lyricEls[active];
    const top = target.offsetTop - el.lyrics.clientHeight / 2 + target.offsetHeight / 2;
    el.lyrics.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }
}

/* ---------- canvas visualizer ---------- */
let vizCtx, vizAnim, vizData = [];
function setupViz() {
  vizCtx = el.viz.getContext("2d");
}
function drawViz() {
  if (!vizCtx) return;
  const c = el.viz;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== c.clientWidth * dpr || c.height !== c.clientHeight * dpr) {
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
  }
  vizCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  vizCtx.clearRect(0, 0, c.clientWidth, c.clientHeight);
  const w = c.clientWidth, h = c.clientHeight;
  const t = performance.now() / 1000;
  const p = paletteOf(state.list[state.index] || tracks[0]);
  vizCtx.fillStyle = "rgba(9,8,7,.35)";
  vizCtx.fillRect(0, 0, w, h);
  const g = vizCtx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) * 0.6);
  g.addColorStop(0, p[1] + "66");
  g.addColorStop(1, "transparent");
  vizCtx.fillStyle = g;
  vizCtx.fillRect(0, 0, w, h);
  const bars = 36;
  for (let i = 0; i < bars; i++) {
    const v = 0.12 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 0.7)) * (state.playing && !audio.paused ? 1 : 0.15);
    const bw = w / bars;
    const bh = Math.max(6, v * h * 0.5);
    const x = i * bw + bw * 0.2;
    const y = h / 2 - bh / 2;
    vizCtx.fillStyle = i % 3 === 0 ? p[1] : p[2];
    vizCtx.globalAlpha = 0.5;
    vizCtx.beginPath();
    vizCtx.roundRect(x, y, bw * 0.6, bh, bw * 0.3);
    vizCtx.fill();
  }
  vizCtx.globalAlpha = 1;
  vizAnim = requestAnimationFrame(drawViz);
}

/* ---------- dock / transport ---------- */
function updateSeekUI() {
  const d = audio.duration || state.list[state.index]?.dur || 0;
  const cur = audio.currentTime || 0;
  el.cur.textContent = fmt(cur);
  el.dur.textContent = fmt(d);
  const pct = d ? (cur / d) * 100 : 0;
  el.seekFill.style.width = pct + "%";
  el.seek.setAttribute("aria-valuenow", Math.floor(cur));
  el.seek.setAttribute("aria-valuemax", Math.floor(d));
  if (!state.seeking) updateLyrics(audio);
}

audio.addEventListener("timeupdate", updateSeekUI);
audio.addEventListener("durationchange", () => {
  el.dur.textContent = fmt(audio.duration || 0);
});
audio.addEventListener("play", () => { state.playing = true; updatePlayBtn(); });
audio.addEventListener("pause", () => { state.playing = false; updatePlayBtn(); });
audio.addEventListener("ended", () => {
  if (state.repeat === "one") {
    audio.currentTime = 0;
    audio.play().catch(() => {});
  } else {
    nextTrack();
  }
});

el.play.addEventListener("click", togglePlay);
el.prev.addEventListener("click", prevTrack);
el.next.addEventListener("click", nextTrack);
el.shuffle.addEventListener("click", () => {
  state.shuffle = !state.shuffle;
  el.shuffle.classList.toggle("on", state.shuffle);
});
el.repeat.addEventListener("click", () => {
  const order = ["off", "all", "one"];
  const i = order.indexOf(state.repeat);
  state.repeat = order[(i + 1) % order.length];
  el.repeat.classList.toggle("on", state.repeat !== "off");
  el.repeat.style.opacity = state.repeat === "one" ? "1" : ".7";
});
el.vol.addEventListener("input", () => {
  audio.volume = parseFloat(el.vol.value);
  el.mute.classList.toggle("on", audio.volume === 0);
});
el.mute.addEventListener("click", () => {
  audio.muted = !audio.muted;
  el.mute.classList.toggle("on", audio.muted);
});
el.like.addEventListener("click", () => {
  const t = state.list[state.index];
  if (!t) return;
  if (state.liked.has(t.id)) state.liked.delete(t.id);
  else state.liked.add(t.id);
  persistLikes();
  el.like.classList.toggle("on", state.liked.has(t.id));
  toast(state.liked.has(t.id) ? "Saved to Liked" : "Removed from Liked");
  if (state.view === "liked") renderView();
});
el.rate.addEventListener("input", () => {
  audio.playbackRate = parseFloat(el.rate.value);
});

/* seek drag */
let seeking = false;
state.seeking = false;
el.seek.addEventListener("pointerdown", (e) => {
  seeking = true;
  state.seeking = true;
  el.seek.setPointerCapture(e.pointerId);
  seekTo(e);
});
el.seek.addEventListener("pointermove", (e) => {
  if (seeking) seekTo(e);
});
el.seek.addEventListener("pointerup", (e) => {
  seeking = false;
  state.seeking = false;
});
function seekTo(e) {
  const r = el.seek.getBoundingClientRect();
  const pct = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  const d = audio.duration || state.list[state.index]?.dur || 0;
  audio.currentTime = pct * d;
  updateSeekUI();
}

/* lyrics/queue panels */
el.lyricsBtn.addEventListener("click", () => { el.stage.hidden = false; });
$("#stage-close")?.addEventListener("click", () => { el.stage.hidden = true; });
el.queueBtn.addEventListener("click", () => {
  el.queue.hidden = !el.queue.hidden;
  renderQueue();
});
$("#queue-close")?.addEventListener("click", () => { el.queue.hidden = true; });
el.openStage.addEventListener("click", () => { el.stage.hidden = false; });
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea")) return;
  if (e.code === "Space") { e.preventDefault(); togglePlay(); }
  else if (e.key === "ArrowRight") audio.currentTime = Math.min((audio.duration || 0) - 0.5, audio.currentTime + 5);
  else if (e.key === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 5);
  else if (e.key.toLowerCase() === "l") el.stage.hidden = !el.stage.hidden;
  else if (e.key === "Escape") { el.stage.hidden = true; el.queue.hidden = true; }
});

function renderQueue() {
  el.queueList.innerHTML = state.queue.map((t, i) => {
    const p = paletteOf(t);
    const image = t.image ? `background-image:url("${t.image.replace(/"/g, "")}")` : "";
    const isCurrent = i === state.index && state.list === state.queue;
    return `<div class="queue-item" data-i="${i}" style="--c1:${p[0]};--c2:${p[1]}" ${isCurrent ? 'aria-current="true"' : ""}>
      <div class="qi-cover ${t.image ? "has-image" : ""}" style="${image}"></div>
      <div>
        <div class="qi-title">${esc(t.title)}</div>
        <div class="qi-artist">${esc(t.artist)}</div>
      </div>
      <button class="qi-remove" aria-label="Remove from queue">✕</button>
    </div>`;
  }).join("");
  $$(".queue-item").forEach((n) => {
    n.addEventListener("click", (e) => {
      if (e.target.closest(".qi-remove")) return;
      const i = Number(n.dataset.i);
      const t = state.queue[i];
      if (t) playTrack(t, state.queue);
      el.queue.hidden = true;
    });
    const rem = n.querySelector(".qi-remove");
    rem.addEventListener("click", (e) => {
      e.stopPropagation();
      const i = Number(n.dataset.i);
      state.queue.splice(i, 1);
      if (state.queue.length === 0) {
        state.queue = state.list.slice();
      } else if (i <= state.index) {
        state.index = Math.max(0, state.index - 1);
      }
      renderQueue();
      renderView();
    });
  });
}

/* search */
let searchGen = 0;
let searchTimer = 0;
async function runSearch(query) {
  const gen = ++searchGen;
  state.searching = true;
  state.searchError = "";
  renderView();
  try {
    const results = remember(await searchTracks(query));
    if (gen !== searchGen) return;
    state.results = results;
  } catch {
    if (gen !== searchGen) return;
    state.results = [];
    state.searchError = "Jamendo search failed. Try again.";
  }
  state.searching = false;
  renderView();
}
$("#search-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const query = state.filter.trim();
  if (query.length >= 2) runSearch(query);
});
$("#q")?.addEventListener("input", (e) => {
  state.filter = e.target.value;
  if (state.view !== "library") {
    state.view = "library";
    renderSide();
  }
  clearTimeout(searchTimer);
  const query = state.filter.trim();
  if (query.length < 2) {
    searchGen++;
    state.results = null;
    state.searching = false;
    state.searchError = "";
    renderView();
    return;
  }
  state.searching = true;
  renderView();
  searchTimer = setTimeout(() => runSearch(query), 350);
});

async function loadBrowse() {
  try {
    state.browse = remember(await browseTracks());
    state.browseError = "";
  } catch {
    state.browse = [];
    state.browseError = "Jamendo didn't load. Search still works if the API comes back.";
  }
  renderSide();
  renderView();
}

/* init */
restoreLikes();
restorePlaylists();
setupViz();
renderSide();
renderView();
loadTrack(0, false);
drawViz();
loadBrowse();
window.addEventListener("resize", () => drawViz());
