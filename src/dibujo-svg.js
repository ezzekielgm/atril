// Dibujos y escritura a mano (Apple Pencil o dedo) dentro de los documentos.
// En el HTML: <figure class="dibujo" data-dibujo='{"w":1000,"h":600,"t":[…]}'><svg …>…</svg></figure>
// Lo que manda son los datos (`data-dibujo`): el SVG se vuelve a generar siempre a partir de ellos, así que
// del HTML que entra nunca se guarda ningún SVG ajeno.
// Trazo: {c: color, h: "b" (bolígrafo) | "r" (rotulador), s: grosor, q: 1 si trae presión real (lápiz), p: [x, y, presión 0–100, …]}
// Se pinta como una línea de bolígrafo (trazo redondo, sin relleno) con curvas entre los puntos medios, sin más suavizado
// (ver crearTrazador). Antes se dibujaba el contorno con perfect-freehand (bordes «peludos» y borrosos) y luego se
// suavizaba con una media de 5 puntos (redondeaba la letra pequeña); ninguna de las dos cosas se usa ya.

export const ANCHO = 1000;
export const TINTAS = {
  b: ["negro", "azul", "rojo", "verde"],
  r: ["amarillo", "verde", "azul", "rosa"],
};
// Colores fijos para el Word y el PDF (en pantalla cada tema tiene los suyos, en styles.css)
const HEX = {
  b: { negro: "#201F1E", azul: "#0070C0", rojo: "#C00000", verde: "#00873C" },
  r: { amarillo: "#FFE14D", verde: "#7BE495", azul: "#7CCBF5", rosa: "#F7A1C4" },
};
const MAX_TRAZOS = 800, MAX_PUNTOS = 3000;

/** Datos de un dibujo limpios y con sus límites, o null si no valen. Acepta el objeto o el texto JSON. */
export function limpiarDibujo(entrada) {
  let d = entrada;
  if (typeof d === "string") { try { d = JSON.parse(d); } catch { return null; } }
  if (!d || typeof d !== "object" || !Array.isArray(d.t)) return null;
  const h = Math.round(Math.min(4000, Math.max(120, Number(d.h) || 600)));
  const t = [];
  for (const x of d.t.slice(0, MAX_TRAZOS)) {
    if (!x || typeof x !== "object") continue;
    const tipo = x.h === "r" ? "r" : "b";
    const c = TINTAS[tipo].includes(x.c) ? x.c : TINTAS[tipo][0];
    const s = Math.round(Math.min(60, Math.max(1, Number(x.s) || (tipo === "r" ? 24 : 4))) * 10) / 10;
    const p = [];
    const src = Array.isArray(x.p) ? x.p.slice(0, MAX_PUNTOS * 3) : [];
    for (let i = 0; i + 2 < src.length; i += 3) {
      // Con un decimal: redondear a enteros metía escalones de medio punto que también se veían como temblor
      const px = Math.round(Number(src[i]) * 10) / 10, py = Math.round(Number(src[i + 1]) * 10) / 10, pr = Math.round(Number(src[i + 2]));
      if (![px, py, pr].every(Number.isFinite)) continue;
      p.push(Math.min(ANCHO, Math.max(0, px)), Math.min(h, Math.max(0, py)), Math.min(100, Math.max(0, pr)));
    }
    if (p.length >= 3) t.push({ c, h: tipo, s, q: x.q ? 1 : 0, p });
  }
  return { w: ANCHO, h, t };
}

const media = (a, b) => (a + b) / 2;
const n1 = (v) => (Math.round(v * 10) / 10).toString();
// Punto nuevo solo si está a más de esto del anterior (unidades del dibujo, 1000 de ancho). Antes 0,8-1,2 y, además,
// una media de 5 puntos que redondeaba las letras pequeñas: ahora los puntos del lápiz se respetan.
export const MIN_DIST = 0.35;
const GROSOR_BOLI = 0.5; // el bolígrafo se pinta a este número × el grosor guardado (de serie 2,2 → 1,1 de ancho)

/**
 * Suavizado de la ENTRADA del lápiz (se aplica al escribir, antes de guardar los puntos; lo guardado ya va suavizado, así el trazo
 * vivo y el guardado siguen siendo idénticos). Es un filtro que sigue despacio los movimientos diminutos (el temblor de coordenadas
 * redondeadas a píxeles enteros) y rápido los movimientos de verdad. Niveles: 0 nada · 1 medio · 2 fuerte. τ en unidades del dibujo.
 */
