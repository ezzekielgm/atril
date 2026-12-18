// Bosquejo → discurso por partes, y reparto del tiempo (sin navegador). El bosquejo de prueba es inventado,
// con la misma forma que los de verdad (título en mayúsculas con «(N mins.)», frases sueltas, «Pregunta:», instrucciones
// entre corchetes, vídeo con duración, citas abreviadas, referencias a publicaciones y notas propias al final).
// Uso: node test/bosquejo.test.mjs
import JSZip from "jszip";
import mammoth from "mammoth";
import { parsearBosquejo, bosquejoAHtml, dividirFrases, enMinusculas } from "../src/bosquejo.js";
import { buscarCitas } from "../src/biblia.js";
import { maxSinHablar, parsearTiempo, sinHablar, ajustar, tiemposDeParte, mover, repartoIgual, repartoEscrito, reescalar, marcaDe, sinMarca, duracionVideo, unidadDeBloque, unidadesDeRango, fmt, PASO } from "../src/reparto-motor.js";
import { crearPlan, tiempoPrevisto, contarPalabras, vistaDePlan } from "../src/tiempo.js";
import { buildDocx } from "../src/docx-export.js";
import { STYLE_MAP_BOSQUEJO } from "../src/estilos-word.js";
import { minimosPartes } from "../src/reparto.js";

import { BOSQUEJO } from "./bosquejo-ejemplo.mjs";

let fallos = 0;
const prueba = (nombre, ok, detalle = "") => { if (!ok) fallos++; console.log(`${ok ? "✔" : "✘"} ${nombre}${detalle ? " — " + detalle : ""}`); };
const suma = (xs) => xs.reduce((a, b) => a + b, 0);



// ---------- 1. Citas ----------
for (const c of ["Sl 40:1", "Sl 27:14", "Is 40:31", "Pr 14:29", "Hch 20:35", "Sl 119:160", "Sl 66:19, 20", "2 Corintios 4:16-18", "Romanos 2:21"])
  prueba(`Reconoce la cita «${c}»`, buscarCitas(c).length === 1, c);

