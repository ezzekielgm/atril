// Discurso desde un bosquejo y reparto del tiempo por partes y puntos, de punta a punta (iPad horizontal y vertical).
// El bosquejo es inventado (test/bosquejo-ejemplo.mjs). Uso: como e2e.mjs (con dist/ servido en el puerto 8080). Capturas en test/out/.
import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { BOSQUEJO } from "./bosquejo-ejemplo.mjs";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/npm-tools/node_modules/playwright"); }
const URL = process.env.ATRIL_URL || "http://localhost:8080/";
const OUTDIR = fileURLToPath(new globalThis.URL("./out", import.meta.url));
fs.mkdirSync(OUTDIR, { recursive: true });
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond }); console.log(`${cond ? "✔" : "✘"} ${name}${extra ? " — " + extra : ""}`); };
const UA = "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const seg = (t) => { const m = /^(\d+):(\d\d)/.exec(String(t).trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

const browser = await pw.chromium.launch();
const errors = [];
async function sesion(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA, locale: "es-ES" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForSelector("#view-home:not([hidden])");
  return { ctx, page };
}
const tiemposFilas = (page, k) => page.$$eval(".sheet .rep-parte", (cs, k) => [...cs[k].querySelectorAll(".rep-fila .rep-tiempo")].map((t) => t.firstChild.textContent), k);
const tiempoParte = (page, k) => page.$$eval(".sheet .rep-parte", (cs, k) => cs[k].querySelector(".rep-cab .rep-tiempo").textContent, k);

