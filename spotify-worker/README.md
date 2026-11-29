# now-playing worker

A Cloudflare Worker that tells the site what's playing on Spotify. The site polls `GET /now-playing` every 20 seconds and shows the result in the dock, on the home page, and on the turntable in the listening room. When nothing is playing it returns the last track played. Until it's set up, the site shows albums from the crate instead.

Response:

```json
{
  "isPlaying": true,
  "title": "Weird Fishes / Arpeggi",
  "artist": "Radiohead",
  "album": "In Rainbows",
  "art": "https://i.scdn.co/image/…",
  "url": "https://open.spotify.com/track/…",
  "progressMs": 81234,
  "durationMs": 318186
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

3. **Deploy the worker.**

   ```bash
   npx wrangler login
   npx wrangler secret put SPOTIFY_CLIENT_ID
   npx wrangler secret put SPOTIFY_CLIENT_SECRET
   npx wrangler secret put SPOTIFY_REFRESH_TOKEN
   npx wrangler deploy
   ```

   Wrangler prints the worker's address, something like `https://now-playing.<you>.workers.dev`.

4. **Point the site at it.** In `js/config.js`, set:

   ```js
   nowPlayingUrl: "https://now-playing.<you>.workers.dev/now-playing",
   ```

   Commit and push.

## Notes

- Only the sites in `ALLOWED_ORIGINS` (in `wrangler.toml`) can read the response from a browser. Add any new domain there.
- Responses are cached for 15 seconds, so Spotify gets at most four requests a minute no matter how many people are on the site.
- Test it with `curl https://now-playing.<you>.workers.dev/now-playing`.
