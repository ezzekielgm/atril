// El lápiz en el lienzo (sin Apple Pencil de verdad: eventos sintéticos de tipo «pen» con varios puntos agrupados por evento,
// como los que entrega Safari en el iPad). Se comprueba:
//  - el trazo se ve MIENTRAS se escribe (canvas vivo, en el mismo evento) y al levantar el lápiz pasa al SVG sin saltos,
//  - los puntos que entrega el lápiz y la línea guardada no se separan más de 0,25 (la letra pequeña no se deforma),
//  - con el lápiz apoyado, el dedo mueve la hoja y no dibuja; el lápiz nunca se corta (touch-action: none).
// Uso: como e2e.mjs (con dist/ servido en el puerto 8080). Deja capturas en test/out/.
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

// ----- geometría (en unidades del dibujo) -----
function letraE(x0, y0, alto, paso) {
  const r = alto / 2, base = [[x0 - r, y0], [x0 + r, y0]];
  for (let t = 0; t <= 4.9; t += 0.02) base.push([x0 + r * Math.cos(t), y0 - r * Math.sin(t)]);
  const res = [base[0]]; let u = base[0];
  for (const q of base.slice(1)) while (Math.hypot(q[0] - u[0], q[1] - u[1]) >= paso) { const d = Math.hypot(q[0] - u[0], q[1] - u[1]), k = paso / d; u = [u[0] + (q[0] - u[0]) * k, u[1] + (q[1] - u[1]) * k]; res.push(u); }
  return res;
}
function curva(d) { // «M x,y Q cx,cy x,y Q …» → puntos muestreados
  const n = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), pts = [];
  let x = n[0], y = n[1], i = 2; pts.push([x, y]);
  while (i + 3 < n.length + 0 && i + 3 <= n.length - 1 + 0) {
    const [cx, cy, x1, y1] = [n[i], n[i + 1], n[i + 2], n[i + 3]]; i += 4;
    for (let k = 1; k <= 10; k++) { const u = k / 10; pts.push([(1 - u) ** 2 * x + 2 * u * (1 - u) * cx + u * u * x1, (1 - u) ** 2 * y + 2 * u * (1 - u) * cy + u * u * y1]); }
    x = x1; y = y1;
  }
  return pts;
}
const dSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const dLinea = (p, l) => { let m = Infinity; for (let i = 0; i + 1 < l.length; i++) m = Math.min(m, dSeg(p, l[i], l[i + 1])); return m; };

const browser = await pw.chromium.launch();
const errors = [];
async function sesion(viewport, nombre) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA, locale: "es-ES" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(URL);
  await page.waitForSelector("#view-home:not([hidden])");
  await page.evaluate(() => localStorage.setItem("atril.lienzoSuave", "0")); // estas pruebas miden la geometría pura; el suavizado se prueba aparte
  await page.click('[data-tab="notes"]');
  await page.click("#nota-mano");
  await page.waitForSelector(".lienzo .lz-svg");
  await page.evaluate(() => localStorage.setItem("atril.lienzoModo", "tinta"));
  if ((await page.getAttribute(".lienzo [data-m=tinta]", "aria-pressed")) !== "true") await page.click(".lienzo [data-m=tinta]");
  return { ctx, page };
}

