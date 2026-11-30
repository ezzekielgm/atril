// El trazo del lápiz conserva la forma (sin navegador): los puntos que entrega el lápiz y la línea que se pinta
// no se separan más de unas décimas de punto, ni siquiera en una letra pequeña (una «e» de 12 unidades de alto, un
// 1,2 % del ancho de la hoja). Antes (media de 5 puntos + quitar los de menos de 0,8-1,2) se separaban el doble o más.
import assert from "node:assert/strict";
import { crearTrazador, tramosDe, pathsDe, pathsSvg, anchoDe, limpiarDibujo, MIN_DIST, crearSuavizador } from "../src/dibujo-svg.js";

let fallos = 0;
const ok = (nombre, cond, extra = "") => { if (!cond) fallos++; console.log(`${cond ? "✔" : "✘"} ${nombre}${extra ? " — " + extra : ""}`); };

// Pseudoaleatorio fijo
let semilla = 11; const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
/** Una «e» manuscrita: vuelta casi completa de una elipse con una barra, con puntos cada ~0,5 y 0,05 de temblor. */
function letraE(x0, y0, alto, paso) {
  const r = alto / 2, ptsBase = [];
  ptsBase.push([x0 - r, y0]); ptsBase.push([x0 + r, y0]);            // barra
  for (let t = 0; t <= 4.9; t += 0.02) ptsBase.push([x0 + r * Math.cos(t), y0 - r * Math.sin(t)]); // vuelta
  // Remuestreo a distancia casi fija, como entrega el lápiz
  const res = [ptsBase[0]]; let ult = ptsBase[0];
  for (const q of ptsBase.slice(1)) while (Math.hypot(q[0] - ult[0], q[1] - ult[1]) >= paso) {
    const d = Math.hypot(q[0] - ult[0], q[1] - ult[1]), k = paso / d;
    ult = [ult[0] + (q[0] - ult[0]) * k, ult[1] + (q[1] - ult[1]) * k]; res.push(ult);
  }
  return res;
}
const ruido = (pts, a) => pts.map(([x, y]) => [Math.round((x + (azar() - 0.5) * a) * 10) / 10, Math.round((y + (azar() - 0.5) * a) * 10) / 10]);
const aTrazo = (pts, extra = {}) => ({ c: "negro", h: "b", s: 2.2, q: 1, p: pts.flatMap(([x, y]) => [x, y, 40]), ...extra });

// Muestras de la curva pintada (cuadráticas) y distancias
function muestras(tramos, n = 12) {
  const m = [];
  for (const t of tramos) for (let k = 0; k <= n; k++) {
    const u = k / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    m.push([a * t.x0 + b * t.cx + c * t.x1, a * t.y0 + b * t.cy + c * t.y1]);
  }
  return m;
}
function distSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
const distALinea = (p, linea) => { let m = Infinity; for (let i = 0; i + 1 < linea.length; i++) m = Math.min(m, distSeg(p, linea[i], linea[i + 1])); return m; };
const desviacion = (entrada, tramos) => {
  const pintada = muestras(tramos);
  return {
    // de cada punto del lápiz a la línea pintada, y de la línea pintada a la poligonal de los puntos
    aLinea: Math.max(...entrada.map((p) => distALinea(p, pintada))),
    aPuntos: Math.max(...pintada.map((p) => distALinea(p, entrada))),
  };
};

// ----- 1. Letras pequeñas: cada punto del lápiz queda a menos de 0,25 de la línea -----
for (const [alto, paso, nombre] of [[12, 0.5, "«e» pequeña (12)"], [12, 1.2, "«e» pequeña, trazo rápido (puntos cada 1,2)"], [24, 0.8, "«e» mediana (24)"]]) {
  const entrada = ruido(letraE(100, 100, alto, paso), 0.1);
  const tr = aTrazo(entrada);
  const d = desviacion(entrada, tramosDe(tr));
  ok(`${nombre}: la línea pasa a menos de 0,25 de los puntos del lápiz`, d.aLinea < 0.25 && d.aPuntos < 0.25, `máx. ${d.aLinea.toFixed(2)} y ${d.aPuntos.toFixed(2)}`);
}
// Y la prueba de que la medida sirve: con la media de 5 puntos de antes se separaba más
{
  const entrada = ruido(letraE(100, 100, 12, 0.5), 0.1);
  const crudos = []; for (const q of entrada) { const l = crudos[crudos.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) >= 1.2) crudos.push(q); }
  const w = [1, 2, 3, 2, 1];
  const suaves = crudos.map((_, i) => { if (i < 2 || i > crudos.length - 3) return crudos[i]; let x = 0, y = 0; for (let k = -2; k <= 2; k++) { x += crudos[i + k][0] * w[k + 2]; y += crudos[i + k][1] * w[k + 2]; } return [x / 9, y / 9]; });
  const viejo = Math.max(...entrada.map((p) => distALinea(p, suaves)));
  ok("Con la media de 5 puntos de antes la «e» pequeña se separaba más de 0,25 (la medida detecta el problema)", viejo > 0.25, `antes ${viejo.toFixed(2)}`);
}

