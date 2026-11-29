// Estilos de párrafo de Word que Atril usa y reconoce al abrir un Word (sin dependencias: lo usan main.js y docx-export.js).

/** Estilos de Word de los puntos, preguntas al público e instrucciones de un bosquejo (Atril los reconoce al abrir el Word). */
export const ESTILOS_BOSQUEJO = [
  { clase: "punto", id: "PuntoBosquejo", nombre: "Punto del bosquejo", run: { color: "1F2937" }, borde: "1D4ED8" },
  { clase: "pregunta", id: "PreguntaPublico", nombre: "Pregunta al público", run: { italics: true, color: "5B21B6" }, borde: "7C3AED" },
  { clase: "instruccion", id: "InstruccionBosquejo", nombre: "Instrucción del bosquejo", run: { size: 22, color: "0F5E7A" }, borde: "0E7490" },
  // Tiempo en el que no habla él (respuestas del público, demostración…): lleva su tiempo fijo «(2:00)» al final
  { clase: "publico", id: "NoHabloYo", nombre: "No hablo yo", run: { italics: true, color: "4B5563" }, borde: "6B7280" },
];

/** Para mammoth (al abrir un Word): estilo de párrafo → párrafo de Atril. */
export const STYLE_MAP_BOSQUEJO = ESTILOS_BOSQUEJO.map((e) => `p[style-name='${e.nombre}'] => p.${e.clase}:fresh`);
