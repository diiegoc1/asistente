// Verifica la contraseña de administración antes de mostrar el panel de carga.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

export async function POST(req) {
  if (!ADMIN_PASSWORD) {
    return Response.json({ error: "Falta ADMIN_PASSWORD en el servidor." }, { status: 500 });
  }

  const datos = await req.json().catch(() => ({}));
  if (datos.password !== ADMIN_PASSWORD) {
    return Response.json({ error: "Contraseña incorrecta." }, { status: 401 });
  }

  return Response.json({ ok: true });
}
