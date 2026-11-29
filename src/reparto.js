// Reparto del tiempo sobre el texto del discurso (DOM): lee las partes y sus puntos, y escribe los tiempos
// («(4,5 min)» en el título de la parte y «(1:30)» al final de cada punto). La cuenta está en reparto-motor.js.
import { contarPalabras, minutosDeTitulo, tituloSinMinutos } from "./tiempo.js";
import { marcasEn, maxSinHablar, PASO, MIN_PARTE, MIN_UNIDAD, fmt, mover, repartoIgual, repartoEscrito, reescalar, tiemposDeParte, unidadesDeRango } from "./reparto-motor.js";
import { minutosTexto } from "./bosquejo.js";

const ES_TITULO = /^H[1-4]$/;

/** Las partes con minutos en el título y sus puntos: [{h, titulo, seg, unidades}]. */
export function leerPartes(raiz) {
  const bloques = [...raiz.children];
  const cab = [];
  bloques.forEach((b, i) => {
    if (!ES_TITULO.test(b.tagName)) return;
    const min = minutosDeTitulo(b.textContent);
    if (min) cab.push({ i, h: b, titulo: tituloSinMinutos(b.textContent), seg: Math.round(min * 60) });
  });
  return cab.map((c, k) => ({
    h: c.h, titulo: c.titulo, seg: c.seg,
    // Lo que va antes del primer título con minutos cuenta como parte de la primera (igual que en crearPlan)
    unidades: unidadesDeRango(bloques, k === 0 ? 0 : c.i + 1, k + 1 < cab.length ? cab[k + 1].i : bloques.length, contarPalabras),
    bloques,
  }));
}

function ultimoTexto(el) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let u = null;
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.data.trim()) u = n;
  return u;
}
/** Escribe (o quita, con null) el tiempo «(1:30)» al final de un punto. Si había una marca antigua (aunque se haya escrito detrás), se quita. */
export function ponerMarca(el, seg) {
  const marca = seg == null ? "" : ` (${fmt(seg)})`;
  // Se quitan las marcas que haya fuera de corchetes, mirando el texto de todo el bloque
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodos = []; let completo = "";
  for (let n = w.nextNode(); n; n = w.nextNode()) { nodos.push({ n, ini: completo.length }); completo += n.data; }
  for (const m of marcasEn(completo).reverse()) {
    const nd = nodos.filter((x) => x.ini <= m.index).pop();
    if (nd && m.index + m.length <= nd.ini + nd.n.data.length) { const o = m.index - nd.ini; nd.n.data = nd.n.data.slice(0, o) + nd.n.data.slice(o + m.length); }
  }
  const n = ultimoTexto(el);
  if (!n) { if (marca) el.replaceChildren(document.createTextNode(marca.trim())); return; } // punto vacío (solo un <br>)
  n.data = n.data.replace(/\s+$/, "") + marca;
}
/** Cambia los minutos «(N min)» del título de una parte (a pasos de medio minuto: «4,5»). */
export function ponerMinutosParte(h, seg) {
  const n = ultimoTexto(h);
  const marca = ` (${minutosTexto(seg / 60)} min)`;
  const limpio = (x) => x.replace(/\s*\(\s*\d{1,3}(?:[.,]\d)?\s*(?:min|mins|minutos?)\.?\s*\)\s*$/i, "").replace(/(?:\s*[—–-]\s*|\s+)\d{1,3}(?:[.,]\d)?\s*(?:min|mins|minutos?)\.?\s*$/i, "");
  if (n) n.data = limpio(n.data).replace(/\s+$/, "") + marca; else h.append(marca.trim());
}

const escribirUnidades = (p, segs) => p.unidades.forEach((u, i) => { if (!u.fijo) ponerMarca(bloqueDe(p, u), segs[i]); });
const bloqueDe = (p, u) => p.bloques[u.i];

