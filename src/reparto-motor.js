// Reparto del tiempo de un discurso por partes y por puntos (sin DOM; lo usan tiempo.js, reparto.js y las pruebas).
//
// Cómo se guarda el tiempo (sin romper lo de antes ni el Word de ida y vuelta, que solo lleva texto):
//  - Una PARTE lleva sus minutos en el título, como siempre: «(20 min)», «(4,5 min)». Con medios minutos se llega a pasos de 30 s.
//  - Un PUNTO (párrafo con clase «punto» o «pregunta», o una instrucción) lleva su tiempo al final de su texto: «… (1:30)».
//    Si no lleva nada, es «automático»: se reparte lo que queda de la parte a partes iguales.
//  - Un VÍDEO («[Pon el vídeo … (1:51)]») cuenta con su duración fija, que ya está en su texto.
// Todo es texto: el Word lo conserva tal cual y la app lo lee y lo escribe sin necesitar nada más.

export const PASO = 30;        // segundos que mueven los botones − y +
export const MIN_UNIDAD = 15;  // un punto no baja de esto
export const MIN_PARTE = 30;   // una parte no baja de esto
export const SEG_PUBLICO = 60; // lo que dura un bloque «No hablo yo» sin tiempo escrito
export const GRANO = 5;        // los repartos automáticos van de 5 en 5 segundos

