// Capa de anotación para los decks HyperFrames (clase presencial o virtual).
// build.mjs lo copia a assets/ y la composición lo carga solo en vivo. Dibuja sobre el lienzo de 1920x1080 de la
// composición, así los trazos escalan con la diapositiva en cualquier pantalla.
//
// Teclas:  L láser · D lápiz · R resaltador · S foco · B pizarra en blanco
//          1 2 3 color · Ctrl+Z deshacer · C borrar la diapositiva · Esc volver al modo normal
// Las flechas siguen avanzando y retrocediendo con cualquier herramienta activa.
// Cada diapositiva guarda sus trazos: al volver a ella aparecen otra vez.
(function annotate() {
  const W = 1920, H = 1080;
  const COLORS = [
    { name: "Rojo", value: "#e0242e" },
    { name: "Azul", value: "#1f5fd1" },
    { name: "Negro", value: "#1f1a1d" },
  ];
  const MARKER = "#ffd000";
  const TOOLS = {
    laser: { key: "l", label: "Puntero láser (L)" },
    pen: { key: "d", label: "Lápiz (D)" },
    marker: { key: "r", label: "Resaltador (R)" },
    spot: { key: "s", label: "Foco: arrastra un rectángulo (S)" },
  };

  // ── Estado ──────────────────────────────────────────────────────────────
  let tool = null;          // null = modo normal (la diapositiva recibe los clics)
  let color = 0;
  let board = false;        // pizarra en blanco encima de la diapositiva
  let slideIdx = -1;
  const pages = new Map();  // clave de página -> { strokes: [], spot: null }
  let drawing = null;       // trazo o rectángulo en curso
  const trail = [];         // puntos recientes del láser
  let laserPos = null;

  const pageKey = () => (board ? "b" : "s") + slideIdx;
  const page = () => {
    const k = pageKey();
    if (!pages.has(k)) pages.set(k, { strokes: [], spot: null });
    return pages.get(k);
  };

  // ── Capas ───────────────────────────────────────────────────────────────
  const css = document.createElement("style");
  css.textContent = `
    #ann { position: absolute; inset: 0; width: ${W}px; height: ${H}px; z-index: 2147483000; pointer-events: none; }
    #ann > * { position: absolute; inset: 0; width: ${W}px; height: ${H}px; }
    #ann-board { background: #ffffff; display: none; }
    #ann-board.on { display: block; }
    #ann-board::after { content: "Pizarra"; position: absolute; bottom: 48px; left: 120px; font: 600 26px/1 system-ui, sans-serif; letter-spacing: 0.14em; color: #b9b0b4; text-transform: uppercase; }
    #ann-input { pointer-events: none; touch-action: none; }
    #ann.active #ann-input { pointer-events: auto; cursor: crosshair; }
    #ann.tool-laser #ann-input { cursor: none; }
    #ann-bar { position: absolute; inset: auto; top: 50%; right: 24px; left: auto; bottom: auto; width: auto; height: auto;
      transform: translate(140%, -50%); transition: transform 0.25s ease; pointer-events: auto;
      display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 10px; border-radius: 22px;
      background: rgba(31, 26, 29, 0.9); box-shadow: 0 10px 34px rgba(0, 0, 0, 0.28); font-family: system-ui, sans-serif; }
    #ann-bar.show { transform: translate(0, -50%); }
    #ann-bar button { width: 60px; height: 60px; border: 0; border-radius: 16px; background: transparent; color: #f3eef0;
      display: grid; place-items: center; cursor: pointer; }
    #ann-bar button:hover { background: rgba(255, 255, 255, 0.12); }
    #ann-bar button.on { background: #910048; }
    #ann-bar button svg { width: 32px; height: 32px; }
    #ann-bar .sep { width: 40px; height: 2px; margin: 4px 0; background: rgba(255, 255, 255, 0.18); border-radius: 1px; }
    #ann-bar .dot { width: 30px; height: 30px; border-radius: 50%; }
    #ann-bar button.color.on { background: rgba(255, 255, 255, 0.2); }
    #ann-hot { position: absolute; inset: 0 0 0 auto; left: auto; width: 70px; height: ${H}px; pointer-events: auto; background: transparent; }
    #ann.active #ann-hot { pointer-events: none; }
  `;
  document.head.appendChild(css);

  const root = document.createElement("div");
  root.id = "ann";
  root.innerHTML = `
    <div id="ann-board"></div>
    <canvas id="ann-ink" width="${W}" height="${H}"></canvas>
    <canvas id="ann-spot" width="${W}" height="${H}"></canvas>
    <canvas id="ann-input" width="${W}" height="${H}"></canvas>
    <div id="ann-hot"></div>
    <div id="ann-bar"></div>`;
  document.body.appendChild(root);
  const boardEl = root.querySelector("#ann-board");
  const ink = root.querySelector("#ann-ink").getContext("2d");
  const spot = root.querySelector("#ann-spot").getContext("2d");
  const inputCanvas = root.querySelector("#ann-input");
  const top = inputCanvas.getContext("2d");
  const bar = root.querySelector("#ann-bar");
  const hot = root.querySelector("#ann-hot");

  // ── Barra de herramientas ───────────────────────────────────────────────
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    laser: icon('<circle cx="12" cy="12" r="3.2" fill="currentColor"/><circle cx="12" cy="12" r="7.5" opacity=".45"/>'),
    pen: icon('<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z"/><path d="M14 7l3 3"/>'),
    marker: icon('<path d="M9 15l-4 4h6l2-2"/><path d="M9 15l7.5-7.5a2.1 2.1 0 0 1 3 3L12 18z"/><path d="M4 21h16" opacity=".5"/>'),
    spot: icon('<rect x="3.5" y="3.5" width="17" height="17" rx="2" opacity=".45"/><rect x="7.5" y="8" width="9" height="8" rx="1.5"/>'),
    board: icon('<rect x="3" y="4" width="18" height="13" rx="1.5"/><path d="M9 21l3-4 3 4"/>'),
    undo: icon('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    clear: icon('<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/>'),
    close: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  };
  const btn = (id, title, html, cls = "") =>
    `<button type="button" data-a="${id}" title="${title}" aria-label="${title}" class="${cls}">${html}</button>`;
  bar.innerHTML =
    Object.entries(TOOLS).map(([id, t]) => btn(id, t.label, ICONS[id])).join("") +
    btn("board", "Pizarra en blanco (B)", ICONS.board) +
    `<div class="sep"></div>` +
    COLORS.map((c, i) => btn("c" + i, `${c.name} (${i + 1})`, `<span class="dot" style="background:${c.value}"></span>`, "color")).join("") +
    `<div class="sep"></div>` +
    btn("undo", "Deshacer (Ctrl+Z)", ICONS.undo) +
    btn("clear", "Borrar esta diapositiva (C)", ICONS.clear) +
    btn("close", "Volver al modo normal (Esc)", ICONS.close);

  bar.addEventListener("pointerdown", (e) => e.stopPropagation());
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const a = b.dataset.a;
    if (TOOLS[a]) setTool(tool === a ? null : a);
    else if (a === "board") toggleBoard();
    else if (a[0] === "c" && a.length === 2) setColor(Number(a[1]));
    else if (a === "undo") undo();
    else if (a === "clear") clearPage();
    else if (a === "close") { setTool(null); if (board) toggleBoard(); }
    b.blur();
  });

  // La barra aparece al acercar el puntero al borde derecho y queda visible con una herramienta activa.
  let hideTimer = null;
  const showBar = () => { clearTimeout(hideTimer); bar.classList.add("show"); };
  const hideBarSoon = () => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (!tool && !board) bar.classList.remove("show"); }, 1600);
  };
  hot.addEventListener("pointerenter", showBar);
  hot.addEventListener("pointerleave", hideBarSoon);
  bar.addEventListener("pointerenter", showBar);
  bar.addEventListener("pointerleave", hideBarSoon);

  function refreshBar() {
    bar.querySelectorAll("button").forEach((b) => {
      const a = b.dataset.a;
      b.classList.toggle("on", a === tool || (a === "board" && board) || a === "c" + color);
    });
    root.className = (tool ? "active tool-" + tool : "");
    if (tool || board) showBar(); else hideBarSoon();
  }

  function setTool(t) {
    tool = t;
    drawing = null;
    laserPos = null;
    trail.length = 0;
    top.clearRect(0, 0, W, H);
    refreshBar();
  }
  function setColor(i) { color = i; if (tool !== "pen") setTool("pen"); else refreshBar(); }
  function toggleBoard() {
    board = !board;
    boardEl.classList.toggle("on", board);
    if (board && (!tool || tool === "spot")) tool = "pen";
    redraw();
    refreshBar();
  }
  function undo() {
    const p = page();
    if (p.strokes.length) p.strokes.pop();
    else p.spot = null;
    redraw();
  }
  function clearPage() { pages.delete(pageKey()); redraw(); }

  // ── Dibujo ──────────────────────────────────────────────────────────────
  function strokePath(ctx, s) {
    const pts = s.pts;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = s.kind === "marker" ? 0.45 : 1;
    ctx.globalCompositeOperation = s.kind === "marker" && !board ? "multiply" : "source-over";
    if (pts.length === 1) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, s.width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.kind === "pen" && s.pressure) {
      // Con lápiz digital el grosor sigue la presión, tramo por tramo.
      for (let i = 1; i < pts.length; i++) {
        ctx.lineWidth = s.width * (0.4 + pts[i].p * 1.2);
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
    } else {
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSpot(ctx, r) {
    if (!r) return;
    const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1);
    const w = Math.abs(r.x1 - r.x0), h = Math.abs(r.y1 - r.y0);
    ctx.save();
    ctx.fillStyle = "rgba(12, 8, 10, 0.62)";
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000"; // opaco: el recuadro queda limpio, sin velo
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.restore();
  }

  function redraw() {
    ink.clearRect(0, 0, W, H);
    spot.clearRect(0, 0, W, H);
    const p = pages.get(pageKey());
    if (!p) return;
    p.strokes.forEach((s) => strokePath(ink, s));
    drawSpot(spot, p.spot);
  }

  function toLocal(e) {
    const r = inputCanvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
      p: e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5,
    };
  }

  inputCanvas.addEventListener("pointerdown", (e) => {
    if (!tool || e.button !== 0) return;
    inputCanvas.setPointerCapture(e.pointerId);
    const pt = toLocal(e);
    if (tool === "pen" || tool === "marker") {
      drawing = {
        kind: tool,
        // El resaltador es siempre amarillo, como un marcador real; los colores son del lápiz.
        color: tool === "marker" ? MARKER : COLORS[color].value,
        width: tool === "marker" ? 34 : 6,
        pressure: tool === "pen" && e.pointerType === "pen",
        pts: [pt],
      };
    } else if (tool === "spot") {
      drawing = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
    }
    e.preventDefault();
  });

  inputCanvas.addEventListener("pointermove", (e) => {
    if (!tool) return;
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (tool === "laser") {
      const now = performance.now();
      for (const ev of events) { laserPos = toLocal(ev); trail.push({ ...laserPos, t: now }); }
      startLaser();
      return;
    }
    if (!drawing) return;
    if (tool === "spot") {
      const pt = toLocal(e);
      drawing.x1 = pt.x;
      drawing.y1 = pt.y;
      top.clearRect(0, 0, W, H);
      drawSpot(top, drawing);
      return;
    }
    for (const ev of events) drawing.pts.push(toLocal(ev));
    top.clearRect(0, 0, W, H);
    // El resaltador se muestra en vivo sin "multiply" para que se vea igual mientras se traza.
    strokePath(top, drawing);
  });

  const finish = () => {
    if (!drawing) return;
    const p = page();
    if (tool === "spot") {
      const big = Math.abs(drawing.x1 - drawing.x0) > 20 && Math.abs(drawing.y1 - drawing.y0) > 20;
      p.spot = big ? drawing : null; // un clic sin arrastrar quita el foco
    } else {
      p.strokes.push(drawing);
    }
    drawing = null;
    top.clearRect(0, 0, W, H);
    redraw();
  };
  inputCanvas.addEventListener("pointerup", finish);
  inputCanvas.addEventListener("pointercancel", finish);
  inputCanvas.addEventListener("pointerleave", () => { if (tool === "laser") laserPos = null; });

  // ── Láser: punto brillante con una estela corta que se desvanece ────────
  let laserRunning = false;
  function startLaser() {
    if (laserRunning) return;
    laserRunning = true;
    requestAnimationFrame(laserFrame);
  }
  function laserFrame() {
    const now = performance.now();
    while (trail.length && now - trail[0].t > 260) trail.shift();
    top.clearRect(0, 0, W, H);
    if (tool !== "laser" || (!laserPos && !trail.length)) { laserRunning = false; return; }
    top.save();
    top.lineCap = "round";
    top.lineJoin = "round";
    for (let i = 1; i < trail.length; i++) {
      const k = 1 - (now - trail[i].t) / 260;
      top.strokeStyle = `rgba(255, 40, 40, ${0.55 * k})`;
      top.lineWidth = 4 + 10 * k;
      top.beginPath();
      top.moveTo(trail[i - 1].x, trail[i - 1].y);
      top.lineTo(trail[i].x, trail[i].y);
      top.stroke();
    }
    if (laserPos) {
      top.shadowColor = "rgba(255, 30, 30, 0.95)";
      top.shadowBlur = 28;
      top.fillStyle = "#ff2a2a";
      top.beginPath();
      top.arc(laserPos.x, laserPos.y, 11, 0, Math.PI * 2);
      top.fill();
      top.shadowBlur = 0;
      top.fillStyle = "#ffd9d9";
      top.beginPath();
      top.arc(laserPos.x, laserPos.y, 4.5, 0, Math.PI * 2);
      top.fill();
    }
    top.restore();
    requestAnimationFrame(laserFrame);
  }

  // ── Teclado: se escucha en la composición y en las ventanas que la contienen ──
  // Escuchar en captura permite tomar las teclas antes que el reproductor (que usa P y F).
  function isTyping(t) {
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  }
  function onKey(e) {
    if (isTyping(e.target) || e.altKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    let handled = true;
    if (e.ctrlKey) {
      if (k === "z") undo(); else handled = false;
    } else if (k === "escape") {
      if (tool || board) { setTool(null); if (board) toggleBoard(); } else handled = false;
    } else if (k === "b") toggleBoard();
    else if (k === "c") clearPage();
    else if (k === "1" || k === "2" || k === "3") setColor(Number(k) - 1);
    else {
      const t = Object.keys(TOOLS).find((id) => TOOLS[id].key === k);
      if (t) setTool(tool === t ? null : t); else handled = false;
    }
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  const hooked = new Set();
  let w = window;
  for (;;) {
    try { if (!hooked.has(w)) { w.addEventListener("keydown", onKey, true); hooked.add(w); } } catch (err) {}
    if (w === w.parent) break;
    try { void w.parent.document; } catch (err) { break; } // otro origen: no se puede subir más
    w = w.parent;
  }

  // ── Cambio de diapositiva: cada una conserva sus anotaciones ────────────
  const slideEls = Array.from(document.querySelectorAll(".slide"));
  const bounds = slideEls.map((s) => [Number(s.dataset.start), Number(s.dataset.start) + Number(s.dataset.duration)]);
  function currentSlide() {
    const tl = window.__timelines && window.__timelines.main;
    if (!tl) return 0;
    const t = tl.time();
    for (let i = bounds.length - 1; i >= 0; i--) if (t >= bounds[i][0] - 1e-6) return i;
    return 0;
  }
  function watch() {
    const i = currentSlide();
    if (i !== slideIdx) {
      slideIdx = i;
      drawing = null;
      if (board) { board = false; boardEl.classList.remove("on"); refreshBar(); }
      redraw();
    }
    requestAnimationFrame(watch);
  }
  refreshBar();
  watch();
})();
