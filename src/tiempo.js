// Tiempo del discurso: duración estimada, plan por partes y ritmo (adelantado / retrasado).
import { tiemposDeParte, unidadesDeRango, sinHablar, marcaDe, duracionVideo, MARCA } from "./reparto-motor.js";

export const PALABRAS_POR_MINUTO = 130; // ritmo habitual hablando en público en español

export const contarPalabras = (texto) => (texto.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) || []).length;

export const minutosEstimados = (palabras, ppm = PALABRAS_POR_MINUTO) => (palabras ? Math.max(1, Math.round(palabras / ppm)) : 0);

/**
 * Ritmo real al hablar (palabras por minuto) según los últimos ensayos de un discurso de `palabras` palabras.
 * Solo cuenta ensayos de al menos un minuto. Devuelve null si no hay datos razonables.
 */
export function ritmoDeEnsayos(ensayos, palabras) {
  const validos = (ensayos || []).filter((e) => e && e.seg >= 60).slice(0, 5);
  if (!validos.length || !palabras) return null;
  const media = validos.reduce((a, e) => a + e.seg, 0) / validos.length;
  const ppm = Math.round(palabras / (media / 60));
  return ppm >= 70 && ppm <= 220 ? ppm : null;
}

/** Minutos indicados en un título: «Introducción (3 min)», «Punto 1 — 5 minutos», «(2,5 min.)» */
export function minutosDeTitulo(texto) {
  const t = String(texto || "").trim();
  const m = t.match(/\(\s*(\d{1,3}(?:[.,]\d)?)\s*(?:min|mins|minutos?)\.?\s*\)\s*$/i) ||
    t.match(/(?:^|[\s—–-])(\d{1,3}(?:[.,]\d)?)\s*(?:min|mins|minutos?)\.?\s*$/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  return n > 0 && n <= 240 ? n : null;
}

/** Título sin la indicación de minutos (para el esquema, donde va en una etiqueta aparte). */
export function tituloSinMinutos(texto) {
  return String(texto || "")
    .replace(/\s*\(\s*\d{1,3}(?:[.,]\d)?\s*(?:min|mins|minutos?)\.?\s*\)\s*$/i, "")
    .replace(/\s*[—–-]?\s*\d{1,3}(?:[.,]\d)?\s*(?:min|mins|minutos?)\.?\s*$/i, "")
    .trim();
}

const ES_TITULO = /^H[1-4]$/;

/**
 * Bloques tal como los ve el plan del tiempo: un párrafo sin estilo del bosquejo (o un subtítulo H3–H6) que acaba en «(m:ss)» cuenta
 * como si lo tuviera, para que el tiempo no dependa de que el estilo de Word haya llegado: «Respuestas… (1:35)» = «No hablo yo»,
 * «[Pon el vídeo … (1:51)]» = vídeo y cualquier otro = punto con su tiempo. Los bloques no se tocan (se devuelve una copia ligera).
 */
export function vistaDePlan(bloques) {
  return bloques.map((b) => {
    const tag = String(b.tagName || "").toUpperCase(), cls = b.className || "", texto = b.textContent || "";
    if (/\b(punto|pregunta|instruccion|publico|versiculo)\b/.test(cls) || !(tag === "P" || /^H[3-6]$/.test(tag))) return b;
    const t = texto.trim();
    let clase = null;
    if (/^\[[^\]]*\bv[ií]deo\b[^\]]*\]\.?$/i.test(t) && duracionVideo(t)) clase = "instruccion";
    else if (marcaDe(t) != null && MARCA.test(t)) clase = /^respuestas\b/i.test(t) ? "publico" : "punto";
    return clase ? { tagName: "P", className: clase, textContent: texto } : b;
  });
}

/**
 * Tramos de una parte con puntos. Cada bloque fijo (respuestas del público, vídeo) es un tramo que dura lo suyo y abarca solo ese bloque.
 * Cada punto (o pregunta) es dueño del texto que hablas desde él hasta el siguiente punto, saltando los bloques fijos que haya en medio,
 * y su tiempo se reparte entre esos trozos según las palabras. Un punto o pregunta que se queda en 0 s (por ejemplo, una pregunta sin
 * tiempo cuando los puntos ya suman toda la parte) no es dueño de nada: su texto va con el punto anterior.
 * us: unidades de la parte (unidadesDeRango) · desde/hasta: bloques de la parte · inicio/palabras: por bloque · t0/dur: segundos.
 */
