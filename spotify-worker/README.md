# now-playing

A small Cloudflare **Pages** Function that tells the site what's playing on Spotify. The live URL is `https://iamroger-now-playing.pages.dev/now-playing` (Pages, not `workers.dev`, because some ISPs like Xfinity hijack `*.workers.dev` DNS).

The site polls that endpoint every 20 seconds and shows the result in the dock, on the home page, and on the Listening turntable. When nothing is playing it returns the last track played, plus up to 12 recent listens. It also tries to attach a free ~30s Apple/iTunes `previewUrl` (and Music link); the browser fills those in if Cloudflare cannot reach Apple. Until it's set up, the home card falls back to albums from `data/albums.json`.

There is also a classic Worker in `worker.js` (`now-playing.iamroger.workers.dev`) kept as a backup.

Response:

```json
{
  "isPlaying": true,
  "title": "Weird Fishes / Arpeggi",
  "artist": "Radiohead",
  "album": "In Rainbows",
  "art": "https://i.scdn.co/image/…",
  "url": "https://open.spotify.com/track/…",
  "previewUrl": "https://audio-ssl.itunes.apple.com/…",
  "appleUrl": "https://music.apple.com/…",
  "progressMs": 81234,
  "durationMs": 318186,
  "recent": [{ "title": "…", "artist": "…", "previewUrl": "…", "appleUrl": "…" }]
}
```

## Set it up (about 10 minutes)

You need Node 18 or newer and a free Cloudflare account.

1. **Make a Spotify app.** Go to the [Spotify developer dashboard](https://developer.spotify.com/dashboard), create an app, and add this redirect URI: `http://127.0.0.1:8888/callback`. Tick "Web API". Copy the client ID and client secret.

2. **Get a refresh token.** From this folder:

   ```bash
   SPOTIFY_CLIENT_ID=your_id SPOTIFY_CLIENT_SECRET=your_secret node get-refresh-token.mjs
   ```

   Open the URL it prints, approve, and copy the refresh token from the terminal.

3. **Deploy the Pages Function.**

   ```bash
   npx wrangler login
   npx wrangler pages project create iamroger-now-playing --production-branch main
   printf '%s' "$SPOTIFY_CLIENT_ID" | npx wrangler pages secret put SPOTIFY_CLIENT_ID --project-name=iamroger-now-playing
   printf '%s' "$SPOTIFY_CLIENT_SECRET" | npx wrangler pages secret put SPOTIFY_CLIENT_SECRET --project-name=iamroger-now-playing
   printf '%s' "$SPOTIFY_REFRESH_TOKEN" | npx wrangler pages secret put SPOTIFY_REFRESH_TOKEN --project-name=iamroger-now-playing
   npx wrangler pages deploy public --project-name=iamroger-now-playing
   ```

4. **Point the site at it.** In `js/config.js`, set:

   ```js
   nowPlayingUrl: "https://iamroger-now-playing.pages.dev/now-playing",
   ```

   Commit and push.

## Notes

- Allowed browser origins are listed in `functions/now-playing.js` (and optionally as `ALLOWED_ORIGINS`).
- Responses are cached for 15 seconds, so Spotify gets at most four requests a minute no matter how many people are on the site.
- Test it with `curl https://iamroger-now-playing.pages.dev/now-playing`.
- Optional: in Namecheap, CNAME `now-playing` → `iamroger-now-playing.pages.dev`, then add that custom domain in the Pages dashboard and switch `nowPlayingUrl` to `https://now-playing.iamroger.space/now-playing`.