export const MARCA = /\s*\((\d{1,3}):(\d{2})\)\s*$/;
// Una marca «(1:30)» fuera de corchetes, esté donde esté (si se escribe detrás de ella, sigue siendo la marca del punto)
const MARCA_EN = /\s*\((\d{1,3}):(\d{2})\)/g;
/** Las marcas «(m:ss)» de un texto que no van dentro de [corchetes]: [{index, length, seg}]. */
export function marcasEn(texto) {
  const t = String(texto || ""), res = [];
  let prof = 0, k = 0;
  for (const m of t.matchAll(MARCA_EN)) {
    for (; k < m.index; k++) { if (t[k] === "[") prof++; else if (t[k] === "]") prof = Math.max(0, prof - 1); }
    if (prof === 0 && Number(m[2]) < 60) res.push({ index: m.index, length: m[0].length, seg: Number(m[1]) * 60 + Number(m[2]) });
  }
  return res;
}
/** m:ss */
export const fmt = (seg) => { const s = Math.max(0, Math.round(seg)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
/** Segundos de la marca «(1:30)» del final del texto de un punto, o null. */
export function marcaDe(texto) {
  const m = marcasEn(texto);
  return m.length ? m[m.length - 1].seg : null;
}
export function sinMarca(texto) {
  let t = String(texto || "");
  for (const m of marcasEn(t).reverse()) t = t.slice(0, m.index) + t.slice(m.index + m.length);
  return t;
}
/** Duración (segundos) de un vídeo anunciado en una instrucción: «[Pon el video Las buenas noticias (1:51)]». */
export function duracionVideo(texto) {
  const t = String(texto || "");
  if (!/\bv[ií]deo\b/i.test(t)) return null;
  const m = /\(\s*(\d{1,2}):(\d{2})\s*\)/.exec(t);
  return m && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * ¿Qué es este bloque dentro del reparto? null (texto propio, lo que escribe él), o
 * {tipo: "punto" | "pregunta" | "instruccion" | "video" | "publico", fijo: segundos | null}. Un vídeo y un bloque «publico» («No hablo yo») llevan
 * su tiempo fijo: es tiempo en el que no habla él.
 * Las instrucciones de solo leer un texto («[lee Romanos 2:21]») no llevan tiempo propio.
 */
export function unidadDeBloque(tag, clase, texto) {
  if (String(tag).toUpperCase() !== "P") return null;
  const cs = String(clase || "").split(/\s+/);
  if (cs.includes("punto")) return { tipo: "punto", fijo: null };
  if (cs.includes("pregunta")) return { tipo: "pregunta", fijo: null };
  // «No hablo yo» (respuestas del público, una demostración…): su tiempo es fijo y es el que lleva escrito al final (1:00 si no lleva ninguno)
  if (cs.includes("publico")) return { tipo: "publico", fijo: marcaDe(texto) || SEG_PUBLICO };
  if (cs.includes("instruccion")) {
    const v = duracionVideo(texto);
    if (v) return { tipo: "video", fijo: v };
    if (/^\s*\[\s*(lee|lea|leer|lean)\b/i.test(texto)) return null;
    return { tipo: "instruccion", fijo: null };
  }
  return null;
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);

/**
 * Reparte `total` entre valores `libres` (números, pueden ser decimales) a pasos de `grano`, sin bajar de `min`;
 * el último se queda lo que sobra para que la suma sea exacta.
 */
export function ajustar(libres, total, { grano = GRANO, min = MIN_UNIDAD } = {}) {
  const n = libres.length;
  if (!n) return [];
  total = Math.max(0, Math.round(total));
  if (total < n * min) { // no cabe lo mínimo: todos iguales, en segundos enteros
    const b = Math.floor(total / n);
    return libres.map((_, i) => (i === n - 1 ? total - b * (n - 1) : b));
  }
  const f = sum(libres) || n;
  const res = libres.map((v) => Math.max(min, Math.round(((sum(libres) ? v : 1) * total / f) / grano) * grano));
  // Ajuste final: lo que falta o sobra, al que más puede dar o recibir (el último, de preferencia)
  let dif = total - sum(res);
  for (let i = n - 1; i >= 0 && dif !== 0; i--) {
    const nuevo = Math.max(min, res[i] + dif);
    dif -= nuevo - res[i];
    res[i] = nuevo;
  }
  return res;
}

/**
 * Segundos de cada punto de una parte de `total` segundos. unidades: [{fijo: seg|null, seg: marca|null, ...}].
 * Los fijos (vídeos) y los marcados se respetan; los automáticos se reparten lo que queda a partes iguales.
 * Devuelve la lista (en el orden de las unidades) y `sobra` = total − suma (negativo: se pasa).
 */
export function tiemposDeParte(unidades, total) {
  const fijos = sum(unidades.map((u) => u.fijo || 0));
  const marcados = sum(unidades.map((u) => (!u.fijo && u.seg != null ? u.seg : 0)));
  const libres = unidades.filter((u) => !u.fijo && u.seg == null);
  const resto = Math.max(0, total - fijos - marcados);
  const auto = libres.length ? ajustar(libres.map(() => 1), resto) : [];
  let a = 0;
  const segs = unidades.map((u) => (u.fijo ? u.fijo : u.seg != null ? u.seg : auto[a++]));
  return { segs, sobra: Math.round(total - sum(segs)) };
}

/**
 * Mueve `delta` segundos de un elemento y compensa con los demás (el total no cambia): si le das, se lo quitas a los
 * siguientes (y luego a los anteriores); si le quitas, se lo das al siguiente. Los fijos no se tocan.
 * segs: números · fijo: [bool] · devuelve los nuevos segs, o null si no se puede (no queda de dónde quitar).
 */
export function mover(segs, fijo, k, delta, min = MIN_UNIDAD) {
  const n = segs.length;
  const minDe = (j) => (Array.isArray(min) ? min[j] : min);
  if (fijo[k] || !delta) return null;
  const r = segs.slice();
  const orden = []; for (let i = 1; i < n; i++) { const j = (k + i) % n; if (!fijo[j]) orden.push(j); }
  if (!orden.length) return null;
  if (delta > 0) {
    let falta = delta, dado = 0;
    for (const j of orden) {
      const cabe = Math.max(0, r[j] - minDe(j)), t = Math.min(falta, cabe);
      r[j] -= t; falta -= t; dado += t;
      if (!falta) break;
    }
    if (!dado) return null;
    r[k] += dado;
  } else {
    const baja = Math.min(-delta, Math.max(0, r[k] - minDe(k)));
    if (!baja) return null;
    r[k] -= baja;
    r[orden[0]] += baja;
  }
  return r;
}

/** Una pregunta que ya tiene debajo su bloque de respuestas solo necesita el tiempo de leerla: pesa menos. */
const pesoBase = (u) => (u.conRespuestas ? 0.4 : 1);
/** «Repartir por igual»: cada pregunta se queda con el tiempo de respuestas del público; el resto, a partes iguales. */
export function repartoIgual(unidades, total, { respuesta = 0 } = {}) {
  return repartoPesos(unidades, total, unidades.map(pesoBase), { respuesta });
}
/** «Según lo que he escrito»: más tiempo a los puntos en los que ha escrito más (cuentan un poco las palabras del propio punto). */
export function repartoEscrito(unidades, total, { respuesta = 0 } = {}) {
  return repartoPesos(unidades, total, unidades.map((u) => ((u.escritas || 0) + 0.35 * (u.palabras || 0) + 1) * (u.conRespuestas ? 0.4 : 1)), { respuesta });
}
function repartoPesos(unidades, total, pesos, { respuesta }) {
  const fijos = sum(unidades.map((u) => u.fijo || 0));
  const disp = Math.max(0, total - fijos);
  const libres = unidades.map((u, i) => i).filter((i) => !unidades[i].fijo);
  const segs = unidades.map((u) => u.fijo || 0);
  if (!libres.length) return segs;
  const pregs = libres.filter((i) => unidades[i].pregunta);
  const otros = libres.filter((i) => !unidades[i].pregunta);
  let paraPreg = 0;
  if (respuesta > 0 && pregs.length) {
    paraPreg = pregs.length * respuesta;
    // las respuestas no se comen más de dos tercios de la parte (si no, quedaría sin tiempo lo demás)
    if (otros.length) paraPreg = Math.min(paraPreg, Math.round(disp * 2 / 3));
    else paraPreg = disp;
    const r = ajustar(pregs.map(() => 1), paraPreg);
    pregs.forEach((i, j) => { segs[i] = r[j]; });
  }
  const resto = respuesta > 0 && pregs.length ? disp - paraPreg : disp;
  const grupo = respuesta > 0 && pregs.length ? otros : libres;
  const r = ajustar(grupo.map((i) => pesos[i]), resto);
  grupo.forEach((i, j) => { segs[i] = r[j]; });
  return segs;
}

/** Los puntos de una parte cuyo tiempo cambia (de `antes` a `despues` segundos): se escalan los que ya llevaban marca. null = nada que escribir. */
export function reescalar(unidades, antes, despues) {
  if (!unidades.some((u) => !u.fijo && u.seg != null)) return null;
  const { segs } = tiemposDeParte(unidades, antes);
  const fijos = sum(unidades.map((u) => u.fijo || 0));
  const libres = segs.filter((s, i) => !unidades[i].fijo);
  const nuevos = ajustar(libres, Math.max(0, despues - fijos));
  let a = 0;
  return unidades.map((u, i) => (u.fijo ? u.fijo : nuevos[a++]));
}

/**
 * Los puntos de una parte entre los bloques `desde` y `hasta` (el segundo excluido). bloques: elementos o {tagName, className, textContent}.
 * `contar` = cuenta palabras. Cada punto: {i: índice del bloque, tipo, fijo, seg (marca o null), palabras, escritas: palabras de lo que él escribe debajo,
 * pregunta: bool, texto}. Lo que no es de la parte (títulos, textos bíblicos pegados) no cuenta como «escrito».
 */
export function unidadesDeRango(bloques, desde, hasta, contar) {
  const res = [];
  for (let i = desde; i < hasta; i++) {
    const b = bloques[i], texto = b.textContent || "";
    const u = unidadDeBloque(b.tagName, b.className, texto);
    if (u) {
      let sig = bloques[i + 1]; // lo que va detrás de la pregunta, sin contar un versículo pegado debajo
      for (let k = i + 1; sig && /\bversiculo\b/.test(sig.className || ""); ) sig = bloques[++k];
      res.push({ i, tipo: u.tipo, fijo: u.fijo, seg: u.fijo ? null : marcaDe(texto), palabras: contar(sinMarca(texto)), escritas: 0, pregunta: u.tipo === "pregunta",
        conRespuestas: u.tipo === "pregunta" && !!sig && /\bpublico\b/.test(sig.className || ""), texto: sinMarca(texto).trim() });
    } else if (res.length && !/^H[1-4]$/.test(b.tagName) && !/\b(versiculo|instruccion|punto|pregunta|publico)\b/.test(b.className || "")) {
      res[res.length - 1].escritas += contar(texto);
    }
  }
  return res;
}

/** «3», «3 min», «3,5», «1:30», «90 s», «2 min 30 s», «1h» → segundos (un número solo son minutos), o null si no se entiende. */
export function parsearTiempo(texto) {
  const t = String(texto || "").trim().toLowerCase().replace(",", ".");
  if (!t) return null;
  let m = /^(\d{1,3}):(\d{1,2})$/.exec(t);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  m = /^(\d+(?:\.\d+)?)$/.exec(t);
  if (m) return Math.round(Number(m[1]) * 60);
  m = /^(?:(\d+(?:\.\d+)?)\s*(?:h|horas?))?\s*(?:(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutos?)\.?)?\s*(?:(\d+(?:\.\d+)?)\s*(?:s|seg|segs|segundos?)\.?)?$/.exec(t);
  if (m && (m[1] || m[2] || m[3])) return Math.round(Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0));
  return null;
}

/** Lo que no habla él en una parte o en todo el discurso: la suma de los vídeos y bloques «No hablo yo». unidades: las de unidadesDeRango. */
/** Lo más que puede durar un tiempo «No hablo yo» dentro de una parte de `total` segundos: lo que queda sin los demás fijos y sin 15 s para cada punto suyo. */
export function maxSinHablar(unidades, total, indice = -1) {
  const otrosFijos = unidades.reduce((a, u, i) => a + (i !== indice && u.fijo ? u.fijo : 0), 0);
  const hablan = unidades.filter((u, i) => i !== indice && !u.fijo).length;
  return Math.max(0, total - otrosFijos - hablan * MIN_UNIDAD);
}
export const sinHablar = (unidades) => unidades.reduce((a, u) => a + (u.tipo === "video" || u.tipo === "publico" ? u.fijo || 0 : 0), 0);