export const SUAVIZADO = [0, 0.9, 2];
export function crearSuavizador(nivel) {
  const tau = SUAVIZADO[nivel] || 0;
  let fx = null, fy = null;
  return {
    filtrar(x, y) {
      if (!tau || fx == null) { fx = x; fy = y; return [x, y]; }
      const a = 1 - Math.exp(-Math.hypot(x - fx, y - fy) / tau);
      fx += (x - fx) * a; fy += (y - fy) * a;
      return [fx, fy];
    },
  };
}

/**
 * Construye la línea de un trazo punto a punto: la usan igual el trazo vivo del lienzo (canvas, mientras se escribe)
 * y el dibujo guardado (SVG), así lo que se ve al escribir es exactamente lo que queda al levantar el lápiz.
 * La línea pasa por los puntos medios con curvas cuadráticas (como un bolígrafo) y NO se suaviza más: el lápiz ya
 * entrega puntos limpios y suavizarlos deformaba la letra pequeña.
 * Cada tramo lleva su ancho (con el lápiz, según la presión: media móvil, sin saltos) en pasos de 0,05.
 * Un tramo es {x0, y0, cx, cy, x1, y1, w} (curva cuadrática de (x0,y0) a (x1,y1) con control (cx,cy)).
 */
export function crearTrazador(tr) {
  const base = tr.h === "r" ? tr.s : tr.s * GROSOR_BOLI;
  const conPresion = tr.h !== "r" && !!tr.q;
  const pts = []; // [x, y]
  const anchos = [];
  const tramos = [];
  let ema = null, ultimo = null, inicioCola = null;
  const ancho = (pr) => {
    if (!conPresion) return Math.round(base * 100) / 100;
    const q = Math.min(1, Math.max(0, pr / 100));
    ema = ema == null ? q : ema + 0.25 * (q - ema);
    const f = Math.round((0.7 + 0.6 * ema) * 20) / 20;
    return Math.round(base * f * 100) / 100;
  };
  const mid = (a, b) => [media(a[0], b[0]), media(a[1], b[1])];
  function poner(x, y, pr, forzar = false) {
    const l = pts[pts.length - 1];
    ultimo = [x, y, pr];
    if (l && !forzar && Math.hypot(l[0] - x, l[1] - y) < MIN_DIST) return [];
    if (l && forzar && l[0] === x && l[1] === y) return [];
    pts.push([x, y]);
    anchos.push(ancho(pr));
    const n = pts.length;
    if (n === 1) { inicioCola = pts[0]; return []; }
    if (n === 2) return [];
    // Con el punto n-1 ya se puede cerrar el tramo del punto n-2: de donde acabó el anterior hasta la mitad entre n-2 y n-1
    const c = pts[n - 2], fin = mid(pts[n - 2], pts[n - 1]), ini = inicioCola;
    const t = { x0: ini[0], y0: ini[1], cx: c[0], cy: c[1], x1: fin[0], y1: fin[1], w: anchos[n - 2] };
    inicioCola = fin;
    tramos.push(t);
    return [t];
  }
  return {
    /** Añade un punto; devuelve los tramos que ya se pueden pintar (0 o 1). */
    anadir: (x, y, pr = 50) => poner(x, y, pr),
    /** Lo que falta por pintar hasta el último punto (provisional mientras se escribe): una recta, con su ancho. */
    cola() {
      const n = pts.length;
      if (!n) return null;
      const l = pts[n - 1], i = inicioCola || pts[0];
      return { x0: i[0], y0: i[1], cx: media(i[0], l[0]), cy: media(i[1], l[1]), x1: l[0], y1: l[1], w: anchos[n - 1] };
    },
    /** Al levantar el lápiz: añade el último punto de verdad (aunque esté muy cerca) y devuelve los tramos que quedaban. */
    cerrar() {
      const res = [];
      if (ultimo && pts.length && (pts[pts.length - 1][0] !== ultimo[0] || pts[pts.length - 1][1] !== ultimo[1]) && Math.hypot(pts[pts.length - 1][0] - ultimo[0], pts[pts.length - 1][1] - ultimo[1]) > 0.3) res.push(...poner(ultimo[0], ultimo[1], ultimo[2], true));
      const c = this.cola();
      if (!c) return res;
      if (pts.length === 1) res.push({ x0: c.x0, y0: c.y0, cx: c.x0, cy: c.y0, x1: c.x0 + 0.01, y1: c.y0, w: c.w }); // un punto
      else res.push(c);
      tramos.push(res[res.length - 1]);
      return res;
    },
    /** Puntos que se han aceptado hasta ahora y el último punto dado (aunque se haya descartado por estar muy cerca). */
    n: () => pts.length,
    ultimo: () => ultimo,
    tramos: () => tramos,
  };
}

