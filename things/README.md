# Stupid Little Things

The junk drawer at `/things/`. Small tools, widgets, mini-sites and plugins that don't need a full Workshop page.

## Add a thing

1. Make a folder: `things/<slug>/` with its own `index.html`. It can be any static site in any style; it does not have to match the rest of iamroger.space. Copy `things/_template/` if you want a starting point with a link back.
2. Add an entry to `data/things.json`:

   ```json
   {
     "slug": "my-thing",
     "title": "My Thing",
     "kind": "Web toy",
     "blurb": "One or two sentences about what it does.",
     "url": "/things/my-thing/",
     "preview": "plain"
   }
   ```

   `url` can also point off-site (a GitHub repo, for example). `preview` picks the little picture on the note: `todos`, `spell`, or `plain`.

3. Commit and push. The note shows up on `/things/` and as a chip on the home page.

Folders that start with `_` (like `_template`) are not published by GitHub Pages.
