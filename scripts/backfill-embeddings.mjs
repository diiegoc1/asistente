// Genera embeddings para los fragmentos que todavía no lo tienen.
// Ejecutar una vez: node --env-file=.env.local scripts/backfill-embeddings.mjs
import { embedTexto, vectorLiteral, mapConLimite } from "../lib/embeddings.mjs";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY en el entorno");
  process.exit(1);
}

const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
};

async function obtenerFragmentos() {
  const todos = [];
  const tamano = 500;
  let offset = 0;
  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/fragmentos?select=id,articulo,texto,embedding&order=id&offset=${offset}&limit=${tamano}`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error("No se pudieron leer los fragmentos: " + res.status);
    const lote = await res.json();
    todos.push(...lote);
    if (lote.length < tamano) break;
    offset += tamano;
  }
  return todos;
}

try {
  const fragmentos = await obtenerFragmentos();
  const pendientes = fragmentos.filter((f) => f.embedding == null);
  console.log(`Fragmentos: ${fragmentos.length} · sin embedding: ${pendientes.length}`);

  let guardados = 0;
  const pausa = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  await mapConLimite(pendientes, 2, async (f) => {
    await pausa(150);
    const vector = vectorLiteral(await embedTexto(`${f.articulo}. ${f.texto}`));
    const res = await fetch(`${SUPABASE_URL}/rest/v1/fragmentos?id=eq.${f.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ embedding: vector }),
    });
    if (!res.ok) throw new Error(`No se pudo actualizar el fragmento ${f.id}: ${res.status}`);
    guardados++;
    if (guardados % 20 === 0) console.log(`Actualizados ${guardados}/${pendientes.length}`);
  });

  console.log(`Listo: ${guardados} embeddings guardados.`);
} catch (err) {
  console.error("Error:", err.message);
  process.exit(1);
}