function tramosDeParte(us, desde, hasta, inicio, palabras, t0, dur) {
  const { segs } = tiemposDeParte(us, dur);
  const fijos = new Map();
  let duenos = [];
  us.forEach((u, j) => { if (u.fijo) fijos.set(u.i, segs[j]); else duenos.push({ i: u.i, seg: segs[j] }); });
  if (!duenos.length) duenos = [{ i: desde, seg: 0 }];
  // Ajuste: lo fijo dura lo suyo y lo hablado se queda con el resto de la parte (si lo fijo no cabe, todo a escala)
  const fijosTot = [...fijos.values()].reduce((a, b) => a + b, 0);
  const habla = dur - fijosTot;
  if (habla <= 0) { const f = fijosTot ? dur / fijosTot : 0; for (const [i, s] of fijos) fijos.set(i, s * f); duenos.forEach((d) => (d.seg = 0)); }
  else {
    const suma = duenos.reduce((a, d) => a + d.seg, 0);
    duenos.forEach((d) => (d.seg = suma > 0 ? (d.seg * habla) / suma : habla / duenos.length));
  }
  // Los dueños sin tiempo se juntan con el anterior (o, si van al principio, con el siguiente que tenga)
  const conTiempo = duenos.filter((d) => d.seg > 0.5);
  const duenoDe = (i) => { // dueño del texto del bloque i
    let d = conTiempo.length ? conTiempo[0] : duenos[0];
    for (const x of conTiempo) if (x.i <= i) d = x;
    return d;
  };
  // Trozos seguidos, en orden
  const trozos = [];
  for (let i = desde; i < hasta; i++) {
    const pi = inicio[i], pf = inicio[i] + palabras[i];
    if (fijos.has(i)) { trozos.push({ pi, pf, fijo: fijos.get(i) }); continue; }
    const d = duenoDe(i), ult = trozos[trozos.length - 1];
    if (ult && ult.dueno === d) ult.pf = pf; else trozos.push({ pi, pf, dueno: d });
  }
  const palDe = new Map();
  for (const x of trozos) if (x.dueno) palDe.set(x.dueno, (palDe.get(x.dueno) || 0) + (x.pf - x.pi));
  const res = [];
  let t = t0;
  for (const x of trozos) {
    let d;
    if (x.dueno) {
      const tot = palDe.get(x.dueno);
      d = tot > 0 ? (x.dueno.seg * (x.pf - x.pi)) / tot : (trozos.find((y) => y.dueno === x.dueno) === x ? x.dueno.seg : 0);
    } else d = x.fijo;
    res.push({ palabraInicio: x.pi, palabraFin: x.pf, tInicio: t, tFin: t + d, ...(x.fijo != null ? { fijo: true } : {}) });
    t += d;
  }
  if (res.length) res[res.length - 1].tFin = t0 + dur; // sin errores de redondeo al final de la parte
  return res;
}

/**
 * Prepara el plan del discurso a partir de los bloques del texto.
 * Si algún título lleva minutos, se va por partes; si no, se reparte el objetivo según las palabras.
 * Devuelve null si no hay objetivo ni minutos en los títulos.
 */
