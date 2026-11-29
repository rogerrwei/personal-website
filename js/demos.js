(() => {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wait = (ms) => new Promise((r) => setTimeout(r, still.matches ? Math.min(ms, 120) : ms));
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function whenVisible(node, cb) {
    let on = false;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        on = entries[0].isIntersecting;
        cb(on);
      }).observe(node);
    } else cb(true);
    return () => on && !document.hidden;
  }

  /* Marvin: scripted voice console */

  function marvin(root) {
    const asks = [
      {
        you: "Marvin, play some Radiohead.",
        reply: "Playing Weird Fishes. Brain the size of a planet, and I'm a jukebox.",
        action: "Spotify ▸ Weird Fishes / Arpeggi · Radiohead",
      },
      {
        you: "Add “finish the lab report” to today’s note.",
        reply: "Added. I'll remember it for you. Someone has to.",
        action: "Obsidian ▸ Daily note ▸ - [ ] finish the lab report",
      },
      {
        you: "Who wrote The Society of Mind?",
        reply: "Marvin Minsky, 1986. Excellent first name.",
        action: "Web search ▸ 3 sources read",
      },
      {
        you: "Give me 25 minutes of focus.",
        reply: "Timer's running and notifications are muted. Not that anyone calls.",
        action: "Focus ▸ 25:00 · notifications off",
      },
    ];
    const brains = {
      local: { name: "Qwen3 4B, on this computer", think: 900 },
      cloud: { name: "Your Claude, Grok or ChatGPT key", think: 1300 },
    };
    let brain = "local";
    let busy = false;

    const wave = root.querySelector(".mv-wave");
    for (let i = 0; i < 28; i++) wave.append(el("i"));
    const bars = Array.from(wave.children);
    const steps = Object.fromEntries(Array.from(root.querySelectorAll("[data-step]")).map((s) => [s.dataset.step, s]));
    const brainName = root.querySelector("[data-brain-name]");
    const log = root.querySelector("[data-mv-log]");
    const buttons = Array.from(root.querySelectorAll("[data-ask]"));

    let waveTimer = 0;
    function waveOn(level) {
      clearInterval(waveTimer);
      if (!level || still.matches) {
        bars.forEach((b) => (b.style.transform = level ? "scaleY(0.35)" : ""));
        return;
      }
      waveTimer = setInterval(() => {
        bars.forEach((b) => (b.style.transform = `scaleY(${(0.12 + Math.random() * level).toFixed(2)})`));
      }, 90);
    }

    function stage(name) {
      const order = ["listen", "hear", "think", "speak"];
      const at = order.indexOf(name);
      order.forEach((k, i) => {
        steps[k].classList.toggle("is-on", i === at);
        steps[k].classList.toggle("is-done", at > -1 && i < at);
      });
    }

    async function type(node, text, speed) {
      if (still.matches) {
        node.textContent = text;
        return;
      }
      for (let i = 1; i <= text.length; i++) {
        node.textContent = text.slice(0, i);
        await wait(speed);
      }
    }

    function bubble(cls) {
      const li = el("li", cls);
      log.append(li);
      while (log.children.length > 6) log.firstElementChild.remove();
      log.scrollTop = log.scrollHeight;
      return li;
    }

    async function run(ask) {
      if (busy) return;
      busy = true;
      buttons.forEach((b) => (b.disabled = true));
      log.querySelector(".is-hint")?.remove();

      stage("listen");
      waveOn(0.9);
      const you = bubble("is-you");
      await type(you, ask.you, 32);
      await wait(300);

      stage("hear");
      waveOn(0);
      await wait(650);

      stage("think");
      await wait(brains[brain].think);

      stage("speak");
      waveOn(0.75);
      const me = bubble("");
      const words = el("span");
      me.append(words);
      await type(words, ask.reply, 24);
      waveOn(0);
      me.append(el("span", "mv-action", ask.action));
      log.scrollTop = log.scrollHeight;

      stage("");
      Object.values(steps).forEach((s) => s.classList.add("is-done"));
      await wait(500);
      Object.values(steps).forEach((s) => s.classList.remove("is-done"));
      busy = false;
      buttons.forEach((b) => (b.disabled = false));
    }

    buttons.forEach((b) => b.addEventListener("click", () => run(asks[+b.dataset.ask])));
    root.querySelectorAll("[data-brain]").forEach((b) =>
      b.addEventListener("click", () => {
        brain = b.dataset.brain;
        root.querySelectorAll("[data-brain]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
        brainName.textContent = brains[brain].name;
      })
    );
  }

  /* Lithium: menu bar limits with an accelerated clock */

  function lithium(root) {
    const start = () => [
      { host: "youtube.com", limit: 30, left: 25 },
      { host: "reddit.com", limit: 20, left: 0 },
      { host: "x.com", limit: 15, left: 10 },
    ];
    let sites = start();
    let active = "youtube.com";
    let addMins = 15;
    let minutes = 0;

    const icon = root.querySelector(".li-icon");
    const pop = root.querySelector(".li-pop");
    const list = root.querySelector("[data-li-sites]");
    const url = root.querySelector("[data-li-url]");
    const page = root.querySelector("[data-li-page]");
    const clock = root.querySelector("[data-li-clock]");
    const form = root.querySelector("[data-li-add]");
    const input = form.querySelector("input");
    const out = root.querySelector("[data-li-mins]");

    function setOpen(open) {
      pop.dataset.open = String(open);
      icon.setAttribute("aria-expanded", String(open));
      pop.inert = !open;
    }

    function leftText(s) {
      return s.left > 0 ? `${s.left} min left` : "0 min · blocked for today";
    }

    function render() {
      list.replaceChildren(
        ...sites.map((s) => {
          const li = el("li");
          const b = el("button", "li-site");
          b.type = "button";
          b.setAttribute("aria-pressed", String(s.host === active));
          b.classList.toggle("is-out", s.left <= 0);
          b.classList.toggle("is-low", s.left > 0 && s.left <= 5);
          b.append(el("span", "li-name", s.host), el("span", "li-left", leftText(s)));
          const meter = el("span", "li-meter");
          const fill = el("span");
          fill.style.transform = `scaleX(${Math.max(0, s.left / s.limit).toFixed(3)})`;
          meter.append(fill);
          b.append(meter);
          b.addEventListener("click", () => {
            active = s.host;
            setOpen(false);
            render();
          });
          li.append(b);
          return li;
        })
      );
      paint();
    }

    function paint() {
      const s = sites.find((x) => x.host === active);
      url.textContent = s ? s.host : "newtab";
      page.classList.toggle("is-blocked", !!s && s.left <= 0);
      if (!s) {
        page.replaceChildren(el("strong", "", "New tab"), el("span", "", "Pick a site from the Li menu."));
      } else if (s.left <= 0) {
        page.replaceChildren(
          el("strong", "", "Site Blocked for the day"),
          el("span", "", `${s.host} is out of time. Lithium will let you back in tomorrow.`)
        );
      } else {
        page.replaceChildren(
          el("strong", "", s.host),
          el("span", "", `Lithium is counting: ${s.left} min left today.`),
          el("span", "", "Time only counts on the tab you are looking at.")
        );
      }
      const h = 9 + Math.floor((41 + minutes) / 60);
      const m = (41 + minutes) % 60;
      clock.textContent = `${((h - 1) % 12) + 1}:${String(m).padStart(2, "0")}`;
    }

    const live = whenVisible(root, () => {});
    setInterval(() => {
      if (!live()) return;
      const s = sites.find((x) => x.host === active);
      if (!s || s.left <= 0) return;
      s.left -= 1;
      minutes += 1;
      render();
    }, 1000);

    icon.addEventListener("click", () => setOpen(pop.dataset.open !== "true"));
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && pop.dataset.open === "true") {
        setOpen(false);
        icon.focus();
      }
    });
    root.querySelectorAll("[data-li-step]").forEach((b) =>
      b.addEventListener("click", () => {
        addMins = Math.min(240, Math.max(5, addMins + +b.dataset.liStep));
        out.textContent = `${addMins} min`;
      })
    );
    input.addEventListener("input", () => input.setCustomValidity(""));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const host = input.value
        .trim()
        .toLowerCase()
        .replace(/^[a-z]+:\/\//, "")
        .replace(/^www\./, "")
        .split(/[/?#]/)[0];
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) {
        input.setCustomValidity("Type a website, like twitch.tv");
        input.reportValidity();
        return;
      }
      const found = sites.find((s) => s.host === host);
      if (found) Object.assign(found, { limit: addMins, left: addMins });
      else sites = [...sites, { host, limit: addMins, left: addMins }].slice(-5);
      input.value = "";
      render();
    });
    root.querySelector("[data-li-reset]").addEventListener("click", () => {
      sites = sites.map((s) => ({ ...s, left: s.limit }));
      minutes = 0;
      render();
    });

    setOpen(true);
    render();
  }

  /* Group Four: tabs sorted by what they are for */

  function groupFour(root) {
    const groups = {
      School: "#1a73e8",
      Music: "#d93025",
      Code: "#188038",
      Debate: "#c26401",
    };
    const tabs = [
      { t: "AP Bio: Unit 4 notes", l: "D", f: "#4285f4", g: "School" },
      { t: "Khan Academy: cellular respiration", l: "K", f: "#14a37f", g: "School" },
      { t: "Quizlet: APUSH chapter 12", l: "Q", f: "#4255ff", g: "School" },
      { t: "Weird Fishes / Arpeggi · YouTube", l: "▶", f: "#e62117", g: "Music" },
      { t: "Spotify: Liked Songs", l: "S", f: "#1aa34a", g: "Music" },
      { t: "MuseScore: Clair de Lune", l: "M", f: "#2b2b2b", g: "Music" },
      { t: "RizzyRoger/marvin · GitHub", l: "G", f: "#24292f", g: "Code" },
      { t: "asyncio.gather · Stack Overflow", l: "S", f: "#d9661a", g: "Code" },
      { t: "llama.cpp RPC README", l: "L", f: "#6e40c9", g: "Code" },
      { t: "Debate case: first draft", l: "D", f: "#b58100", g: "Debate" },
      { t: "Topic analysis packet", l: "T", f: "#0b3d91", g: "Debate" },
    ];
    const list = root.querySelector("[data-gf-tabs]");
    const status = root.querySelector("[data-gf-status]");
    const groupBtn = root.querySelector("[data-gf-group]");
    const scrambleBtn = root.querySelector("[data-gf-scramble]");

    const nodes = tabs.map((tab) => {
      const li = el("li", "gf-tab");
      const ico = el("span", "gf-ico", tab.l);
      ico.style.setProperty("--f", tab.f);
      ico.setAttribute("aria-hidden", "true");
      li.append(ico, el("span", "", tab.t));
      li.title = tab.t;
      return { tab, li };
    });

    function shuffled() {
      const a = nodes.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      for (let i = 1; i < a.length; i++) {
        if (a[i].tab.g === a[i - 1].tab.g && i + 1 < a.length) [a[i], a[i + 1]] = [a[i + 1], a[i]];
      }
      return a;
    }

    function flip(build) {
      const before = new Map(nodes.map((n) => [n.li, n.li.getBoundingClientRect()]));
      build();
      if (still.matches) return;
      nodes.forEach(({ li }) => {
        const a = before.get(li);
        const b = li.getBoundingClientRect();
        const dx = a.left - b.left;
        const dy = a.top - b.top;
        if (!dx && !dy) return;
        li.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      });
      list.querySelectorAll(".gf-group").forEach((h, i) =>
        h.animate([{ opacity: 0, transform: "translateX(-6px)" }, { opacity: 1, transform: "none" }], {
          duration: 300,
          delay: 200 + i * 60,
          fill: "backwards",
        })
      );
    }

    function messy() {
      flip(() => {
        list.replaceChildren(
          ...shuffled().map(({ li }) => {
            li.style.removeProperty("--c");
            return li;
          })
        );
      });
      status.textContent = `${tabs.length} tabs, zero organization. Press Group tabs.`;
      groupBtn.disabled = false;
    }

    async function group() {
      groupBtn.disabled = true;
      scrambleBtn.disabled = true;
      status.textContent = "Reading tab titles and asking Grok what each one is for…";
      await wait(900);
      flip(() => {
        const out = [];
        Object.entries(groups).forEach(([name, color]) => {
          const members = nodes.filter((n) => n.tab.g === name);
          const head = el("li", "gf-group");
          const chip = el("b", "", name);
          head.style.setProperty("--c", color);
          head.append(chip, el("span", "", String(members.length)));
          out.push(head);
          members.forEach(({ li }) => {
            li.style.setProperty("--c", color);
            out.push(li);
          });
        });
        list.replaceChildren(...out);
      });
      status.textContent = `Sorted ${tabs.length} tabs into 4 groups by what they're for, not which site they're on.`;
      scrambleBtn.disabled = false;
    }

    groupBtn.addEventListener("click", group);
    scrambleBtn.addEventListener("click", messy);
    list.replaceChildren(...shuffled().map((n) => n.li));
    status.textContent = `${tabs.length} tabs, zero organization. Press Group tabs.`;
  }

  /* SlashCompute: one model split across the pool */

  function slashCompute(root) {
    const LAYERS = 32;
    const GFLOP_PER_LAYER = 0.44;
    const colors = ["#d6ff00", "#f2f2f0", "#ff4d3a", "#b7b3aa"];
    const prompts = [
      "Each computer holds a slice of the model's layers. Every token walks through the slices in order, like a bucket brigade, so no single machine needs the whole model in memory.",
      "Loyal, smart, and fully convinced the mailman is a threat.",
      "Idle Mac at night / its memory, lent away / now it thinks for us",
    ];
    const nodes = Array.from(root.querySelectorAll(".sc-node")).map((b, i) => ({
      b,
      ram: +b.dataset.ram,
      speed: +b.dataset.speed,
      color: colors[i % colors.length],
      on: true,
      layers: [0, 0],
      flops: 0,
      screen: b.querySelector(".sc-screen"),
      earned: b.querySelector(".sc-flops"),
    }));
    nodes.forEach((n) => n.b.style.setProperty("--c", n.color));
    const split = root.querySelector("[data-sc-split]");
    const legend = root.querySelector("[data-sc-legend]");
    const out = root.querySelector("[data-sc-out]");
    const tps = root.querySelector("[data-sc-tps]");
    const pool = root.querySelector("[data-sc-pool]");
    const wire = root.querySelector(".sc-wire");
    const packet = root.querySelector(".sc-packet");
    const asks = Array.from(root.querySelectorAll("[data-sc-ask]"));
    let running = false;

    function plan() {
      const live = nodes.filter((n) => n.on);
      const total = live.reduce((s, n) => s + n.ram, 0);
      const raw = live.map((n) => (n.ram / total) * LAYERS);
      const counts = raw.map((r) => Math.max(1, Math.floor(r)));
      let spare = LAYERS - counts.reduce((s, c) => s + c, 0);
      const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
      for (let k = 0; spare > 0; k = (k + 1) % order.length, spare--) counts[order[k][1]]++;
      for (let k = order.length - 1; spare < 0; k = (k - 1 + order.length) % order.length) {
        const i = order[k][1];
        if (counts[i] > 1) {
          counts[i]--;
          spare++;
        }
      }
      let at = 0;
      nodes.forEach((n) => {
        n.screen.textContent = "off";
        n.count = 0;
      });
      live.forEach((n, i) => {
        n.count = counts[i];
        n.layers = [at, at + counts[i] - 1];
        at += counts[i];
        n.screen.textContent = `L${n.layers[0]}–${n.layers[1]}`;
      });
      split.replaceChildren(
        ...live.map((n) => {
          const s = el("span");
          s.style.setProperty("--n", n.count);
          s.style.setProperty("--c", n.color);
          return s;
        })
      );
      pool.textContent = `${live.length} computer${live.length > 1 ? "s" : ""} · ${total} GB pooled`;
      const ms = tokenMs();
      tps.textContent = `about ${(1000 / ms).toFixed(1)} tokens/s`;
    }

    function hopMs(n) {
      return (n.count / n.speed) * 9 + 18;
    }
    function tokenMs() {
      return nodes.filter((n) => n.on).reduce((s, n) => s + hopMs(n), 0);
    }

    function packetTo(n) {
      if (!wire.offsetParent) return;
      const w = wire.getBoundingClientRect();
      const r = n.screen.getBoundingClientRect();
      packet.style.transform = `translateX(${r.left + r.width / 2 - w.left - 5}px)`;
    }

    async function run(text) {
      if (running) return;
      running = true;
      asks.forEach((a) => (a.disabled = true));
      nodes.forEach((n) => (n.b.disabled = true));
      out.textContent = "";
      packet.style.opacity = "1";
      const words = text.split(/(\s+)/).filter(Boolean);
      const live = nodes.filter((n) => n.on);
      for (const word of words) {
        if (/^\s+$/.test(word)) {
          out.textContent += word;
          continue;
        }
        for (const n of live) {
          packetTo(n);
          n.b.classList.add("is-busy");
          await wait(hopMs(n));
          n.b.classList.remove("is-busy");
          n.flops += n.count * GFLOP_PER_LAYER;
          n.earned.textContent = `${n.flops.toFixed(1)} GFLOPs earned`;
        }
        out.textContent += word;
      }
      packet.style.opacity = "0";
      running = false;
      asks.forEach((a) => (a.disabled = false));
      nodes.forEach((n) => (n.b.disabled = false));
    }

    nodes.forEach((n) =>
      n.b.addEventListener("click", () => {
        if (n.on && nodes.filter((x) => x.on).length === 1) {
          legend.textContent = "Somebody has to hold the model. The last computer stays in.";
          return;
        }
        n.on = !n.on;
        n.b.setAttribute("aria-pressed", String(n.on));
        legend.textContent = n.on
          ? `${n.b.querySelector(".sc-name").textContent} joined. Layers re-split by memory.`
          : `${n.b.querySelector(".sc-name").textContent} left the pool. Its layers moved to the others.`;
        plan();
      })
    );
    asks.forEach((a) => a.addEventListener("click", () => run(prompts[+a.dataset.scAsk])));
    plan();
  }

  const demos = { marvin, lithium, "group-four": groupFour, slashcompute: slashCompute };
  document.querySelectorAll("[data-demo]").forEach((root) => demos[root.dataset.demo]?.(root));
})();
