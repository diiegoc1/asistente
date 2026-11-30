// Extra 9.1: guarda un PDF ya troceado en el navegador.
// La service key y la contraseña viven solo en variables de entorno del servidor.
import { embedTexto, vectorLiteral, mapConLimite } from "../lib/embeddings.mjs";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

const MAX_TEXTO = 400000;
const MAX_FRAGMENTOS = 400;

export async function POST(req) {
  if (!SUPABASE_URL || !SERVICE_KEY || !ADMIN_PASSWORD) {
    return Response.json({ error: "Falta configuración del servidor (variables de entorno)." }, { status: 500 });
  }

  const datos = await req.json().catch(() => ({}));
  if (datos.password !== ADMIN_PASSWORD) {
    return Response.json({ error: "Contraseña incorrecta." }, { status: 401 });
  }

  const titulo = typeof datos.titulo === "string" ? datos.titulo.trim().slice(0, 200) : "";
  const texto = typeof datos.texto === "string" ? datos.texto : "";
  const paginas = Number.isInteger(datos.paginas) && datos.paginas > 0 ? datos.paginas : null;
  const fragmentos = datos.fragmentos;

  if (!titulo || !texto || texto.length > MAX_TEXTO) {
    return Response.json({ error: "Título o texto inválido." }, { status: 400 });
  }
  if (!Array.isArray(fragmentos) || !fragmentos.length || fragmentos.length > MAX_FRAGMENTOS) {
    return Response.json({ error: "La cantidad de fragmentos debe estar entre 1 y " + MAX_FRAGMENTOS + "." }, { status: 400 });
  }
  if (fragmentos.some((f) => typeof f?.articulo !== "string" || typeof f?.texto !== "string" || f.texto.length > MAX_TEXTO)) {
    return Response.json({ error: "Hay fragmentos inválidos." }, { status: 400 });
  }

  const cabeceras = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
  };

  let vectores;
  try {
    vectores = await mapConLimite(fragmentos, 6, (f) => embedTexto(`${f.articulo}. ${f.texto}`));
  } catch (err) {
    return Response.json({ error: "No se pudieron generar los embeddings: " + err.message }, { status: 502 });
  }

  try {
    const resDoc = await fetch(`${SUPABASE_URL}/rest/v1/documentos`, {
      method: "POST",
      headers: { ...cabeceras, Prefer: "return=representation" },
      body: JSON.stringify({ titulo, texto }),
    });
    if (!resDoc.ok) throw new Error("No se pudo crear el documento en Supabase");
    const [doc] = await resDoc.json();

    const resFrag = await fetch(`${SUPABASE_URL}/rest/v1/fragmentos`, {
      method: "POST",
      headers: { ...cabeceras, Prefer: "return=minimal" },
      body: JSON.stringify(
        fragmentos.map((f, i) => ({
          documento_id: doc.id,
          articulo: f.articulo.slice(0, 200),
          texto: f.texto,
          embedding: vectorLiteral(vectores[i]),
        }))
      ),
    });
    if (!resFrag.ok) throw new Error("No se pudieron guardar los fragmentos");

    return Response.json({
      id: doc.id,
      titulo,
      paginas,
      caracteres: texto.length,
      fragmentos: fragmentos.length,
      partes: fragmentos.map((f, i) => ({
        n: i + 1,
        articulo: f.articulo.slice(0, 200),
        caracteres: f.texto.length,
      })),
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 502 });
  }
}
