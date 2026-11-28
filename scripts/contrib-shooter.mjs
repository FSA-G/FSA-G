// Generator animasi "pesawat tembak" dari grafik kontribusi GitHub.
// Pemakaian: GITHUB_TOKEN=xxx node scripts/contrib-shooter.mjs <username> <folder-output>
// Menghasilkan shooter-dark.svg dan shooter-light.svg (palet rekod.id).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const user = process.argv[2] || process.env.GITHUB_USER;
const outDir = process.argv[3] || "dist";
const token = process.env.GITHUB_TOKEN;
// --box: pakai latar kotak biru; default transparan
const BOX = process.argv.includes("--box");
if (!user || !token) {
  console.error("Butuh username dan env GITHUB_TOKEN");
  process.exit(1);
}

// ---------- Palet (rekod.id) ----------
const THEMES = {
  dark: {
    bg: "#022f4f",
    dots: ["#073c60", "#0d577c", "#0a86c2", "#9fd8f0", "#eeff4d"],
    ship: "#eeff4d", beam: "#0a86c2", core: "#eeff4d", flash: "#ffffff", flame: "#0a86c2",
    outline: null, glow: true,
  },
  light: {
    bg: "#ffffff",
    dots: ["#e6eef5", "#9fd8f0", "#0a86c2", "#0d577c", "#eeff4d"],
    ship: "#eeff4d", beam: "#9fd8f0", core: "#0a86c2", flash: "#eeff4d", flame: "#0a86c2",
    outline: "#022f4f", glow: false,
  },
};
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

