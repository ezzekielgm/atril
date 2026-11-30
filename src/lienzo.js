// Lienzo para dibujar o escribir a mano con el Apple Pencil (o con el dedo). Se carga solo al abrirlo.
// Dos modos (a petición de Ezequiel: «estoy escribiendo en nota a mano y no lo pasa a texto»):
//  - «A texto»: una hoja de texto (<textarea>) donde «Escribir a mano» del iPad convierte en letra lo que se
//    escribe con el lápiz. Lo hace el iPad: en un <textarea> es donde mejor funciona.
//  - «A mano»: se dibuja; con el lápiz, el dedo mueve la hoja (la mano puede apoyarse). Sin lápiz, con el dedo.
import { ANCHO, TINTAS, limpiarDibujo, claseDe, crearTrazador, pathsSvg, crearSuavizador } from "./dibujo-svg.js";

const NOMBRES = { negro: "Negro", azul: "Azul", rojo: "Rojo", verde: "Verde", amarillo: "Amarillo", rosa: "Rosa" };
// Bolígrafo fino de serie (Ezequiel: «no escribe fino»): se pinta a 0,5 × este número (ver GROSOR_BOLI en dibujo-svg.js)
const GROSORES = { b: [1.2, 2.2, 3.6], r: [16, 24, 36] };
const RADIO_GOMA = 14;
const PAUTA = 64; // separación de las líneas de la hoja

function h(tag, attrs = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "text") e.textContent = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const x of hijos.flat()) if (x != null) e.append(x);
  return e;
}

/**
 * Abre el lienzo a pantalla completa.
 * @param {object} o
 * @param {object} [o.datos] dibujo que se edita (limpio)
 * @param {(d: object) => void} o.alGuardar se llama con el dibujo limpio y recortado
 * @param {() => void} [o.alQuitar] si se edita uno que ya existe: quitarlo del documento
 * @param {(o: object) => Promise<boolean>} o.confirmar diálogo de confirmación de la app
 * @param {(n: string) => string} o.icono iconos de la app
 * @param {boolean} [o.conTexto] se puede escribir «A texto» (alGuardar recibe también {texto})
 * @param {"texto"|"tinta"} [o.modo] cómo empieza
 * @param {(m: string) => void} [o.alCambiarModo] para recordar el modo
 */
