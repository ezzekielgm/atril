/* Guía de Atril: qué hace cada función y dónde está. Se carga solo al abrirla.
   Pensada para quien la estrena: frases cortas, cada cosa con su «Dónde». */

const SECCIONES = (p) => [
  {
    id: "empezar", icon: "open", titulo: "Empezar",
    intro: "Atril sirve para leer tus discursos con letra grande, presentarlos con cronómetro, retocarlos y tomar notas. Funciona sin internet y todo se queda en tu dispositivo: no hay cuentas.",
    items: [
      ["share", "Instálala como una app", p.android
        ? "En Chrome, menú ⋮ → «Instalar aplicación» (o «Añadir a pantalla de inicio»). Así se abre a pantalla completa y funciona sin conexión."
        : "En Safari, toca Compartir → «Añadir a pantalla de inicio». Así se abre a pantalla completa y funciona sin conexión. (En Android: Chrome → menú ⋮ → «Instalar aplicación».)",
        p.android ? "Chrome" : "Safari"],
      ["open", "Abre tu Word", "Elige un .docx de Archivos, iCloud, OneDrive o el correo. Se conservan los títulos, las negritas, los colores y los resaltados. Si luego lo cambias en el PC y lo vuelves a abrir, Atril te ofrece sustituirlo sin perder nada.", "Inicio → Abrir Word"],
      ["plus", "Escribe uno nuevo", "En blanco o con plantilla: pones el título, los minutos y los puntos, y Atril prepara la introducción, los puntos y la conclusión con el tiempo repartido.", "Inicio → Nuevo discurso"],
      ["paste", "Haz un discurso desde un bosquejo", "Pega el bosquejo tal como lo copias (con sus partes «(20 mins.)», puntos, preguntas, instrucciones «[lee…]» y citas). Atril lo convierte en un discurso por partes: cada parte, un título con sus minutos; cada frase, un punto con un hueco debajo para escribir lo que vas a decir; las preguntas al público y las instrucciones, destacadas.", "Inicio → Nuevo → Desde un bosquejo (o, en el editor, Discurso → Añadir un bosquejo)"],
      ["template", "Atril en el ordenador", p.escritorio
        ? "Arriba, los menús (Archivo, Editar, Ver, Discurso, Ayuda); a la izquierda, todos tus discursos y notas (un clic abre uno, doble clic lo edita); a la derecha, el panel del discurso: tiempo por partes, esquema, ensayos, citas y dónde lo has dado. Ctrl+K busca en todo, Ctrl+E pasa de leer a editar y F5 presenta. Abre un Word con Ctrl+O, arrastrándolo o con clic derecho → «Abrir con» → Atril; «Guardar como Word» lo guarda encima del mismo archivo. Tus Word del trabajo siguen abriéndose con Word."
        : "Hay versión para Windows y Mac, con menús, tus discursos a la izquierda y el panel del discurso a la derecha; abre tus Word con «Abrir con» o arrastrándolos, y los guarda encima del mismo archivo. La web en el ordenador también se ve así (se puede quitar en Ajustes) y deja arrastrar un Word a la ventana.",
        p.escritorio ? "Inicio → Abrir Word" : "github.com/ezzekielgm/atril/releases"],
      ["pin", "Tu lista", "Arriba sale «Seguir donde lo dejaste». Con ⋯ puedes fijar un discurso arriba, renombrarlo, compartirlo, pasarlo a Notas o eliminarlo. El buscador encuentra por título, por texto o por el lugar donde lo diste.", "Inicio → ⋯ de cada discurso"],
    ],
  },
  {
    id: "leer", icon: "book", titulo: "Leer",
    intro: "Toca un discurso para abrirlo en modo lectura.",
    items: [
      ["aa", "Letra más grande o más pequeña", "Separa dos dedos sobre el texto para agrandar la letra y pellízcalo para achicarla. La página no se amplía: el texto se recoloca solo."],
      ["aa", "Letra, tema y duración", "Cambia el tamaño, el tema (claro, sepia u oscuro), el tipo de letra y el interlineado. Ahí también pones cuántos minutos tienes para el discurso.", "Lector → Letra"],
      ["up", "Barra de herramientas más pequeña", "La flecha de arriba a la derecha la minimiza: en el lector queda una sola fila con los botones solo con icono; en el editor, solo las pestañas (toca una para volver a verla). Atril recuerda cómo la dejaste.", "Lector y editor → ⌃ arriba a la derecha"],
      ["outline", "Esquema", "Los títulos y lo que has resaltado; toca uno para ir allí. Con el iPad en horizontal se queda al lado del texto y marca por dónde vas.", "Lector → Esquema"],
      ["bookmark", "Voy por aquí", "Dos toques en un párrafo lo marcan con una raya azul y se recuerda al volver. Un toque en el texto oculta las barras para tener toda la pantalla."],
      ["timer", "Cronómetro y ritmo", "Tócalo para empezar o pararlo. A su lado está la duración del discurso (tócala para cambiarla). Con una duración puesta verás si vas adelantado o retrasado. Si un título termina en «(5 min)», el ritmo se calcula por partes. Abajo ves en qué parte vas y cuánto queda.", "Lector o editor → arriba"],
      ["scroll", "Desplazamiento automático", "El texto sube solo a tu ritmo (si el discurso tiene duración, a la velocidad justa para acabar a tiempo). Un toque lo pausa.", "Lector → Desplazar (al lado de Presentar)"],
      ["search", "Buscar y tarjetas", "Busca una palabra (da igual tildes y mayúsculas) o ve una parte por pantalla en tarjetas. En el iPad, la barra de arriba va por grupos, como en Word: Presentar, Practicar, Leer y Documento; en «Más» queda lo demás.", "Lector → Buscar · Practicar → Tarjetas (en el móvil, en «Más»)"],
      ["book", "Citas bíblicas", "Las citas como «Sal 37:4» salen subrayadas: tócalas para abrir el versículo en JW Library o en jw.org.", "Toca la cita · Ajustes → Citas bíblicas"],
      ["paste", "El versículo debajo de la cita", "Abre la cita, copia el versículo y vuelve a Atril: te ofrece pegarlo debajo (o toca la cita → «Pegar el versículo copiado»). Queda en el discurso, en otro color, y sale en el Word. Atril no lo descarga solo: lo copias tú.", "Toca la cita"],
    ],
  },
  {
    id: "presentar", icon: "play", titulo: "Presentar",
    intro: "Para dar el discurso: pantalla limpia, cronómetro grande y nada que se toque sin querer.",
    items: [
      ["play", "Empezar", "Antes sale una comprobación rápida: el tiempo, la letra, si empiezas desde el principio o desde donde estás y que la pantalla no se apague. Toca «Presentar ahora». Verás el cronómetro, cuánto queda, la hora, en qué parte vas y cuál sigue.", "Lector → Presentar (el botón azul)"],
      ["timer", "El cronómetro, como un semáforo", "Tócalo para empezar; para pausarlo, mantenlo pulsado. Verde mientras hay tiempo, ámbar en el último minuto y rojo si te pasas."],
      ["scroll", "El texto sube solo", "Al poner en marcha el cronómetro, el texto empieza a subir a tu ritmo (el de la duración del discurso). Arriba tienes el interruptor «Desplazar» para apagarlo o encenderlo, «−» y «+» para la velocidad y «A−» y «A+» para la letra. Si pausas el cronómetro, se para; si tocas o arrastras el texto, espera a que lo sueltes.", "Presentar → arriba"],
      ["down", "Pasar página", "Toca la parte de abajo de la pantalla para avanzar y la de arriba para volver. También puedes deslizar el dedo.", "Se puede quitar en Ajustes"],
      ["next", "Por dónde sigues", "Al pasar página, las dos líneas por las que sigues (las que estaban abajo) se iluminan un momento arriba, para encontrar el sitio al volver a mirar."],
      ["lock", "Salir y poner a cero", "Toca «Salir» arriba a la derecha, o el centro de la pantalla: en medio aparece «Mantén pulsado para salir» (mantén el dedo hasta que se llene; si solo lo tocas, te pregunta) y «Cronómetro a cero». Ni los toques sueltos ni el gesto de «atrás» te sacan del discurso."],
      ["lock", "Que no se salga de la app", p.android
        ? "El gesto de ir a la pantalla de inicio es del sistema y ninguna app lo puede bloquear. Usa «Fijar aplicaciones» de Android (Ajustes → Seguridad)."
        : "El gesto de ir a la pantalla de inicio es del sistema y ninguna app lo puede bloquear. Usa «Acceso guiado»: Ajustes → Accesibilidad → Acceso guiado; luego, en Atril, tres pulsaciones del botón superior (o del de inicio). En Android: «Fijar aplicaciones»."],
      ["history", "Si se cierra", "Al volver a abrir Atril estarás en el mismo sitio, con el cronómetro en marcha."],
    ],
  },
  {
    id: "ensayar", icon: "history", titulo: "Ensayar",
    items: [
      ["clock", "Minutos de cada parte", "Pon la duración del discurso en «Letra». En el editor, «Minutos de la parte» añade «(5 min)» al título de cada parte para llevar el ritmo por partes.", "Editor → Discurso"],
      ["history", "Ensayos", "Cada vez que pones el cronómetro a cero tras 30 segundos o más se guarda el ensayo, con el tiempo de cada parte comparado con tu objetivo.", "Lector → Practicar → Ensayos"],
      ["bookmark", "Cómo vas", "Con tus últimos ensayos, Atril te dice tu tiempo habitual, qué parte se pasa más y qué practicar. Toca una parte para practicarla sola: el cronómetro se para al llegar a la siguiente y no cuenta como ensayo.", "Lector → Practicar → Ensayos"],
      ["mic", "Grabar tu voz", "Se graba mientras corre el cronómetro; luego te escuchas y saltas a cada parte. Las grabaciones se quedan en el dispositivo.", "Ajustes → Grabar audio al ensayar"],
      ["timer", "Reparto del tiempo por partes y puntos", "Elige cuánto dura cada parte y cada punto con − y + (de 30 en 30 segundos): lo que das a uno se lo quitas a los siguientes y el total no cambia. «Repartir por igual» y «Según lo que he escrito» lo hacen solos; los vídeos tienen su duración fija y cada pregunta puede llevar su tiempo de respuestas del público. El cronómetro, Presentar, los ensayos y «Cómo vas» usan ese reparto.", "Lector → Reparto del tiempo, o Editor → Discurso → Reparto del tiempo"],
      ["clock", "Tiempo en el que no hablo yo", "Respuestas del público, un vídeo o una demostración: márcalos como «No hablo yo» con su tiempo y el total cuadra («Hablo yo 14:55 · No hablo yo 5:05 · Total 20:00»). El ritmo no los cuenta como habla y, al presentar, el texto espera y el aviso cuenta atrás («Respuestas del público · 1:42»). Para poner un tiempo exacto, toca el tiempo y escribe «3 min» o «1:30».", "Reparto del tiempo → ⋯ de un punto, o Editor → Discurso → Tiempo sin hablar"],
      ["word", "Dónde se guarda el Word (en el ordenador)", "Con un Word abierto desde el ordenador, «Guardar como Word» lo guarda encima y el aviso dice la ruta entera («Guardado en: C:\\…»), con «Ver carpeta». En el panel del discurso, «Word en el ordenador» muestra dónde está. Para elegir otra carpeta: Archivo → «Guardar como Word en otra carpeta…» (Ctrl+Mayús+S). En el navegador, el Word va a la carpeta de descargas (normalmente «Descargas»).", "Archivo → Guardar como Word en otra carpeta…"],
      ["calendar", "Dónde lo he dado", "Apunta la fecha, el lugar y unas notas. Si vas a darlo donde ya lo diste, te avisa.", "Lector → Más, o ⋯ del discurso"],
    ],
  },
  {
    id: "editar", icon: "edit", titulo: "Editar",
    intro: "Como en Word: arriba, pestañas con los botones. Se guarda solo mientras escribes.",
    items: [
      ["edit", "Abrir el editor", "Desde el lector, o desde ⋯ en la lista.", "Lector → Editar"],
      ["timer", "Cronómetro mientras escribes", "También en el editor, aunque el discurso sea nuevo: tócalo para empezar o pararlo sin que se cierre el teclado. Ámbar en el último minuto de la duración y rojo si te pasas. Lo que cronometras escribiendo no cuenta como ensayo; si vienes del lector con un ensayo en marcha, sigue contando.", "Editor → arriba"],
      ["paste", "Portapapeles", "Pegar (con su formato, como Word), «Solo texto», Cortar, Copiar y «Formato»: copia el formato de donde está el cursor y se lo da a lo siguiente que selecciones.", "Editor → Inicio → Portapapeles"],
      ["marker", "Fuente", "Tipo y tamaño de letra (8 a 36, como en Word), agrandar y encoger (A▴ A▾), negrita, cursiva, subrayado, tachado, subíndice y superíndice, resaltador de 4 colores, color de letra, mayúsculas y minúsculas («Aa») y borrar formato. Selecciona el texto y toca el botón. La cinta va en dos filas y se desliza de lado: arrastra con el dedo para ver más botones.", "Editor → Inicio → Fuente"],
      ["justif", "Párrafo, estilos y edición", "Viñetas y numeración, sangría, ordenar de la A a la Z, marcas de párrafo (¶), alinear (izquierda, centro, derecha, justificar) e interlineado (1,0 a 3,0); estilos Normal, Título 1 a 4 y Cita; buscar, reemplazar y seleccionar todo; y Dictar. Todo sale igual en el Word, y al abrir un Word se conservan la alineación y la sangría.", "Editor → Inicio"],
      ["word", "La cinta, como en Word", "Las mismas pestañas que Word y en el mismo orden: Archivo (nuevo, guardar como Word o PDF, compartir y versiones), Inicio, Insertar, Disposición (saltos, sangría, interlineado y alinear), Referencias (índice y texto bíblico), Revisar y Vista. Al final, «Discurso», la de Atril: partes con sus minutos, pausas y duración. Las pestañas y la cinta se deslizan de lado con el dedo.", "Editor → pestañas de arriba"],
      ["plus", "Insertar", "Un salto de página, una tabla (dentro de ella, filas y columnas), una imagen de Fotos o una foto con la cámara, un dibujo o escritura a mano, un vínculo (y quitarlo), la fecha o la hora, una línea o un símbolo.", "Editor → Insertar"],
      ["book", "Referencias", "Tabla de contenido (un índice con los títulos) y el texto bíblico de la cita donde está el cursor.", "Editor → Referencias"],
      ["clock", "Discurso", "Una parte nueva con sus minutos, los minutos de la parte donde estás, una pausa «‖» y cuánto dura cada parte.", "Editor → Discurso"],
      ["search", "Revisar", "Ortografía (las palabras mal escritas, subrayadas; se puede apagar), leer en voz alta (lo seleccionado o desde el cursor), buscar y reemplazar, y cuánto dura. Si seleccionas texto, abajo dice cuántas palabras son y cuánto tardas en decirlas.", "Editor → Revisar"],
      ["panel", "Vista", "Modo de lectura, enfoque (esconde la cinta), panel de navegación (con el iPad en horizontal, a la izquierda: cada parte con lo que dura y flechas para subirla o bajarla), letra más grande o más pequeña, volver al 100 % y letra y tema.", "Editor → Vista"],
      ["history", "Versiones anteriores", "Atril guarda una copia cada vez que empiezas a editar. Si te equivocas, recupera la que quieras (se guardan las 10 últimas).", "Editor → Archivo → Historial de versiones"],
      ["marker", "Qué significa cada color", "Ponle nombre a cada color (por ejemplo, amarillo = ideas clave). Sale en los botones del editor y en el filtro del esquema.", "Ajustes, o ⋯ del editor"],
      ["template", "Con teclado", "⌘B negrita, ⌘I cursiva, ⌘F buscar, ⌘⌥1, 2 y 3 títulos…", "Editor → ⋯ → Atajos de teclado"],
    ],
  },
  {
    id: "lapiz", icon: "pluma", titulo: "Lápiz y voz",
    items: [
      ["pluma", "Escribir con el lápiz y que pase a letra", "En «Nota a mano», con «A texto» (de serie), escribe con el Apple Pencil y el iPad lo convierte en letra; cada línea queda como un párrafo de la nota. Para borrar, un garabato encima. También funciona en el editor. Tiene que estar activado en Ajustes del iPad → Apple Pencil → Escribir a mano.", "Notas → Nota a mano → A texto"],
      ["rotulador", "Nota a mano, tal como la escribes", "En «Nota a mano», toca «A mano»: se guarda tu letra, como un dibujo (el bolígrafo es fino de serie; hay tres grosores). Si luego quieres el texto, Compartir → Para Claude → «Con lo escrito a mano (PDF)».", "Notas → Nota a mano → A mano"],
      ["pluma", "Solo lápiz: la mano apoyada no pinta", "Con «Solo lápiz» encendido, el dedo y la palma no pintan, solo mueven la hoja. Se enciende solo la primera vez que Atril ve el Apple Pencil y se acuerda. Si apoyas la mano antes que el lápiz, manda el lápiz.", "Nota a mano → «A mano» → Solo lápiz"],
      ["pluma", "Suavizado y diagnóstico del lápiz", "«Suavizado» (Nada, Medio, Fuerte) alisa lo que escribe el lápiz: prueba cuál te gusta. Si algo falla, toca «Diagnóstico»: enseña qué entrega cada toque (lápiz o dedo, presión, inclinación, si el sistema cancela el toque, si las coordenadas llegan redondeadas). Escribe unas líneas y haz una captura, o toca «Copiar los últimos trazos (datos)».", "Nota a mano → «A mano» → Suavizado y Diagnóstico"],
      ["mic", "Seguir mi voz (experimental)", "Mientras ensayas o presentas, Atril te escucha, resalta la frase por la que vas y mueve el texto para que no la pierdas, aunque te saltes un trozo. La primera vez descarga un reconocedor de voz (unos 40 MB, mejor con wifi); después funciona sin internet y tu voz no sale del iPad. Es experimental: puede perderse si improvisas mucho o hay eco.", "Lector → Practicar → Seguir mi voz, o «Antes de presentar»"],
      ["mic", "Dictar", "Se abre el teclado: toca su micrófono y habla. Di «coma», «punto» o «nuevo párrafo».", "Notas → Dictar, o Editor → Inicio → Dictar"],
    ],
  },
  {
    id: "notas", icon: "note", titulo: "Notas",
    items: [
      ["note", "Notas rápidas", "Ideas sueltas, apuntes o borradores. Se guardan solas.", "Pestaña Notas → Nueva nota"],
      ["book", "Leer en grande", "Abre la nota en el lector, con letra grande, como un discurso.", "⋯ de la nota"],
      ["move", "Pasar a Discursos", "Cuando una nota se convierte en discurso, pásala a su pestaña.", "⋯ de la nota"],
    ],
  },
  {
    id: "compartir", icon: "share", titulo: "Compartir y guardar",
    items: [
      ["chat", "Mandar por WhatsApp", "Se abre WhatsApp con el texto escrito y eliges el chat. Sale con negritas y cursivas (*así*); si lo prefieres, quítalas con el interruptor.", "⋯ → Compartir, Lector → Más → Compartir, o el botón de compartir del editor"],
      ["share", "A otra app o copiado", "«Otra app» abre la lista del sistema: correo, Mensajes, Telegram, Notas, Claude… «Copiar el texto» lo deja listo para pegar donde quieras.", "⋯ → Compartir"],
      ["book", "Para JW Library", "Copia tus notas (por ejemplo, las de una asamblea) o tu discurso como texto limpio, con el título en la primera línea, para pegarlo en una nota de JW Library. En el iPad, el aviso tiene «Abrir JW Library». JW Library no abre archivos hechos por otras apps, por eso se pega.", "⋯ → Compartir → Para JW Library"],
      ["chispa", "Para Claude", "Copia tus notas o tu discurso con la petición ya escrita (ordenar las notas, mejorar el discurso o resumir); abres Claude y lo pegas. Si escribiste a mano, prepara el PDF y copia la petición para pegarla al mandárselo.", "⋯ → Compartir → Para Claude"],
      ["word", "Como archivo", "Word (se abre en Word, Pages o Google Docs) o PDF (para leerlo o imprimirlo tal cual, con letra normal, grande o muy grande y las mismas letras de Atril, con todas las tildes y comillas).", "⋯ → Compartir → Como archivo"],
      ["word", "El Word del PC, al día", p.escritorio
        ? "«Guardar como Word» lo guarda encima del Word que abriste (si lo tienes abierto en Word, ciérralo antes). Si ese Word ha cambiado fuera de Atril, te avisa antes de sustituirlo."
        : "Si un discurso vino de un Word y lo cambias aquí, su tarjeta dice «Cambiado en el iPad». «Guardar como Word» lo crea con el mismo nombre: Guardar en Archivos → la misma carpeta → «Reemplazar».", "⋯ → Guardar como Word"],
      ["clock", "Tus tiempos van dentro del Word", "El Word que guarda Atril lleva dentro la duración, tus ensayos y dónde lo has dado (Word lo conserva aunque lo edites). Al abrirlo con Atril en otro dispositivo, llega con todo. Al compartirlo con otros no se pone.", "⋯ → Guardar como Word"],
      ["escudo", "Copia de seguridad", "Todo está solo en este dispositivo: si borras la app, se borra. Abajo en el inicio ves la «Protección»: cuándo fue la última copia y cuánto has cambiado desde entonces. Guarda la copia en OneDrive o iCloud; Atril te lo recuerda cada semana.", "Inicio, abajo; Ajustes → Hacer copia de seguridad"],
      ["download", "Actualizaciones", p.escritorio
        ? "Cuando hay una versión nueva para el ordenador, Atril te avisa: descarga el instalador y ábrelo; se instala encima y conserva tus discursos y notas."
        : "Atril se actualiza sola y tus datos no se tocan. Para mirarlo ahora mismo, «Buscar actualizaciones». Cuando cambia algo, al abrirla te enseña las «Novedades».", "Ajustes → Versión"],
      ["chat", "Contar un problema o una idea", "Abre WhatsApp (u otra app) con un mensaje para Ezequiel, que ha hecho Atril, con la versión que tienes; eliges su chat y escribes qué ha pasado.", "Ajustes → Ayuda"],
    ],
  },
];