// ---------- 2. El bosquejo ----------
const r = parsearBosquejo(BOSQUEJO);
prueba("Dos partes, con sus minutos", r.partes.length === 2 && r.partes[0].minutos === 12 && r.partes[1].minutos === 8, r.partes.map((p) => p.minutos).join("+"));
prueba("Los títulos son las mayúsculas de antes de «(N mins.)»", r.partes[0].titulo === "LA PACIENCIA NOS AYUDA A SEGUIR ADELANTE" && r.partes[1].titulo === "APLICACIÓN EN LA CONGREGACIÓN", r.partes.map((p) => p.titulo).join(" | "));
const tipos = (p) => p.bloques.map((b) => b.tipo).join(",");
prueba("Parte 1: puntos, preguntas, vídeo e instrucciones en su orden", tipos(r.partes[0]) === "punto,punto,punto,punto,pregunta,punto,pregunta,pregunta,instruccion,pregunta,punto,punto", tipos(r.partes[0]));
prueba("«Pregunta:» y «Preguntas:» no quedan en el texto", r.partes[0].bloques.filter((b) => b.tipo === "pregunta").every((b) => b.texto.startsWith("¿")));
prueba("«[lee …]» dentro de un punto se queda en el punto", r.partes[0].bloques[3].texto.includes("[lee Santiago 1:4]") && r.partes[0].bloques[3].texto.includes("(w19 15/3 8 párr. 3)"));
prueba("La referencia después de una pregunta es de la pregunta", r.partes[0].bloques[6].texto === "¿Qué te ayuda a esperar? (Sl 27:14).", r.partes[0].bloques[6].texto);
prueba("El vídeo es una instrucción aparte, con su duración", r.partes[0].bloques[8].tipo === "instruccion" && duracionVideo(r.partes[0].bloques[8].texto) === 125);
prueba("«[Anima…]» de la parte 2 es una instrucción", r.partes[1].bloques[0].tipo === "instruccion");
prueba("Sus notas: título corto + lista numerada, sin tocar sus palabras ni sus faltas", r.partes[1].bloques[1].tipo === "nota" && r.partes[1].bloques[2].tipo === "lista" && r.partes[1].bloques[2].items[1] === "pensar antes de contestar");
const h = bosquejoAHtml(BOSQUEJO);
prueba("HTML: títulos con «(N min)»", h.html.includes("<h2>LA PACIENCIA NOS AYUDA A SEGUIR ADELANTE (12 min)</h2>") && h.html.includes("<h2>APLICACIÓN EN LA CONGREGACIÓN (8 min)</h2>"));
prueba("HTML: un hueco para escribir debajo de cada punto (y no de las preguntas)", (h.html.match(/<p class="punto">/g) || []).length === 7 && (h.html.match(/<p class="punto">[^<]*<\/p><p><br><\/p>/g) || []).length === 7);
prueba("Resumen: 20 min, 4 preguntas, 2 instrucciones", h.minutos === 20 && h.preguntas === 4 && h.instrucciones === 2 && h.partes[0].puntos === 7 && h.puntos === 7, JSON.stringify({ m: h.minutos, p: h.preguntas, i: h.instrucciones }));
prueba("Título del discurso en minúsculas con la primera mayúscula", h.titulo === "La paciencia nos ayuda a seguir adelante", h.titulo);
prueba("Nombres propios con mayúscula al pasar a minúsculas", enMinusculas("JEHOVÁ Y SU REINO") === "Jehová y su Reino", enMinusculas("JEHOVÁ Y SU REINO"));
prueba("Un título que no está en mayúsculas no se toca", enMinusculas("Una idea de Jehová") === "Una idea de Jehová");
// Variantes del texto copiado
const conSaltos = BOSQUEJO.replace(/\. (?=[A-ZÁÉÍÓÚ¿\[])/g, ".\n");
const r2 = parsearBosquejo(conSaltos);
prueba("Con un salto de línea en cada frase sale lo mismo", r2.partes.length === 2 && tipos(r2.partes[0]) === tipos(r.partes[0]), tipos(r2.partes[0]));
const pdf = "ESPERAR CON CONFIANZA (5 mins.) Esperar no es fácil, pero\nnos ayuda a confiar más en la ayuda de Dios. Pregunta: ¿Qué te\nayuda a esperar?";
const r3 = parsearBosquejo(pdf);
prueba("Un texto de PDF cortado en cada renglón se vuelve a unir", r3.partes.length === 1 && tipos(r3.partes[0]) === "punto,pregunta" && r3.partes[0].bloques[0].texto.startsWith("Esperar no es fácil, pero nos ayuda"), JSON.stringify(r3.partes[0].bloques));
prueba("Minutos con decimales: «(2,5 mins.)»", parsearBosquejo("PARTE UNO (2,5 mins.) Algo.").partes[0].minutos === 2.5);
prueba("Una demostración «[… (3 mins.)]» dentro de corchetes no es una parte", parsearBosquejo("PARTE UNO (5 mins.) Algo. [Demostración (3 mins.)] Otra cosa.").partes.length === 1);
prueba("Sin partes con minutos: se crea como texto", parsearBosquejo("Solo unas notas sueltas.").partes.length === 0 && bosquejoAHtml("Solo unas notas sueltas.").html.includes("punto"));
prueba("El HTML se escapa", bosquejoAHtml("X (1 min.) <b>hola</b> & más.").html.includes("&lt;b&gt;hola&lt;/b&gt; &amp; más."));
prueba("Las frases no se cortan en «párr. 6» ni dentro de corchetes", dividirFrases("Uno [Pon el vídeo A. Los sucesos (1:51)]. Dos (w13 15/9 28 párr. 6). Tres.").length === 3);

// Fallos que encontró la revisión independiente
{
  const una = parsearBosquejo("PRIMERA PARTE (4 mins.) Idea uno (Sl 23:1) SEGUNDA PARTE AQUÍ (3 mins.) Otra idea.");
  prueba("Todo en una línea: la frase que acaba en «)» sin punto no se mete en el título siguiente", una.partes.length === 2 && una.partes[1].titulo === "SEGUNDA PARTE AQUÍ" && una.partes[0].bloques[0].texto === "Idea uno (Sl 23:1)", JSON.stringify(una.partes.map((p) => [p.titulo, p.bloques.map((b) => b.texto)])));
  const dos = parsearBosquejo("PRIMERA PARTE (4 mins.) Idea uno (w21.03 12 párr. 4) SEGUNDA PARTE AQUÍ (3 mins.) Otra idea.");
  prueba("…tampoco con una referencia a una publicación", dos.partes[1].titulo === "SEGUNDA PARTE AQUÍ" && dos.partes[0].bloques[0].texto.endsWith("párr. 4)"));
  prueba("Marcas «(m:ss)» fuera de corchetes: la última cuenta, aunque se escriba detrás", marcaDe("Idea. (1:45) y algo más") === 105 && sinMarca("Idea. (1:45) y algo más") === "Idea. y algo más" && marcaDe("[Pon el vídeo X (2:05)].") === null);
  const us = unidadesDeRango([
    { tagName: "P", className: "punto", textContent: "Idea" }, { tagName: "P", className: "instruccion", textContent: "[lee Juan 3:16]" }, { tagName: "P", className: "", textContent: "uno dos tres" },
  ], 0, 3, contarPalabras);
  prueba("Una instrucción de «leer» aparte no cuenta como texto escrito por él", us.length === 1 && us[0].escritas === 3, String(us[0] && us[0].escritas));
  const mm = mover([60, 30], [false, false], 0, 30, [60, 90]);
  prueba("Una parte no baja de lo que ocupan sus vídeos y puntos (mínimos por elemento)", mm === null || mm[1] >= 90, JSON.stringify(mm));
}

{
  const a = parsearBosquejo("PRIMERA (4 mins.)\nIdea.\nDISCURSO PÚBLICO: LA FE (3 mins.)\nx");
  prueba("Un título con «:» («DISCURSO PÚBLICO: LA FE») se queda entero", a.partes[1].titulo === "DISCURSO PÚBLICO: LA FE" && a.partes[0].bloques.length === 1, a.partes[1].titulo);
  const b = parsearBosquejo("PRIMERA PARTE (4 mins.) Idea uno (Sl 23:1) HAGAMOS DEL AMOR (UNA META) (3 mins.) Otra idea.");
  prueba("Un título con paréntesis en un bosquejo de una línea («HAGAMOS DEL AMOR (UNA META)») se queda entero y la parte anterior conserva sus puntos", b.partes.length === 2 && b.partes[1].titulo === "HAGAMOS DEL AMOR (UNA META)" && b.partes[0].bloques[0].texto === "Idea uno (Sl 23:1)", JSON.stringify(b.partes.map((p) => [p.titulo, p.bloques.length])));
  const c = parsearBosquejo("PRIMERA PARTE (4 mins.) Idea (w21.03 12 párr. 4) «NO TE DESANIMES»: FE (3 mins.) Otra.");
  prueba("««NO TE DESANIMES»: FE» tras una referencia", c.partes[1] && c.partes[1].titulo === "«NO TE DESANIMES»: FE", c.partes[1] && c.partes[1].titulo);
}
{
  const mins = minimosPartes([{ unidades: [{ fijo: 111 }, { fijo: null }, { fijo: null }] }, { unidades: [] }]);
  prueba("El mínimo de una parte es múltiplo de 30 s (141 s → 150 s): así el total no se desvía al moverla", mins[0] === 150 && mins[1] === 30, mins.join());
  // Bajar la parte hasta su mínimo, muchas veces: el total se mantiene y se para
  let segs = [180, 180];
  for (let i = 0; i < 6; i++) { const n = mover(segs, [false, false], 0, -30, mins); if (n) segs = n; }
  prueba("Bajando una parte hasta su mínimo, el total no cambia y se para en el mínimo", suma(segs) === 360 && segs[0] === 150, segs.join());
}

// «No hablo yo»: respuestas del público, vídeos, demostraciones
{
  prueba("Escribir el tiempo exacto: «3», «3 min», «3,5», «1:30», «90 s», «2 min 30 s»", [["3", 180], ["3 min", 180], ["3,5", 210], ["1:30", 90], ["90 s", 90], ["2 min 30 s", 150], ["1h", 3600]].every(([t, s]) => parsearTiempo(t) === s) && parsearTiempo("hola") === null && parsearTiempo("0:75") === null && parsearTiempo("") === null);
  const pu = unidadDeBloque("P", "publico", "Respuestas del público (2:00)");
  prueba("Un bloque «No hablo yo» lleva su tiempo fijo (el que tiene escrito; 1:00 si no tiene)", pu.tipo === "publico" && pu.fijo === 120 && unidadDeBloque("P", "publico", "Demostración").fijo === 60);
  const conR = bosquejoAHtml(BOSQUEJO, { respuestaSeg: 30 }).html;
  prueba("Al pegar un bosquejo con respuestas: un bloque «Respuestas del público (0:30)» tras cada una de las 4 preguntas", (conR.match(/<p class="pregunta">[^<]*<\/p><p class="publico">Respuestas del público \(0:30\)<\/p>/g) || []).length === 4 && !bosquejoAHtml(BOSQUEJO).html.includes("publico"));
  const bl = [
    { tagName: "P", className: "pregunta", textContent: "¿Qué piensas?" }, { tagName: "P", className: "publico", textContent: "Respuestas del público (2:00)" },
    { tagName: "P", className: "pregunta", textContent: "¿Y tú?" }, { tagName: "P", className: "punto", textContent: "Idea" },
  ];
  const us = unidadesDeRango(bl, 0, bl.length, contarPalabras);
  prueba("Una pregunta con sus respuestas debajo lo sabe (conRespuestas) y las respuestas son tiempo que no hablas", us[0].conRespuestas && !us[2].conRespuestas && us[1].tipo === "publico" && sinHablar(us) === 120);
  const ig = repartoIgual(us.map((x) => ({ ...x })), 600);
  prueba("Por igual: la pregunta que ya tiene respuestas pesa menos (solo se lee) y lo que no hablas no se toca", ig[1] === 120 && ig[0] < ig[2] && suma(ig) === 600, ig.join());
  // El plan separa lo que hablas de lo que no
  const bl2 = [{ tagName: "H2", className: "", textContent: "A (5 min)" }, ...bl];
  const plan = crearPlan(bl2, 5);
  prueba("El plan sabe lo que no hablas (noHablaSeg, palabras y bloques)", plan.noHablaSeg === 120 && plan.silencios.size === 1 && plan.silencios.get(2).seg === 120 && plan.palabrasNoHabla > 0, JSON.stringify([...plan.silencios.entries()]));
  prueba("Un tiempo de 100 minutos o más se lee igual que se escribe", marcaDe("Respuestas (100:00)") === 6000 && marcaDe("X (999:30)") === 59970);
  const bv = [{ tagName: "P", className: "pregunta", textContent: "¿Qué piensas?" }, { tagName: "BLOCKQUOTE", className: "versiculo", textContent: "Texto bíblico (Sl 1:1)" }, { tagName: "P", className: "publico", textContent: "Respuestas (1:00)" }];
  prueba("Una pregunta con un versículo pegado debajo y luego sus respuestas sigue contando como «con respuestas»", unidadesDeRango(bv, 0, 3, contarPalabras)[0].conRespuestas === true);
  const us3 = [{ fijo: null }, { fijo: null }, { fijo: 60, tipo: "publico" }];
  prueba("Un bloque «No hablo yo» no puede llevarse la parte entera: deja 15 s a cada punto suyo", maxSinHablar(us3, 600, 2) === 570 && maxSinHablar([{ fijo: 60 }, { fijo: 100 }], 600, 0) === 500 && maxSinHablar([{ fijo: null }, { fijo: null }], 20, -1) === 0);
  const lib = [{ tagName: "H2", className: "", textContent: "A (5 min)" }, { tagName: "P", className: "", textContent: "uno dos tres cuatro cinco seis siete ocho nueve diez" }, { tagName: "P", className: "publico", textContent: "Respuestas (2:00)" }, { tagName: "P", className: "", textContent: "once doce trece catorce quince seis siete ocho nueve diez" }];
  const pl = crearPlan(lib, 5);
  const ini = pl.inicioBloque[2], fin = pl.inicioBloque[3];
  prueba("Parte sin puntos suyos: el bloque «No hablo yo» dura sus 2:00 en el plan y el resto del tiempo va al texto", pl.tramos && Math.abs(tiempoPrevisto(pl, fin) - tiempoPrevisto(pl, ini) - 120) < 1 && Math.abs(tiempoPrevisto(pl, pl.totalPalabras) - 300) < 1, `${tiempoPrevisto(pl, ini)} -> ${tiempoPrevisto(pl, fin)}`);
  // Word de ida y vuelta
  const blob = await buildDocx("x", '<h2>A (5 min)</h2><p class="pregunta">¿Qué piensas?</p><p class="publico">Respuestas del público (2:00)</p><p class="punto">Idea (1:00)</p>', { datos: null });
  const res = await mammoth.convertToHtml({ buffer: Buffer.from(await blob.arrayBuffer()) }, { styleMap: STYLE_MAP_BOSQUEJO });
  prueba("Word de ida y vuelta: el bloque «No hablo yo» recupera su clase y su tiempo", res.value.includes('<p class="publico">Respuestas del público (2:00)</p>') && res.value.includes('<p class="punto">Idea (1:00)</p>'), res.value);
}

// ---------- 3. Reparto del tiempo ----------
const u = (n, extra = {}) => Array.from({ length: n }, () => ({ fijo: null, seg: null, palabras: 20, escritas: 0, ...extra }));
{
  const us = [...u(2), { fijo: 125, seg: null }, ...u(1, { pregunta: true })];
  const { segs, sobra } = tiemposDeParte(us, 600);
  prueba("Sin marcas, lo que queda de la parte se reparte a partes iguales y el vídeo va con su duración", segs[2] === 125 && suma(segs) === 600 && sobra === 0 && Math.max(segs[0], segs[1], segs[3]) - Math.min(segs[0], segs[1], segs[3]) <= 5, segs.join(","));
  const fijo = us.map((x) => !!x.fijo);
  const m1 = mover(segs, fijo, 0, PASO);
  prueba("+30 s a un punto: el total no cambia, el vídeo tampoco y se lo quita a los siguientes", suma(m1) === 600 && m1[0] === segs[0] + 30 && m1[2] === 125 && m1[1] === segs[1] - 30, m1.join(","));
  const m2 = mover(segs, fijo, 3, -PASO);
  prueba("−30 s a un punto: se lo da al siguiente (saltando el vídeo)", suma(m2) === 600 && m2[3] === segs[3] - 30 && m2[0] === segs[0] + 30, m2.join(","));
  prueba("El vídeo no se puede mover", mover(segs, fijo, 2, PASO) === null);
  prueba("No baja de 15 s", mover([20, 300], [false, false], 0, -PASO) !== null && mover([20, 300], [false, false], 0, -PASO)[0] === 15 && suma(mover([20, 300], [false, false], 0, -PASO)) === 320);
  prueba("Si no queda de dónde quitar, no se mueve", mover([300, 15], [false, false], 0, PASO) === null);
  const ig = repartoIgual(us, 600, { respuesta: 45 });
  prueba("Por igual con respuestas: la pregunta se queda con 0:45, el vídeo con el suyo y el total es exacto", ig[3] === 45 && ig[2] === 125 && suma(ig) === 600, ig.join(","));
  const ig0 = repartoIgual(us, 600, { respuesta: 0 });
  prueba("Por igual sin respuestas: todos iguales (a 5 s)", suma(ig0) === 600 && ig0[2] === 125 && Math.max(ig0[0], ig0[1], ig0[3]) - Math.min(ig0[0], ig0[1], ig0[3]) <= 5, ig0.join(","));
  const esc = repartoEscrito([{ palabras: 10, escritas: 0 }, { palabras: 10, escritas: 300 }, { palabras: 10, escritas: 100 }], 600);
  prueba("Según lo escrito: más tiempo al que más ha escrito, y el total se mantiene", esc[1] > esc[2] && esc[2] > esc[0] && suma(esc) === 600, esc.join(","));
  const sinTexto = repartoEscrito(u(4), 600);
  prueba("Según lo escrito, sin nada escrito, sale parejo", suma(sinTexto) === 600 && Math.max(...sinTexto) - Math.min(...sinTexto) <= 5, sinTexto.join(","));
  const marc = [{ fijo: null, seg: 120 }, { fijo: null, seg: 60 }, { fijo: null, seg: null }];
  prueba("Con marcas, lo automático se queda con lo que sobra", tiemposDeParte(marc, 600).segs.join() === "120,60,420");
  const re = reescalar(marc.slice(0, 2).concat([{ fijo: null, seg: 420 }]), 600, 300);
  prueba("Al cambiar el tiempo de la parte, los puntos con marca se escalan y suman lo nuevo", suma(re) === 300 && re[0] > re[1], re.join(","));
  prueba("Sin marcas, no hay nada que reescribir al cambiar la parte", reescalar(u(3), 600, 300) === null);
  prueba("ajustar: suma exacta con cualquier reparto", [7, 13, 600, 1000].every((t) => suma(ajustar([1, 1, 1], t)) === t));
  prueba("Marca «(1:30)» al final del punto", marcaDe("Una idea. (1:30)") === 90 && marcaDe("Una idea (Sl 119:160).") === null && marcaDe("[Pon el vídeo X (1:51)].") === null);
  prueba("fmt", fmt(90) === "1:30" && fmt(600) === "10:00" && fmt(5) === "0:05");
}

// ---------- 4. El plan de tiempo sigue funcionando (partes, ritmo adelantado/retrasado) con puntos ----------
{
  const bloquesHtml = (html) => { // bloques de juguete con la forma de un elemento
    const out = []; const re = /<(h2|p)(?: class="([^"]*)")?>(.*?)<\/\1>/g; let m;
    while ((m = re.exec(html))) out.push({ tagName: m[1].toUpperCase(), className: m[2] || "", textContent: m[3].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">") });
    return out;
  };
  const bl = bloquesHtml(h.html);
  const plan = crearPlan(bl, 20);
  prueba("El plan va por partes (12 + 8 min) como antes", plan.porPartes && plan.secciones.length === 2 && plan.secciones[0].minutos === 12 && plan.sumaPartesSeg === 1200);
  prueba("…y además por puntos (un tramo por punto), sin huecos entre ellos", plan.tramos && plan.tramos.length > 10 && plan.tramos.every((t, i) => i === 0 || Math.abs(t.tInicio - plan.tramos[i - 1].tFin) < 0.01), plan.tramos && String(plan.tramos.length));
  prueba("El tiempo previsto sube del 0 al total", Math.abs(tiempoPrevisto(plan, 0)) < 0.01 && Math.abs(tiempoPrevisto(plan, plan.totalPalabras) - 1200) < 1, `${tiempoPrevisto(plan, 0)} → ${tiempoPrevisto(plan, plan.totalPalabras)}`);
  // El vídeo ocupa su tiempo fijo
  const iv = bl.findIndex((b) => b.className === "instruccion" && /vídeo/.test(b.textContent));
  const pv = plan.inicioBloque[iv], pf = plan.inicioBloque[iv + 1];
  prueba("El vídeo del bosquejo dura 2:05 en el plan", Math.abs((tiempoPrevisto(plan, pf) - tiempoPrevisto(plan, pv)) - 125) < 1, String(tiempoPrevisto(plan, pf) - tiempoPrevisto(plan, pv)));
  // Con un punto marcado a 3:00, el plan lo respeta
  const bl2 = bl.map((b) => ({ ...b }));
  const ip = bl2.findIndex((b, i) => i > bl2.findIndex((x) => x.className === "punto") && b.className === "punto"); // el segundo punto (el primero comparte tramo con el título)
  bl2[ip].textContent += " (3:00)";
  const plan2 = crearPlan(bl2, 20);
  const ipn = bl2.findIndex((b, i) => i > ip && b.className === "punto");
  prueba("Un punto marcado a 3:00 dura 3:00 en el plan", Math.abs(tiempoPrevisto(plan2, plan2.inicioBloque[ipn]) - tiempoPrevisto(plan2, plan2.inicioBloque[ip]) - 180) < 1);
  const us = unidadesDeRango(bl2, 0, bl2.length, contarPalabras);
  prueba("Las palabras de lo que escribe debajo de un punto cuentan para ese punto", unidadesDeRango([{ tagName: "P", className: "punto", textContent: "Idea" }, { tagName: "P", className: "", textContent: "uno dos tres cuatro" }, { tagName: "H2", className: "", textContent: "Otra (2 min)" }], 0, 3, contarPalabras)[0].escritas === 4);
  prueba("Un discurso sin puntos funciona como antes (sin tramos)", crearPlan([{ tagName: "H2", className: "", textContent: "A (2 min)" }, { tagName: "P", className: "", textContent: "texto texto" }, { tagName: "H2", className: "", textContent: "B (3 min)" }, { tagName: "P", className: "", textContent: "más texto" }], 5).tramos === null);
}

