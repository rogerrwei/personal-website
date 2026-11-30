// Cloudflare Pages Function: GET /now-playing
// Returns what's playing (or last played) plus recent listens.
// One successful list is shared for 60 seconds. A rate limit serves the previous list.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const NOW_URL =
  "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode";
const RECENT_URL = "https://api.spotify.com/v1/me/player/recently-played?limit=5";
const CACHE_SECONDS = 60;
const LAST_GOOD_SECONDS = 6 * 60 * 60;

let token = null;
let lastGood = null;
let inflight = null;
let backoffUntil = 0;

class SpotifyLimit extends Error {
  constructor(seconds) {
    super("Spotify rate limited");
    this.retryAfter = seconds;
  }
}

function retryAfterSeconds(res) {
  const n = parseInt(res.headers.get("Retry-After") || "", 10);
  return Number.isFinite(n) && n > 0 ? n : CACHE_SECONDS;
}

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

function songList(body) {
  try {
    const data = JSON.parse(body);
    if (data && !data.error && (data.title || (Array.isArray(data.recent) && data.recent.length))) return body;
  } catch (e) {}
  return null;
}

async function listeningPayload(env) {
  const auth = { Authorization: `Bearer ${await accessToken(env)}` };
  let current = null;

  const [now, recentRes] = await Promise.all([
    fetch(NOW_URL, { headers: auth }),
    fetch(RECENT_URL, { headers: auth }),
  ]);

  const waits = [];
  if (now.status === 429) waits.push(retryAfterSeconds(now));
  if (recentRes.status === 429) waits.push(retryAfterSeconds(recentRes));
  if (waits.length) throw new SpotifyLimit(Math.max(...waits));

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

  if (!recentRes.ok) throw new Error(`Spotify recently-played failed: ${recentRes.status}`);
  const recentData = await recentRes.json();
  const recent = (recentData.items || [])
    .map((row) => describe(row.track, { isPlaying: false, playedAt: row.played_at }))
    .filter(Boolean);

  if (!current && recent[0]) {
    current = { ...recent[0], isPlaying: false };
  }

  return {
    ...(current || { isPlaying: false }),
    recent,
  };
}

function loadListening(env) {
  const nowMs = Date.now();
  if (lastGood && nowMs < lastGood.freshUntil) {
    return Promise.resolve({ body: lastGood.body, fresh: true });
  }
  if (nowMs < backoffUntil) {
    const retryAfter = Math.max(1, Math.ceil((backoffUntil - nowMs) / 1000));
    if (lastGood) return Promise.resolve({ body: lastGood.body, fresh: false, retryAfter });
    return Promise.reject(new SpotifyLimit(retryAfter));
  }
  if (inflight) return inflight;
  inflight = listeningPayload(env)
    .then((payload) => {
      const body = JSON.stringify(payload);
      if (songList(body)) {
        lastGood = { body, freshUntil: Date.now() + CACHE_SECONDS * 1000 };
      }
      backoffUntil = 0;
      return { body, fresh: true };
    })
    .catch((err) => {
      const wait = err.retryAfter || CACHE_SECONDS;
      backoffUntil = Date.now() + wait * 1000;
      if (lastGood) return { body: lastGood.body, fresh: false, retryAfter: wait };
      throw err;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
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

async function readSongs(cache, key) {
  const res = await cache.match(key);
  if (!res) return null;
  return songList(await res.text());
}

function jsonResponse(body, cors, cacheControl) {
  return new Response(body, {
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": cacheControl,
    },
  });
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
  const freshKey = new Request(`${url.origin}/now-playing`);
  const lastKey = new Request(`${url.origin}/now-playing-last`);
  const holdKey = new Request(`${url.origin}/now-playing-hold`);

  const fresh = await readSongs(cache, freshKey);
  if (fresh) return jsonResponse(fresh, cors, `public, max-age=${CACHE_SECONDS}`);

  const held = await cache.match(holdKey);
  const last = await readSongs(cache, lastKey);
  if (held && last) return jsonResponse(last, cors, `public, max-age=${CACHE_SECONDS}`);
  if (held) {
    return new Response(JSON.stringify({ error: "Spotify rate limited" }), {
      status: 502,
      headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  try {
    const result = await loadListening(env);
    const songs = songList(result.body);
    if (!songs) throw new Error("Spotify returned no songs");
    if (result.fresh) {
      const freshCache = `public, max-age=${CACHE_SECONDS}`;
      waitUntil(cache.put(freshKey, new Response(songs, { headers: { "Cache-Control": freshCache } })));
      waitUntil(
        cache.put(lastKey, new Response(songs, { headers: { "Cache-Control": `public, max-age=${LAST_GOOD_SECONDS}` } }))
      );
      return jsonResponse(songs, cors, freshCache);
    }
    const hold = result.retryAfter || CACHE_SECONDS;
    waitUntil(cache.put(holdKey, new Response("1", { headers: { "Cache-Control": `public, max-age=${hold}` } })));
    return jsonResponse(songs, cors, `public, max-age=${hold}`);
  } catch (err) {
    const hold = err.retryAfter || CACHE_SECONDS;
    if (err.retryAfter) {
      waitUntil(cache.put(holdKey, new Response("1", { headers: { "Cache-Control": `public, max-age=${hold}` } })));
    }
    if (last) return jsonResponse(last, cors, `public, max-age=${CACHE_SECONDS}`);
    return new Response(JSON.stringify({ error: String(err.message || err) }), {
      status: 502,
      headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
}
};