export function crearPlan(bloques, objetivoMin) {
  const palabras = bloques.map((b) => contarPalabras(b.textContent || ""));
  const total = palabras.reduce((a, b) => a + b, 0);
  const inicio = [];
  let acc = 0;
  for (const p of palabras) { inicio.push(acc); acc += p; }

  const partes = [];
  bloques.forEach((b, i) => {
    if (ES_TITULO.test(b.tagName)) {
      const min = minutosDeTitulo(b.textContent);
      if (min) partes.push({ bloque: i, palabraInicio: inicio[i], minutos: min, titulo: b.textContent.trim() });
    }
  });

  let secciones;
  if (partes.length) {
    // Lo que va antes del primer título con minutos cuenta como parte de la primera sección
    partes[0].palabraInicio = 0;
    secciones = partes.map((p, k) => ({ ...p, palabraFin: k + 1 < partes.length ? partes[k + 1].palabraInicio : total }));
  } else if (objetivoMin > 0) {
    secciones = [{ bloque: 0, palabraInicio: 0, palabraFin: total, minutos: objetivoMin, titulo: "" }];
  } else {
    return null;
  }
  let t = 0;
  for (const s of secciones) { s.tInicio = t; t += s.minutos * 60; s.tFin = t; }
  const objetivoSeg = objetivoMin > 0 ? objetivoMin * 60 : t;
  // Con puntos (bosquejo), el ritmo se mide punto a punto (ver tramosDeParte)
  const vista = vistaDePlan(bloques);
  let tramos = null, hayPuntos = false;
  if (partes.length) {
    tramos = [];
    secciones.forEach((sec, k) => {
      const desde = k === 0 ? 0 : sec.bloque;
      const hasta = k + 1 < secciones.length ? secciones[k + 1].bloque : bloques.length;
      const us = unidadesDeRango(vista, desde, hasta, contarPalabras);
      if (!us.length) { tramos.push({ palabraInicio: sec.palabraInicio, palabraFin: sec.palabraFin, tInicio: sec.tInicio, tFin: sec.tFin }); return; }
      hayPuntos = true;
      tramos.push(...tramosDeParte(us, desde, hasta, inicio, palabras, sec.tInicio, sec.tFin - sec.tInicio));
    });
    if (!hayPuntos) tramos = null;
  }
  // Lo que no habla él (respuestas del público, vídeos, demostraciones): bloque → {seg, etiqueta}. No cuenta como habla en el ritmo ni en la velocidad del texto.
  const silencios = new Map();
  const todas = unidadesDeRango(vista, 0, bloques.length, contarPalabras);
  for (const u of todas) if (u.tipo === "video" || u.tipo === "publico") silencios.set(u.i, { seg: u.fijo, etiqueta: u.tipo === "video" ? "Vídeo" : (u.texto || "Respuestas").replace(/\s*[:.]\s*$/, "").slice(0, 32), palabras: u.palabras });
  const noHablaSeg = sinHablar(todas), palabrasNoHabla = todas.filter((u) => silencios.has(u.i)).reduce((a, u) => a + u.palabras, 0);
  return { secciones, tramos, silencios, noHablaSeg, palabrasNoHabla, totalPalabras: total, inicioBloque: inicio, palabrasBloque: palabras, porPartes: partes.length > 0, objetivoSeg, sumaPartesSeg: t };
}

/**
 * Segundos en los que, según el plan, deberías ir por esta palabra.
 * `ahora` (segundos del cronómetro, opcional): en un bloque fijo (respuestas del público, vídeo) no hablas ni mueves el texto, así que
 * estar en él es ir en tiempo mientras dure su hueco: se devuelve `ahora` dentro de [inicio, fin] de ese bloque.
 */
export function tiempoPrevisto(plan, palabra, ahora = null) {
  if (!plan || !plan.totalPalabras) return 0;
  const s = (plan.tramos && plan.tramos.find((x) => palabra < x.palabraFin && x.palabraFin > x.palabraInicio)) || plan.secciones.find((x) => palabra < x.palabraFin) || plan.secciones[plan.secciones.length - 1];
  if (s.fijo && ahora != null && Number.isFinite(ahora)) return Math.min(s.tFin, Math.max(s.tInicio, ahora));
  const largo = Math.max(1, s.palabraFin - s.palabraInicio);
  const frac = Math.min(1, Math.max(0, (palabra - s.palabraInicio) / largo));
  return s.tInicio + frac * (s.tFin - s.tInicio);
}

/** Palabra por la que vas leyendo según lo que se ve en pantalla (línea a un tercio de la altura). */
/**
 * Dónde está la línea de lectura (0 = arriba de la pantalla, 1 = abajo). Normalmente a un tercio, pero arriba del
 * todo del texto estás en la primera palabra (antes, con el cronómetro recién puesto, ya decía «Adelantado» porque
 * la línea caía en el segundo párrafo): en el primer tercio de desplazamiento la línea baja desde arriba, y al final
 * del texto sigue bajando hasta abajo, para llegar a la última palabra. `velocidad` = cuánto hay que desplazar por
 * cada línea de texto leída (0,5 mientras la línea baja, 1 el resto), para el desplazamiento automático.
 */
export function lineaDeLectura(scrollEl) {
  const h = scrollEl.clientHeight || 1, max = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
  const s = Math.min(Math.max(0, scrollEl.scrollTop), max);
  if (max <= 4) return { f: 0, velocidad: 1 };
  if (max <= h) return { f: s / max, velocidad: max / (max + h) };
  if (s < h * 0.33) return { f: s / h, velocidad: 0.5 };
  if (max - s < h * 0.67) return { f: 1 - (max - s) / h, velocidad: 0.5 };
  return { f: 0.33, velocidad: 1 };
}