// ---------- 5. Word de ida y vuelta ----------
{
  const bl = h.html.replace(/<p>(<br>)<\/p>/g, "").replace('<p class="punto">Todos necesitamos', '<p class="punto">Todos necesitamos'); // los huecos vacíos no viajan en Word
  const conTiempos = bl.replace("Veamos tres ejemplos de paciencia.", "Veamos tres ejemplos de paciencia. (1:30)").replace("<h2>APLICACIÓN EN LA CONGREGACIÓN (8 min)</h2>", "<h2>APLICACIÓN EN LA CONGREGACIÓN (8,5 min)</h2>");
  const blob = await buildDocx("La paciencia", conTiempos, { datos: null });
  const buf = Buffer.from(await blob.arrayBuffer());
  const zip = await JSZip.loadAsync(buf);
  const estilos = await zip.file("word/styles.xml").async("string");
  prueba("El Word lleva los estilos «Punto del bosquejo», «Pregunta al público» e «Instrucción del bosquejo»", ["Punto del bosquejo", "Pregunta al público", "Instrucción del bosquejo"].every((n) => estilos.includes(`w:val="${n}"`)));
  const res = await mammoth.convertToHtml({ buffer: buf }, { styleMap: STYLE_MAP_BOSQUEJO });
  const v = res.value;
  prueba("Al volver a abrirlo, los puntos, preguntas e instrucciones recuperan su tipo", (v.match(/<p class="punto">/g) || []).length === 7 && (v.match(/<p class="pregunta">/g) || []).length === 4 && (v.match(/<p class="instruccion">/g) || []).length === 2, `${(v.match(/class="punto"/g) || []).length}/${(v.match(/class="pregunta"/g) || []).length}/${(v.match(/class="instruccion"/g) || []).length}`);
  prueba("…y los tiempos (el de un punto «(1:30)» y el de la parte «(8,5 min)») siguen en el texto", v.includes("Veamos tres ejemplos de paciencia. (1:30)</p>") && v.includes("(8,5 min)"));
  prueba("…y el vídeo con su duración", v.includes("[Pon el vídeo Esperar con calma (2:05)]"));
}

