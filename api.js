// Слой данных: Supabase, а если ключи не заданы — демо-режим в localStorage.
(function () {
  const C = window.SITE_CONFIG || {};
  // перевод сообщений (i18n.js); в админке его нет, там всё по-русски
  const { T, LOC } = window.LoraLang || { T: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? v[k] : m)), LOC: "ru-RU" };
  // чиним типичные ошибки в адресе проекта: слэш в конце, /rest/v1, адрес из панели управления
  function cleanUrl(u) {
    u = String(u || "").trim();
    const m = u.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
    if (m) return "https://" + m[1] + ".supabase.co";
    return u.replace(/\/rest\/v1\/?$/i, "").replace(/\/+$/, "");
  }
  const SB_URL = cleanUrl(C.SUPABASE_URL);
  const SB_KEY = String(C.SUPABASE_ANON_KEY || "").trim();
  const live = !!(SB_URL && SB_KEY);

  // ---------- запасная дорога: зеркало ----------
  // У части операторов в России supabase.co не отвечает или обрывается после первых килобайт.
  // Зеркало (netlify.toml) пересылает запросы в ту же базу: /sb/... = supabase.co/..., /.netlify/images = картинки в сжатом виде.
  // MIRROR_URL в config.js пустой: всё работает напрямую, как раньше.
  const onMirror = /\.netlify\.app$/.test(location.hostname);
  const MIRROR = onMirror ? location.origin : String(C.MIRROR_URL || "").replace(/\/+$/, "");
  const PANEL = /\/(admin|mod)(\.html)?$/.test(location.pathname);   // в панелях адреса картинок не трогаем: они сохраняются в базу
  const NET_KEY = "lora_net", NET_WAIT = 6000, NET_DAY = 864e5;
  const PUB = SB_URL + "/storage/v1/object/public/";
  const netSaved = () => { try { const n = JSON.parse(localStorage.getItem(NET_KEY)); return n && Date.now() - n.t < NET_DAY ? n.v : ""; } catch (e) { return ""; } };
  const netSave = (v) => { try { localStorage.setItem(NET_KEY, JSON.stringify({ v, t: Date.now() })); } catch (e) {} };
  let via = onMirror || (!!MIRROR && !PANEL && netSaved() === "mirror");
  let probed = !MIRROR || onMirror || PANEL || !!netSaved();
  // Копия публичных данных лежит рядом с сайтом (copy/, собирает .github/copy.mjs): длинные ответы Netlify у части операторов тоже обрываются
  const COPY = /\/rest\/v1\/(?:rpc\/)?(board|posts_public|post_images_public|articles_public|links|link_topics|gallery_public|request_vote_counts|site_flags|site_banner|order_info)(?:\?|$)/;
  let copyImg = null, copyLoad = null;
  const copyJson = (n) => fetch("copy/" + n + ".json", { cache: "no-cache", signal: AbortSignal.timeout(20000) }).then((r) => { if (!r.ok) throw new Error("нет копии " + n); return r.json(); });
  const copyReady = () => copyLoad || (copyLoad = copyJson("images").then((m) => { copyImg = m; return true; }, () => { copyLoad = null; return false; }));
  async function copyFetch(url) {
    const name = url.match(COPY)[1];
    if (!(await copyReady())) throw new Error("нет копии");
    let d = await copyJson(name);
    const post = name === "gallery_public" && new URL(url).searchParams.get("post_id");
    if (post) d = d.filter((x) => "eq." + x.post_id === post);
    return new Response(viaText(JSON.stringify(d)), { status: 200, headers: { "content-type": "application/json" } });
  }
  const viaImg = (u) => {
    if (!via || PANEL || !String(u).startsWith(PUB)) return u;
    const f = copyImg && copyImg[u.slice(PUB.length)];
    return f ? new URL("copy/img/" + f, document.baseURI).href : MIRROR + "/.netlify/images?fm=webp&url=" + encodeURIComponent(u);
  };
  const viaText = (t) => (PANEL || !t.includes(PUB) ? t : t.replace(/https:\/\/[^"\\\s<>()]+/g, viaImg));

  async function mirrorFetch(url, init, read) {
    if (read && !onMirror && COPY.test(url)) { try { return await copyFetch(url); } catch (e) { /* копии нет: спросим зеркало */ } }
    // чтение не ждём вечно: сердечки и голоса не должны задерживать страницу, остальное пусть лучше покажет ошибку, чем зависнет
    const signal = read && !(init && init.signal) ? AbortSignal.timeout(/\/rpc\/my_/.test(url) ? 4000 : 25000) : init && init.signal;
    const r = await fetch(MIRROR + "/sb" + url.slice(SB_URL.length), { ...init, signal });
    if (PANEL || !/json/.test(r.headers.get("content-type") || "")) return r;
    return new Response(viaText(await r.text()), { status: r.status, statusText: r.statusText, headers: r.headers });
  }
  const mirrorAlive = () => fetch(MIRROR + "/sb/auth/v1/health", { headers: { apikey: SB_KEY }, signal: AbortSignal.timeout(NET_WAIT) }).then((r) => r.ok, () => false);

  // эти функции только читают, хотя и вызываются через POST: их можно спокойно спросить второй раз
  const READ_RPC = /\/rpc\/(my_[a-z_]+|request_vote_counts|request_quota|request_dupes|site_flags|site_banner|order_info|qa_status|alt_password_is_set|own_code_is_set)$/;
  const running = new Set();   // чтения, которые сейчас идут напрямую
  let routeOk = !!netSaved(), checking = null;
  // одно чтение сорвалось: переводим на зеркало сразу все, а не ждём каждое по отдельности
  let switching = null;
  const toMirror = () => switching || (switching = copyReady().then((ok) => ok || mirrorAlive()).then((ok) => {
    if (ok) { via = true; probed = true; netSave("mirror"); running.forEach((c) => c.abort()); }
    switching = null; return ok;
  }));

  async function netFetch(input, init) {
    const url = String((input && input.url) || input);
    const read = !init || !init.method || init.method === "GET" || READ_RPC.test(url);
    if (via) return mirrorFetch(url, init, read);
    if (!MIRROR || PANEL) return fetch(input, init);
    if (!read) {
      // запись не повторяем: она могла дойти, и заявка задвоилась бы. Поэтому сначала узнаём, какая дорога работает
      if (!routeOk) await (checking || (checking = netFetch(SB_URL + "/auth/v1/health", { headers: { apikey: SB_KEY } }).catch(() => {}).then(() => { checking = null; })));
      if (via) return mirrorFetch(url, init);
      try { return await fetch(url, init); } catch (e) { toMirror(); throw e; }   // следующая попытка пойдёт уже через зеркало
    }
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), NET_WAIT);
    const outer = init && init.signal;
    if (outer) { if (outer.aborted) stop.abort(); else outer.addEventListener("abort", () => stop.abort(), { once: true }); }
    running.add(stop);
    try {
      const r = await fetch(url, { ...init, signal: stop.signal });
      const text = await r.text();   // ждём ответ целиком: обрыв бывает и посередине
      routeOk = true;
      if (!probed) { const m = text.match(/https:\/\/[^"\\\s]+/g), pic = m && m.find((u) => u.startsWith(PUB)); if (pic) { probed = true; probe(pic); } }
      return new Response([101, 204, 205, 304].includes(r.status) ? null : text, { status: r.status, statusText: r.statusText, headers: r.headers });
    } catch (e) {
      if (outer && outer.aborted) throw e;
      if (!via && !(await toMirror())) throw e;   // нет интернета совсем
      return mirrorFetch(url, init, read);
    } finally { clearTimeout(timer); running.delete(stop); }
  }
  // короткие ответы проходят, а картинки обрываются: раз в день пробуем скачать первые 64 КБ одной картинки
  async function probe(pic) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), NET_WAIT);
    try {
      const r = await fetch(pic, { signal: stop.signal });
      const rd = r.body.getReader(); let n = 0;
      while (n < 65536) { const x = await rd.read(); if (x.done) break; n += x.value.length; }
      rd.cancel().catch(() => {});
      netSave("direct");
    } catch (e) {
      if (via || !((await copyReady()) || (await mirrorAlive()))) return;
      netSave("mirror");
      if (netSaved() !== "mirror") return;   // память браузера закрыта, перезагрузка не поможет
      const typed = [...document.querySelectorAll("textarea, input:not([type=checkbox]):not([type=radio]):not([type=file])")].some((el) => el.value !== el.defaultValue);
      if (!typed) location.reload();
    } finally { clearTimeout(timer); }
  }
  const NO_NET = "Нет связи с сайтом. Проверь интернет и обнови страницу.";
  // библиотека не загрузилась: демо НЕ включаем (иначе заявка «примется», но никуда не дойдёт), каждый запрос честно вернёт ошибку
  const offline = live && !window.supabase;
  const deadDb = () => { const p = new Proxy(function () {}, { get: (t, k) => (k === "then" ? (ok, no) => Promise.resolve({ data: null, error: new Error(T(NO_NET)) }).then(ok, no) : p), apply: () => p }); return p; };
  const sb = !live ? null : offline ? deadDb() : window.supabase.createClient(SB_URL, SB_KEY, { global: { fetch: netFetch } });
  // «Failed to fetch» и похожее показываем человеческими словами
  const netErr = (e) => (/failed to fetch|networkerror|load failed|network request failed/i.test(String((e && e.message) || e)) ? new Error(T(NO_NET)) : e);

  const DEMO_KEY = "lora_demo_db_v9";
  const TYPES = ["character", "style", "concept", "other"];
  const AUD = ["all", "alt"];
  const norm = (c) => String(c || "").trim().toUpperCase();
  const rndCode = () => "LORA-" + Math.random().toString(16).slice(2, 10).toUpperCase();
  const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16);
      });
  const byUpdated = (a, b) => new Date(b.updated_at) - new Date(a.updated_at);
  const byCreated = (a, b) => new Date(b.created_at) - new Date(a.created_at);
  const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const aud = (v) => (v === "alt" ? "alt" : "all");
  const boardRow = (r) => ({ id: r.id, character_name: r.character_name, source: r.source, status: r.status, note: r.note, created_at: r.created_at, updated_at: r.updated_at, lora_type: r.lora_type, audience: aud(r.audience) });

  function voterId() {
    let v = lsGet("lora_voter");
    if (!v) { v = uuid(); lsSet("lora_voter", v); }
    return v;
  }

  // ---------- неделя (для лимита заявок): календарная, с понедельника 00:00 UTC ----------
  function weekInfo() {
    const n = new Date();
    const dow = (n.getUTCDay() + 6) % 7;
    const start = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - dow));
    return { start, reset: new Date(start.getTime() + 7 * 864e5) };
  }
  const fmtWhen = (iso) => new Date(iso).toLocaleString(LOC, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const demoPid = (voter, key) => {
    let h = 5381; const t = String(voter) + String(key);
    for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return h.toString(16).padStart(8, "0").slice(0, 7);
  };
  const demoLimit = (d) => { const n = parseInt(d.settings && d.settings.request_limit, 10); return Number.isFinite(n) ? n : 3; };
  const BAD_WORDS_NAME = /(catatonic|^автор$|^admin$|^админ$)/i;

  // сообщения сервера -> понятный текст
  function qaErr(error) {
    const m = String((error && error.message) || error || "");
    let r = m.match(/banned\|([^|]*)\|([\s\S]*)/);
    if (r) {
      const e = new Error((r[1] === "forever" ? T("Ты заблокирован(а) навсегда") : T("Ты заблокирован(а) до {when}", { when: fmtWhen(r[1]) })) + (r[2] ? T(". Причина: {why}", { why: r[2] }) : "") + ".");
      e.banned = true; return e;
    }
    const map = {
      too_fast: T("Не так быстро: подожди 15 секунд между сообщениями."),
      rate_limit: T("Слишком много сообщений за последний час. Попробуй позже."),
      too_long: T("Текст слишком длинный."),
      empty: T("Напиши сообщение или добавь картинку."),
      need_subject: T("Укажи тему вопроса."),
      name_reserved: T("Этот ник занят, выбери другой."),
      thread_not_found: T("Этот вопрос больше не существует."),
      not_allowed: T("Не узнаю тебя. Войди заново, нажав на логотип."),
      locked: T("Слишком много неверных попыток. Подожди 10 минут."),
      thread_full: T("В этом вопросе уже слишком много ответов."),
      bad_image: T("Картинка не загрузилась, попробуй ещё раз."),
      bad_voter: T("Не получилось определить устройство. Обнови страницу.")
    };
    for (const k in map) if (m.indexOf(k) >= 0) return new Error(map[k]);
    return error instanceof Error ? error : new Error(m);
  }

  // ---------- демо-данные ----------
  function placeholder(text, c1, c2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="600" height="800" fill="url(#g)"/><text x="300" y="410" font-size="44" font-family="Georgia,serif" fill="#ffffff" fill-opacity=".85" text-anchor="middle">${text}</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function demoDb() {
    try {
      const d = JSON.parse(localStorage.getItem(DEMO_KEY));
      if (d && d.requests) return d;
    } catch (e) {}
    const t = (h) => new Date(Date.now() - h * 3600e3).toISOString();
    const mk = (i, type, name, src, status, note, h) => ({
      id: "demo" + i, code: "LORA-DEMO000" + i, lora_type: type, character_name: name, source: src,
      requester: "", status, note, audience: "all", created_at: t(h + 24), updated_at: t(h)
    });
    const fake = (n) => Array.from({ length: n }, (_, i) => "seed-" + i);
    const im = (id, post, text, c1, c2, cap, a, pos) => ({ id, post_id: post, image_url: placeholder(text, c1, c2), caption: cap, position: pos, audience: a });
    const d = {
      requests: [
        mk(1, "character", "Linnea", "Genshin Impact", "done", "", 200),
        mk(2, "character", "Odette", "Genshin Impact", "done", "", 150),
        mk(3, "character", "Ronova", "Genshin Impact", "in_progress", "Задержка: докупаю время GPU, обучение продолжится завтра", 6),
        mk(4, "style", "Акварельный стиль 90-х", "референсы: примеры в ТГ", "in_progress", "", 20),
        mk(5, "concept", "Витилиго", "пятна депигментации на коже", "requested", "", 40),
        mk(6, "character", "Alyosha", "Genshin Impact", "requested", "", 12),
        { ...mk(7, "style", "Секретный стиль (бета)", "референсы только для своих", "requested", "", 5), audience: "alt" }
      ],
      posts: [
        { id: "p1", labels: ["Anima", "SDXL"], title: "Linnea", lora_type: "character", audience: "all", description: "Персонаж из Genshin Impact.\nТриггер: linneagenshin, вес 0.8–1.0.", alt_note: "Для своих: рекомендую Euler a, 28 шагов, CFG 5.", civitai_url: "https://civitai.com/", created_at: t(120),
          tags: [{ label: "Триггер-слово для Anima", value: "@linneagenshin", copy: true }, { label: "Триггер-слово для SkyVXL | NekoXL (SDXL)", value: "linneagenshin", copy: true }, { sep: true }, { label: "Тег LoRA в Stable Waifu", value: "<lora:3061436:1.3>", copy: true }, { sep: true }, { label: "Экспертный негативный промпт (необязательно)", value: "unaestheticxl2v10, (unaestheticxl:0.6)", copy: false }],
          alt_tags: [{ label: "Тег LoRA в закрытой версии", value: "<lora:linnea_lora:1.3>", copy: true }] },
        { id: "p2", labels: ["SDXL"], title: "Odette", lora_type: "character", audience: "all", description: "Хорошо работает в портретах и в полный рост.", alt_note: "", civitai_url: "https://civitai.com/", created_at: t(60) },
        { id: "p3", title: "Мягкий свет и тени", lora_type: "concept", audience: "all", description: "Концепт: объёмный свет и глубина кадра.", alt_note: "", civitai_url: "", created_at: t(30) },
        { id: "p5", labels: ["Anima"], kind: "mix", title: "Dark Lace Mix", lora_type: "style", audience: "all", description: "Микс стилей: **готика** и кружево.\nТриггер: `darklace`, вес 0.7.", alt_note: "", civitai_url: "https://t.me/", created_at: t(15), author_name: "Тоня", author_role: "admin", created_by: "demo-admin" },
        { id: "p6", kind: "lora", variant_of: "p1", title: "Linnea", lora_type: "character", audience: "all", description: "Мой вариант: другая сила эффекта и другие промпты.\n> совет: пробуй вес 0.6", alt_note: "", civitai_url: "https://civitai.com/", created_at: t(100), author_name: "Буба", author_role: "mod", author_tag: "Создано Бубой", created_by: "demo-mod" },
        { id: "p7", kind: "lora", title: "Rosalind", lora_type: "character", audience: "all", description: "Первый пост от модератора.", alt_note: "", civitai_url: "https://civitai.com/", created_at: t(8), author_name: "Буба", author_role: "mod", author_tag: "Создано Бубой", created_by: "demo-mod" },
        { id: "p4", title: "Бета: ранний чекпойнт Mitya", lora_type: "character", audience: "alt", description: "Закрытый пост: ранний тест, до публичного релиза.", alt_note: "", civitai_url: "", created_at: t(10) }
      ],
      post_images: [
        im("i1", "p1", "Linnea · портрет", "#46506b", "#1c2236", "Портрет", "all", 0),
        im("i2", "p1", "только для своих", "#1d4fcf", "#0b1f55", "Промпт и настройки (видно только своим)", "alt", 1),
        im("i3", "p2", "Odette", "#6b4650", "#2a1620", "В полный рост", "all", 0),
        im("i4", "p4", "Mitya · бета", "#2f6fe0", "#0a1a40", "Ранний тест", "alt", 0),
        im("i5", "p5", "Dark Lace Mix", "#3a3a44", "#101018", "Пример микса", "all", 0),
        im("i6", "p6", "Linnea · вариант Бубы", "#2f6e6b", "#10252a", "Другой стиль", "all", 0),
        im("i7", "p7", "Rosalind", "#6b4670", "#25162a", "Портрет", "all", 0),
        im("i8", "p5", "Dark Lace Mix · 2", "#4a3a54", "#181020", "Пример 2: светлый фон", "all", 1),
        im("i9", "p5", "Dark Lace Mix · 3", "#5a3a3a", "#201010", "Пример 3: полный рост", "all", 2)
      ],
      templates: [
        { id: "t1", name: "Стандартный LoRA", kind: "lora", created_by: "demo-admin", created_at: t(200), updated_at: t(200), data: {
          description: "**{название}**: LoRA для Anima Base V1.0.", alt_note: "",
          rows: [
            { label: "Триггер-слово для Anima", value: "@{триггер}", copy: true },
            { label: "Триггер-слово для SkyVXL | NekoXL (SDXL)", value: "{триггер}", copy: true },
            { sep: true },
            { label: "Тег LoRA в Stable Waifu для AM Preview", value: "<lora:{id_civitai}:1.3>", copy: true },
            { label: "Тег LoRA в Neurochan", value: "<lora:{id_neurochan}:1.3>", copy: true },
            { sep: true },
            { label: "Экспертный негативный промпт (необязательно)", value: "unaestheticxl2v10, (unaestheticxl:0.6)", copy: false }
          ],
          alt_rows: [{ label: "Тег LoRA в закрытой версии", value: "<lora:{имя_закрытое}:1.3>", copy: true }],
          images: [{ caption: "AM preview (main) | AM Preview (alt)", audience: "all" }, { caption: "SkyVXL | NekoXL (Opus)", audience: "all" }, { caption: "Проверка в закрытой версии", audience: "alt" }] } },
        { id: "t2", name: "Стандартный микс", kind: "mix", created_by: "demo-admin", created_at: t(190), updated_at: t(190), data: {
          description: "Микс стилей **{название}**.", alt_note: "", rows: [{ label: "Рекомендуемый промпт", value: "{промпт}", copy: true }], alt_rows: [] } }
      ],
      hearts: { p1: fake(12), p2: fake(5), p3: fake(8), p4: fake(3), p5: fake(4), p7: fake(1) },
      settings: { alt_password: "secret1", request_limit: 3, qa_premod: false },
      flags: { variants: true, creator_tag: true, qa_rating: true, qa_pin: true },
      staff: [
        { user_id: "demo-admin", role: "admin", name: "Тоня", email: "", tag: null },
        { user_id: "demo-mod", role: "mod", name: "Буба", email: "buba@example.com", tag: "Создано Бубой" }
      ],
      qaHeartsBy: {},
      link_topics: [
        { id: "lt1", title: "Обучение LoRA", body: "С чего начать и что почитать.", position: 0, created_at: t(70) },
        { id: "lt2", title: "Словари и справочники", body: null, position: 1, created_at: t(65) }
      ],
      links: [
        { id: "l1", topic_id: "lt1", title: "Гайд по обучению LoRA", body: "Подробный разбор настроек: **rank**, `alpha`, learning rate.\n> читать с начала, потом возвращаться к настройкам", author_name: "Оригинальный автор", author_url: "https://example.com/author", site_url: "https://example.com/guide", image_url: null, position: 0, created_at: t(60) },
        { id: "l2", topic_id: "lt2", title: "Словарь терминов", body: "Короткие пояснения: чекпойнт, VAE, сэмплер.", author_name: "", author_url: "", site_url: "https://example.com/dict", image_url: null, position: 1, created_at: t(40) }
      ],
      articles: (() => {
        const blk = (img, cap, note, div) => ({ image: placeholder(img, "#46506b", "#1c2236"), caption: cap, note, divider: !!div });
        return [
          { id: "a1", title: "Как я обучаю LoRA на Kaggle", description: "Пошаговый разбор: подготовка датасета, настройки и типичные ошибки.", cover: placeholder("статья 1", "#6b4650", "#2a1620"), tags: ["обучение", "kaggle"], status: "published", created_at: t(90), published_at: t(90), hearts: 6,
            content: { tabs: [
              { title: "Датасет", blocks: [blk("датасет 1", "Пример хорошего кадра", "Лицо в фокусе, **чистый** фон", true), blk("датасет 2", "Плохой пример", "", false)] },
              { title: "Настройки", blocks: [blk("настройки", "Основные параметры", "`rank 16`, `alpha 8`", true)] }
            ] } },
          { id: "a2", title: "Подбор тегов для стилей", description: "Как описывать стиль так, чтобы он не «перебивал» персонажей.", cover: placeholder("статья 2", "#2f6e6b", "#10252a"), tags: ["теги"], status: "published", created_at: t(30), published_at: t(30), hearts: 2,
            content: { tabs: [ { title: "Основа", blocks: [blk("теги", "Список тегов", "Короткие и конкретные", false)] } ] } },
          { id: "a3", title: "Черновик: про миксы", description: "Пока не опубликовано.", cover: "", tags: ["миксы"], status: "draft", created_at: t(5), published_at: null, hearts: 0,
            content: { tabs: [ { title: "Вводная", blocks: [] } ] } }
        ];
      })(),
      artHeartsBy: {},
      gallery: [
        { id: "g1", post_id: "p1", image_url: placeholder("Linnea · фан-арт 1", "#46506b", "#1c2236"), caption: "Первый тест от подписчицы", uploader: "", status: "approved", created_at: t(40) },
        { id: "g2", post_id: "p1", image_url: placeholder("Linnea · фан-арт 2", "#6b4650", "#2a1620"), caption: "С другим костюмом", uploader: "", status: "approved", created_at: t(30) },
        { id: "g3", post_id: "p2", image_url: placeholder("Odette · пример", "#4a6b50", "#14261a"), caption: "", uploader: "", status: "approved", created_at: t(20) },
        { id: "g4", post_id: "p1", image_url: placeholder("ждёт проверки", "#6b6446", "#262214"), caption: "Новая картинка на проверке", uploader: "@guest", status: "pending", created_at: t(2) },
        { id: "g5", post_id: "p4", image_url: placeholder("бета · скрытый пост", "#2f6fe0", "#0a1a40"), caption: "Галерея скрытого поста", uploader: "", status: "approved", created_at: t(6) }
      ],
      ghearts: { g1: fake(7), g2: fake(2) },
      qa: (() => {
        const mkq = (num, thread, name, subject, body, img, voter, h, admin) => ({
          id: "q" + num, num, thread_id: thread, name, subject, body, image_url: img, voter_id: voter, ip_hash: "",
          poster_id: demoPid(voter, thread || ("q" + num)), is_admin: !!admin, staff_role: admin ? "admin" : null, pinned: false, hearts: 0, status: "approved", audience: "all",
          bumped_at: t(h), created_at: t(h)
        });
        return [
          mkq(1, null, "Аня", "Как запустить LoRA в ComfyUI?", "Скачала файл с Civitai, куда его класть? Триггер-слово писать в промпт?\nНа картинке то, что у меня получается.", placeholder("вопрос Ани", "#46506b", "#1c2236"), "seed-a", 30),
          mkq(2, "q1", "", null, ">>1\nПоложи файл в папку models/loras и подключи нодой Load LoRA.\n>триггер-слово обязательно, да", null, "seed-b", 28),
          mkq(3, "q1", "Mitya", null, "Вес лучше начинать с 0.8, дальше по вкусу.", null, "seed-c", 26),
          mkq(4, null, "", "Какой вес ставить для стилей?", "Стили сильно «перебивают» персонажей. С какого веса начинать?", null, "seed-d", 8),
          mkq(5, "q4", "CatatonicPsychosis", null, "Для стилей обычно хватает 0.5–0.7.", null, "admin", 5, true),
          { ...mkq(6, null, "", "Секретный вопрос (бета)", "Этот вопрос видят только свои.", null, "seed-e", 3), audience: "alt" },
          { ...mkq(7, "q6", "", null, "И ответ тоже только для своих.", null, "seed-f", 2), audience: "alt" },
          { ...mkq(8, null, "Тоня", "Правила вкладки: прочитай перед вопросом", "Будь вежлив(а). Один вопрос на тему.\n> спам и оскорбления удаляются\nПишите **по делу** и прикладывайте скриншоты.", null, "admin", 200, true), pinned: true, hearts: 3 }
        ];
      })(),
      qaNum: 8,
      qaBans: [],
      qaWarn: []
    };
    localStorage.setItem(DEMO_KEY, JSON.stringify(d));
    return d;
  }
  function demoSave(d) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }
    catch (e) { throw new Error(T("Хранилище демо-режима переполнено")); }
  }
  const fileToDataUrl = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

  // сжать картинку перед загрузкой: JPEG, ограничение по длинной стороне и размеру файла (до ~2.8 МБ)
  async function prepareImage(file, maxSide, startQuality) {
    if (!file || !/^image\//.test(file.type)) throw new Error(T("Это не картинка"));
    let bmp;
    try { bmp = await createImageBitmap(file); }
    catch (e) { throw new Error(T("Не удалось прочитать картинку: формат не поддерживается")); }
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    let q = startQuality, blob = null;
    for (let i = 0; i < 6; i++) {
      blob = await new Promise((res) => cv.toBlob(res, "image/jpeg", q));
      if (blob && blob.size <= 2.8 * 1024 * 1024) break;
      q -= 0.12;
    }
    if (!blob || blob.size > 2.9 * 1024 * 1024) throw new Error(T("Картинка слишком тяжёлая, уменьши её"));
    return blob;
  }
  const galUrl = (path) => viaImg(sb.storage.from("gallery").getPublicUrl(path).data.publicUrl);
  const mapGal = (g) => ({ ...g, image_url: g.image_url || galUrl(g.image_path), hearts: g.hearts || 0 });
  const artUrl = (path) => (!path ? "" : /^(data:|https?:)/.test(path) ? path : viaImg(sb.storage.from("articles").getPublicUrl(path).data.publicUrl));
  function resolveArt(a) {
    const c = a.content && Array.isArray(a.content.tabs) ? a.content : { tabs: [] };
    return { ...a, tags: a.tags || [], hearts: a.hearts || 0,
      cover_url: artUrl(a.cover_path || a.cover || ""),
      content: { tabs: c.tabs.map((t) => ({ title: t.title || "", blocks: (t.blocks || []).map((b) => ({ ...b, image_url: artUrl(b.image) })) })) } };
  }
  const demoMe = () => {
    const d = demoDb();
    const role = lsGet("lora_demo_role") === "mod" ? "mod" : "admin";
    return (d.staff || []).find((x) => x.role === role) || { user_id: "demo-admin", role: "admin", name: "Тоня", tag: null };
  };
  const qaUrl = (path) => viaImg(sb.storage.from("qa").getPublicUrl(path).data.publicUrl);
  const mapQa = (p) => ({ ...p, image_url: p.image_path ? qaUrl(p.image_path) : null });
  const qaPublic = (p) => ({ id: p.id, num: p.num, thread_id: p.thread_id, name: p.name, subject: p.subject, body: p.body, image_url: p.image_url || null,
    poster_id: p.poster_id, is_admin: p.is_admin, staff_role: p.staff_role || null, pinned: !!p.pinned, hearts: p.hearts || 0, created_at: p.created_at, bumped_at: p.bumped_at, audience: p.audience === "alt" ? "alt" : "all" });
  const newest = (a, b) => new Date(b.created_at) - new Date(a.created_at);

  // загрузка файла: Supabase Storage (длинное случайное имя) или data-URL в демо-режиме
  async function uploadFile(file) {
    if (!live) return fileToDataUrl(file);
    const ext = ((file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png").slice(0, 5);
    let path, up;
    const send = () => { path = uuid() + "." + ext; return sb.storage.from("previews").upload(path, file, { contentType: file.type }); };
    const lost = () => up.error && /failed to fetch|networkerror|load failed/i.test(up.error.message || "");
    up = await send();
    if (lost()) { await new Promise((ok) => setTimeout(ok, 1200)); up = await send(); }   // короткий обрыв связи
    if (lost()) throw new Error(T("не удалось отправить картинку «{name}». Проверь интернет, отключи на этой странице блокировщик рекламы или VPN и сохрани ещё раз. Всё введённое осталось в форме.", { name: file.name }));
    if (up.error) throw up.error;
    return sb.storage.from("previews").getPublicUrl(path).data.publicUrl;
  }
  async function removeStored(url) {
    if (!live) return;
    const m = String(url).split("/previews/")[1];
    if (m) await sb.storage.from("previews").remove([decodeURIComponent(m)]);
  }

  // собрать посты с картинками
  // строки тегов: [{label, value, copy}] и разделители [{sep:true}]; лишнее отбрасывается
  function cleanLabels(arr) {
    const out = [], seen = new Set();
    (Array.isArray(arr) ? arr : []).forEach((x) => {
      const v = String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, 24);
      if (v && !seen.has(v.toLowerCase()) && out.length < 12) { seen.add(v.toLowerCase()); out.push(v); }
    });
    return out;
  }
  function cleanRows(rows) {
    const out = [];
    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!r || out.length >= 40) return;
      if (r.sep) { if (out.length && !out[out.length - 1].sep) out.push({ sep: true }); return; }
      const label = String(r.label || "").trim().slice(0, 200), value = String(r.value || "").trim().slice(0, 600);
      if (label || value) out.push({ label, value, copy: r.copy !== false });
    });
    while (out.length && out[out.length - 1].sep) out.pop();
    return out;
  }
  function assemble(posts, images) {
    const by = {};
    images.forEach((im) => { (by[im.post_id] = by[im.post_id] || []).push(im); });
    return posts.map((p) => ({
      ...p,
      kind: p.kind || "lora",
      variant_of: p.variant_of || null,
      tags: Array.isArray(p.tags) ? p.tags : [],
      alt_tags: Array.isArray(p.alt_tags) ? p.alt_tags : [],
      labels: Array.isArray(p.labels) ? p.labels : [],
      pinned: !!p.pinned, draft: !!p.draft, publish_at: p.publish_at || null,
      audience: aud(p.audience),
      hearts: p.hearts || 0,
      images: (by[p.id] || []).map((i) => ({ ...i, audience: aud(i.audience) })).sort((a, b) => a.position - b.position)
    }));
  }

  // в публичной таблице нет отменённых, отклонённых и архивных заявок
  const liveP = (p) => !p.draft && (!p.publish_at || new Date(p.publish_at) <= new Date());
  const visibleReq = (r) => r.status !== "cancelled" && r.status !== "rejected" && !r.archived;
  const normTxt = (t) => String(t || "").toLowerCase().replace(/[\s\-_.,:;!?()\[\]{}'"`~@#$%^&*+=\/\\|<>«»]+/g, "");
  const urlKey = (u) => u.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[\/#?]+$/, "");

  // телефон в демо-режиме: те же правила, что в базе
  const phoneNorm = (s) => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[\s\-_.,:;!?()\[\]{}'"`~@#$%^&*+=/\\|<>«»„“”’…–—]+/g, " ").trim();
  const demoPhone = (d) => d.phone || [
    { id: "ph1", phrases: ["привет", "алло"], replies: ["Алло? Говорите громче, тут шумит швейная машинка.", "Ателье слушает."], match: "exact", enabled: true, position: 0 },
    { id: "ph2", phrases: ["кто ты"], replies: ["Я телефон. А вот кто **ты**?"], match: "contains", enabled: true, position: 1 }];
  function demoPhoneSay(text) {
    const d = demoDb(), t = phoneNorm(text), pick = (a) => a[Math.floor(Math.random() * a.length)], eq = (l) => l.phrases.some((p) => phoneNorm(p) === t);
    const on = demoPhone(d).filter((l) => l.enabled).sort((x, y) => x.position - y.position);
    const l = t && (on.find(eq) || on.find((x) => x.match === "contains" && x.phrases.some((p) => phoneNorm(p) && (" " + t + " ").includes(" " + phoneNorm(p) + " "))));
    if (l && text !== (d.settings && d.settings.alt_password)) return { hit: true, reply: pick(l.replies) };
    const def = String((d.settings && d.settings.phone_unknown) || "").split("\n").map((x) => x.trim()).filter(Boolean);
    return { hit: false, reply: def.length ? pick(def) : null };
  }

  const api = {
    live, offline, netErr, TYPES, voterId,

    // ---------- публичная часть ----------
    async board() {
      if (!live) { const d = demoDb(); return d.requests.filter((r) => visibleReq(r) && aud(r.audience) === "all").map((r) => ({ ...boardRow(r), votes: ((d.rvotes || {})[r.id] || []).length })).sort(byUpdated); }
      const { data, error } = await sb.from("board").select("*").order("updated_at", { ascending: false });
      if (error) throw error;
      const cnt = {};
      try { const v = await sb.rpc("request_vote_counts"); (v.data || []).forEach((x) => { cnt[x.request_id] = x.votes; }); } catch (e) {}
      return data.map((r) => ({ ...r, votes: cnt[r.id] || 0 }));
    },
    // таблица закрытой версии: все заявки, включая секретные; неверный пароль -> null
    async altBoard(password) {
      if (!live) {
        const d = demoDb();
        if (!password || password !== (d.settings && d.settings.alt_password)) return null;
        return d.requests.filter(visibleReq).map((r) => ({ ...boardRow(r), votes: ((d.rvotes || {})[r.id] || []).length })).sort(byUpdated);
      }
      const { data, error } = await sb.rpc("alt_board", { p_password: password });
      if (error) {
        if (/locked/.test(error.message)) throw new Error(T("Слишком много неверных попыток. Подожди 10 минут."));
        throw error;
      }
      return data == null ? null : data.map((r) => ({ ...r, audience: aud(r.audience) })).sort(byUpdated);
    },
    // обычные посты: ничего закрытого
    async posts() {
      if (!live) {
        const d = demoDb();
        const posts = d.posts.filter((p) => aud(p.audience) === "all" && liveP(p) && (!p.variant_of || (aud((d.posts.find((m) => m.id === p.variant_of) || {}).audience) === "all" && liveP(d.posts.find((m) => m.id === p.variant_of) || {})))).map((p) => ({
          id: p.id, title: p.title, lora_type: p.lora_type, description: p.description,
          civitai_url: p.civitai_url, created_at: p.publish_at || p.created_at, pinned: !!p.pinned, hearts: (d.hearts[p.id] || []).length,
          kind: p.kind || "lora", variant_of: p.variant_of || null, author_name: p.author_name || null, author_role: p.author_role || null, author_tag: p.author_tag || null,
          tags: p.tags || [], labels: p.labels || []
        }));
        const imgs = d.post_images.filter((i) => aud(i.audience) === "all");
        return assemble(posts, imgs).sort(byCreated);
      }
      const [p, i] = await Promise.all([
        sb.from("posts_public").select("*").order("created_at", { ascending: false }),
        sb.from("post_images_public").select("*").order("position", { ascending: true })
      ]);
      if (p.error) throw p.error;
      if (i.error) throw i.error;
      return assemble(p.data, i.data);
    },
    // закрытая версия: все посты, если пароль верный; неверный пароль -> null
    async altPosts(password) {
      if (!live) {
        const d = demoDb();
        if (!password || password !== (d.settings && d.settings.alt_password)) return null;
        const posts = d.posts.filter(liveP).map((p) => ({ ...p, created_at: p.publish_at || p.created_at, hearts: (d.hearts[p.id] || []).length }));
        return assemble(posts, d.post_images).sort(byCreated);
      }
      const { data, error } = await sb.rpc("alt_content", { p_password: password });
      if (error) {
        if (/locked/.test(error.message)) throw new Error(T("Линия перегружена. Перезвони через 10 минут."));
        throw error;
      }
      if (data == null) return null;
      return data.map((p) => ({
        ...p, audience: aud(p.audience), hearts: p.hearts || 0,
        images: (p.images || []).map((i) => ({ ...i, audience: aud(i.audience) })).sort((a, b) => a.position - b.position)
      }));
    },
    async myHearts() {
      if (!live) {
        const d = demoDb(), v = voterId();
        return Object.keys(d.hearts).filter((id) => d.hearts[id].includes(v));
      }
      const { data, error } = await sb.rpc("my_hearts", { p_voter: voterId() });
      if (error) throw error;
      return data || [];
    },
    async myRequestVotes() {
      if (!live) { const d = demoDb(), v = voterId(); return Object.keys(d.rvotes || {}).filter((id) => d.rvotes[id].includes(v)); }
      const { data, error } = await sb.rpc("my_request_votes", { p_voter: voterId() });
      if (error) return [];
      return data || [];
    },
    async toggleRequestVote(reqId) {
      if (!live) {
        const d = demoDb(), v = voterId();
        d.rvotes = d.rvotes || {};
        const arr = (d.rvotes[reqId] = d.rvotes[reqId] || []);
        const i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        demoSave(d);
        return { voted: i < 0, votes: arr.length };
      }
      const { data, error } = await sb.rpc("toggle_request_vote", { p_req: reqId, p_voter: voterId() });
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      return { voted: !!r.voted, votes: r.votes };
    },
    // статистика: тихо, без ошибок для посетителя
    track(kind, ref) {
      try {
        ref = String(ref || "").trim().toLowerCase().slice(0, 80);
        if (!ref) return;
        if (!live) {
          const d = demoDb(); d.events = d.events || [];
          d.events.push({ kind, ref, at: new Date().toISOString() });
          if (d.events.length > 2000) d.events.splice(0, d.events.length - 2000);
          demoSave(d); return;
        }
        sb.rpc("track_event", { p_kind: kind, p_ref: ref, p_voter: voterId() }).then(() => {}, () => {});
      } catch (e) {}
    },
    async toggleHeart(postId) {
      if (!live) {
        const d = demoDb(), v = voterId();
        const arr = (d.hearts[postId] = d.hearts[postId] || []);
        const i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        demoSave(d);
        return { hearted: i < 0, hearts: arr.length };
      }
      const { data, error } = await sb.rpc("toggle_heart", { p_post: postId, p_voter: voterId() });
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      return { hearted: !!r.hearted, hearts: r.hearts };
    },
    // ---------- галерея LoRA ----------
    prepareImage,
    async gallery(postId, altPassword) {
      if (!live) {
        const d = demoDb();
        const post = d.posts.find((p) => p.id === postId);
        if (!post) return [];
        if (aud(post.audience) === "alt" && altPassword !== (d.settings && d.settings.alt_password)) return [];
        return d.gallery.filter((g) => g.post_id === postId && g.status === "approved")
          .map((g) => ({ id: g.id, post_id: g.post_id, image_url: g.image_url, caption: g.caption, created_at: g.created_at, hearts: (d.ghearts[g.id] || []).length }))
          .sort(newest);
      }
      if (altPassword) {
        const r = await sb.rpc("alt_gallery", { p_password: altPassword, p_post: postId });
        if (r.error) {
          if (/locked/.test(r.error.message)) throw new Error(T("Слишком много неверных попыток. Подожди 10 минут."));
          throw r.error;
        }
        if (r.data != null) return r.data.map(mapGal).sort(newest);
      }
      const { data, error } = await sb.from("gallery_public").select("*").eq("post_id", postId).order("created_at", { ascending: false });
      if (error) throw error;
      return data.map(mapGal);
    },
    async myGalleryHearts(postId) {
      if (!live) {
        const d = demoDb(), v = voterId();
        const ids = new Set(d.gallery.filter((g) => g.post_id === postId).map((g) => g.id));
        return Object.keys(d.ghearts).filter((id) => ids.has(id) && d.ghearts[id].includes(v));
      }
      const { data, error } = await sb.rpc("my_gallery_hearts", { p_voter: voterId(), p_post: postId });
      if (error) throw error;
      return data || [];
    },
    async toggleGalleryHeart(imageId) {
      if (!live) {
        const d = demoDb(), v = voterId();
        const arr = (d.ghearts[imageId] = d.ghearts[imageId] || []);
        const i = arr.indexOf(v);
        if (i >= 0) arr.splice(i, 1); else arr.push(v);
        demoSave(d);
        return { hearted: i < 0, hearts: arr.length };
      }
      const { data, error } = await sb.rpc("toggle_gallery_heart", { p_image: imageId, p_voter: voterId() });
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      return { hearted: !!r.hearted, hearts: r.hearts };
    },
    // предложить картинку в галерею поста (уйдёт на проверку); false = неверный пароль для скрытого поста
    async submitGalleryImage(postId, file, caption, uploader, altPassword) {
      if (!live) {
        const d = demoDb();
        const post = d.posts.find((p) => p.id === postId);
        if (!post) throw new Error(T("Пост не найден"));
        if (aud(post.audience) === "alt" && altPassword !== (d.settings && d.settings.alt_password)) return false;
        const blob = await prepareImage(file, 900, 0.8);
        d.gallery.push({ id: uuid(), post_id: postId, image_url: await fileToDataUrl(blob), caption: caption || null, uploader: uploader || null, status: "pending", created_at: new Date().toISOString() });
        demoSave(d);
        return true;
      }
      const blob = await prepareImage(file, 1600, 0.86);
      const path = uuid() + ".jpg";
      const up = await sb.storage.from("gallery").upload(path, blob, { contentType: "image/jpeg" });
      if (up.error) {
        if (/row-level security|policy|403|Unauthorized/i.test(up.error.message || "")) throw new Error(T("Сейчас загружают слишком много картинок. Попробуй позже."));
        throw up.error;
      }
      const { data, error } = await sb.rpc("submit_gallery_image", { p_post: postId, p_path: path, p_caption: caption || null, p_uploader: uploader || null, p_password: altPassword || null });
      if (error) {
        if (/rate_limit/.test(error.message)) throw new Error(T("Слишком много картинок ждут проверки. Попробуй позже."));
        if (/locked/.test(error.message)) throw new Error(T("Слишком много неверных попыток. Подожди 10 минут."));
        if (/not_found/.test(error.message)) throw new Error(T("Пост не найден"));
        throw error;
      }
      return !!data;
    },

    // похожие заявки и готовые посты: [{kind:'request'|'post', id, title, status, why:'exact'|'similar'|'same_link'}]
    async dupes(type, name, source, altPassword) {
      if (!live) {
        const d = demoDb(), n = normTxt(name);
        const okAlt = !!altPassword && altPassword === (d.settings && d.settings.alt_password);
        const urls = [...new Set((String(source || "").match(/https?:\/\/[^\s,;]+/g) || []).map(urlKey))].filter((u) => u.length > 6);
        const why = (t, allowUrl, src) => {
          const m = normTxt(t);
          if (n.length >= 3 && m === n) return "exact";
          if (n.length >= 5 && m.length >= 5 && (m.includes(n) || n.includes(m))) return "similar";
          if (allowUrl && urls.some((u) => String(src || "").toLowerCase().includes(u))) return "same_link";
          return null;
        };
        if (n.length < 3 && String(source || "").length < 8) return [];
        const out = [];
        d.requests.filter((r) => r.status !== "cancelled" && r.status !== "rejected" && (aud(r.audience) === "all" || okAlt)).forEach((r) => {
          const w = why(r.character_name, true, r.source); if (w) out.push({ kind: "request", id: r.id, title: r.character_name, status: r.status, type: r.lora_type, why: w, rank: 0 });
        });
        d.posts.filter((p) => !p.variant_of && (aud(p.audience) === "all" || okAlt)).forEach((p) => {
          const w = why(p.title, false); if (w) out.push({ kind: "post", id: p.id, title: p.title, status: null, type: p.lora_type, why: w, rank: 1 });
        });
        return out.sort((a, b) => (a.rank - b.rank) || (a.why < b.why ? -1 : 1)).slice(0, 6);
      }
      const { data, error } = await sb.rpc("request_dupes", { p_type: type, p_name: name, p_source: source || "", p_password: altPassword || null });
      if (error) return [];
      return data || [];
    },
    // баннер: { on, image_url, link, alt } или null
    async banner() {
      let b = null;
      if (!live) b = demoDb().banner || null;
      else { const { data, error } = await sb.rpc("site_banner"); if (!error) b = data; }
      if (!b || !b.on || !b.image) return null;
      return { on: true, image_url: artUrl(b.image), link: b.link || "", alt: b.alt || "", image: b.image };
    },

    // условия и сроки у формы заявки: { notice, until, text }
    async orderInfo() {
      if (!live) return demoDb().order_info || null;
      const { data, error } = await sb.rpc("order_info");
      if (error) throw netErr(error);
      return data;
    },

    // altPassword: если передан, заявка отправляется как секретная (видна только закрытой версии); неверный пароль -> null
    async submit(type, character, source, requester, altPassword) {
      if (!TYPES.includes(type)) type = "character";
      const secret = !!altPassword;
      if (!live) {
        const d = demoDb();
        if (secret && altPassword !== (d.settings && d.settings.alt_password)) return null;
        const w = weekInfo();
        const used = d.requests.filter((r) => r.voter_id === voterId() && new Date(r.created_at) >= w.start).length;
        if (used >= demoLimit(d)) throw new Error(T("Лимит заявок на этой неделе исчерпан. Он сбросится: {when}.", { when: fmtWhen(w.reset) }));
        const code = rndCode();
        const now = new Date().toISOString();
        d.requests.push({
          id: uuid(), voter_id: voterId(), code, lora_type: type, character_name: character, source, requester,
          status: "requested", note: "", audience: secret ? "alt" : "all", created_at: now, updated_at: now
        });
        demoSave(d);
        return code;
      }
      const { data, error } = secret
        ? await sb.rpc("submit_request_alt", { p_password: altPassword, p_type: type, p_character: character, p_source: source, p_requester: requester, p_voter: voterId() })
        : await sb.rpc("submit_request", { p_type: type, p_character: character, p_source: source, p_requester: requester, p_voter: voterId() });
      if (error) {
        const wl = String(error.message || "").match(/weekly_limit\|(\S+)( net)?/);
        if (wl) throw new Error(T(wl[2] ? "Из твоей сети на этой неделе уже отправляли заявку, а лимит один на всех, кто в ней. Он сбросится: {when}." : "Лимит заявок на этой неделе исчерпан. Он сбросится: {when}.", { when: fmtWhen(wl[1]) }));
        if (/rate_limit/.test(error.message)) throw new Error(T("Слишком много заявок за последний час. Попробуй позже."));
        if (/locked/.test(error.message)) throw new Error(T("Слишком много неверных попыток. Подожди 10 минут."));
        throw error;
      }
      return data;
    },
    // сколько заявок осталось на этой неделе: { limit, used, reset }
    async quota() {
      const v = voterId();
      if (!live) {
        const d = demoDb(), w = weekInfo();
        const used = d.requests.filter((r) => r.voter_id === v && new Date(r.created_at) >= w.start).length;
        return { limit: demoLimit(d), used, reset: w.reset.toISOString() };
      }
      const { data, error } = await sb.rpc("request_quota", { p_voter: v });
      if (error) throw error;
      return data;
    },
    fmtWhen,
    async check(code) {
      if (!live) return demoDb().requests.find((r) => r.code === norm(code)) || null;
      const { data, error } = await sb.rpc("check_request", { p_code: code });
      if (error) throw error;
      return (data && data[0]) || null;
    },
    async cancel(code) {
      if (!live) {
        const d = demoDb();
        const r = d.requests.find((x) => x.code === norm(code));
        if (!r) return "not_found";
        if (r.status !== "requested") return "not_cancellable";
        r.status = "cancelled";
        r.updated_at = new Date().toISOString();
        demoSave(d);
        return "ok";
      }
      const { data, error } = await sb.rpc("cancel_request", { p_code: code });
      if (error) throw error;
      return data;
    },

    // уведомления заказчику в Telegram: [{ code, linked, url }], пусто, если бот не подключён
    async tgLinks(codes) {
      if (!live || !codes.length) return [];
      const { data, error } = await sb.rpc("tg_links", { p_codes: codes.slice(0, 50), p_lang: (window.LoraLang && window.LoraLang.lang) || "ru" });
      if (error) throw netErr(error);
      return data || [];
    },
    async tgUnlink(code) {
      const { error } = await sb.rpc("tg_unlink", { p_code: code });
      if (error) throw netErr(error);
    },

    // ---------- Вопрос-ответ ----------
    async qaThreads() {
      if (!live) {
        const d = demoDb();
        return d.qa.filter((p) => !p.thread_id && p.status === "approved" && p.audience !== "alt")
          .map((p) => ({ ...qaPublic(p), reply_count: d.qa.filter((r) => r.thread_id === p.id && r.status === "approved" && r.audience !== "alt").length }))
          .sort((a, b) => new Date(b.bumped_at) - new Date(a.bumped_at));
      }
      const { data, error } = await sb.from("qa_public").select("*").is("thread_id", null).order("bumped_at", { ascending: false }).limit(60);
      if (error) throw error;
      return (data || []).map(mapQa);
    },
    async qaThread(id) {
      if (!live) {
        const d = demoDb();
        const op = d.qa.find((p) => p.id === id && !p.thread_id && p.status === "approved" && p.audience !== "alt");
        if (!op) return null;
        const replies = d.qa.filter((r) => r.thread_id === id && r.status === "approved" && r.audience !== "alt").sort((a, b) => a.num - b.num).map(qaPublic);
        return { op: qaPublic(op), replies };
      }
      const [o, r] = await Promise.all([
        sb.from("qa_public").select("*").eq("id", id).is("thread_id", null).maybeSingle(),
        sb.from("qa_public").select("*").eq("thread_id", id).order("created_at", { ascending: true }).limit(400)
      ]);
      if (o.error) throw o.error;
      if (r.error) throw r.error;
      return o.data ? { op: mapQa(o.data), replies: (r.data || []).map(mapQa) } : null;
    },

    // ---------- переключатели функций ----------
    async flags() {
      const def = { variants: true, creator_tag: true, qa_rating: true, qa_pin: true };
      if (!live) return { ...def, ...(demoDb().flags || {}) };
      const { data, error } = await sb.rpc("site_flags");
      if (error) return def;
      return { ...def, ...data };
    },

    // ---------- Телефон: ответы на фразы ----------
    // { hit, reply }: hit = фраза из админки; если база ещё не обновлена, просто идём дальше, к проверке кода
    async phoneSay(text) {
      if (!live) return demoPhoneSay(text);
      const { data, error } = await sb.rpc("phone_say", { p_text: String(text || "").slice(0, 200) });
      if (error || !data) return { hit: false, reply: null };
      return { hit: !!data.hit, reply: data.reply || null };
    },

    // ---------- Личный вход ----------
    // верный код -> { css, html, js }, неверный -> null
    async ownEnter(code) {
      if (!live) { const w = window.OWN_DEMO; return w && code === w.code ? w : null; }
      const { data, error } = await sb.rpc("own_enter", { p_code: String(code || "").slice(0, 200) });
      if (error) throw error;
      return data || null;
    },

    // ---------- Полезные ссылки ----------
    async links() {
      if (!live) return demoDb().links.slice().sort((a, b) => (a.position - b.position) || byCreated(a, b)).map((l) => ({ ...l }));
      const { data, error } = await sb.from("links").select("*").order("position", { ascending: true }).order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []).map((l) => ({ ...l, image_url: l.image_path ? artUrl(l.image_path) : null }));
    },

    // темы для ссылок: у ссылки topic_id, null = без темы
    async linkTopics() {
      if (!live) return (demoDb().link_topics || []).slice().sort((a, b) => (a.position - b.position) || byCreated(b, a)).map((t) => ({ ...t, cover_url: t.cover_path || "" }));
      const { data, error } = await sb.from("link_topics").select("*").order("position", { ascending: true }).order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []).map((t) => ({ ...t, cover_url: artUrl(t.cover_path) }));
    },

    // ---------- Статьи ----------
    async articles() {
      if (!live) return demoDb().articles.filter((a) => a.status === "published").map((a) => resolveArt({ ...a, hearts: (demoDb().artHeartsBy[a.id] || []).length + (a.hearts || 0) })).sort((a, b) => new Date(b.published_at) - new Date(a.published_at));
      const { data, error } = await sb.from("articles_public").select("*").order("published_at", { ascending: false });
      if (error) throw error;
      return (data || []).map(resolveArt);
    },
    async myArticleHearts() {
      const v = voterId();
      if (!live) return Object.keys(demoDb().artHeartsBy).filter((id) => demoDb().artHeartsBy[id].includes(v));
      const { data, error } = await sb.rpc("my_article_hearts", { p_voter: v });
      if (error) throw error;
      return data || [];
    },
    async toggleArticleHeart(id) {
      const v = voterId();
      if (!live) {
        const d = demoDb(); const arr = (d.artHeartsBy[id] = d.artHeartsBy[id] || []);
        const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v);
        demoSave(d);
        const a = d.articles.find((x) => x.id === id);
        return { hearted: i < 0, hearts: arr.length + ((a && a.hearts) || 0) };
      }
      const { data, error } = await sb.rpc("toggle_article_heart", { p_article: id, p_voter: v });
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      return { hearted: !!r.hearted, hearts: r.hearts };
    },

    // ---------- Вопрос-ответ: сердечки ----------
    async qaMyHearts() {
      const v = voterId();
      if (!live) return Object.keys(demoDb().qaHeartsBy).filter((id) => demoDb().qaHeartsBy[id].includes(v));
      const { data, error } = await sb.rpc("my_qa_hearts", { p_voter: v });
      if (error) throw error;
      return data || [];
    },
    async toggleQaHeart(id, password) {
      const v = voterId();
      if (!live) {
        const d = demoDb(); const p = d.qa.find((x) => x.id === id);
        if (!p) throw new Error("not_found");
        if (p.audience === "alt" && password !== (d.settings && d.settings.alt_password)) throw new Error("not_allowed");
        const arr = (d.qaHeartsBy[id] = d.qaHeartsBy[id] || []);
        const i = arr.indexOf(v); if (i >= 0) { arr.splice(i, 1); p.hearts = Math.max(0, (p.hearts || 0) - 1); } else { arr.push(v); p.hearts = (p.hearts || 0) + 1; }
        demoSave(d);
        return { hearted: i < 0, hearts: p.hearts };
      }
      const { data, error } = await sb.rpc("toggle_qa_heart", { p_post: id, p_voter: v, p_password: password || null });
      if (error) throw error;
      const r = Array.isArray(data) ? data[0] : data;
      return { hearted: !!r.hearted, hearts: r.hearts };
    },
    // закрытая версия: все вопросы, включая секретные. Неверный пароль -> null
    async altQaThreads(password) {
      if (!live) {
        const d = demoDb();
        if (password !== (d.settings && d.settings.alt_password)) return null;
        return d.qa.filter((p) => !p.thread_id && p.status === "approved")
          .map((p) => ({ ...qaPublic(p), reply_count: d.qa.filter((r) => r.thread_id === p.id && r.status === "approved").length }))
          .sort((a, b) => new Date(b.bumped_at) - new Date(a.bumped_at));
      }
      const { data, error } = await sb.rpc("alt_qa_threads", { p_password: password });
      if (error) throw error;
      return data ? data.map(mapQa) : null;
    },
    async altQaThread(password, id) {
      if (!live) {
        const d = demoDb();
        if (password !== (d.settings && d.settings.alt_password)) return null;
        const op = d.qa.find((p) => p.id === id && !p.thread_id && p.status === "approved");
        return { op: op ? qaPublic(op) : null, replies: d.qa.filter((r) => r.thread_id === id && r.status === "approved").sort((a, b) => a.num - b.num).map(qaPublic) };
      }
      const { data, error } = await sb.rpc("alt_qa_thread", { p_password: password, p_id: id });
      if (error) throw error;
      if (!data) return null;
      return { op: data.op ? mapQa(data.op) : null, replies: (data.replies || []).map(mapQa) };
    },
    // thread = id вопроса или null для нового вопроса; secret + password = секретный вопрос; возвращает { num, pending }
    async qaPost({ thread, name, subject, body, file, secret, password }) {
      const v = voterId();
      if (!live) {
        const d = demoDb();
        const ban = d.qaBans.find((b) => b.kind === "voter" && b.value === v && (!b.until || new Date(b.until) > new Date()));
        if (ban) throw qaErr(new Error("banned|" + (ban.until || "forever") + "|" + (ban.reason || "")));
        name = String(name || "").trim(); subject = String(subject || "").trim(); body = String(body || "").trim();
        if (name.length > 40 || subject.length > 100 || body.length > 3000) throw qaErr(new Error("too_long"));
        if (!body && !file) throw qaErr(new Error("empty"));
        if (!thread && !subject) throw qaErr(new Error("need_subject"));
        if (name && BAD_WORDS_NAME.test(name)) throw qaErr(new Error("name_reserved"));
        const parent = thread ? d.qa.find((p) => p.id === thread && !p.thread_id && p.status === "approved") : null;
        if (thread && !parent) throw qaErr(new Error("thread_not_found"));
        const aud = parent ? (parent.audience === "alt" ? "alt" : "all") : (secret ? "alt" : "all");
        if (aud === "alt" && password !== (d.settings && d.settings.alt_password)) throw new Error(T("Не узнаю тебя. Войди заново, нажав на логотип."));
        const img = file ? await fileToDataUrl(await prepareImage(file, 900, 0.8)) : null;
        const num = (d.qaNum = (d.qaNum || 0) + 1);
        const id = uuid();
        const status = d.settings && d.settings.qa_premod ? "pending" : "approved";
        const now = new Date().toISOString();
        d.qa.push({ id, num, thread_id: thread || null, name: name || null, subject: thread ? null : subject, body, image_url: img,
          voter_id: v, ip_hash: "", poster_id: demoPid(v, thread || id), is_admin: false, status, audience: aud, bumped_at: now, created_at: now });
        if (thread && status === "approved") d.qa.find((p) => p.id === thread).bumped_at = now;
        demoSave(d);
        return { num, pending: status === "pending" };
      }
      let path = null;
      if (file) {
        const blob = await prepareImage(file, 1600, 0.85);
        path = uuid() + ".jpg";
        const up = await sb.storage.from("qa").upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) {
          if (/row-level security|policy|403|Unauthorized/i.test(up.error.message || "")) throw new Error(T("Сейчас загружают слишком много картинок. Попробуй позже."));
          throw up.error;
        }
      }
      const { data, error } = await sb.rpc("qa_post", { p_voter: v, p_thread: thread || null, p_name: name || null, p_subject: subject || null, p_body: body || "", p_image: path, p_secret: !!secret, p_password: password || null });
      if (error) {
        if (path) { try { await sb.storage.from("qa").remove([path]); } catch (e) {} }
        throw qaErr(error);
      }
      return data;
    },
    // бан и непрочитанные предупреждения этого устройства
    async qaStatus() {
      const v = voterId();
      if (!live) {
        const d = demoDb();
        const ban = d.qaBans.find((b) => b.kind === "voter" && b.value === v && (!b.until || new Date(b.until) > new Date()));
        return { banned: !!ban, until: ban ? (ban.until || "forever") : null, reason: ban ? ban.reason : null,
          warnings: d.qaWarn.filter((w) => w.voter_id === v && !w.seen_at).map((w) => ({ id: w.id, text: w.text, post_num: w.post_num, created_at: w.created_at })) };
      }
      const { data, error } = await sb.rpc("qa_status", { p_voter: v });
      if (error) throw error;
      return data;
    },
    async qaAck() {
      const v = voterId();
      if (!live) {
        const d = demoDb();
        d.qaWarn.forEach((w) => { if (w.voter_id === v && !w.seen_at) w.seen_at = new Date().toISOString(); });
        return demoSave(d);
      }
      const { error } = await sb.rpc("qa_ack", { p_voter: v });
      if (error) throw error;
    },
    qaVoter: voterId,

    // ---------- админка ----------
    admin: {
      articleUrl: artUrl,
      async session() {
        if (!live) return true;
        const { data } = await sb.auth.getSession();
        return !!data.session;
      },
      async login(email, password) {
        if (!live) return;
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error("Не удалось войти: проверь почту и пароль");
      },
      async logout() { if (live) await sb.auth.signOut(); },

      // заявки
      async list() {
        if (!live) return demoDb().requests.slice().sort(byCreated);
        const { data, error } = await sb.from("requests").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return data;
      },
      async update(id, patch) {
        if (!live) {
          const d = demoDb();
          const r = d.requests.find((x) => x.id === id);
          Object.assign(r, patch, { updated_at: new Date().toISOString() });
          return demoSave(d);
        }
        const { error } = await sb.from("requests").update(patch).eq("id", id);
        if (error) throw error;
      },
      async remove(id) {
        if (!live) {
          const d = demoDb();
          d.requests = d.requests.filter((x) => x.id !== id);
          return demoSave(d);
        }
        const { error } = await sb.from("requests").delete().eq("id", id);
        if (error) throw error;
      },
      async add({ lora_type, character_name, source, status, note, audience }) {
        const row = { code: rndCode(), lora_type, character_name, source: source || null, status, note: note || null, audience: aud(audience) };
        if (!live) {
          const d = demoDb();
          const now = new Date().toISOString();
          d.requests.push({ id: uuid(), requester: "", created_at: now, updated_at: now, ...row });
          return demoSave(d);
        }
        const { error } = await sb.from("requests").insert(row);
        if (error) throw error;
      },

      // все посты, включая закрытые (для админки)
      async posts() {
        if (!live) {
          const d = demoDb();
          const posts = d.posts.map((p) => ({ ...p, hearts: (d.hearts[p.id] || []).length }));
          return assemble(posts, d.post_images).sort(byCreated);
        }
        const [p, i, h] = await Promise.all([
          sb.from("posts").select("*").order("created_at", { ascending: false }),
          sb.from("post_images").select("*").order("position", { ascending: true }),
          sb.rpc("admin_hearts")
        ]);
        if (p.error) throw p.error;
        if (i.error) throw i.error;
        const cnt = {};
        ((h.data) || []).forEach((r) => { cnt[r.post_id] = r.cnt; });
        return assemble(p.data.map((x) => ({ ...x, hearts: cnt[x.id] || 0 })), i.data);
      },
      async postCreate(post, items) {
        // post: {title, lora_type, description, civitai_url, audience, alt_note}; items: [{file, caption, audience}]
        const row = {
          title: post.title, lora_type: post.lora_type, audience: aud(post.audience),
          description: post.description || null, alt_note: post.alt_note || null, civitai_url: post.civitai_url || null,
          kind: post.kind === "mix" ? "mix" : "lora",
          tags: cleanRows(post.tags), alt_tags: cleanRows(post.alt_tags), labels: cleanLabels(post.labels),
          pinned: !!post.pinned, draft: !!post.draft, publish_at: post.publish_at || null
        };
        if (post.link_image) row.link_image = post.link_image;
        if (post.variant_of) row.variant_of = post.variant_of;
        if (!live) {
          const d = demoDb();
          const id = uuid();
          const me = demoMe();
          if (me.role === "mod" && row.kind === "mix") throw new Error("Миксы может создавать только админ.");
          if (row.variant_of && d.posts.some((x) => x.variant_of === row.variant_of && x.created_by === me.user_id)) throw new Error("У тебя уже есть вариант этого поста.");
          d.posts.push({ id, created_at: new Date().toISOString(), ...row, created_by: me.user_id, author_name: me.name, author_role: me.role, author_tag: me.role === "mod" ? (me.tag || "Создано: " + me.name) : null });
          for (let i = 0; i < items.length; i++) {
            d.post_images.push({ id: uuid(), post_id: id, image_url: await fileToDataUrl(items[i].file), caption: items[i].caption || null, position: i, audience: aud(items[i].audience) });
          }
          return demoSave(d);
        }
        const ins = await sb.from("posts").insert(row).select("id").single();
        if (ins.error) throw ins.error;
        const id = ins.data.id;
        const uploaded = [];
        try {
          for (let i = 0; i < items.length; i++) {
            const url = await uploadFile(items[i].file);
            uploaded.push(url);
            const r = await sb.from("post_images").insert({ post_id: id, image_url: url, caption: items[i].caption || null, position: i, audience: aud(items[i].audience) });
            if (r.error) throw r.error;
          }
        } catch (err) {
          await sb.from("posts").delete().eq("id", id);
          for (const u of uploaded) { try { await removeStored(u); } catch (e) {} }
          throw err;
        }
      },
      async postUpdate(id, patch) {
        if (!live) {
          const d = demoDb();
          const tp = d.posts.find((p) => p.id === id), me = demoMe();
          if (me.role === "mod" && tp.created_by !== me.user_id) throw new Error("Можно менять только свои посты.");
          if ("tags" in patch) patch = { ...patch, tags: cleanRows(patch.tags) };
          if ("alt_tags" in patch) patch = { ...patch, alt_tags: cleanRows(patch.alt_tags) };
          if ("labels" in patch) patch = { ...patch, labels: cleanLabels(patch.labels) };
          Object.assign(tp, patch);
          return demoSave(d);
        }
        if ("tags" in patch) patch = { ...patch, tags: cleanRows(patch.tags) };
        if ("alt_tags" in patch) patch = { ...patch, alt_tags: cleanRows(patch.alt_tags) };
        if ("labels" in patch) patch = { ...patch, labels: cleanLabels(patch.labels) };
        const { error } = await sb.from("posts").update(patch).eq("id", id);
        if (error) throw error;
      },
      async postDelete(post) {
        if (!live) {
          const d = demoDb(), me = demoMe();
          const tp = d.posts.find((p) => p.id === post.id);
          if (me.role === "mod" && tp && tp.created_by !== me.user_id) throw new Error("Можно удалять только свои посты.");
          d.posts = d.posts.filter((p) => p.id !== post.id && p.variant_of !== post.id);
          d.post_images = d.post_images.filter((i) => i.post_id !== post.id);
          delete d.hearts[post.id];
          return demoSave(d);
        }
        const { error } = await sb.from("posts").delete().eq("id", post.id);
        if (error) throw error;
        for (const u of [...(post.images || []).map((im) => im.image_url), post.link_image]) if (u) { try { await removeStored(u); } catch (e) {} }
      },
      async imageAdd(postId, file, caption, position, audience) {
        if (!live) {
          const d = demoDb();
          const row = { id: uuid(), post_id: postId, image_url: await fileToDataUrl(file), caption: caption || null, position, audience: aud(audience) };
          d.post_images.push(row);
          demoSave(d);
          return { ...row };
        }
        const url = await uploadFile(file);
        const { data, error } = await sb.from("post_images").insert({ post_id: postId, image_url: url, caption: caption || null, position, audience: aud(audience) }).select("*").single();
        if (error) { try { await removeStored(url); } catch (e) {} throw error; }
        return data;
      },
      async imageUpdate(id, patch) {
        // patch: {caption, audience, position}; меняются только переданные поля
        const row = {};
        if ("caption" in patch) row.caption = patch.caption || null;
        if ("audience" in patch) row.audience = aud(patch.audience);
        if ("position" in patch) row.position = patch.position;
        if (!live) {
          const d = demoDb();
          Object.assign(d.post_images.find((i) => i.id === id), row);
          return demoSave(d);
        }
        const { error } = await sb.from("post_images").update(row).eq("id", id);
        if (error) throw error;
      },
      async imageRemove(img) {
        if (!live) {
          const d = demoDb();
          d.post_images = d.post_images.filter((i) => i.id !== img.id);
          return demoSave(d);
        }
        const { error } = await sb.from("post_images").delete().eq("id", img.id);
        if (error) throw error;
        try { await removeStored(img.image_url); } catch (e) {}
      },

      // галерея LoRA: модерация и загрузка
      async galleryList() {
        if (!live) {
          const d = demoDb();
          return d.gallery.map((g) => ({ ...g, hearts: (d.ghearts[g.id] || []).length })).sort(newest);
        }
        const [g, h] = await Promise.all([
          sb.from("gallery_images").select("*").order("created_at", { ascending: false }),
          sb.rpc("admin_gallery_hearts")
        ]);
        if (g.error) throw g.error;
        const cnt = {};
        ((h.data) || []).forEach((r) => { cnt[r.image_id] = r.cnt; });
        return g.data.map((x) => mapGal({ ...x, hearts: cnt[x.id] || 0 }));
      },
      async galleryApprove(id) {
        if (!live) {
          const d = demoDb();
          d.gallery.find((g) => g.id === id).status = "approved";
          return demoSave(d);
        }
        const { error } = await sb.from("gallery_images").update({ status: "approved" }).eq("id", id);
        if (error) throw error;
      },
      async galleryUpdate(id, caption) {
        if (!live) {
          const d = demoDb();
          d.gallery.find((g) => g.id === id).caption = caption || null;
          return demoSave(d);
        }
        const { error } = await sb.from("gallery_images").update({ caption: caption || null }).eq("id", id);
        if (error) throw error;
      },
      async galleryDelete(img) {
        if (!live) {
          const d = demoDb();
          d.gallery = d.gallery.filter((g) => g.id !== img.id);
          delete d.ghearts[img.id];
          return demoSave(d);
        }
        const { error } = await sb.from("gallery_images").delete().eq("id", img.id);
        if (error) throw error;
        if (img.image_path) { try { await sb.storage.from("gallery").remove([img.image_path]); } catch (e) {} }
      },
      async galleryAdd(postId, file, caption) {
        // админ загружает сразу в одобренные
        if (!live) {
          const d = demoDb();
          const blob = await prepareImage(file, 1000, 0.85);
          d.gallery.push({ id: uuid(), post_id: postId, image_url: await fileToDataUrl(blob), caption: caption || null, uploader: null, status: "approved", created_at: new Date().toISOString() });
          return demoSave(d);
        }
        const blob = await prepareImage(file, 2000, 0.9);
        const path = uuid() + ".jpg";
        const up = await sb.storage.from("gallery").upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        const { error } = await sb.from("gallery_images").insert({ post_id: postId, image_path: path, caption: caption || null, status: "approved" });
        if (error) { try { await sb.storage.from("gallery").remove([path]); } catch (e) {} throw error; }
      },

      // ---------- роли ----------
      async me() {
        if (!live) { const m = demoMe(); return { id: m.user_id, role: m.role, name: m.name, tag: m.tag || null }; }
        const { data, error } = await sb.rpc("staff_me");
        if (error) throw error;
        return data;   // null = не персонал
      },
      async staffList() {
        if (!live) return (demoDb().staff || []).map((x) => ({ ...x }));
        const { data, error } = await sb.rpc("staff_list");
        if (error) throw error;
        return data || [];
      },
      async staffAdd(email, name, tag) {
        if (!live) {
          const d = demoDb();
          d.staff = (d.staff || []).filter((x) => x.role === "admin" || x.email !== String(email).toLowerCase());
          d.staff.push({ user_id: "demo-" + uuid().slice(0, 8), role: "mod", name, email: String(email).toLowerCase(), tag: tag || null });
          return demoSave(d);
        }
        const { error } = await sb.rpc("staff_add", { p_email: email, p_name: name, p_tag: tag || null });
        if (error) {
          if (/user_not_found/.test(error.message)) throw new Error("Пользователь с такой почтой не найден: сначала создай его в Supabase (Authentication → Users).");
          throw error;
        }
      },
      async staffRemove(id) {
        if (!live) { const d = demoDb(); d.staff = d.staff.filter((x) => x.user_id !== id || x.role === "admin"); return demoSave(d); }
        const { error } = await sb.rpc("staff_remove", { p_user: id });
        if (error) throw error;
      },
      async bannerGet() {
        if (!live) return demoDb().banner || { on: false, image: "", link: "", alt: "" };
        const { data } = await sb.rpc("site_banner");
        return data || { on: false, image: "", link: "", alt: "" };
      },
      async bannerSet(b) {
        const v = { on: !!b.on, image: b.image || "", link: b.link || "", alt: b.alt || "" };
        if (!live) { const d = demoDb(); d.banner = v; return demoSave(d); }
        const { error } = await sb.rpc("banner_set", { p_banner: v });
        if (error) throw error;
      },
      async flagSet(key, on) {
        if (!live) { const d = demoDb(); d.flags = { ...(d.flags || {}), [key]: !!on }; return demoSave(d); }
        const { error } = await sb.rpc("flag_set", { p_key: key, p_on: !!on });
        if (error) throw error;
      },
      async qaPin(id, on) {
        if (!live) { const d = demoDb(); d.qa.find((x) => x.id === id).pinned = !!on; return demoSave(d); }
        const { error } = await sb.from("qa_posts").update({ pinned: !!on }).eq("id", id);
        if (error) throw error;
      },

      // ---------- Шаблоны постов ----------
      async stats(days) {
        days = Math.min(Math.max(+days || 30, 1), 180);
        if (!live) {
          const d = demoDb(), since = Date.now() - days * 864e5;
          const ev = (d.events || []).filter((e) => new Date(e.at).getTime() >= since);
          const top = (kind, byPost) => {
            const m = {}; ev.filter((e) => e.kind === kind).forEach((e) => { m[e.ref] = (m[e.ref] || 0) + 1; });
            return Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 15).map(([ref, n]) => byPost ? { id: ref, title: ((d.posts.find((p) => p.id.toLowerCase() === ref) || {}).title) || "(удалён)", n } : { q: ref, n });
          };
          return {
            days,
            totals: { open: ev.filter((e) => e.kind === "open").length, search: ev.filter((e) => e.kind === "search").length, copy: ev.filter((e) => e.kind === "copy").length },
            open: top("open", true), copy: top("copy", true), search: top("search", false),
            requests: Object.entries(d.rvotes || {}).map(([id, v]) => ({ id, name: (d.requests.find((r) => r.id === id) || {}).character_name || "?", n: v.length })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n).slice(0, 15)
          };
        }
        const { data, error } = await sb.rpc("admin_stats", { p_days: days });
        if (error) throw error;
        return data;
      },
      async templateList() {
        if (!live) { const d = demoDb(); d.templates = d.templates || []; const me = demoMe(); return d.templates.map((t) => ({ ...t, mine: me.role === "admin" || t.created_by === me.user_id })).sort((a, b) => a.name.localeCompare(b.name)); }
        const { data, error } = await sb.from("post_templates").select("*").order("name", { ascending: true });
        if (error) throw error;
        const { data: u } = await sb.auth.getUser();
        const uid = u && u.user && u.user.id;
        return (data || []).map((t) => ({ ...t, mine: t.created_by === uid || undefined }));
      },
      async templateSave(t) {
        const data = {
          description: String(t.data.description || "").slice(0, 3000), alt_note: String(t.data.alt_note || "").slice(0, 3000),
          rows: cleanRows(t.data.rows), alt_rows: cleanRows(t.data.alt_rows),
          labels: cleanLabels(t.data.labels),
          images: (Array.isArray(t.data.images) ? t.data.images : []).slice(0, 30).map((i) => ({ caption: String((i && i.caption) || "").slice(0, 1000), audience: i && i.audience === "alt" ? "alt" : "all" })).filter((i) => i.caption.trim() || i.audience === "alt")
        };
        const row = { name: String(t.name || "").trim().slice(0, 60), kind: t.kind === "mix" ? "mix" : "lora", data, updated_at: new Date().toISOString() };
        if (!row.name) throw new Error("Нужно название шаблона.");
        if (!live) {
          const d = demoDb(); d.templates = d.templates || []; const me = demoMe();
          if (me.role === "mod" && row.kind === "mix") throw new Error("Шаблоны миксов может создавать только админ.");
          if (t.id) { const x = d.templates.find((y) => y.id === t.id); if (me.role === "mod" && x.created_by !== me.user_id) throw new Error("Можно менять только свои шаблоны."); Object.assign(x, row); demoSave(d); return x.id; }
          const id = uuid(); d.templates.push({ id, created_by: me.user_id, created_at: new Date().toISOString(), ...row }); demoSave(d); return id;
        }
        if (t.id) { const { error } = await sb.from("post_templates").update(row).eq("id", t.id); if (error) throw error; return t.id; }
        const { data: ins, error } = await sb.from("post_templates").insert(row).select("id").single();
        if (error) throw error;
        return ins.id;
      },
      async templateDelete(id) {
        if (!live) { const d = demoDb(); const me = demoMe(); const x = (d.templates || []).find((y) => y.id === id); if (x && me.role === "mod" && x.created_by !== me.user_id) throw new Error("Можно удалять только свои шаблоны."); d.templates = (d.templates || []).filter((y) => y.id !== id); return demoSave(d); }
        const { error } = await sb.from("post_templates").delete().eq("id", id);
        if (error) throw error;
      },

      // ---------- Телефон: ответы на фразы ----------
      async phoneList() {
        if (!live) return demoPhone(demoDb()).slice().sort((x, y) => x.position - y.position);
        const { data, error } = await sb.from("phone_lines").select("*").order("position", { ascending: true }).order("created_at", { ascending: true });
        if (error) throw error;
        return data || [];
      },
      async phoneSave(l) {
        const row = { phrases: l.phrases, replies: l.replies, match: l.match === "contains" ? "contains" : "exact", enabled: !!l.enabled, position: l.position || 0 };
        if (!live) {
          const d = demoDb(); d.phone = demoPhone(d);
          if (l.id) Object.assign(d.phone.find((x) => x.id === l.id), row); else d.phone.push({ id: uuid(), ...row });
          return demoSave(d);
        }
        const { error } = await (l.id ? sb.from("phone_lines").update(row).eq("id", l.id) : sb.from("phone_lines").insert(row));
        if (error) throw error;
      },
      async phoneDelete(id) {
        if (!live) { const d = demoDb(); d.phone = demoPhone(d).filter((x) => x.id !== id); return demoSave(d); }
        const { error } = await sb.from("phone_lines").delete().eq("id", id);
        if (error) throw error;
      },

      // ---------- Полезные ссылки ----------
      async linkSave(l) {
        const row = { title: l.title, body: l.body || null, author_name: l.author_name || null, author_url: l.author_url || null, site_url: l.site_url || null, topic_id: l.topic_id || null, position: l.position || 0 };
        if (!live) {
          const d = demoDb();
          if (l.id) Object.assign(d.links.find((x) => x.id === l.id), row);
          else d.links.push({ id: uuid(), image_url: null, created_at: new Date().toISOString(), ...row });
          return demoSave(d);
        }
        const q = l.id ? sb.from("links").update(row).eq("id", l.id) : sb.from("links").insert(row);
        const { error } = await q;
        if (error) throw error;
      },
      async linkDelete(id) {
        if (!live) { const d = demoDb(); d.links = d.links.filter((x) => x.id !== id); return demoSave(d); }
        const { error } = await sb.from("links").delete().eq("id", id);
        if (error) throw error;
      },

      async linkTopicSave(t) {
        const row = { title: t.title, body: t.body || null, cover_path: t.cover_path || null, position: t.position || 0 };
        if (!live) {
          const d = demoDb(), list = (d.link_topics = d.link_topics || []);
          if (t.id) Object.assign(list.find((x) => x.id === t.id), row);
          else list.push({ id: uuid(), created_at: new Date().toISOString(), ...row });
          return demoSave(d);
        }
        const { error } = await (t.id ? sb.from("link_topics").update(row).eq("id", t.id) : sb.from("link_topics").insert(row));
        if (error) throw error;
      },
      // обложка темы: на сайте она маленькая, поэтому хватает 900 px; возвращает путь (в демо-режиме: сама картинка)
      async linkCoverUpload(file) {
        const blob = await prepareImage(file, live ? 900 : 500, 0.86);
        if (!live) return fileToDataUrl(blob);
        const path = "topic-" + uuid() + ".jpg";
        const up = await sb.storage.from("articles").upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        return path;
      },
      async linkCoverRemove(path) { if (live && /^topic-/.test(path || "")) await sb.storage.from("articles").remove([path]); },
      // ссылки удалённой темы остаются без темы (в базе это делает on delete set null)
      async linkTopicDelete(id) {
        if (!live) {
          const d = demoDb(); d.link_topics = (d.link_topics || []).filter((x) => x.id !== id);
          d.links.forEach((l) => { if (l.topic_id === id) l.topic_id = null; });
          return demoSave(d);
        }
        const { error } = await sb.from("link_topics").delete().eq("id", id);
        if (error) throw error;
      },

      // ---------- Статьи (черновики и опубликованные; всё хранится одним JSON) ----------
      async articleList() {
        if (!live) return demoDb().articles.map(resolveArt).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const { data, error } = await sb.from("articles").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return (data || []).map(resolveArt);
      },
      // загрузить картинку статьи; возвращает путь (в демо-режиме: сама картинка)
      async articleImage(file) {
        if (!live) return fileToDataUrl(await prepareImage(file, 1400, 0.85));
        const blob = await prepareImage(file, 1800, 0.88);
        const path = uuid() + ".jpg";
        const up = await sb.storage.from("articles").upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        return path;
      },
      // a: {id?, title, description, cover (путь), tags[], content{tabs}, status}
      async articleSave(a) {
        const row = { title: a.title, description: a.description || null, tags: a.tags || [], content: a.content || { tabs: [] }, status: a.status === "published" ? "published" : "draft" };
        if (!live) {
          const d = demoDb();
          const cur = a.id ? d.articles.find((x) => x.id === a.id) : null;
          const now = new Date().toISOString();
          const rec = { ...(cur || { id: uuid(), created_at: now, hearts: 0 }), ...row, cover: a.cover || "",
            published_at: row.status === "published" ? ((cur && cur.published_at) || now) : (cur ? cur.published_at : null) };
          if (cur) Object.assign(cur, rec); else d.articles.push(rec);
          demoSave(d);
          return rec.id;
        }
        row.cover_path = a.cover || null;
        if (row.status === "published") row.published_at = a.published_at || new Date().toISOString();
        if (a.id) {
          const { error } = await sb.from("articles").update(row).eq("id", a.id);
          if (error) throw error;
          return a.id;
        }
        const { data, error } = await sb.from("articles").insert(row).select("id").single();
        if (error) throw error;
        return data.id;
      },
      async articleDelete(a) {
        if (!live) { const d = demoDb(); d.articles = d.articles.filter((x) => x.id !== a.id); return demoSave(d); }
        const { error } = await sb.from("articles").delete().eq("id", a.id);
        if (error) throw error;
      },

      // ---------- Вопрос-ответ: модерация ----------
      async qaList() {
        if (!live) return demoDb().qa.slice().sort((a, b) => b.num - a.num);
        const { data, error } = await sb.from("qa_posts").select("*").order("num", { ascending: false }).limit(400);
        if (error) throw error;
        return (data || []).map(mapQa);
      },
      async qaApprove(id) {
        if (!live) { const d = demoDb(); const p = d.qa.find((x) => x.id === id); p.status = "approved"; return demoSave(d); }
        const { error } = await sb.from("qa_posts").update({ status: "approved" }).eq("id", id);
        if (error) throw error;
      },
      // удалить сообщение (если это вопрос, уходят и все ответы)
      async qaDelete(post) {
        if (!live) {
          const d = demoDb();
          d.qa = d.qa.filter((x) => x.id !== post.id && x.thread_id !== post.id);
          return demoSave(d);
        }
        const paths = post.image_path ? [post.image_path] : [];
        if (!post.thread_id) {
          const r = await sb.from("qa_posts").select("image_path").eq("thread_id", post.id);
          (r.data || []).forEach((x) => x.image_path && paths.push(x.image_path));
        }
        const { error } = await sb.from("qa_posts").delete().eq("id", post.id);
        if (error) throw error;
        if (paths.length) { try { await sb.storage.from("qa").remove(paths); } catch (e) {} }
      },
      // удалить все сообщения одного анонимного ID
      async qaDeleteByVoter(voterIdValue) {
        if (!live) {
          const d = demoDb();
          const ids = d.qa.filter((x) => x.voter_id === voterIdValue).map((x) => x.id);
          d.qa = d.qa.filter((x) => !ids.includes(x.id) && !ids.includes(x.thread_id));
          return demoSave(d);
        }
        const r = await sb.from("qa_posts").select("image_path").eq("voter_id", voterIdValue);
        const paths = (r.data || []).map((x) => x.image_path).filter(Boolean);
        const { error } = await sb.from("qa_posts").delete().eq("voter_id", voterIdValue);
        if (error) throw error;
        if (paths.length) { try { await sb.storage.from("qa").remove(paths); } catch (e) {} }
      },
      // ответ от автора (с плашкой «Автор»)
      async qaReply(threadId, body, file) {
        body = String(body || "").trim();
        if (!body && !file) throw new Error("Напиши ответ или добавь картинку");
        if (!live) {
          const d = demoDb();
          const num = (d.qaNum = (d.qaNum || 0) + 1);
          const now = new Date().toISOString();
          d.qa.push({ id: uuid(), num, thread_id: threadId, staff_role: demoMe().role, hearts: 0, pinned: false, audience: (d.qa.find((x) => x.id === threadId) || {}).audience === "alt" ? "alt" : "all", name: demoMe().name, subject: null, body,
            image_url: file ? await fileToDataUrl(await prepareImage(file, 1000, 0.85)) : null,
            voter_id: "admin", ip_hash: "", poster_id: "admin", is_admin: true, status: "approved", bumped_at: now, created_at: now });
          d.qa.find((x) => x.id === threadId).bumped_at = now;
          return demoSave(d);
        }
        let path = null;
        if (file) {
          const blob = await prepareImage(file, 2000, 0.9);
          path = uuid() + ".jpg";
          const up = await sb.storage.from("qa").upload(path, blob, { contentType: "image/jpeg" });
          if (up.error) throw up.error;
        }
        const par = await sb.from("qa_posts").select("audience").eq("id", threadId).maybeSingle();
        const meRes = await sb.rpc("staff_me");
        const { error } = await sb.from("qa_posts").insert({ thread_id: threadId, name: (meRes.data && meRes.data.name) || C.AUTHOR || "Автор", body, image_path: path,
          voter_id: "admin", is_admin: true, status: "approved", audience: par.data && par.data.audience === "alt" ? "alt" : "all" });
        if (error) { if (path) { try { await sb.storage.from("qa").remove([path]); } catch (e) {} } throw error; }
      },
      async qaWarn(voter, text, postNum) {
        text = String(text || "").trim();
        if (!text) throw new Error("Напиши текст предупреждения");
        if (!live) {
          const d = demoDb();
          d.qaWarn.push({ id: Date.now(), voter_id: voter, text, post_num: postNum || null, created_at: new Date().toISOString(), seen_at: null });
          return demoSave(d);
        }
        const { error } = await sb.from("qa_warnings").insert({ voter_id: voter, text: text.slice(0, 500), post_num: postNum || null });
        if (error) throw error;
      },
      // бан по ID устройства (и по адресу, если указан ipHash); days = 0 -> навсегда
      async qaBan({ voter, ipHash, reason, days, byIp }) {
        const until = days > 0 ? new Date(Date.now() + days * 864e5).toISOString() : null;
        const rows = [{ kind: "voter", value: voter, reason: reason || null, until }];
        if (byIp && ipHash) rows.push({ kind: "ip", value: ipHash, reason: reason || null, until });
        if (!live) {
          const d = demoDb();
          rows.forEach((r) => {
            d.qaBans = d.qaBans.filter((b) => !(b.kind === r.kind && b.value === r.value));
            d.qaBans.push({ id: Date.now() + Math.random(), ...r, created_at: new Date().toISOString() });
          });
          return demoSave(d);
        }
        const { error } = await sb.from("qa_bans").upsert(rows, { onConflict: "kind,value" });
        if (error) throw error;
      },
      async qaBans() {
        if (!live) return demoDb().qaBans.slice().sort(byCreated);
        const { data, error } = await sb.from("qa_bans").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return data || [];
      },
      async qaUnban(id) {
        if (!live) { const d = demoDb(); d.qaBans = d.qaBans.filter((b) => b.id !== id); return demoSave(d); }
        const { error } = await sb.from("qa_bans").delete().eq("id", id);
        if (error) throw error;
      },
      // настройки: "request_weekly_limit" (число), "qa_premod" ("0"/"1")
      async settingGet(key) {
        if (!live) {
          const d = demoDb();
          if (key === "phone_unknown") return (d.settings && d.settings.phone_unknown) || "";
          return key === "qa_premod" ? (d.settings && d.settings.qa_premod ? "1" : "0") : String(demoLimit(d));
        }
        const { data, error } = await sb.rpc("admin_setting_get", { p_key: key });
        if (error) throw error;
        return data;
      },
      async settingSet(key, value) {
        if (!live) {
          const d = demoDb(); d.settings = d.settings || {};
          if (key === "phone_unknown") d.settings.phone_unknown = String(value || "");
          else if (key === "qa_premod") d.settings.qa_premod = value === "1";
          else d.settings.request_limit = parseInt(value, 10);
          return demoSave(d);
        }
        const { error } = await sb.rpc("admin_setting_set", { p_key: key, p_value: String(value) });
        if (error) throw error;
      },

      // личный код автора
      async ownCodeSet() {
        if (!live) return false;
        const { data, error } = await sb.rpc("own_code_is_set");
        if (error) throw error;
        return !!data;
      },
      async setOwnCode(code) {
        if (String(code || "").length < 8) throw new Error("Код должен быть не короче 8 символов");
        if (!live) throw new Error("В демо-режиме личный код не сохраняется");
        const { error } = await sb.rpc("own_code_set", { p_code: code });
        if (error) throw /same_as_alt/.test(error.message) ? new Error("Этот код уже занят паролем закрытой версии, придумай другой") : error;
      },

      async orderInfoSet(p) {
        if (!live) { const d = demoDb(); d.order_info = p; return demoSave(d); }
        const { error } = await sb.rpc("order_info_set", { p });
        if (error) throw netErr(error);
      },
      // картинка для ссылки на пост: загрузить новую, убрать старую
      linkImageUpload: (file) => uploadFile(file),
      linkImageRemove: (url) => removeStored(url),

      // резервная копия
      async backupExport() {
        if (!live) return { format: 1, made_at: new Date().toISOString(), tables: demoDb(), files: [] };
        const { data, error } = await sb.rpc("backup_export");
        if (error) throw netErr(error);
        return data;
      },
      async backupLast(mark) {
        if (!live) return null;
        const { data, error } = await sb.rpc("backup_last", { p_mark: !!mark });
        if (error) throw netErr(error);
        return data;
      },
      async backupFile(f) {
        const url = sb.storage.from(f.bucket).getPublicUrl(f.name).data.publicUrl;
        for (let i = 0; ; i++) {
          try { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); return new Uint8Array(await r.arrayBuffer()); }
          catch (e) { if (i >= 2) throw e; await new Promise((ok) => setTimeout(ok, 800 * (i + 1))); }
        }
      },

      // уведомления в Telegram
      async tgStatus() {
        if (!live) return { token: false };
        const { data, error } = await sb.rpc("tg_status");
        if (error) throw netErr(error);
        return data;
      },
      async tgOff() {
        const { error } = await sb.rpc("tg_off");
        if (error) throw netErr(error);
      },
      // шаг выполняет база: начинаем и ждём ответа Telegram
      async tgStep(step, token) {
        if (!live) throw new Error("В демо-режиме Telegram не подключается");
        const { data: id, error } = await sb.rpc("tg_begin", { p_step: step, p_token: token || null });
        if (error) throw /bad_token/.test(error.message) ? new Error("Это не похоже на ключ бота. Он выглядит так: 123456789:AAE…") : netErr(error);
        for (let i = 0; i < 20; i++) {
          await new Promise((ok) => setTimeout(ok, 800));
          const { data, error: e2 } = await sb.rpc("tg_result", { p_id: id });
          if (e2) throw netErr(e2);
          if (data.wait) continue;
          if (data.ok) return true;
          throw new Error({ token: "Telegram не узнал ключ. Скопируй его у BotFather ещё раз.", blocked: "Бот заблокирован в твоём Telegram. Разблокируй его и попробуй снова.",
            not_found: "Бот пока не видит твоего сообщения. Открой его по кнопке выше, нажми «Запустить» и вернись сюда.", busy: "Этот бот уже используется в другой программе. Создай для сайта отдельного." }[data.why] || "Telegram не ответил. Попробуй ещё раз.");
        }
        throw new Error("Telegram долго не отвечает. Попробуй ещё раз.");
      },

      // пароль закрытой версии
      async altPasswordSet() {
        if (!live) { const d = demoDb(); return !!(d.settings && d.settings.alt_password); }
        const { data, error } = await sb.rpc("alt_password_is_set");
        if (error) throw error;
        return !!data;
      },
      async setAltPassword(pw) {
        if (String(pw || "").length < 6) throw new Error("Пароль должен быть не короче 6 символов");
        if (!live) {
          const d = demoDb();
          d.settings = d.settings || {};
          d.settings.alt_password = pw;
          return demoSave(d);
        }
        const { error } = await sb.rpc("set_alt_password", { p_password: pw });
        if (error) throw error;
      }
    }
  };


  // ---------- Форматирование текста (безопасное: сначала экранируем, потом размечаем) ----------
  // **жирный**  *курсив*  __подчёркнутый__  ~~зачёркнутый~~  `моно`  ```блок кода```  > цитата  ||спойлер||  [текст](https://ссылка)
  const Fmt = (function () {
    const E = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    function inline(t, opts) {
      const stash = [];
      t = t.replace(/`([^`\n]+)`/g, (m, c) => { stash.push("<code>" + c + "</code>"); return "\u0001" + (stash.length - 1) + "\u0001"; });
      t = t.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, a, u) => { stash.push('<a href="' + u + '" target="_blank" rel="noopener noreferrer nofollow">' + a + "</a>"); return "\u0001" + (stash.length - 1) + "\u0001"; });
      if (opts && opts.refs) t = t.replace(/&gt;&gt;(\d+)/g, '<a href="#" class="qref" data-ref="$1">&gt;&gt;$1</a>');
      t = t.replace(/\|\|(.+?)\|\|/g, '<span class="sp" title="' + T("нажми, чтобы показать") + '">$1</span>');
      t = t.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
      t = t.replace(/__(.+?)__/g, "<u>$1</u>");
      t = t.replace(/~~(.+?)~~/g, "<s>$1</s>");
      t = t.replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?![*\w])/g, "$1<i>$2</i>");
      return t.replace(/\u0001(\d+)\u0001/g, (m, i) => stash[+i]);
    }
    // для длинных текстов: абзацы, цитаты, блоки кода
    function block(text, opts) {
      const lines = E(text).replace(/\r/g, "").split("\n");
      const out = [];
      let i = 0;
      while (i < lines.length) {
        const ln = lines[i];
        if (/^```/.test(ln)) {
          const buf = []; i++;
          while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
          i++;
          out.push("<pre><code>" + buf.join("\n") + "</code></pre>");
        } else if (/^&gt;(?!&gt;)/.test(ln)) {
          const buf = [];
          while (i < lines.length && /^&gt;(?!&gt;)/.test(lines[i])) buf.push(inline(lines[i++].replace(/^&gt;\s?/, ""), opts));
          out.push('<blockquote class="fq">' + buf.join("<br>") + "</blockquote>");
        } else {
          const buf = [];
          while (i < lines.length && !/^```/.test(lines[i]) && !/^&gt;(?!&gt;)/.test(lines[i])) buf.push(inline(lines[i++], opts));
          out.push("<div>" + buf.join("<br>") + "</div>");
        }
      }
      return out.join("");
    }
    // для коротких подписей и заметок (одна строка, без цитат)
    const line = (text) => inline(E(text), null).replace(/\n/g, "<br>");

    // панель кнопок над полем ввода
    function wrap(ta, open, close) {
      const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e);
      ta.value = v.slice(0, s) + open + sel + close + v.slice(e);
      ta.focus(); ta.setSelectionRange(s + open.length, s + open.length + sel.length);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function quote(ta) {
      const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
      const a = v.lastIndexOf("\n", s - 1) + 1;
      let b = v.indexOf("\n", e); if (b < 0) b = v.length;
      const mid = v.slice(a, b).split("\n").map((l) => "> " + l).join("\n");
      ta.value = v.slice(0, a) + mid + v.slice(b);
      ta.focus(); ta.setSelectionRange(a, a + mid.length);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    const BTN = [
      [T("Ж"), T("жирный"), (t) => wrap(t, "**", "**"), "b"],
      [T("К"), T("курсив"), (t) => wrap(t, "*", "*"), "i"],
      [T("П"), T("подчёркнутый"), (t) => wrap(t, "__", "__"), "u"],
      [T("З"), T("зачёркнутый"), (t) => wrap(t, "~~", "~~"), "s"],
      ["M", T("моно"), (t) => wrap(t, "`", "`"), "m"],
      ["❝", T("цитата"), quote, "q"],
      ["{ }", T("блок кода"), (t) => wrap(t, "```\n", "\n```"), "c"],
      ["▮", T("спойлер"), (t) => wrap(t, "||", "||"), "sp"],
      ["🔗", T("ссылка"), (t) => wrap(t, "[", "](https://)"), "l"]
    ];
    function attach(ta) {
      if (!ta || ta.dataset.fmtOn) return;
      ta.dataset.fmtOn = "1";
      const bar = document.createElement("div");
      bar.className = "fmt-bar";
      BTN.forEach(([label, title, fn, cls]) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "fmt-btn f-" + cls; b.title = title; b.textContent = label;
        b.addEventListener("mousedown", (e) => e.preventDefault());
        b.addEventListener("click", () => fn(ta));
        bar.appendChild(b);
      });
      ta.parentNode.insertBefore(bar, ta);
    }
    function attachAll(root) { (root || document).querySelectorAll("textarea[data-fmt]").forEach(attach); }
    // спойлеры раскрываются по нажатию
    document.addEventListener("click", (e) => { const sp = e.target.closest && e.target.closest(".sp"); if (sp) sp.classList.toggle("show"); });
    return { block, line, inline: (t) => inline(E(t), null), attach, attachAll };
  })();
  window.LoraFmt = Fmt;

  window.LoraApi = api;
})();
