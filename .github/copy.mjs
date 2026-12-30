// Собирает copy/: копию публичных данных и сжатых картинок рядом с сайтом.
// Её читают посетители, у которых оператор обрывает ответы базы (см. api.js). Берём только то, что и так видно всем.
// Переписку «Вопрос-ответ» не копируем: удалённое сообщение осталось бы в истории репозитория.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
const cfg = readFileSync("config.js", "utf8");
const pick = (k) => (cfg.match(new RegExp(k + ':\\s*"([^"]+)"')) || [])[1];
const URL_ = pick("SUPABASE_URL"), PUB = URL_ + "/storage/v1/object/public/";
const headers = { apikey: pick("SUPABASE_ANON_KEY"), "content-type": "application/json" };
const ask = async (path, init) => {
  const r = await fetch(URL_ + "/rest/v1/" + path, { headers, signal: AbortSignal.timeout(30000), ...init });
  if (!r.ok) throw new Error(path + ": " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
};
const VIEWS = {
  board: "updated_at.desc", posts_public: "created_at.desc", post_images_public: "position.asc,image_url.asc", articles_public: "published_at.desc",
  links: "position.asc,created_at.desc", link_topics: "position.asc,created_at.asc", gallery_public: "created_at.desc",
};
const RPC = ["request_vote_counts", "site_flags", "site_banner", "order_info"];
const data = {};
for (const [v, o] of Object.entries(VIEWS)) data[v] = await ask(v + "?select=*&order=" + o);
for (const f of RPC) data[f] = await ask("rpc/" + f, { method: "POST", body: "{}" });
data.request_vote_counts.sort((a, b) => (a.request_id < b.request_id ? -1 : 1));
if (!data.posts_public.length) throw new Error("База вернула пустой список постов, ничего не меняю");

// картинки: полные адреса в данных и имена файлов галереи, статей, ссылок и баннера
const paths = new Set();
const add = (bucket, p) => { if (typeof p === "string" && p && !/^(data:|https?:)/.test(p)) paths.add(bucket + "/" + p); };
(function walk(x) {
  if (typeof x === "string") { for (const m of x.matchAll(/https:\/\/[^"\\\s<>()]+/g)) if (m[0].startsWith(PUB)) paths.add(m[0].slice(PUB.length)); }
  else if (x && typeof x === "object") Object.values(x).forEach(walk);
})(data);
data.gallery_public.forEach((g) => add("gallery", g.image_path));
data.links.forEach((l) => add("articles", l.image_path));
data.link_topics.forEach((l) => { add("articles", l.cover_path); add("articles", l.image_path); });
if (data.site_banner) add("articles", data.site_banner.image);
for (const a of data.articles_public) {
  add("articles", a.cover_path || a.cover);
  for (const t of (a.content && a.content.tabs) || []) for (const b of t.blocks || []) add("articles", b.image);
}
mkdirSync("copy/img", { recursive: true });
const img = {}, keep = new Set(); let fresh = 0, bad = 0;
const queue = [...paths].sort();
await Promise.all(Array.from({ length: 6 }, async (_, w) => {
  for (let p; (p = queue.shift());) {
    const file = p.replace(/[^A-Za-z0-9]+/g, "-") + ".webp", to = "copy/img/" + file;
    if (!existsSync(to)) {
      try {
        const r = await fetch(PUB + p, { signal: AbortSignal.timeout(60000) });
        if (!r.ok) throw new Error(r.status);
        const tmp = tmpdir() + "/copy-" + w; writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
        // [0] = первый кадр, 1000x1400> = только уменьшать
        execFileSync("convert", [tmp + "[0]", "-auto-orient", "-resize", "1000x1400>", "-strip", "-quality", "78", "webp:" + to]);
        fresh++;
      } catch (e) { bad++; console.log("пропускаю " + p + ": " + String(e.message).slice(0, 120)); continue; }
    }
    img[p] = file; keep.add(file);
  }
}));
for (const f of readdirSync("copy/img")) if (!keep.has(f)) rmSync("copy/img/" + f);
const put = (f, x) => { const t = JSON.stringify(x); if (!existsSync(f) || readFileSync(f, "utf8") !== t) writeFileSync(f, t); };
for (const [k, v] of Object.entries(data)) put("copy/" + k + ".json", v);
put("copy/images.json", Object.fromEntries(Object.entries(img).sort()));
const mb = readdirSync("copy/img").reduce((n, f) => n + statSync("copy/img/" + f).size, 0) / 1e6;
console.log(`картинок: ${keep.size}, новых: ${fresh}, не вышло: ${bad}, всего ${mb.toFixed(1)} МБ`);
