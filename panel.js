(function () {
  const api = window.LoraApi, A = api.admin, F = window.LoraFmt, C = window.LoraCollage;
  const PANEL = document.body.dataset.panel || "admin";
  let ME = null, IS_ADMIN = false;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };   // не падает, если блока нет на этой странице
  const httpUrl = (u) => { u = String(u || "").trim(); return u === "" ? "" : (/^https?:\/\//i.test(u) ? u : null); };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (d) => new Date(d).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const errText = (err) => "Ошибка: " + ((err && err.message) || err);
  // всплывающее сообщение внизу экрана; undo: функция для кнопки «Отменить»
  let toastT = 0;
  function toast(t, cls, undo) {
    const el = $("#globalMsg"); clearTimeout(toastT);
    el.innerHTML = `<div class="msg ${cls || "ok"}"><span>${esc(t)}</span>${undo ? `<button type="button" class="lnk">Отменить</button>` : ""}<button type="button" class="tx" aria-label="Закрыть">×</button></div>`;
    el.querySelector(".tx").onclick = () => { el.innerHTML = ""; };
    if (undo) el.querySelector(".lnk").onclick = () => { el.innerHTML = ""; undo(); };
    toastT = setTimeout(() => { el.innerHTML = ""; }, cls === "err" ? 9000 : undo ? 7000 : 3500);
  }
  const say = (el, cls, t) => { if (el.id === "globalMsg") return toast(t, cls); el.innerHTML = `<div class="msg ${cls}">${esc(t)}</div>`; };
  const fail = (err) => toast(errText(err), "err");
  const TYPES = { character: "Персонаж", style: "Стиль", concept: "Концепт", other: "Другое" };
  const MAX = 5 * 1024 * 1024;
  const safeUrl = (u) => { u = String(u || "").trim(); return u === "" ? "" : (/^https:\/\//i.test(u) ? u : null); };
  const plural = (n, a, b, c) => { const x = n % 100, y = n % 10; return n + " " + (x > 10 && x < 20 ? c : y === 1 ? a : y > 1 && y < 5 ? b : c); };
  // переключатель из кнопок
  function seg(sel, fn) {
    const box = $(sel); if (!box) return { get: () => "", set() {} };
    let v = (box.querySelector(".on") || { dataset: { v: "" } }).dataset.v;
    const mark = () => box.querySelectorAll("[data-v]").forEach((b) => { b.classList.toggle("on", b.dataset.v === v); b.setAttribute("aria-pressed", b.dataset.v === v); });
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { v = b.dataset.v; mark(); fn(); } });
    return { get: () => v, set: (x) => { v = x; mark(); }, fill: (items) => { box.innerHTML = items.map(([k, t, n]) => `<button type="button" data-v="${k}">${t}${n == null ? "" : ` <i>${n}</i>`}</button>`).join(""); mark(); } };
  }

  if (!api.live) $("#demoBanner").hidden = false;

  function denied(html) {
    $("#app").hidden = true; $("#loginBox").hidden = true;
    $("#denied").hidden = false;
    $("#denied").innerHTML = `<div class="panel">${html}</div>`;
    $("#logout").hidden = !api.live;
  }
  async function boot() {
    if (api.offline) return denied('Нет связи с сайтом. Проверь интернет и обнови страницу.');
    if (!api.live) { try { localStorage.setItem("lora_demo_role", PANEL === "mod" ? "mod" : "admin"); } catch (e) {} }
    if (!(await A.session())) { $("#loginBox").hidden = false; $("#app").hidden = true; $("#logout").hidden = true; $("#denied").hidden = true; return; }
    $("#loginBox").hidden = true; $("#logout").hidden = !api.live;
    try { ME = await A.me(); } catch (e) { ME = null; }
    if (!ME) return denied("У этой учётной записи нет доступа. Попроси админа добавить тебя в модераторы.");
    IS_ADMIN = ME.role === "admin";
    if (PANEL === "admin" && !IS_ADMIN) return denied('Это панель администратора. Твоя панель: <a href="mod.html">mod.html</a>');
    $("#denied").hidden = true; $("#app").hidden = false;
    if (PANEL === "mod") $("#panelTitle").textContent = "Модерка: " + ME.name;
    refresh();
  }
  on("#fLogin", "submit", async (e) => {
    e.preventDefault();
    try { await A.login(e.target.email.value, e.target.password.value); boot(); }
    catch (err) { say($("#loginMsg"), "err", err.message); }
  });
  on("#logout", "click", async () => {
    if (unsaved() && !confirm("Есть несохранённые изменения. Выйти без сохранения?")) return;
    ED = null; art = null; await A.logout(); location.reload();
  });

  // ---------------- РАЗДЕЛЫ ----------------
  function openTab(id) {
    const btn = $(`[data-tab="${id}"]`); if (!btn) return;
    $$("[data-tab]").forEach((x) => { x.classList.toggle("on", x === btn); x.toggleAttribute("aria-current", x === btn); const s = $("#" + x.dataset.tab); if (s) s.hidden = x !== btn; });
    $("#navNow").textContent = btn.firstChild.textContent.trim();
    $(".side").classList.remove("open"); $("#navBtn").setAttribute("aria-expanded", "false");
    try { history.replaceState(null, "", "#" + id); } catch (e) {}
    window.scrollTo(0, 0);
  }
  $$("[data-tab]").forEach((b) => b.addEventListener("click", () => openTab(b.dataset.tab)));
  on("#navBtn", "click", () => { const o = $(".side").classList.toggle("open"); $("#navBtn").setAttribute("aria-expanded", o); });
  if (/^#\w+$/.test(location.hash)) openTab(location.hash.slice(1));

  let rows = [], posts = [], gallery = [], qa = [], bans = [], flagsState = {};
  const toIso = (v) => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
  const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return ""; const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
  async function refresh() {
    try {
      // посты первыми: их открывают чаще всего
      try { tplList = await A.templateList(); } catch (e) { tplList = []; }
      posts = await A.posts(); drawPosts(); drawTplPick(); if (ED && !ED.id) drawFormTpl();
      flagsState = await api.flags(); drawFlags();
      gallery = await A.galleryList(); drawGallery();
      await loadQa();
      if (IS_ADMIN) { rows = await A.list(); drawList(); loadPwState(); loadOwnState(); loadLimit(); loadStats(); loadPhone(); loadTg(); loadBackup(); loadOrder(); await loadStaff(); await loadBanner(); await loadArticlesAdmin(); await loadLinksAdmin(); }
    } catch (err) { toast("Ошибка загрузки: " + ((err && err.message) || err), "err"); }
  }
  const opt = (v, cur, t) => `<option value="${v}" ${v === cur ? "selected" : ""}>${t}</option>`;
  const audOpts = (cur) => opt("all", cur, "Все") + opt("alt", cur, "Только свои");
  const typeOpts = (cur) => Object.entries(TYPES).map(([k, v]) => opt(k, cur, v)).join("");
  const badge = (el, n) => { if (el) { el.textContent = n || ""; el.hidden = !n; } };

  // ---------------- ЗАЯВКИ ----------------
  const ST = { requested: "Заявлено", in_progress: "В процессе", done: "Готово", cancelled: "Отменено", rejected: "Отклонено" };
  const normT = (t) => String(t || "").toLowerCase().replace(/[\s\-_.,:;!?()\[\]{}'"`~@#$%^&*+=\/\\|<>«»]+/g, "");
  const isHidden = (r) => !!r.archived || r.status === "cancelled" || r.status === "rejected";
  const reqView = seg("#reqView", () => drawList());
  reqView.set("requested");
  function drawList() {
    if (!$("#list")) return;
    const v = reqView.get(), q = $("#reqSearch").value.trim().toLowerCase();
    const inView = (r, k) => (k === "archive" ? isHidden(r) : !isHidden(r) && (k === "all" || r.status === k));
    const n = (k) => rows.filter((r) => inView(r, k)).length;
    reqView.fill([["requested", "Новые", n("requested")], ["in_progress", "В процессе", n("in_progress")], ["done", "Готово", n("done")], ["all", "Все", n("all")], ["archive", "Архив", n("archive")]]);
    badge($("#reqBadge"), n("requested"));
    $("#archRow").hidden = v !== "done" || !n("done");
    // поиск идёт сразу по всем заявкам, чтобы не гадать, в какой она вкладке
    const list = rows.filter((r) => (q ? [r.character_name, r.source, r.code, r.requester, r.note].join(" ").toLowerCase().includes(q) : inView(r, v)));
    const cnt = {}; rows.filter((r) => !isHidden(r)).forEach((r) => { const k = normT(r.character_name); if (k.length >= 3) cnt[k] = (cnt[k] || 0) + 1; });
    $("#list").innerHTML = list.length ? list.map((r) => `
      <article class="rq" data-id="${esc(r.id)}">
        <div class="rq-t"><b>${esc(r.character_name)}</b>${!isHidden(r) && cnt[normT(r.character_name)] > 1 ? ` <span class="tagw">возможный дубль</span>` : ""}${r.audience === "alt" ? ` <span class="tagw">только свои</span>` : ""}${isHidden(r) ? ` <span class="tagw">${r.archived ? "в архиве" : ST[r.status]}</span>` : ""}
          <small>${esc(TYPES[r.lora_type] || "")}${r.source ? " · " + esc(r.source) : ""}</small>
          <small>${esc(r.code)} · ${fmt(r.created_at)}${r.requester ? " · " + esc(r.requester) : ""}</small></div>
        <div class="rq-a">${isHidden(r) ? `<button type="button" class="btn small" data-a="restore">Вернуть на сайт</button>` : `<div class="seg" role="group" aria-label="Статус">${["requested", "in_progress", "done"].map((s) => `<button type="button" data-s="${s}" class="${s === r.status ? "on" : ""}">${ST[s]}</button>`).join("")}</div>`}</div>
        <input class="nt" placeholder="Заметка, видна по коду заявки" aria-label="Заметка" value="${esc(r.note || "")}">
        <details class="more"><summary>Ещё</summary><div>
          <select class="ty" aria-label="Тип">${typeOpts(r.lora_type)}</select>
          <select class="rau" aria-label="Кто видит">${audOpts(r.audience)}</select>
          ${isHidden(r) ? "" : `<button type="button" class="btn small" data-a="reject">Отклонить</button><button type="button" class="btn small" data-a="cancel">Отменить</button><button type="button" class="btn small" data-a="arch">В архив</button>`}
          <button type="button" class="lnk bad" data-a="del">Удалить насовсем</button></div></details>
      </article>`).join("") : `<p class="none">${q ? "Ничего не нашлось" : v === "archive" ? "Архив пуст" : "Здесь пока пусто"}</p>`;
  }
  // любое изменение сохраняется сразу, с возможностью отменить
  async function reqSet(r, patch, text) {
    const old = {}; Object.keys(patch).forEach((k) => (old[k] = r[k] == null ? (k === "archived" ? false : null) : r[k]));
    const put = async (p) => { await A.update(r.id, p); Object.assign(r, p); drawList(); };
    try { await put(patch); toast(text, "ok", () => put(old).catch(fail)); } catch (err) { fail(err); drawList(); }
  }
  on("#reqSearch", "input", () => drawList());
  on("#list", "click", async (e) => {
    const row = e.target.closest(".rq"), b = e.target.closest("[data-s],[data-a]"); if (!row || !b) return;
    const r = rows.find((x) => x.id === row.dataset.id); if (!r) return;
    const nm = "«" + r.character_name + "»: ";
    if (b.dataset.s) { if (b.dataset.s !== r.status) reqSet(r, { status: b.dataset.s }, nm + ST[b.dataset.s].toLowerCase()); return; }
    const a = b.dataset.a;
    if (a === "arch") reqSet(r, { archived: true }, nm + "в архиве");
    else if (a === "reject") reqSet(r, { status: "rejected" }, nm + "отклонено");
    else if (a === "cancel") reqSet(r, { status: "cancelled" }, nm + "отменено");
    else if (a === "restore") reqSet(r, r.status === "cancelled" || r.status === "rejected" ? { archived: false, status: "requested" } : { archived: false }, nm + "снова на сайте");
    else if (a === "del") {
      if (!confirm("Удалить заявку «" + r.character_name + "» насовсем?")) return;
      try { await A.remove(r.id); rows = rows.filter((x) => x !== r); drawList(); toast("Заявка удалена"); } catch (err) { fail(err); }
    }
  });
  on("#list", "change", async (e) => {
    const row = e.target.closest(".rq"); if (!row) return;
    const r = rows.find((x) => x.id === row.dataset.id), t = e.target; if (!r) return;
    const patch = t.classList.contains("nt") ? { note: t.value.trim() || null } : t.classList.contains("ty") ? { lora_type: t.value } : t.classList.contains("rau") ? { audience: t.value } : null;
    if (!patch) return;
    // без перерисовки списка: иначе раскрытое «Ещё» и следующий клик терялись бы
    try { await A.update(r.id, patch); Object.assign(r, patch); toast("Сохранено"); } catch (err) { fail(err); }
  });
  on("#archDone", "click", async () => {
    const ids = rows.filter((r) => r.status === "done" && !r.archived);
    if (!ids.length || !confirm("Убрать с сайта готовые заявки (" + ids.length + ")? Они уйдут в архив, а не удалятся.")) return;
    try { for (const r of ids) { await A.update(r.id, { archived: true }); r.archived = true; } toast("Готовые заявки в архиве"); } catch (err) { fail(err); }
    drawList();
  });
  on("#fAdd", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      await A.add({ lora_type: f.lora_type.value, character_name: f.character_name.value.trim(), source: f.source.value.trim(), status: f.status.value, audience: f.audience.value, note: f.note.value.trim() });
      const s = f.status.value; f.reset(); rows = await A.list(); reqView.set(s); drawList(); toast("Карточка добавлена");
    } catch (err) { fail(err); }
  });
  async function loadLimit() { try { $("#fLimit").limit.value = await A.settingGet("request_weekly_limit"); } catch (e) {} }
  on("#fLimit", "submit", async (e) => {
    e.preventDefault();
    try { await A.settingSet("request_weekly_limit", String(parseInt(e.target.limit.value, 10) || 0)); toast("Лимит сохранён"); } catch (err) { fail(err); }
  });

  // ---------------- УВЕДОМЛЕНИЯ В TELEGRAM ----------------
  async function loadTg() {
    const box = $("#tgBox"); if (!box) return;
    let s; try { s = await A.tgStatus(); } catch (e) { box.innerHTML = `<p class="dim">Не удалось проверить: ${esc((e && e.message) || e)}</p>`; return; }
    if (s.connected) box.innerHTML = `<p>✓ Включены, пишет бот @${esc(s.bot || "")}. Получатель: ${esc(s.name || "")}.</p><p>Сайт в Telegram открывается кнопкой меню в боте. Ссылка, которой можно делиться: <a href="https://t.me/${encodeURIComponent(s.bot || "")}" target="_blank" rel="noopener noreferrer">t.me/${esc(s.bot || "")}</a></p>
      <div class="row"><button type="button" class="lnk bad" data-tg="off">Отключить</button><button type="button" class="btn" data-tg="test">Отправить проверочное</button></div>`;
    else if (s.token && s.bot) box.innerHTML = `<p>Шаг 2 из 2. Открой бота и нажми «Запустить», потом вернись сюда и нажми «Готово».</p>
      <div class="row"><button type="button" class="lnk bad" data-tg="off">Начать заново</button><a class="btn" href="https://t.me/${encodeURIComponent(s.bot)}?start=${encodeURIComponent(s.code)}" target="_blank" rel="noopener noreferrer">Открыть @${esc(s.bot)} ↗</a><button type="button" class="btn red" data-tg="find">Готово</button></div>`;
    else box.innerHTML = `<p>Шаг 1 из 2. Открой <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">@BotFather</a>, отправь ему /newbot, придумай имя и адрес бота. Он пришлёт ключ, вставь его сюда. Больше никому ключ не показывай.</p>
      <form id="fTg"><label for="tgT">Ключ бота</label><div class="oneline"><input id="tgT" type="password" autocomplete="off" required><button class="btn red" type="submit">Дальше</button></div></form>`;
  }
  async function tgDo(btn, fn, okText) {
    btn.disabled = true; $("#tgMsg").innerHTML = `<p class="dim">Жду ответа Telegram…</p>`;
    try { await fn(); await loadTg(); $("#tgMsg").innerHTML = ""; if (okText) say($("#tgMsg"), "ok", okText); }
    catch (err) { say($("#tgMsg"), "err", (err && err.message) || String(err)); }
    finally { btn.disabled = false; }
  }
  on("#tgBox", "submit", (e) => { e.preventDefault(); tgDo(e.target.querySelector("button"), () => A.tgStep("token", $("#tgT").value.trim())); });
  on("#tgBox", "click", (e) => {
    const b = e.target.closest("[data-tg]"); if (!b) return;
    if (b.dataset.tg === "off") { if (confirm("Отключить бота? Ключ будет удалён с сайта.")) tgDo(b, () => A.tgOff()); }
    else if (b.dataset.tg === "find") tgDo(b, async () => { await A.tgStep("find"); await A.tgStep("test").catch(() => {}); }, "Готово! Бот прислал тебе проверочное сообщение.");
    else tgDo(b, () => A.tgStep("test"), "Отправлено, проверь Telegram.");
  });

  // ---------------- РЕЗЕРВНАЯ КОПИЯ ----------------
  async function loadBackup() {
    const el = $("#bkLast"); if (!el) return;
    try {
      const at = await A.backupLast(false), days = at ? Math.floor((Date.now() - new Date(at)) / 864e5) : 0;
      el.innerHTML = at ? `Последняя полная копия: ${esc(fmt(at))}${days > 30 ? ` <span class="tagw">пора обновить</span>` : ""}` : "Полной копии ещё не было.";
    } catch (e) { el.textContent = ""; }
  }
  // архив .zip без сжатия: картинки и так сжаты, а библиотека не нужна
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zipMaker() {
    const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
    const d = new Date(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const head = (sig, len, f) => { const b = new DataView(new ArrayBuffer(len)); b.setUint32(0, sig, true); f(b); return new Uint8Array(b.buffer); };
    const common = (b, o, e) => { b.setUint16(o, 20, true); b.setUint16(o + 2, 0x800, true); b.setUint16(o + 6, tm, true); b.setUint16(o + 8, dt, true); b.setUint32(o + 10, e.crc, true); b.setUint32(o + 14, e.size, true); b.setUint32(o + 18, e.size, true); b.setUint16(o + 22, e.name.length, true); };
    return {
      add(name, bytes) {
        const e = { name: enc.encode(name), crc: crc32(bytes), size: bytes.length, off };
        parts.push(head(0x04034b50, 30, (b) => common(b, 4, e)), e.name, new Blob([bytes])); dir.push(e); off += 30 + e.name.length + e.size;
      },
      done() {
        const start = off; let n = 0;
        dir.forEach((e) => { parts.push(head(0x02014b50, 46, (b) => { b.setUint16(4, 20, true); common(b, 6, e); b.setUint32(42, e.off, true); }), e.name); n += 46 + e.name.length; });
        parts.push(head(0x06054b50, 22, (b) => { b.setUint16(8, dir.length, true); b.setUint16(10, dir.length, true); b.setUint32(12, n, true); b.setUint32(16, start, true); }));
        return new Blob(parts, { type: "application/zip" });
      }
    };
  }
  async function makeBackup(full) {
    const btns = [$("#bkData"), $("#bkAll")], out = $("#bkMsg"), note = (t) => { out.innerHTML = `<p class="dim">${esc(t)}</p>`; };
    btns.forEach((b) => { b.disabled = true; });
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; }; window.addEventListener("beforeunload", warn);
    try {
      note("Собираю тексты…");
      const data = await A.backupExport(), zip = zipMaker(), text = (t) => new TextEncoder().encode(t), miss = [];
      zip.add("данные.json", text(JSON.stringify(data, null, 1)));
      if (full) {
        const q = data.files.slice(), all = q.length; let ok = 0;
        const work = async () => { for (let f; (f = q.shift());) { try { zip.add("картинки/" + f.bucket + "/" + f.name, await A.backupFile(f)); } catch (e) { miss.push(f.bucket + "/" + f.name); } note(`Скачиваю картинки: ${++ok} из ${all}. Не закрывай страницу.`); } };
        await Promise.all([work(), work(), work(), work()]);
      }
      zip.add("ЧИТАЙ.txt", text("Резервная копия сайта LoRA Atelier от " + new Date().toLocaleString("ru-RU") + ".\nданные.json: все тексты, заявки и настройки.\nкартинки: файлы сайта" + (full ? "." : " в эту копию не входят.") + "\nЗдесь есть личные данные заказчиков, никому не отправляй.\nЧтобы вернуть данные, пришли этот архив Claude в проект сайта." + (miss.length ? "\n\nНе скачались:\n" + miss.join("\n") : "") + "\n"));
      const a = document.createElement("a"), d = new Date(), z = (n) => String(n).padStart(2, "0");
      a.href = URL.createObjectURL(zip.done()); a.download = `LoRA-Atelier-${full ? "backup" : "texts"}-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.zip`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e5);
      if (full && !miss.length) { try { await A.backupLast(true); } catch (e) {} loadBackup(); }
      if (miss.length) say(out, "err", `Копия скачана, но без ${plural(miss.length, "картинки", "картинок", "картинок")}. Попробуй ещё раз.`);
      else say(out, "ok", "Готово. Архив в папке загрузок, лучше держать его ещё и в облаке или на флешке.");
    } catch (err) { say(out, "err", "Копия не собралась: " + ((err && err.message) || err)); }
    finally { window.removeEventListener("beforeunload", warn); btns.forEach((b) => { b.disabled = false; }); }
  }
  on("#bkData", "click", () => makeBackup(false)); on("#bkAll", "click", () => makeBackup(true));

  // ---------------- УСЛОВИЯ У ФОРМЫ ----------------
  async function loadOrder() {
    const f = $("#fOrder"); if (!f) return;
    try { const o = (await api.orderInfo()) || {}; f.notice.value = o.notice || ""; f.until.value = o.until || ""; f.elements.text.value = o.text || ""; F.attachAll(f); }
    catch (e) { say($("#orderMsg"), "err", "Не удалось загрузить текст. Обнови страницу, прежде чем менять его."); f.querySelector("button.red").disabled = true; }
  }
  on("#fOrder", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try { await A.orderInfoSet({ notice: f.notice.value.trim(), until: f.until.value, text: f.elements.text.value.trim() }); say($("#orderMsg"), "ok", "Сохранено, на сайте уже новый текст."); }
    catch (err) { say($("#orderMsg"), "err", errText(err)); }
  });

  // ---------------- ПОСТЫ: СПИСОК ----------------
  const kindOf = (p) => p.kind || "lora";
  const canEdit = (p) => IS_ADMIN || (ME && p.created_by === ME.id);
  const postFilter = seg("#postFilter", () => drawPosts());
  const postState = (p) => (p.draft ? `<span class="tagw">черновик</span>` : p.publish_at && new Date(p.publish_at) > new Date() ? `<span class="tagw">выйдет ${esc(fmt(p.publish_at))}</span>` : "") + (p.pinned ? `<span class="tagw">закреплён</span>` : "") + (p.audience === "alt" ? `<span class="tagw">только свои</span>` : "");
  function drawPosts() {
    const f = postFilter.get(), q = $("#postSearch").value.trim().toLowerCase(), byId = {}; posts.forEach((p) => (byId[p.id] = p));
    const list = posts.filter((p) => (!f || (f === "mine" ? ME && p.created_by === ME.id : f === "draft" ? p.draft || (p.publish_at && new Date(p.publish_at) > new Date()) : kindOf(p) === f))
      && (!q || [p.title, ...(p.labels || [])].join(" ").toLowerCase().includes(q)));
    $("#postList").innerHTML = list.length ? list.map((p) => {
      const ed = canEdit(p), c = p.images[0], mine = posts.some((v) => v.variant_of === p.id && ME && v.created_by === ME.id);
      const body = `<span class="pc-i">${c ? `<img src="${esc(c.image_url)}" alt="" loading="lazy" decoding="async">` : "<i>нет картинок</i>"}</span>
        <b>${esc(p.title)}</b><small>${kindOf(p) === "mix" ? "Микс" : TYPES[p.lora_type] || "LoRA"} · ${p.images.length} фото · ♥ ${p.hearts || 0}</small>
        <small>${esc(p.author_name || "Тоня")}${p.variant_of ? ", вариант «" + esc((byId[p.variant_of] || {}).title || "?") + "»" : ""}</small><span class="pc-s">${postState(p)}</span>`;
      return `<article class="pc" data-id="${esc(p.id)}">${ed ? `<button type="button" class="pc-o" title="Изменить">${body}</button>` : `<div class="pc-o">${body}</div>`}
        ${!ed && !p.variant_of && kindOf(p) === "lora" && !mine ? `<button class="btn small mkvar" type="button">Мой вариант</button>` : ""}</article>`;
    }).join("") : `<div class="panel none">${q || f ? "Ничего не нашлось" : "Постов пока нет"}</div>`;
  }
  on("#postSearch", "input", () => drawPosts());
  on("#postNew", "click", () => openNew());
  on("#postList", "click", (e) => {
    const box = e.target.closest(".pc"); if (!box) return;
    const p = posts.find((x) => x.id === box.dataset.id); if (!p) return;
    if (e.target.closest(".mkvar")) {
      const f = $("#fPost"); openNew();
      f.elements.variant_of.value = p.id; f.title.value = p.title; f.lora_type.value = p.lora_type; dirty.labels = true; labelsEd.set(p.labels || []);
      drawFormTpl(true); f.description.focus();
    } else if (canEdit(p) && e.target.closest(".pc-o")) openPost(p);
  });

  // ---------------- ПОСТЫ: РЕДАКТОР (новый и готовый пост) ----------------
  let ED = null;      // {id, orig: Set id картинок в базе, dirty, busy}
  let imgs = [];      // [{k, id, file, url, caption, audience, tcap, touched, sel, parts, saved}]
  let imgKey = 0;
  const hasPic = (i) => !!(i.file || i.url);
  const mkImg = (o) => ({ k: ++imgKey, caption: "", audience: "all", ...o });
  function drop(i) { if (i.file && i.url) URL.revokeObjectURL(i.url); (i.parts || []).forEach(drop); }
  function touch() { if (ED && !ED.busy) { ED.dirty = true; postStatus(); } }
  function postStatus(t) { $("#postState").textContent = t != null ? t : ED && ED.dirty ? "Есть несохранённые изменения" : ED && ED.id ? "Всё сохранено" : ""; }
  const unsaved = () => (ED && ED.dirty) || (art && art.dirty);
  const setLinkLabel = () => { $("#lLink").textContent = formKind() === "mix" ? "Ссылка на пост в Telegram" : "Ссылка на Civitai"; };

  function showEditor(yes) { $("#fPost").hidden = !yes; $("#postsList").hidden = yes; window.scrollTo(0, 0); }
  function resetEditor() {
    imgs.forEach(drop); imgs = [];
    const f = $("#fPost"); f.reset(); $("#imgMsg").innerHTML = ""; $("#altBox").open = false;
    $("#lcMsg").innerHTML = ""; $("#lcList").hidden = true;
    Object.keys(fv).forEach((k) => delete fv[k]);
    dirty = { desc: false, alt: false, tags: false, altTags: false, labels: false };
    tagsEd.set([]); altTagsEd.set([]); labelsEd.set([]);
    return f;
  }
  function openNew() {
    resetEditor(); ED = { id: null, orig: new Set(), dirty: false };
    // модератор может делать варианты только LoRA-постов
    const mains = posts.filter((p) => !p.variant_of && (IS_ADMIN || kindOf(p) === "lora"));
    $("#pVariant").innerHTML = `<option value="">Нет, самостоятельный пост</option>` + mains.map((m) => `<option value="${esc(m.id)}">${esc(m.title)}, ${esc(m.author_name || "Тоня")}${kindOf(m) === "mix" ? ", микс" : ""}</option>`).join("");
    $("#postHead").textContent = "Новый пост"; $("#postSave").textContent = "Опубликовать";
    $("#tplBox").hidden = false; $("#newOnly").hidden = false; $("#postDel").hidden = true;
    drawFormTpl(true); setLinkLabel(); F.attachAll($("#fPost")); showEditor(true); postStatus(); drawLink(); $("#fPost").title.focus();
  }
  function openPost(p) {
    const f = resetEditor(); ED = { id: p.id, orig: new Set(p.images.map((i) => i.id)), dirty: false, variant: !!p.variant_of, link: p.link_image ? { url: p.link_image } : null };
    f.title.value = p.title; f.lora_type.value = p.lora_type; f.civitai_url.value = p.civitai_url || ""; f.audience.value = p.audience === "alt" ? "alt" : "all";
    f.draft.checked = !!p.draft; f.publish_at.value = toLocalInput(p.publish_at); if (f.pinned) f.pinned.checked = !!p.pinned;
    f.description.value = p.description || ""; f.alt_note.value = p.alt_note || "";
    tagsEd.set(p.tags); altTagsEd.set(p.alt_tags); labelsEd.set(p.labels);
    $("#altBox").open = !!(p.alt_note || (p.alt_tags || []).length);
    imgs = p.images.map((im) => mkImg({ id: im.id, url: im.image_url, caption: im.caption || "", audience: im.audience, saved: { caption: im.caption || "", audience: im.audience, position: im.position } }));
    $("#postHead").textContent = p.title; $("#postSave").textContent = "Сохранить";
    $("#tplBox").hidden = true; $("#newOnly").hidden = true; $("#postDel").hidden = false;
    $("#lLink").textContent = kindOf(p) === "mix" ? "Ссылка на пост в Telegram" : "Ссылка на Civitai";
    drawImgs(); F.attachAll(f); showEditor(true); postStatus();
  }
  // ----- карточка ссылки: ED.link = { url, file }, пусто = обложка -----
  function drawLink() {
    if (!ED) return;
    const f = $("#fPost"), l = ED.link, c = imgs.find((i) => hasPic(i) && i.audience !== "alt"), src = l ? l.url : c ? c.url : "";
    $("#linkPanel").hidden = !!f.elements.variant_of.value || !!ED.variant;   // у вариантов своей ссылки нет
    $("#lcPic").innerHTML = src ? `<img src="${esc(src)}" alt="">` : `<p class="hint">Картинки пока нет.</p>`;
    $("#lcT").textContent = f.title.value || "Название поста"; $("#lcD").textContent = "LoRA Atelier";
    $("#lcReset").hidden = !l; $("#lcPick").hidden = !imgs.some(hasPic);
  }
  // копия до 1200 px: Telegram не берёт слишком тяжёлые картинки, а удаление картинки из поста карточку не сломает
  async function setLink(blob) {
    const ed = ED;
    try {
      const bmp = await createImageBitmap(blob), k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
      const out = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.88));
      if (ED !== ed || !ed || ed.busy) return;
      const file = new File([out], "link.jpg", { type: "image/jpeg" });
      ed.link = { file, url: URL.createObjectURL(file) }; $("#lcMsg").innerHTML = ""; $("#lcList").hidden = true; touch(); drawLink();
    } catch (e) { say($("#lcMsg"), "err", "Не получилось открыть эту картинку. Попробуй другую."); }
  }
  on("#lcFile", "change", (e) => { const file = e.target.files[0]; e.target.value = ""; if (file) setLink(file); });
  on("#lcReset", "click", () => { if (!ED || ED.busy) return; ED.link = null; touch(); drawLink(); });
  on("#lcPick", "click", () => {
    const b = $("#lcList"); b.hidden = !b.hidden;
    b.innerHTML = imgs.filter(hasPic).map((i) => `<button type="button" data-k="${i.k}" aria-label="Взять эту картинку"><img src="${esc(i.url)}" alt="" loading="lazy"></button>`).join("");
  });
  on("#lcList", "click", async (e) => {
    const b = e.target.closest("[data-k]"), i = b && imgs.find((x) => x.k === +b.dataset.k); if (!i) return;
    try { setLink(i.file || await (await fetch(i.url)).blob()); } catch (x) { say($("#lcMsg"), "err", "Картинка не загрузилась. Проверь интернет."); }
  });
  on("#fPost", "input", (e) => { if (e.target.name === "title" || e.target.name === "variant_of") drawLink(); });
  // перед сохранением поста: загрузить новую картинку
  async function sendLink(ed) {
    if (ed.link && ed.link.file) ed.link = { url: await A.linkImageUpload(ed.link.file) };
    return ed.link ? ed.link.url : null;
  }

  function closeEditor() { ED = null; imgs.forEach(drop); imgs = []; showEditor(false); drawPosts(); }
  on("#postBack", "click", () => { if (ED && ED.busy) return; if (ED && ED.dirty && !confirm("Есть несохранённые изменения. Закрыть без сохранения?")) return; closeEditor(); });
  on("#postDel", "click", async () => {
    const p = ED && posts.find((x) => x.id === ED.id); if (!p || ED.busy) return;
    if (!confirm("Удалить пост «" + p.title + "» вместе с картинками и сердечками?")) return;
    try { await A.postDelete(p); posts = await A.posts(); closeEditor(); drawGallery(); toast("Пост удалён"); } catch (err) { fail(err); }
  });

  // ----- картинки: сетка, порядок, выбор -----
  function drawImgs() {
    const first = imgs.find(hasPic);
    drawLink();
    $("#imgGrid").innerHTML = imgs.map((i, n) => `
      <div class="ic${i.sel ? " sel" : ""}${hasPic(i) ? "" : " slot"}" data-k="${i.k}">
        <div class="ic-p">${hasPic(i) ? `<img src="${esc(i.url)}" alt="" draggable="false" decoding="async"><label class="ic-c" title="Выбрать для коллажа"><input type="checkbox" ${i.sel ? "checked" : ""} aria-label="Выбрать картинку ${n + 1} для коллажа"></label>` : `<label class="ic-f"><input type="file" accept="image/*" multiple aria-label="Выбрать файлы"><span>Выбрать файлы<small>несколько сразу станут коллажем</small></span></label>`}
          ${i === first ? `<span class="ic-1">обложка</span>` : ""}${i.parts ? `<button type="button" class="ic-u" data-a="split">Разобрать</button>` : ""}${hasPic(i) ? `<label class="ic-m" title="Добавить картинки и склеить с этой">${i.parts ? "+ ещё" : "+ в коллаж"}<input type="file" accept="image/*" multiple aria-label="Добавить картинки к картинке ${n + 1} и склеить"></label>` : ""}</div>
        <div class="ic-b"><button type="button" data-a="prev" title="Раньше" aria-label="Раньше" ${n ? "" : "disabled"}>←</button><span class="ic-g" title="Потяни, чтобы переставить">⠿ ${n + 1}</span><button type="button" data-a="next" title="Позже" aria-label="Позже" ${n < imgs.length - 1 ? "" : "disabled"}>→</button><button type="button" data-a="del" title="Убрать" aria-label="Убрать">×</button></div>
        <textarea rows="2" maxlength="1000" placeholder="подпись" aria-label="Подпись">${esc(i.caption)}</textarea>
        <select aria-label="Кто видит картинку">${audOpts(i.audience)}</select>
      </div>`).join("");
    drawSel();
  }
  function drawSel() {
    const n = imgs.filter((i) => i.sel).length;
    $("#selBar").hidden = !n; $("#selInfo").textContent = n < 2 ? "Выбрана 1 картинка, отметь ещё хотя бы одну" : "Выбрано картинок: " + n;
    $("#selCollage").disabled = n < 2;
  }
  const imgOf = (el) => { const c = el.closest(".ic"); return c ? imgs.find((i) => i.k === +c.dataset.k) : null; };
  // Файл с диска браузер читает только при отправке: если его к тому времени изменили или перенесли, загрузка падает
  // с «Failed to fetch». Поэтому содержимое копируется в память сразу при выборе. null: редактор успели закрыть
  let reading = 0;
  async function readFiles(files) {
    const was = ED, list = [...files].filter((f) => /^image\//.test(f.type)); if (!list.length || !ED || ED.busy) return null;
    const bad = []; reading++; $("#postSave").disabled = true;
    let got;
    try { got = await Promise.all(list.map(async (f) => { try { return new File([await f.arrayBuffer()], f.name, { type: f.type }); } catch (e) { bad.push(f.name); return null; } })); }
    finally { if (!--reading && !(ED && ED.busy)) $("#postSave").disabled = false; }
    if (ED !== was || ED.busy) return null;
    $("#imgMsg").innerHTML = "";
    if (bad.length) say($("#imgMsg"), "err", "Браузер не смог прочитать: " + bad.join(", ") + ". Проверь, что файл на месте, и выбери его ещё раз.");
    return got.filter(Boolean);
  }
  async function addFiles(files, target) {
    const list = await readFiles(files); if (!list || !list.length) return;
    if (!imgs.includes(target) || hasPic(target)) target = null;
    list.forEach((file) => {
      const slot = target || imgs.find((i) => !hasPic(i)); target = null;
      const o = { file, url: URL.createObjectURL(file) };
      if (slot) Object.assign(slot, o); else imgs.push(mkImg(o));
    });
    touch(); drawImgs();
  }
  on("#imgFiles", "change", (e) => { addFiles(e.target.files); e.target.value = ""; });
  on("#imgGrid", "change", (e) => {
    const i = imgOf(e.target); if (!i) return; e.stopPropagation();
    if (e.target.type === "file") { const f = [...e.target.files]; e.target.value = ""; return filesToCollage(f, i); }
    if (e.target.type === "checkbox") { i.sel = e.target.checked; e.target.closest(".ic").classList.toggle("sel", i.sel); return drawSel(); }
    if (e.target.tagName === "SELECT") { i.audience = e.target.value; touch(); }
  });
  on("#imgGrid", "input", (e) => { const i = imgOf(e.target); if (i && e.target.tagName === "TEXTAREA") { i.caption = e.target.value; i.touched = true; touch(); } if (e.target.type === "checkbox") e.stopPropagation(); });
  on("#imgGrid", "click", (e) => {
    const b = e.target.closest("[data-a]"), i = b && imgOf(b); if (!i || ED.busy) return;
    const n = imgs.indexOf(i), a = b.dataset.a;
    if (a === "prev" || a === "next") {
      const j = n + (a === "prev" ? -1 : 1); if (j < 0 || j >= imgs.length) return;
      [imgs[n], imgs[j]] = [imgs[j], imgs[n]]; touch(); drawImgs();
      const back = $(`.ic[data-k="${i.k}"] [data-a="${a}"]`); if (back) (back.disabled ? $(`.ic[data-k="${i.k}"] [data-a="${a === "prev" ? "next" : "prev"}"]`) : back).focus();
    } else if (a === "del") {
      const was = ED; imgs.splice(n, 1); touch(); drawImgs();
      if (hasPic(i)) toast("Картинка убрана", "ok", () => { if (ED !== was || ED.busy) return; imgs.splice(Math.min(n, imgs.length), 0, i); touch(); drawImgs(); });
    } else if (a === "split") { imgs.splice(n, 1, ...i.parts); URL.revokeObjectURL(i.url); touch(); drawImgs(); }
  });
  on("#selNone", "click", () => { imgs.forEach((i) => (i.sel = false)); drawImgs(); });
  // Коллаж. pick: какие картинки склеить; spot: место, куда он встанет (его подпись и видимость сохраняются);
  // fresh: картинки только что выбраны с компьютера и в посте их ещё нет
  let colBusy = false;
  async function makeCollage(pick, spot, fresh) {
    const was = ED; if (colBusy || !ED || ED.busy || pick.length < 2) return;
    colBusy = true; $("#imgPanel").classList.add("wait");
    let r = null;
    try { r = await C.open(pick.map((i) => ({ file: i.file, url: i.url, caption: i.caption, audience: i.audience })), { caption: spot ? spot.caption : null, split: !!fresh }); }
    catch (err) { say($("#imgMsg"), "err", "Не получилось открыть коллаж: " + ((err && err.message) || err)); }
    finally { colBusy = false; $("#imgPanel").classList.remove("wait"); }
    if (ED !== was || !r) { (fresh || []).forEach(drop); return; }
    if (r.split) return placeFiles(fresh, spot && !hasPic(spot) ? spot : null, spot);
    let at = spot ? imgs.indexOf(spot) : imgs.findIndex((i) => pick.includes(i)); if (at < 0) at = imgs.length;
    pick.forEach((i) => (i.sel = false));
    const tpl = spot && r.caption === spot.caption.trim() ? { tcap: spot.tcap, touched: spot.touched } : { touched: true };
    const col = mkImg({ file: r.file, url: URL.createObjectURL(r.file), caption: r.caption, audience: r.audience, parts: r.keep ? null : pick, ...tpl });
    imgs = imgs.filter((i, n) => { const gone = i === spot || pick.includes(i); if (gone && n < at) at--; return !gone; });
    imgs.splice(at, 0, col, ...(r.keep ? pick : []));
    touch(); drawImgs();
  }
  on("#selCollage", "click", () => makeCollage(imgs.filter((i) => i.sel)));
  // новые файлы по отдельности: первый в пустое место slot, остальные следом за after
  function placeFiles(list, slot, after) {
    if (slot) { const f = list.shift(); Object.assign(slot, { file: f.file, url: f.url }); after = slot; }
    imgs.splice(after ? imgs.indexOf(after) + 1 : imgs.length, 0, ...list);
    touch(); drawImgs();
  }
  // несколько файлов в одно место: сразу коллаж; если там уже есть картинка, она станет первым кадром
  async function filesToCollage(files, spot) {
    if (colBusy) return;
    const list = await readFiles(files); if (!list || !list.length || colBusy) return;
    if (!imgs.includes(spot)) spot = null;
    if (!spot) spot = imgs.find((i) => !hasPic(i)) || null;
    const old = !spot || !hasPic(spot) ? [] : spot.parts || [spot];
    if (old.length + list.length < 2) return addFiles(list, spot);
    const fresh = list.map((file) => mkImg({ file, url: URL.createObjectURL(file), caption: spot ? spot.caption : "", audience: spot ? spot.audience : "all", touched: true }));
    makeCollage([...old, ...fresh], spot, fresh);
  }
  on("#colFiles", "change", (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length === 1) say($("#imgMsg"), "err", "Для коллажа выбери сразу две картинки или больше."); else filesToCollage(f); });

  // перетаскивание: мышью за саму картинку, пальцем за полоску с номером
  let dr = null;
  function dragMove() {
    if (!dr || !dr.live) return;
    dr.ghost.style.transform = `translate(${dr.x - dr.ox}px, ${dr.y - dr.oy}px)`;
    const el = document.elementFromPoint(dr.x, dr.y), c = el && el.closest("#imgGrid .ic");
    if (c && c !== dr.card) {
      const all = [...$("#imgGrid").children];
      if (all.indexOf(c) > all.indexOf(dr.card)) c.after(dr.card); else c.before(dr.card);
    }
  }
  function dragTick() {   // прокрутка у края экрана
    if (!dr || !dr.live) return;
    const m = 90, v = dr.y < m ? (dr.y - m) / 5 : dr.y > innerHeight - m ? (dr.y - innerHeight + m) / 5 : 0;
    if (v) { window.scrollBy({ top: v, behavior: "instant" }); dragMove(); }
    dr.raf = requestAnimationFrame(dragTick);
  }
  function dragEnd(ok) {
    if (!dr) return; const d = dr; dr = null;
    cancelAnimationFrame(d.raf); document.documentElement.classList.remove("dragging");
    if (!d.live) return;
    d.ghost.remove(); d.card.classList.remove("drag");
    if (ok) { const ord = [...$("#imgGrid").children].map((c) => +c.dataset.k), old = imgs.map((i) => i.k).join(); imgs.sort((a, b) => ord.indexOf(a.k) - ord.indexOf(b.k)); if (imgs.map((i) => i.k).join() !== old) touch(); }
    drawImgs();
  }
  on("#imgGrid", "pointerdown", (e) => {
    if (e.button || !ED || ED.busy) return;
    const grip = e.target.closest(".ic-g"), pic = e.pointerType === "mouse" && e.target.tagName === "IMG";
    if (!grip && !pic) return;
    const card = e.target.closest(".ic"), r = card.getBoundingClientRect();
    e.preventDefault(); if (document.activeElement) document.activeElement.blur();
    dr = { id: e.pointerId, card, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, live: false };
  });
  window.addEventListener("pointermove", (e) => {
    if (!dr || e.pointerId !== dr.id) return;
    dr.x = e.clientX; dr.y = e.clientY;
    if (!dr.live) {
      if (Math.hypot(dr.x - dr.sx, dr.y - dr.sy) < 6) return;
      dr.live = true; dr.ghost = dr.card.cloneNode(true); dr.ghost.classList.add("ghost"); dr.ghost.style.width = dr.w + "px";
      $("#pn").appendChild(dr.ghost); dr.card.classList.add("drag"); document.documentElement.classList.add("dragging"); dragTick();
    }
    dragMove();
  });
  window.addEventListener("pointerup", (e) => { if (dr && e.pointerId === dr.id) dragEnd(true); });
  window.addEventListener("pointercancel", (e) => { if (dr && e.pointerId === dr.id) dragEnd(false); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && dr) dragEnd(false); });

  // файлы с компьютера: бросить на блок или вставить из буфера
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  on("#imgPanel", "dragover", (e) => { if (hasFiles(e)) { e.preventDefault(); $("#imgPanel").classList.add("over"); } });
  on("#imgPanel", "dragleave", (e) => { if (!$("#imgPanel").contains(e.relatedTarget)) $("#imgPanel").classList.remove("over"); });
  on("#imgPanel", "drop", (e) => { $("#imgPanel").classList.remove("over"); if (!hasFiles(e)) return; e.preventDefault(); const i = imgOf(e.target); if (e.target.closest("#colDrop")) filesToCollage(e.dataTransfer.files); else if (i && !hasPic(i)) filesToCollage(e.dataTransfer.files, i); else addFiles(e.dataTransfer.files); });
  // файл, брошенный мимо, не должен открыться вместо страницы и стереть форму
  ["dragover", "drop"].forEach((n) => window.addEventListener(n, (e) => { if (hasFiles(e) && e.target.type !== "file") e.preventDefault(); }));
  document.addEventListener("paste", (e) => {
    if (!ED || $("#posts").hidden || document.querySelector("dialog[open]") || !e.clipboardData) return;
    const fs = [...e.clipboardData.files].filter((f) => /^image\//.test(f.type));
    if (fs.length) { e.preventDefault(); addFiles(fs); }
  });

  // ----- сохранение -----
  on("#fPost", "submit", async (e) => {
    e.preventDefault(); if (!ED || ED.busy) return;
    const f = e.target, civ = safeUrl(f.civitai_url.value), ed = ED, title = f.title.value.trim();
    if (!title) return toast("У поста должно быть название", "err");
    if (civ === null) return toast("Ссылка должна начинаться с https://", "err");
    const row = {
      title, lora_type: f.lora_type.value, audience: f.audience.value, civitai_url: civ || null, description: f.description.value.trim() || null, alt_note: f.alt_note.value.trim() || null,
      draft: f.draft.checked, publish_at: toIso(f.publish_at.value), tags: tagsEd.get(), alt_tags: altTagsEd.get(), labels: labelsEd.get(), ...(f.pinned ? { pinned: f.pinned.checked } : {})
    };
    ed.busy = true; $("#postSave").disabled = true; $("#fPost").classList.add("busy"); postStatus("Сохраняю…");
    try {
      const list = imgs.filter(hasPic);
      for (const i of list) if (i.file && !i.id) i.file = await C.shrink(i.file);
      const oldLink = ed.id ? (posts.find((x) => x.id === ed.id) || {}).link_image || null : null;
      if (ed.link && ed.link.file) postStatus("Загружаю картинку для ссылки…");
      row.link_image = await sendLink(ed);
      if (!ed.id) {
        const variantId = f.elements.variant_of.value || null;
        postStatus(list.length ? "Загружаю картинки…" : "Сохраняю…");
        await A.postCreate({ ...row, kind: formKind(), variant_of: variantId }, list.map((i) => ({ file: i.file, caption: i.caption.trim(), audience: i.audience })));
      } else {
        await A.postUpdate(ed.id, row);
        if (oldLink && oldLink !== row.link_image) { try { await A.linkImageRemove(oldLink); } catch (x) {} }
        // сначала новые, потом порядок и подписи, удаление последним: при обрыве связи картинки не пропадут
        let n = 0; const fresh = list.filter((i) => !i.id).length;
        for (let k = 0; k < list.length; k++) {
          const i = list[k]; if (i.id) continue;
          postStatus("Загружаю картинку " + ++n + " из " + fresh + "…");
          const cap = i.caption.trim(), r = await A.imageAdd(ed.id, i.file, cap, k, i.audience);
          i.id = r.id; i.saved = { caption: cap, audience: i.audience, position: k }; ed.orig.add(r.id);
        }
        postStatus("Сохраняю порядок…");
        await Promise.all(list.map(async (i, k) => {
          const now = { caption: i.caption.trim(), audience: i.audience, position: k };
          if (Object.keys(now).some((q) => now[q] !== i.saved[q])) { await A.imageUpdate(i.id, now); i.saved = now; }
        }));
        const keep = new Set(list.map((i) => i.id)), was = (posts.find((x) => x.id === ed.id) || { images: [] }).images;
        for (const id of [...ed.orig]) if (!keep.has(id)) { const im = was.find((x) => x.id === id); if (im) await A.imageRemove(im); ed.orig.delete(id); }
      }
      ed.dirty = false; ed.busy = false;
      posts = await A.posts(); drawGallery();
      if (ed.id) { const p = posts.find((x) => x.id === ed.id), y = window.scrollY; if (p) { openPost(p); window.scrollTo({ top: y, behavior: "instant" }); } toast("Пост сохранён"); }
      else { closeEditor(); toast(row.draft ? "Черновик сохранён" : row.publish_at && new Date(row.publish_at) > new Date() ? "Пост выйдет " + fmt(row.publish_at) : "Пост опубликован"); }
    } catch (err) { fail(err); ed.busy = false; if (ed.id) { try { posts = await A.posts(); } catch (x) {} } }
    finally { ed.busy = false; $("#postSave").disabled = false; $("#fPost").classList.remove("busy"); if (ED === ed) postStatus(); }
  });

  // ---------------- ПАРОЛИ ----------------
  async function loadPwState() {
    try { $("#pwState").textContent = (await A.altPasswordSet()) ? "Пароль задан. Посмотреть его нельзя, можно только заменить." : "Пароль ещё не задан, войти в закрытую версию никто не может."; }
    catch (e) { $("#pwState").textContent = ""; }
  }
  on("#fPw", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try { await A.setAltPassword(f.pw.value); f.reset(); say($("#pwMsg"), "ok", "Пароль сохранён. Старый больше не работает."); loadPwState(); } catch (err) { say($("#pwMsg"), "err", errText(err)); }
  });
  async function loadOwnState() {
    try { $("#ownState").textContent = (await A.ownCodeSet()) ? "Код задан. Увидеть его нельзя, можно только заменить." : "Код ещё не задан."; }
    catch (e) { $("#ownState").textContent = ""; }
  }
  on("#fOwn", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try { await A.setOwnCode(f.code.value); f.reset(); say($("#ownMsg"), "ok", "Код сохранён. Старый больше не работает."); loadOwnState(); } catch (err) { say($("#ownMsg"), "err", errText(err)); }
  });

  // ---------------- ГАЛЕРЕЯ LoRA ----------------
  const postTitle = (id) => { const p = posts.find((x) => x.id === id); return p ? p.title : "(пост удалён)"; };
  const galCard = (g, pend) => `<div class="gc" data-id="${esc(g.id)}">
      <a href="${esc(g.image_url)}" target="_blank" rel="noopener"><img src="${esc(g.image_url)}" alt="" loading="lazy" decoding="async"></a>
      <b>${esc(postTitle(g.post_id))}</b><small>${fmt(g.created_at)}${g.uploader ? " · " + esc(g.uploader) : ""}${pend ? "" : " · ♥ " + (g.hearts || 0)}</small>
      <input class="gcap" value="${esc(g.caption || "")}" placeholder="подпись" aria-label="Подпись" maxlength="300">
      <div>${pend ? `<button class="btn small red" data-a="ok" type="button">Одобрить</button><button class="btn small" data-a="no" type="button">Отклонить</button>` : `<button class="lnk bad" data-a="del" type="button">Удалить</button>`}</div></div>`;
  function drawGallery() {
    const pend = gallery.filter((g) => g.status === "pending"), ok = gallery.filter((g) => g.status === "approved");
    badge($("#galBadge"), pend.length); $("#galPendPanel").hidden = !pend.length;
    $("#galPending").innerHTML = pend.map((g) => galCard(g, true)).join("");
    const fl = $("#galFilter"), was = fl.value, ids = [...new Set(ok.map((g) => g.post_id))];
    fl.innerHTML = `<option value="">Все посты (${ok.length})</option>` + ids.map((id) => `<option value="${esc(id)}">${esc(postTitle(id))} (${ok.filter((g) => g.post_id === id).length})</option>`).join("");
    fl.value = ids.includes(was) ? was : "";
    $("#galApproved").innerHTML = ok.filter((g) => !fl.value || g.post_id === fl.value).map((g) => galCard(g)).join("") || `<p class="none">Опубликованных картинок пока нет</p>`;
    const sel = $("#galPostSel"), cur = sel.value;
    sel.innerHTML = posts.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}${p.audience === "alt" ? " (только свои)" : ""}</option>`).join("");
    if (cur) sel.value = cur;
  }
  on("#galFilter", "change", () => drawGallery());
  on("#galx", "click", async (e) => {
    const c = e.target.closest(".gc"), b = e.target.closest("[data-a]"); if (!c || !b) return;
    const g = gallery.find((x) => x.id === c.dataset.id); if (!g) return;
    const cap = c.querySelector(".gcap").value.trim(), a = b.dataset.a;
    if (a !== "ok" && !confirm(a === "no" ? "Отклонить и удалить эту картинку?" : "Удалить картинку из галереи?")) return;
    b.disabled = true;
    try {
      if (a === "ok") { if (cap !== (g.caption || "")) await A.galleryUpdate(g.id, cap); await A.galleryApprove(g.id); } else await A.galleryDelete(g);
      gallery = await A.galleryList(); drawGallery(); toast(a === "ok" ? "Картинка опубликована" : "Картинка удалена");
    } catch (err) { b.disabled = false; fail(err); }
  });
  on("#galApproved", "change", async (e) => {
    const c = e.target.closest(".gc"), g = c && gallery.find((x) => x.id === c.dataset.id); if (!g) return;
    try { await A.galleryUpdate(g.id, e.target.value.trim()); g.caption = e.target.value.trim(); toast("Подпись сохранена"); } catch (err) { fail(err); }
  });
  on("#fGalAdmin", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button.red"), out = $("#galAdminMsg"), files = [...f.files.files]; if (!files.length) return;
    btn.disabled = true;
    try {
      let n = 0;
      for (const file of files) { say(out, "ok", "Загружаю " + (n + 1) + " из " + files.length + "…"); await A.galleryAdd(f.post.value, file, f.caption.value.trim()); n++; }
      say(out, "ok", "Загружено: " + n); f.files.value = ""; f.caption.value = "";
    } catch (err) { say(out, "err", errText(err)); }
    btn.disabled = false;
    try { gallery = await A.galleryList(); drawGallery(); } catch (err) { fail(err); }
  });

  // ---------------- ВОПРОС-ОТВЕТ ----------------
  const shortV = (v) => String(v || "").slice(0, 8);
  const qaView = seg("#qaView", () => drawQa());
  const openThreads = new Set();
  // одна форма ответа на все вопросы: при перерисовке переезжает целиком, набранный текст не теряется
  const qaForm = document.createElement("form"); qaForm.className = "qrep"; let qaTo = null;
  qaForm.innerHTML = `<textarea name="body" rows="3" maxlength="3000" placeholder="твой ответ" aria-label="Ответ"></textarea><div class="oneline"><input type="file" name="file" accept="image/*" aria-label="Картинка"><button type="button" class="btn small" data-a="cancel">Отмена</button><button class="btn small red" type="submit">Ответить</button></div>`;
  async function loadQa() {
    if (IS_ADMIN) { try { $("#qaPremod").checked = (await A.settingGet("qa_premod")) === "1"; } catch (e) {} }
    qa = await A.qaList(); bans = await A.qaBans(); drawQa();
  }
  function qaItem(p, byId, pend) {
    const op = p.thread_id ? byId[p.thread_id] : p, who = p.is_admin ? (p.staff_role === "mod" ? "модератор" : "автор") : "";
    return `<div class="qm${p.is_admin ? " adm" : ""}" data-id="${esc(p.id)}">
      ${p.thread_id ? (pend ? `<small>ответ в «${esc((op && op.subject) || "")}»</small>` : "") : `<b class="qs">${esc(p.subject || "Без темы")}</b>`}
      <div class="qh"><b>${esc(p.name || "Аноним")}</b>${who ? ` <span class="tagw">${who}</span>` : ""}${p.pinned ? ` <span class="tagw">закреплено</span>` : ""}${p.audience === "alt" ? ` <span class="tagw">только свои</span>` : ""} <small>№${p.num} · ${fmt(p.created_at)}${p.is_admin ? "" : ` · <span title="Устройство ${esc(shortV(p.voter_id))}${p.ip_hash ? ", адрес " + esc(shortV(p.ip_hash)) : ""}">ID ${esc(p.poster_id)}</span>`}</small></div>
      ${p.body ? `<div class="qtext">${esc(p.body)}</div>` : ""}${p.image_url ? `<a href="${esc(p.image_url)}" target="_blank" rel="noopener"><img src="${esc(p.image_url)}" alt="" loading="lazy"></a>` : ""}
      <div class="qa-b">
        ${pend ? `<button type="button" class="btn small red" data-a="ok">Одобрить</button>` : ""}
        ${!p.thread_id && !pend ? `<button type="button" class="btn small red" data-a="reply">Ответить</button><button type="button" class="lnk" data-a="pin">${p.pinned ? "Открепить" : "Закрепить"}</button>` : ""}
        <button type="button" class="lnk bad" data-a="del">Удалить</button>
        ${p.is_admin ? "" : `<button type="button" class="lnk" data-a="mod">Предупредить или забанить</button><button type="button" class="lnk bad" data-a="all">Удалить всё с этого ID</button>`}
      </div></div>`;
  }
  function drawQa() {
    const byId = {}; qa.forEach((p) => (byId[p.id] = p));
    const pend = qa.filter((p) => p.status === "pending"), ok = qa.filter((p) => p.status === "approved"), ops = ok.filter((p) => !p.thread_id);
    badge($("#qaBadge"), pend.length); $("#qaPendingPanel").hidden = !pend.length;
    $("#qaPending").innerHTML = pend.map((p) => qaItem(p, byId, true)).join("");
    const rep = {}; ok.filter((p) => p.thread_id).forEach((p) => (rep[p.thread_id] = rep[p.thread_id] || []).push(p));
    const byAge = (a, b) => new Date(a.created_at) - new Date(b.created_at);
    const wait = (o) => !o.is_admin && !(rep[o.id] || []).some((r) => r.is_admin);
    if (!["wait", "all"].includes(qaView.get())) qaView.set(ops.some(wait) ? "wait" : "all");
    qaView.fill([["wait", "Без ответа", ops.filter(wait).length], ["all", "Все", ops.length]]);
    const q = $("#qaSearch").value.trim().toLowerCase(), hit = (p) => [p.subject, p.body, p.name, p.poster_id, "№" + p.num].join(" ").toLowerCase().includes(q);
    const list = ops.filter((o) => (q ? hit(o) || (rep[o.id] || []).some(hit) : qaView.get() === "all" || wait(o) || o.id === qaTo)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || new Date(b.bumped_at || b.created_at) - new Date(a.bumped_at || a.created_at));
    $("#qaAll").innerHTML = list.map((o) => { const rs = (rep[o.id] || []).sort(byAge);
      return `<article class="panel qt" data-t="${esc(o.id)}">${qaItem(o, byId)}<div class="qf"></div>${rs.length ? `<details class="inner" ${q || openThreads.has(o.id) ? "open" : ""}><summary>${plural(rs.length, "ответ", "ответа", "ответов")}</summary>${rs.map((r) => qaItem(r, byId)).join("")}</details>` : ""}</article>`; }).join("") || `<div class="panel none">${q ? "Ничего не нашлось" : qaView.get() === "wait" ? "На всё отвечено" : "Пока нет сообщений"}</div>`;
    putReply();
    $("#banCount").textContent = bans.length ? "(" + bans.length + ")" : "";
    $("#qaBans").innerHTML = bans.length ? bans.map((b) => `<div class="li" data-ban="${esc(b.id)}"><div><b>${b.kind === "ip" ? "Адрес" : "Устройство"} ${esc(shortV(b.value))}</b>
        <small>${b.until ? (new Date(b.until) < new Date() ? "истёк " : "до ") + fmt(b.until) : "навсегда"}${b.reason ? " · " + esc(b.reason) : ""}</small></div><button type="button" class="btn small" data-a="unban">Снять бан</button></div>`).join("") : `<p class="none">Блокировок нет</p>`;
  }
  function putReply() { const s = qaTo && $(`.qt[data-t="${qaTo}"] > .qf`); if (s) s.appendChild(qaForm); else qaForm.remove(); }
  on("#qaSearch", "input", () => drawQa());
  document.addEventListener("toggle", (e) => { const t = e.target.closest && e.target.closest(".qt"); if (t && !$("#qaSearch").value) openThreads[e.target.open ? "add" : "delete"](t.dataset.t); }, true);
  on("#qaPremod", "change", async (e) => {
    try { await A.settingSet("qa_premod", e.target.checked ? "1" : "0"); toast("Сохранено"); } catch (err) { fail(err); e.target.checked = !e.target.checked; }
  });
  qaForm.addEventListener("submit", async (e) => {
    e.preventDefault(); const btn = qaForm.querySelector(".red"); btn.disabled = true;
    try {
      await A.qaReply(qaTo, qaForm.body.value, qaForm.file.files[0] || null);
      qaForm.reset(); openThreads.add(qaTo); qaTo = null; qa = await A.qaList(); drawQa(); toast("Ответ опубликован");
    } catch (err) { fail(err); } finally { btn.disabled = false; }
  });
  on("#qax", "click", async (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const a = b.dataset.a, ban = b.closest("[data-ban]");
    try {
      if (a === "unban") { const x = bans.find((y) => String(y.id) === ban.dataset.ban); if (x) { await A.qaUnban(x.id); bans = await A.qaBans(); drawQa(); toast("Бан снят"); } return; }
      if (a === "cancel") { qaForm.reset(); qaTo = null; qaForm.remove(); return; }
      const m = b.closest(".qm"), p = m && qa.find((x) => x.id === m.dataset.id); if (!p) return;
      if (a === "reply") { qaTo = p.id; putReply(); qaForm.body.focus(); return; }
      if (a === "mod") return openMod(p);
      if (a === "ok") await A.qaApprove(p.id);
      else if (a === "pin") await A.qaPin(p.id, !p.pinned);
      else if (a === "del") { if (!confirm(p.thread_id ? "Удалить это сообщение?" : "Удалить вопрос вместе со всеми ответами?")) return; await A.qaDelete(p); }
      else if (a === "all") { if (!confirm("Удалить ВСЕ сообщения с этого устройства?")) return; await A.qaDeleteByVoter(p.voter_id); }
      else return;
      qa = await A.qaList(); drawQa(); toast(a === "ok" ? "Сообщение опубликовано" : a === "pin" ? "Сохранено" : "Удалено");
    } catch (err) { fail(err); }
  });

  // модерация: предупреждение или бан
  let modTarget = null;
  function openMod(p) {
    modTarget = p;
    $("#modWho").textContent = `Сообщение №${p.num}, ID ${p.poster_id}, устройство ${shortV(p.voter_id)}`;
    $("#fMod").reset(); $("#modMsg").innerHTML = "";
    $("#dlgMod").showModal();
  }
  on("#modCancel", "click", () => $("#dlgMod").close());
  on("#modWarn", "click", async () => {
    try {
      await A.qaWarn(modTarget.voter_id, $("#fMod").text.value, modTarget.num);
      $("#dlgMod").close(); toast("Предупреждение отправлено: человек увидит его, когда зайдёт во вкладку");
    } catch (err) { say($("#modMsg"), "err", errText(err)); }
  });
  on("#modBan", "click", async () => {
    const f = $("#fMod");
    try {
      await A.qaBan({ voter: modTarget.voter_id, ipHash: modTarget.ip_hash, reason: f.text.value.trim(), days: parseInt(f.days.value, 10), byIp: f.byIp.checked });
      $("#dlgMod").close(); bans = await A.qaBans(); drawQa(); toast("Заблокировано");
    } catch (err) { say($("#modMsg"), "err", errText(err)); }
  });

  // ---------------- ФУНКЦИИ САЙТА ----------------
  const FLAG_LABELS = {
    variants: "Варианты постов: кнопки «Тоня / Буба» над «Описание» и «Галерея»",
    creator_tag: "Тег «Создано …» на постах модератора",
    qa_rating: "Оценки (сердечки) в «Вопрос-ответ»",
    qa_pin: "Закрепы в «Вопрос-ответ»"
  };
  function drawFlags() {
    $("#flagBox").innerHTML = Object.entries(FLAG_LABELS).map(([k, t]) =>
      `<label class="chk"><input type="checkbox" data-flag="${k}" ${flagsState[k] !== false ? "checked" : ""}> ${esc(t)}</label>`).join("");
  }
  on("#flagBox", "change", async (e) => {
    const c = e.target.closest("[data-flag]"); if (!c) return;
    try { await A.flagSet(c.dataset.flag, c.checked); flagsState[c.dataset.flag] = c.checked; say($("#globalMsg"), "ok", "Сохранено."); }
    catch (err) { c.checked = !c.checked; say($("#globalMsg"), "err", errText(err)); }
  });

  // ---------------- МОДЕРАТОРЫ ----------------
  async function loadStaff() {
    const list = await A.staffList();
    $("#staffList").innerHTML = list.map((s) => `<div class="li" data-uid="${esc(s.user_id)}"><div><b>${esc(s.name)}</b>
      <small>${s.role === "admin" ? "админ" : "модератор"}${s.email ? " · " + esc(s.email) : ""}${s.tag ? " · тег «" + esc(s.tag) + "»" : ""}</small></div>
      ${s.role === "mod" ? `<button class="lnk bad sdel" type="button">Убрать</button>` : ""}</div>`).join("");
  }
  on("#fStaff", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, out = $("#staffMsg");
    try { await A.staffAdd(f.email.value.trim(), f.name.value.trim(), f.tag.value.trim()); f.reset(); say(out, "ok", "Модератор добавлен. Пусть заходит на mod.html."); loadStaff(); }
    catch (err) { say(out, "err", err.message || String(err)); }
  });
  on("#staffList", "click", async (e) => {
    if (!e.target.classList.contains("sdel")) return;
    if (!confirm("Убрать модератора? Его посты останутся на сайте.")) return;
    try { await A.staffRemove(e.target.closest("[data-uid]").dataset.uid); loadStaff(); } catch (err) { say($("#globalMsg"), "err", errText(err)); }
  });

  // порядок строк стрелками: номера пересчитываются сами
  async function moveRow(list, id, d, save) {
    const i = list.findIndex((x) => String(x.id) === id), j = i + d; if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    for (let k = 0; k < list.length; k++) if ((list[k].position || 0) !== k) await save({ ...list[k], position: k });
  }
  const arrows = (i, n) => `<span class="mv"><button type="button" data-a="up" title="Выше" aria-label="Выше" ${i ? "" : "disabled"}>↑</button><button type="button" data-a="down" title="Ниже" aria-label="Ниже" ${i < n - 1 ? "" : "disabled"}>↓</button></span>`;

  // ---------------- ПОЛЕЗНЫЕ ССЫЛКИ ----------------
  let linkRows = [], topicRows = [];
  const linksOf = (tid) => linkRows.filter((l) => (topicRows.some((t) => t.id === l.topic_id) ? l.topic_id : "") === tid);
  const topicOpts = (cur) => [{ id: "", title: "Без темы" }, ...topicRows].map((t) => `<option value="${esc(t.id)}"${t.id === (cur || "") ? " selected" : ""}>${esc(t.title)}</option>`).join("");
  async function loadLinksAdmin() { [linkRows, topicRows] = await Promise.all([api.links(), api.linkTopics()]); drawLinks(); }
  // обложки тем: ключ = id темы или "new"; { file, url } = новая картинка, null = убрать, нет ключа = без изменений
  const covers = new Map();
  const coverBox = (key, url) => {
    const c = covers.get(key), src = c === null ? "" : c ? c.url : url || "";
    return `<span class="lb">Обложка</span><div class="tcov" data-cov="${esc(key)}">${src ? `<img src="${esc(src)}" alt="">` : `<i>Без обложки</i>`}
      <label class="btn small lcup">${src ? "Заменить картинку" : "Выбрать картинку"}<input type="file" accept="image/*"></label>${src ? `<button class="lnk bad" data-t="nocover" type="button">Убрать</button>` : ""}</div>`;
  };
  const coverWrap = (key) => (key === "new" ? $("#ftCover") : $$("#linkRows [data-topic]").find((x) => x.dataset.topic === key).querySelector(".tcw"));
  function setCover(key, v) {
    const old = covers.get(key); if (old) URL.revokeObjectURL(old.url);
    if (v === undefined) covers.delete(key); else covers.set(key, v);
    const t = topicRows.find((x) => x.id === key); coverWrap(key).innerHTML = coverBox(key, t && t.cover_url);
  }
  on("#linkx", "change", async (e) => {
    const f = e.target.type === "file" && e.target.files[0], key = f && e.target.closest("[data-cov]").dataset.cov; if (!f) return;
    try {
      const file = new File([await f.arrayBuffer()], f.name, { type: f.type });   // копия в память: исходный файл могут сразу удалить
      try { (await createImageBitmap(file)).close(); } catch (x) { throw new Error("не получилось открыть эту картинку, попробуй другую"); }
      setCover(key, { file, url: URL.createObjectURL(file) });
    } catch (err) { fail(err); }
  });
  on("#linkx", "click", (e) => { const b = e.target.closest("[data-t=nocover]"); if (b) { const key = b.closest("[data-cov]").dataset.cov; setCover(key, key === "new" ? undefined : null); } });
  // сохранить тему вместе с обложкой; старая картинка удаляется только после успешного сохранения
  async function saveTopic(key, t) {
    const c = covers.get(key), was = t.cover_path || null, path = c ? await A.linkCoverUpload(c.file) : c === null ? null : was;
    try { await A.linkTopicSave({ ...t, cover_path: path }); }
    catch (e) { if (c) A.linkCoverRemove(path).catch(() => {}); throw e; }
    if (was && was !== path) A.linkCoverRemove(was).catch(() => {});
    if (c) URL.revokeObjectURL(c.url); covers.delete(key);
  }
  const linkRow = (l, i, n) => `
      <div class="fr" data-id="${esc(l.id)}">${arrows(i, n)}<details><summary><b>${esc(l.title)}</b><small>${esc(l.author_name || l.site_url || "")}</small></summary>
        <label>Тема</label><select class="ltp" aria-label="Тема">${topicOpts(l.topic_id)}</select>
        <div class="g2">
          <div><label>Заголовок</label><input class="lt" value="${esc(l.title)}" maxlength="120"></div>
          <div><label>Оригинальный автор</label><input class="lan" value="${esc(l.author_name || "")}" maxlength="80"></div>
          <div><label>Кнопка «Автор этого сайта»</label><input class="lau" value="${esc(l.author_url || "")}" placeholder="https://…"></div>
          <div><label>Кнопка «Перейти на сайт»</label><input class="lsu" value="${esc(l.site_url || "")}" placeholder="https://…"></div>
        </div>
        <label>Пояснение</label><textarea class="lbody" maxlength="4000" data-fmt>${esc(l.body || "")}</textarea>
        <div class="row"><button class="lnk bad" data-a="del" type="button">Удалить</button><button class="btn small red" data-a="save" type="button">Сохранить</button></div></details></div>`;
  function drawLinks() {
    const sel = $("#fkTopic"), rest = linksOf(""), body = (rows, none) => rows.length ? rows.map((l, i) => linkRow(l, i, rows.length)).join("") : `<p class="none">${none}</p>`;
    sel.innerHTML = topicOpts(sel.value);
    for (const [k, c] of covers) if (k !== "new") { if (c) URL.revokeObjectURL(c.url); covers.delete(k); }
    if (!$("#ftCover").firstChild) $("#ftCover").innerHTML = coverBox("new");
    $("#linkRows").innerHTML = topicRows.map((t, i) => `
      <div class="panel ltp-box" data-topic="${esc(t.id)}">
        <div class="ltp-h">${arrows(i, topicRows.length)}${t.cover_url ? `<img src="${esc(t.cover_url)}" alt="">` : ""}<h3>${esc(t.title)}</h3><button class="btn small" data-t="add" type="button">＋ Ссылка в тему</button></div>
        <details class="inner"><summary>Изменить тему</summary>
          <label>Название</label><input class="tt" value="${esc(t.title)}" maxlength="80">
          <label>Короткое описание</label><input class="tb" value="${esc(t.body || "")}" maxlength="300">
          <div class="tcw">${coverBox(t.id, t.cover_url)}</div>
          <div class="row"><button class="lnk bad" data-t="del" type="button">Удалить тему</button><button class="btn small red" data-t="save" type="button">Сохранить</button></div>
        </details>
        ${body(linksOf(t.id), "В этой теме пока нет ссылок")}
      </div>`).join("")
      + (rest.length || !topicRows.length ? `<div class="panel ltp-box">${topicRows.length ? `<div class="ltp-h"><h3>Без темы</h3></div>` : ""}${body(rest, "Ссылок пока нет")}</div>` : "");
    F.attachAll($("#linkRows")); F.attachAll($("#fLink"));
  }
  function readLink(box) {
    const au = httpUrl(box.au), su = httpUrl(box.su);
    if (au === null || su === null) throw new Error("ссылки должны начинаться с http:// или https://");
    if (!box.title) throw new Error("нужен заголовок");
    return { title: box.title, body: box.body || null, author_name: box.an || null, author_url: au || null, site_url: su || null, topic_id: box.topic || null, position: box.pos || 0 };
  }
  on("#fLink", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      await A.linkSave(readLink({ topic: f.topic_id.value, title: f.title.value.trim(), body: f.body.value.trim(), an: f.author_name.value.trim(), au: f.author_url.value, su: f.site_url.value }));
      f.reset(); $("#linkMsg").innerHTML = ""; $("#linkAdd").open = false; await loadLinksAdmin(); toast("Ссылка добавлена");
    } catch (err) { say($("#linkMsg"), "err", errText(err)); }
  });
  on("#fTopic", "submit", async (e) => {
    e.preventDefault(); const f = e.target, title = f.title.value.trim(), go = f.querySelector("[type=submit]");
    if (go.disabled) return; go.disabled = true;
    try {
      if (!title) throw new Error("нужно название темы");
      await saveTopic("new", { title, body: f.body.value.trim(), position: topicRows.reduce((m, t) => Math.max(m, t.position + 1), 0) });
      f.reset(); setCover("new"); $("#topicMsg").innerHTML = ""; $("#topicAdd").open = false; await loadLinksAdmin(); toast("Тема создана");
    } catch (err) { say($("#topicMsg"), "err", errText(err)); }
    finally { go.disabled = false; }
  });
  async function topicClick(b) {
    const box = b.closest("[data-topic]"), id = box.dataset.topic, t = topicRows.find((x) => x.id === id), a = b.dataset.t || b.dataset.a;
    if (a === "add") {
      $("#linkAdd").open = true; $("#fkTopic").value = id;
      $("#linkAdd").scrollIntoView({ block: "start" }); $("#fkT").focus({ preventScroll: true });
    } else if (a === "up" || a === "down") {
      b.disabled = true; await moveRow(topicRows, id, a === "up" ? -1 : 1, A.linkTopicSave); await loadLinksAdmin();
    } else if (a === "save") {
      const title = box.querySelector(".tt").value.trim(); if (!title) throw new Error("нужно название темы");
      b.disabled = true;
      try { await saveTopic(id, { ...t, title, body: box.querySelector(".tb").value.trim() }); } finally { b.disabled = false; }
      await loadLinksAdmin(); toast("Тема сохранена");
    } else if (a === "del") {
      const n = linksOf(id).length;
      if (!confirm("Удалить тему «" + t.title + "»?" + (n ? " Ссылки из неё не удалятся, они окажутся без темы." : ""))) return;
      await A.linkTopicDelete(id); if (t.cover_path) A.linkCoverRemove(t.cover_path).catch(() => {}); await loadLinksAdmin(); toast("Тема удалена");
    }
  }
  on("#linkRows", "click", async (e) => {
    const b = e.target.closest("[data-a], [data-t]"), box = e.target.closest(".fr"); if (!b) return;
    try {
      if (!box) return await topicClick(b);
      const id = box.dataset.id, l = linkRows.find((x) => String(x.id) === id), v = (c) => box.querySelector(c).value.trim(), a = b.dataset.a;
      if (a === "up" || a === "down") { b.disabled = true; await moveRow(linksOf(b.closest("[data-topic]") ? b.closest("[data-topic]").dataset.topic : ""), id, a === "up" ? -1 : 1, A.linkSave); await loadLinksAdmin(); }
      else if (a === "save") {
        const topic = v(".ltp"), same = topic === (l.topic_id || "");   // в новой теме ссылка встаёт первой
        await A.linkSave({ id, ...readLink({ topic, title: v(".lt"), body: v(".lbody"), an: v(".lan"), au: v(".lau"), su: v(".lsu"), pos: same ? l.position : 0 }) }); await loadLinksAdmin(); toast("Ссылка сохранена");
      }
      else if (a === "del") { if (!confirm("Удалить ссылку «" + l.title + "»?")) return; await A.linkDelete(id); await loadLinksAdmin(); toast("Ссылка удалена"); }
    } catch (err) { fail(err); }
  });

  // ---------------- ТЕЛЕФОН (ответы на фразы) ----------------
  let phoneRows = [];
  const lines = (v) => String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);
  function readPhone(p) {
    const phrases = [...new Set(lines(p.phrases))], replies = lines(p.replies);
    if (!phrases.length || !replies.length) throw new Error("нужна хотя бы одна фраза и один ответ");
    if (phrases.some((x) => !/[\p{L}\p{N}]/u.test(x))) throw new Error("в каждой фразе должна быть хотя бы одна буква или цифра");
    if (phrases.some((x) => x.length > 200)) throw new Error("фраза не длиннее 200 символов");
    if (phrases.length > 30 || replies.length > 20) throw new Error("не больше 30 фраз и 20 ответов в одной карточке");
    if (replies.some((x) => x.length > 600)) throw new Error("ответ не длиннее 600 символов");
    return { phrases, replies, match: p.match, enabled: p.enabled !== false, position: p.position || 0 };
  }
  // пока в базе нет таблицы, остальная админка должна работать
  async function loadPhone() {
    const box = $("#phoneRows"); if (!box) return;
    try {
      phoneRows = await A.phoneList();
      box.innerHTML = phoneRows.length ? phoneRows.map((l, i) => `
        <div class="fr" data-id="${esc(l.id)}">${arrows(i, phoneRows.length)}<details><summary><b>${esc(l.phrases.join(", "))}</b><small>${l.enabled ? "" : "выключено · "}${esc(l.replies.join(" / "))}</small></summary>
          <div class="g2">
            <div><label>Фразы посетителя</label><textarea class="php" rows="${Math.min(8, Math.max(3, l.phrases.length))}">${esc(l.phrases.join("\n"))}</textarea></div>
            <div><label>Ответы телефона</label><textarea class="phr" rows="${Math.min(8, Math.max(3, l.replies.length))}">${esc(l.replies.join("\n"))}</textarea></div>
          </div>
          <label>Когда отвечать</label><select class="phm">${opt("exact", l.match, "Фраза написана целиком")}${opt("contains", l.match, "Фраза встречается в сообщении")}</select>
          <label class="chk"><input type="checkbox" class="phon" ${l.enabled ? "checked" : ""}> Включено</label>
          <div class="row"><button class="lnk bad" data-a="del" type="button">Удалить</button><button class="btn small red" data-a="save" type="button">Сохранить</button></div></details></div>`).join("") : `<p class="none">Ответов пока нет</p>`;
      const d = $("#fPhoneDef").def; if (document.activeElement !== d) d.value = await A.settingGet("phone_unknown");
    } catch (err) { box.innerHTML = `<div class="msg err">Не удалось загрузить ответы телефона: ${esc((err && err.message) || err)}</div>`; }
  }
  on("#fPhone", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      await A.phoneSave(readPhone({ phrases: f.phrases.value, replies: f.replies.value, match: f.match.value, position: Math.max(-1, ...phoneRows.map((l) => l.position || 0)) + 1 }));
      f.reset(); $("#phoneMsg").innerHTML = ""; $("#phoneAdd").open = false; await loadPhone(); toast("Ответ добавлен");
    } catch (err) { say($("#phoneMsg"), "err", errText(err)); }
  });
  on("#fPhoneDef", "submit", async (e) => {
    e.preventDefault(); const out = $("#phoneDefMsg");
    try { await A.settingSet("phone_unknown", lines(e.target.def.value).join("\n")); say(out, "ok", "Сохранено."); } catch (err) { say(out, "err", errText(err)); }
  });
  on("#fPhoneTest", "submit", async (e) => {
    e.preventDefault(); const out = $("#phoneTestMsg");
    const r = await api.phoneSay(e.target.t.value);
    say(out, r.hit ? "ok" : "err", r.hit ? "Телефон: " + r.reply : "Фраза незнакома. Телефон: " + (r.reply || "Не узнаю тебя."));
  });
  on("#phoneRows", "click", async (e) => {
    const box = e.target.closest(".fr"), b = e.target.closest("[data-a]"); if (!box || !b) return;
    const id = box.dataset.id, l = phoneRows.find((x) => String(x.id) === id), v = (c) => box.querySelector(c), a = b.dataset.a;
    try {
      if (a === "up" || a === "down") { b.disabled = true; await moveRow(phoneRows, id, a === "up" ? -1 : 1, A.phoneSave); await loadPhone(); }
      else if (a === "save") { await A.phoneSave({ id, ...readPhone({ phrases: v(".php").value, replies: v(".phr").value, match: v(".phm").value, position: l.position, enabled: v(".phon").checked }) }); await loadPhone(); toast("Ответ сохранён"); }
      else if (a === "del") { if (!confirm("Удалить этот ответ?")) return; await A.phoneDelete(id); await loadPhone(); toast("Ответ удалён"); }
    } catch (err) { fail(err); }
  });

  // ---------------- СТАТЬИ (черновики и публикация) ----------------
  let artList = [], art = null;
  async function loadArticlesAdmin() { artList = await A.articleList(); drawArtRows(); }
  function drawArtRows() {
    $("#artRows").innerHTML = artList.length ? artList.map((a) => `<div class="li" data-aid="${esc(a.id)}">
      ${a.cover_url ? `<img src="${esc(a.cover_url)}" alt="" loading="lazy">` : ""}<div><b>${esc(a.title)}</b>${a.status === "published" ? "" : ` <span class="tagw">черновик</span>`}
        <small>${a.tags.length ? esc(a.tags.join(", ")) + " · " : ""}♥ ${a.hearts || 0} · изменено ${fmt(a.updated_at || a.created_at)}</small></div>
      <button class="lnk bad adel" type="button">Удалить</button><button class="btn small aedit" type="button">Изменить</button></div>`).join("")
      : `<p class="none">Статей пока нет</p>`;
  }
  const blankBlock = () => ({ image: "", caption: "", note: "", divider: true });
  function openArt(a) {
    art = a ? {
      id: a.id, title: a.title, description: a.description || "", cover: a.cover_path || a.cover || "", tags: (a.tags || []).join(", "), status: a.status,
      content: { tabs: a.content.tabs.map((t) => ({ title: t.title, blocks: t.blocks.map((b) => ({ image: b.image || "", caption: b.caption || "", note: b.note || "", divider: !!b.divider })) })) }, dirty: false
    } : { id: null, title: "", description: "", cover: "", tags: "", status: "draft", content: { tabs: [{ title: "Вкладка 1", blocks: [blankBlock()] }] }, dirty: false };
    drawArtEditor();
    window.scrollTo(0, 0);
  }
  function blockHtml(b, ti, bi, n) {
    const url = b.image ? A.articleUrl(b.image) : "";
    return `<div class="blk"><div class="blk-i">${url ? `<img src="${esc(url)}" alt="">` : `<i>нет картинки</i>`}
        <label class="btn small">${url ? "Заменить" : "Выбрать файл"}<input type="file" accept="image/*" data-up="block" data-ti="${ti}" data-bi="${bi}"></label></div>
      <div class="blk-t"><label>Подпись</label><input data-bf="caption" data-ti="${ti}" data-bi="${bi}" maxlength="400" value="${esc(b.caption)}">
      <label>Заметка</label><textarea data-bf="note" data-ti="${ti}" data-bi="${bi}" rows="2" maxlength="3000" data-fmt>${esc(b.note)}</textarea>
      <label class="chk"><input type="checkbox" data-bf="divider" data-ti="${ti}" data-bi="${bi}" ${b.divider ? "checked" : ""}> Разделитель после блока</label></div>
      <span class="mv"><button class="blk-up" type="button" title="Выше" aria-label="Выше" data-ti="${ti}" data-bi="${bi}" ${bi === 0 ? "disabled" : ""}>↑</button><button class="blk-down" type="button" title="Ниже" aria-label="Ниже" data-ti="${ti}" data-bi="${bi}" ${bi === n - 1 ? "disabled" : ""}>↓</button><button class="blk-del" type="button" title="Удалить блок" aria-label="Удалить блок" data-ti="${ti}" data-bi="${bi}">×</button></span>
    </div>`;
  }
  function drawArtEditor() {
    const el = $("#artEditor");
    $("#artListPanel").hidden = !!art; el.hidden = !art;
    if (!art) return;
    const tabs = art.content.tabs, cov = art.cover ? A.articleUrl(art.cover) : "", pub = art.status === "published";
    el.innerHTML = `
      <div class="head"><button class="btn small" type="button" id="artClose">К списку</button><h2>${art.id ? "Статья" : "Новая статья"}</h2>${art.id && !pub ? `<span class="tagw">черновик</span>` : ""}</div>
      <div class="panel">
        <label for="aTitle">Название *</label><input id="aTitle" maxlength="160" value="${esc(art.title)}">
        <label for="aDesc">Короткое описание для списка</label><textarea id="aDesc" maxlength="1000" rows="3" data-fmt>${esc(art.description)}</textarea>
        <div class="g2">
          <div><label>Обложка, горизонтальная</label><div class="blk-i cov">${cov ? `<img src="${esc(cov)}" alt="">` : `<i>нет картинки</i>`}<label class="btn small">${cov ? "Заменить" : "Выбрать файл"}<input type="file" accept="image/*" data-up="cover"></label></div></div>
          <div><label for="aTags">Темы через запятую, по ним фильтруют</label><input id="aTags" value="${esc(art.tags)}" placeholder="обучение, теги"></div>
        </div>
      </div>
      ${tabs.map((t, ti) => `<div class="panel">
        <div class="ptop"><div class="grow"><label>Вкладка ${ti + 1}</label><input data-tf="title" data-ti="${ti}" maxlength="60" aria-label="Название вкладки" value="${esc(t.title)}"></div>
          <span class="mv"><button class="tab-up" type="button" title="Раньше" aria-label="Раньше" data-ti="${ti}" ${ti === 0 ? "disabled" : ""}>↑</button><button class="tab-down" type="button" title="Позже" aria-label="Позже" data-ti="${ti}" ${ti === tabs.length - 1 ? "disabled" : ""}>↓</button><button class="tab-del" type="button" title="Удалить вкладку" aria-label="Удалить вкладку" data-ti="${ti}">×</button></span></div>
        ${t.blocks.map((b, bi) => blockHtml(b, ti, bi, t.blocks.length)).join("")}
        <button class="btn small blk-add" type="button" data-ti="${ti}">Добавить блок</button>
      </div>`).join("")}
      <button class="btn" type="button" id="aAddTab">Добавить вкладку</button>
      <div class="savebar"><span id="artMsg"></span>
        <button class="btn" type="button" id="aSaveDraft">${pub ? "Снять с публикации" : "Сохранить черновик"}</button>
        <button class="btn red" type="button" id="aPublish">${pub ? "Сохранить" : "Опубликовать"}</button></div>`;
    F.attachAll(el);
  }
  // состояние обновляется сразу при вводе, поэтому ничего не теряется при перерисовке
  function syncArt(t) {
    if (!art) return;
    art.dirty = true;
    if (t.id === "aTitle") art.title = t.value;
    else if (t.id === "aDesc") art.description = t.value;
    else if (t.id === "aTags") art.tags = t.value;
    else if (t.dataset.tf === "title") art.content.tabs[+t.dataset.ti].title = t.value;
    else if (t.dataset.bf) { const b = art.content.tabs[+t.dataset.ti].blocks[+t.dataset.bi]; b[t.dataset.bf] = t.type === "checkbox" ? t.checked : t.value; }
  }
  on("#artEditor", "input", (e) => syncArt(e.target));
  on("#artEditor", "change", async (e) => {
    const t = e.target;
    if (t.dataset.up) {
      const file = t.files[0]; if (!file) return;
      if (file.size > MAX) return say($("#artMsg"), "err", "Файл больше 5 МБ: сожми картинку.");
      say($("#artMsg"), "ok", "Загружаю картинку…");
      try {
        const path = await A.articleImage(file);
        if (t.dataset.up === "cover") art.cover = path; else art.content.tabs[+t.dataset.ti].blocks[+t.dataset.bi].image = path;
        art.dirty = true; drawArtEditor(); say($("#artMsg"), "ok", "Картинка загружена. Не забудь сохранить.");
      } catch (err) { say($("#artMsg"), "err", errText(err)); }
      return;
    }
    syncArt(t);
  });
  function artPayload(status) {
    return {
      id: art.id, title: art.title.trim(), description: art.description.trim(), cover: art.cover,
      tags: art.tags.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12),
      content: { tabs: art.content.tabs.map((t) => ({ title: t.title.trim() || "Вкладка", blocks: t.blocks.map((b) => ({ image: b.image || "", caption: b.caption || "", note: b.note || "", divider: !!b.divider })) })) },
      status
    };
  }
  async function saveArt(status) {
    const out = $("#artMsg");
    if (!art.title.trim()) return say(out, "err", "Нужно название статьи.");
    if (status === "published" && !art.cover && !confirm("У статьи нет обложки. Всё равно опубликовать?")) return;
    try {
      art.id = await A.articleSave(artPayload(status));
      art.status = status; art.dirty = false;
      await loadArticlesAdmin(); drawArtEditor();
      say($("#artMsg"), "ok", status === "published" ? "Опубликовано." : "Сохранено в черновик.");
    } catch (err) { say(out, "err", errText(err)); }
  }
  on("#artNew", "click", () => openArt(null));
  on("#artRows", "click", async (e) => {
    const row = e.target.closest("[data-aid]"); if (!row) return;
    const a = artList.find((x) => x.id === row.dataset.aid); if (!a) return;
    if (e.target.classList.contains("aedit")) openArt(a);
    else if (e.target.classList.contains("adel")) {
      if (!confirm("Удалить статью «" + a.title + "» без возможности восстановления?")) return;
      try { await A.articleDelete(a); if (art && art.id === a.id) { art = null; drawArtEditor(); } loadArticlesAdmin(); } catch (err) { say($("#globalMsg"), "err", errText(err)); }
    }
  });
  on("#artEditor", "click", (e) => {
    const t = e.target, ti = +t.dataset.ti, bi = +t.dataset.bi;
    const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
    if (t.id === "artClose") { if (art.dirty && !confirm("Есть несохранённые изменения. Закрыть без сохранения?")) return; art = null; drawArtEditor(); return; }
    if (t.id === "aSaveDraft") return saveArt("draft");
    if (t.id === "aPublish") return saveArt("published");
    if (t.id === "aAddTab") { art.content.tabs.push({ title: "Вкладка " + (art.content.tabs.length + 1), blocks: [blankBlock()] }); art.dirty = true; return drawArtEditor(); }
    if (t.classList.contains("blk-add")) { art.content.tabs[ti].blocks.push(blankBlock()); }
    else if (t.classList.contains("blk-del")) { art.content.tabs[ti].blocks.splice(bi, 1); }
    else if (t.classList.contains("blk-up")) move(art.content.tabs[ti].blocks, bi, -1);
    else if (t.classList.contains("blk-down")) move(art.content.tabs[ti].blocks, bi, 1);
    else if (t.classList.contains("tab-up")) move(art.content.tabs, ti, -1);
    else if (t.classList.contains("tab-down")) move(art.content.tabs, ti, 1);
    else if (t.classList.contains("tab-del")) { if (!confirm("Удалить вкладку вместе с её блоками?")) return; art.content.tabs.splice(ti, 1); }
    else return;
    art.dirty = true; drawArtEditor();
  });
  window.addEventListener("beforeunload", (e) => { if (unsaved()) { e.preventDefault(); e.returnValue = ""; } });

  // ---------------- БАННЕР ----------------
  let bn = { on: false, image: "", link: "", alt: "" };
  async function loadBanner() {
    if (!$("#bnOn")) return;
    bn = await A.bannerGet();
    $("#bnOn").checked = !!bn.on; $("#bnLink").value = bn.link || ""; $("#bnAlt").value = bn.alt || "";
    drawBnPrev();
  }
  function drawBnPrev() { $("#bnPrev").innerHTML = bn.image ? `<img src="${esc(A.articleUrl(bn.image))}" alt="">` : `<p class="hint">Картинка не загружена.</p>`; }
  on("#bnFile", "change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > MAX) return say($("#bnMsg"), "err", "Файл больше 5 МБ: сожми картинку.");
    try { bn.image = await A.articleImage(file); drawBnPrev(); say($("#bnMsg"), "ok", "Загружено. Нажми «Сохранить баннер»."); }
    catch (err) { say($("#bnMsg"), "err", errText(err)); }
  });
  on("#bnSave", "click", async () => {
    const link = httpUrl($("#bnLink").value);
    if (link === null) return say($("#bnMsg"), "err", "Ссылка должна начинаться с http:// или https://");
    if ($("#bnOn").checked && !bn.image) return say($("#bnMsg"), "err", "Сначала загрузи картинку.");
    try { await A.bannerSet({ on: $("#bnOn").checked, image: bn.image, link, alt: $("#bnAlt").value.trim() }); say($("#bnMsg"), "ok", "Баннер сохранён."); }
    catch (err) { say($("#bnMsg"), "err", errText(err)); }
  });
  on("#bnDel", "click", async () => {
    bn.image = ""; $("#bnOn").checked = false; drawBnPrev();
    try { await A.bannerSet({ on: false, image: "", link: $("#bnLink").value.trim(), alt: $("#bnAlt").value.trim() }); say($("#bnMsg"), "ok", "Картинка убрана."); } catch (err) { say($("#bnMsg"), "err", errText(err)); }
  });

  // ---------------- СТАТИСТИКА (только админ) ----------------
  async function loadStats() {
    const box = $("#stBox"); if (!box) return;
    box.innerHTML = `<p class="dim">Загрузка…</p>`;
    try {
      if (typeof A.stats !== "function") throw new Error("обнови страницу (Ctrl+F5)");
      const s = await A.stats(+$("#stDays").value || 30);
      const tbl = (title, rows, cols) => `<div class="stcol"><h3>${title}</h3>${rows && rows.length ? `<table class="sttbl">${rows.map((r, i) => `<tr><td class="n">${i + 1}</td><td>${cols(r)}</td><td class="c">${r.n}</td></tr>`).join("")}</table>` : `<p class="dim">пока пусто</p>`}</div>`;
      box.innerHTML = `<div class="stsum"><div><b>${s.totals.open}</b><span>открытий постов</span></div><div><b>${s.totals.search}</b><span>поисковых запросов</span></div><div><b>${s.totals.copy}</b><span>копирований тегов</span></div></div>
        <div class="stgrid">
          ${tbl("Чаще всего открывают", s.open, (r) => esc(r.title))}
          ${tbl("Чаще всего копируют теги", s.copy, (r) => esc(r.title))}
          ${tbl("Что ищут", s.search, (r) => esc(r.q))}
          ${tbl("Самые востребованные заявки («мне тоже нужно»)", s.requests, (r) => esc(r.name))}
        </div>`;
    } catch (err) { box.innerHTML = `<p class="msg err">Не удалось загрузить: ${esc((err && err.message) || err)}</p>`; }
  }
  on("#stReload", "click", loadStats); on("#stDays", "change", loadStats);

  // ---------------- МЕТКИ (Anima, SDXL…) ----------------
  function knownLabels() {
    const m = new Map();
    const add = (x) => { const k = String(x).toLowerCase(); if (!m.has(k)) m.set(k, x); };
    (posts || []).forEach((p) => (p.labels || []).forEach(add));
    (tplList || []).forEach((t) => ((t.data && t.data.labels) || []).forEach(add));
    ["Anima", "SDXL"].forEach(add);
    return [...m.values()].sort((a, b) => a.localeCompare(b));
  }
  function labelsEditor(box, initial, onUser) {
    let list = (initial || []).slice();
    const has = (v) => list.some((x) => x.toLowerCase() === v.toLowerCase());
    const norm = (v) => String(v).replace(/\s+/g, " ").trim().slice(0, 24);
    function draw() {
      const rest = knownLabels().filter((k) => !has(k));
      box.classList.add("lbled");
      box.innerHTML = `<div class="lbl-now">${list.map((x, i) => `<span class="lbl-chip">${esc(x)}<button type="button" data-lrm="${i}" title="Убрать">×</button></span>`).join("")}<input class="lbl-in" maxlength="24" placeholder="${list.length ? "ещё…" : "метка, Enter"}" ${list.length >= 12 ? "disabled" : ""}></div>${rest.length ? `<div class="lbl-sug dim">Уже есть: ${rest.map((k) => `<button type="button" class="chip" data-ladd="${esc(k)}">+ ${esc(k)}</button>`).join("")}</div>` : ""}`;
    }
    function add(v) { v = norm(v); if (!v || has(v) || list.length >= 12) return false; list.push(v); draw(); if (onUser) onUser(); return true; }
    const onClick = (e) => {
      const r = e.target.closest("[data-lrm]"), a = e.target.closest("[data-ladd]");
      if (r) { list.splice(+r.dataset.lrm, 1); draw(); if (onUser) onUser(); }
      else if (a) { add(a.dataset.ladd); const i = box.querySelector(".lbl-in"); if (i) i.focus(); }
    };
    const onKey = (e) => {
      if (!e.target.classList.contains("lbl-in")) return;
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); if (add(e.target.value)) { const i = box.querySelector(".lbl-in"); if (i) i.focus(); } else e.target.value = ""; }
      else if (e.key === "Backspace" && !e.target.value && list.length) { list.pop(); draw(); if (onUser) onUser(); const i = box.querySelector(".lbl-in"); if (i) i.focus(); }
    };
    const onBlur = (e) => { if (e.target.classList && e.target.classList.contains("lbl-in") && e.target.value.trim()) add(e.target.value); };
    if (box._off) box._off();
    box.addEventListener("click", onClick); box.addEventListener("keydown", onKey); box.addEventListener("focusout", onBlur);
    box._off = () => { box.removeEventListener("click", onClick); box.removeEventListener("keydown", onKey); box.removeEventListener("focusout", onBlur); };
    draw();
    return { get: () => { const i = box.querySelector(".lbl-in"); if (i && i.value.trim()) add(i.value); return list.slice(); }, set: (x) => { list = (x || []).slice(); draw(); } };
  }

  // ---------------- ШАБЛОНЫ ПОСТОВ И СТРОКИ С ТЕГАМИ ----------------
  const VAR_RE = /\{([A-Za-zА-Яа-яЁё0-9_]+)\}/g;
  const BUILTIN = "название";
  let tplList = [], dirty = { desc: false, alt: false, tags: false, altTags: false, labels: false };
  const fv = {};   // значения переменных новой формы
  const tplStore = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  // редактор строк «название | значение | копировать | порядок»
  function rowsEditor(box, initial, onUser) {
    let rows = (initial || []).map((r) => ({ ...r }));
    function draw() {
      box.classList.add("rowsed");
      const mv = (i) => `<span class="mv"><button type="button" data-a="up" title="Выше" aria-label="Выше" ${i ? "" : "disabled"}>↑</button><button type="button" data-a="down" title="Ниже" aria-label="Ниже" ${i < rows.length - 1 ? "" : "disabled"}>↓</button><button type="button" data-a="del" title="Удалить" aria-label="Удалить">×</button></span>`;
      box.innerHTML = rows.map((r, i) => r.sep
        ? `<div class="trow tsep" data-i="${i}"><span class="tdots">разделитель</span>${mv(i)}</div>`
        : `<div class="trow" data-i="${i}"><input class="tl" maxlength="200" placeholder="название" aria-label="Название" value="${esc(r.label)}"><input class="tv" maxlength="600" placeholder="значение" aria-label="Значение" value="${esc(r.value)}"><label class="tc" title="Попадёт в кнопку «Скопировать теги LoRA и триггер-слово»"><input type="checkbox" class="tcopy" ${r.copy !== false ? "checked" : ""}> копировать</label>${mv(i)}</div>`).join("")
        + `<div class="radd"><button type="button" class="btn small" data-a="add">Добавить строку</button><button type="button" class="btn small" data-a="sep">Добавить разделитель</button></div>`;
    }
    if (box._off) box._off();
    const onInput = (e) => {
      const r = e.target.closest(".trow"); if (!r) return;
      const it = rows[+r.dataset.i]; if (!it) return;
      if (e.target.classList.contains("tl")) it.label = e.target.value;
      else if (e.target.classList.contains("tv")) it.value = e.target.value;
      else if (e.target.classList.contains("tcopy")) it.copy = e.target.checked;
      if (onUser) onUser();
    };
    const onClick = (e) => {
      const b = e.target.closest("[data-a]"); if (!b) return;
      const r = b.closest(".trow"), i = r ? +r.dataset.i : -1, a = b.dataset.a;
      if (a === "add") rows.push({ label: "", value: "", copy: true });
      else if (a === "sep") rows.push({ sep: true });
      else if (a === "del") rows.splice(i, 1);
      else if (a === "up" && i > 0) [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]];
      else if (a === "down" && i < rows.length - 1) [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]];
      draw(); if (onUser) onUser();
    };
    box.addEventListener("input", onInput); box.addEventListener("click", onClick);
    box._off = () => { box.removeEventListener("input", onInput); box.removeEventListener("click", onClick); };
    draw();
    return { get: () => rows.filter((r) => r.sep || String(r.label || "").trim() || String(r.value || "").trim()).map((r) => ({ ...r })), set: (x) => { rows = (x || []).map((r) => ({ ...r })); draw(); } };
  }

  // переменные шаблона и подстановка
  const varsIn = (str, out) => { String(str || "").replace(VAR_RE, (m, k) => { if (!out.includes(k)) out.push(k); return m; }); };
  function tplVars(d) {
    const out = [];
    varsIn(d.description, out); (d.rows || []).forEach((r) => { varsIn(r.label, out); varsIn(r.value, out); });
    (d.images || []).forEach((i) => varsIn(i.caption, out)); varsIn(d.alt_note, out); (d.alt_rows || []).forEach((r) => { varsIn(r.label, out); varsIn(r.value, out); });
    return out;
  }
  const subst = (str, vals) => String(str || "").replace(VAR_RE, (m, k) => (vals[k] == null ? "" : String(vals[k]).trim()));
  const hasEmptyVar = (str, vals) => { let miss = false; String(str || "").replace(VAR_RE, (m, k) => { if (!String(vals[k] == null ? "" : vals[k]).trim()) miss = true; return m; }); return miss; };
  function fillRows(rows, vals) {
    const out = [];
    (rows || []).forEach((r) => {
      if (r.sep) { if (out.length && !out[out.length - 1].sep) out.push({ sep: true }); return; }
      if (hasEmptyVar(r.label, vals) || hasEmptyVar(r.value, vals)) return;
      out.push({ label: subst(r.label, vals), value: subst(r.value, vals), copy: r.copy !== false });
    });
    while (out.length && out[out.length - 1].sep) out.pop();
    return out;
  }

  // ----- форма нового поста: шаблон -----
  const tagsEd = rowsEditor($("#tagsEd"), [], () => { dirty.tags = true; touch(); });
  const altTagsEd = rowsEditor($("#altTagsEd"), [], () => { dirty.altTags = true; touch(); });
  const labelsEd = labelsEditor($("#fLabels"), [], () => { dirty.labels = true; touch(); });
  const formKind = () => {
    if (ED && ED.id) return kindOf(posts.find((x) => x.id === ED.id) || {});
    const f = $("#fPost"), v = f.elements.variant_of.value, mp = v ? posts.find((x) => x.id === v) : null;
    return mp ? kindOf(mp) : (f.elements.kind ? f.elements.kind.value : "lora");
  };
  const curTpl = () => (ED && ED.id ? null : tplList.find((t) => t.id === $("#pTpl").value) || null);
  const slotVals = () => ({ ...fv, [BUILTIN]: $("#fPost").title.value.trim() });
  // места под картинки из шаблона; уже загруженные картинки остаются и занимают первые места
  function drawSlots() {
    const t = curTpl(), pics = imgs.filter(hasPic);
    const slots = ((t && t.data.images) || []).map((i) => mkImg({ caption: subst(i.caption, slotVals()), audience: i.audience === "alt" ? "alt" : "all", tcap: i.caption }));
    imgs = pics.map((p) => { const s = slots.shift(); return s && !p.touched && !p.parts ? Object.assign(p, { caption: s.caption, audience: s.audience, tcap: s.tcap }) : p; }).concat(slots);
    drawImgs();
  }
  function updSlotCaps() {
    imgs.forEach((i) => { if (i.tcap == null || i.touched) return; i.caption = subst(i.tcap, slotVals()); const el = $(`.ic[data-k="${i.k}"] textarea`); if (el) el.value = i.caption; });
  }
  function drawFormTpl(reslot) {
    const kind = formKind(), list = tplList.filter((t) => t.kind === kind), sel = $("#pTpl");
    const want = sel.value && list.some((t) => t.id === sel.value) ? sel.value : (tplStore.get("lora_tpl_" + kind) || "");
    sel.innerHTML = `<option value="">Без шаблона</option>` + list.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
    sel.value = list.some((t) => t.id === want) ? want : (list[0] ? list[0].id : "");
    drawVars(); applyTpl();
    if (reslot === true) drawSlots();
  }
  function drawVars() {
    const t = curTpl(), box = $("#tplVars");
    const keys = t ? tplVars(t.data).filter((k) => k !== BUILTIN) : [];
    box.innerHTML = keys.map((k, i) => `<div><label for="tv${i}">${esc(k.replace(/_/g, " "))}</label><input id="tv${i}" data-var="${esc(k)}" value="${esc(fv[k] || "")}" autocomplete="off"></div>`).join("");
  }
  function applyTpl() {
    const t = curTpl(), f = $("#fPost");
    if (!t) return;
    const vals = slotVals();
    if (!dirty.desc) f.description.value = subst(t.data.description, vals);
    if (!dirty.alt) f.alt_note.value = subst(t.data.alt_note, vals);
    if (!dirty.tags) tagsEd.set(fillRows(t.data.rows, vals));
    if (!dirty.altTags) altTagsEd.set(fillRows(t.data.alt_rows, vals));
    if (!dirty.labels) labelsEd.set(t.data.labels || []);
    updSlotCaps();
  }
  on("#pTpl", "change", () => { const t = curTpl(); tplStore.set("lora_tpl_" + formKind(), t ? t.id : ""); dirty = { desc: false, alt: false, tags: false, altTags: false, labels: false }; drawVars(); applyTpl(); drawSlots(); });
  on("#tplVars", "input", (e) => { const k = e.target.dataset.var; if (k) { fv[k] = e.target.value; applyTpl(); } });
  on("#fPost", "input", (e) => {
    const n = e.target.name, id = e.target.id;
    if (id === "pTpl" || e.target.type === "file" || (e.target.type === "checkbox" && e.target.closest(".ic"))) return;
    if (n === "title") applyTpl(); else if (n === "description") dirty.desc = true; else if (n === "alt_note") dirty.alt = true;
    touch();
  });
  on("#pKind", "change", () => { setLinkLabel(); drawFormTpl(true); });
  on("#pVariant", "change", () => { setLinkLabel(); drawFormTpl(true); });

  // ----- вкладка «Шаблоны» -----
  let tCur = null, tRowsEd = null, tAltEd = null, tLblEd = null;
  const tImgRow = (i) => `<div class="tslot"><input class="tcap" maxlength="1000" placeholder="подпись, например: AM preview (main)" aria-label="Подпись" value="${esc((i && i.caption) || "")}"><select class="taud" aria-label="Кто видит">${audOpts(i && i.audience === "alt" ? "alt" : "all")}</select><span class="mv"><button type="button" data-a="up" title="Выше" aria-label="Выше">↑</button><button type="button" data-a="down" title="Ниже" aria-label="Ниже">↓</button><button type="button" data-a="del" title="Убрать" aria-label="Убрать">×</button></span></div>`;
  const drawTImgs = (list) => { $("#tImgs").innerHTML = (list || []).map(tImgRow).join(""); };
  const readTImgs = () => $$("#tImgs .tslot").map((r) => ({ caption: r.querySelector(".tcap").value.trim(), audience: r.querySelector(".taud").value }));
  on("#tImgAdd", "click", () => { $("#tImgs").insertAdjacentHTML("beforeend", tImgRow()); updVarsInfo(); });
  on("#tImgs", "click", (e) => {
    const b = e.target.closest("[data-a]"), r = b && b.closest(".tslot"); if (!r) return;
    if (b.dataset.a === "del") r.remove(); else if (b.dataset.a === "up" && r.previousElementSibling) r.previousElementSibling.before(r); else if (b.dataset.a === "down" && r.nextElementSibling) r.nextElementSibling.after(r);
    updVarsInfo();
  });
  function drawTplPick() {
    const sel = $("#tplPick"); if (!sel) return;
    const keep = sel.value;
    sel.innerHTML = tplList.map((t) => `<option value="${esc(t.id)}">${esc(t.name)} · ${t.kind === "mix" ? "миксы" : "LoRA"}${t.mine === false ? " (чужой)" : ""}</option>`).join("") || `<option value="">шаблонов пока нет</option>`;
    if (keep && tplList.some((t) => t.id === keep)) sel.value = keep;
    if (!tCur && tplList[0]) openTpl(tplList.find((t) => t.id === sel.value) || tplList[0]);
    else if (tCur && tCur.id) { const t = tplList.find((x) => x.id === tCur.id); if (!t) { tCur = null; $("#tplEditor").hidden = true; } }
  }
  function openTpl(t) {
    tCur = t ? { id: t.id } : { id: null };
    const d = t ? t.data : { description: "", alt_note: "", rows: [], alt_rows: [], images: [] };
    drawTImgs(d.images); tLblEd = labelsEditor($("#tLabels"), d.labels);
    $("#tplEditor").hidden = false;
    $("#tName").value = t ? t.name : ""; $("#tKind").value = t ? t.kind : "lora";
    $("#tDesc").value = d.description || ""; $("#tAlt").value = d.alt_note || "";
    tRowsEd = rowsEditor($("#tRows"), d.rows, updVarsInfo); tAltEd = rowsEditor($("#tAltRows"), d.alt_rows, updVarsInfo);
    $("#tDel").hidden = !(t && t.mine !== false);
    $("#tplMsg").innerHTML = "";
    updVarsInfo(); F.attachAll($("#tplEditor"));
  }
  function readTpl() { return { description: $("#tDesc").value.trim(), alt_note: $("#tAlt").value.trim(), rows: tRowsEd.get(), alt_rows: tAltEd.get(), images: readTImgs(), labels: tLblEd ? tLblEd.get() : [] }; }
  function updVarsInfo() {
    const ks = tplVars(readTpl());
    $("#tVarsInfo").textContent = ks.length ? "Переменные в шаблоне: " + ks.map((k) => "{" + k + "}").join(", ") + (ks.includes(BUILTIN) ? " ({название} подставляется само)" : "") : "Переменных пока нет. Добавь, например, {триггер} в значение строки.";
  }
  on("#tplEditor", "input", updVarsInfo);
  on("#tplPick", "change", () => { const t = tplList.find((x) => x.id === $("#tplPick").value); if (t) openTpl(t); });
  on("#tplNew", "click", () => openTpl(null));
  on("#tplDup", "click", () => {
    if (!tCur) return;
    const d = readTpl(); openTpl(null);
    $("#tDesc").value = d.description; $("#tAlt").value = d.alt_note;
    tRowsEd.set(d.rows); tAltEd.set(d.alt_rows); drawTImgs(d.images); tLblEd.set(d.labels); $("#tName").value = (tplList.find((x) => x.id === $("#tplPick").value) || { name: "Шаблон" }).name + " (копия)"; updVarsInfo(); toast("Это копия. Нажми «Сохранить шаблон», чтобы она появилась в списке");
  });
  on("#tSave", "click", async () => {
    const out = $("#tplMsg"), name = $("#tName").value.trim();
    if (!name) return say(out, "err", "Нужно название шаблона.");
    try {
      const id = await A.templateSave({ id: tCur && tCur.id, name, kind: $("#tKind").value, data: readTpl() });
      tplList = await A.templateList(); tCur = { id }; drawTplPick(); $("#tplPick").value = id; (ED && !ED.id && drawFormTpl());
      toast("Шаблон сохранён");
    } catch (err) { say(out, "err", errText(err)); }
  });
  on("#tDel", "click", async () => {
    if (!tCur || !tCur.id || !confirm("Удалить шаблон? Уже созданные посты не изменятся.")) return;
    try { await A.templateDelete(tCur.id); tCur = null; tplList = await A.templateList(); $("#tplEditor").hidden = true; drawTplPick(); (ED && !ED.id && drawFormTpl()); } catch (err) { say($("#tplMsg"), "err", errText(err)); }
  });

  boot();
})();