// ----- 2. En vivo = guardado: pintar punto a punto da exactamente los mismos tramos que rehacer el trazo -----
{
  const entrada = ruido(letraE(300, 200, 18, 0.7), 0.08);
  const tr = aTrazo(entrada, { p: aTrazo(entrada).p.map((v, i) => (i % 3 === 2 ? Math.round(25 + 20 * Math.sin(i / 60)) : v)) }); // presión que cambia poco a poco
  const t = crearTrazador(tr), vivos = [];
  for (let i = 0; i + 2 < tr.p.length; i += 3) vivos.push(...t.anadir(tr.p[i], tr.p[i + 1], tr.p[i + 2]));
  vivos.push(...t.cerrar());
  const guardado = tramosDe(tr);
  ok("El trazo vivo y el guardado son los mismos tramos (no hay salto al levantar el lápiz)", JSON.stringify(vivos) === JSON.stringify(guardado), `${vivos.length} tramos`);
  const anchos = guardado.map((x) => x.w);
  const saltoMax = Math.max(...anchos.slice(1).map((w, i) => Math.abs(w - anchos[i])));
  ok("El ancho cambia con la presión sin saltos bruscos (≤ 0,06 entre tramos seguidos)", saltoMax <= 0.061, `salto máx. ${saltoMax.toFixed(3)}`);
  ok("Escribiendo suave sale fino (0,6–1,2 de ancho)", Math.min(...anchos) >= 0.6 && Math.max(...anchos) <= 1.2, `${Math.min(...anchos)}–${Math.max(...anchos)}`);
}

// ----- 3. Casos pequeños -----
{
  const punto = tramosDe({ c: "negro", h: "b", s: 2.2, q: 1, p: [50, 50, 40] });
  ok("Un solo punto (un toque) deja un puntito", punto.length === 1 && /l0\.01,0/.test(pathsDe({ c: "negro", h: "b", s: 2.2, q: 1, p: [50, 50, 40] })[0].d));
  const dos = tramosDe({ c: "negro", h: "b", s: 2.2, q: 0, p: [10, 10, 50, 40, 10, 50] });
  ok("Dos puntos: una raya recta de punta a punta", dos.length === 1 && dos[0].x0 === 10 && dos[0].x1 === 40);
  const final = aTrazo([[10, 10], [20, 10], [30, 10], [40, 10], [40.25, 10.2]]);
  const t = tramosDe(final), u = t[t.length - 1];
  ok("La línea llega hasta el último punto, aunque esté muy cerca del anterior", Math.hypot(u.x1 - 40.25, u.y1 - 10.2) < 0.01);
  const sinPresion = pathsDe({ c: "negro", h: "b", s: 2.2, q: 0, p: [10, 10, 50, 20, 20, 50, 30, 10, 50, 40, 20, 50] });
  ok("Con el dedo o el ratón (sin presión) todo el trazo va con un solo grosor (un path)", sinPresion.length === 1 && sinPresion[0].w === 1.1, JSON.stringify(sinPresion.map((x) => x.w)));
  ok("El rotulador va con su grosor entero y un solo path", pathsDe({ c: "amarillo", h: "r", s: 24, q: 0, p: [10, 10, 50, 100, 10, 50, 200, 20, 50] }).length === 1 && anchoDe({ c: "amarillo", h: "r", s: 24, q: 0, p: [10, 10, 50, 100, 10, 50] }) === 24);
  ok(`Los puntos a menos de ${MIN_DIST} se descartan (no se acumulan)`, tramosDe(aTrazo([[10, 10], [10.1, 10.1], [10.2, 10.1], [30, 10], [50, 10]])).length === 2);
  const d = limpiarDibujo({ h: 200, t: [aTrazo([[10, 10], [20, 15], [30, 10], [40, 15]])] });
  ok("Los dibujos guardados antes se siguen leyendo y pintando", d && d.t.length === 1 && pathsSvg(d.t[0]).includes('class="tz k-negro"'));
}

// ----- 4. Suavizado de la entrada (coordenadas redondeadas a píxeles enteros) -----
{
  const verdad = letraE(100, 100, 14, 0.4);
  const entero = verdad.map(([x, y]) => [Math.round(x), Math.round(y)]); // lo que se sospecha que entrega Safari
  const filtrar = (nivel, pts) => { const s = crearSuavizador(nivel); return pts.map(([x, y]) => s.filtrar(x, y)); };
  const err = (pts) => Math.max(...pts.map((p) => distALinea(p, verdad)));
  const e0 = err(filtrar(0, entero)), e1 = err(filtrar(1, entero)), e2 = err(filtrar(2, entero));
  ok("El suavizado de la entrada reduce el error de unas coordenadas enteras (Nada > Medio)", e1 < e0, `${e0.toFixed(2)} → ${e1.toFixed(2)} → ${e2.toFixed(2)}`);
  ok("«Medio» no deforma una «e» de 14 unidades (error máximo < 0,9)", e1 < 0.9, e1.toFixed(2));
  ok("«Nada» deja los puntos tal cual y el primero nunca se mueve", filtrar(0, entero).every((p, i) => p[0] === entero[i][0] && p[1] === entero[i][1]) && filtrar(2, entero)[0][0] === entero[0][0]);
  // Salida: lo más parecido a la curva, medido como antes con la curva pintada
  const trazo = (pts) => ({ c: "negro", h: "b", s: 2.2, q: 1, p: pts.flatMap(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, 40]) });
  const pintada = (pts) => muestras(tramosDe(trazo(pts)));
  const dev = (pts) => Math.max(...pintada(pts).map((p) => distALinea(p, verdad)));
  ok("La línea pintada con «Medio» queda más cerca de la letra verdadera que sin suavizar", dev(filtrar(1, entero)) < dev(filtrar(0, entero)), `${dev(filtrar(0, entero)).toFixed(2)} → ${dev(filtrar(1, entero)).toFixed(2)}`);
}

console.log(fallos ? `\n${fallos} fallos` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
