// Ritmo con respuestas del público y vídeos en medio de un punto: el aviso «En tiempo / Adelantado / Retrasado» usa las duraciones
// «(m:ss)» del texto y, mientras estás en unas respuestas, no te da por retrasado. Texto inventado. Uso: como e2e.mjs (dist/ en el 8080).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/npm-tools/node_modules/playwright"); }
const URL = process.env.ATRIL_URL || "http://localhost:8080/";
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond }); console.log(`${cond ? "✔" : "✘"} ${name}${extra ? " — " + extra : ""}`); };
const UA = "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const pal = (n, p) => Array.from({ length: n }, (_, i) => p + i).join(" ");
// Como sus discursos: el punto dura lo que habla él debajo (pregunta incluida); respuestas y vídeo, con su tiempo aparte
const HTML = `<h2>PRIMERA PARTE (8 min)</h2><p class="punto">Idea uno. (1:00)</p><p>${pal(120, "a")}</p>` +
  `<p class="punto">Idea dos. (2:00)</p><p>${pal(120, "b")}</p><p class="pregunta">¿Pregunta uno?</p><p class="publico">Respuestas del público (1:30)</p>` +
  `<p>${pal(150, "c")}</p><p class="pregunta">¿Pregunta dos?</p><p class="publico">Respuestas del público (1:30)</p><p>${pal(60, "d")}</p>` +
  `<p class="instruccion">[Pon el vídeo Algo inventado (1:00)]</p><p>${pal(60, "e")}</p>` +
  `<p class="punto">Idea tres. (1:00)</p><p>${pal(120, "f")}</p>` +
  `<h2>SEGUNDA PARTE (2 min)</h2>${Array.from({ length: 8 }, (_, k) => `<p>${pal(150, "g" + k)}</p>`).join("")}`;

const browser = await pw.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1080, height: 810 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA, locale: "es-ES" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(URL);
await page.waitForSelector("#view-home:not([hidden])");
await page.evaluate(async (html) => { await window.__atril.store.put("docs", { id: "rp", title: "Ritmo con pausas", html, created: 1, updated: 1, target: 10 }); }, HTML);
await page.goto(URL + "#/leer/docs/rp");
await page.waitForSelector("#reader-content p.publico");
await page.waitForTimeout(300);

// Pone la línea de lectura al principio de un bloque, el cronómetro (parado) en `seg` y devuelve el aviso de ritmo
const aviso = (sel, n, seg, { esperado = false } = {}) => page.evaluate(({ sel, n, seg, esperado }) => {
  const a = window.__atril, r = a.reader, t = a.timer, b = r.contentEl.querySelectorAll(sel)[n];
  if (!t.running && t.elapsed === 0) { t.toggle(); t.toggle(); } // en marcha y en pausa: cuenta como empezado
  t.elapsed = seg * 1000;
  const i = [...r.contentEl.children].indexOf(b);
  r.silenciosHechos = new Set(esperado ? [i] : []); r.silT = 0; r.silencio = null; r.lastPace = null;
  const sc = r.scrollEl, y = sc.getBoundingClientRect().top + sc.getBoundingClientRect().height * 0.33;
  sc.scrollTop += b.getBoundingClientRect().top - y + 1;
  r.paintPace();
  const chip = document.querySelector("#pace");
  return { texto: chip.textContent, clase: chip.className };
}, { sel, n, seg, esperado });
// Segundo en el que, según el plan, empieza un bloque (de los tramos del plan)
const inicioPlan = (sel, n) => page.evaluate(({ sel, n }) => {
  const r = window.__atril.reader, b = r.contentEl.querySelectorAll(sel)[n], i = [...r.contentEl.children].indexOf(b), w = r.plan.inicioBloque[i];
  return r.plan.tramos.find((x) => w < x.palabraFin && x.palabraFin > x.palabraInicio).tInicio;
}, { sel, n });

const t1 = await inicioPlan("p.publico", 0);
ok("Las primeras respuestas empiezan donde dice el texto: 1:00 + lo que va del punto «Idea dos» antes de ellas", t1 > 60 && t1 < 180, String(Math.round(t1)));
// 1. Esperando en las respuestas, ya pasado su tiempo justo (1:30): en tiempo, no retrasado
let r = await aviso("p.publico", 0, t1 + 90, { esperado: true });
ok("Al acabar las respuestas (1:30 después), sin mover el texto: «En tiempo» (antes decía «Retrasado»)", /En tiempo/.test(r.texto) && / ok/.test(r.clase), JSON.stringify(r));
// 2. Un minuto más de lo previsto en las respuestas: ahora sí, retrasado 1:00
r = await aviso("p.publico", 0, t1 + 150, { esperado: true });
ok("Si te quedas 1:00 más de lo previsto en las respuestas: «Retrasado 1:00»", /Retrasado 1:00/.test(r.texto), JSON.stringify(r));
// 3. Lo que hablas después de las respuestas sigue con el tiempo del punto
const iC = await page.evaluate(() => [...window.__atril.reader.contentEl.querySelectorAll("p")].findIndex((p) => p.textContent.startsWith("c0")));
r = await aviso("p", iC, t1 + 90);
ok("Empezando el texto de después de las respuestas a su hora: «En tiempo»", /En tiempo/.test(r.texto), JSON.stringify(r));
// 4. El vídeo dura su 1:00
const tv = await inicioPlan("p.instruccion", 0);
r = await aviso("p.instruccion", 0, tv + 60, { esperado: true });
ok("Al acabar el vídeo (1:00 después): «En tiempo»", /En tiempo/.test(r.texto), JSON.stringify(r) + " vídeo en " + Math.round(tv));
// 5. El tercer punto empieza a los 7:00 (1:00 + 2:00 + 1:30 + 1:30 + 1:00)
const t3 = await inicioPlan("p.punto", 2);
ok("El punto «Idea tres» empieza a las 7:00 en el plan", Math.abs(t3 - 420) < 1, String(t3));
r = await aviso("p.punto", 2, 420 - 60);
ok("Llegar a «Idea tres» un minuto antes: «Adelantado 1:00»", /Adelantado 1:00/.test(r.texto), JSON.stringify(r));

await browser.close();
ok("Sin errores en la consola", errors.length === 0, errors.slice(0, 3).join(" | "));
const fallos = results.filter((x) => !x.pass);
console.log(`\n${results.length - fallos.length}/${results.length} pruebas superadas`);
process.exit(fallos.length ? 1 : 0);
