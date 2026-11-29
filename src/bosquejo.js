// Bosquejo de un discurso → discurso por partes (sin DOM; con pruebas en test/bosquejo.test.mjs).
//
// Entra el texto tal como se copia de un bosquejo (de JW Library, de un PDF, de un Word…), con o sin saltos de línea:
//   TÍTULO DE LA PARTE (20 mins.) Frase. Otra frase (Sl 119:160). Pregunta: ¿…? [lee Romanos 2:21] [Pon el video X (1:51)] …
// Sale el HTML del discurso: cada parte es un título «(N min)» y debajo sus puntos:
//   <p class="punto">     una frase del bosquejo, y debajo un párrafo vacío para que escriba lo que va a decir
//   <p class="pregunta">  pregunta al público (se quita «Pregunta:»)
//   <p class="instruccion">  «[Pon el video…]», «[Elogia…]»
//   lo demás (notas suyas, listas numeradas) queda como texto normal.
// Las citas se quedan como texto: el lector las enlaza como en el resto de Atril.

const fmtSeg = (seg) => `${Math.floor(seg / 60)}:${String(Math.round(seg) % 60).padStart(2, "0")}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MAYUS = "A-ZÁÉÍÓÚÜÑ";
const MARCA_PARTE = /\(\s*(\d{1,3}(?:[.,]\d)?)\s*(?:mins?|minutos?)\.?\s*\)/gi;
// Una racha de palabras en mayúsculas justo antes de «(N mins.)» (sin puntos dentro: un punto cierra la frase anterior)
const TITULO = new RegExp(`((?:[¿¡"“«(]?[${MAYUS}0-9][${MAYUS}0-9'’"”»?!,;:()\\-–—/]*\\s+)*[¿¡"“«(]?[${MAYUS}0-9][${MAYUS}0-9'’"”»?!,;:()\\-–—/]*)\\s*$`);
/** Si el título empieza con el final de la frase anterior («4) TÍTULO», «23:1) TÍTULO»: un «)» que no abrió nadie), se quita ese principio. Devuelve [título, cuánto se quitó]. */
function recortarTitulo(t) {
  let prof = 0, ini = 0;
  for (let i = 0; i < t.length; i++) { if (t[i] === "(") prof++; else if (t[i] === ")") { if (prof) prof--; else ini = i + 1; } }
  const resto = t.slice(ini), blancos = resto.length - resto.trimStart().length;
  return [resto.trim(), ini + blancos];
}

const normalizar = (t) => String(t || "").replace(/\r\n?/g, "\n").replace(/[  ​]/g, " ").replace(/[ \t]+/g, " ");

/** Profundidad de corchetes en una posición (para no tomar «[Demostración (3 mins.)]» por el título de una parte). */
function dentroDeCorchetes(texto, pos) {
  let d = 0;
  for (let i = 0; i < pos; i++) { if (texto[i] === "[") d++; else if (texto[i] === "]") d = Math.max(0, d - 1); }
  return d > 0;
}

/** Frases de una línea: parte donde acaba una frase (. ? !) y empieza otra con mayúscula, ¿, ¡ o «[», sin cortar dentro de ( ) ni [ ]. */
export function dividirFrases(linea) {
  const s = linea.trim(), res = [];
  let ini = 0, dp = 0, dc = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(") dp++; else if (c === ")") dp = Math.max(0, dp - 1);
    else if (c === "[") dc++; else if (c === "]") dc = Math.max(0, dc - 1);
    if (dp || dc || !/[.?!]/.test(c)) continue;
    let j = i + 1;
    while (j < s.length && /["”»'’]/.test(s[j])) j++;
    let k = j;
    while (k < s.length && s[k] === " ") k++;
    if (k >= s.length) break;
    if (k === j) continue; // sin espacio: «3.5», «w23.07»…
    if (new RegExp(`[${MAYUS}¿¡\\[]`).test(s[k])) { res.push(s.slice(ini, j).trim()); ini = k; i = k - 1; }
  }
  const resto = s.slice(ini).trim();
  if (resto) res.push(resto);
  return res.filter(Boolean);
}

/** Una frase → {tipo, texto}. */
function clasificar(frase, enPreguntas) {
  let t = frase.trim();
  let etiqueta = false;
  const m = /^(preguntas?)\s*:\s*/i.exec(t);
  if (m) { t = t.slice(m[0].length); etiqueta = true; }
  if (!t) return null;
  if (etiqueta || t.startsWith("¿")) return { tipo: "pregunta", texto: t, sigue: true };
  if (enPreguntas && /^[^.!]*\?\s*(\(|$)/.test(t) && !t.startsWith("[")) return { tipo: "pregunta", texto: t, sigue: true };
  if (t.startsWith("[") && /\]\s*[.)]*\s*$/.test(t)) return { tipo: "instruccion", texto: t, sigue: false };
  return { tipo: "punto", texto: t, sigue: false };
}

const ES_NUMERADA = /^\d{1,2}\s*[.)]\s*[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]/;
const ES_CORTA_SIN_PUNTO = (l) => l.length <= 70 && !/[.?!:;)\]]$/.test(l) && /^[A-ZÁÉÍÓÚÜÑ¿¡0-9]/.test(l);

/** Un trozo de texto (las líneas de una parte) → bloques. */
function bloquesDe(texto) {
  // Un texto copiado de un PDF viene cortado en cada renglón: si una línea no acaba la frase y la siguiente sigue en minúscula, es la misma
  const lineas = [];
  for (const l of texto.split("\n").map((x) => x.trim()).filter(Boolean)) {
    const ant = lineas[lineas.length - 1];
    if (ant && !/[.?!:;»”)\]]$/.test(ant) && /^[a-záéíóúüñ(]/.test(l) && !ES_NUMERADA.test(ant)) lineas[lineas.length - 1] = ant + " " + l;
    else lineas.push(l);
  }
  const bloques = [];
  let enPreguntas = false;
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (ES_NUMERADA.test(l)) {
      let lista = bloques[bloques.length - 1];
      if (!lista || lista.tipo !== "lista") { lista = { tipo: "lista", items: [] }; bloques.push(lista); }
      lista.items.push(l.replace(/^\d{1,2}\s*[.)]\s*/, ""));
      continue;
    }
    // Una línea corta sin punto justo antes de una lista numerada es el título de unas notas suyas
    if (i + 1 < lineas.length && ES_NUMERADA.test(lineas[i + 1]) && ES_CORTA_SIN_PUNTO(l)) { bloques.push({ tipo: "nota", texto: l }); continue; }
    enPreguntas = false;
    for (const f of dividirFrases(l)) {
      const c = clasificar(f, enPreguntas);
      if (!c) continue;
      enPreguntas = c.sigue;
      bloques.push({ tipo: c.tipo, texto: c.texto });
    }
  }
  return bloques;
}

/**
 * Lee un bosquejo. Devuelve {previo: bloques, partes: [{titulo, minutos, bloques}]}.
 * bloque: {tipo: "punto"|"pregunta"|"instruccion"|"nota"} + texto, o {tipo: "lista", items}.
 */
export function parsearBosquejo(entrada) {
  const texto = normalizar(entrada).trim();
  const marcas = [];
  for (const m of texto.matchAll(MARCA_PARTE)) {
    if (dentroDeCorchetes(texto, m.index)) continue;
    const minutos = parseFloat(m[1].replace(",", "."));
    if (!(minutos > 0 && minutos <= 240)) continue;
    // El título: las mayúsculas justo antes (en la misma línea)…
    const ini = texto.lastIndexOf("\n", m.index - 1) + 1;
    const antes = texto.slice(ini, m.index).replace(/\s+$/, "");
    let titulo = "", empieza = m.index;
    const t = TITULO.exec(antes);
    const [rec, quitado] = t ? recortarTitulo(t[1]) : ["", 0];
    if (rec && /[A-ZÁÉÍÓÚÜÑ]{2}/.test(rec)) { titulo = rec; empieza = ini + t.index + quitado; }
    else if (antes.trim() && antes.length <= 90 && !/[.?!]$/.test(antes.trim())) { titulo = antes.trim(); empieza = ini; } // línea corta con el título en minúsculas
    marcas.push({ titulo, minutos, empieza, acaba: m.index + m[0].length });
  }
  if (!marcas.length) return { previo: bloquesDe(texto), partes: [] };
  const previo = bloquesDe(texto.slice(0, marcas[0].empieza));
  const partes = marcas.map((m, k) => ({
    titulo: m.titulo || `Parte ${k + 1}`,
    minutos: m.minutos,
    bloques: bloquesDe(texto.slice(m.acaba, k + 1 < marcas.length ? marcas[k + 1].empieza : texto.length)),
  }));
  return { previo, partes };
}

const NOMBRES_PROPIOS = ["Jehová", "Jesús", "Dios", "Reino", "Biblia", "Cristo", "Satanás", "Betel", "Salomón", "David", "Abrahán"];
/** «EL PRECURSORADO NOS AYUDA» → «El precursorado nos ayuda» (con los nombres propios más comunes en mayúscula). */
export function enMinusculas(t) {
  let r = String(t || "").trim();
  if (r !== r.toUpperCase()) return r;
  r = r.toLowerCase();
  r = r.charAt(0).toUpperCase() + r.slice(1);
  const plegar = (x) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  for (const n of NOMBRES_PROPIOS) r = r.replace(new RegExp(`(^|[^\\p{L}])${plegar(n)}(?![\\p{L}])`, "giu"), (m, a) => a + n);
  return r;
}

/** Minutos para el título: 20 → «20», 4.5 → «4,5». */
export const minutosTexto = (m) => String(Math.round(m * 10) / 10).replace(".", ",");

function htmlBloque(b, { hueco = true } = {}) {
  if (b.tipo === "lista") return `<ol>${b.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
  if (b.tipo === "nota") return `<p><strong>${esc(b.texto)}</strong></p>`;
  const html = `<p class="${b.tipo}">${esc(b.texto)}</p>`;
  return b.tipo === "punto" && hueco ? html + "<p><br></p>" : html;
}

/**
 * El discurso: título opcional (h1), lo de antes de la primera parte, y cada parte con su título «(N min)».
 * Devuelve {html, titulo, minutos (suma), partes: [{titulo, minutos, puntos}], puntos}.
 */
export function bosquejoAHtml(entrada, { titulo = "", respuestaSeg = 0 } = {}) {
  const b = typeof entrada === "string" ? parsearBosquejo(entrada) : entrada;
  const out = [];
  const nombre = titulo.trim() || (b.partes[0] ? enMinusculas(b.partes[0].titulo) : "");
  if (titulo.trim()) out.push(`<h1>${esc(titulo.trim())}</h1>`);
  // Con `respuestaSeg`, detrás de cada pregunta va un bloque «No hablo yo» (respuestas del público) con ese tiempo fijo
  const conRespuestas = (x) => htmlBloque(x) + (respuestaSeg > 0 && x.tipo === "pregunta" ? `<p class="publico">Respuestas del público (${fmtSeg(respuestaSeg)})</p>` : "");
  for (const x of b.previo) out.push(conRespuestas(x));
  for (const p of b.partes) {
    out.push(`<h2>${esc(p.titulo)} (${minutosTexto(p.minutos)} min)</h2>`);
    for (const x of p.bloques) out.push(conRespuestas(x));
  }
  const contar = (bs, tipo) => bs.filter((x) => x.tipo === tipo).length;
  return {
    html: out.join("") || "<p><br></p>",
    titulo: nombre,
    minutos: b.partes.reduce((a, p) => a + p.minutos, 0),
    partes: b.partes.map((p) => ({ titulo: p.titulo, minutos: p.minutos, puntos: contar(p.bloques, "punto"), preguntas: contar(p.bloques, "pregunta"), instrucciones: contar(p.bloques, "instruccion") })),
    puntos: b.partes.reduce((a, p) => a + contar(p.bloques, "punto"), 0) + contar(b.previo, "punto"),
    preguntas: b.partes.reduce((a, p) => a + p.bloques.filter((x) => x.tipo === "pregunta").length, 0),
    instrucciones: b.partes.reduce((a, p) => a + p.bloques.filter((x) => x.tipo === "instruccion").length, 0),
  };
}
