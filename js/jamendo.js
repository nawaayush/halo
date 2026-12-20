// Jamendo client ID. Override with your own key before this module loads:
//   window.JAMENDO_CLIENT_ID = "your_client_id";
const CLIENT_ID = (typeof window !== "undefined" && window.JAMENDO_CLIENT_ID) || "f54e3b68";
const API = "https://api.jamendo.com/v3.0/tracks/";

function mapTrack(row) {
  return {
    id: `jam-${row.id}`,
    title: row.name || "Untitled",
    artist: row.artist_name || "Unknown artist",
    album: row.album_name || "Jamendo",
    section: "Jamendo",
    src: row.audio,
    dur: Number(row.duration) || 0,
    image: row.image || row.album_image || "",
    page: row.shareurl || "",
    lines: [],
  };
}

export async function fetchTracks(params) {
  const url = new URL(API);
  url.searchParams.set("client_id", CLIENT_ID);
  url.searchParams.set("format", "json");
  url.searchParams.set("audioformat", "mp32");
  url.searchParams.set("imagesize", "300");
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== "") url.searchParams.set(key, value);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Jamendo ${res.status}`);
  const data = await res.json();
  if (data.headers?.status !== "success") {
    throw new Error(data.headers?.error_message || "Jamendo error");
  }
  return (data.results || []).filter((row) => row.audio).map(mapTrack);
}

export function browseTracks() {
  return fetchTracks({
    order: "popularity_week",
    groupby: "artist_id",
    limit: "18",
  });
}

export function searchTracks(query) {
  return fetchTracks({
    namesearch: query,
    limit: "24",
  });
}