export function abrirLienzo({ datos = null, alGuardar, alQuitar = null, confirmar, icono, titulo = "Dibujo", conTexto = false, modo: modoInicial = "tinta", alCambiarModo = null }) {
  let trazos = datos ? datos.t.map((t) => ({ ...t, p: t.p.slice() })) : [];
  let H = datos ? datos.h : 0;
  const hechos = [], deshechos = [];
  let herramienta = "b";
  const color = { b: "negro", r: "amarillo" };
  const grosor = { b: GROSORES.b[1], r: GROSORES.r[1] };
  const NS = "http://www.w3.org/2000/svg";
  // «Solo lápiz»: el dedo (y la palma apoyada) no pintan, solo mueven la hoja. Se activa solo la primera vez que se ve un lápiz en este
  // aparato y se recuerda; se puede cambiar con el botón. (Antes se perdía al cerrar el lienzo: la mano apoyada antes del lápiz pintaba.)
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let lapizVisto = ls.get("atril.lapizVisto") === "1";
  let soloLapiz = ls.get("atril.lienzoSoloLapiz") != null ? ls.get("atril.lienzoSoloLapiz") === "1" : lapizVisto;
  let ultimaPresion = null;
  // Suavizado de lo que escribe el lápiz (0 nada, 1 medio, 2 fuerte): se recuerda; de serie, medio
  let nivelSuave = Number(ls.get("atril.lienzoSuave"));
  if (![0, 1, 2].includes(nivelSuave) || ls.get("atril.lienzoSuave") == null) nivelSuave = 1;
  let suave = crearSuavizador(nivelSuave), ultimoUpLapiz = null;
  // Datos CRUDOS de lo que entrega el lápiz (para el diagnóstico): estadísticas del trazo y los últimos trazos tal cual llegaron
  let est = null, crudos = [], ultimosCrudos = [];
  const sonda = { tn: 0, tfrac: 0, tx: [], pn: 0, pfrac: 0, ofrac: 0 }; // ¿Las coordenadas de los toques (touch) llegan con decimales, a diferencia de las del puntero?
  let cambios = false;
  let modo = conTexto && modoInicial === "texto" ? "texto" : "tinta";

  // ---------- Interfaz ----------
  const btn = (attrs, contenido) => h("button", { type: "button", ...attrs, html: contenido });
  const raiz = h("div", { class: "lienzo", role: "dialog", "aria-modal": "true", "aria-label": titulo });
  const bDeshacer = btn({ "aria-label": "Deshacer", class: "lz-ico" }, icono("undo"));
  const bRehacer = btn({ "aria-label": "Rehacer", class: "lz-ico" }, icono("redo"));
  const barra = h("header", { class: "lz-barra" },
    btn({ class: "lz-txt", onclick: () => cancelar() }, "Cancelar"),
    h("span", { class: "lz-titulo", text: titulo }),
    h("span", { class: "lz-hueco" }),
    bDeshacer, bRehacer,
    btn({ class: "lz-hecho", onclick: () => terminar() }, "Hecho"));
  bDeshacer.addEventListener("click", () => deshacer());
  bRehacer.addEventListener("click", () => rehacer());

  const herramientas = h("div", { class: "lz-grupo", role: "group", "aria-label": "Herramienta" },
    btn({ "data-h": "b", title: "Bolígrafo" }, icono("pluma") + "<span>Bolígrafo</span>"),
    btn({ "data-h": "r", title: "Rotulador" }, icono("rotulador") + "<span>Rotulador</span>"),
    btn({ "data-h": "g", title: "Goma" }, icono("goma") + "<span>Goma</span>"));
  const colores = h("div", { class: "lz-grupo lz-colores", role: "group", "aria-label": "Color" });
  const grosores = h("div", { class: "lz-grupo lz-grosores", role: "group", "aria-label": "Grosor" });
  const acciones = h("div", { class: "lz-grupo" },
    btn({ class: "lz-txt", onclick: () => masEspacio() }, "Más espacio"),
    btn({ class: "lz-txt", onclick: () => limpiar() }, "Borrar todo"),
    alQuitar ? btn({ class: "lz-txt lz-peligro", onclick: () => quitar() }, "Quitar dibujo") : null);
  const bSolo = btn({ class: "lz-txt lz-solo", title: "El dedo y la palma de la mano no pintan: solo mueven la hoja", onclick: () => { soloLapiz = !soloLapiz; ls.set("atril.lienzoSoloLapiz", soloLapiz ? "1" : "0"); pintarSolo(); } }, "Solo lápiz");
  const bDiag = btn({ class: "lz-txt", title: "Enseña en pantalla qué entrega el lápiz (para contárselo a Ezequiel)", onclick: () => alternarDiag() }, "Diagnóstico");
  acciones.append(bSolo, bDiag);
  const modos = conTexto ? h("div", { class: "lz-grupo lz-modo", role: "group", "aria-label": "Qué hace el lápiz" },
    btn({ "data-m": "texto", title: "El iPad pasa a letra lo que escribes" }, icono("aa") + "<span>A texto</span>"),
    btn({ "data-m": "tinta", title: "Se queda escrito a mano, como un dibujo" }, icono("pluma") + "<span>A mano</span>")) : null;
  const suaves = h("div", { class: "lz-grupo lz-suave", role: "group", "aria-label": "Suavizado del trazo" },
    h("span", { class: "lz-etq", text: "Suavizado" }),
    ...[["0", "Nada"], ["1", "Medio"], ["2", "Fuerte"]].map(([n, t]) => btn({ "data-sv": n, class: "lz-txt", title: "Cuánto se alisa lo que escribe el lápiz" }, t)));
  suaves.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sv]");
    if (!b) return;
    nivelSuave = Number(b.dataset.sv);
    ls.set("atril.lienzoSuave", String(nivelSuave));
    pintarSuave();
  });
  const caja = h("div", { class: "lz-herramientas", role: "toolbar" }, modos, herramientas, colores, grosores, suaves, acciones);

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "lz-svg");
  const gPauta = document.createElementNS(NS, "g");
  gPauta.setAttribute("class", "lz-pauta");
  const gTrazos = document.createElementNS(NS, "g");
  const vivo = document.createElementNS(NS, "path");
  svg.append(gPauta, gTrazos, vivo);
  // «A texto»: el iPad convierte la letra en un <textarea> (en el lienzo, el lápiz dibuja)
  const texto = conTexto ? h("textarea", {
    class: "lz-texto", "aria-label": "Texto", autocapitalize: "sentences", spellcheck: "true",
    placeholder: "Escribe aquí con el Apple Pencil: el iPad lo va pasando a letra.\nPara borrar una palabra, haz un garabato encima.",
  }) : null;
  if (texto) texto.addEventListener("input", () => { cambios = true; });
  // Trazo vivo: dos canvas encima del SVG (como las apps de dibujo). `capa` tiene los tramos ya cerrados del trazo que se
  // está escribiendo y `cola` solo el último trocito hasta la punta del lápiz. Se pinta dentro del propio evento del
  // lápiz, sin esperar al siguiente fotograma; al levantarlo, el trazo pasa al SVG y los canvas se vacían a la vez.
  const capa = h("canvas", { class: "lz-vivo", "aria-hidden": "true" }), cola = h("canvas", { class: "lz-vivo", "aria-hidden": "true" });
  const ctx2d = (c) => c.getContext("2d", { desynchronized: true });
  const cCapa = ctx2d(capa), cCola = ctx2d(cola);
  const hoja = h("div", { class: "lz-hoja" }, h("div", { class: "lz-papel" }, svg, capa, cola, texto));
  const AYUDA = {
    tinta: "«A mano»: se queda tal como lo escribes, como un dibujo. Con el lápiz, el dedo mueve la hoja y puedes apoyar la mano.",
    texto: "«A texto»: lo que escribes con el lápiz se convierte en letra. Si no lo hace, en los Ajustes del iPad → Apple Pencil, activa «Escribir a mano».",
  };
  const ayuda = h("p", { class: "lz-ayuda" });
  raiz.append(barra, caja, hoja, ayuda);
  function pintarModo() {
    raiz.classList.toggle("modo-texto", modo === "texto");
    if (modos) modos.querySelectorAll("[data-m]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === modo)));
    ayuda.textContent = AYUDA[modo];
  }
  if (modos) modos.addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]");
    if (!b || b.dataset.m === modo) return;
    modo = b.dataset.m;
    pintarModo();
    if (alCambiarModo) alCambiarModo(modo);
  });

  function pintarSuave() { suaves.querySelectorAll("[data-sv]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.sv) === nivelSuave))); if (diag.on) pintarDiag(); }
  function pintarSolo() { bSolo.setAttribute("aria-pressed", String(soloLapiz)); hoja.classList.toggle("solo-lapiz", soloLapiz); }

  // ---------- Diagnóstico: qué entrega el lápiz, en pantalla (para que se pueda mandar una captura) ----------
  const diag = { on: false, lineas: [], cuenta: { down: 0, move: 0, up: 0, cancel: 0, cancelDedo: 0, lost: 0, agrupados: 0, ignorados: 0, rebotes: 0 }, caja: null, ultimoMove: 0 };
  const hora = () => { const d = new Date(); return `${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}.${String(d.getMilliseconds()).padStart(3, "0")}`; };
  const f = (v, n = 2) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(n) : "—");
  function datosPuntero(e) {
    return `${e.pointerType} #${e.pointerId}${e.isPrimary ? "" : " (no principal)"} presión ${f(e.pressure)} · inclinación ${f(e.tiltX, 0)}°/${f(e.tiltY, 0)}° · altitud ${f(e.altitudeAngle)} · acimut ${f(e.azimuthAngle)} · contacto ${f(e.width, 1)}×${f(e.height, 1)} · botones ${e.buttons}`;
  }
  function logDiag(tipo, texto) {
    if (!diag.on) return;
    diag.lineas.push(`${hora()} ${tipo} ${texto}`);
    if (diag.lineas.length > 14) diag.lineas.shift();
    pintarDiag();
  }
  function pintarDiag() {
    if (!diag.on || !diag.caja) return;
    const c = diag.cuenta;
    diag.caja.textContent = [
      `DIAGNÓSTICO · solo lápiz: ${soloLapiz ? "sí" : "no"} · lápiz visto: ${lapizVisto ? "sí" : "no"} · modo: ${modo} · herramienta: ${herramienta}`,
      `down ${c.down} · move ${c.move} (agrupados: ${c.agrupados}) · up ${c.up} · CANCEL lápiz ${c.cancel} · CANCEL dedo ${c.cancelDedo} · perdido ${c.lost} · ignorados ${c.ignorados} · rebotes ${c.rebotes}`,
      `suavizado: ${["nada", "medio", "fuerte"][nivelSuave]}` + (est && est.n ? ` · último trazo, datos CRUDOS: ${est.n} puntos · coordenadas enteras ${Math.round((100 * est.enteras) / est.n)}% · separación media ${f(est.dist / Math.max(1, est.n - 1), 2)} px · salto máx. ${f(est.salto, 1)} px · intervalo medio ${f(est.dt / Math.max(1, est.n - 1), 1)} ms · presión ${f(est.pmin)}–${f(est.pmax)}${est.pmax - est.pmin < 0.02 ? " (PLANA)" : ""}` : ""),
      `SONDA coordenadas: puntero del lápiz con decimales en pageX/Y ${sonda.pfrac}/${sonda.pn}, screenX/Y ${sonda.ofrac}/${sonda.pn} · toques (touchmove) del lápiz con decimales ${sonda.tfrac}/${sonda.tn}` + (sonda.tx.length ? ` · ejemplo ${sonda.tx.slice(-3).map((q) => q[0] + "," + q[1]).join(" | ")}` : ""),
      `trazos ${trazos.length} · puntos del último ${trazos.length ? trazos[trazos.length - 1].p.length / 3 : 0} · ${devicePixelRatio}x · ${navigator.maxTouchPoints} toques`,
      ...diag.lineas,
    ].join("\n");
  }
  function alternarDiag() {
    diag.on = !diag.on;
    bDiag.setAttribute("aria-pressed", String(diag.on));
    if (diag.on) {
      diag.caja = h("pre", { class: "lz-diag", "aria-live": "off" });
      const copiar = btn({ class: "lz-diag-copiar", onclick: async () => { try { await navigator.clipboard.writeText(diag.caja.textContent); copiar.textContent = "Copiado"; } catch { copiar.textContent = "No se pudo copiar"; } setTimeout(() => { copiar.textContent = "Copiar"; }, 1500); } }, "Copiar");
      const copiarDatos = btn({ class: "lz-diag-copiar", onclick: async () => {
        const datos = JSON.stringify({ ua: navigator.userAgent, dpr: devicePixelRatio, ancho: Math.round(svg.getBoundingClientRect().width), suavizado: nivelSuave, sonda: { ...sonda }, trazos: ultimosCrudos.map((t) => ({ tipo: t.pt, suave: t.suave, n: t.n, puntos_x_y_ms_presion: t.p })) });
        try { await navigator.clipboard.writeText(datos); copiarDatos.textContent = `Copiados (${Math.round(datos.length / 1024)} KB)`; } catch { copiarDatos.textContent = "No se pudo copiar"; } setTimeout(() => { copiarDatos.textContent = "Copiar los últimos trazos (datos)"; }, 2500);
      } }, "Copiar los últimos trazos (datos)");
      diag.envoltorio = h("div", { class: "lz-diag-caja" }, diag.caja, copiar, copiarDatos);
      raiz.append(diag.envoltorio);
      pintarDiag();
    } else { if (diag.envoltorio) diag.envoltorio.remove(); diag.caja = diag.envoltorio = null; }
  }

  // ---------- Pintar ----------
  const orden = (lista) => [...lista.filter((t) => t.h === "r"), ...lista.filter((t) => t.h !== "r")];
  function pintarTrazos() {
    gTrazos.innerHTML = orden(trazos).map((t) => pathsSvg(t)).join("");
    bDeshacer.disabled = !hechos.length;
    bRehacer.disabled = !deshechos.length;
  }
  function ajustarCanvas() {
    const w = svg.clientWidth || svg.getBoundingClientRect().width, hh = (w * H) / ANCHO;
    if (!w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    for (const c of [capa, cola]) {
      c.style.width = `${w}px`; c.style.height = `${hh}px`;
      const cw = Math.round(w * dpr), ch = Math.round(hh * dpr);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    }
  }
  function pintarPauta() {
    let lineas = "";
    for (let y = PAUTA; y < H; y += PAUTA) lineas += `<line x1="0" x2="${ANCHO}" y1="${y}" y2="${y}"/>`;
    gPauta.innerHTML = lineas;
  }
  function ajustarAlto() {
    svg.setAttribute("viewBox", `0 0 ${ANCHO} ${H}`);
    const w = svg.clientWidth || svg.getBoundingClientRect().width;
    if (w) svg.style.height = `${(w * H) / ANCHO}px`;
    ajustarCanvas();
    pintarPauta();
  }
  function pintarHerramientas() {
    herramientas.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.h === herramienta)));
    const tipo = herramienta === "g" ? null : herramienta;
    colores.replaceChildren(...(tipo ? TINTAS[tipo].map((c) => btn({
      class: `lz-color k-${c}${tipo === "r" ? " rotu" : ""}`, "aria-label": NOMBRES[c], "aria-pressed": String(color[tipo] === c),
      onclick: () => { color[tipo] = c; pintarHerramientas(); },
    }, "<i></i>")) : []));
    grosores.replaceChildren(...(tipo ? GROSORES[tipo].map((g, k) => btn({
      class: "lz-grosor", "aria-label": ["Fino", "Medio", "Grueso"][k], "aria-pressed": String(grosor[tipo] === g),
      onclick: () => { grosor[tipo] = g; pintarHerramientas(); },
    }, `<i style="width:${6 + k * 6}px;height:${6 + k * 6}px"></i>`)) : []));
    hoja.classList.toggle("con-goma", herramienta === "g");
  }
  herramientas.addEventListener("click", (e) => { const b = e.target.closest("[data-h]"); if (b) { herramienta = b.dataset.h; pintarHerramientas(); } });

  // ---------- Dibujar ----------
  let activo = null, actual = null, borrados = null, traz = null, dedo = null, escala = 1;
  const punto = (e) => {
    const r = svg.getBoundingClientRect();
    return [((e.clientX - r.left) * ANCHO) / r.width, ((e.clientY - r.top) * H) / r.height];
  };
  function pintarTramo(c, t) {
    c.lineWidth = t.w * escala;
    c.beginPath();
    c.moveTo(t.x0 * escala, t.y0 * escala);
    c.quadraticCurveTo(t.cx * escala, t.cy * escala, t.x1 * escala, t.y1 * escala);
    c.stroke();
  }
  function limpiarVivo() {
    cCapa.clearRect(0, 0, capa.width, capa.height);
    cCola.clearRect(0, 0, cola.width, cola.height);
  }
  function prepararVivo() {
    // El color y la transparencia de la tinta salen de la hoja de estilos (cada tema tiene los suyos)
    vivo.setAttribute("class", claseDe(actual));
    const cs = getComputedStyle(vivo);
    escala = capa.width / ANCHO;
    for (const c of [cCapa, cCola]) { c.strokeStyle = cs.stroke; c.lineCap = "round"; c.lineJoin = "round"; }
    capa.style.opacity = cola.style.opacity = actual.h === "r" ? cs.opacity : "";
    limpiarVivo();
  }
  function anadir(e) {
    const [x0, y0] = punto(e);
    // Estadísticas de lo que llega del lápiz, tal cual (antes de filtrar nada)
    const ahora = e.timeStamp || performance.now();
    est.n++;
    if (Number.isInteger(e.clientX) && Number.isInteger(e.clientY)) est.enteras++;
    if (e.pointerType === "pen") { sonda.pn++; if (!Number.isInteger(e.pageX) || !Number.isInteger(e.pageY)) sonda.pfrac++; if (!Number.isInteger(e.screenX) || !Number.isInteger(e.screenY)) sonda.ofrac++; }
    if (est.ux != null) { const d = Math.hypot(e.clientX - est.ux, e.clientY - est.uy); est.dist += d; est.salto = Math.max(est.salto, d); est.dt += ahora - est.ut; }
    est.ux = e.clientX; est.uy = e.clientY; est.ut = ahora;
    if (typeof e.pressure === "number") { est.pmin = Math.min(est.pmin, e.pressure); est.pmax = Math.max(est.pmax, e.pressure); }
    if (crudos.length < 4000) crudos.push([Math.round(e.clientX * 100) / 100, Math.round(e.clientY * 100) / 100, Math.round(ahora - est.t0), Math.round((e.pressure || 0) * 100) / 100]);
    actual.crudo = [x0, y0];
    const [fx, fy] = suave.filtrar(x0, y0);
    const x = Math.round(Math.min(ANCHO, Math.max(0, fx)) * 10) / 10, y = Math.round(Math.min(H, Math.max(0, fy)) * 10) / 10;
    const pr = actual.q ? Math.round(presionDe(e) * 100) : 50;
    const antes = traz.n();
    const nuevos = traz.anadir(x, y, Math.round(pr));
    if (traz.n() > antes) actual.p.push(x, y, Math.round(pr));
    for (const t of nuevos) pintarTramo(cCapa, t);
  }
  function pintarCola() {
    cCola.clearRect(0, 0, cola.width, cola.height);
    if (actual.h === "r") return; // el rotulador es transparente: la cola se sumaría al trazo
    const t = traz.cola();
    if (t) pintarTramo(cCola, t);
  }
  function borrarEn(e) {
    const [x, y] = punto(e);
    for (let i = trazos.length - 1; i >= 0; i--) {
      const t = trazos[i], r = RADIO_GOMA + t.s / 2;
      for (let k = 0; k + 2 < t.p.length; k += 3) {
        if (Math.hypot(t.p[k] - x, t.p[k + 1] - y) <= r) { borrados.push({ i, t }); trazos.splice(i, 1); break; }
      }
    }
    pintarTrazos();
  }
  // Un trazo que no es del lápiz (dedo, palma) se descarta del todo si llega el lápiz: el lápiz siempre tiene prioridad
  function descartarActual() {
    if (herramienta === "g") { if (borrados && borrados.length) { for (const { i, t } of [...borrados].reverse()) trazos.splice(i, 0, t); pintarTrazos(); } borrados = null; }
    actual = null; traz = null; activo = null; ultimaPresion = null;
    limpiarVivo();
  }
  const presionDe = (e) => {
    // Un lápiz puede dar presión 0 al empezar: se usa la anterior (o una media) y no se deja de pintar
    if (e.pressure > 0) { ultimaPresion = e.pressure; return e.pressure; }
    return ultimaPresion != null ? ultimaPresion : 0.4;
  };
  svg.addEventListener("pointerdown", (e) => {
    diag.cuenta.down++;
    if (modo === "texto") { logDiag("down", `ignorado (modo «A texto») ${datosPuntero(e)}`); diag.cuenta.ignorados++; return; } // escribe el iPad en la hoja de texto
    if (e.pointerType === "pen") {
      if (!lapizVisto) { lapizVisto = true; ls.set("atril.lapizVisto", "1"); if (ls.get("atril.lienzoSoloLapiz") == null) soloLapiz = true; pintarSolo(); }
      hoja.classList.add("con-lapiz");
      // Con la mano apoyada, el dedo o la palma pueden haber empezado un trazo antes: el lápiz manda
      if (activo != null && activo !== e.pointerId) { logDiag("down", `el lápiz sustituye al trazo #${activo}`); descartarActual(); }
      dedo = null;
    }
    if (e.pointerType === "touch" && soloLapiz) {
      // Con «solo lápiz», el dedo mueve la hoja a mano (el svg no deja desplazar para que el lápiz no se corte nunca)
      if (!dedo) { dedo = { id: e.pointerId, y: e.clientY, top: hoja.scrollTop }; try { svg.setPointerCapture(e.pointerId); } catch {} }
      diag.cuenta.ignorados++; logDiag("down", `dedo: mueve la hoja, no pinta ${datosPuntero(e)}`);
      return;
    }
    if (activo != null || (e.pointerType === "mouse" && e.button !== 0)) { diag.cuenta.ignorados++; logDiag("down", `ignorado (ya hay un trazo) ${datosPuntero(e)}`); return; }
    e.preventDefault();
    try { svg.setPointerCapture(e.pointerId); } catch {}
    activo = e.pointerId;
    logDiag("down", datosPuntero(e));
    if (herramienta === "g") { borrados = []; borrarEn(e); return; }
    ultimaPresion = null;
    actual = { c: color[herramienta], h: herramienta, s: grosor[herramienta], q: e.pointerType === "pen" ? 1 : 0, p: [] };
    traz = crearTrazador(actual);
    suave = crearSuavizador(nivelSuave);
    est = { n: 0, enteras: 0, dist: 0, salto: 0, dt: 0, pmin: 9, pmax: -1, ux: null, uy: null, ut: 0, t0: e.timeStamp || performance.now() };
    crudos = [];
    actual.t0 = performance.now();
    prepararVivo();
    anadir(e);
    pintarCola();
  });
  svg.addEventListener("pointermove", (e) => {
    if (dedo && e.pointerId === dedo.id) { hoja.scrollTop = dedo.top - (e.clientY - dedo.y); return; }
    if (e.pointerId !== activo) return;
    e.preventDefault();
    const evs = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
    const lista = evs.length ? evs : [e];
    diag.cuenta.move++; diag.cuenta.agrupados += lista.length;
    if (diag.on && e.timeStamp - diag.ultimoMove > 400) { diag.ultimoMove = e.timeStamp; logDiag("move", `${datosPuntero(e)} · ${lista.length} puntos agrupados`); } else if (diag.on && diag.cuenta.move % 15 === 0) pintarDiag();
    if (herramienta === "g") { for (const x of lista) borrarEn(x); return; }
    for (const x of lista) anadir(x);
    pintarCola();
  });
  const fin = (e) => {
    if (e.type === "pointercancel") { if (e.pointerType === "touch") diag.cuenta.cancelDedo++; else diag.cuenta.cancel++; logDiag("CANCEL", `${datosPuntero(e)} — el sistema ha cancelado el toque${e.pointerId === activo ? " (el trazo se guarda tal como iba)" : ""}`); }
    else { diag.cuenta.up++; if (e.pointerId === activo) logDiag("up", datosPuntero(e)); }
    if (dedo && e.pointerId === dedo.id) { dedo = null; return; }
    if (e.pointerId !== activo) return;
    activo = null;
    if (herramienta === "g") {
      if (borrados && borrados.length) { hechos.push({ t: "-", lista: borrados }); deshechos.length = 0; cambios = true; }
      borrados = null;
      pintarTrazos();
      return;
    }
    if (actual && actual.q) {
      // Un rebote del lápiz al levantarlo (otro toque casi en el mismo sitio, enseguida y sin moverse) no es un trazo: dejaría un puntito feo
      const ahoraT = performance.now(), dur = ahoraT - actual.t0;
      const p0 = actual.p, largo = p0.length >= 6 ? Math.hypot(p0[p0.length - 3] - p0[0], p0[p0.length - 2] - p0[1]) : 0;
      const cerca = ultimoUpLapiz && actual.p.length >= 3 && Math.hypot(p0[0] - ultimoUpLapiz.x, p0[1] - ultimoUpLapiz.y) < 14;
      if (dur < 260 && largo < 3 && cerca && actual.t0 - ultimoUpLapiz.t < 250) {
        diag.cuenta.rebotes++; logDiag("rebote", `trazo de ${Math.round(dur)} ms sin moverse, ${Math.round(actual.t0 - ultimoUpLapiz.t)} ms después del anterior: se descarta`);
        actual.p.length = 0;
      }
    }
    if (actual && actual.p.length) {
      // El último punto de verdad (aunque estuviera muy cerca del anterior), para que la línea llegue donde se levantó
      if (actual.crudo && nivelSuave) { const k = traz.n(); traz.anadir(Math.round(actual.crudo[0] * 10) / 10, Math.round(Math.min(H, Math.max(0, actual.crudo[1])) * 10) / 10, Math.round(ultimaPresion != null ? ultimaPresion * 100 : 50)); if (traz.n() > k) { const u = traz.ultimo(); actual.p.push(u[0], u[1], u[2]); } }
      const antes = traz.n();
      traz.cerrar();
      const u = traz.ultimo();
      if (traz.n() > antes && u) actual.p.push(u[0], u[1], u[2]);
      if (actual.q && actual.p.length) ultimoUpLapiz = { t: performance.now(), x: actual.p[actual.p.length - 3], y: actual.p[actual.p.length - 2] };
      ultimosCrudos.push({ pt: actual.q ? "pen" : "otro", suave: nivelSuave, n: crudos.length, p: crudos });
      if (ultimosCrudos.length > 3) ultimosCrudos.shift();
    }
    if (actual && actual.p.length >= 3) {
      trazos.push(actual);
      hechos.push({ t: "+", tr: actual });
      deshechos.length = 0;
      cambios = true;
      // El trazo pasa al SVG y los canvas se vacían en el mismo momento (no se ve ningún salto)
      if (actual.h === "r") pintarTrazos(); else { gTrazos.insertAdjacentHTML("beforeend", pathsSvg(actual)); bDeshacer.disabled = false; bRehacer.disabled = true; }
    }
    actual = null; traz = null;
    limpiarVivo();
    vivo.setAttribute("d", "");
  };
  svg.addEventListener("pointerup", fin);
  svg.addEventListener("pointercancel", fin);
  // Solo se apunta (no se cierra el trazo: si se pierde la captura, los movimientos siguen llegando)
  svg.addEventListener("lostpointercapture", (e) => { if (e.pointerId === activo) { diag.cuenta.lost++; logDiag("perdido", `se perdió la captura de #${e.pointerId} a mitad de trazo`); } });
  // El lápiz no desplaza la hoja ni activa «Escribir a mano» del iPad
  svg.addEventListener("touchstart", (e) => {
    if (modo === "texto") return;
    if (diag.on) for (const t of e.changedTouches) logDiag("touch", `touchType ${t.touchType} · fuerza ${f(t.force)} · radio ${f(t.radiusX, 1)}×${f(t.radiusY, 1)} · altitud ${f(t.altitudeAngle)}`);
    if ([...e.changedTouches].some((t) => t.touchType === "stylus") || !soloLapiz) e.preventDefault();
  }, { passive: false });
  svg.addEventListener("touchmove", (e) => {
    if (modo === "texto") return;
    for (const t of e.changedTouches) if (t.touchType === "stylus") { sonda.tn++; if (!Number.isInteger(t.clientX) || !Number.isInteger(t.clientY) || !Number.isInteger(t.pageX) || !Number.isInteger(t.screenX)) sonda.tfrac++; if (sonda.tx.length < 40) sonda.tx.push([Math.round(t.clientX * 1000) / 1000, Math.round(t.clientY * 1000) / 1000, Math.round(e.timeStamp)]); }
    if (diag.on) pintarDiag();
    if ([...e.changedTouches].some((t) => t.touchType === "stylus") || !soloLapiz) e.preventDefault();
  }, { passive: false });

  // ---------- Deshacer, rehacer y demás ----------
  function deshacer() {
    const a = hechos.pop();
    if (!a) return;
    if (a.t === "+") trazos.splice(trazos.lastIndexOf(a.tr), 1);
    else if (a.t === "-") for (const { i, t } of [...a.lista].reverse()) trazos.splice(i, 0, t);
    else if (a.t === "x") trazos = a.antes.slice();
    deshechos.push(a);
    cambios = true;
    pintarTrazos();
  }
  function rehacer() {
    const a = deshechos.pop();
    if (!a) return;
    if (a.t === "+") trazos.push(a.tr);
    else if (a.t === "-") for (const { t } of a.lista) { const k = trazos.indexOf(t); if (k >= 0) trazos.splice(k, 1); }
    else if (a.t === "x") trazos = [];
    hechos.push(a);
    cambios = true;
    pintarTrazos();
  }
  function limpiar() {
    if (!trazos.length) return;
    hechos.push({ t: "x", antes: trazos.slice() });
    deshechos.length = 0;
    trazos = [];
    cambios = true;
    pintarTrazos();
  }
  function masEspacio() {
    H = Math.min(4000, H + 400);
    ajustarAlto();
    hoja.scrollTo({ top: hoja.scrollHeight, behavior: "smooth" });
  }

  // ---------- Cerrar ----------
  const alTeclado = (e) => {
    if (e.key === "Escape") { e.preventDefault(); cancelar(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) rehacer(); else deshacer(); }
  };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => ajustarAlto()) : null;
  function cerrar() {
    document.removeEventListener("keydown", alTeclado, true);
    if (ro) ro.disconnect();
    raiz.remove();
    document.documentElement.classList.remove("con-lienzo");
  }
  async function cancelar() {
    if (cambios && !(await confirmar({ title: "¿Salir sin guardar?", message: "Se perderá lo que has escrito o dibujado ahora.", ok: "Salir sin guardar", cancel: "Seguir", danger: true }))) return;
    cerrar();
  }
  async function quitar() {
    if (!(await confirmar({ title: "¿Quitar este dibujo?", message: "Se quitará del documento.", ok: "Quitar", cancel: "Cancelar", danger: true }))) return;
    cerrar();
    alQuitar();
  }
  function terminar() {
    const escrito = texto ? texto.value.replace(/\s+$/, "").replace(/^\s*\n/, "") : "";
    if (!trazos.length) { cerrar(); if (escrito.trim()) alGuardar(null, { texto: escrito }); else if (alQuitar) alQuitar(); return; }
    // Se recorta el espacio vacío de arriba y de abajo
    let min = Infinity, max = -Infinity;
    for (const t of trazos) for (let k = 1; k < t.p.length; k += 3) { min = Math.min(min, t.p[k] - t.s); max = Math.max(max, t.p[k] + t.s); }
    const desde = Math.max(0, Math.floor(min - 30));
    const alto = Math.max(120, Math.ceil(max + 30) - desde);
    const t = trazos.map((x) => ({ ...x, p: x.p.map((v, k) => (k % 3 === 1 ? Math.round((v - desde) * 10) / 10 : v)) }));
    const d = limpiarDibujo({ w: ANCHO, h: alto, t });
    cerrar();
    if (d && d.t.length) alGuardar(d, { texto: escrito });
    else if (escrito.trim()) alGuardar(null, { texto: escrito });
  }

  // ---------- Abrir ----------
  document.documentElement.classList.add("con-lienzo");
  document.body.append(raiz);
  document.addEventListener("keydown", alTeclado, true);
  if (!H) {
    // Hoja nueva: tan alta como la pantalla (y nunca menos de 400)
    const w = svg.getBoundingClientRect().width || 1000;
    H = Math.max(400, Math.round((hoja.clientHeight * ANCHO) / w) - 20);
  }
  ajustarAlto();
  if (ro) ro.observe(hoja);
  pintarHerramientas();
  pintarTrazos();
  pintarModo();
  pintarSolo();
  pintarSuave();
  return { cerrar };
}