function h(tag, attrs = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of hijos.flat()) if (c != null && c !== false) n.append(c);
  return n;
}

let abierta = null;

/**
 * Abre la guía a pantalla completa.
 * @param {{seccion?: string, icon: (n: string) => string, alProbar?: () => void, ios?: boolean, android?: boolean}} op
 */
export function abrirGuia({ seccion, icon, alProbar, android = false, escritorio = false } = {}) {
  if (abierta) abierta.cerrar();
  const secciones = SECCIONES({ android, escritorio });
  const chips = h("nav", { class: "guia-chips", "aria-label": "Apartados de la guía" });
  const cuerpo = h("div", { class: "guia-body" });
  const wrap = h("div", { class: "guia-wrap" });
  cuerpo.append(wrap);

  wrap.append(
    h("p", { class: "guia-intro", text: "Aquí tienes qué hace cada cosa y dónde está. Toca un apartado arriba para ir directo." }),
    alProbar ? h("div", { class: "guia-probar" },
      h("button", { class: "btn primary", id: "guia-probar", html: icon("book") + "<span>Probar con un ejemplo</span>", onclick: () => cerrar().then(alProbar) })) : null,
  );
  for (const s of secciones) {
    const sec = h("section", { class: "guia-sec", id: "guia-" + s.id },
      h("h3", { html: icon(s.icon) + `<span></span>` }),
      s.intro ? h("p", { text: s.intro }) : null,
      h("ul", { class: "guia-items" }, s.items.map(([ic, titulo, texto, donde]) =>
        h("li", {},
          h("span", { class: "guia-ic", html: icon(ic) }),
          h("b", { text: titulo }),
          h("span", { class: "guia-txt" }, texto, donde ? h("span", { class: "guia-donde", text: donde }) : null)))));
    sec.querySelector("h3 span").textContent = s.titulo;
    wrap.append(sec);
    chips.append(h("button", { "data-sec": s.id, "aria-pressed": "false", html: icon(s.icon) + `<span>${s.titulo}</span>`, onclick: () => ir(s.id, true) }));
  }
  wrap.append(h("p", { class: "guia-pie", text: "¿Algo no funciona o se te ocurre una mejora? Cuéntaselo a quien te pasó Atril." }));

  const botonCerrar = h("button", { id: "guia-cerrar", text: "Cerrar", onclick: () => cerrar() });
  const raiz = h("div", { class: "guia", id: "guia", role: "dialog", "aria-modal": "true", "aria-label": "Guía de Atril" },
    h("header", { class: "guia-bar" }, h("h2", { html: icon("guia") + "<span>Guía de Atril</span>" }), botonCerrar),
    chips, cuerpo);
  document.body.append(raiz);

  const marcar = (id) => {
    for (const b of chips.children) {
      const si = b.dataset.sec === id;
      b.setAttribute("aria-pressed", String(si));
      if (si) {
        const izq = b.offsetLeft - 12, der = b.offsetLeft + b.offsetWidth - chips.clientWidth + 12;
        if (chips.scrollLeft > izq) chips.scrollLeft = izq;
        else if (chips.scrollLeft < der) chips.scrollLeft = der;
      }
    }
  };
  let saltando = 0;
  function ir(id, suave) {
    const sec = wrap.querySelector("#guia-" + id);
    if (!sec) return;
    marcar(id);
    clearTimeout(saltando);
    saltando = setTimeout(() => { saltando = 0; }, suave ? 700 : 50);
    cuerpo.scrollTo({ top: sec.offsetTop - 8, behavior: suave ? "smooth" : "auto" });
  }
  cuerpo.addEventListener("scroll", () => {
    if (saltando) return;
    const tope = cuerpo.scrollTop + 60;
    let actual = secciones[0].id;
    for (const s of secciones) { const n = wrap.querySelector("#guia-" + s.id); if (n.offsetTop <= tope) actual = s.id; }
    if (cuerpo.scrollTop + cuerpo.clientHeight >= cuerpo.scrollHeight - 4) actual = secciones[secciones.length - 1].id;
    marcar(actual);
  }, { passive: true });

  // «Atrás» (Android, o el gesto) cierra la guía en vez de cambiar de pantalla
  history.pushState({ atril: "guia" }, "");
  let alCerrar = null;
  const quitar = () => {
    if (!raiz.isConnected) return;
    raiz.remove();
    document.removeEventListener("keydown", tecla, true);
    window.removeEventListener("popstate", atras);
    abierta = null;
    const r = alCerrar; alCerrar = null;
    if (r) r();
  };
  function atras() { quitar(); }
  function tecla(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cerrar(); }
  }
  /** Cierra y quita el paso del historial; la promesa se cumple cuando ya se ha vuelto. */
  function cerrar() {
    return new Promise((ok) => {
      if (!raiz.isConnected) { ok(); return; }
      if (history.state && history.state.atril === "guia") {
        alCerrar = ok;
        history.back();
        setTimeout(quitar, 600); // por si el navegador no avisa
      } else { quitar(); ok(); }
    });
  }
  window.addEventListener("popstate", atras);
  document.addEventListener("keydown", tecla, true);
  abierta = { cerrar };

  marcar(secciones[0].id);
  requestAnimationFrame(() => { if (seccion) ir(seccion, false); botonCerrar.focus({ preventScroll: true }); });
  return abierta;
}
