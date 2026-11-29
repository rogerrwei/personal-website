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

  /* Listening: turntable follows Spotify; recent list + Apple/iTunes samples */

  var previewAudio = document.querySelector("[data-preview-audio]");
  var previewBtn = null;

  function stopPreview() {
    if (!previewAudio) return;
    previewAudio.pause();
    previewAudio.removeAttribute("src");
    previewAudio.load();
    if (previewBtn) {
      previewBtn.textContent = previewBtn.getAttribute("data-idle") || "Play 30s sample";
      previewBtn = null;
    }
  }

  function togglePreview(btn, url) {
    if (!previewAudio || !url) return;
    if (previewBtn === btn && !previewAudio.paused) {
      stopPreview();
      return;
    }
    stopPreview();
    previewBtn = btn;
    btn.setAttribute("data-idle", btn.textContent);
    btn.textContent = "Stop sample";
    previewAudio.src = url;
    previewAudio.play().catch(stopPreview);
  }

  if (previewAudio) {
    previewAudio.addEventListener("ended", stopPreview);
  }

  var deck = document.querySelector("[data-deck]");
  if (deck) {
    var dLabel = deck.querySelector("[data-deck-label]");
    var dTitle = deck.querySelector("[data-deck-title]");
    var dArtist = deck.querySelector("[data-deck-artist]");
    var dArt = deck.querySelector("[data-deck-art]");
    var dOpen = deck.querySelector("[data-deck-open]");
    var dApple = deck.querySelector("[data-deck-apple]");
    var dPreview = deck.querySelector("[data-deck-preview]");

    var paintDeck = function (live) {
      if (!live || !live.title) return;
      var extra = live.album && live.album !== live.title ? " · " + live.album : "";
      dLabel.textContent = live.label || (live.isPlaying ? "Playing on Spotify now" : "Last played on Spotify");
      dTitle.textContent = live.title;
      dArtist.textContent = (live.artist || "") + extra;
      if (live.art && dArt.getAttribute("src") !== live.art) dArt.setAttribute("src", live.art);
      dOpen.hidden = !live.url;
      if (live.url) dOpen.href = live.url;
      if (dApple) {
        dApple.hidden = !live.appleUrl;
        if (live.appleUrl) dApple.href = live.appleUrl;
      }
      if (dPreview) {
        dPreview.hidden = !live.previewUrl;
        dPreview.onclick = live.previewUrl
          ? function () {
              togglePreview(dPreview, live.previewUrl);
            }
          : null;
      }
      deck.classList.toggle("is-spinning", live.mode === "playing" || !!live.isPlaying);

      if (!live.previewUrl && live.mode !== "crate") {
        fillAppleSample(live).then(function () {
          if (dPreview && live.previewUrl) {
            dPreview.hidden = false;
            dPreview.onclick = function () {
              togglePreview(dPreview, live.previewUrl);
            };
          }
          if (dApple && live.appleUrl) {
            dApple.hidden = false;
            dApple.href = live.appleUrl;
          }
        });
      }
    };

    document.addEventListener("np:update", function (e) {
      paintDeck(e.detail);
    });
    if (window.siteNowPlaying && window.siteNowPlaying()) paintDeck(window.siteNowPlaying());
  }

  function itunesLookup(title, artist) {
    var term = encodeURIComponent([artist, title].filter(Boolean).join(" "));
    return fetch("https://itunes.apple.com/search?term=" + term + "&media=music&entity=song&limit=5")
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
    return itunesLookup(track.title, track.artist).then(function (sample) {
      track.previewUrl = sample.previewUrl;
      track.appleUrl = sample.appleUrl;
      return track;
    });
  }

  var recentList = document.querySelector("[data-recent]");
  if (recentList) {
    var paintRecent = function (tracks) {
      recentList.textContent = "";
      if (!tracks || !tracks.length) {
        recentList.appendChild(el("li", "recent-empty", "No recent listens yet."));
        return;
      }
      tracks.forEach(function (t) {
        var li = el("li", "recent-item");
        var art = el("img", "recent-art");
        art.src = t.art || "";
        art.alt = "";
        art.width = 64;
        art.height = 64;
        art.loading = "lazy";
        var body = el("div", "recent-body");
        body.appendChild(el("strong", null, t.title || "Untitled"));
        body.appendChild(el("span", null, t.artist || ""));
        if (t.album) body.appendChild(el("em", null, t.album));
        var actions = el("div", "recent-actions");
        var play = el("button", "recent-play", "Play sample");
        play.type = "button";
        play.hidden = !t.previewUrl;
        play.addEventListener("click", function () {
          togglePreview(play, t.previewUrl);
        });
        actions.appendChild(play);
        if (t.url) {
          var spot = el("a", null, "Spotify");
          spot.href = t.url;
          spot.rel = "noopener";
          actions.appendChild(spot);
        }
        var apple = el("a", null, "Apple");
        apple.hidden = !t.appleUrl;
        if (t.appleUrl) apple.href = t.appleUrl;
        apple.rel = "noopener";
        actions.appendChild(apple);
        li.appendChild(art);
        li.appendChild(body);
        li.appendChild(actions);
        recentList.appendChild(li);

        if (!t.previewUrl) {
          fillAppleSample(t).then(function () {
            if (t.previewUrl) {
              play.hidden = false;
            }
            if (t.appleUrl) {
              apple.hidden = false;
              apple.href = t.appleUrl;
            }
          });
        }
      });
    };

    document.addEventListener("np:update", function (e) {
      if (e.detail && e.detail.recent) paintRecent(e.detail.recent);
      else if (e.detail && e.detail.mode === "crate") paintRecent([]);
    });
    if (window.siteNowPlaying && window.siteNowPlaying()) {
      var cur = window.siteNowPlaying();
      if (cur.recent) paintRecent(cur.recent);
      else if (cur.mode === "crate") paintRecent([]);
    }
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
