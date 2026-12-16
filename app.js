(() => {
  "use strict";

  const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canObserve = "IntersectionObserver" in window;

  /* ---------------------------------------------------------
     1. P2 Franka 시뮬레이션 기준선: 800개 점 격자 생성
     --------------------------------------------------------- */
  const CONDITIONS = [
    ["base", "기본"],
    ["lighting", "조명 변화"],
    ["distractors", "방해물"],
    ["unseen_placement", "처음 보는 배치"],
  ];
  const METHODS = [
    ["rule_oracle", "규칙 기반"],
    ["act", "ACT"],
  ];
  const GRID = 10;
  const PITCH = 10;
  const RADIUS = 3.6;

  function loadTrialsData() {
    const el = document.getElementById("trials-data");
    if (!el) return null;
    try {
      const parsed = JSON.parse(el.textContent || "{}");
      window.TRIALS = parsed;
      return parsed;
    } catch {
      return null;
    }
  }

  function createTrialGrid(bits, label) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const wins = [...bits].filter((b) => b === "1").length;
    svg.setAttribute("viewBox", `0 0 ${GRID * PITCH} ${GRID * PITCH}`);
    svg.setAttribute("class", "trial-grid");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `${label}: 100회 중 ${wins}회 성공`);
    [...bits].forEach((b, i) => {
      const c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", String((i % GRID) * PITCH + PITCH / 2));
      c.setAttribute("cy", String(Math.floor(i / GRID) * PITCH + PITCH / 2));
      c.setAttribute("r", String(RADIUS));
      c.setAttribute("class", b === "1" ? "ok" : "miss");
      c.style.setProperty("--i", String(i));
      svg.appendChild(c);
    });
    return { svg, wins };
  }

  function buildTrials() {
    const trials = loadTrialsData();
    const table = document.getElementById("trials");
    if (!trials || !table) return;
    const tbody = table.querySelector("tbody");
    if (!tbody) return;

    const frag = document.createDocumentFragment();
    for (const [condKey, condName] of CONDITIONS) {
      const row = document.createElement("tr");
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = condName;
      row.appendChild(th);

      for (const [methodKey, methodName] of METHODS) {
        const bits = trials[`${methodKey}/${condKey}`];
        const td = document.createElement("td");
        const cell = document.createElement("div");
        cell.className = "trial-cell";
        const { svg, wins } = createTrialGrid(bits, `${condName}, ${methodName}`);
        const count = document.createElement("span");
        count.className = "trial-count mono";
        count.textContent = `${wins}/100`;
        count.setAttribute("aria-hidden", "true");
        cell.append(svg, count);
        td.appendChild(cell);
        row.appendChild(td);
      }
      frag.appendChild(row);
    }

    tbody.textContent = "";
    tbody.appendChild(frag);

    if (reduceMotionQuery.matches || !canObserve) {
      table.classList.add("is-run");
      return;
    }

    document.documentElement.classList.add("js-anim");
    const runTrials = () => table.classList.add("is-run");
    const rect = table.getBoundingClientRect();
    if (rect.top < window.innerHeight) {
      runTrials();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting || e.boundingClientRect.top < window.innerHeight)) {
          runTrials();
          io.disconnect();
        }
      },
      { threshold: 0.05 }
    );
    io.observe(table);
  }

  /* ---------------------------------------------------------
     2. 대표 사례 탐색 탭 (키보드 + ARIA + No-JS 안전 폴백)
     --------------------------------------------------------- */
  function setupShowcase() {
    const root = document.querySelector("[data-showcase]");
    if (!root) return;
    const tabs = [...root.querySelectorAll('[role="tab"]')];
    const panels = [...root.querySelectorAll('[role="tabpanel"]')];
    if (!tabs.length || tabs.length !== panels.length) return;

    function activate(index, moveFocus = false) {
      const safeIndex = (index + tabs.length) % tabs.length;
      tabs.forEach((tab, i) => {
        const active = i === safeIndex;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
      });
      panels.forEach((panel, i) => {
        panel.hidden = i !== safeIndex;
      });
      if (moveFocus) tabs[safeIndex].focus();
    }

    // 초기화: 첫 번째 탭만 표시 (JS 미동작 시에는 HTML 원본대로 3개 모두 보임)
    activate(0, false);

    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => activate(i, false));
      tab.addEventListener("keydown", (event) => {
        switch (event.key) {
          case "ArrowDown":
          case "ArrowRight":
            event.preventDefault();
            activate(i + 1, true);
            break;
          case "ArrowUp":
          case "ArrowLeft":
            event.preventDefault();
            activate(i - 1, true);
            break;
          case "Home":
            event.preventDefault();
            activate(0, true);
            break;
          case "End":
            event.preventDefault();
            activate(tabs.length - 1, true);
            break;
          default:
            break;
        }
      });
    });
  }

  /* ---------------------------------------------------------
     3. 애니메이션 WebP 멈춤 / 다시 재생 토글
     --------------------------------------------------------- */
  function setupMotionToggles() {
    const buttons = [...document.querySelectorAll(".motion-toggle")];
    for (const button of buttons) {
      const figure = button.closest("figure");
      const img = figure ? figure.querySelector("img[data-still]") : null;
      if (!img) continue;
      const animatedSrc = img.getAttribute("src");
      const stillSrc = img.dataset.still;
      if (!animatedSrc || !stillSrc) continue;

      button.addEventListener("click", () => {
        const paused = button.getAttribute("aria-pressed") === "true";
        const nextPaused = !paused;
        img.setAttribute("src", nextPaused ? stillSrc : animatedSrc);
        button.setAttribute("aria-pressed", String(nextPaused));
        button.textContent = nextPaused ? "다시 재생" : "움직임 멈추기";
      });
    }
  }

  /* ---------------------------------------------------------
     4. 상단 내비게이션 현재 섹션 표시 (Scroll Spy)
     --------------------------------------------------------- */
  function setupNavSpy() {
    if (!canObserve) return;
    const navLinks = [...document.querySelectorAll(".site-nav a[href^='#']")];
    if (!navLinks.length) return;

    const linkById = new Map(navLinks.map((a) => [a.getAttribute("href").slice(1), a]));

    function setActive(id) {
      for (const a of linkById.values()) a.removeAttribute("aria-current");
      if (id && linkById.has(id)) {
        linkById.get(id).setAttribute("aria-current", "true");
      }
    }

    const targets = [
      ["showcase", document.getElementById("showcase")],
      ["so101", document.getElementById("so101")],
      ["omniscan", document.getElementById("omniscan")],
      ["pose", document.getElementById("pose")],
      ["usb", document.getElementById("usb")],
      ["usb", document.getElementById("traffic")],
      ["archive-2022", document.getElementById("archive-2022")],
      [null, document.querySelector(".closing")],
    ].filter(([, el]) => Boolean(el));

    const sectionMap = new Map(targets.map(([key, el]) => [el, key]));

    const spy = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          setActive(sectionMap.get(entry.target));
        }
      },
      { rootMargin: "-30% 0px -60% 0px" }
    );

    for (const [, el] of targets) spy.observe(el);
  }

  buildTrials();
  setupShowcase();
  setupMotionToggles();
  setupNavSpy();
})();
