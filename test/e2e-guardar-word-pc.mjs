// «Guardar como Word» en el programa del ordenador: dónde queda el archivo, «Guardar como Word en otra carpeta…» (Ctrl+Mayús+S),
// la línea «Word en el ordenador» del panel y el aviso de la web. El programa se simula (window.__TAURI_INTERNALS__): no hace falta Tauri.
// Uso: como e2e.mjs (con dist/ servido en el puerto 8080).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/npm-tools/node_modules/playwright"); }
const URL = process.env.ATRIL_URL || "http://localhost:8080/";
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond }); console.log(`${cond ? "✔" : "✘"} ${name}${extra ? " — " + extra : ""}`); };

const browser = await pw.chromium.launch();
const errors = [];
const HTML = "<h2>Parte (5 min)</h2><p>Un texto cualquiera para el discurso.</p>";

// ============ Programa del ordenador (simulado) ============
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-ES" });
  await ctx.addInitScript(() => {
    window.__llamadas = [];
    window.__eligeRuta = "C:\\Users\\Ezequiel\\Documentos\\Discursos\\Nuevo.docx";
    window.__TAURI_INTERNALS__ = {
      invoke: async (cmd, args) => {
        window.__llamadas.push({ cmd, ruta: args && args.ruta, nombre: args && args.nombre });
        if (cmd === "guardar_como") return window.__eligeRuta;
        if (cmd === "fecha_archivo") return 1;
        if (cmd === "archivos_pendientes") return [];
        if (cmd === "version_app") return "99.0.0"; // nunca más vieja que la última publicación: si no, sale el aviso de versión nueva
        return null;
      },
    };
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForSelector("#view-home:not([hidden])");
  await page.evaluate(async (html) => { await window.__atril.store.put("docs", { id: "d1", title: "Mi discurso", html, created: 1, updated: 1 }); }, HTML);
  await page.goto(URL + "#/leer/docs/d1");
  await page.waitForSelector("#reader-content h2");
  await page.waitForSelector("#inspector");

  // El panel dice que aún no se ha guardado y ofrece guardarlo
  await page.waitForFunction(() => document.querySelector("#insp-word") && !document.querySelector("#insp-word").hidden && document.querySelector("#insp-word").textContent.includes("Aún no"));
  ok("Antes de guardar, el panel dice «Word en el ordenador: aún no se ha guardado» y ofrece «Guardar como Word…»", (await page.textContent("#insp-word")).includes("Word en el ordenador") && await page.isVisible("#insp-otra-carpeta"));

  // Primera vez: pregunta dónde (no tiene ruta)
  await page.evaluate(() => window.__atril.exportWord("docs", { id: "d1", title: "Mi discurso", html: "<p>hola</p>" }));
  await page.waitForTimeout(300);
  const tras1 = await page.evaluate(() => ({ llamadas: window.__llamadas.filter((l) => l.cmd === "guardar_como" || l.cmd === "guardar_archivo").map((l) => l.cmd), aviso: document.querySelector(".toast") && document.querySelector(".toast").textContent }));
  ok("La primera vez abre la ventana de Windows para elegir dónde", tras1.llamadas.join() === "guardar_como", tras1.llamadas.join());
  ok("El aviso dice la ruta ENTERA donde ha quedado y ofrece «Ver carpeta»", /C:\\Users\\Ezequiel\\Documentos\\Discursos\\Nuevo\.docx/.test(tras1.aviso || "") && /Ver carpeta/.test(tras1.aviso || ""), tras1.aviso);
  // El aviso dura más de 5 s
  await page.waitForTimeout(7000);
  ok("El aviso sigue a los 7 s (antes duraba 5)", await page.evaluate(() => !!document.querySelector(".toast") && document.querySelector(".toast").textContent.includes("Nuevo.docx")));
  // El panel enseña la ruta con «Ver carpeta»
  await page.waitForSelector("#insp-ruta");
  ok("El panel del discurso enseña «Word en el ordenador» con la ruta entera", (await page.textContent("#insp-ruta")) === "C:\\Users\\Ezequiel\\Documentos\\Discursos\\Nuevo.docx");
  await page.click("#insp-ver-carpeta");
  ok("«Ver carpeta» del panel abre esa carpeta", await page.evaluate(() => window.__llamadas.some((l) => l.cmd === "mostrar_en_carpeta" && l.ruta === "C:\\Users\\Ezequiel\\Documentos\\Discursos\\Nuevo.docx")));

  // Segunda vez: escribe encima, sin preguntar
  await page.evaluate(() => { window.__llamadas.length = 0; });
  const item = await page.evaluate(() => window.__atril.store.get("docs", "d1"));
  await page.evaluate((it) => window.__atril.exportWord("docs", it), item);
  await page.waitForTimeout(300);
  ok("Si ya tiene Word, «Guardar como Word» escribe encima sin preguntar (y lo dice con la ruta)", await page.evaluate(() => window.__llamadas.some((l) => l.cmd === "guardar_archivo") && !window.__llamadas.some((l) => l.cmd === "guardar_como") && document.querySelector(".toast").textContent.includes("Nuevo.docx")));

  // «Guardar como Word en otra carpeta…» (Archivo y Ctrl+Mayús+S): pregunta siempre
  await page.evaluate(() => { window.__llamadas.length = 0; window.__eligeRuta = "D:\\Otra\\Copia.docx"; });
  await page.click("#menubar >> text=Archivo");
  const hayItem = await page.isVisible('#menubar [role="menu"] >> text=Guardar como Word en otra carpeta') .catch(() => false);
  const textoMenu = await page.evaluate(() => document.body.innerText.includes("Guardar como Word en otra carpeta…") && document.body.innerText.includes("Ctrl+Mayús+S"));
  ok("En Archivo hay «Guardar como Word en otra carpeta…» con su atajo Ctrl+Mayús+S", textoMenu, String(hayItem));
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Shift+S");
  await page.waitForTimeout(500);
  const otra = await page.evaluate(() => ({ cmds: window.__llamadas.map((l) => l.cmd), aviso: document.querySelector(".toast") && document.querySelector(".toast").textContent }));
  ok("Ctrl+Mayús+S abre la ventana para elegir carpeta aunque ya tuviera Word, y no escribe encima", otra.cmds.includes("guardar_como") && !otra.cmds.includes("guardar_archivo"), otra.cmds.join());
  ok("…y el aviso y el panel pasan a la carpeta nueva", /D:\\Otra\\Copia\.docx/.test(otra.aviso || ""));
  await page.waitForFunction(() => document.querySelector("#insp-ruta") && document.querySelector("#insp-ruta").textContent === "D:\\Otra\\Copia.docx", null, { timeout: 4000 }).then(() => ok("El panel enseña la ruta nueva", true)).catch(async () => ok("El panel enseña la ruta nueva", false, await page.textContent("#insp-word")));
  // Desde el editor también
  await page.evaluate(() => { window.__llamadas.length = 0; });
  await page.goto(URL + "#/editar/docs/d1");
  await page.waitForSelector("#editor h2");
  await page.click("#editor");
  await page.keyboard.press("Control+Shift+S");
  await page.waitForTimeout(600);
  ok("En el editor, Ctrl+Mayús+S también pregunta dónde", await page.evaluate(() => window.__llamadas.some((l) => l.cmd === "guardar_como")));
  await ctx.close();
}

// ============ Navegador (sin el programa): aviso de descarga ============
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "es-ES", acceptDownloads: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForSelector("#view-home:not([hidden])");
  await page.evaluate(async (html) => { await window.__atril.store.put("docs", { id: "d2", title: "Otro", html, created: 1, updated: 1 }); }, HTML);
  await page.goto(URL + "#/leer/docs/d2");
  await page.waitForSelector("#reader-content h2");
  await page.evaluate(() => window.__atril.exportWord("docs", { id: "d2", title: "Otro", html: "<p>hola</p>" }));
  await page.waitForSelector(".sheet >> text=Word listo");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click(".sheet .action.primary")]);
  await page.waitForTimeout(300);
  const aviso = await page.textContent(".toast");
  ok("En el navegador, tras descargar dice claramente que está en la carpeta de descargas (Descargas)", /Descargado: «Otro\.docx»/.test(aviso) && /carpeta de descargas/.test(aviso) && /Descargas/.test(aviso) && dl.suggestedFilename() === "Otro.docx", aviso);
  await ctx.close();
}

await browser.close();
ok("Sin errores en la consola", errors.length === 0, errors.slice(0, 3).join(" | "));
const fallos = results.filter((r) => !r.pass);
console.log(`\n${results.length - fallos.length}/${results.length} pruebas superadas`);
process.exit(fallos.length ? 1 : 0);
