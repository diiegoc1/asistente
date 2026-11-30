// Helper compartido: genera embeddings con Gemini (gemini-embedding-001, 768 dimensiones).
const MODELO = process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001";
const DIMENSIONES = 768;

const MAX_REINTENTOS = 4;
const ESPERAS_MS = [2000, 4000, 8000, 16000];

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function embedTexto(texto) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Falta GEMINI_API_KEY para generar embeddings");

  let ultimoError = "";
  for (let intento = 0; intento <= MAX_REINTENTOS; intento++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:embedContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        model: `models/${MODELO}`,
        content: { parts: [{ text: texto }] },
        outputDimensionality: DIMENSIONES,
      }),
    });

    if (res.ok) {
      const datos = await res.json();
      const valores = datos.embedding?.values;
      if (!Array.isArray(valores) || valores.length !== DIMENSIONES) {
        throw new Error("El embedding devuelto no tiene la dimensión esperada");
      }
      return valores;
    }

    const cuerpo = await res.text().catch(() => "");
    ultimoError = `${res.status}: ${cuerpo.slice(0, 180)}`;

    const reintentable = res.status === 429 || (res.status >= 500 && res.status < 600);
    if (!reintentable || intento === MAX_REINTENTOS) break;

    const retryAfter = Number(res.headers.get("retry-after"));
    const ms = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : ESPERAS_MS[intento];
    console.warn(`Gemini ${res.status}: reintentando en ${Math.round(ms / 1000)}s (${intento + 1}/${MAX_REINTENTOS})...`);
    await esperar(ms);
  }

  throw new Error(`No se pudo generar el embedding (${ultimoError})`);
}

export function vectorLiteral(valores) {
  return `[${valores.join(",")}]`;
}

// Ejecuta hasta "limite" tareas en paralelo, manteniendo el orden de los resultados.
export async function mapConLimite(items, limite, fn) {
  const resultados = new Array(items.length);
  let siguiente = 0;
  const trabajadores = Array.from({ length: Math.min(limite, items.length) }, async () => {
    while (siguiente < items.length) {
      const i = siguiente++;
      resultados[i] = await fn(items[i], i);
    }
  });
  await Promise.all(trabajadores);
  return resultados;
}
