// Tiempo en el que no habla él («No hablo yo»: respuestas del público, vídeos, demostraciones): el total cuadra, el ritmo no lo cuenta como habla,
// el desplazamiento automático espera durante ese bloque y al presentar se ve la cuenta atrás. Bosquejo inventado. Uso: como e2e.mjs (dist/ en el 8080).
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/npm-tools/node_modules/playwright"); }
const URL = process.env.ATRIL_URL || "http://localhost:8080/";
const OUTDIR = fileURLToPath(new globalThis.URL("./out", import.meta.url));
fs.mkdirSync(OUTDIR, { recursive: true });
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond }); console.log(`${cond ? "✔" : "✘"} ${name}${extra ? " — " + extra : ""}`); };
const UA = "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const palabras = (n, p = "dato") => Array.from({ length: n }, (_, i) => p + i).join(" ");
const HTML = `<h2>PRIMERA PARTE (5 min)</h2><p class="punto">${palabras(60, "uno")}</p><p><br></p><p class="pregunta">¿Qué te parece esto?</p><p class="publico">Respuestas del público (2:00)</p><p class="punto">${palabras(60, "dos")}</p><p><br></p>` +
  `<h2>SEGUNDA PARTE (3 min)</h2><p class="punto">${palabras(80, "tres")}</p><p class="instruccion">[Pon el vídeo Algo corto (1:00)]</p><p class="punto">${palabras(40, "cuatro")}</p>`;

const browser = await pw.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1080, height: 810 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA, locale: "es-ES" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(URL);
await page.waitForSelector("#view-home:not([hidden])");
await page.evaluate(async (html) => { await window.__atril.store.put("docs", { id: "sh", title: "Con respuestas", html, created: 1, updated: 1, target: 8 }); }, HTML);
await page.goto(URL + "#/leer/docs/sh");
await page.waitForSelector("#reader-content p.publico");

// --- Seguridad: la clase solo se conserva en párrafos ---
const san = await page.evaluate(() => window.__atril.sanitize('<h2 class="publico">t</h2><li class="publico">l</li><p class="publico otra" onclick="x()">p</p>'));
ok("El HTML que entra: «publico» solo se conserva en <p> (no en títulos ni listas), sin eventos", san.includes('<h2>t</h2>') && !/<li class/.test(san) && san.includes('<p class="publico">p</p>') && !/onclick/.test(san), san);
// --- El plan separa lo que hablas de lo que no ---
const plan = await page.evaluate(() => { const p = window.__atril.reader.plan; return { noHabla: p.noHablaSeg, pal: p.palabrasNoHabla, sil: [...p.silencios.values()].map((s) => `${s.etiqueta}:${s.seg}`), total: p.totalPalabras, objetivo: p.objetivoSeg }; });
ok("El plan sabe lo que no hablas: 2:00 de respuestas + 1:00 de vídeo = 3:00", plan.noHabla === 180 && plan.sil.length === 2 && /Respuestas del público:120/.test(plan.sil[0]) && /Vídeo:60/.test(plan.sil[1]), JSON.stringify(plan));
// --- Etiqueta y estilo en el texto ---
const vis = await page.evaluate(() => { const p = document.querySelector("#reader-content p.publico"); return { etiqueta: p.querySelector(".h-min") && p.querySelector(".h-min").textContent.trim(), antes: getComputedStyle(p, "::before").content, borde: getComputedStyle(p).borderLeftStyle }; });
ok("Al leer, el bloque «No hablo yo» se ve distinto (borde discontinuo, rótulo) y con su tiempo como etiqueta", vis.borde === "dashed" && /No hablo yo/.test(vis.antes) && /2:00/.test(vis.etiqueta || ""), JSON.stringify(vis));

