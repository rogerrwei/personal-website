# Roger Wei

Static personal site built as six rooms (Home, Workshop, Stupid Little Things, Listening, Shelf, Dogs), each with its own theme, joined by one dock. Number keys 0 to 5 jump between rooms.

Live: [https://iamroger.space](https://iamroger.space)

## Preview locally

From this folder:

```bash
python3 -m http.server 8080
```

Then open http://127.0.0.1:8080

## Impeccable

Design skill for Cursor is installed in `.cursor/skills/impeccable`. Reload the window if `/impeccable` does not appear.

```
/impeccable polish      # final pass on a page
/impeccable critique    # UX review
/impeccable live        # iterate on a page in the browser
```

Product truth is in `PRODUCT.md`. Visual tokens are in `DESIGN.md`. Do not invent portrait, bio, hobbies, or demo footage.

Reload Cursor once so `/impeccable` is picked up.

## Content to fill in later

- Dog photos: drop `assets/fiona.jpg` and `assets/walter.jpg`; the frames on `/dogs/` fill themselves in
- Spotify: follow `spotify-worker/README.md`, then set `nowPlayingUrl` in `js/config.js`
- Cancer-support write-up: `work/cancer-support/index.html`
- New small tools: see `things/README.md`
- Albums in the crate: `data/albums.json` plus a cover in `assets/albums/`

## Host on GitHub Pages + Namecheap

Repo: [RizzyRoger/personal-website](https://github.com/RizzyRoger/personal-website)

GitHub Pages deploys from `main` at the repo root. `CNAME` is set to `iamroger.space`. After DNS works, turn on **Enforce HTTPS** in GitHub **Settings → Pages**.

### Namecheap DNS

**Domain List → `iamroger.space` → Manage → Advanced DNS.** Remove parking, URL redirects, or conflicting `A` / `CNAME` records for `@` and `www`, then add:

| Type  | Host | Value                  | TTL       |
|-------|------|------------------------|-----------|
| A     | `@`  | `185.199.108.153`      | Automatic |
| A     | `@`  | `185.199.109.153`      | Automatic |
| A     | `@`  | `185.199.110.153`      | Automatic |
| A     | `@`  | `185.199.111.153`      | Automatic |
| CNAME | `www`| `RizzyRoger.github.io` | Automatic |

Wait for propagation (often 5–60 minutes), then:

```bash
dig iamroger.space +short
dig www.iamroger.space +short
```

Apex should be the four GitHub A addresses. `www` should CNAME to `RizzyRoger.github.io`.
