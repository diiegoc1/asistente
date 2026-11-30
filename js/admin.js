const $ = (s) => document.querySelector(s);

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";

const MAX_PAGINAS = 100;
const PALABRAS_POR_BLOQUE = 150;
const SOLAPAMIENTO = 30;

let claveAdmin = "";

$("#login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const clave = $("#clave").value.trim();
  if (!clave) return;

  try {
    const res = await fetch("/api/verificar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: clave }),
    });

    if (!res.ok) {
      const datos = await res.json().catch(() => ({}));
      $("#clave").value = "";
      $("#clave").focus();
      $("#loginError").textContent = datos.error || "Contraseña incorrecta.";
      return;
    }

    claveAdmin = clave;
    $("#loginError").textContent = "";
    $("#login").hidden = true;
    $("#panel").hidden = false;
  } catch (err) {
    $("#loginError").textContent = "No se pudo verificar. " + err.message;
  }
});

function estado(texto, tipo = "") {
  const p = $("#estado");
  p.textContent = texto;
  p.className = tipo;
}

function trocear(texto) {
  const conArticulos = /(^|\n)Art[íi]culo\s+\d+/m.test(texto);

  if (conArticulos) {
    return texto
      .split(/\n(?=Art[íi]culo\s+\d+)/)
      .map((x) => x.trim())
      .filter((x) => x.length > 20)
      .map((parte) => ({
        articulo: (parte.match(/^Art[íi]culo\s+\d+[^\n]*/) || [])[0] || "Introducción",
        texto: parte,
      }));
  }

  const palabras = texto.split(/\s+/).filter(Boolean);
  const salto = PALABRAS_POR_BLOQUE - SOLAPAMIENTO;
  const partes = [];
  for (let i = 0; i < palabras.length; i += salto) {
    const bloque = palabras.slice(i, i + PALABRAS_POR_BLOQUE).join(" ");
    if (bloque.length > 20) {
      partes.push({ articulo: `Párrafo ${partes.length + 1}`, texto: bloque });
    }
    if (i + PALABRAS_POR_BLOQUE >= palabras.length) break;
  }
  return partes;
}

async function extraerTexto(file) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const paginas = Math.min(pdf.numPages, MAX_PAGINAS);
  const trozos = [];
  for (let n = 1; n <= paginas; n++) {
    const page = await pdf.getPage(n);
    const contenido = await page.getTextContent();
    trozos.push(contenido.items.map((i) => i.str).join(" ").replace(/\s+/g, " ").trim());
  }
  return { texto: trozos.join("\n"), paginas };
}

$("#subir").addEventListener("click", async () => {
  const file = $("#pdf").files[0];
  if (!file) return estado("Elegí un PDF primero.", "err");

  estado("Extrayendo texto del PDF…");
  try {
    const { texto, paginas } = await extraerTexto(file);
    if (texto.length < 50) return estado("No se pudo extraer texto del PDF.", "err");

    const fragmentos = trocear(texto);
    if (!fragmentos.length) return estado("No se generaron fragmentos.", "err");

    estado(`Guardando ${fragmentos.length} fragmentos…`);
    const res = await fetch("/api/cargar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titulo: file.name, texto, paginas, password: claveAdmin, fragmentos }),
    });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(datos.error || "Error al guardar");

    const lineas = [
      `✅ "${datos.titulo}" guardado como documento ${datos.id}`,
      `Páginas: ${datos.paginas ?? "?"} · Caracteres extraídos: ${datos.caracteres}`,
      `Fragmentos (${datos.fragmentos}):`,
      ...(datos.partes || []).map((p) => ` [${p.n}] ${p.articulo} · ${p.caracteres} caracteres`),
    ];
    estado(lineas.join("\n"), "ok");
  } catch (err) {
    estado("✗ " + err.message, "err");
  }
});
