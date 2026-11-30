(function () {
  var config = window.SITE_CONFIG || {};
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var rooms = ["/", "/work/", "/things/", "/listening/", "/shelf/", "/dogs/"];

  var albumsPromise = null;
  window.siteAlbums = function () {
    if (!albumsPromise) {
      albumsPromise = fetch("/data/albums.json")
        .then(function (r) {
          return r.ok ? r.json() : { albums: [] };
        })
        .then(function (d) {
          return d.albums || [];
        })
        .catch(function () {
          return [];
        });
    }
    return albumsPromise;
  };

  /* Dock: now-playing pill and the small-screen room toggle */

  var dock = document.querySelector(".dock");
  if (dock) {
    var np = document.createElement("a");
    np.className = "np";
    np.href = "/listening/";
    np.innerHTML =
      '<img class="np-art" data-np="art" src="/assets/albums/in-rainbows.webp" alt="" width="50" height="50" />' +
      '<span class="np-text">' +
      '<span class="np-title" data-np="title">In Rainbows</span>' +
      '<span class="np-artist" data-np="artist">Radiohead</span>' +
      "</span>" +
      '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
    dock.insertBefore(np, dock.firstChild);

    var list = dock.querySelector(".rooms");
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "rooms-toggle";
    toggle.setAttribute("aria-expanded", "false");
    if (list) {
      list.id = list.id || "room-list";
      toggle.setAttribute("aria-controls", list.id);
    }
    toggle.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 4h14M2 9h14M2 14h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Rooms';
    dock.appendChild(toggle);

    var setOpen = function (open) {
      dock.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    };
    toggle.addEventListener("click", function () {
      setOpen(!dock.classList.contains("is-open"));
      if (dock.classList.contains("is-open")) {
        var here = dock.querySelector('.rooms [aria-current="page"]') || dock.querySelector(".rooms a");
        if (here) here.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (dock.classList.contains("is-open") && !dock.contains(e.target)) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && dock.classList.contains("is-open")) {
        setOpen(false);
        toggle.focus();
      }
    });

    /* On home the bands are the room index, so the dock waits until they scroll away */
    var bands = document.querySelector(".bands");
    if (bands && "IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        var e = entries[entries.length - 1];
        dock.classList.toggle("is-tucked", e.isIntersecting || e.boundingClientRect.top > 0);
      }).observe(bands);
    }
  }

  /* Number keys jump between rooms: 0 home, 1-5 rooms */

  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!/^[0-5]$/.test(e.key)) return;
    var dest = rooms[Number(e.key)];
    if (dest && dest !== location.pathname) location.href = dest;
  });

  /* Pointer parallax for drifting covers */

  var fine = window.matchMedia("(pointer: fine)");
  if (document.querySelector(".drifter") && fine.matches) {
    var queued = false;
    var px = 0;
    var py = 0;
    window.addEventListener(
      "pointermove",
      function (e) {
        if (still.matches) return;
        px = (e.clientX / window.innerWidth) * 2 - 1;
        py = (e.clientY / window.innerHeight) * 2 - 1;
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () {
          queued = false;
          document.documentElement.style.setProperty("--px", px.toFixed(3));
          document.documentElement.style.setProperty("--py", py.toFixed(3));
        });
      },
      { passive: true }
    );
  }

  /* Now playing */

  var state = null;
  var fetchedAt = 0;
  var timer = null;
  var crateIndex = Math.floor(Math.random() * 9);

  function each(name, fn) {
    var els = document.querySelectorAll('[data-np="' + name + '"]');
    for (var i = 0; i < els.length; i++) fn(els[i]);
  }

  function render(s) {
    state = s;
    each("label", function (el) {
      el.textContent = s.label;
    });
    each("title", function (el) {
      el.textContent = s.title;
    });
    each("artist", function (el) {
      el.textContent = s.artist;
    });
    each("album", function (el) {
      el.textContent = s.album || "";
    });
    each("art", function (el) {
      if (s.art && el.getAttribute("src") !== s.art) {
        el.setAttribute("src", s.art);
        if (s.cycling) restart(el, "is-new");
      }
      el.setAttribute("alt", s.album ? "Cover of " + s.album : "");
    });
    each("open", function (el) {
      if (s.url) {
        el.setAttribute("href", s.url);
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
    each("meter", function (el) {
      el.hidden = !s.cycling && (!s.isPlaying || !s.durationMs);
      el.classList.toggle("is-countdown", !!s.cycling);
      if (s.cycling) {
        el.style.setProperty("--cycle", CYCLE_MS + "ms");
        restart(el, "is-countdown");
      }
    });
    if (s.cycling) {
      each("progress", function (el) {
        el.style.transform = "";
      });
    }
    var holders = document.querySelectorAll("[data-np-state]");
    for (var i = 0; i < holders.length; i++) {
      holders[i].classList.toggle("is-playing", !!s.isPlaying);
      holders[i].setAttribute("data-np-state", s.mode);
    }
    if (dock) {
      dock.classList.toggle("is-playing", !!s.isPlaying);
      var pill = dock.querySelector(".np");
      if (pill) {
        pill.setAttribute(
          "aria-label",
          s.label + ": " + s.title + (s.artist ? " by " + s.artist : "") + ". Open the listening room."
        );
      }
    }
    tick();
    document.dispatchEvent(new CustomEvent("np:update", { detail: s }));
  }

  function tick() {
    if (!state || !state.isPlaying || !state.durationMs) return;
    var ms = Math.min(state.durationMs, state.progressMs + (Date.now() - fetchedAt));
    var frac = ms / state.durationMs;
    each("progress", function (el) {
      el.style.transform = "scaleX(" + frac.toFixed(4) + ")";
    });
  }
  setInterval(tick, 1000);

  function restart(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  /* Home shuffles through the crate while Spotify has nothing to report */
  var CYCLE_MS = 12000;
  var cycleTimer = null;
  var canCycle = !!document.querySelector(".np-card");

  function fromCrate() {
    clearTimeout(cycleTimer);
    return window.siteAlbums().then(function (albums) {
      if (!albums.length) return;
      var a = albums[crateIndex % albums.length];
      var cycling = canCycle && !still.matches;
      render({
        mode: "crate",
        isPlaying: false,
        cycling: cycling,
        label: cycling ? "From the crate, shuffling" : "From the crate",
        title: a.title,
        artist: a.artist,
        album: a.title,
        art: a.art,
        url: ""
      });
      if (cycling) {
        cycleTimer = setTimeout(function () {
          crateIndex++;
          fromCrate();
        }, CYCLE_MS);
      }
    });
  }
  window.siteNowPlaying = function () {
    return state;
  };

  function poll() {
    if (!config.nowPlayingUrl) {
      fromCrate();
      return;
    }
    fetch(config.nowPlayingUrl, { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("status " + r.status);
        return r.json();
      })
      .then(function (d) {
        if (!d || !d.title) throw new Error("empty");
        clearTimeout(cycleTimer);
        fetchedAt = Date.now();
        render({
          mode: d.isPlaying ? "playing" : "recent",
          isPlaying: !!d.isPlaying,
          label: d.isPlaying ? "Playing on Spotify now" : "Last played on Spotify",
          title: d.title,
          artist: d.artist || "",
          album: d.album || "",
          art: d.art || "",
          url: d.url || "",
          previewUrl: d.previewUrl || "",
          appleUrl: d.appleUrl || "",
          recent: d.recent || [],
          progressMs: d.progressMs || 0,
          durationMs: d.durationMs || 0
        });
      })
      .catch(function () {
        // Keep the songs already on screen. Album covers are only used when no worker is configured.
      });
  }

  function schedule() {
    clearInterval(timer);
    if (!config.nowPlayingUrl) return;
    timer = setInterval(function () {
      if (!document.hidden) poll();
    }, config.pollMs || 20000);
  }

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && config.nowPlayingUrl) poll();
  });

  if (document.querySelector("[data-np]")) {
    poll();
    schedule();
  }
})();