// --- Presentar: la velocidad del texto no cuenta lo que no hablas ---
await page.click("#reader-presentar"); await page.click("#pc-ya");
await page.waitForSelector("#pres-bar");
const wpm = await page.evaluate(() => { const a = window.__atril.presentar; a.autoEmpezar(); return a.auto.wpm; });
const total = plan.total, esperado = Math.round((total - plan.pal) / ((plan.objetivo - 180) / 60));
ok("La velocidad del desplazamiento es la de lo que dices: palabras ÷ (objetivo − lo que no hablas)", Math.abs(wpm - esperado) <= 1 && wpm > Math.round(total / (plan.objetivo / 60)), `${wpm} pal/min (sin contar el tiempo ajeno: ${esperado}; contándolo: ${Math.round(total / (plan.objetivo / 60))})`);
await page.click("#pres-timer"); // en marcha
// Se lleva la línea de lectura al bloque de respuestas
const pos = async () => page.evaluate(() => { const sc = document.querySelector("#reader-scroll") || window.__atril.reader.scrollEl; return sc.scrollTop; });
await page.evaluate(() => {
  const r = window.__atril.reader, sc = r.scrollEl, b = r.contentEl.querySelector("p.publico");
  const y = sc.getBoundingClientRect().top + sc.getBoundingClientRect().height * 0.33;
  sc.scrollTop += b.getBoundingClientRect().top - y + 2;
});
await page.waitForTimeout(700);
const durante = await page.evaluate(() => ({ chip: document.querySelector("#pres-pace").textContent, clase: document.querySelector("#pres-pace").className, quedan: window.__atril.reader.silencioRestante() }));
ok("Durante el bloque, el aviso cuenta atrás «Respuestas del público · 2:00» (no «adelantado» ni «retrasado»)", /^Respuestas del público · (2:00|1:5\d)$/.test(durante.chip) && /escucha/.test(durante.clase), JSON.stringify(durante));
const s1 = await pos();
await page.waitForTimeout(1500);
const s2 = await pos();
ok("…y el texto no avanza mientras tanto (el desplazamiento automático espera)", Math.abs(s2 - s1) < 3, `${s1} → ${s2}`);
// Pasado el tiempo del bloque, el texto sigue solo
await page.evaluate(() => { const r = window.__atril.reader; r.silencio.t0 -= 125000; });
await page.waitForTimeout(1500);
const s3 = await pos();
ok("Cuando acaba el tiempo del bloque, el texto sigue solo", s3 - s2 > 3, `${s2} → ${s3}`);
await page.screenshot({ path: `${OUTDIR}/sinhablar-presentar.png` });

// --- Tiempo estimado del editor: suma lo que no hablas ---
await page.goto(URL + "#/editar/docs/sh");
await page.waitForSelector("#editor p.publico");
await page.waitForTimeout(500);
const est = await page.evaluate(() => window.__atril.editor.estimacion);
ok("El tiempo estimado del editor suma los 3:00 que no hablas (y no cuenta sus palabras como habla)", est && est.sinHablarSeg === 180 && est.seg >= 180, JSON.stringify(est && { seg: est.seg, sin: est.sinHablarSeg }));
// --- Editor: Discurso → Tiempo sin hablar ---
await page.evaluate(() => { const p = document.querySelector("#editor p.punto"); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector("#editor").focus(); });
await page.click('[data-rtab="discurso"]');
await page.click('[data-cmd="sinhablar"]');
await page.click(".sheet .chip >> text=Vídeo");
await page.fill('.sheet input[aria-label^="Cuánto dura"]', "1:30");
await page.click(".sheet .action.primary");
const ins = await page.evaluate(() => { const ps = [...document.querySelectorAll("#editor p.publico")]; return { n: ps.length, primero: ps[0].textContent, despuesDelPrimerPunto: document.querySelector("#editor p.punto").nextElementSibling.classList.contains("publico") }; });
ok("Insertar «Tiempo sin hablar» pone el bloque detrás del párrafo del cursor, con su tiempo", ins.n === 2 && ins.primero === "Vídeo (1:30)" && ins.despuesDelPrimerPunto, JSON.stringify(ins));

// --- Word de ida y vuelta (con el módulo, sin navegador) lo cubre test/bosquejo.test.mjs ---
await browser.close();
ok("Sin errores en la consola", errors.length === 0, errors.slice(0, 3).join(" | "));
const fallos = results.filter((r) => !r.pass);
console.log(`\n${results.length - fallos.length}/${results.length} pruebas superadas`);
process.exit(fallos.length ? 1 : 0);