// ---------- Ambil data ----------
const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{weeks{contributionDays{contributionLevel weekday}}}}}}`;
const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "contrib-shooter" },
  body: JSON.stringify({ query, variables: { login: user } }),
});
const json = await res.json();
if (!json.data?.user) {
  console.error("Gagal ambil data:", JSON.stringify(json.errors || json));
  process.exit(1);
}
const weeks = json.data.user.contributionsCollection.contributionCalendar.weeks;

// ---------- Tata letak ----------
const S = 16, G = 3, P = 16, R = 2;
const W = weeks.length, H = 7;
const width = P * 2 + W * S;
const gridBottom = P + H * S;
const shipY = gridBottom + 44;
const height = shipY + 24;
const cx = (a) => P + a * S + S / 2;
const cy = (b) => P + b * S + S / 2;

const cells = [];
weeks.forEach((w, a) =>
  w.contributionDays.forEach((d) => cells.push({ a, b: d.weekday, lvl: LEVEL[d.contributionLevel] ?? 0 }))
);

// target: kiri ke kanan, di kolom yang sama dari bawah (paling dekat pesawat) ke atas
const targets = cells.filter((c) => c.lvl > 0).sort((p, q) => p.a - q.a || q.b - p.b);

// ---------- Timeline (detik) ----------
const SPEED = 260;   // px per detik
const FIRE = 0.25;   // lama laser sampai kena
const BEAM = 0.2;    // laser tetap menyala setelah kena
const AFTER = 0.32;  // jeda setelah ledakan
const HOLD = 1.6;    // diam di akhir sebelum diulang
const FADE_IN = 0.6; // kotak muncul lagi

let t = 0.3, x = -30;
const shipKeys = [[0, -30], [t, -30]];
for (const tg of targets) {
  const tx = cx(tg.a);
  const d = Math.abs(tx - x);
  if (d > 0) { t += Math.max(0.08, d / SPEED); x = tx; shipKeys.push([t, x]); }
  tg.fire = t;
  tg.hit = t + FIRE;
  t += FIRE + AFTER;
  shipKeys.push([t, x]);
}
t += Math.max(0.3, (width + 30 - x) / SPEED);
shipKeys.push([t, width + 30]);
const restore = t + HOLD;
const T = restore + FADE_IN;
const NP = 12; // jumlah partikel per ledakan
const pct = (s) => +((s / T) * 100).toFixed(3);
const dur = T.toFixed(3) + "s";

// ---------- SVG ----------
function build(th) {
  const css = [];
  const body = [];

  css.push(`.c{shape-rendering:geometricPrecision}`);
  // kapal
  css.push(`@keyframes ship{${shipKeys.map(([s, px]) => `${pct(s)}%{transform:translateX(${px.toFixed(1)}px)}`).join("")}100%{transform:translateX(${width + 30}px)}}`);
  css.push(`.ship{animation:ship ${dur} linear infinite}`);
  css.push(`@keyframes flame{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.7)}}`);
  css.push(`.flame{transform-origin:0 ${shipY + 6}px;animation:flame .18s linear infinite}`);

  // laser (keyframe bersama, diatur pakai delay)
  const lf = pct(FIRE), lh = pct(FIRE + BEAM), lo = pct(FIRE + BEAM + 0.1);
  css.push(`@keyframes laser{0%{opacity:1;stroke-dashoffset:var(--l)}${lf}%{opacity:1;stroke-dashoffset:0}${lh}%{opacity:1;stroke-dashoffset:0}${lo}%{opacity:0;stroke-dashoffset:0}100%{opacity:0}}`);
  css.push(`.laser{opacity:0;animation:laser ${dur} linear infinite}`);

  // partikel (12 arah, keyframe bersama)
  const pEnd = pct(0.8);
  const dirs = [...Array(NP)].map((_, i) => (i / NP) * Math.PI * 2 + 0.3);
  dirs.forEach((an, i) => {
    const dist = i % 2 ? 30 : 20;
    const dx = (Math.cos(an) * dist).toFixed(1), dy = (Math.sin(an) * dist + 8).toFixed(1);
    css.push(`@keyframes p${i}{0%{opacity:1;transform:translate(0,0)}${pEnd}%{opacity:0;transform:translate(${dx}px,${dy}px)}100%{opacity:0}}`);
    css.push(`.p${i}{opacity:0;animation:p${i} ${dur} ease-out infinite}`);
  });

  // grid
  const empty = th.dots[0];
  const targetSet = new Map(targets.map((tg, i) => [tg.a + "," + tg.b, i]));
  for (const c of cells) {
    const px = P + c.a * S + G / 2, py = P + c.b * S + G / 2, sz = S - G;
    const idx = targetSet.get(c.a + "," + c.b);
    const stroke = th.outline && c.lvl === 4 ? ` stroke="${th.outline}" stroke-width="1.2"` : "";
    if (idx === undefined) {
      body.push(`<rect class="c" x="${px}" y="${py}" width="${sz}" height="${sz}" rx="${R}" fill="${empty}"/>`);
      continue;
    }
    const tg = targets[idx], col = th.dots[c.lvl];
    const a = pct(tg.hit), f = pct(tg.hit + 0.03), b = pct(tg.hit + 0.28), r1 = pct(restore), r2 = 100;
    css.push(`@keyframes k${idx}{0%,${a}%{fill:${col}}${f}%{fill:${th.flash}}${b}%,${r1}%{fill:${empty}}${r2}%{fill:${col}}}`);
    css.push(`.k${idx}{animation:k${idx} ${dur} linear infinite}`);
    body.push(`<rect class="c k${idx}" x="${px}" y="${py}" width="${sz}" height="${sz}" rx="${R}" fill="${col}"${stroke}/>`);
  }

  // laser + partikel per target
  const fx = [];
  targets.forEach((tg, i) => {
    const lx = cx(tg.a), y1 = shipY - 14, y2 = cy(tg.b), len = (y1 - y2).toFixed(1);
    const ls = `style="--l:${len};animation-delay:${tg.fire.toFixed(3)}s" x1="${lx}" y1="${y1}" x2="${lx}" y2="${y2}" stroke-linecap="round" stroke-dasharray="${len}"`;
    fx.push(`<line class="laser" ${ls} stroke="${th.beam}" stroke-width="7" stroke-opacity=".6"${th.glow ? ' filter="url(#glow)"' : ""}/>`);
    fx.push(`<line class="laser" ${ls} stroke="${th.core}" stroke-width="2.5"/>`);
    const col = th.dots[tg.lvl];
    for (let k = 0; k < NP; k++) {
      const pc = k % 3 === 0 ? th.core : col;
      fx.push(`<rect class="p${k}" style="animation-delay:${tg.hit.toFixed(3)}s" x="${lx - 3}" y="${y2 - 3}" width="6" height="6" rx="1" fill="${pc}"${th.outline && pc === '#eeff4d' ? ` stroke="${th.outline}" stroke-width=".6"` : ""}/>`);
    }
  });

  // pesawat
  const ol = th.outline ? ` stroke="${th.outline}" stroke-width="1.5" stroke-linejoin="round"` : "";
  const ship = `<g class="ship">
  <path class="flame" d="M-3 ${shipY + 6} L0 ${shipY + 14} L3 ${shipY + 6} Z" fill="${th.flame}"/>
  <path d="M0 ${shipY - 14} L13 ${shipY + 8} L0 ${shipY + 3} L-13 ${shipY + 8} Z" fill="${th.ship}"${ol}${th.glow ? ' filter="url(#glow)"' : ""}/>
</g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<style>${css.join("\n")}</style>
${BOX ? `<rect width="100%" height="100%" rx="6" fill="${th.bg}"/>` : ""}
${body.join("\n")}
${fx.join("\n")}
${ship}
</svg>`;
}

mkdirSync(outDir, { recursive: true });
for (const [name, th] of Object.entries(THEMES)) {
  const file = join(outDir, `shooter-${name}.svg`);
  writeFileSync(file, build(th));
  console.log(`${file}  (${targets.length} target, durasi ${T.toFixed(1)}s)`);
}