// ============ iPad en horizontal: una «e» pequeña escrita con el lápiz ============
{
  const { ctx, page } = await sesion({ width: 1080, height: 810 }, "horizontal");
  const caja = await page.$eval(".lienzo .lz-svg", (s) => { const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
  const u = caja.w / 1000; // píxeles de pantalla por unidad del dibujo
  ok("El trazo del lápiz no depende del desplazamiento del navegador (touch-action: none)", await page.evaluate(() => getComputedStyle(document.querySelector(".lienzo .lz-svg")).touchAction === "none"));
  const e1 = letraE(120, 120, 12, 0.5).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  // Se escribe con pointermove que traen varios puntos agrupados (getCoalescedEvents), como el lápiz a 240 Hz
  const grupo = 4;
  const vivo = await page.evaluate(({ pts, caja, u, grupo }) => {
    const svg = document.querySelector(".lienzo .lz-svg");
    const at = ([x, y]) => ({ clientX: caja.x + x * u, clientY: caja.y + y * u, pressure: 0.3 + 0.2 * Math.sin(x / 5), pointerType: "pen", pointerId: 5 });
    const ev = (tipo, p, extra = {}) => { const e = new PointerEvent(tipo, { ...at(p), bubbles: true, cancelable: true, isPrimary: true, button: 0 }); Object.defineProperty(e, "pressure", { value: at(p).pressure }); for (const [k, v] of Object.entries(extra)) Object.defineProperty(e, k, { value: v }); return e; };
    svg.dispatchEvent(ev("pointerdown", pts[0]));
    let enVivo = 0, nuevosSvg = document.querySelectorAll(".lienzo .lz-svg g:not(.lz-pauta) path").length;
    for (let i = 1; i < pts.length; i += grupo) {
      const trozo = pts.slice(i, i + grupo);
      svg.dispatchEvent(ev("pointermove", trozo[trozo.length - 1], { getCoalescedEvents: () => trozo.map((p) => at(p)) }));
      if (i === 1 + grupo * 20) { // a mitad del trazo: ya se ve en el canvas, todavía no en el SVG
        const c = document.querySelector(".lienzo canvas.lz-vivo"), g = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        for (let k = 3; k < g.length; k += 4) if (g[k] > 0) enVivo++;
        nuevosSvg = document.querySelectorAll(".lienzo .lz-svg g:not(.lz-pauta) path").length;
      }
    }
    svg.dispatchEvent(ev("pointerup", pts[pts.length - 1]));
    const c = document.querySelector(".lienzo canvas.lz-vivo"), g = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let despues = 0; for (let k = 3; k < g.length; k += 4) if (g[k] > 0) despues++;
    return { enVivo, svgAMitad: nuevosSvg, canvasDespues: despues, paths: document.querySelectorAll(".lienzo .lz-svg g:not(.lz-pauta) path").length };
  }, { pts: e1, caja, u, grupo });
  ok("Mientras se escribe, el trazo ya se ve en el canvas (sin esperar al SVG ni al siguiente fotograma)", vivo.enVivo > 100 && vivo.svgAMitad === 0, JSON.stringify(vivo));
  ok("Al levantar el lápiz el trazo pasa al SVG (unos pocos path: uno por cada ancho) y el canvas queda vacío", vivo.paths >= 1 && vivo.paths <= 12 && vivo.canvasDespues === 0, JSON.stringify(vivo));
  const guardado = await page.evaluate(() => {
    const ps = [...document.querySelectorAll(".lienzo .lz-svg g:not(.lz-pauta) path")];
    return { d: ps.map((p) => p.getAttribute("d")), w: ps.map((p) => Number(p.getAttribute("stroke-width"))) };
  });
  // La línea pintada frente a los puntos del lápiz
  const lineaPintada = guardado.d.flatMap((d) => curva(d));
  const aLinea = Math.max(...e1.map((p) => dLinea(p, lineaPintada))), aPuntos = Math.max(...lineaPintada.map((p) => dLinea(p, e1)));
  ok("La «e» pequeña (12 unidades) conserva la forma: la línea pasa a menos de 0,25 de cada punto del lápiz", aLinea < 0.25 && aPuntos < 0.25, `${aLinea.toFixed(2)} / ${aPuntos.toFixed(2)}`);
  ok("El ancho de la línea es fino (≤ 1,5 unidades, unos 1,5 px)", guardado.w.every((w) => w > 0.5 && w <= 1.5), guardado.w.join(", "));
  // Con el lápiz ya visto, el dedo no dibuja: mueve la hoja
  await page.click(".lienzo .lz-grupo >> text=Más espacio");
  await page.click(".lienzo .lz-grupo >> text=Más espacio");
  const dedo = await page.evaluate(({ caja }) => {
    const svg = document.querySelector(".lienzo .lz-svg"), hoja = document.querySelector(".lienzo .lz-hoja");
    hoja.scrollTop = 0;
    const antes = document.querySelectorAll(".lienzo .lz-svg g:not(.lz-pauta) path").length;
    const ev = (tipo, y) => svg.dispatchEvent(new PointerEvent(tipo, { pointerId: 8, pointerType: "touch", clientX: caja.x + 300, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
    ev("pointerdown", caja.y + 500); ev("pointermove", caja.y + 420); ev("pointermove", caja.y + 360); ev("pointerup", caja.y + 360);
    return { desplazado: hoja.scrollTop, trazos: document.querySelectorAll(".lienzo .lz-svg g:not(.lz-pauta) path").length - antes, max: hoja.scrollHeight - hoja.clientHeight };
  }, { caja });
  ok("Con el lápiz apoyado, el dedo desplaza la hoja y no pinta", dedo.desplazado > 100 && dedo.trazos === 0, JSON.stringify(dedo));
  // Una segunda palabra con varios trazos seguidos y deshacer
  await page.evaluate(() => { document.querySelector(".lienzo .lz-hoja").scrollTop = 0; });
  await page.click(".lienzo .lz-hecho");
  await page.waitForSelector("#view-editor:not([hidden]) #editor figure.dibujo");
  const datos = await page.evaluate(() => JSON.parse(document.querySelector("#editor figure.dibujo").getAttribute("data-dibujo")));
  ok("Se guardan todos los puntos que dio el lápiz (sin perder ninguno por el filtro de repetidos)", datos.t[0].p.length / 3 >= e1.length - 2 && datos.t[0].q === 1, `${datos.t[0].p.length / 3} de ${e1.length}`);
  await page.screenshot({ path: `${OUTDIR}/lapiz-horizontal.png` });
  // Ampliación de la letra, como se vería en el iPad (2×)
  await page.evaluate(() => document.querySelector("#editor figure.dibujo").scrollIntoView());
  const fig = await page.$("#editor figure.dibujo");
  await fig.screenshot({ path: `${OUTDIR}/lapiz-letra-horizontal.png` });
  await ctx.close();
}

// ============ iPad en vertical: varias letras y un trazo largo ============
{
  const { ctx, page } = await sesion({ width: 810, height: 1080 }, "vertical");
  const caja = await page.$eval(".lienzo .lz-svg", (s) => { const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
  const u = caja.w / 1000;
  await page.evaluate(({ caja, u, letras }) => {
    const svg = document.querySelector(".lienzo .lz-svg");
    let id = 20;
    for (const pts of letras) {
      id++;
      const at = ([x, y]) => ({ clientX: caja.x + x * u, clientY: caja.y + y * u, pointerType: "pen", pointerId: id });
      const ev = (t, p) => { const e = new PointerEvent(t, { ...at(p), bubbles: true, cancelable: true, isPrimary: true, button: 0 }); Object.defineProperty(e, "pressure", { value: 0.35 }); return e; };
      svg.dispatchEvent(ev("pointerdown", pts[0]));
      for (let i = 1; i < pts.length; i += 3) { const t = pts.slice(i, i + 3); const e = ev("pointermove", t[t.length - 1]); Object.defineProperty(e, "getCoalescedEvents", { value: () => t.map(at) }); svg.dispatchEvent(e); }
      svg.dispatchEvent(ev("pointerup", pts[pts.length - 1]));
    }
  }, { caja, u, letras: [0, 1, 2, 3, 4, 5].map((k) => letraE(100 + k * 22, 110, 13, 0.55)) });
  ok("Seis letras seguidas con el lápiz en vertical: seis trazos", (await page.$$(".lienzo .lz-svg g:not(.lz-pauta) path")).length >= 6);
  await page.screenshot({ path: `${OUTDIR}/lapiz-vertical.png` });
  await ctx.close();
}

// ============ Lo que contó Ezequiel (29/11): el lápiz «solo si pongo la punta de cierta manera», la mano apoyada pinta, se corta ============
{
  const { ctx, page } = await sesion({ width: 1080, height: 810 });
  const caja = await page.$eval(".lienzo .lz-svg", (s) => { const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
  const ev = (tipo, o) => page.evaluate(({ tipo, o, caja }) => {
    const svg = document.querySelector(".lienzo .lz-svg");
    const e = new PointerEvent(tipo, { pointerId: o.id, pointerType: o.tipo, clientX: caja.x + o.x, clientY: caja.y + o.y, bubbles: true, cancelable: true, isPrimary: true, button: 0, buttons: tipo === "pointerup" ? 0 : 1 });
    Object.defineProperty(e, "pressure", { value: o.p ?? 0.4 });
    for (const k of ["tiltX", "tiltY", "altitudeAngle", "azimuthAngle"]) if (o[k] != null) Object.defineProperty(e, k, { value: o[k] });
    svg.dispatchEvent(e);
  }, { tipo, o, caja });
  const trazos = () => page.$$eval(".lienzo .lz-svg g:not(.lz-pauta) path", (ps) => ps.length);
  ok("Al principio el botón «Solo lápiz» está apagado (sin lápiz visto, el dedo pinta)", (await page.getAttribute(".lienzo .lz-solo", "aria-pressed")) === "false");
  // La palma toca primero (como toque) y empieza un trazo; después llega el lápiz: el lápiz manda y la palma se descarta
  await ev("pointerdown", { id: 3, tipo: "touch", x: 500, y: 300 }); await ev("pointermove", { id: 3, tipo: "touch", x: 520, y: 330 });
  for (let i = 0; i < 12; i++) await ev(i ? "pointermove" : "pointerdown", { id: 9, tipo: "pen", x: 100 + i * 6, y: 100 + (i % 3) * 2, p: i === 0 ? 0 : 0.35 }); // presión 0 al empezar
  await ev("pointerup", { id: 9, tipo: "pen", x: 172, y: 102 });
  await ev("pointerup", { id: 3, tipo: "touch", x: 520, y: 330 });
  const pintado = await page.$$eval(".lienzo .lz-svg g:not(.lz-pauta) path", (ps) => ps.map((p) => ({ d: p.getAttribute("d"), w: Number(p.getAttribute("stroke-width")) })));
  ok("Con la palma ya apoyada, el lápiz empieza igualmente su trazo; el de la palma no queda", pintado.length >= 1 && pintado.every((x) => parseFloat(x.d.slice(1)) < 200), JSON.stringify(pintado).slice(0, 120));
  ok("Presión 0 al empezar (algunos lápices): no sale ancho raro ni NaN", pintado.every((x) => x.w > 0.5 && x.w < 2 && !/NaN/.test(x.d)), String(pintado[0] && pintado[0].w));
  ok("Al ver el lápiz, «Solo lápiz» se enciende solo y se recuerda para la próxima vez", (await page.getAttribute(".lienzo .lz-solo", "aria-pressed")) === "true" && (await page.evaluate(() => localStorage.getItem("atril.lapizVisto"))) === "1");
  // Ahora la palma no pinta: mueve la hoja
  const antes = (await trazos());
  await ev("pointerdown", { id: 4, tipo: "touch", x: 600, y: 300 }); await ev("pointermove", { id: 4, tipo: "touch", x: 600, y: 250 }); await ev("pointerup", { id: 4, tipo: "touch", x: 600, y: 250 });
  ok("Con «Solo lápiz», un dedo o la palma no pintan", (await trazos()) === antes);
  // Cancelar el toque a mitad (el sistema, Escribir a mano…): el trazo se guarda y el siguiente se puede escribir
  for (let i = 0; i < 8; i++) await ev(i ? "pointermove" : "pointerdown", { id: 10, tipo: "pen", x: 100 + i * 5, y: 200 });
  await ev("pointercancel", { id: 10, tipo: "pen", x: 135, y: 200 });
  ok("Si el sistema cancela el toque, el trazo se guarda tal como iba", (await trazos()) === antes + 1);
  for (let i = 0; i < 8; i++) await ev(i ? "pointermove" : "pointerdown", { id: 11, tipo: "pen", x: 100 + i * 5, y: 260 });
  await ev("pointerup", { id: 11, tipo: "pen", x: 135, y: 260 });
  ok("…y el siguiente trazo con el lápiz se puede escribir (no se queda atascado)", (await trazos()) === antes + 2);
  // «Solo lápiz» apagado: el dedo vuelve a pintar
  await page.click(".lienzo .lz-solo");
  await ev("pointerdown", { id: 5, tipo: "touch", x: 300, y: 400 }); await ev("pointermove", { id: 5, tipo: "touch", x: 330, y: 410 }); await ev("pointermove", { id: 5, tipo: "touch", x: 360, y: 400 }); await ev("pointerup", { id: 5, tipo: "touch", x: 360, y: 400 });
  ok("Apagando «Solo lápiz», el dedo vuelve a pintar", (await trazos()) === antes + 3);
  await page.click(".lienzo .lz-solo");
  // Diagnóstico
  await page.click(".lienzo >> text=Diagnóstico");
  await ev("pointerdown", { id: 12, tipo: "pen", x: 100, y: 300, p: 0.31, tiltX: 20, tiltY: -10, altitudeAngle: 0.9, azimuthAngle: 2.1 });
  await ev("pointermove", { id: 12, tipo: "pen", x: 130, y: 300, p: 0.5, tiltX: 20, tiltY: -10, altitudeAngle: 0.9 });
  await ev("pointerup", { id: 12, tipo: "pen", x: 130, y: 300 });
  await ev("pointerdown", { id: 6, tipo: "touch", x: 700, y: 300 }); await ev("pointerup", { id: 6, tipo: "touch", x: 700, y: 300 });
  const d = await page.textContent(".lz-diag");
  ok("El diagnóstico enseña tipo de puntero, presión, inclinación y altitud de cada toque", /pen #12/.test(d) && /presión 0\.31/.test(d) && /inclinación 20°\/-10°/.test(d) && /altitud 0\.90/.test(d), d.split("\n").slice(0, 6).join(" ¦ "));
  ok("…cuenta los toques, los cancelados y los ignorados, y dice por qué se ignora uno", /CANCEL lápiz 1/.test(d) && /CANCEL dedo 0/.test(d) && /ignorados [1-9]/.test(d) && /dedo: mueve la hoja, no pinta/.test(d));
  ok("…y se puede copiar para mandarlo", await page.isVisible(".lz-diag-caja >> text=Copiar"));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUTDIR}/lapiz-diagnostico.png` });
  await ctx.close();
}

// ============ Datos reales de Ezequiel (30/11): coordenadas redondeadas, rebote del lápiz, suavizado elegible ============
{
  const ctx = await browser.newContext({ viewport: { width: 1080, height: 810 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: UA, locale: "es-ES" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForSelector("#view-home:not([hidden])");
  await page.evaluate(() => localStorage.setItem("atril.lienzoModo", "tinta"));
  await page.click('[data-tab="notes"]');
  await page.click("#nota-mano");
  await page.waitForSelector(".lienzo .lz-svg");
  if ((await page.getAttribute(".lienzo [data-m=tinta]", "aria-pressed")) !== "true") await page.click(".lienzo [data-m=tinta]");
  ok("Hay un «Suavizado» de tres niveles y, de serie, está en «Medio»", (await page.getAttribute(".lienzo [data-sv='1']", "aria-pressed")) === "true" && (await page.$$(".lienzo [data-sv]")).length === 3);
  const caja = await page.$eval(".lienzo .lz-svg", (s) => { const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
  const u = caja.w / 1000;
  // Una «e» de 14 unidades con las coordenadas REDONDEADAS A PÍXELES ENTEROS (lo que se sospecha que entrega Safari con el lápiz)
  const verdad = (x0, y0) => letraE(x0, y0, 14, 0.4);
  const escribe = (pts, id) => page.evaluate(({ pts, caja, u, id }) => {
    const svg = document.querySelector(".lienzo .lz-svg");
    const at = ([x, y]) => ({ clientX: Math.round(caja.x + x * u), clientY: Math.round(caja.y + y * u), pointerType: "pen", pointerId: id });
    const ev = (t, p) => { const e = new PointerEvent(t, { ...at(p), bubbles: true, cancelable: true, isPrimary: true, button: 0 }); Object.defineProperty(e, "pressure", { value: 0.12 }); return e; };
    svg.dispatchEvent(ev("pointerdown", pts[0]));
    for (let i = 1; i < pts.length; i += 4) { const g = pts.slice(i, i + 4); const e = ev("pointermove", g[g.length - 1]); Object.defineProperty(e, "getCoalescedEvents", { value: () => g.map(at) }); svg.dispatchEvent(e); }
    svg.dispatchEvent(ev("pointerup", pts[pts.length - 1]));
  }, { pts, caja, u, id });
  const rastro = async () => page.$$eval(".lienzo .lz-svg g:not(.lz-pauta) path", (ps) => ps.map((p) => p.getAttribute("d")));
  const errorDe = (ds, truth) => Math.max(...ds.flatMap((d) => curva(d)).map((p) => dLinea(p, truth)));
  // nivel «Nada» y nivel «Medio» sobre la misma letra
  await page.click(".lienzo [data-sv='0']");
  const e0 = verdad(150, 120); await escribe(e0, 31);
  const r0 = await rastro();
  await page.click(".lienzo [data-sv='1']");
  const e1 = verdad(150, 220); await escribe(e1, 32);
  const r1 = (await rastro()).slice(r0.length);
  const err0 = errorDe(r0, e0), err1 = errorDe(r1, e1);
  ok("Con coordenadas enteras, el suavizado «Medio» acerca la letra a la forma verdadera (menos error que «Nada»)", err1 < err0, `Nada ${err0.toFixed(2)} → Medio ${err1.toFixed(2)} unidades`);
  ok("…sin deformar la letra pequeña (error máximo < 1,2 unidades en una «e» de 14)", err1 < 1.2, err1.toFixed(2));
  // El diagnóstico mide lo que llega del lápiz
  await page.click(".lienzo >> text=Diagnóstico");
  await escribe(verdad(150, 320), 33);
  const d = await page.textContent(".lz-diag");
  ok("El diagnóstico dice si las coordenadas llegan enteras, la separación entre puntos, los saltos y si la presión es plana", /coordenadas enteras 100%/.test(d) && /separación media/.test(d) && /salto máx/.test(d) && /presión 0\.12–0\.12 \(PLANA\)/.test(d), d.split("\n")[3]);
  // Rebote: otro toque casi en el mismo sitio, enseguida y sin moverse, no es un trazo
  const antes = (await rastro()).length;
  await page.evaluate(({ caja, u }) => {
    const svg = document.querySelector(".lienzo .lz-svg");
    const ev = (t, x, y, id) => { const e = new PointerEvent(t, { pointerId: id, pointerType: "pen", clientX: caja.x + x * u, clientY: caja.y + y * u, bubbles: true, cancelable: true, isPrimary: true, button: 0 }); Object.defineProperty(e, "pressure", { value: 0.12 }); return e; };
    const fin = [150 + 7, 320];
    svg.dispatchEvent(ev("pointerdown", ...fin, 41));
    for (let i = 1; i < 6; i++) svg.dispatchEvent(ev("pointermove", fin[0] + i * 4, fin[1] + i, 41));
    svg.dispatchEvent(ev("pointerup", fin[0] + 20, fin[1] + 5, 41));
    // rebote 18 ms después, junto al final, sin moverse
    window.__rebote = new Promise((res) => setTimeout(() => {
      svg.dispatchEvent(ev("pointerdown", fin[0] + 20.5, fin[1] + 5.5, 42));
      setTimeout(() => { svg.dispatchEvent(ev("pointerup", fin[0] + 20.5, fin[1] + 5.5, 42)); res(true); }, 100);
    }, 18));
  }, { caja, u });
  await page.evaluate(() => window.__rebote);
  const despues = (await rastro()).length;
  const dg = await page.textContent(".lz-diag");
  ok("Un rebote del lápiz (toque sin moverse, 18 ms después y pegado al anterior) se descarta y se cuenta en el diagnóstico", despues === antes + 1 && /rebotes 1/.test(dg), `${antes} → ${despues}`);
  // Un punto hecho a propósito (pasado un rato) sí se guarda
  await page.waitForTimeout(700);
  await page.evaluate(({ caja, u }) => {
    const svg = document.querySelector(".lienzo .lz-svg");
    const ev = (t, id) => { const e = new PointerEvent(t, { pointerId: id, pointerType: "pen", clientX: caja.x + 400 * u, clientY: caja.y + 500 * u, bubbles: true, cancelable: true, isPrimary: true, button: 0 }); Object.defineProperty(e, "pressure", { value: 0.12 }); return e; };
    svg.dispatchEvent(ev("pointerdown", 43)); svg.dispatchEvent(ev("pointerup", 43));
  }, { caja, u });
  ok("Un punto hecho a propósito (pasado un rato) sí se guarda", (await rastro()).length === despues + 1);
  // Copiar los datos crudos
  await page.click(".lz-diag-caja >> text=Copiar los últimos trazos");
  await page.waitForTimeout(300);
  const copiado = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
  let json = null; try { json = JSON.parse(copiado); } catch {}
  ok("«Copiar los últimos trazos (datos)» deja en el portapapeles los puntos crudos (x, y, ms, presión) para estudiarlos", json && json.trazos && json.trazos.length >= 1 && json.trazos[0].puntos_x_y_ms_presion.length > 10 && json.trazos[0].puntos_x_y_ms_presion[0].length === 4 && json.dpr === 2, copiado.slice(0, 80));
  await ctx.close();
}

await browser.close();
ok("Sin errores en la consola", errors.length === 0, errors.slice(0, 3).join(" | "));
const fallos = results.filter((r) => !r.pass);
console.log(`\n${results.length - fallos.length}/${results.length} pruebas superadas`);
process.exit(fallos.length ? 1 : 0);
