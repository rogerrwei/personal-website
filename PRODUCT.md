# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

static HTML/CSS/JS, multi-page with root-absolute paths. Preview with `python3 -m http.server 8080` from the repo root. Hosted on GitHub Pages at https://iamroger.space (custom domain via Namecheap). Live Spotify data comes from a small Cloudflare Worker in `spotify-worker/`.

## Users

People who want to know who Roger Wei is, see what he is listening to, and poke at the things he has built: Marvin, Lithium, Group Four, SlashCompute, an AI cancer-support hackathon project, and a pile of small tools.

## Product Purpose

A personal site as a building of rooms. Each room has its own theme and its own scroll, joined by one dock. Success is a visitor who remembers the name, tries at least one project demo, and wanders into a second room because it looked fun.

## Positioning

Six rooms, not one long scroll: Home (teal), Workshop (mint, serious projects with one page each), Stupid Little Things (orange junk drawer for small tools at `/things/<slug>/`), Listening (plum, live Spotify plus recent listens and short Apple Music samples), Shelf (manila, books, quotes, future plan), Dogs (grass, Fiona and Walter, off-the-clock life). Number keys 0 to 5 jump between rooms. Not a blog, not a CMS. `/marvin`, `/lithium`, and `/group-four` redirect to their Workshop pages.

## Operating Context

Static files in this repo. Live site: https://iamroger.space. Marvin also has a product site at https://marvin.sarl. SlashCompute has https://slashcompute.com. Sources: https://github.com/RizzyRoger/marvin, https://github.com/RizzyRoger/Lithium, https://github.com/RizzyRoger/Group-4, https://github.com/RizzyRoger/SlashCompute-V2, and the Obsidian plugins https://github.com/RizzyRoger/Obsidian-Tweaks and https://github.com/RizzyRoger/Obsidian-Spellcheck.

## Capabilities and Constraints

- Every Workshop project page has a semi-usable, clearly labeled demo: a scripted Marvin voice console, a Lithium menu bar with an accelerated clock, Group Four tab grouping, and a SlashCompute LAN that re-splits layers. Demos are simulations, not the real software.
- Now playing: the dock, home card, and listening-room turntable read `js/config.js` `nowPlayingUrl`. The Listening room fills the old album crate with five recent Spotify tracks; click a sleeve to put it on, then click the turntable for a ~30s Apple/iTunes sample. With no worker configured, the home card falls back to albums from `data/albums.json`.
- Stupid Little Things renders from `data/things.json`; a new tool is a folder plus one JSON entry (see `things/README.md`). Tools there do not need to match the site theme.
- Photo frames stay empty and labeled until a file exists at the `data-photo` path (`assets/fiona.jpg`, `assets/walter.jpg`).
- No backend beyond the Spotify worker, no contact form, no analytics.

## Brand Commitments

- Name: Roger Wei
- Domain: iamroger.space
- Project names: Marvin (local voice AI agent), Lithium (macOS site time-limiter), Group Four (Chrome tab grouping), SlashCompute (pooled computers, one shared LLM; hackathon), AI cancer support (hackathon)
- Roger's own bio and future-plan copy is kept as he wrote it, spelling included.
- Visual world: multi-room revamp (approved home comp hello-b2-teal; room comps in `.impeccable/mocks/rooms/`). The HyperCard stack is kept on the `hypercard-backup` branch and Plaza Beds on `plaza-beds`.

## Evidence on Hand

- Pages: `index.html`, `work/` (index plus `marvin/`, `lithium/`, `group-four/`, `slashcompute/`, `cancer-support/`), `things/`, `listening/`, `shelf/`, `dogs/`
- Styles: `css/base.css` (tokens, dock, shared parts), `css/minis.css`, `css/rooms/*.css`. Scripts: `js/chassis.js`, `js/rooms.js`, `js/demos.js`
- Album covers in `assets/albums/` with `data/albums.json`; book covers `assets/book-1` to `book-5`
- No dog photos yet, no recorded demo clips. Cancer support has a product screenshot on its Workshop page.
- Do not invent testimonials, metrics, or download numbers

## Product Principles

- Person first, then projects, then the rest of life.
- Every room may look different; navigation must not.
- Leave labeled empty slots rather than fake photographs.
- Keep the site static and hostable from the repo root.

## Accessibility & Inclusion

Target WCAG 2.2 AA. Semantic HTML, visible focus, readable contrast in every room theme, all motion off under `prefers-reduced-motion`, every demo usable by keyboard.
