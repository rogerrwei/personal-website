// Cloudflare Worker: GET /now-playing returns what Roger is playing on Spotify.
// Response: { isPlaying, title, artist, album, art, url, progressMs, durationMs }
// Falls back to the most recently played track when nothing is playing.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const NOW_URL = "https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode";
const RECENT_URL = "https://api.spotify.com/v1/me/player/recently-played?limit=1";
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
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: env.SPOTIFY_REFRESH_TOKEN }),
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
  const data = await res.json();
  token = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return token.value;
}

function describe(item, { isPlaying, progressMs }) {
  if (!item) return null;
  const episode = item.type === "episode";
  const images = (episode ? item.images || item.show?.images : item.album?.images) || [];
  const art = (images[1] || images[0] || {}).url || "";
  return {
    isPlaying,
    title: item.name,
    artist: episode ? item.show?.name || "" : (item.artists || []).map((a) => a.name).join(", "),
    album: episode ? item.show?.name || "" : item.album?.name || "",
    art,
    url: item.external_urls?.spotify || "",
    progressMs: progressMs || 0,
    durationMs: item.duration_ms || 0,
  };
}

async function nowPlaying(env) {
  const auth = { Authorization: `Bearer ${await accessToken(env)}` };

  const now = await fetch(NOW_URL, { headers: auth });
  if (now.status === 200) {
    const data = await now.json();
    const track = describe(data.item, { isPlaying: !!data.is_playing, progressMs: data.progress_ms });
    if (track && track.isPlaying) return track;
  } else if (now.status !== 204) {
    throw new Error(`Spotify currently-playing failed: ${now.status}`);
  }

  const recent = await fetch(RECENT_URL, { headers: auth });
  if (!recent.ok) throw new Error(`Spotify recently-played failed: ${recent.status}`);
  const data = await recent.json();
  return describe(data.items?.[0]?.track, { isPlaying: false, progressMs: 0 }) || { isPlaying: false };
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim());
  const headers = { "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" };
  if (allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET" || url.pathname !== "/now-playing") {
      return new Response("Not found", { status: 404, headers: cors });
    }

    const cache = caches.default;
    const key = new Request(`${url.origin}/now-playing`);
    let body = await cache.match(key).then((r) => (r ? r.text() : null));

    if (!body) {
      try {
        body = JSON.stringify(await nowPlaying(env));
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err.message || err) }), {
          status: 502,
          headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      }
      ctx.waitUntil(
        cache.put(key, new Response(body, { headers: { "Cache-Control": `public, max-age=${CACHE_SECONDS}` } }))
      );
    }

    return new Response(body, {
      headers: { ...cors, "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS}` },
    });
  },
};
