// iTunes Search API client — no key required.
// The search endpoint doesn't send CORS headers, so we use JSONP
// (officially supported via the `callback` param). Audio is ~30s
// AAC previews served from Apple's CDN.

const API = "https://itunes.apple.com/search";

let cbSeq = 0;
function jsonp(url, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const name = `__halo_cb_${Date.now().toString(36)}_${cbSeq++}`;
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("iTunes request timed out"));
    }, timeout);
    function cleanup() {
      clearTimeout(timer);
      delete window[name];
      script.remove();
    }
    window[name] = (data) => {
      cleanup();
      resolve(data);
    };
    script.src = `${url}${url.includes("?") ? "&" : "?"}callback=${name}`;
    script.onerror = () => {
      cleanup();
      reject(new Error("iTunes request failed"));
    };
    document.head.appendChild(script);
  });
}

function mapTrack(row) {
  if (!row.previewUrl) return null;
  return {
    id: `it-${row.trackId}`,
    title: row.trackName || "Untitled",
    artist: row.artistName || "Unknown artist",
    album: row.collectionName || "",
    section: "iTunes",
    src: row.previewUrl,
    dur: row.trackTimeMillis ? Math.round(row.trackTimeMillis / 1000) : 0,
    image: (row.artworkUrl100 || "").replace("100x100", "600x600"),
    page: row.trackViewUrl || "",
    lines: [],
    preview: true,
  };
}

export async function fetchTracks(params) {
  const query = new URLSearchParams({
    media: "music",
    entity: "song",
    ...params,
  });
  const data = await jsonp(`${API}?${query}`);
  if (!data || !Array.isArray(data.results)) {
    throw new Error("iTunes returned nothing usable");
  }
  return data.results.map(mapTrack).filter(Boolean);
}

export async function browseTracks() {
  // A few curated chart probes, interleaved into one grid.
  const terms = ["pop hits", "hip hop", "indie rock", "chill electronic"];
  const settled = await Promise.allSettled(
    terms.map((term, i) => fetchTracks({ term, limit: "6" }))
  );
  const lists = settled
    .filter((s) => s.status === "fulfilled")
    .map((s) => s.value);
  if (!lists.length) throw new Error("iTunes unreachable");
  const out = [];
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    for (const list of lists) {
      const t = list[i];
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
  }
  return out;
}

export function searchTracks(query) {
  return fetchTracks({ term: query, limit: "24" });
}
