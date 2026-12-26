// Коллаж для постов: кадры в ряд с тонкой линией между ними.
// LoraCollage.open([{file|url, caption, audience}]) → {file, caption, audience, keep} или null, если отменили.
(function () {
  const $ = (s) => document.querySelector(s);
  const MAX_W = 2560, LIMIT = 4.8 * 1024 * 1024, PREVIEW = 1100;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  // раскладка: каждый ряд занимает всю ширину, высота ряда выходит из пропорций кадров
  function layout(frames, opt, W) {
    const g = Math.round(opt.gap * W / MAX_W), n = frames.length, rows = Math.min(opt.rows, n);
    const same = median(frames.map((f) => f.w / f.h));
    const out = []; let i = 0, y = 0;
    for (let r = 0; r < rows; r++) {
      const cnt = Math.ceil((n - i) / (rows - r)), part = frames.slice(i, i + cnt);
      const ratios = part.map((f) => (opt.mode === "same" ? same : f.w / f.h));
      const free = W - g * (cnt - 1), sum = ratios.reduce((a, b) => a + b, 0), h = Math.max(1, Math.round(free / sum));
      let acc = 0;
      ratios.forEach((q, k) => {
        const x0 = Math.round(free * acc / sum); acc += q; const x1 = Math.round(free * acc / sum);
        out.push({ x: x0 + g * k, y, w: x1 - x0, h });
      });
      i += cnt; y += h + g;
    }
    return { W, H: y - g, rects: out };
  }
  // ширина без увеличения исходников, но не больше MAX_W
  function naturalWidth(frames, opt) {
    const h = median(frames.map((f) => f.h)), one = layout(frames, opt, MAX_W);
    return Math.max(600, Math.min(MAX_W, Math.round(MAX_W * h / Math.max(...one.rects.map((r) => r.h)))));
  }
  function place(f, r, w, h) {   // какая часть картинки попадает в кадр
    const s = Math.max(r.w / w, r.h / h) * f.zoom, sw = r.w / s, sh = r.h / s;
    return { sx: (w - sw) * f.px, sy: (h - sh) * f.py, sw, sh, s };
  }
  function paint(cv, frames, opt, W, pick) {
    const L = layout(frames, opt, W);
    cv.width = L.W; cv.height = L.H;
    const c = cv.getContext("2d");
    c.fillStyle = opt.color; c.fillRect(0, 0, L.W, L.H);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
    frames.forEach((f, i) => {
      const im = pick(f), r = L.rects[i], w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, p = place(f, r, w, h);
      c.fillStyle = "#fff"; c.fillRect(r.x, r.y, r.w, r.h);
      c.drawImage(im, p.sx, p.sy, p.sw, p.sh, r.x, r.y, r.w, r.h);
    });
    return L;
  }
  const toBlob = (cv, q) => new Promise((res) => cv.toBlob(res, "image/jpeg", q));

  async function load(item) {
    let blob = item.file;
    if (!blob) {
      const r = await fetch(item.url);
      if (!r.ok) throw new Error("не удалось загрузить картинку из поста");
      blob = await r.blob();
    }
    const url = URL.createObjectURL(blob), im = new Image();
    im.src = url;
    try { await im.decode(); } catch (e) { URL.revokeObjectURL(url); throw new Error("одна из картинок не читается"); }
    const w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, PREVIEW / Math.max(w, h));
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.round(w * k)); small.height = Math.max(1, Math.round(h * k));
    const c = small.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(im, 0, 0, small.width, small.height);
    return { im, url, small, w, h, zoom: 1, px: .5, py: .5, item };
  }

  // сжать слишком тяжёлую картинку перед загрузкой в пост
  async function shrink(file) {
    if (file.size <= 5 * 1024 * 1024) return file;
    if (file.type === "image/gif") throw new Error("GIF «" + file.name + "» больше 5 МБ, сожми его");
    const f = await load({ file });
    try {
      for (const [side, q] of [[4096, .92], [3200, .9], [2560, .88], [2048, .8]]) {
        const k = Math.min(1, side / Math.max(f.w, f.h)), cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(f.w * k)); cv.height = Math.max(1, Math.round(f.h * k));
        const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
        c.imageSmoothingQuality = "high"; c.drawImage(f.im, 0, 0, cv.width, cv.height);
        const b = await toBlob(cv, q);
        if (b && b.size <= LIMIT) return new File([b], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
      }
    } finally { URL.revokeObjectURL(f.url); }
    throw new Error("Картинка «" + file.name + "» слишком тяжёлая");
  }

  const saved = () => { try { return JSON.parse(localStorage.getItem("lora_collage")) || {}; } catch (e) { return {}; } };
  let S = null;   // {frames, opt, sel, done, L}

  function draw() {
    if (!S) return;
    S.L = paint($("#colCv"), S.frames, S.opt, Math.min(1600, naturalWidth(S.frames, S.opt)), (f) => f.small);
    const { W, H, rects } = S.L;
    const hot = $("#colHot");
    if (hot.children.length !== rects.length) hot.innerHTML = rects.map((r, i) => `<button type="button" data-i="${i}" aria-label="Кадр ${i + 1}"></button>`).join("");
    rects.forEach((r, i) => {
      const b = hot.children[i];
      b.style.cssText = `left:${r.x / W * 100}%;top:${r.y / H * 100}%;width:${r.w / W * 100}%;height:${r.h / H * 100}%`;
      b.classList.toggle("on", i === S.sel);
    });
    // холст вписывается и по ширине, и по высоте окна
    $("#colWrap").style.aspectRatio = W + " / " + H; $("#colWrap").style.maxWidth = `calc(38vh * ${W / H})`;
    const out = naturalWidth(S.frames, S.opt), full = layout(S.frames, S.opt, out);
    $("#colSize").textContent = full.W + " × " + full.H;
    document.querySelectorAll("#colMode button").forEach((b) => b.classList.toggle("on", b.dataset.v === S.opt.mode));
    document.querySelectorAll("#colRows button").forEach((b) => { b.classList.toggle("on", +b.dataset.v === S.opt.rows); b.disabled = +b.dataset.v > S.frames.length; });
    $("#colZoom").value = S.frames[S.sel].zoom;
    document.querySelector('#colFrame [data-c="left"]').disabled = S.sel === 0;
    document.querySelector('#colFrame [data-c="right"]').disabled = S.sel === S.frames.length - 1;
  }
  const msg = (t, cls) => { $("#colMsg").innerHTML = ""; if (t) { const d = document.createElement("div"); d.className = "msg " + (cls || "err"); d.textContent = t; $("#colMsg").appendChild(d); } };

  function finish(v) {
    if (!S) return;
    const s = S; S = null;
    s.frames.forEach((f) => URL.revokeObjectURL(f.url));
    if ($("#dlgCol").open) $("#dlgCol").close();
    s.done(v);
  }
  async function make() {
    if (!S || S.busy) return;
    const s = S, btn = $("#colOk"); s.busy = true; btn.disabled = true; msg("Собираю коллаж…", "ok");
    try {
      const cv = document.createElement("canvas");
      let W = naturalWidth(s.frames, s.opt), blob = null;
      for (const q of [.93, .88, .82, .74]) {
        if (!blob || q === .93) paint(cv, s.frames, s.opt, W, (f) => f.im);
        blob = await toBlob(cv, q);
        if (blob && blob.size <= LIMIT) break;
      }
      if (!blob || blob.size > LIMIT) throw new Error("Коллаж получился слишком тяжёлым: возьми меньше картинок или рядов");
      if (S !== s) return;   // окно успели закрыть
      try { localStorage.setItem("lora_collage", JSON.stringify({ gap: s.opt.gap, color: s.opt.color, mode: s.opt.mode })); } catch (e) {}
      finish({ file: new File([blob], "collage.jpg", { type: "image/jpeg" }), caption: $("#colCap").value.trim(), audience: $("#colAud").value, keep: $("#colKeep").checked });
    } catch (e) { msg((e && e.message) || String(e)); }
    finally { s.busy = false; btn.disabled = false; }
  }

  // o: {caption: готовая подпись, split: показать кнопку «По отдельности»}; она возвращает {split: true}
  async function open(items, o2) {
    o2 = o2 || {};
    const frames = [];
    try { for (const f of await Promise.allSettled(items.map(load))) { if (f.status === "rejected") throw f.reason; frames.push(f.value); } }
    catch (e) { frames.forEach((f) => URL.revokeObjectURL(f.url)); throw e; }
    const o = saved();
    const p = new Promise((done) => { S = { frames, sel: 0, done, opt: { rows: 1, gap: o.gap == null ? 8 : +o.gap, color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#ffffff", mode: o.mode === "full" ? "full" : "same" } }; });
    $("#colHot").innerHTML = ""; msg("");
    $("#colGap").value = S.opt.gap; $("#colColor").value = S.opt.color; $("#colKeep").checked = false;
    $("#colSplit").hidden = !o2.split;
    $("#colCap").value = o2.caption != null ? o2.caption : [...new Set(items.map((i) => (i.caption || "").trim()).filter(Boolean))].join(" · ").slice(0, 1000);
    // если хоть одна картинка только для своих, коллаж тоже закрытый
    $("#colAud").value = items.some((i) => i.audience === "alt") ? "alt" : "all";
    if (new Set(items.map((i) => i.audience)).size > 1) msg("Среди выбранных есть картинка только для своих, поэтому и коллаж увидят только свои. Это можно поменять в поле «Кто видит».", "ok");
    $("#dlgCol").showModal(); draw();
    return p;
  }

  document.addEventListener("DOMContentLoaded", init); if (document.readyState !== "loading") init();
  let ready = false;
  function init() {
    if (ready || !$("#dlgCol")) return; ready = true;
    $("#colCancel").addEventListener("click", () => finish(null));
    $("#dlgCol").addEventListener("close", () => finish(null));
    $("#colOk").addEventListener("click", make);
    $("#colSplit").addEventListener("click", () => { if (S && !S.busy) finish({ split: true }); });
    $("#colMode").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && S) { S.opt.mode = b.dataset.v; draw(); } });
    $("#colRows").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b && S) { S.opt.rows = +b.dataset.v; draw(); } });
    $("#colGap").addEventListener("input", (e) => { if (S) { S.opt.gap = +e.target.value; draw(); } });
    $("#colColor").addEventListener("input", (e) => { if (S) { S.opt.color = e.target.value; draw(); } });
    $("#colZoom").addEventListener("input", (e) => { if (S) { S.frames[S.sel].zoom = +e.target.value; draw(); } });
    $("#colFrame").addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]"); if (!b || !S) return;
      const j = S.sel + (b.dataset.c === "left" ? -1 : 1), a = S.frames; if (j < 0 || j >= a.length) return;
      [a[S.sel], a[j]] = [a[j], a[S.sel]]; S.sel = j; draw();
    });
    // сдвиг картинки внутри кадра
    let drag = null;
    const hot = $("#colHot");
    hot.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-i]"); if (!b || !S) return;
      S.sel = +b.dataset.i; draw();
      const f = S.frames[S.sel]; drag = { x: e.clientX, y: e.clientY, px: f.px, py: f.py, f, r: S.L.rects[S.sel], k: S.L.W / hot.clientWidth };
      try { b.setPointerCapture(e.pointerId); } catch (x) {}
    });
    hot.addEventListener("pointermove", (e) => {
      if (!drag || !S) return;
      const { f, r, k } = drag, s = Math.max(r.w / f.w, r.h / f.h) * f.zoom, ox = f.w * s - r.w, oy = f.h * s - r.h, cl = (v) => Math.min(1, Math.max(0, v));
      if (ox > .5) f.px = cl(drag.px - (e.clientX - drag.x) * k / ox);
      if (oy > .5) f.py = cl(drag.py - (e.clientY - drag.y) * k / oy);
      draw();
    });
    ["pointerup", "pointercancel"].forEach((n) => hot.addEventListener(n, () => { drag = null; }));
    hot.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b && S) { S.sel = +b.dataset.i; draw(); } });   // выбор с клавиатуры
  }

  window.LoraCollage = { open, shrink, layout, naturalWidth };
})();