/** Cambia el tiempo de un punto (delta segundos, el resto de la parte compensa). Devuelve false si no se puede. */
export function moverPunto(raiz, kp, ku, delta) {
  const p = leerPartes(raiz)[kp];
  if (!p) return false;
  const { segs } = tiemposDeParte(p.unidades, p.seg);
  const nuevos = mover(segs, p.unidades.map((u) => !!u.fijo), ku, delta);
  if (!nuevos) return false;
  escribirUnidades(p, nuevos);
  return true;
}

/** Lo mínimo que puede durar cada parte: 30 s y, si tiene vídeos o puntos, lo que ocupan (los vídeos enteros y 15 s por punto), redondeado hacia arriba a medios minutos. */
export const minimosPartes = (partes) => partes.map((p) => Math.max(MIN_PARTE, Math.ceil(p.unidades.reduce((a, u) => a + (u.fijo || MIN_UNIDAD), 0) / PASO) * PASO)); // a pasos de 30 s: así el título («4,5 min») lo guarda exacto y el total no se desvía

/** Cambia el tiempo de una parte (delta segundos; las demás partes compensan: el total del discurso no cambia). */
export function moverParteTiempo(raiz, kp, delta) {
  const partes = leerPartes(raiz);
  const segs = partes.map((p) => p.seg);
  const nuevos = mover(segs, partes.map(() => false), kp, delta, minimosPartes(partes));
  if (!nuevos) return false;
  partes.forEach((p, i) => {
    if (nuevos[i] === p.seg) return;
    ponerMinutosParte(p.h, nuevos[i]);
    const nu = reescalar(p.unidades, p.seg, nuevos[i]);
    if (nu) escribirUnidades(p, nu);
  });
  return true;
}

/** «Repartir por igual» o «Según lo que he escrito» en una parte (kp) o en todas (null). */
export function repartirPuntos(raiz, kp, modo, { respuesta = 0 } = {}) {
  const partes = leerPartes(raiz);
  let cambios = 0;
  partes.forEach((p, i) => {
    if (kp != null && kp !== i) return;
    if (!p.unidades.some((u) => !u.fijo)) return;
    const f = modo === "escrito" ? repartoEscrito : repartoIgual;
    escribirUnidades(p, f(p.unidades, p.seg, { respuesta }));
    cambios++;
  });
  return cambios;
}

/** Tras cambiar lo que no habla él (un bloque nuevo, otro tiempo): los puntos con tiempo escrito se reescalan para que la parte siga sumando lo mismo. */
export function normalizarPartes(raiz) {
  for (const p of leerPartes(raiz)) {
    const nu = reescalar(p.unidades, p.seg, p.seg);
    if (nu) escribirUnidades(p, nu);
  }
}

/** Pone un tiempo exacto (segundos) a una parte: las demás compensan. Devuelve los segundos que ha quedado (puede ser menos si no cabe). */
export function fijarTiempoParte(raiz, kp, seg) {
  const partes = leerPartes(raiz);
  const p = partes[kp];
  if (!p) return null;
  const nuevo = Math.max(MIN_PARTE, Math.round(seg / 6) * 6); // el título guarda décimas de minuto (6 s)
  if (nuevo !== p.seg) moverParteTiempo(raiz, kp, nuevo - p.seg);
  return leerPartes(raiz)[kp].seg;
}

/** Pone un tiempo exacto a un punto o pregunta (los siguientes compensan) o a un bloque «No hablo yo» (la parte se reajusta). Devuelve lo que ha quedado. */
export function fijarTiempoPunto(raiz, kp, ku, seg) {
  const p = leerPartes(raiz)[kp];
  const u = p && p.unidades[ku];
  if (!u) return null;
  seg = Math.max(5, Math.round(seg));
  if (u.tipo === "publico") {
    // No puede llevarse más de lo que le cabe a la parte (sin dejar sin tiempo a lo demás)
    seg = Math.max(5, Math.min(seg, maxSinHablar(p.unidades, p.seg, ku), 999 * 60));
    ponerMarca(bloqueDe(p, u), seg);
    normalizarPartes(raiz);
    return seg;
  }
  if (u.fijo) return u.fijo; // un vídeo lleva su duración
  const { segs } = tiemposDeParte(p.unidades, p.seg);
  if (seg !== segs[ku]) moverPunto(raiz, kp, ku, seg - segs[ku]);
  const q = leerPartes(raiz)[kp];
  return tiemposDeParte(q.unidades, q.seg).segs[ku];
}

