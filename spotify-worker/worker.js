// Cloudflare Pages Function: GET /now-playing
// Returns what's playing (or last played), a short Apple/iTunes preview when we can
// find one, and the recent listens list for the listening room.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const NOW_URL =
  "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode";
const RECENT_URL = "https://api.spotify.com/v1/me/player/recently-played?limit=12";
const CACHE_SECONDS = 15;

let token = null;
const itunesCache = new Map();

async function accessToken(env) {
  if (token && token.expires > Date.now() + 30_000) return token.value;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: env.SPOTIFY_REFRESH_TOKEN,
    }),
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
  const data = await res.json();
  token = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return token.value;
}

function describe(item, { isPlaying, progressMs, playedAt }) {
  if (!item) return null;
  const episode = item.type === "episode";
  const images = (episode ? item.images || item.show?.images : item.album?.images) || [];
  const art = (images[1] || images[0] || {}).url || "";
  return {
    isPlaying: !!isPlaying,
    title: item.name,
    artist: episode ? item.show?.name || "" : (item.artists || []).map((a) => a.name).join(", "),
    album: episode ? item.show?.name || "" : item.album?.name || "",
    art,
    url: item.external_urls?.spotify || "",
    progressMs: progressMs || 0,
    durationMs: item.duration_ms || 0,
    playedAt: playedAt || null,
    previewUrl: "",
    appleUrl: "",
  };
}

function norm(s) {
  return (s || "")
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function itunesPreview(title, artist) {
  if (!title) return { previewUrl: "", appleUrl: "" };
  const key = norm(artist) + "|" + norm(title);
  if (itunesCache.has(key)) return itunesCache.get(key);

  // iTunes Search is free and returns a ~30s previewUrl. Cloudflare often cannot
  // reach Apple; the site also fills samples client-side when these come back empty.
  const term = encodeURIComponent([artist, title].filter(Boolean).join(" "));
  const url = `https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=5&country=US`;
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent":
          "Mozilla/5.0 (compatible; iamroger.space/1.0; +https://iamroger.space)",
      },
    });
    if (!res.ok) throw new Error("itunes " + res.status);
    const data = await res.json();
    const wantTitle = norm(title);
    const wantArtist = norm(artist);
    const results = data.results || [];
    let best = results[0] || null;
    for (const r of results) {
      const t = norm(r.trackName);
      const a = norm(r.artistName);
      if (t === wantTitle && (!wantArtist || a.includes(wantArtist) || wantArtist.includes(a))) {
        best = r;
        break;
      }
    }
    const out = {
      previewUrl: best?.previewUrl || "",
      appleUrl: best?.trackViewUrl || "",
    };
    // Only cache hits so empty CF→Apple failures can retry next isolate.
    if (out.previewUrl || out.appleUrl) itunesCache.set(key, out);
    return out;
  } catch {
    return { previewUrl: "", appleUrl: "" };
  }
}

async function withPreview(track) {
  if (!track) return track;
  const sample = await itunesPreview(track.title, track.artist);
  return { ...track, ...sample };
}

async function listeningPayload(env) {
  const auth = { Authorization: `Bearer ${await accessToken(env)}` };
  let current = null;

  const now = await fetch(NOW_URL, { headers: auth });
  if (now.status === 200) {
    const data = await now.json();
    const track = describe(data.item, {
      isPlaying: !!data.is_playing,
      progressMs: data.progress_ms,
    });
    if (track && track.isPlaying) current = track;
  } else if (now.status !== 204) {
    throw new Error(`Spotify currently-playing failed: ${now.status}`);
  }

  const recentRes = await fetch(RECENT_URL, { headers: auth });
  if (!recentRes.ok) throw new Error(`Spotify recently-played failed: ${recentRes.status}`);
  const recentData = await recentRes.json();
  const recentRaw = (recentData.items || [])
    .map((row) => describe(row.track, { isPlaying: false, playedAt: row.played_at }))
    .filter(Boolean);

  if (!current && recentRaw[0]) {
    current = { ...recentRaw[0], isPlaying: false };
  }

  const [currentWithPreview, ...recent] = await Promise.all([
    withPreview(current),
    ...recentRaw.map((t) => withPreview(t)),
  ]);

  return {
    ...(currentWithPreview || { isPlaying: false }),
    recent,
  };
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (
    env.ALLOWED_ORIGINS ||
    "https://iamroger.space,https://www.iamroger.space,http://localhost:8080,http://127.0.0.1:8080"
  )
    .split(",")
    .map((o) => o.trim());
  const headers = { "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" };
  if (allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export default {
  async fetch(request, env, ctx) {
  const waitUntil = ctx.waitUntil.bind(ctx);
  const cors = corsHeaders(request, env);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405, headers: cors });
  }

  const url = new URL(request.url);
  const cache = caches.default;
  const key = new Request(`${url.origin}/now-playing`);
  let body = await cache.match(key).then((r) => (r ? r.text() : null));

  if (!body) {
    try {
      body = JSON.stringify(await listeningPayload(env));
    } catch (err) {
      return new Response(JSON.stringify({ error: String(err.message || err) }), {
        status: 502,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    waitUntil(
      cache.put(
        key,
        new Response(body, {
          headers: { "Cache-Control": `public, max-age=${CACHE_SECONDS}` },
        })
      )
    );
  }

  return new Response(body, {
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
    },
  });
}
};
