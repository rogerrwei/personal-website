// Cloudflare Pages Function: GET /now-playing
// Returns what's playing (or last played) plus recent listens.
// Apple/iTunes samples are filled client-side so this stays fast.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const NOW_URL =
  "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode";
const RECENT_URL = "https://api.spotify.com/v1/me/player/recently-played?limit=5";
const CACHE_SECONDS = 15;

let token = null;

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

async function listeningPayload(env) {
  const auth = { Authorization: `Bearer ${await accessToken(env)}` };
  let current = null;

  const [now, recentRes] = await Promise.all([
    fetch(NOW_URL, { headers: auth }),
    fetch(RECENT_URL, { headers: auth }),
  ]);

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