export function palabraActual(plan, scrollEl, contenido) {
  if (!plan) return 0;
  const r = scrollEl.getBoundingClientRect();
  const y = r.top + r.height * lineaDeLectura(scrollEl).f;
  const hijos = contenido.children;
  // Búsqueda del bloque que cruza la línea
  let elegido = 0;
  for (let i = 0; i < hijos.length; i++) {
    const br = hijos[i].getBoundingClientRect();
    if (br.top <= y) elegido = i; else break;
  }
  const br = hijos[elegido] ? hijos[elegido].getBoundingClientRect() : null;
  const frac = br && br.height ? Math.min(1, Math.max(0, (y - br.top) / br.height)) : 0;
  return (plan.inicioBloque[elegido] || 0) + frac * (plan.palabrasBloque[elegido] || 0);
}

export const mmss = (seg) => {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(x).padStart(2, "0");
};

/* ---------- Ensayo inteligente: qué dicen los últimos ensayos ---------- */
const medianaDe = (xs) => {
  const a = xs.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
};

/**
 * Analiza los últimos ensayos (los más recientes primero, como se guardan).
 * objetivoSeg: duración objetivo. previstos: Map(título → segundos previstos) para las partes sin «(N min)».
 * Devuelve null sin ensayos, o {n, mediana, objetivo, dif, rango, tendencia, partes[{t, s, o, dif, n}], peor, corta, consejo}.
 */
export function analizarEnsayos(ensayos, objetivoSeg = null, { previstos = null, ultimos = 5 } = {}) {
  const lista = (ensayos || []).filter((e) => e && e.seg >= 30).slice(0, ultimos);
  if (!lista.length) return null;
  const mediana = medianaDe(lista.map((e) => e.seg));
  const objetivo = objetivoSeg || lista[0].objetivoSeg || null;
  const dif = objetivo ? mediana - objetivo : null;
  const totales = lista.map((e) => e.seg);
  const rango = lista.length >= 3 ? Math.max(...totales) - Math.min(...totales) : null;
  // Tendencia: los 2 últimos frente a los anteriores (negativo = ahora más rápido)
  let tendencia = null;
  if (lista.length >= 4) {
    const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const t = Math.round(media(totales.slice(0, 2)) - media(totales.slice(2)));
    if (Math.abs(t) >= 15) tendencia = t;
  }
  // Partes, por título, en el orden del ensayo más reciente
  const porTitulo = new Map();
  for (const e of lista) for (const p of e.partes || []) {
    const t = String(p.t || "").trim();
    if (!t) continue;
    if (!porTitulo.has(t)) porTitulo.set(t, []);
    porTitulo.get(t).push(p);
  }
  const partes = [...porTitulo.entries()].map(([t, ps]) => {
    const s = medianaDe(ps.map((p) => p.s));
    const o = medianaDe(ps.map((p) => p.o).filter(Boolean)) || (previstos && previstos.get(t)) || null;
    return { t, s, o, dif: o ? s - o : null, n: ps.length };
  });
  const juzgables = partes.filter((p) => p.dif != null && partes.length > 1);
  const peor = juzgables.filter((p) => p.dif > Math.max(10, p.o * 0.1)).sort((a, b) => b.dif - a.dif)[0] || null;
  const corta = juzgables.filter((p) => p.dif < -Math.max(30, p.o * 0.3)).sort((a, b) => a.dif - b.dif)[0] || null;
  let consejo;
  if (peor) consejo = `Practica «${peor.t}»: se pasa ${mmss(peor.dif)} de media.`;
  else if (dif != null && dif > 15) consejo = `Vas ${mmss(dif)} por encima del objetivo, repartido entre las partes: acorta un poco cada una.`;
  else if (corta) consejo = `«${corta.t}» se queda corta (${mmss(-corta.dif)} menos de lo previsto): ¿te saltas algo o vas deprisa?`;
  else if (dif != null && dif < -45) consejo = `Te sobran ${mmss(-dif)}: puedes ir más despacio o añadir un ejemplo.`;
  else if (dif != null) consejo = "Vas en tiempo. Ensáyalo entero otra vez para afianzarlo.";
  else consejo = "Pon la duración del discurso (en «Letra») para saber si vas en tiempo.";
  return { n: lista.length, mediana, objetivo, dif, rango, tendencia, partes, peor, corta, consejo };
}