/** Todos los tramos de un trazo guardado (los puntos [x, y, presión…]). */
export function tramosDe(tr) {
  const t = crearTrazador(tr), p = tr.p, todos = [];
  for (let i = 0; i + 2 < p.length; i += 3) todos.push(...t.anadir(p[i], p[i + 1], p[i + 2]));
  todos.push(...t.cerrar());
  return todos;
}

const trozo = (t, primero) => `${primero ? `M${n1(t.x0)},${n1(t.y0)}` : ""}${t.cx === t.x0 && t.cy === t.y0 && Math.abs(t.x1 - t.x0) < 0.02 ? `l0.01,0` : `Q${n1(t.cx)},${n1(t.cy)} ${n1(t.x1)},${n1(t.y1)}`}`;

/** Los <path> del trazo: tramos seguidos con el mismo ancho van en un solo path (con presión constante, uno). [{w, d}] */
export function pathsDe(tr) {
  const res = [];
  for (const t of tramosDe(tr)) {
    const u = res[res.length - 1];
    if (u && u.w === t.w) u.d += trozo(t, false);
    else res.push({ w: t.w, d: trozo(t, true) });
  }
  return res;
}
/** «d» de todo el trazo (para las pruebas y para recortar). */
export const pathDe = (tr) => pathsDe(tr).map((x) => x.d).join("");

/** Grosor medio de la línea de un trazo (el bolígrafo, fino; con el lápiz varía con la presión). */
export function anchoDe(tr) {
  const ps = pathsDe(tr);
  if (!ps.length) return Math.round((tr.h === "r" ? tr.s : tr.s * GROSOR_BOLI) * 10) / 10;
  return Math.round((ps.reduce((a, x) => a + x.w, 0) / ps.length) * 100) / 100;
}
export const claseDe = (tr) => `tz k-${tr.c}${tr.h === "r" ? " rotu" : ""}`;
/** Los <path> (texto) de un trazo; con `colores: true` llevan los colores fijos (Word y PDF). */
export function pathsSvg(tr, colores = false) {
  return pathsDe(tr).map(({ w, d }) => {
    if (!colores) return `<path class="${claseDe(tr)}" stroke-width="${w}" d="${d}"/>`;
    const op = tr.h === "r" ? ' stroke-opacity="0.55"' : "";
    return `<path fill="none" stroke="${HEX[tr.h][tr.c]}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${op} d="${d}"/>`;
  }).join("");
}

/** El <svg> del dibujo (texto). Con `colores: true` lleva los colores fijos (para Word y PDF). */
export function svgDibujo(d, { colores = false, fondo = "", escala = 1 } = {}) {
  // Los rotuladores debajo de la tinta, como en papel
  const orden = [...d.t.filter((tr) => tr.h === "r"), ...d.t.filter((tr) => tr.h !== "r")];
  const paths = orden.map((tr) => pathsSvg(tr, colores)).join("");
  // Para hacer la imagen del Word o del PDF: el tamaño de verdad en píxeles (si no, se agranda y queda borrosa)
  const extra = colores ? ` xmlns="http://www.w3.org/2000/svg" width="${Math.round(d.w * escala)}" height="${Math.round(d.h * escala)}"` : ' role="img" aria-label="Dibujo"';
  const bg = fondo ? `<rect width="100%" height="100%" fill="${fondo}"/>` : "";
  return `<svg viewBox="0 0 ${d.w} ${d.h}"${extra}>${bg}${paths}</svg>`;
}

/** El <figure> del dibujo (elemento, del documento indicado). */
export function figuraDibujo(d, doc = document) {
  const f = doc.createElement("figure");
  f.className = "dibujo";
  f.setAttribute("data-dibujo", JSON.stringify(d));
  f.innerHTML = svgDibujo(d);
  return f;
}
