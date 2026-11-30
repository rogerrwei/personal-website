(function () {
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function loadThings() {
    return fetch("/data/things.json")
      .then(function (r) {
        return r.ok ? r.json() : { things: [] };
      })
      .then(function (d) {
        return d.things || [];
      })
      .catch(function () {
        return null;
      });
  }

  /* Home: tool chips follow data/things.json */

  var chips = document.querySelector("[data-things-chips]");
  if (chips) {
    loadThings().then(function (things) {
      if (!things) return;
      chips.textContent = "";
      things.forEach(function (t) {
        var li = el("li");
        var a = el("a", "chip", t.title);
        a.href = t.url;
        li.appendChild(a);
        chips.appendChild(li);
      });
      var li = el("li");
      var more = el("a", "chip is-ghost", "Next dumb idea goes here");
      more.href = "/things/";
      li.appendChild(more);
      chips.appendChild(li);
    });
  }

  /* Stupid Little Things: index from data/things.json */

  var board = document.querySelector("[data-things-board]");
  if (board) {
    loadThings().then(function (things) {
      if (!things) return;
      board.textContent = "";
      things.forEach(function (t, i) {
        var li = el("li", "note");
        li.style.setProperty("--tilt", (i % 2 ? 1.6 : -1.4) + "deg");
        var h = el("h2", null, t.title);
        var art = el("div", "note-art is-" + (t.preview || "plain"));
        art.setAttribute("aria-hidden", "true");
        if (t.preview === "todos") {
          art.innerHTML =
            "<span>- [ ] finish unit 2 review</span><span>- [ ] walk Fiona</span><span>- [x] <s>ship spellcheck</s></span>";
        } else if (t.preview === "spell") {
          art.innerHTML = '<span><u>Thiss</u> sentance</span><span>has <u>typoes</u></span>';
        } else if (t.preview === "embed" && t.url) {
          art.innerHTML = "";
        }
        var kind = el("p", "note-kind", t.kind || "Thing");
        var blurb = el("p", "note-blurb", t.blurb || "");
        var a = el("a", "note-open", "Open");
        a.href = t.url;
        a.setAttribute("aria-label", "Open " + t.title);
        if (/^https?:/.test(t.url)) {
          a.rel = "noopener";
        }
        li.appendChild(h);
        li.appendChild(art);
        li.appendChild(kind);
        li.appendChild(blurb);
        li.appendChild(a);
        board.appendChild(li);
      });
      var slot = el("li", "note is-empty");
      slot.style.setProperty("--tilt", "1deg");
      slot.appendChild(el("p", null, "next dumb idea goes here"));
      board.appendChild(slot);
    });
  }

  /* Listening: Spotify on the deck; recent listens in the crate; turntable plays sample */

  var previewAudio = document.querySelector("[data-preview-audio]");
  var deck = document.querySelector("[data-deck]");
  var crate = document.querySelector("[data-crate]");
  var deckTrack = null;
  var liveSpotify = null;
  var manualPick = false;
  var samplePlaying = false;
  var sampleLookup = null;

  function itunesLookup(title, artist) {
    var term = encodeURIComponent([artist, title].filter(Boolean).join(" "));
    return fetch(
      "https://itunes.apple.com/search?term=" + term + "&media=music&entity=song&limit=5&country=US"
    )
      .then(function (r) {
        return r.ok ? r.json() : { results: [] };
      })
      .then(function (data) {
        var results = data.results || [];
        var wantT = (title || "").toLowerCase();
        var wantA = (artist || "").toLowerCase();
        var best = results[0] || null;
        for (var i = 0; i < results.length; i++) {
          var r = results[i];
          var t = (r.trackName || "").toLowerCase();
          var a = (r.artistName || "").toLowerCase();
          if (t === wantT && (!wantA || a.indexOf(wantA) !== -1 || wantA.indexOf(a) !== -1)) {
            best = r;
            break;
          }
        }
        return {
          previewUrl: (best && best.previewUrl) || "",
          appleUrl: (best && best.trackViewUrl) || ""
        };
      })
      .catch(function () {
        return { previewUrl: "", appleUrl: "" };
      });
  }

  function fillAppleSample(track) {
    if (!track || !track.title || track.previewUrl) return Promise.resolve(track);
    if (track._samplePromise) return track._samplePromise;
    track._samplePromise = itunesLookup(track.title, track.artist).then(function (sample) {
      track.previewUrl = sample.previewUrl;
      track.appleUrl = sample.appleUrl;
      return track;
    });
    return track._samplePromise;
  }

  function stopSample() {
    samplePlaying = false;
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.removeAttribute("src");
      previewAudio.load();
    }
    if (deck) {
      deck.classList.remove("is-sampling");
      var playBtn = deck.querySelector("[data-deck-play]");
      if (playBtn) {
        playBtn.setAttribute("aria-pressed", "false");
        playBtn.setAttribute(
          "aria-label",
          deckTrack && deckTrack.title
            ? "Play a short sample of " + deckTrack.title
            : "Play or stop a short sample"
        );
      }
      syncDeckSpin();
    }
  }

  function syncDeckSpin() {
    if (!deck) return;
    var liveSpin =
      !manualPick && liveSpotify && (liveSpotify.mode === "playing" || liveSpotify.isPlaying);
    deck.classList.toggle("is-spinning", samplePlaying || !!liveSpin);
    deck.classList.toggle("is-manual", !!manualPick);
  }

  function paintDeck(track, opts) {
    if (!deck || !track || !track.title) return;
    opts = opts || {};
    deckTrack = track;
    var dLabel = deck.querySelector("[data-deck-label]");
    var dTitle = deck.querySelector("[data-deck-title]");
    var dArtist = deck.querySelector("[data-deck-artist]");
    var dArt = deck.querySelector("[data-deck-art]");
    var playBtn = deck.querySelector("[data-deck-play]");
    var extra = track.album && track.album !== track.title ? " · " + track.album : "";
    if (dLabel) {
      dLabel.textContent =
        track.label ||
        (opts.fromCrate
          ? "From recent listens"
          : track.isPlaying
            ? "Playing on Spotify now"
            : "Last played on Spotify");
    }
    if (dTitle) dTitle.textContent = track.title;
    if (dArtist) dArtist.textContent = (track.artist || "") + extra;
    if (dArt && track.art && dArt.getAttribute("src") !== track.art) {
      dArt.setAttribute("src", track.art);
    }
    if (playBtn) {
      playBtn.disabled = false;
      playBtn.setAttribute("aria-label", "Play a short sample of " + (track.title || "this track"));
    }
    syncDeckSpin();
    if (!track.previewUrl && track.mode !== "crate") {
      var token = track;
      sampleLookup = token;
      fillAppleSample(track).then(function () {
        if (sampleLookup !== token || deckTrack !== track) return;
        if (playBtn && track.previewUrl) {
          playBtn.setAttribute(
            "aria-label",
            "Play a short sample of " + (track.title || "this track")
          );
        }
      });
    }
  }

  function putOnTurntable(track) {
    if (!track || !track.title) return;
    stopSample();
    manualPick = true;
    paintDeck(
      {
        title: track.title,
        artist: track.artist,
        album: track.album,
        art: track.art,
        url: track.url,
        previewUrl: track.previewUrl || "",
        appleUrl: track.appleUrl || "",
        label: track.label || "From recent listens",
        isPlaying: false
      },
      { fromCrate: true }
    );
    var r = deck.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight * 0.6) {
      deck.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" });
    }
  }

  function toggleDeckSample() {
    if (!previewAudio || !deckTrack || deckTrack.mode === "crate") return;
    if (samplePlaying) {
      stopSample();
      return;
    }
    var play = function () {
      if (!deckTrack.previewUrl) return;
      samplePlaying = true;
      previewAudio.src = deckTrack.previewUrl;
      previewAudio.play().catch(stopSample);
      deck.classList.add("is-sampling");
      syncDeckSpin();
      var playBtn = deck.querySelector("[data-deck-play]");
      if (playBtn) {
        playBtn.setAttribute("aria-pressed", "true");
        playBtn.setAttribute("aria-label", "Stop sample of " + (deckTrack.title || "this track"));
      }
    };
    if (deckTrack.previewUrl) play();
    else {
      fillAppleSample(deckTrack).then(function () {
        if (deckTrack.previewUrl) play();
      });
    }
  }

  if (previewAudio) previewAudio.addEventListener("ended", stopSample);

  if (deck) {
    var playBtn = deck.querySelector("[data-deck-play]");
    if (playBtn) playBtn.addEventListener("click", toggleDeckSample);

    document.addEventListener("np:update", function (e) {
      var live = e.detail;
      if (!live || !live.title) return;
      var prev = liveSpotify;
      liveSpotify = live;
      var liveChanged =
        !prev ||
        prev.title !== live.title ||
        prev.artist !== live.artist ||
        !!prev.isPlaying !== !!live.isPlaying;
      if (!manualPick || (liveChanged && live.isPlaying)) {
        manualPick = false;
        if (!samplePlaying) paintDeck(live);
        else {
          deckTrack = live;
          syncDeckSpin();
        }
      } else {
        syncDeckSpin();
      }
    });
    if (window.siteNowPlaying && window.siteNowPlaying()) {
      liveSpotify = window.siteNowPlaying();
      paintDeck(liveSpotify);
    }
  }

  if (crate) {
    var sleeveList = crate.querySelector(".crate-sleeves");
    var caption = document.querySelector("[data-crate-caption]");
    var prevBtn = document.querySelector("[data-crate-prev]");
    var nextBtn = document.querySelector("[data-crate-next]");
    var tracks = [];
    var current = 0;
    var moved = 0;
    var startX = null;
    var builtKey = "";

    var show = function (i) {
      if (!tracks.length) return;
      current = (i + tracks.length) % tracks.length;
      var items = sleeveList.children;
      for (var k = 0; k < items.length; k++) {
        var off = k - current;
        var near = Math.max(-4, Math.min(4, off));
        items[k].style.setProperty("--off", near);
        items[k].style.setProperty("--dist", Math.abs(near));
        items[k].classList.toggle("is-up", off === 0);
        items[k].classList.toggle("is-far", Math.abs(off) > 3);
      }
      var t = tracks[current];
      if (caption) {
        caption.textContent = t.title + (t.artist ? " · " + t.artist : "");
      }
    };

    var buildCrate = function (list) {
      tracks = (list || []).slice(0, 5);
      var key = tracks
        .map(function (t) {
          return (t.title || "") + "|" + (t.artist || "") + "|" + (t.art || "");
        })
        .join(";");
      if (key === builtKey) {
        if (tracks.length) show(current);
        return;
      }
      builtKey = key;
      sleeveList.textContent = "";
      if (!tracks.length) {
        if (caption) caption.textContent = "No recent listens yet.";
        return;
      }
      tracks.forEach(function (t, i) {
        var li = el("li", "sleeve");
        var img = el("img");
        img.src = t.art || "";
        img.alt = "";
        img.width = 600;
        img.height = 600;
        img.draggable = false;
        li.appendChild(img);
        li.addEventListener("click", function () {
          if (moved) return;
          show(i);
          putOnTurntable(tracks[i]);
        });
        sleeveList.appendChild(li);
      });
      current = Math.min(current, tracks.length - 1);
      show(current);
    };

    document.addEventListener("np:update", function (e) {
      if (e.detail && e.detail.recent) buildCrate(e.detail.recent);
      else if (e.detail && e.detail.mode === "crate") buildCrate([]);
    });
    if (window.siteNowPlaying && window.siteNowPlaying()) {
      var cur = window.siteNowPlaying();
      if (cur.recent) buildCrate(cur.recent);
      else if (cur.mode === "crate") buildCrate([]);
    }

    if (prevBtn)
      prevBtn.addEventListener("click", function () {
        show(current - 1);
      });
    if (nextBtn)
      nextBtn.addEventListener("click", function () {
        show(current + 1);
      });
    crate.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") {
        show(current + 1);
        e.preventDefault();
      } else if (e.key === "ArrowLeft") {
        show(current - 1);
        e.preventDefault();
      } else if (e.key === "Enter" || e.key === " ") {
        if (tracks[current]) putOnTurntable(tracks[current]);
        e.preventDefault();
      }
    });

    crate.addEventListener("pointerdown", function (e) {
      startX = e.clientX;
      moved = 0;
    });
    window.addEventListener("pointermove", function (e) {
      if (startX == null) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 60) {
        show(current + (dx < 0 ? 1 : -1));
        startX = e.clientX;
        moved++;
      }
    });
    window.addEventListener("pointerup", function () {
      startX = null;
    });
  }

  /* Shelf: typed quotes */

  var quoteBox = document.querySelector("[data-quotes]");
  if (quoteBox) {
    var quotes = JSON.parse(quoteBox.querySelector("script").textContent);
    var text = quoteBox.querySelector("[data-quote-text]");
    var who = quoteBox.querySelector("[data-quote-who]");
    var qi = 0;
    var typing = null;

    var type = function (i) {
      qi = (i + quotes.length) % quotes.length;
      var q = quotes[qi];
      var count = quoteBox.querySelector("[data-quote-count]");
      if (count) count.textContent = qi + 1 + " / " + quotes.length;
      clearInterval(typing);
      who.textContent = "";
      quoteBox.setAttribute("aria-busy", "true");
      if (still.matches) {
        text.textContent = q.text;
        who.textContent = "— " + q.who;
        quoteBox.setAttribute("aria-busy", "false");
        return;
      }
      var n = 0;
      text.textContent = "";
      typing = setInterval(function () {
        n += 2;
        text.textContent = q.text.slice(0, n);
        if (n >= q.text.length) {
          clearInterval(typing);
          who.textContent = "— " + q.who;
          quoteBox.setAttribute("aria-busy", "false");
        }
      }, 28);
    };

    quoteBox.querySelector("[data-quote-prev]").addEventListener("click", function () {
      type(qi - 1);
    });
    quoteBox.querySelector("[data-quote-next]").addEventListener("click", function () {
      type(qi + 1);
    });
    var started = false;
    var io = new IntersectionObserver(function (entries) {
      if (!started && entries[0].isIntersecting) {
        started = true;
        type(0);
        io.disconnect();
      }
    });
    io.observe(quoteBox);
  }

  /* Dogs: fill photo frames when the files exist */

  var frames = document.querySelectorAll("[data-photo]");
  for (var f = 0; f < frames.length; f++) {
    (function (frame) {
      var img = new Image();
      img.onload = function () {
        img.alt = frame.getAttribute("data-alt") || "";
        img.className = "photo-img";
        frame.textContent = "";
        frame.appendChild(img);
        frame.classList.add("is-filled");
      };
      img.src = frame.getAttribute("data-photo");
    })(frames[f]);
  }

  /* Dogs: the tennis ball */

  var ball = document.querySelector("[data-ball]");
  if (ball) {
    var throws = 0;
    var count = document.querySelector("[data-ball-count]");
    ball.addEventListener("click", function () {
      throws++;
      if (count) count.textContent = throws === 1 ? "Thrown once. Nobody fetched it." : "Thrown " + throws + " times. Still nobody.";
      if (still.matches) return;
      ball.classList.remove("is-thrown");
      void ball.offsetWidth;
      ball.classList.add("is-thrown");
    });
  }
})();
