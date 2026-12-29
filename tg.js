// Сайт внутри Telegram (мини-приложение). Файл подключается, только если страницу открыл Telegram.
(function () {
  "use strict";
  const W = window.Telegram && window.Telegram.WebApp;
  if (!W) return;
  const root = document.documentElement, $ = (s) => document.querySelector(s);
  const has = (v) => W.isVersionAtLeast(v);
  const safe = (f) => { try { return f(); } catch (e) { return undefined; } };   // старые версии Telegram умеют не всё
  const KEY = "lora_codes", DIRTY = "lora_cloud_dirty";
  const phone = /^(android|android_x|ios)$/.test(W.platform);

  // данные запуска Telegram кладёт в адрес после #. Скрипт Telegram их уже прочитал, убираем, чтобы не мешали ссылкам на посты
  safe(() => { if (/tgWebApp/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); });
  safe(() => W.ready());
  safe(() => W.expand());
  if (has("7.7")) safe(() => W.disableVerticalSwipes());   // прокрутка вниз не должна закрывать сайт

  const hex = (c) => { const m = String(c).match(/[\d.]+/g); return !m || m.length < 3 || m[3] === "0" ? "" : "#" + m.slice(0, 3).map((x) => Math.round(+x).toString(16).padStart(2, "0")).join(""); };
  function paint() {
    const c = hex(getComputedStyle(document.body).backgroundColor) || hex(getComputedStyle(root).backgroundColor) || "#0d0b0d";
    if (has("6.9")) safe(() => W.setHeaderColor(c));
    if (has("6.1")) safe(() => W.setBackgroundColor(c));
    if (has("7.10")) safe(() => W.setBottomBarColor(c));
  }

  // ссылки: Telegram открываем в нём самом, остальное в браузере, сайт при этом остаётся открытым
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || !/^https?:$/.test(a.protocol) || a.origin === location.origin) return;
    e.preventDefault();
    if (/^(www\.)?(t|telegram)\.me$/.test(a.hostname)) safe(() => W.openTelegramLink("https://t.me" + a.pathname + a.search));
    else safe(() => W.openLink(a.href));
  }, true);

  // ---- кнопка «Назад»: сначала закрывает верхнее окно, потом статью или вопрос, потом ведёт на главную ----
  let hooks = {}, stack = [];
  const shown = (s) => { const el = $(s); return el && el.getClientRects().length ? el : null; };
  function backStep() {
    const d = stack[stack.length - 1];
    if (d) return d.id === "dlgLook" ? null : () => d.close();
    const c = $("#call3");
    if (c && !c.hidden && c.classList.contains("on")) return () => hooks.hangUp();
    const b = shown("#artBack") || shown("#qaBack");
    if (b) return () => b.click();
    const v = root.dataset.page === "board" && $("#board").dataset.v;   // шкаф: список, ящики, общий вид
    if (v === "list" || v === "pick") return () => hooks.boardView(v === "list" ? "pick" : "cab");
    if (root.dataset.page !== "home") return () => $('#v3nav [data-tab="home"]').click();
    return null;
  }
  const syncBack = () => { if (has("6.1")) safe(() => (backStep() ? W.BackButton.show() : W.BackButton.hide())); };
  function watchBack() {
    const all = [...document.querySelectorAll("dialog")];
    stack = all.filter((d) => d.open);
    const mo = new MutationObserver((l) => {
      l.forEach(({ target: d }) => {
        if (d.nodeName !== "DIALOG") return;
        stack = stack.filter((x) => x !== d);
        if (d.open) stack.push(d);
      });
      syncBack();
    });
    all.forEach((d) => mo.observe(d, { attributes: true, attributeFilter: ["open"] }));
    mo.observe(root, { attributes: true, attributeFilter: ["data-page"] });
    mo.observe($("#call3"), { attributes: true, attributeFilter: ["class", "hidden"] });
    mo.observe($("#board"), { attributes: true, attributeFilter: ["data-v"] });
    ["#articles", "#qa"].forEach((s) => mo.observe($(s), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] }));
    if (has("6.1")) safe(() => W.BackButton.onClick(() => { const f = backStep(); if (f) f(); syncBack(); }));
    syncBack();
  }

  // начатую заявку нельзя потерять случайным закрытием: Telegram переспросит
  function guardForm() {
    const d = $("#dlgSubmit"), f = $("#fSubmit");
    if (!d || !f || !has("6.2")) return;
    const sync = () => {
      const busy = d.open && [...f.querySelectorAll("input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea")].some((i) => i.value.trim());
      safe(() => (busy ? W.enableClosingConfirmation() : W.disableClosingConfirmation()));
    };
    f.addEventListener("input", sync);
    f.addEventListener("reset", () => setTimeout(sync));
    d.addEventListener("close", sync);
  }

  // на компьютере Telegram открывает узкое окно: кнопка разворачивает его, и сайт становится как на ПК
  function fullBtn(T) {
    if (phone || !has("8.0")) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "themebtn tgfull"; b.id = "tgFull";
    const sync = () => {
      b.textContent = W.isFullscreen ? "⤡" : "⤢";
      b.title = W.isFullscreen ? T("Свернуть") : T("На весь экран");
      b.setAttribute("aria-label", b.title);
    };
    b.addEventListener("click", () => safe(() => (W.isFullscreen ? W.exitFullscreen() : W.requestFullscreen())));
    W.onEvent("fullscreenChanged", sync);
    W.onEvent("fullscreenFailed", (e) => { if (e && e.error === "UNSUPPORTED") b.remove(); });
    sync();
    $(".wrap").appendChild(b);
  }

  // ---- «Мои заявки» в облаке Telegram: список общий для всех устройств человека ----
  const cloud = has("6.9") && !!(W.initDataUnsafe && W.initDataUnsafe.user);
  const ls = {
    get: (k) => safe(() => localStorage.getItem(k)),
    set: (k, v) => safe(() => localStorage.setItem(k, v)),
    clear: (k) => ls.set(k, "")
  };
  let ready = false;
  function push() {
    if (!cloud || !ready) return;
    const v = ls.get(KEY) || "[]";
    ls.set(DIRTY, "1");
    safe(() => W.CloudStorage.setItem(KEY, v, (err) => { if (!err && ls.get(KEY) === v) ls.clear(DIRTY); }));
  }
  function pull() {
    if (!cloud) return Promise.resolve();
    return new Promise((ok) => {
      const t = setTimeout(ok, 2500);   // облако не ответило: работаем с тем, что есть на устройстве
      const done = () => { clearTimeout(t); ok(); };
      safe(() => W.CloudStorage.getItem(KEY, (err, v) => {
        if (err) return done();
        let far = null;
        try { far = JSON.parse(v || "null"); } catch (e) {}
        const near = hooks.myCodes();
        ready = true;
        if (!Array.isArray(far)) { if (near.length) push(); return done(); }
        far = far.filter((x) => x && typeof x.c === "string");
        // есть несохранённые изменения или первый вход на этом устройстве: объединяем, чтобы ни один код не пропал
        const dirty = ls.get(DIRTY) === "1", first = ls.get(KEY) == null;
        const extra = dirty || first ? near.filter((x) => !far.some((y) => y.c === x.c)) : [];
        hooks.setCodes([...extra, ...far]);
        if (extra.length || dirty) push();
        done();
      }));
    });
  }

  window.LoraTg = {
    cloud,
    saveCodes: () => { ls.set(DIRTY, "1"); push(); },
    start(h) {
      hooks = h;
      paint(); watchBack(); guardForm(); fullBtn(h.T);
      document.addEventListener("skinchange", () => setTimeout(paint, 50));
      // окно свернули: звуки замолкают
      W.onEvent("deactivated", h.hush);
      document.addEventListener("visibilitychange", () => { if (document.hidden) h.hush(); });
      return pull();
    }
  };
})();