// ---------- 6. Ritmo con las duraciones «(m:ss)», respuestas del público y vídeos en medio de un punto (texto inventado) ----------
{
  const bloquesHtml = (html) => {
    const out = []; const re = /<(h\d|p)(?: class="([^"]*)")?>(.*?)<\/\1>/g; let m;
    while ((m = re.exec(html))) out.push({ tagName: m[1].toUpperCase(), className: m[2] || "", textContent: m[3].replace(/<[^>]+>/g, "") });
    return out;
  };
  const pal = (n, p) => Array.from({ length: n }, (_, i) => p + i).join(" ");
  // Como los discursos de Ezequiel: el punto dura lo que habla él debajo (preguntas y textos incluidos); respuestas y vídeo, aparte
  const HTML = `<h2>PRIMERA PARTE (8 min)</h2><p class="punto">Idea uno. (1:00)</p><p>${pal(20, "a")}</p>` +
    `<p class="punto">Idea dos. (2:00)</p><p>${pal(20, "b")}</p><p class="pregunta">¿Pregunta uno?</p><p class="publico">Respuestas del público (1:30)</p>` +
    `<p>${pal(30, "c")}</p><p class="pregunta">¿Pregunta dos?</p><p class="publico">Respuestas del público (1:30)</p><p>${pal(10, "d")}</p>` +
    `<p class="instruccion">[Pon el vídeo Algo inventado (1:00)]</p><p>${pal(10, "e")}</p>` +
    `<p class="punto">Idea tres. (1:00)</p><p>${pal(20, "f")}</p>` +
    `<h2>SEGUNDA PARTE (2 min)</h2><p>${pal(40, "g")}</p>`;
  const comprobar = (bl, como) => {
    const plan = crearPlan(bl, 10);
    const ini = (f) => plan.inicioBloque[bl.findIndex(f)];
    const t = (f) => tiempoPrevisto(plan, ini(f));
    const resp = bl.map((b, i) => i).filter((i) => /^Respuestas/.test(bl[i].textContent));
    const tResp = resp.map((i) => [tiempoPrevisto(plan, plan.inicioBloque[i]), tiempoPrevisto(plan, plan.inicioBloque[i + 1])]);
    prueba(`${como}: cada punto empieza donde suman los anteriores (0:00, 1:00 y 7:00 = 1 + 2 + 1:30 + 1:30 + 1:00)`, Math.abs(t((b) => b.textContent.startsWith("Idea dos")) - 60) < 1 && Math.abs(t((b) => b.textContent.startsWith("Idea tres")) - 420) < 1, `${t((b) => b.textContent.startsWith("Idea dos"))} / ${t((b) => b.textContent.startsWith("Idea tres"))}`);
    prueba(`${como}: las dos respuestas del público duran 1:30 cada una en el plan, aunque estén en medio del punto`, tResp.length === 2 && tResp.every(([a, b]) => Math.abs(b - a - 90) < 1), JSON.stringify(tResp.map(([a, b]) => Math.round(b - a))));
    const iv = bl.findIndex((b) => /vídeo/.test(b.textContent));
    prueba(`${como}: el vídeo dura 1:00 en el plan`, Math.abs(tiempoPrevisto(plan, plan.inicioBloque[iv + 1]) - tiempoPrevisto(plan, plan.inicioBloque[iv]) - 60) < 1);
    const tc = t((b) => b.textContent.startsWith("c0")), tp2 = t((b) => b.textContent === "¿Pregunta dos?");
    prueba(`${como}: lo que hablas después de unas respuestas sigue siendo tiempo del punto (no se queda sin tiempo)`, tp2 - tc > 15 && Math.abs(tc - tResp[0][1]) < 0.01, `${Math.round(tc)} → ${Math.round(tp2)}`);
    prueba(`${como}: las partes siguen cuadrando (8:00 y 10:00)`, Math.abs(t((b) => b.textContent.startsWith("SEGUNDA")) - 480) < 1 && Math.abs(tiempoPrevisto(plan, plan.totalPalabras) - 600) < 1);
    prueba(`${como}: el plan sabe que no hablas 4:00 (dos respuestas y el vídeo)`, plan.noHablaSeg === 240 && plan.silencios.size === 3, `${plan.noHablaSeg} s, ${plan.silencios.size} bloques`);
    return { plan, resp };
  };
  const { plan, resp } = comprobar(bloquesHtml(HTML), "Con los estilos del bosquejo");
  // En un bloque de respuestas no hablas ni mueves el texto: estar ahí es ir en tiempo mientras dure su hueco
  const w = plan.inicioBloque[resp[0]] + 1, [a, b] = [tiempoPrevisto(plan, plan.inicioBloque[resp[0]]), tiempoPrevisto(plan, plan.inicioBloque[resp[0] + 1])];
  prueba("Parado en las respuestas: lo previsto es la hora del cronómetro mientras dure su hueco", Math.abs(tiempoPrevisto(plan, w, a + 40) - (a + 40)) < 0.01 && Math.abs(tiempoPrevisto(plan, w, a - 30) - a) < 0.01 && Math.abs(tiempoPrevisto(plan, w, b + 100) - b) < 0.01);
  prueba("Fuera de las respuestas, la hora del cronómetro no cambia lo previsto", tiempoPrevisto(plan, 5, 999) === tiempoPrevisto(plan, 5));
  // Sin estilos (todo «Normal»): manda el «(m:ss)» del final del texto
  comprobar(bloquesHtml(HTML.replace(/<p class="[^"]*">/g, "<p>")), "Sin estilos, solo con el texto");
  prueba("Un texto bíblico o una referencia entre paréntesis no se toma por un tiempo", vistaDePlan([{ tagName: "P", className: "", textContent: "Como dice (Sl 66:19, 20)" }, { tagName: "P", className: "", textContent: "[Lee Romanos 2:21]" }]).every((b) => b.className === ""));
  // Word de ida y vuelta (estilos «Punto del bosquejo», «No hablo yo», «Instrucción del bosquejo»)
  const blob = await buildDocx("Inventado", HTML, { datos: null });
  const res = await mammoth.convertToHtml({ buffer: Buffer.from(await blob.arrayBuffer()) }, { styleMap: STYLE_MAP_BOSQUEJO });
  comprobar(bloquesHtml(res.value), "Al abrir el Word");
  // Un discurso de antes, solo con «(N min)» en los títulos: igual que siempre (por palabras dentro de cada parte)
  const viejo = bloquesHtml(`<h2>A (4 min)</h2><p>${pal(100, "x")}</p><h2>B (6 min)</h2><p>${pal(50, "y")}</p>`);
  const pv = crearPlan(viejo, 10);
  const porPalabras = (w) => { const s = pv.secciones.find((x) => w < x.palabraFin); return s.tInicio + ((w - s.palabraInicio) / (s.palabraFin - s.palabraInicio)) * (s.tFin - s.tInicio); };
  prueba("Un discurso solo con «(N min)» en los títulos va como antes (por palabras dentro de cada parte)", pv.tramos === null && pv.secciones.length === 2 && [0, 51, 127, 150].every((w) => Math.abs(tiempoPrevisto(pv, w, 999) - porPalabras(w)) < 0.01), [0, 51, 127, 150].map((w) => Math.round(tiempoPrevisto(pv, w))).join(" / "));
}

console.log(fallos ? `\n${fallos} fallos` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
