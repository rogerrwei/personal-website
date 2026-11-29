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

  /* Listening: the turntable follows Spotify unless a crate album is put on */

  var deck = document.querySelector("[data-deck]");
  if (deck) {
    var live = null;
    var manual = null;
    var dLabel = deck.querySelector("[data-deck-label]");
    var dTitle = deck.querySelector("[data-deck-title]");
    var dArtist = deck.querySelector("[data-deck-artist]");
    var dArt = deck.querySelector("[data-deck-art]");
    var dOpen = deck.querySelector("[data-deck-open]");
    var dLive = deck.querySelector("[data-deck-live]");

    var paintDeck = function () {
      var s = null;
      if (manual) {
        s = { label: "On the turntable, from the crate", title: manual.title, artist: manual.artist + " · " + manual.year, art: manual.art, url: "", spin: true };
      } else if (live) {
        var extra = live.album && live.album !== live.title ? " · " + live.album : "";
        s = { label: live.label, title: live.title, artist: live.artist + extra, art: live.art, url: live.url, spin: live.mode !== "recent" };
      }
      if (!s) return;
      dLabel.textContent = s.label;
      dTitle.textContent = s.title;
      dArtist.textContent = s.artist;
      if (s.art && dArt.getAttribute("src") !== s.art) dArt.setAttribute("src", s.art);
      dOpen.hidden = !s.url;
      if (s.url) dOpen.href = s.url;
      dLive.hidden = !(manual && live && live.mode !== "crate");
      deck.classList.toggle("is-spinning", s.spin);
      deck.classList.toggle("is-manual", !!manual);
    };

    document.addEventListener("np:update", function (e) {
      live = e.detail;
      paintDeck();
    });
    if (window.siteNowPlaying && window.siteNowPlaying()) {
      live = window.siteNowPlaying();
      paintDeck();
    }
    window.deckPlay = function (album) {
      manual = album;
      paintDeck();
      var r = deck.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight * 0.6) deck.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" });
    };
    dLive.addEventListener("click", function () {
      manual = null;
      paintDeck();
    });
  }

  /* Listening: the crate */

  var crate = document.querySelector("[data-crate]");
  if (crate) {
    var sleeveList = crate.querySelector(".crate-sleeves");
    var caption = document.querySelector("[data-crate-caption]");
    var prev = document.querySelector("[data-crate-prev]");
    var next = document.querySelector("[data-crate-next]");
    var albums = [];
    var current = 0;

    var index = document.querySelector("[data-crate-index]");
    var play = document.querySelector("[data-crate-play]");

    var show = function (i, announce) {
      if (!albums.length) return;
      current = (i + albums.length) % albums.length;
      var items = sleeveList.children;
      for (var k = 0; k < items.length; k++) {
        var off = k - current;
        var near = Math.max(-4, Math.min(4, off));
        items[k].style.setProperty("--off", near);
        items[k].style.setProperty("--dist", Math.abs(near));
        items[k].classList.toggle("is-up", off === 0);
        items[k].classList.toggle("is-far", Math.abs(off) > 3);
      }
      if (index) {
        var picks = index.querySelectorAll("button");
        for (var p = 0; p < picks.length; p++) picks[p].setAttribute("aria-pressed", p === current ? "true" : "false");
      }
      var a = albums[current];
      if (caption) caption.textContent = a.title + " · " + a.artist + " · " + a.year;
      if (announce !== false && history.replaceState) history.replaceState(null, "", "#" + a.slug);
    };

    window.siteAlbums().then(function (list) {
      albums = list;
      sleeveList.textContent = "";
      list.forEach(function (a, i) {
        var li = el("li", "sleeve");
        li.id = a.slug;
        var img = el("img");
        img.src = a.art;
        img.alt = "";
        img.width = 600;
        img.height = 600;
        img.draggable = false;
        li.appendChild(img);
        li.addEventListener("click", function () {
          if (!moved) show(i);
        });
        sleeveList.appendChild(li);

        if (index) {
          var item = el("li");
          var b = el("button", "crate-pick");
          b.type = "button";
          var thumb = el("img");
          thumb.src = a.art;
          thumb.alt = "";
          thumb.width = 120;
          thumb.height = 120;
          thumb.loading = "lazy";
          b.appendChild(thumb);
          b.appendChild(el("span", null, a.title));
          b.appendChild(el("small", null, a.artist));
          b.addEventListener("click", function () {
            show(i);
          });
          item.appendChild(b);
          index.appendChild(item);
        }
      });
      var start = 0;
      var hash = location.hash.replace("#", "");
      list.forEach(function (a, i) {
        if (a.slug === hash) start = i;
      });
      show(start, false);
    });

    if (prev)
      prev.addEventListener("click", function () {
        show(current - 1);
      });
    if (next)
      next.addEventListener("click", function () {
        show(current + 1);
      });
    window.addEventListener("hashchange", function () {
      var slug = location.hash.replace("#", "");
      albums.forEach(function (a, i) {
        if (a.slug === slug) show(i, false);
      });
    });
    if (play)
      play.addEventListener("click", function () {
        if (albums.length && window.deckPlay) window.deckPlay(albums[current]);
      });
    crate.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") {
        show(current + 1);
        e.preventDefault();
      } else if (e.key === "ArrowLeft") {
        show(current - 1);
        e.preventDefault();
      }
    });

    var startX = null;
    var moved = 0;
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
