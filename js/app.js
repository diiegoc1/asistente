const $ = (s) => document.querySelector(s);

function mensaje(clase) {
  const div = document.createElement("div");
  div.className = "msg " + clase;
  $("#mensajes").append(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });
  return div;
}

function conCitas(texto) {
  const p = document.createElement("p");
  for (const parte of texto.split(/(\[\d+\])/)) {
    if (/^\[\d+\]$/.test(parte)) {
      const sup = document.createElement("sup");
      sup.textContent = parte;
      p.append(sup);
    } else {
      p.append(parte);
    }
  }
  return p;
}

async function preguntar(pregunta) {
  mensaje("yo").textContent = pregunta;
  const caja = mensaje("ia");
  caja.textContent = "Buscando en el reglamento…";
  try {
    const res = await fetch("/api/preguntar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pregunta }),
    });
    const datos = await res.json();
    if (!res.ok) throw new Error(datos.error);
    caja.replaceChildren(conCitas(datos.respuesta));
    for (const f of datos.fuentes) {
      const det = document.createElement("details");
      const sum = document.createElement("summary");
      sum.textContent = `[${f.n}] ${f.articulo}`;
      det.append(sum, f.texto);
      caja.append(det);
    }
  } catch (err) {
    caja.textContent = "✗ " + err.message;
  }
}

$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  preguntar($("#pregunta").value.trim());
  $("#pregunta").value = "";
});

$("#sugerencias").addEventListener("click", (e) => {
  if (e.target.tagName === "BUTTON") preguntar(e.target.textContent);
});
