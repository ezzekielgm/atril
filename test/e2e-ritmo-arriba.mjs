// El aviso de ritmo arriba del todo y con el desplazamiento automático (a petición de Ezequiel, 18/12: «cuando todavía no he
// empezado me dice que voy adelantado»). La línea de lectura iba siempre a un tercio de la pantalla, así que con el texto
// arriba del todo ya caía en el segundo párrafo. Texto inventado. Uso: como e2e.mjs (dist/ en el 8080).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); }
const URL = process.env.ATRIL_URL || "http://localhost:8080/";
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond }); console.log(`${cond ? "✔" : "✘"} ${name}${extra ? " — " + extra : ""}`); };
const UA = "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const pal = (n, p) => Array.from({ length: n }, (_, i) => p + i).join(" ");
const CON_PUNTO = `<h2>PRIMERA PARTE (20 min)</h2><p class="punto">Idea uno con su texto. (1:46)</p><p>${pal(200, "a")}</p><p>${pal(200, "b")}</p><h2>SEGUNDA (10 min)</h2><p>${pal(900, "c")}</p>`;
const SEGUIDO = `<h2>PRIMERA PARTE (10 min)</h2>${Array.from({ length: 13 }, (_, k) => `<p>${pal(100, "a" + k + "x")}</p>`).join("")}`;

const browser = await pw.chromium.launch();
const errores = [];
for (const [w, h, nombre] of [[1080, 810, "iPad en horizontal"], [810, 1080, "iPad en vertical"], [1366, 1024, "iPad grande"]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, userAgent: UA, locale: "es-ES" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.goto(URL);
  await page.waitForSelector("#view-home:not([hidden])");
  await page.evaluate(async ([a, b]) => {
    await window.__atril.store.put("docs", { id: "r1", title: "Con punto", html: a, created: 1, updated: 1, target: 30 });
    await window.__atril.store.put("docs", { id: "r2", title: "Seguido", html: b, created: 1, updated: 1, target: 10 });
  }, [CON_PUNTO, SEGUIDO]);
  // 1. Arriba del todo, con el cronómetro recién puesto: en tiempo
  await page.goto(URL + "#/leer/docs/r1");
  await page.waitForSelector("#reader-content p");
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => { const a = window.__atril; a.timer.toggle(); a.reader.paintPace(); const x = { pace: document.querySelector("#pace").textContent, w: a.reader.palabraLeida() }; a.timer.reset(); return x; });
  ok(`${nombre}: arriba del todo y con el cronómetro recién puesto, «En tiempo» (antes «Adelantado»)`, /En tiempo/.test(r.pace) && r.w === 0, JSON.stringify(r));
  // 2. Presentar con el desplazamiento automático durante los 10 minutos (simulado): siempre en tiempo
  await page.goto(URL + "#/leer/docs/r2");
  await page.waitForFunction(() => window.__atril.reader.item && window.__atril.reader.item.id === "r2");
  await page.waitForTimeout(400);
  const avisos = await page.evaluate(async () => {
    const a = window.__atril, pr = a.presentar, t = a.timer, r = a.reader;
    pr.entrar({ consejo: false });
    await new Promise((z) => setTimeout(z, 300));
    t.toggle(); pr.autoEmpezar();
    cancelAnimationFrame(pr.auto.raf);
    pr.auto.esperaHasta = 0; pr.auto.tocando = false; pr.autoMedir();
    let ft = performance.now(); pr.auto.ultimo = ft; pr.auto.medido = ft;
    const res = [];
    for (let k = 1; k <= 5700; k++) { // 570 s en pasos de 0,1 s
      t.startedAt -= 100; ft += 100; pr.auto.medido = ft;
      pr.autoPaso(ft); cancelAnimationFrame(pr.auto.raf);
      if (k % 300 === 0) { r.lastPace = null; r.paintPace(); res.push(document.querySelector("#pace .long").textContent); }
    }
    pr.salir();
    return res;
  });
  ok(`${nombre}: al presentar con el desplazamiento automático, «En tiempo» de principio a fin (antes, «Adelantado» casi todo el rato)`, avisos.every((x) => x === "En tiempo"), avisos.join(" | "));
  await ctx.close();
}
ok("Sin errores en la página", !errores.length, errores.join(" | "));
await browser.close();
const fallos = results.filter((x) => !x.pass);
console.log(`\n${results.length - fallos.length}/${results.length} pruebas superadas`);
process.exit(fallos.length ? 1 : 0);
