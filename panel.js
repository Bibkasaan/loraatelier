(function () {
  const api = window.LoraApi, A = api.admin, F = window.LoraFmt;
  const PANEL = document.body.dataset.panel || "admin";
  let ME = null, IS_ADMIN = false;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };   // не падает, если блока нет на этой странице
  const httpUrl = (u) => { u = String(u || "").trim(); return u === "" ? "" : (/^https?:\/\//i.test(u) ? u : null); };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (d) => new Date(d).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const say = (el, cls, t) => { el.innerHTML = `<div class="msg ${cls}">${esc(t)}</div>`; };
  const errText = (err) => "Ошибка: " + ((err && err.message) || err);
  const TYPES = { character: "Персонаж", style: "Стиль", concept: "Концепт", other: "Другое" };
  const MAX = 5 * 1024 * 1024;
  const safeUrl = (u) => { u = String(u || "").trim(); return u === "" ? "" : (/^https:\/\//i.test(u) ? u : null); };

  // тема
  function applyTheme(t) { document.documentElement.dataset.theme = t; $("#themeBtn").textContent = t === "light" ? "☀" : "☾"; }
  applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  on("#themeBtn", "click", () => {
    const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("lora_theme", t); } catch (e) {} applyTheme(t);
  });

  if (!api.live) $("#demoBanner").hidden = false;

  function denied(html) {
    $("#app").hidden = true; $("#loginBox").hidden = true;
    $("#denied").hidden = false;
    $("#denied").innerHTML = `<div class="msg err" style="max-width:560px;margin:30px auto">${html}</div>`;
    $("#logout").hidden = !api.live;
  }
  async function boot() {
    if (!api.live) { try { localStorage.setItem("lora_demo_role", PANEL === "mod" ? "mod" : "admin"); } catch (e) {} }
    if (!(await A.session())) { $("#loginBox").hidden = false; $("#app").hidden = true; $("#logout").hidden = true; $("#denied").hidden = true; return; }
    $("#loginBox").hidden = true; $("#logout").hidden = !api.live;
    try { ME = await A.me(); } catch (e) { ME = null; }
    if (!ME) return denied("У этой учётной записи нет доступа. Попроси админа добавить тебя в модераторы.");
    IS_ADMIN = ME.role === "admin";
    if (PANEL === "admin" && !IS_ADMIN) return denied('Это панель администратора. Твоя панель: <a href="mod.html">mod.html</a>');
    $("#denied").hidden = true; $("#app").hidden = false;
    if (PANEL === "mod") $("#panelTitle").textContent = "Панель модератора · " + ME.name;
    refresh();
  }
  on("#fLogin", "submit", async (e) => {
    e.preventDefault();
    try { await A.login(e.target.email.value, e.target.password.value); boot(); }
    catch (err) { say($("#loginMsg"), "err", err.message); }
  });
  on("#logout", "click", async () => { await A.logout(); boot(); });

  $$("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    $$("[data-tab]").forEach((x) => { x.classList.toggle("on", x === b); const sec = $("#" + x.dataset.tab); if (sec) sec.hidden = x !== b; });
  }));

  let rows = [], posts = [], gallery = [], qa = [], bans = [], flagsState = {};
  const toIso = (v) => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
  const toLocalInput = (iso) => { if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return ""; const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
  const postState = (p) => (p.draft ? `<span class="badge" style="color:var(--red)">📝 черновик</span>` : p.publish_at && new Date(p.publish_at) > new Date() ? `<span class="badge">⏰ выйдет ${esc(fmt(p.publish_at))}</span>` : "") + (p.pinned ? `<span class="badge">📌 закреплён</span>` : "");
  async function refresh() {
    try {
      if (IS_ADMIN) { rows = await A.list(); drawList(); loadPwState(); loadOwnState(); loadLimit(); await loadStaff(); await loadBanner(); await loadArticlesAdmin(); await loadLinksAdmin(); }
      if (IS_ADMIN) { loadStats(); loadPhone(); }
      flagsState = await api.flags(); drawFlags();
      try { tplList = await A.templateList(); } catch (e) { tplList = []; }
      drawTplPick(); drawFormTpl();
      posts = await A.posts(); drawPosts();
      gallery = await A.galleryList(); drawGallery();
      await loadQa();
    } catch (err) { say($("#globalMsg"), "err", "Ошибка загрузки: " + ((err && err.message) || err)); }
  }
  const opt = (v, cur, t) => `<option value="${v}" ${v === cur ? "selected" : ""}>${t}</option>`;
  const audOpts = (cur) => opt("all", cur, "Всем") + opt("alt", cur, "Только для своих");
  const typeOpts = (cur) => Object.entries(TYPES).map(([k, v]) => opt(k, cur, v)).join("");

  // ---------------- ЗАЯВКИ ----------------
  const normT = (t) => String(t || "").toLowerCase().replace(/[\s\-_.,:;!?()\[\]{}'"`~@#$%^&*+=\/\\|<>«»]+/g, "");
  const isHidden = (r) => !!r.archived || r.status === "cancelled" || r.status === "rejected";
  function drawList() {
    const f = $("#filter").value, v = $("#reqView").value;
    const list = rows.filter((r) => (!f || r.status === f) && (v === "all" || (v === "archive" ? isHidden(r) : !isHidden(r))));
    const cnt = {}; rows.filter((r) => !isHidden(r)).forEach((r) => { const k = normT(r.character_name); if (k.length >= 3) cnt[k] = (cnt[k] || 0) + 1; });
    $("#list").innerHTML = list.length ? list.map((r) => `
      <div class="req" data-id="${esc(r.id)}">
        <div class="who"><b>${esc(r.character_name)}</b>${!isHidden(r) && cnt[normT(r.character_name)] > 1 ? ` <span class="badge" style="color:var(--red)">возможный дубль</span>` : ""}${r.archived ? ` <span class="badge">в архиве</span>` : ""}
          <small>${esc(TYPES[r.lora_type] || "")}${r.source ? " · " + esc(r.source) : ""}</small>
          <small>${esc(r.code)} · ${fmt(r.created_at)}${r.requester ? " · " + esc(r.requester) : ""}${r.audience === "alt" ? " · 🔒 секретная" : ""}</small></div>
        <div><select class="st">
          ${opt("requested", r.status, "Заявлено")}${opt("in_progress", r.status, "В процессе")}
          ${opt("done", r.status, "Готово")}${opt("cancelled", r.status, "Отменено")}${opt("rejected", r.status, "Отклонено")}</select>
          <select class="ty" style="margin-top:6px">${typeOpts(r.lora_type)}</select>
          <select class="rau" style="margin-top:6px">${audOpts(r.audience)}</select></div>
        <div><input class="nt" placeholder="заметка / причина (видна по коду заявки)" value="${esc(r.note || "")}"></div>
        <div class="btns"><button class="btn small save">Сохранить</button>
          ${isHidden(r) ? `<button class="btn small restore">Вернуть</button>` : `<button class="btn small arch">В архив</button>`}
          <button class="btn small danger del">Удалить</button></div>
      </div>`).join("") : `<p class="empty">${v === "archive" ? "архив пуст" : "заявок нет"}</p>`;
  }
  on("#reqView", "change", drawList);
  on("#archDone", "click", async () => {
    const ids = rows.filter((r) => r.status === "done" && !r.archived).map((r) => r.id);
    if (!ids.length) return say($("#globalMsg"), "ok", "Готовых заявок для архива нет.");
    if (!confirm("Убрать с сайта " + ids.length + " готовых заявок (они уйдут в архив, не удалятся)?")) return;
    try { for (const id of ids) await A.update(id, { archived: true }); refresh(); } catch (err) { say($("#globalMsg"), "err", errText(err)); }
  });
  on("#list", "click", async (e) => {
    const row = e.target.closest(".req"); if (!row) return;
    const id = row.dataset.id;
    try {
      if (e.target.classList.contains("save")) {
        await A.update(id, { status: row.querySelector(".st").value, lora_type: row.querySelector(".ty").value, audience: row.querySelector(".rau").value, note: row.querySelector(".nt").value.trim() || null });
        e.target.textContent = "Готово ✓"; setTimeout(() => (e.target.textContent = "Сохранить"), 1200);
        rows = await A.list();
      } else if (e.target.classList.contains("arch")) {
        await A.update(id, { archived: true }); refresh();
      } else if (e.target.classList.contains("restore")) {
        const r = rows.find((x) => x.id === id);
        await A.update(id, r && (r.status === "cancelled" || r.status === "rejected") ? { archived: false, status: "requested" } : { archived: false }); refresh();
      } else if (e.target.classList.contains("del")) {
        if (!confirm("Удалить заявку насовсем?")) return;
        await A.remove(id); refresh();
      }
    } catch (err) { say($("#globalMsg"), "err", errText(err)); }
  });

  on("#fAdd", "submit", async (e) => {
    e.preventDefault(); const f = e.target;
    try {
      await A.add({ lora_type: f.lora_type.value, character_name: f.character_name.value.trim(), source: f.source.value.trim(), status: f.status.value, audience: f.audience.value, note: f.note.value.trim() });
      f.reset(); refresh();
    } catch (err) { say($("#globalMsg"), "err", errText(err)); }
  });

  // ---------------- ПОСТЫ ----------------
  function imgRow(cap, aud, tcap) {
    const d = document.createElement("div");
    d.className = "imgrow";
    d.innerHTML = `<input type="file" accept="image/*"><input class="cap" maxlength="1000" placeholder="описание этого изображения"><select class="aud"><option value="all">Всем</option><option value="alt">Только для своих</option></select><button type="button" class="btn small danger rm">×</button>`;
    if (cap != null) d.querySelector(".cap").value = cap;
    if (aud) d.querySelector(".aud").value = aud;
    if (tcap != null) { d.dataset.tcap = tcap; d.querySelector(".cap").addEventListener("input", () => { d.dataset.dirty = "1"; }); }
    d.querySelector(".rm").addEventListener("click", () => d.remove());
    return d;
  }
  $("#newImgs").appendChild(imgRow());
  on("#addImgRow", "click", () => $("#newImgs").appendChild(imgRow()));

  on("#fPost", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button.red"), out = $("#postMsg");
    const civ = safeUrl(f.civitai_url.value);
    if (civ === null) return say(out, "err", "Ссылка должна начинаться с https://");
    const items = [];
    for (const row of $$("#newImgs .imgrow")) {
      const file = row.querySelector('input[type="file"]').files[0];
      if (!file) continue;
      if (file.size > MAX) return say(out, "err", `Файл «${file.name}» больше 5 МБ — сожми картинку.`);
      items.push({ file, caption: row.querySelector(".cap").value.trim(), audience: row.querySelector(".aud").value });
    }
    btn.disabled = true; say(out, "ok", "Загружаю…");
    try {
      const variantId = f.elements.variant_of.value || null;
      const mainPost = variantId ? posts.find((x) => x.id === variantId) : null;
      const kind = mainPost ? (mainPost.kind || "lora") : (f.elements.kind ? f.elements.kind.value : "lora");
      await A.postCreate({ title: f.title.value.trim(), lora_type: f.lora_type.value, audience: f.audience.value, description: f.description.value.trim(), alt_note: f.alt_note.value.trim(), civitai_url: civ, kind, variant_of: variantId, draft: f.draft.checked, publish_at: toIso(f.publish_at.value), pinned: IS_ADMIN && !!f.pinned && f.pinned.checked, tags: tagsEd.get(), alt_tags: altTagsEd.get(), labels: labelsEd.get() }, items);
      f.reset(); setLinkLabel();
      Object.keys(fv).forEach((k) => delete fv[k]); dirty = { desc: false, alt: false, tags: false, altTags: false, labels: false }; labelsEd.set([]); drawFormTpl(true);
      say(out, "ok", "Пост опубликован."); refresh();
    } catch (err) { say(out, "err", errText(err)); }
    finally { btn.disabled = false; }
  });


  async function loadPwState() {
    try { $("#pwState").textContent = (await A.altPasswordSet()) ? "Пароль задан. Сам пароль не хранится в открытом виде, его можно только заменить." : "Пароль ещё не задан: войти в закрытую версию пока никто не может."; }
    catch (e) { $("#pwState").textContent = ""; }
  }
  on("#fPw", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, out = $("#pwMsg");
    try { await A.setAltPassword(f.pw.value); f.reset(); say(out, "ok", "Пароль сохранён. Старый больше не работает."); loadPwState(); }
    catch (err) { say(out, "err", errText(err)); }
  });

  async function loadOwnState() {
    if (!$("#ownState")) return;
    try { $("#ownState").textContent = (await A.ownCodeSet()) ? "Код задан. Увидеть его нельзя, можно только заменить." : "Код ещё не задан."; }
    catch (e) { $("#ownState").textContent = ""; }
  }
  on("#fOwn", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, out = $("#ownMsg");
    try { await A.setOwnCode(f.code.value); f.reset(); say(out, "ok", "Код сохранён. Старый больше не работает."); loadOwnState(); }
    catch (err) { say(out, "err", errText(err)); }
  });

  const kindOf = (p) => p.kind || "lora";
  const linkLabel = (k) => (k === "mix" ? "Ссылка на пост в Telegram (https://…)" : "Ссылка на Civitai (https://…)");
  function setLinkLabel() { const f = $("#fPost"); if (f) $("#lLink").textContent = linkLabel(f.elements.kind ? f.elements.kind.value : "lora"); }
  on("#pKind", "change", setLinkLabel);
  on("#postFilter", "change", () => drawPosts());
  const canEdit = (p) => IS_ADMIN || (ME && p.created_by === ME.id);
  function drawPosts() {
    const flt = $("#postFilter") ? $("#postFilter").value : "";
    // выбор «это вариант поста»: только основные посты (у модератора: только LoRA)
    const mains = posts.filter((p) => !p.variant_of && (IS_ADMIN || kindOf(p) === "lora"));
    const cur = $("#pVariant").value;
    $("#pVariant").innerHTML = `<option value="">— нет, это самостоятельный пост —</option>` + mains.map((m) => `<option value="${esc(m.id)}">${esc(m.title)} · ${esc(m.author_name || "Тоня")}${kindOf(m) === "mix" ? " · микс" : ""}</option>`).join("");
    if (cur) $("#pVariant").value = cur;
    const list = posts.filter((p) => !flt || (flt === "mine" ? (ME && p.created_by === ME.id) : kindOf(p) === flt));
    const byId = {}; posts.forEach((p) => (byId[p.id] = p));
    $("#postList").innerHTML = list.length ? list.map((p) => {
      const head = `<div class="dim" style="margin:0 0 8px">${kindOf(p) === "mix" ? "Микс" : "LoRA"}${p.variant_of ? " · вариант поста «" + esc((byId[p.variant_of] || {}).title || "?") + "»" : ""} · автор: ${esc(p.author_name || "Тоня")}${p.author_tag ? " · тег «" + esc(p.author_tag) + "»" : ""} ${postState(p)}</div>`;
      if (!canEdit(p)) {
        const hasMine = posts.some((v) => v.variant_of === p.id && ME && v.created_by === ME.id);
        return `<div class="panel post ro" data-id="${esc(p.id)}"><div class="toolbar"><b>${esc(p.title)}</b>
          <span class="dim">${kindOf(p) === "mix" ? "микс" : "LoRA"}${p.variant_of ? " · вариант" : ""} · автор: ${esc(p.author_name || "Тоня")}</span>
          ${!p.variant_of && kindOf(p) === "lora" && !hasMine ? `<button class="btn small mkvar" type="button">Создать мой вариант</button>` : ""}</div></div>`;
      }
      return `
      <div class="panel post" data-id="${esc(p.id)}">
        ${head}
        <div class="inline3">
          <div><label>Название</label><input class="pt" value="${esc(p.title)}" maxlength="120"></div>
          <div><label>Тип</label><select class="ptype">${typeOpts(p.lora_type)}</select></div>
          <div><label>${kindOf(p) === "mix" ? "Пост в Telegram" : "Civitai"}</label><input class="pciv" value="${esc(p.civitai_url || "")}" placeholder="https://…"></div>
        </div>
        <div class="inline3" style="grid-template-columns:1fr 1fr 1fr 1fr">
          <div><label>Кто видит пост</label><select class="paud">${audOpts(p.audience)}</select></div>
          <div><label>Публикация</label><label class="chkl"><input type="checkbox" class="pdraft" ${p.draft ? "checked" : ""}> Черновик</label></div>
          <div><label>Опубликовать в</label><input type="datetime-local" class="ppub" value="${esc(toLocalInput(p.publish_at))}"></div>
          ${IS_ADMIN ? `<div><label>Закреп</label><label class="chkl"><input type="checkbox" class="ppin" ${p.pinned ? "checked" : ""}> Сверху</label></div>` : ""}
        </div>
        <label>Описание</label>
        <textarea class="pdesc" maxlength="3000" data-fmt>${esc(p.description || "")}</textarea>
        <label>Метки (для поиска и фильтра)</label>
        <div class="plabels"></div>
        <label>Теги и триггеры (видны всем)</label>
        <div class="ptags"></div>
        <label>Текст только для своих</label>
        <textarea class="pnote" maxlength="3000" data-fmt placeholder="виден только тем, кто вошёл по паролю">${esc(p.alt_note || "")}</textarea>
        <label>Теги только для своих</label>
        <div class="paltags"></div>
        <div class="pimgs">${p.images.map((im) => `
          <div class="pimg" data-iid="${esc(im.id)}">
            <img src="${esc(im.image_url)}" alt="">
            <input class="icap" value="${esc(im.caption || "")}" placeholder="описание изображения" maxlength="1000">
            <select class="iaud">${audOpts(im.audience)}</select>
            <button class="btn small isave" type="button">✓</button>
            <button class="btn small danger idel" type="button">×</button>
          </div>`).join("")}</div>
        <div class="imgrow">
          <input type="file" class="afile" accept="image/*">
          <input class="acap" placeholder="описание нового изображения" maxlength="1000">
          <select class="aaud"><option value="all">Всем</option><option value="alt">Только для своих</option></select>
          <button class="btn small aadd" type="button">+ добавить</button>
        </div>
        <div class="row" style="justify-content:space-between;align-items:center">
          <span style="color:var(--dim)">♥ ${p.hearts || 0}</span>
          <span><button class="btn small danger pdel" type="button">Удалить пост</button>
          <button class="btn small red psave" type="button">Сохранить</button></span>
        </div>
      </div>`;
    }).join("") : `<p class="empty">постов пока нет</p>`;
    F.attachAll($("#postList")); F.attachAll($("#fPost"));
    postEds = {};
    $$("#postList .post[data-id]").forEach((box) => {
      const pp = posts.find((x) => x.id === box.dataset.id); if (!pp || box.classList.contains("ro")) return;
      postEds[pp.id] = { labels: labelsEditor(box.querySelector(".plabels"), pp.labels), tags: rowsEditor(box.querySelector(".ptags"), pp.tags), alt: rowsEditor(box.querySelector(".paltags"), pp.alt_tags) };
    });
  }

  on("#postList", "click", async (e) => {
    const box = e.target.closest(".post"); if (!box) return;
    const p = posts.find((x) => x.id === box.dataset.id); if (!p) return;
    const t = e.target;
    try {
      if (t.classList.contains("mkvar")) {
        const f = $("#fPost");
        f.elements.variant_of.value = p.id; f.title.value = p.title; f.lora_type.value = p.lora_type; dirty.labels = true; labelsEd.set(p.labels || []);
        f.scrollIntoView({ behavior: "smooth", block: "start" }); f.description.focus();
        say($("#postMsg"), "ok", "Заполни описание и картинки своего варианта и нажми «Опубликовать».");
        return;
      }
      if (t.classList.contains("psave")) {
        const civ = safeUrl(box.querySelector(".pciv").value);
        if (civ === null) return say($("#globalMsg"), "err", "Ссылка должна начинаться с https://");
        const title = box.querySelector(".pt").value.trim();
        if (!title) return say($("#globalMsg"), "err", "У поста должно быть название.");
        await A.postUpdate(p.id, { draft: box.querySelector(".pdraft").checked, publish_at: toIso(box.querySelector(".ppub").value), ...(IS_ADMIN ? { pinned: box.querySelector(".ppin").checked } : {}), title, lora_type: box.querySelector(".ptype").value, audience: box.querySelector(".paud").value, civitai_url: civ || null, description: box.querySelector(".pdesc").value.trim() || null, alt_note: box.querySelector(".pnote").value.trim() || null, labels: postEds[p.id] ? postEds[p.id].labels.get() : p.labels, tags: postEds[p.id] ? postEds[p.id].tags.get() : p.tags, alt_tags: postEds[p.id] ? postEds[p.id].alt.get() : p.alt_tags });
        t.textContent = "Готово ✓"; setTimeout(() => (t.textContent = "Сохранить"), 1200);
        posts = await A.posts();
      } else if (t.classList.contains("pdel")) {
        if (!confirm("Удалить пост вместе с картинками и сердечками?")) return;
        await A.postDelete(p); refresh();
      } else if (t.classList.contains("isave")) {
        const row = t.closest(".pimg");
        await A.imageUpdate(row.dataset.iid, { caption: row.querySelector(".icap").value.trim(), audience: row.querySelector(".iaud").value });
        t.textContent = "✓✓"; setTimeout(() => (t.textContent = "✓"), 1000);
        posts = await A.posts();
      } else if (t.classList.contains("idel")) {
        if (!confirm("Удалить это изображение?")) return;
        const im = p.images.find((x) => x.id === t.closest(".pimg").dataset.iid);
        await A.imageRemove(im); refresh();
      } else if (t.classList.contains("aadd")) {
        const file = box.querySelector(".afile").files[0];
        if (!file) return say($("#globalMsg"), "err", "Выбери файл картинки.");
        if (file.size > MAX) return say($("#globalMsg"), "err", "Файл больше 5 МБ — сожми картинку.");
        t.disabled = true;
        try {
          const pos = p.images.length ? Math.max(...p.images.map((i) => i.position)) + 1 : 0;
          await A.imageAdd(p.id, file, box.querySelector(".acap").value.trim(), pos, box.querySelector(".aaud").value);
        } finally { t.disabled = false; }
        refresh();
      }
    } catch (err) { say($("#globalMsg"), "err", errText(err)); }
  });

  // ---------------- ГАЛЕРЕЯ LoRA ----------------
  const postTitle = (id) => { const p = posts.find((x) => x.id === id); return p ? p.title : "(пост удалён)"; };
  function drawGallery() {
    const pending = gallery.filter((g) => g.status === "pending");
    const approved = gallery.filter((g) => g.status === "approved");
    $("#galBadge").textContent = pending.length ? "(" + pending.length + ")" : "";
    $("#galPending").innerHTML = pending.length ? pending.map((g) => `
      <div class="gitem" data-id="${esc(g.id)}">
        <img src="${esc(g.image_url)}" alt="">
        <div class="ginfo"><b>${esc(postTitle(g.post_id))}</b>
          <small>${fmt(g.created_at)}${g.uploader ? " · " + esc(g.uploader) : ""}</small>
          <input class="gcap" value="${esc(g.caption || "")}" placeholder="подпись" maxlength="300"></div>
        <div class="btns"><button class="btn small red gok" type="button">Одобрить</button><button class="btn small danger gno" type="button">Отклонить</button></div>
      </div>`).join("") : `<p class="empty">ничего не ждёт проверки</p>`;

    const by = {};
    approved.forEach((g) => { (by[g.post_id] = by[g.post_id] || []).push(g); });
    $("#galApproved").innerHTML = approved.length ? Object.keys(by).map((pid) =>
      `<h3 style="margin-top:12px">${esc(postTitle(pid))}</h3>` + by[pid].map((g) => `
      <div class="gitem" data-id="${esc(g.id)}">
        <img src="${esc(g.image_url)}" alt="">
        <div class="ginfo"><small>${fmt(g.created_at)} · ♥ ${g.hearts || 0}${g.uploader ? " · " + esc(g.uploader) : ""}</small>
          <input class="gcap" value="${esc(g.caption || "")}" placeholder="подпись" maxlength="300"></div>
        <div class="btns"><button class="btn small gsave" type="button">Сохранить</button><button class="btn small danger gdel" type="button">Удалить</button></div>
      </div>`).join("")).join("") : `<p class="empty">опубликованных картинок пока нет</p>`;

    const sel = $("#galPostSel"), cur = sel.value;
    sel.innerHTML = posts.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}${p.audience === "alt" ? " (скрытый)" : ""}</option>`).join("");
    if (cur) sel.value = cur;
  }

  on("#galx", "click", async (e) => {
    const item = e.target.closest(".gitem"); if (!item) return;
    const g = gallery.find((x) => x.id === item.dataset.id); if (!g) return;
    const t = e.target, cap = item.querySelector(".gcap").value.trim();
    try {
      if (t.classList.contains("gok")) {
        if (cap !== (g.caption || "")) await A.galleryUpdate(g.id, cap);
        await A.galleryApprove(g.id);
      } else if (t.classList.contains("gno")) {
        if (!confirm("Отклонить и удалить эту картинку?")) return;
        await A.galleryDelete(g);
      } else if (t.classList.contains("gsave")) {
        await A.galleryUpdate(g.id, cap);
        t.textContent = "Готово ✓"; setTimeout(() => (t.textContent = "Сохранить"), 1200);
        gallery = await A.galleryList(); return;
      } else if (t.classList.contains("gdel")) {
        if (!confirm("Удалить картинку из галереи?")) return;
        await A.galleryDelete(g);
      } else return;
      gallery = await A.galleryList(); drawGallery();
    } catch (err) { say($("#globalMsg"), "err", errText(err)); }
  });

  on("#fGalAdmin", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button.red"), out = $("#galAdminMsg");
    const files = [...f.files.files];
    if (!files.length) return;
    btn.disabled = true;
    try {
      let n = 0;
      for (const file of files) {
        say(out, "ok", "Загружаю " + (n + 1) + " из " + files.length + "…");
        await A.galleryAdd(f.post.value, file, f.caption.value.trim()); n++;
      }
      say(out, "ok", "Загружено: " + n + ".");
      f.files.value = ""; f.caption.value = "";
      gallery = await A.galleryList(); drawGallery();
    } catch (err) { say(out, "err", errText(err)); }
    finally { btn.disabled = false; }
  });

  // ---------------- ЛИМИТ ЗАЯВОК ----------------
  async function loadLimit() {
    try { $("#fLimit").limit.value = await A.settingGet("request_weekly_limit"); } catch (e) {}
  }
  on("#fLimit", "submit", async (e) => {
    e.preventDefault();
    const out = $("#limitMsg");
    try { await A.settingSet("request_weekly_limit", String(parseInt(e.target.limit.value, 10) || 0)); out.textContent = "Сохранено ✓"; }
    catch (err) { out.textContent = errText(err); }
    setTimeout(() => (out.textContent = ""), 2500);
  });

  // ---------------- ВОПРОС-ОТВЕТ ----------------
  async function loadQa() {
    if (IS_ADMIN) { try { $("#qaPremod").checked = (await A.settingGet("qa_premod")) === "1"; } catch (e) {} }
    qa = await A.qaList(); bans = await A.qaBans(); drawQa();
  }
  const shortV = (v) => String(v || "").slice(0, 8);
  function qaItem(p, byId) {
    const op = p.thread_id ? byId[p.thread_id] : p;
    const title = op && op.subject ? op.subject : "";
    return `<div class="qitem ${p.status === "pending" ? "pending" : ""}" data-id="${esc(p.id)}">
      <div class="qinfo">
        <b>№${p.num}</b>${p.audience === "alt" ? " · 🔒 скрыто" : ""} · ${p.thread_id ? "ответ в «" + esc(title) + "»" : "<b>вопрос: " + esc(p.subject || "") + "</b>"}${p.pinned ? " · 📌" : ""}
        <small>· ${esc(p.name || "Anonymous")}${p.is_admin ? (p.staff_role === "mod" ? " ★ модератор" : " ★ автор") : " · ID " + esc(p.poster_id) + " · устройство " + esc(shortV(p.voter_id))}${p.ip_hash ? " · адрес " + esc(shortV(p.ip_hash)) : ""} · ${fmt(p.created_at)}${p.status === "pending" ? " · ⏳ ждёт проверки" : ""}</small>
        ${p.body ? `<div class="qtext">${esc(p.body)}</div>` : ""}
        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : ""}
      </div>
      <div class="btns">
        ${p.status === "pending" ? `<button class="btn red qok">Одобрить</button>` : ""}
        ${!p.thread_id && p.status === "approved" ? `<button class="btn qpin">${p.pinned ? "Открепить" : "Закрепить"}</button>` : ""}
        ${p.is_admin ? "" : `<button class="btn qwarn">Варн</button><button class="btn qban">Бан</button>`}
        <button class="btn qdel">Удалить</button>
        ${p.is_admin ? "" : `<button class="btn qall" title="Удалить все сообщения этого устройства">Все с этого ID</button>`}
      </div>
    </div>`;
  }
  function drawQa() {
    const byId = {}; qa.forEach((p) => (byId[p.id] = p));
    const pend = qa.filter((p) => p.status === "pending");
    $("#qaBadge").textContent = pend.length ? "(" + pend.length + ")" : "";
    $("#qaPendingPanel").hidden = !pend.length;
    $("#qaPending").innerHTML = pend.map((p) => qaItem(p, byId)).join("");
    const approved = qa.filter((p) => p.status === "approved");
    $("#qaAll").innerHTML = approved.length ? approved.map((p) => qaItem(p, byId)).join("") : `<p class="dim">Пока нет сообщений.</p>`;
    const cur = $("#qaThreadSel").value;
    const ops = qa.filter((p) => !p.thread_id && p.status === "approved");
    $("#qaThreadSel").innerHTML = ops.map((p) => `<option value="${esc(p.id)}">№${p.num} ${esc(p.subject || "")}</option>`).join("") || `<option value="">нет вопросов</option>`;
    if (cur) $("#qaThreadSel").value = cur;
    $("#qaBans").innerHTML = bans.length ? bans.map((b) => `<div class="qitem" data-ban="${esc(b.id)}">
        <div class="qinfo"><b>${b.kind === "ip" ? "Адрес" : "Устройство"}</b> ${esc(shortV(b.value))}
          <small>· ${b.until ? "до " + fmt(b.until) : "навсегда"}${b.reason ? " · " + esc(b.reason) : ""}${b.until && new Date(b.until) < new Date() ? " · истёк" : ""}</small></div>
        <div class="btns"><button class="btn qunban">Снять бан</button></div></div>`).join("")
      : `<p class="dim">Нет блокировок.</p>`;
  }

  on("#qaPremod", "change", async (e) => {
    try { await A.settingSet("qa_premod", e.target.checked ? "1" : "0"); } catch (err) { say($("#globalMsg"), "err", errText(err)); e.target.checked = !e.target.checked; }
  });

  on("#fQaReply", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, out = $("#qaReplyMsg"), btn = f.querySelector("button.red");
    if (!f.thread.value) return say(out, "err", "Сначала нужен вопрос.");
    btn.disabled = true;
    try {
      await A.qaReply(f.thread.value, f.body.value, f.file.files[0] || null);
      f.body.value = ""; f.file.value = "";
      say(out, "ok", "Ответ опубликован.");
      qa = await A.qaList(); drawQa();
    } catch (err) { say(out, "err", errText(err)); }
    finally { btn.disabled = false; }
  });

  // модерация: диалог варна / бана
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
      $("#dlgMod").close(); say($("#globalMsg"), "ok", "Предупреждение отправлено: оно появится у пользователя при следующем заходе во вкладку.");
    } catch (err) { say($("#modMsg"), "err", errText(err)); }
  });
  on("#modBan", "click", async () => {
    const f = $("#fMod");
    try {
      await A.qaBan({ voter: modTarget.voter_id, ipHash: modTarget.ip_hash, reason: f.text.value.trim(), days: parseInt(f.days.value, 10), byIp: f.byIp.checked });
      $("#dlgMod").close(); bans = await A.qaBans(); drawQa();
      say($("#globalMsg"), "ok", "Заблокировано.");
    } catch (err) { say($("#modMsg"), "err", errText(err)); }
  });

  on("#qax", "click", async (e) => {
    const t = e.target;
    const ban = t.closest("[data-ban]");
    try {
      if (ban && t.classList.contains("qunban")) {
        const b = bans.find((x) => String(x.id) === ban.dataset.ban);
        if (b) { await A.qaUnban(b.id); bans = await A.qaBans(); drawQa(); }
        return;
      }
      const item = t.closest(".qitem[data-id]"); if (!item) return;
      const p = qa.find((x) => x.id === item.dataset.id); if (!p) return;
      if (t.classList.contains("qok")) { await A.qaApprove(p.id); }
      else if (t.classList.contains("qpin")) { await A.qaPin(p.id, !p.pinned); }
      else if (t.classList.contains("qwarn") || t.classList.contains("qban")) { openMod(p); return; }
      else if (t.classList.contains("qdel")) {
        if (!confirm(p.thread_id ? "Удалить это сообщение?" : "Удалить вопрос вместе со всеми ответами?")) return;
        await A.qaDelete(p);
      } else if (t.classList.contains("qall")) {
        if (!confirm("Удалить ВСЕ сообщения с этого устройства?")) return;
        await A.qaDeleteByVoter(p.voter_id);
      } else return;
      qa = await A.qaList(); drawQa();
    } catch (err) { say($("#globalMsg"), "err", errText(err)); }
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
      `<label class="check"><input type="checkbox" data-flag="${k}" ${flagsState[k] !== false ? "checked" : ""} style="width:auto;margin-right:8px"> ${esc(t)}</label>`).join("");
  }
  on("#flagBox", "change", async (e) => {
    const c = e.target.closest("[data-flag]"); if (!c) return;
    try { await A.flagSet(c.dataset.flag, c.checked); flagsState[c.dataset.flag] = c.checked; say($("#globalMsg"), "ok", "Сохранено."); }
    catch (err) { c.checked = !c.checked; say($("#globalMsg"), "err", errText(err)); }
  });

  // ---------------- МОДЕРАТОРЫ ----------------
  async function loadStaff() {
    const list = await A.staffList();
    $("#staffList").innerHTML = list.map((s) => `<div class="qitem" data-uid="${esc(s.user_id)}">
      <div class="qinfo"><b>${esc(s.name)}</b> <small>· ${s.role === "admin" ? "админ" : "модератор"}${s.email ? " · " + esc(s.email) : ""}${s.tag ? " · тег «" + esc(s.tag) + "»" : ""}</small></div>
      <div class="btns">${s.role === "mod" ? `<button class="btn danger sdel" type="button">Убрать</button>` : ""}</div></div>`).join("");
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

  // ---------------- ПОЛЕЗНЫЕ ССЫЛКИ ----------------
  let linkRows = [];
  async function loadLinksAdmin() { linkRows = await api.links(); drawLinks(); }
  function drawLinks() {
    $("#linkRows").innerHTML = linkRows.length ? linkRows.map((l) => `
      <div class="panel link" data-id="${esc(l.id)}">
        <div class="inline3">
          <div><label>Заголовок</label><input class="lt" value="${esc(l.title)}" maxlength="120"></div>
          <div><label>Оригинальный автор</label><input class="lan" value="${esc(l.author_name || "")}" maxlength="80"></div>
          <div><label>Порядок</label><input class="lpos" type="number" value="${l.position || 0}"></div>
        </div>
        <div class="inline3" style="grid-template-columns:1fr 1fr">
          <div><label>«Автор этого сайта»</label><input class="lau" value="${esc(l.author_url || "")}" placeholder="https://…"></div>
          <div><label>«Перейти на сайт»</label><input class="lsu" value="${esc(l.site_url || "")}" placeholder="https://…"></div>
        </div>
        <label>Пояснение</label>
        <textarea class="lbody" maxlength="4000" data-fmt>${esc(l.body || "")}</textarea>
        <div class="row"><button class="btn small danger ldel" type="button">Удалить</button><button class="btn small red lsave" type="button">Сохранить</button></div>
      </div>`).join("") : `<p class="empty">ссылок пока нет</p>`;
    F.attachAll($("#linkRows")); F.attachAll($("#fLink"));
  }
  function readLink(box) {
    const au = httpUrl(box.au), su = httpUrl(box.su);
    if (au === null || su === null) throw new Error("Ссылки должны начинаться с http:// или https://");
    if (!box.title) throw new Error("Нужен заголовок");
    return { title: box.title, body: box.body || null, author_name: box.an || null, author_url: au || null, site_url: su || null, position: parseInt(box.pos, 10) || 0 };
  }
  on("#fLink", "submit", async (e) => {
    e.preventDefault();
    const f = e.target, out = $("#linkMsg");
    try {
      await A.linkSave(readLink({ title: f.title.value.trim(), body: f.body.value.trim(), an: f.author_name.value.trim(), au: f.author_url.value, su: f.site_url.value, pos: f.position.value }));
      f.reset(); say(out, "ok", "Добавлено."); loadLinksAdmin();
    } catch (err) { say(out, "err", err.message || String(err)); }
  });
  on("#linkRows", "click", async (e) => {
    const box = e.target.closest(".link"); if (!box) return;
    const id = box.dataset.id;
    try {
      if (e.target.classList.contains("lsave")) {
        await A.linkSave({ id, ...readLink({ title: box.querySelector(".lt").value.trim(), body: box.querySelector(".lbody").value.trim(), an: box.querySelector(".lan").value.trim(), au: box.querySelector(".lau").value, su: box.querySelector(".lsu").value, pos: box.querySelector(".lpos").value }) });
        e.target.textContent = "Готово ✓"; setTimeout(() => (e.target.textContent = "Сохранить"), 1200);
      } else if (e.target.classList.contains("ldel")) {
        if (!confirm("Удалить эту ссылку?")) return;
        await A.linkDelete(id); loadLinksAdmin();
      }
    } catch (err) { say($("#globalMsg"), "err", err.message || String(err)); }
  });

  // ---------------- ТЕЛЕФОН (ответы на фразы) ----------------
  const lines = (v) => String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);
  function readPhone(p) {
    const phrases = [...new Set(lines(p.phrases))], replies = lines(p.replies);
    if (!phrases.length || !replies.length) throw new Error("Нужна хотя бы одна фраза и один ответ");
    if (phrases.some((x) => !/[\p{L}\p{N}]/u.test(x))) throw new Error("В каждой фразе должна быть хотя бы одна буква или цифра");
    if (phrases.some((x) => x.length > 200)) throw new Error("Фраза не длиннее 200 символов");
    if (phrases.length > 30 || replies.length > 20) throw new Error("Не больше 30 фраз и 20 ответов в одной карточке");
    if (replies.some((x) => x.length > 600)) throw new Error("Ответ не длиннее 600 символов");
    return { phrases, replies, match: p.match, enabled: p.enabled !== false, position: parseInt(p.position, 10) || 0 };
  }
  // пока в базе нет таблицы, остальная админка должна работать
  async function loadPhone() {
    const box = $("#phoneRows"); if (!box) return;
    try {
      const list = await A.phoneList();
      box.innerHTML = list.length ? list.map((l) => `
        <div class="panel phone" data-id="${esc(l.id)}">
          <div class="inline3" style="grid-template-columns:1fr 1fr">
            <div><label>Фразы посетителя</label><textarea class="php" rows="${Math.min(8, Math.max(2, l.phrases.length))}">${esc(l.phrases.join("\n"))}</textarea></div>
            <div><label>Ответы телефона</label><textarea class="phr" rows="${Math.min(8, Math.max(2, l.replies.length))}">${esc(l.replies.join("\n"))}</textarea></div>
          </div>
          <div class="inline3" style="grid-template-columns:2fr 1fr 1fr">
            <div><label>Когда отвечать</label><select class="phm">${opt("exact", l.match, "Фраза написана целиком")}${opt("contains", l.match, "Фраза встречается в сообщении")}</select></div>
            <div><label>Порядок</label><input class="phpos" type="number" value="${l.position || 0}"></div>
            <div><label>Работает</label><label class="chkl"><input type="checkbox" class="phon" ${l.enabled ? "checked" : ""}> Включено</label></div>
          </div>
          <div class="phmsg"></div>
          <div class="row"><button class="btn small danger phdel" type="button">Удалить</button><button class="btn small red phsave" type="button">Сохранить</button></div>
        </div>`).join("") : `<p class="empty">ответов пока нет</p>`;
      $("#fPhoneDef").def.value = await A.settingGet("phone_unknown");
    } catch (err) { box.innerHTML = `<div class="msg err">Телефон пока не настроен: запусти обновление базы в Supabase.</div>`; }
  }
  on("#fPhone", "submit", async (e) => {
    e.preventDefault(); const f = e.target, out = $("#phoneMsg");
    try { await A.phoneSave(readPhone({ phrases: f.phrases.value, replies: f.replies.value, match: f.match.value, position: f.position.value })); f.reset(); say(out, "ok", "Добавлено."); loadPhone(); }
    catch (err) { say(out, "err", err.message || String(err)); }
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
    const box = e.target.closest(".phone"); if (!box) return;
    const id = box.dataset.id, v = (c) => box.querySelector(c);
    try {
      if (e.target.classList.contains("phsave")) {
        await A.phoneSave({ id, ...readPhone({ phrases: v(".php").value, replies: v(".phr").value, match: v(".phm").value, position: v(".phpos").value, enabled: v(".phon").checked }) });
        v(".phmsg").innerHTML = ""; e.target.textContent = "Готово ✓"; setTimeout(() => (e.target.textContent = "Сохранить"), 1200);
      } else if (e.target.classList.contains("phdel")) {
        if (!confirm("Удалить этот ответ?")) return;
        await A.phoneDelete(id); loadPhone();
      }
    } catch (err) { say(v(".phmsg"), "err", err.message || String(err)); }
  });

  // ---------------- СТАТЬИ (черновики и публикация) ----------------
  let artList = [], art = null;
  async function loadArticlesAdmin() { artList = await A.articleList(); drawArtRows(); }
  function drawArtRows() {
    $("#artRows").innerHTML = artList.length ? artList.map((a) => `<div class="qitem" data-aid="${esc(a.id)}">
      <div class="qinfo"><b>${esc(a.title)}</b> <span class="badge">${a.status === "published" ? "опубликовано" : "черновик"}</span>
        <small>${a.tags.length ? "· " + esc(a.tags.join(", ")) : ""} · вкладок: ${a.content.tabs.length} · ♥ ${a.hearts || 0} · изменено ${fmt(a.updated_at || a.created_at)}</small></div>
      <div class="btns"><button class="btn aedit" type="button">Редактировать</button><button class="btn danger adel" type="button">Удалить</button></div></div>`).join("")
      : `<p class="dim">Статей пока нет.</p>`;
  }
  const blankBlock = () => ({ image: "", caption: "", note: "", divider: true });
  function openArt(a) {
    art = a ? {
      id: a.id, title: a.title, description: a.description || "", cover: a.cover_path || a.cover || "", tags: (a.tags || []).join(", "), status: a.status,
      content: { tabs: a.content.tabs.map((t) => ({ title: t.title, blocks: t.blocks.map((b) => ({ image: b.image || "", caption: b.caption || "", note: b.note || "", divider: !!b.divider })) })) }, dirty: false
    } : { id: null, title: "", description: "", cover: "", tags: "", status: "draft", content: { tabs: [{ title: "Вкладка 1", blocks: [blankBlock()] }] }, dirty: false };
    drawArtEditor();
    $("#artEditor").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function blockHtml(b, ti, bi, n) {
    const url = b.image ? A.articleUrl(b.image) : "";
    return `<div class="panel blk" style="margin:8px 0;background:var(--panel2)">
      <div class="toolbar"><b>Блок ${bi + 1}</b><span>
        <button class="btn small blk-up" type="button" data-ti="${ti}" data-bi="${bi}" ${bi === 0 ? "disabled" : ""}>↑</button>
        <button class="btn small blk-down" type="button" data-ti="${ti}" data-bi="${bi}" ${bi === n - 1 ? "disabled" : ""}>↓</button>
        <button class="btn small danger blk-del" type="button" data-ti="${ti}" data-bi="${bi}">×</button></span></div>
      ${url ? `<img src="${esc(url)}" alt="" style="max-width:220px;max-height:140px;display:block;margin:6px 0;border:1px solid var(--line)">` : ""}
      <label>${url ? "Заменить картинку" : "Картинка"}</label>
      <input type="file" accept="image/*" data-up="block" data-ti="${ti}" data-bi="${bi}">
      <label>Подпись</label><input data-bf="caption" data-ti="${ti}" data-bi="${bi}" maxlength="400" value="${esc(b.caption)}">
      <label>Заметка (необязательно)</label><textarea data-bf="note" data-ti="${ti}" data-bi="${bi}" rows="2" maxlength="3000" data-fmt>${esc(b.note)}</textarea>
      <label class="check"><input type="checkbox" data-bf="divider" data-ti="${ti}" data-bi="${bi}" ${b.divider ? "checked" : ""} style="width:auto;margin-right:8px"> Горизонтальный разделитель после этого блока</label>
    </div>`;
  }
  function drawArtEditor() {
    const el = $("#artEditor");
    if (!art) { el.hidden = true; return; }
    el.hidden = false;
    const tabs = art.content.tabs, cov = art.cover ? A.articleUrl(art.cover) : "";
    el.innerHTML = `
      <div class="toolbar"><h3 style="margin:0">${art.id ? "Редактирование статьи" : "Новая статья"} <span class="badge">${art.status === "published" ? "опубликовано" : "черновик"}</span></h3>
        <button class="btn small" type="button" id="artClose">Закрыть редактор</button></div>
      <label>Название *</label><input id="aTitle" maxlength="160" value="${esc(art.title)}">
      <label>Короткое описание (рядом с обложкой в списке)</label><textarea id="aDesc" maxlength="1000" rows="3" data-fmt>${esc(art.description)}</textarea>
      <div class="inline3" style="grid-template-columns:1fr 1fr">
        <div><label>Обложка (горизонтальная картинка)</label>
          ${cov ? `<img src="${esc(cov)}" alt="" style="max-width:240px;max-height:135px;display:block;margin:6px 0;border:1px solid var(--line)">` : ""}
          <input type="file" accept="image/*" data-up="cover"></div>
        <div><label>Темы (через запятую; по ним фильтруют)</label><input id="aTags" value="${esc(art.tags)}" placeholder="обучение, теги"></div>
      </div>
      <h3 style="margin:16px 0 4px">Вкладки статьи</h3>
      ${tabs.map((t, ti) => `<div class="panel" style="margin:10px 0">
        <div class="toolbar"><div style="flex:1"><label>Название вкладки</label><input data-tf="title" data-ti="${ti}" maxlength="60" value="${esc(t.title)}"></div>
          <span>
            <button class="btn small tab-up" type="button" data-ti="${ti}" ${ti === 0 ? "disabled" : ""}>←</button>
            <button class="btn small tab-down" type="button" data-ti="${ti}" ${ti === tabs.length - 1 ? "disabled" : ""}>→</button>
            <button class="btn small danger tab-del" type="button" data-ti="${ti}">Удалить вкладку</button></span></div>
        ${t.blocks.map((b, bi) => blockHtml(b, ti, bi, t.blocks.length)).join("")}
        <button class="btn small blk-add" type="button" data-ti="${ti}">+ блок (картинка с подписью)</button>
      </div>`).join("")}
      <button class="btn small" type="button" id="aAddTab">+ вкладка</button>
      <div id="artMsg"></div>
      <div class="row" style="justify-content:flex-start;flex-wrap:wrap">
        <button class="btn" type="button" id="aSaveDraft">${art.status === "published" ? "Сохранить как черновик (снять с публикации)" : "Сохранить черновик"}</button>
        <button class="btn red" type="button" id="aPublish">${art.status === "published" ? "Сохранить изменения" : "Опубликовать"}</button>
      </div>`;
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
  window.addEventListener("beforeunload", (e) => { if (art && art.dirty) { e.preventDefault(); e.returnValue = ""; } });

  // ---------------- БАННЕР ----------------
  let bn = { on: false, image: "", link: "", alt: "" };
  async function loadBanner() {
    if (!$("#bnOn")) return;
    bn = await A.bannerGet();
    $("#bnOn").checked = !!bn.on; $("#bnLink").value = bn.link || ""; $("#bnAlt").value = bn.alt || "";
    drawBnPrev();
  }
  function drawBnPrev() { $("#bnPrev").innerHTML = bn.image ? `<img src="${esc(A.articleUrl(bn.image))}" alt="" style="max-width:360px;max-height:140px;display:block;margin:8px 0;border:1px solid var(--line)">` : `<p class="dim">Картинка не загружена.</p>`; }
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
      if (typeof A.stats !== "function") throw new Error("файл api.js на сайте старой версии: замени его на новый из архива и обнови страницу (Ctrl+F5)");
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
  let tplList = [], postEds = {}, dirty = { desc: false, alt: false, tags: false, altTags: false, labels: false };
  const fv = {};   // значения переменных новой формы
  const tplStore = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  // редактор строк «название | значение | копировать | порядок»
  function rowsEditor(box, initial, onUser) {
    let rows = (initial || []).map((r) => ({ ...r }));
    function draw() {
      box.classList.add("rowsed");
      box.innerHTML = (rows.length ? rows.map((r, i) => r.sep
        ? `<div class="trow tsep" data-i="${i}"><span class="tdots">• • • • •</span><span class="tbtns"><button type="button" class="btn small" data-a="up">↑</button><button type="button" class="btn small" data-a="down">↓</button><button type="button" class="btn small danger" data-a="del">×</button></span></div>`
        : `<div class="trow" data-i="${i}"><input class="tl" maxlength="200" placeholder="Название (Триггер-слово для Anima)" value="${esc(r.label)}"><input class="tv" maxlength="600" placeholder="Значение (@{триггер})" value="${esc(r.value)}"><label class="tc" title="Попадёт в кнопку «Скопировать теги LoRA и триггер-слово»"><input type="checkbox" class="tcopy" ${r.copy !== false ? "checked" : ""}> в «скопировать всё»</label><span class="tbtns"><button type="button" class="btn small" data-a="up">↑</button><button type="button" class="btn small" data-a="down">↓</button><button type="button" class="btn small danger" data-a="del">×</button></span></div>`).join("")
        : `<p class="dim" style="margin:4px 0">строк нет</p>`)
        + `<div class="row" style="justify-content:flex-start"><button type="button" class="btn small" data-a="add">+ строка</button><button type="button" class="btn small" data-a="sep">+ разделитель</button></div>`;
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

  // ----- форма нового поста -----
  const tagsEd = rowsEditor($("#tagsEd"), [], () => { dirty.tags = true; });
  const altTagsEd = rowsEditor($("#altTagsEd"), [], () => { dirty.altTags = true; });
  dirty.labels = false;
  const labelsEd = labelsEditor($("#fLabels"), [], () => { dirty.labels = true; });
  const formKind = () => {
    const f = $("#fPost"), v = f.elements.variant_of.value, mp = v ? posts.find((x) => x.id === v) : null;
    return mp ? (mp.kind || "lora") : (f.elements.kind ? f.elements.kind.value : "lora");
  };
  const curTpl = () => tplList.find((t) => t.id === $("#pTpl").value) || null;
  function drawSlots() {
    const t = curTpl(), box = $("#newImgs"), imgs = (t && t.data.images) || [];
    box.innerHTML = "";
    if (!imgs.length) { box.appendChild(imgRow()); return; }
    imgs.forEach((i) => box.appendChild(imgRow(subst(i.caption, slotVals()), i.audience, i.caption)));
  }
  const slotVals = () => ({ ...fv, [BUILTIN]: $("#fPost").title.value.trim() });
  function updSlotCaps() {
    $$("#newImgs .imgrow[data-tcap]").forEach((r) => { if (!r.dataset.dirty) r.querySelector(".cap").value = subst(r.dataset.tcap, slotVals()); });
  }
  function drawFormTpl(reslot) {
    const kind = formKind(), list = tplList.filter((t) => t.kind === kind), sel = $("#pTpl");
    const want = sel.value && list.some((t) => t.id === sel.value) ? sel.value : (tplStore.get("lora_tpl_" + kind) || "");
    sel.innerHTML = `<option value="">— без шаблона —</option>` + list.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("");
    sel.value = list.some((t) => t.id === want) ? want : (list[0] ? list[0].id : "");
    drawVars(); applyTpl();
    if (reslot === true || !$$("#newImgs input[type=file]").some((i) => i.files.length)) drawSlots();
  }
  function drawVars() {
    const t = curTpl(), box = $("#tplVars");
    if (!t) { box.innerHTML = ""; return; }
    const keys = tplVars(t.data).filter((k) => k !== BUILTIN);
    box.innerHTML = keys.length ? keys.map((k) => `<div><label>${esc(k.replace(/_/g, " "))}</label><input data-var="${esc(k)}" value="${esc(fv[k] || "")}" autocomplete="off"></div>`).join("") : `<p class="dim" style="margin:0">В этом шаблоне нет переменных.</p>`;
  }
  function applyTpl() {
    const t = curTpl(), f = $("#fPost");
    if (!t) { return; }
    const vals = { ...fv, [BUILTIN]: f.title.value.trim() };
    if (!dirty.desc) f.description.value = subst(t.data.description, vals);
    if (!dirty.alt) f.alt_note.value = subst(t.data.alt_note, vals);
    if (!dirty.tags) tagsEd.set(fillRows(t.data.rows, vals));
    if (!dirty.altTags) altTagsEd.set(fillRows(t.data.alt_rows, vals));
    if (!dirty.labels) labelsEd.set(t.data.labels || []);
    updSlotCaps();
    F.attachAll($("#fPost"));
  }
  on("#pTpl", "change", () => { const t = curTpl(); tplStore.set("lora_tpl_" + formKind(), t ? t.id : ""); dirty = { desc: false, alt: false, tags: false, altTags: false, labels: false }; drawVars(); applyTpl(); drawSlots(); });
  on("#tplVars", "input", (e) => { const k = e.target.dataset.var; if (k) { fv[k] = e.target.value; applyTpl(); } });
  on("#fPost", "input", (e) => {
    const n = e.target.name;
    if (n === "title") applyTpl();
    else if (n === "description") dirty.desc = true;
    else if (n === "alt_note") dirty.alt = true;
  });
  on("#pKind", "change", () => drawFormTpl(true));
  on("#pVariant", "change", () => drawFormTpl(true));

  // ----- вкладка «Шаблоны» -----
  let tCur = null, tRowsEd = null, tAltEd = null, tLblEd = null;
  const tImgRow = (i) => `<div class="imgrow tslot"><span class="dim">Слот</span><input class="tcap" maxlength="1000" placeholder="подпись, например: AM preview (main)" value="${esc((i && i.caption) || "")}"><select class="taud"><option value="all"${i && i.audience === "alt" ? "" : " selected"}>Всем</option><option value="alt"${i && i.audience === "alt" ? " selected" : ""}>Только для своих</option></select><button type="button" class="btn small danger rm">×</button></div>`;
  const drawTImgs = (list) => { $("#tImgs").innerHTML = (list || []).map(tImgRow).join(""); };
  const readTImgs = () => $$("#tImgs .tslot").map((r) => ({ caption: r.querySelector(".tcap").value.trim(), audience: r.querySelector(".taud").value }));
  on("#tImgAdd", "click", () => { $("#tImgs").insertAdjacentHTML("beforeend", tImgRow()); updVarsInfo(); });
  on("#tImgs", "click", (e) => { if (e.target.classList.contains("rm")) { e.target.closest(".tslot").remove(); updVarsInfo(); } });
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
    $("#tName").value = ($("#tName").value || "") + ""; $("#tDesc").value = d.description; $("#tAlt").value = d.alt_note;
    tRowsEd.set(d.rows); tAltEd.set(d.alt_rows); drawTImgs(d.images); tLblEd.set(d.labels); $("#tName").value = (tplList.find((x) => x.id === $("#tplPick").value) || { name: "Шаблон" }).name + " (копия)"; updVarsInfo();
  });
  on("#tSave", "click", async () => {
    const out = $("#tplMsg"), name = $("#tName").value.trim();
    if (!name) return say(out, "err", "Нужно название шаблона.");
    try {
      const id = await A.templateSave({ id: tCur && tCur.id, name, kind: $("#tKind").value, data: readTpl() });
      tplList = await A.templateList(); tCur = { id }; drawTplPick(); $("#tplPick").value = id; drawFormTpl();
      say(out, "ok", "Шаблон сохранён. Новые посты будут создаваться по нему.");
    } catch (err) { say(out, "err", errText(err)); }
  });
  on("#tDel", "click", async () => {
    if (!tCur || !tCur.id || !confirm("Удалить шаблон? Уже созданные посты не изменятся.")) return;
    try { await A.templateDelete(tCur.id); tCur = null; tplList = await A.templateList(); $("#tplEditor").hidden = true; drawTplPick(); drawFormTpl(); } catch (err) { say($("#tplMsg"), "err", errText(err)); }
  });

  F.attachAll(document);

  boot();
})();
