// Собирает p/<вид>-<id>.html: страницы, по которым Telegram и соцсети рисуют карточку ссылки на пост.
// Человека такая страница сразу отправляет к посту на сайте. Берёт только то, что и так видно всем посетителям.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from "node:fs";
const SITE = "https://bibkasaan.github.io/loraatelier/";
const cfg = readFileSync("config.js", "utf8");
const pick = (k) => (cfg.match(new RegExp(k + ':\\s*"([^"]+)"')) || [])[1];
const get = async (path) => {
  const r = await fetch(pick("SUPABASE_URL") + "/rest/v1/" + path, { headers: { apikey: pick("SUPABASE_ANON_KEY") }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(path + ": " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
};
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TYPES = { character: "Персонаж", style: "Стиль", concept: "Концепт", other: "LoRA" };
const [posts, images] = await Promise.all([get("posts_public?select=*"), get("post_images_public?select=post_id,image_url&order=position.asc")]);
if (!posts.length) throw new Error("База вернула пустой список постов, ничего не меняю");

const want = new Map();
for (const p of posts) {
  if (p.variant_of || !/^[0-9a-f-]{36}$/.test(p.id)) continue;
  const kind = p.kind === "mix" ? "mix" : "lora";
  const labels = [...new Set([p, ...posts.filter((v) => v.variant_of === p.id)].flatMap((x) => x.labels || []))];
  const own = String(p.description || "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_~`|]{2,}|[*`]|^>\s?/gm, "").replace(/\s+/g, " ").trim();
  const desc = own ? (own.length > 180 ? own.slice(0, 179).trimEnd() + "…" : own)
    : (kind === "mix" ? "Микс" : TYPES[p.lora_type] || "LoRA") + (labels.length ? " для " + labels.join(", ") : "") + ". Примеры и готовые теги.";
  const img = p.link_image || (images.find((i) => i.post_id === p.id) || {}).image_url || SITE + "og.jpg";
  const to = "../#" + kind + "=" + p.id;
  want.set(kind + "-" + p.id + ".html", `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)} | LoRA Atelier</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="LoRA Atelier">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}p/${kind}-${p.id}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace("${to}");</script>
</head>
<body style="background:#0d0b0d;color:#e9dfd0;font:18px Georgia,serif;text-align:center;padding:20vh 20px">
<p><a href="${to}" style="color:#d98a98">${esc(p.title)}</a></p>
</body>
</html>
`);
}
mkdirSync("p", { recursive: true });
let n = 0;
for (const f of readdirSync("p")) if (f.endsWith(".html") && !want.has(f)) { rmSync("p/" + f); n++; }
for (const [f, html] of want) if (!existsSync("p/" + f) || readFileSync("p/" + f, "utf8") !== html) { writeFileSync("p/" + f, html); n++; }
console.log("страниц: " + want.size + ", изменено: " + n);