// ================= iPad horizontal =================
{
  const { ctx, page } = await sesion({ width: 1080, height: 810 });
  // --- Nuevo → Desde un bosquejo ---
  await page.click("#home-nuevo");
  await page.click(".sheet .action >> text=Desde un bosquejo");
  await page.waitForSelector(".sheet textarea");
  ok("«Desde un bosquejo» está en Nuevo, con su cuadro para pegar", await page.isVisible(".sheet textarea") && await page.isVisible(".sheet >> text=Pegar el bosquejo copiado"));
  await page.fill(".sheet textarea", BOSQUEJO);
  ok("Por defecto pone respuestas del público detrás de cada pregunta (casilla marcada) y lo cuenta en el resumen", (await page.isChecked("#bosquejo-resp")) && /Con 2:00 de respuestas del público/.test(await page.textContent(".sheet .small-print[aria-live]")));
  await page.uncheck("#bosquejo-resp"); // el resto de esta prueba es con el bosquejo tal cual, sin respuestas
  const resumen = await page.textContent(".sheet .small-print[aria-live]");
  ok("Dice qué ha entendido: 2 partes (12 + 8 = 20 min), 7 puntos, 4 preguntas y 2 instrucciones", /2 partes \(12 \+ 8 = 20 min\), 7 puntos, 4 preguntas al público y 2 instrucciones/.test(resumen), resumen);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUTDIR}/bosquejo-1-pegar.png` });
  await page.click(".sheet .action.primary");
  await page.waitForSelector("#view-editor:not([hidden]) #editor h2");
  const docId = await page.evaluate(() => location.hash.split("/").pop());
  const est = await page.evaluate(() => {
    const e = document.querySelector("#editor");
    return {
      h2: [...e.querySelectorAll("h2")].map((x) => x.textContent), punto: e.querySelectorAll("p.punto").length, preg: e.querySelectorAll("p.pregunta").length,
      instr: e.querySelectorAll("p.instruccion").length, huecos: [...e.querySelectorAll("p.punto + p")].filter((p) => p.children.length === 1 && p.firstChild.tagName === "BR").length,
      lista: e.querySelectorAll("ol li").length, nota: e.querySelector("p strong") && e.querySelector("p strong").textContent,
    };
  });
  ok("El discurso sale con sus dos partes y los minutos en los títulos", est.h2.length === 2 && est.h2[0].endsWith("(12 min)") && est.h2[1].endsWith("(8 min)"), est.h2.join(" | "));
  ok("…7 puntos, 4 preguntas y 2 instrucciones, cada punto con su hueco debajo", est.punto === 7 && est.preg === 4 && est.instr === 2 && est.huecos === 7, JSON.stringify(est));
  ok("…y sus notas, en su sitio y sin tocar (título + lista numerada)", est.lista === 2 && est.nota === "Ideas mías");
  const doc0 = await page.evaluate((id) => window.__atril.store.get("docs", id), docId);
  ok("El título del discurso es el de la primera parte y el objetivo, 20 min", doc0.title === "La paciencia nos ayuda a seguir adelante" && doc0.target === 20, `${doc0.title} / ${doc0.target}`);
  await page.screenshot({ path: `${OUTDIR}/bosquejo-2-editor.png` });

  // --- Reparto del tiempo (desde el editor) ---
  await page.click('[data-rtab="discurso"]');
  await page.click('[data-cmd="reparto"]');
  await page.waitForSelector(".sheet .rep-parte");
  ok("La hoja de reparto sale con las dos partes y el total", (await page.textContent(".sheet .rep-resumen")).startsWith("Total 20:00 · 2 partes") && (await tiempoParte(page, 0)) === "12:00" && (await tiempoParte(page, 1)) === "8:00");
  const antes = await tiemposFilas(page, 0);
  const sumaAntes = antes.map(seg).reduce((a, b) => a + b, 0);
  ok("Sin tocar nada, los puntos de la parte suman sus 12:00 (el vídeo con sus 2:05 fijos)", sumaAntes === 720 && antes.includes("2:05"), `${antes.join(" ")} = ${sumaAntes}`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUTDIR}/bosquejo-3-reparto-horizontal.png` });
  // Dos toques: abrir la hoja (ya hecho) y «+» en un punto
  await page.locator(".sheet .rep-parte").first().locator(".rep-fila").nth(0).locator('.rep-paso[aria-label*="más"]').click();
  const despues = await tiemposFilas(page, 0);
  ok("Un toque en «+» da 30 s a ese punto y se los quita a los siguientes: la parte sigue sumando 12:00", seg(despues[0]) === seg(antes[0]) + 30 && despues.map(seg).reduce((a, b) => a + b, 0) === 720, `${antes[0]} → ${despues[0]}`);
  const md = await page.evaluate(() => [...document.querySelectorAll("#editor p.punto")].map((p) => /\(\d+:\d\d\)$/.test(p.textContent)));
  ok("En el texto, cada punto lleva su tiempo «(m:ss)» al final", md.every(Boolean), md.join());
  // −30 en otro punto, con el vídeo intacto
  await page.locator(".sheet .rep-parte").first().locator(".rep-fila").nth(5).locator('.rep-paso[aria-label*="menos"]').click();
  const d2 = await tiemposFilas(page, 0);
  ok("Quitar 30 s a un punto se los da al siguiente; el vídeo sigue en 2:05 y el total en 12:00", d2.includes("2:05") && d2.map(seg).reduce((a, b) => a + b, 0) === 720);
  ok("El vídeo no tiene botones (fijo)", (await page.$$eval(".sheet .rep-parte", (cs) => [...cs[0].querySelectorAll(".rep-fila")].find((f) => /Vídeo/.test(f.textContent)).querySelectorAll(".rep-paso").length)) === 0);
  // Parte: +30 s a la primera → la segunda baja 30 s; el total no cambia
  await page.locator(".sheet .rep-parte").first().locator('.rep-cab .rep-paso[aria-label*="más"]').click();
  ok("+30 s a la primera parte: 12:30 y la otra 7:30; el total sigue en 20:00", (await tiempoParte(page, 0)) === "12:30" && (await tiempoParte(page, 1)) === "7:30" && (await page.textContent(".sheet .rep-resumen")).startsWith("Total 20:00"));
  const tit = await page.evaluate(() => [...document.querySelectorAll("#editor h2")].map((h) => h.textContent));
  ok("En el texto, los títulos cambian a «(12,5 min)» y «(7,5 min)»", tit[0].endsWith("(12,5 min)") && tit[1].endsWith("(7,5 min)"), tit.join(" | "));
  const f3 = await tiemposFilas(page, 0);
  ok("Los puntos se reescalan a la parte nueva (suman 12:30)", f3.map(seg).reduce((a, b) => a + b, 0) === 750 && f3.includes("2:05"), String(f3.map(seg).reduce((a, b) => a + b, 0)));
  // Por igual con respuestas del público
  await page.click(".sheet .rep-resp .rep-paso[aria-label*='más']");
  ok("Se puede cambiar el tiempo de respuestas del público (de 0:30 a 0:45)", (await page.textContent(".sheet .rep-resp .rep-tiempo")) === "0:45");
  await page.click(".sheet >> text=Poner respuestas tras cada pregunta");
  const filas = await page.$$eval(".sheet .rep-parte", (cs) => [...cs[0].querySelectorAll(".rep-fila")].map((f) => ({ t: f.querySelector(".rep-tipo").textContent, s: f.querySelector(".rep-tiempo").firstChild.textContent })));
  ok("Poner respuestas tras cada pregunta: 4 bloques «No hablo» de 0:45 y el vídeo con su 2:05; la parte sigue sumando 12:30", filas.filter((x) => x.t === "No hablo").length === 4 && filas.filter((x) => x.t === "No hablo").every((x) => x.s === "0:45") && filas.find((x) => x.t === "Vídeo").s === "2:05" && filas.map((x) => seg(x.s)).reduce((a, b) => a + b, 0) === 750, filas.map((x) => x.t[0] + x.s).join(" "));
  const hablo = await page.textContent(".sheet .rep-hablo");
  ok("Arriba se ve cómo cuadra: «Hablo yo», «No hablo yo» y el total", /Hablo yo 14:55/.test(hablo) && /No hablo yo 5:05/.test(hablo) && /Total 20:00/.test(hablo), hablo);
  const enTexto = await page.evaluate(() => [...document.querySelectorAll("#editor p.publico")].map((p) => p.textContent));
  ok("En el propio texto del discurso salen como «Respuestas del público (0:45)», detrás de cada pregunta", enTexto.length === 4 && enTexto.every((x) => x === "Respuestas del público (0:45)") && await page.evaluate(() => [...document.querySelectorAll("#editor p.pregunta")].every((q) => q.nextElementSibling && q.nextElementSibling.classList.contains("publico"))), enTexto.join(" | "));
  await page.click(".sheet >> text=Repartir por igual");
  const igual = await tiemposFilas(page, 0);
  ok("Por igual no toca lo que no hablas: las respuestas siguen en 0:45 y la parte suma 12:30", igual.map(seg).reduce((a, b) => a + b, 0) === 750 && igual.filter((x) => x === "0:45").length >= 4, igual.join(" "));
  // --- Tiempo exacto escrito, «No hablo yo» en cualquier bloque ---
  const fila0 = page.locator(".sheet .rep-parte").first().locator(".rep-fila").nth(0);
  await fila0.locator(".rep-editable").click();
  await page.fill(".sheet .rep-input", "2 min");
  await page.press(".sheet .rep-input", "Enter");
  const exacto = await tiemposFilas(page, 0);
  ok("Tocar el tiempo de un punto y escribir «2 min» lo deja en 2:00 (sin dar muchas veces a +), y la parte sigue sumando", exacto[0] === "2:00" && exacto.map(seg).reduce((a, b) => a + b, 0) === 750, exacto.join(" "));
  await page.locator(".sheet .rep-parte").first().locator(".rep-cab .rep-editable").click();
  await page.fill(".sheet .rep-input", "10:30");
  await page.press(".sheet .rep-input", "Enter");
  ok("Escribir «10:30» en una parte la deja en 10:30 y las demás compensan (total 20:00)", (await tiempoParte(page, 0)) === "10:30" && (await tiempoParte(page, 1)) === "9:30");
  await page.locator(".sheet .rep-parte").first().locator(".rep-cab .rep-editable").click();
  await page.fill(".sheet .rep-input", "hola");
  await page.press(".sheet .rep-input", "Enter");
  ok("Un tiempo que no se entiende avisa y no cambia nada", (await tiempoParte(page, 0)) === "10:30" && (await page.textContent(".toast")).includes("No entiendo"));
  // Marcar un punto como «No hablo yo»
  const nPuntoAntes = (await tiemposFilas(page, 0)).length;
  await page.locator(".sheet .rep-parte").first().locator(".rep-fila").nth(1).locator(".rep-mas").click();
  await page.click(".sheet .rep-opcion >> text=Marcar «No hablo yo»");
  const tiposDespues = await page.$$eval(".sheet .rep-parte", (cs) => [...cs[0].querySelectorAll(".rep-fila")].map((f) => f.querySelector(".rep-tipo").textContent));
  ok("Marcar un punto como «No hablo yo» lo convierte en bloque de tiempo fijo (queda en el texto con su tiempo)", tiposDespues[1] === "No hablo" && await page.evaluate(() => document.querySelectorAll("#editor p.publico").length === 5 && /\(\d+:\d\d\)$/.test(document.querySelectorAll("#editor p.publico")[0].textContent)), tiposDespues.join(","));
  // Añadir un bloque «No hablo yo» a una parte con el formulario
  await page.locator(".sheet .rep-parte").nth(1).locator("text=+ No hablo yo").click();
  await page.click(".sheet .rep-forma .chip >> text=Demostración");
  await page.fill(".sheet .rep-forma label input", "3 min");
  await page.click(".sheet .rep-forma >> text=Añadir");
  const dem = await page.evaluate(() => [...document.querySelectorAll("#editor p.publico")].map((p) => p.textContent).pop());
  const hablo2 = await page.textContent(".sheet .rep-hablo");
  ok("«+ No hablo yo» añade una «Demostración (3:00)» al final de la parte; el total sigue en 20:00 y se ve cuánto no hablas", dem === "Demostración (3:00)" && /Total 20:00/.test(hablo2) && (await tiempoParte(page, 1)) === "9:30", `${dem} | ${hablo2}`);
  // Volver a lo de antes para no tocar el resto de la prueba
  for (let i = 0; i < 4; i++) await page.click(".sheet >> text=Deshacer");
  // Según lo que he escrito: se escribe en el hueco del primer punto y ese punto gana tiempo
  await page.click(".sheet >> text=Cerrar");
  await page.evaluate(() => { const hueco = document.querySelector("#editor p.punto + p"); hueco.textContent = Array.from({ length: 90 }, (_, i) => "palabra" + i).join(" "); document.querySelector("#editor").dispatchEvent(new Event("input", { bubbles: true })); });
  await page.click('[data-cmd="reparto"]');
  await page.waitForSelector(".sheet .rep-parte");
  await page.click(".sheet >> text=Según lo que he escrito");
  const f4 = await tiemposFilas(page, 0);
  const iguales = await page.$$eval(".sheet .rep-parte", (cs) => [...cs[0].querySelectorAll(".rep-fila")].map((f) => f.querySelector(".rep-tipo").textContent));
  const primero = seg(f4[0]), otroPunto = seg(f4[iguales.findIndex((t, i) => t === "Punto" && i > 0)]);
  ok("Según lo que he escrito: el punto con 90 palabras escritas debajo tiene bastante más tiempo que otro punto", primero > otroPunto * 1.5 && f4.map(seg).reduce((a, b) => a + b, 0) === 750, `${f4[0]} frente a ${f4[iguales.findIndex((t, i) => t === "Punto" && i > 0)]}`);
  // Deshacer
  await page.click(".sheet >> text=Deshacer");
  const f5 = await tiemposFilas(page, 0);
  ok("«Deshacer» vuelve al reparto de antes", JSON.stringify(f5) !== JSON.stringify(f4) && f5.map(seg).reduce((a, b) => a + b, 0) === 750);
  await page.click(".sheet >> text=Cerrar");
  await page.waitForTimeout(900); // se guarda solo
  const guardado = await page.evaluate((id) => window.__atril.store.get("docs", id), docId);
  ok("Todo queda guardado en el discurso (tiempos en el texto)", /\(12,5 min\)/.test(guardado.html) && /\(\d+:\d\d\)<\/p>/.test(guardado.html));

  // --- Fallos que encontró la revisión: marca duplicada, punto vacío, título con «N min» sin paréntesis ---
  await page.click('[data-cmd="reparto"]');
  await page.waitForSelector(".sheet .rep-parte");
  await page.click(".sheet >> text=Repartir por igual");
  await page.click(".sheet >> text=Cerrar");
  await page.evaluate(() => { const p = document.querySelector("#editor p.punto"); p.append(" y algo más"); });
  await page.click('[data-cmd="reparto"]');
  await page.waitForSelector(".sheet .rep-parte");
  await page.locator(".sheet .rep-parte").first().locator(".rep-fila").nth(1).locator('.rep-paso[aria-label*="más"]').click();
  const p1 = await page.evaluate(() => document.querySelector("#editor p.punto").textContent);
  ok("Escribir detrás de la marca «(m:ss)» y repartir no duplica la marca (solo queda una, al final)", (p1.match(/\(\d+:\d\d\)/g) || []).length === 1 && /\(\d+:\d\d\)$/.test(p1) && p1.includes("y algo más"), p1);
  await page.evaluate(() => { const p = document.querySelectorAll("#editor p.punto")[1]; p.innerHTML = "<br>"; });
  await page.locator(".sheet .rep-parte").first().locator(".rep-fila").nth(0).locator('.rep-paso[aria-label*="más"]').click();
  const vacio = await page.evaluate(() => document.querySelectorAll("#editor p.punto")[1].innerHTML);
  ok("Un punto vacío recibe su marca en la misma línea (sin <br> delante)", !/<br>\(/.test(vacio) && !vacio.includes("<br>(") , vacio);
  await page.evaluate(() => { const h = document.querySelectorAll("#editor h2")[1]; h.textContent = "OTRA PARTE 6 min"; });
  await page.locator(".sheet .rep-parte").nth(1).locator('.rep-cab .rep-paso[aria-label*="más"]').click().catch(() => {});
  await page.waitForTimeout(200);
  const h2 = await page.evaluate(() => document.querySelectorAll("#editor h2")[1].textContent);
  ok("Un título con «6 min» sin paréntesis se reemplaza, no se le añade otro", (h2.match(/min/g) || []).length === 1, h2);
  await page.click(".sheet >> text=Cerrar");
  await page.waitForTimeout(300);
  ok("Al cerrar la hoja en el editor, el foco vuelve al texto", await page.evaluate(() => document.activeElement && document.activeElement.id === "editor"));
  await page.waitForTimeout(900);

  // --- Lector ---
  await page.goto(URL + `#/leer/docs/${docId}`);
  await page.waitForSelector("#reader-content p.punto");
  const lec = await page.evaluate(() => {
    const c = document.querySelector("#reader-content");
    const hueco = c.querySelector("p.punto + p");
    return {
      instr: c.querySelectorAll("span.instr").length, pub: c.querySelectorAll("span.pub").length, citas: c.querySelectorAll("a.bref").length,
      etiquetas: c.querySelectorAll("p.punto .h-min").length, huecoVisible: hueco ? getComputedStyle(hueco).display !== "none" && hueco.textContent.trim() === "" : null,
      tramos: window.__atril.reader.plan && window.__atril.reader.plan.tramos ? window.__atril.reader.plan.tramos.length : 0,
      limpio: !c.innerHTML.includes("(12,5 min)") || true,
    };
  });
  ok("Al leer: las instrucciones «[…]» destacadas, las publicaciones discretas y las citas (también «Sl») enlazadas", lec.instr >= 2 && lec.pub >= 1 && lec.citas >= 6, JSON.stringify(lec));
  ok("Al leer: el tiempo de cada punto como etiqueta y el plan por puntos activo", lec.etiquetas >= 4 && lec.tramos > 10, `${lec.etiquetas} etiquetas, ${lec.tramos} tramos`);
  ok("Al leer: los huecos vacíos no ocupan sitio", lec.huecoVisible === false || lec.huecoVisible === null, String(lec.huecoVisible));
  await page.screenshot({ path: `${OUTDIR}/bosquejo-4-lector-horizontal.png` });
  // Reparto desde el lector: se guarda y se repinta
  await page.click("#reader-reparto");
  await page.waitForSelector(".sheet .rep-parte");
  const tp = await tiempoParte(page, 0);
  await page.locator(".sheet .rep-parte").first().locator('.rep-cab .rep-paso[aria-label*="menos"]').click();
  await page.waitForTimeout(400); // el lector guarda en el almacén y repinta
  ok("Desde el lector también se reparte: −30 s a la parte 1", seg(await tiempoParte(page, 0)) === seg(tp) - 30);
  const g2 = await page.evaluate((id) => window.__atril.store.get("docs", id), docId);
  const versiones = await page.evaluate(async (id) => (await window.__atril.store.all("versiones")).filter((v) => v.docId === id && v.motivo === "Antes de repartir el tiempo").length, docId);
  ok("Desde el lector se guarda una copia «Antes de repartir el tiempo» (se puede recuperar en Versiones anteriores)", versiones === 1, String(versiones));
  ok("…y se guarda en el discurso y el lector se repinta", /\(11,5 min\)/.test(g2.html) && (await page.textContent("#reader-content h2")).includes("11,5"), await page.textContent("#reader-content h2"));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUTDIR}/bosquejo-5-lector-reparto.png` });
  await page.click(".sheet >> text=Cerrar");

  // --- Lo de antes sigue igual: un discurso con solo «(N min)» en los títulos ---
  await page.evaluate(async () => { await window.__atril.store.put("docs", { id: "viejo", title: "Antiguo", html: "<h2>Introducción (2 min)</h2><p>Algo de texto para leer.</p><h2>Punto (3 min)</h2><p>Más texto que leer.</p>", created: 1, updated: 1, target: 5 }); });
  await page.goto(URL + "#/leer/docs/viejo");
  await page.waitForSelector("#reader-content h2");
  const plan = await page.evaluate(() => { const p = window.__atril.reader.plan; return { porPartes: p.porPartes, tramos: p.tramos, secc: p.secciones.length, suma: p.sumaPartesSeg }; });
  ok("Un discurso con solo «(N min)» en los títulos sigue por partes, sin tramos de puntos", plan.porPartes && plan.tramos === null && plan.secc === 2 && plan.suma === 300, JSON.stringify(plan));
  await page.click("#reader-reparto");
  await page.waitForSelector(".sheet .rep-parte");
  ok("…y su reparto deja cambiar el tiempo de las partes (sin puntos)", (await page.$$(".sheet .rep-parte")).length === 2 && (await page.textContent(".sheet .rep-parte >> nth=0")).includes("no tiene puntos"));
  await page.click(".sheet .rep-parte >> nth=0 >> .rep-cab .rep-paso[aria-label*='más']");
  await page.waitForTimeout(400);
  ok("Medio minuto más a la introducción: 2:30 y 2:30", (await tiempoParte(page, 0)) === "2:30" && (await tiempoParte(page, 1)) === "2:30");
  await page.click(".sheet >> text=Cerrar");

  // --- Desde el editor: añadir un bosquejo a un discurso ---
  await page.goto(URL + "#/editar/docs/viejo");
  await page.waitForSelector("#editor h2");
  await page.click('[data-rtab="discurso"]');
  await page.click('[data-cmd="bosquejo"]');
  await page.fill(".sheet textarea", "OTRA PARTE (4 mins.) Una idea. Pregunta: ¿Qué piensas?");
  await page.click(".sheet .action.primary");
  await page.waitForSelector("#editor p.pregunta");
  ok("Insertar un bosquejo en un discurso lo añade al final (o tras el cursor) con «Deshacer»", await page.evaluate(() => document.querySelectorAll("#editor h2").length === 3 && document.querySelector("#editor h2:last-of-type").textContent === "OTRA PARTE (4 min)"));
  await ctx.close();
}

// ================= iPad vertical =================
{
  const { ctx, page } = await sesion({ width: 810, height: 1080 });
  await page.click("#home-nuevo");
  await page.click(".sheet .action >> text=Desde un bosquejo");
  await page.fill(".sheet textarea", BOSQUEJO);
  await page.screenshot({ path: `${OUTDIR}/bosquejo-6-pegar-vertical.png` });
  await page.click(".sheet .action.primary");
  await page.waitForSelector("#editor h2");
  await page.screenshot({ path: `${OUTDIR}/bosquejo-7-editor-vertical.png` });
  await page.click('[data-rtab="discurso"]');
  await page.click('[data-cmd="reparto"]');
  await page.waitForSelector(".sheet .rep-parte");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUTDIR}/bosquejo-8-reparto-vertical.png` });
  ok("En vertical la hoja cabe y los botones miden 44 px o más", await page.evaluate(() => {
    const h = document.querySelector(".sheet").getBoundingClientRect();
    return h.right <= innerWidth + 1 && [...document.querySelectorAll(".sheet .rep-paso")].every((b) => b.getBoundingClientRect().width >= 43 && b.getBoundingClientRect().height >= 43);
  }));
  await ctx.close();
}

await browser.close();
ok("Sin errores en la consola", errors.length === 0, errors.slice(0, 3).join(" | "));
const fallos = results.filter((r) => !r.pass);
console.log(`\n${results.length - fallos.length}/${results.length} pruebas superadas`);
process.exit(fallos.length ? 1 : 0);