/** Marca un punto, pregunta o instrucción como «No hablo yo»: pasa a ser un bloque de tiempo fijo (el que tenía ahora). */
export function marcarSinHablar(raiz, kp, ku) {
  const p = leerPartes(raiz)[kp];
  const u = p && p.unidades[ku];
  if (!u || u.fijo) return false;
  const { segs } = tiemposDeParte(p.unidades, p.seg);
  const b = bloqueDe(p, u);
  b.className = "publico";
  ponerMarca(b, segs[ku]);
  normalizarPartes(raiz);
  return true;
}
/** Al revés: un bloque «No hablo yo» pasa a ser un punto normal (con su tiempo escrito). */
export function marcarHablo(raiz, kp, ku) {
  const p = leerPartes(raiz)[kp];
  const u = p && p.unidades[ku];
  if (!u || u.tipo !== "publico") return false;
  bloqueDe(p, u).className = "punto";
  normalizarPartes(raiz);
  return true;
}
/** Quita un bloque «No hablo yo» del texto. */
export function quitarSinHablar(raiz, kp, ku) {
  const p = leerPartes(raiz)[kp];
  const u = p && p.unidades[ku];
  if (!u || u.tipo !== "publico") return false;
  bloqueDe(p, u).remove();
  normalizarPartes(raiz);
  return true;
}
/** El bloque tras el que se pone algo para una pregunta o punto: pasado su versículo pegado debajo, si lo tiene. */
const trasVersiculos = (b) => { let x = b; while (x.nextElementSibling && x.nextElementSibling.classList.contains("versiculo")) x = x.nextElementSibling; return x; };
/** Bloque «No hablo yo» (p.publico) con su texto y tiempo. */
export function crearSinHablar(texto, seg) {
  const b = document.createElement("p");
  b.className = "publico";
  b.textContent = `${texto || "Respuestas del público"} (${fmt(seg)})`;
  return b;
}
/** Añade un bloque «No hablo yo» detrás del punto ku de la parte kp (o al final de la parte si ku es null). */
export function anadirSinHablar(raiz, kp, ku, texto, seg) {
  const partes = leerPartes(raiz);
  const p = partes[kp];
  if (!p) return false;
  seg = Math.min(Math.round(seg), maxSinHablar(p.unidades, p.seg), 999 * 60);
  if (seg < 5) return false; // no cabe: la parte ya está llena
  const b = crearSinHablar(texto, seg);
  if (ku != null && p.unidades[ku]) trasVersiculos(bloqueDe(p, p.unidades[ku])).after(b);
  else {
    const sig = partes[kp + 1];
    if (sig) sig.h.before(b); else raiz.append(b);
  }
  normalizarPartes(raiz);
  return true;
}
/** Detrás de cada pregunta que aún no tiene respuestas, un bloque «Respuestas del público». Devuelve cuántos ha puesto. */
export function anadirRespuestas(raiz, seg) {
  let n = 0;
  for (const p of leerPartes(raiz)) {
    let sobra = maxSinHablar(p.unidades, p.seg); // lo que aún cabe en esta parte
    for (const u of p.unidades) {
      if (!u.pregunta || u.conRespuestas) continue;
      const t = Math.min(seg, sobra);
      if (t < 5) break; // ya no cabe más en esta parte
      trasVersiculos(bloqueDe(p, u)).after(crearSinHablar("Respuestas del público", t));
      sobra -= t; n++;
    }
  }
  if (n) normalizarPartes(raiz);
  return n;
}

/** Quita los tiempos de los puntos de una parte (vuelven a ser «automáticos»). */
export function quitarMarcas(raiz) {
  for (const p of leerPartes(raiz)) p.unidades.forEach((u) => { if (u.seg != null) ponerMarca(bloqueDe(p, u), null); });
}

export { PASO, fmt };
