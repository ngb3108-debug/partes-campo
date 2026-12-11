/* Partes de Campo – app web instalable para capataces. Servidor: Google Apps Script (ver config.js). */
"use strict";

const $app = document.getElementById("app");
const S = { yo: null, proyecto: null, cat: null, pila: [], gps: null, token: localStorage.getItem("token"), url: localStorage.getItem("url") };
const MINIS = {};

// ---------------------------------------------------------------- utilidades
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const opciones = (lista, sel, vacio = "— Elegir —") =>
  `<option value="">${vacio}</option>` + (lista || []).map((v) => `<option ${v === sel ? "selected" : ""}>${esc(v)}</option>`).join("");
const fechaLarga = (iso) => {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("es-PE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};
const ahoraLocal = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

function aviso(msg, esError = false) {
  const a = document.getElementById("aviso");
  a.textContent = msg;
  a.className = "ver" + (esError ? " error" : "");
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => (a.className = ""), esError ? 4500 : 2500);
}

// Llama al servidor de Google Apps Script. Se envía como texto plano para evitar bloqueos CORS.
async function api(accion, datos = {}, urlForzada) {
  const url = urlForzada || S.url;
  if (!url) throw new Error("Falta la dirección del servidor en config.js.");
  let r;
  try {
    r = await fetch(url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ accion, token: S.token, datos }) });
  } catch (e) { throw new Error("Sin conexión. Revisa la señal e inténtalo otra vez."); }
  const d = await r.json().catch(() => ({ error: "Respuesta inválida del servidor. Revisa la URL en config.js." }));
  if (d.codigo === 401) { S.yo = null; S.token = null; localStorage.removeItem("token"); irA(vLogin, [], true); }
  if (d.error) throw new Error(d.error);
  return d;
}

function barra(titulo, sub = "", atras = true) {
  document.getElementById("titulo").textContent = titulo;
  document.getElementById("subtitulo").textContent = sub;
  document.getElementById("btnAtras").hidden = !atras || S.pila.length < 2;
  document.getElementById("btnMenu").hidden = !S.yo;
}

// Navegación con soporte del botón "atrás" de Android
function irA(vista, args = [], reemplazar = false) {
  if (reemplazar) S.pila = [];
  S.pila.push({ vista, args });
  history.pushState({ n: S.pila.length }, "");
  pintar();
}
function atras() {
  if (S.pila.length > 1) { S.pila.pop(); pintar(); }
}
function pintar() {
  const { vista, args } = S.pila[S.pila.length - 1];
  window.scrollTo(0, 0);
  vista(...args);
}
window.addEventListener("popstate", () => { if (S.pila.length > 1) { S.pila.pop(); pintar(); } else history.pushState({}, ""); });
document.getElementById("btnAtras").onclick = () => history.back();
document.getElementById("btnMenu").onclick = async () => {
  if (!confirm("¿Cerrar sesión?")) return;
  await api("logout").catch(() => {});
  S.yo = null; S.token = null; localStorage.removeItem("token");
  irA(vLogin, [], true);
};

function pedirGPS() {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((ok) => navigator.geolocation.getCurrentPosition(
    (p) => { S.gps = { lat: p.coords.latitude, lon: p.coords.longitude, prec: Math.round(p.coords.accuracy) }; ok(S.gps); },
    () => ok(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }));
}

// ---------------------------------------------------------------- login
function vLogin() {
  barra("Partes de Campo", "", false);
  const guard = JSON.parse(localStorage.getItem("acceso") || "{}");
  $app.innerHTML = `
    <div class="logo"><div class="torre">🗼</div><h2 style="margin:6px 0 0">Registro diario de campo</h2>
      <p class="suave">Líneas de transmisión</p></div>
    <form class="tarjeta" id="f">
      <label>Código de proyecto</label><input name="proyecto" required autocapitalize="characters" value="${esc(guard.proyecto)}">
      <label>Usuario</label><input name="usuario" required autocapitalize="none" autocomplete="username" value="${esc(guard.usuario)}">
      <label>PIN</label><input name="pin" required type="password" inputmode="numeric" autocomplete="current-password">
      <button class="btn" type="submit">Ingresar</button>
    </form>`;
  document.getElementById("f").onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.proyecto = d.proyecto.trim().toUpperCase();
    const url = Object.entries(window.PROYECTOS || {}).find(([k]) => k.toUpperCase() === d.proyecto)?.[1];
    if (!url) return aviso("Código de proyecto no registrado en la app.", true);
    const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Ingresando…";
    try {
      const r = await api("login", d, url);
      localStorage.setItem("acceso", JSON.stringify({ proyecto: d.proyecto, usuario: d.usuario }));
      S.url = url; S.token = r.token;
      localStorage.setItem("url", url); localStorage.setItem("token", r.token);
      S.yo = r.usuario; S.proyecto = r.proyecto;
      await cargarCatalogos();
      irA(vInicio, [], true);
    } catch (err) { aviso(err.message, true); btn.disabled = false; btn.textContent = "Ingresar"; }
  };
}

async function cargarCatalogos() {
  S.cat = await api("catalogos");
  S.cat.listas = S.cat.listas || {};
}

// ---------------------------------------------------------------- inicio
async function vInicio() {
  barra(S.proyecto.nombre, S.yo.nombre, false);
  $app.innerHTML = `<p class="vacio">Cargando…</p>`;
  let partes = [];
  try { partes = (await api("partes")).partes; } catch (e) { aviso(e.message, true); }
  $app.innerHTML = `
    <h2>Mis partes diarios</h2>
    ${partes.length ? "" : `<div class="vacio">Aún no tienes partes. Crea el de hoy con el botón de abajo.</div>`}
    ${partes.map((p) => `
      <div class="tarjeta click" data-id="${p.id}">
        <div class="entre"><strong>${esc(fechaLarga(p.fecha))}</strong><span class="chip ${esc(p.estado)}">${esc(p.estado)}</span></div>
        <div class="suave">${esc(p.frente || "Sin frente")} · ${p.n_actividades} actividad(es)</div>
        <div class="suave" style="font-size:12px">${esc(p.codigo)}</div>
      </div>`).join("")}
    <button class="btn ambar flotante" id="nuevo">+ Nuevo parte</button>`;
  $app.querySelectorAll("[data-id]").forEach((el) => (el.onclick = () => irA(vParte, [el.dataset.id, "actividades"])));
  document.getElementById("nuevo").onclick = () => irA(vCabecera, [null]);
}

// ---------------------------------------------------------------- cabecera del parte
function formCabecera(p) {
  const L = S.cat.listas;
  return `
    <label>Fecha</label><input type="date" name="fecha" value="${esc(p.fecha || hoy())}" max="${hoy()}" ${p.id ? "disabled" : ""}>
    <label>Frente / cuadrilla</label><select name="frente">${opciones(L.frente, p.frente)}</select>
    <div class="fila">
      <div><label>Clima mañana</label><select name="clima_manana">${opciones(L.clima, p.clima_manana)}</select></div>
      <div><label>Clima tarde</label><select name="clima_tarde">${opciones(L.clima, p.clima_tarde)}</select></div>
    </div>
    <label>Horas paralizadas (clima u otras causas)</label>
    <input type="number" name="horas_paralizadas" inputmode="decimal" min="0" step="0.5" value="${esc(p.horas_paralizadas ?? 0)}">
    <label>Incidencias</label><textarea name="incidencias" placeholder="Accidentes, cuasi accidentes, interferencias, falta de materiales…">${esc(p.incidencias)}</textarea>
    <label>Observaciones</label><textarea name="observaciones">${esc(p.observaciones)}</textarea>`;
}

function vCabecera(parte) {
  barra("Nuevo parte", S.yo.nombre);
  $app.innerHTML = `<form class="tarjeta" id="f">${formCabecera(parte || {})}
    <button class="btn" type="submit">Crear parte y agregar actividades</button></form>`;
  document.getElementById("f").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Creando…";
      const r = await api("crearParte", Object.fromEntries(new FormData(e.target)));
      S.pila.pop();
      irA(vParte, [r.parte.id, "actividades"]);
      aviso("Parte creado");
    } catch (err) { aviso(err.message, true); }
  };
}

// ---------------------------------------------------------------- parte (pestañas)
async function vParte(id, pestaña) {
  $app.innerHTML = `<p class="vacio">Cargando…</p>`;
  let p;
  try { p = (await api("verParte", { id })).parte; } catch (e) { aviso(e.message, true); return; }
  const editable = p.estado === "Borrador";
  barra(fechaLarga(p.fecha), p.codigo);
  const tabs = [["actividades", `Actividades (${p.registros.length})`], ["recursos", "Personal y equipos"], ["cabecera", "Clima e incidencias"]];
  $app.innerHTML = `
    <div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${k === pestaña ? "activo" : ""}">${t}</button>`).join("")}</div>
    ${editable ? "" : `<div class="tarjeta suave">Este parte ya fue <b>${esc(p.estado.toLowerCase())}</b>; solo se puede consultar.</div>`}
    <div id="contenido"></div>
    ${editable ? `<button class="btn ambar flotante" id="enviar">Enviar parte</button>` : ""}`;
  $app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { S.pila[S.pila.length - 1].args = [id, b.dataset.tab]; pintar(); }));
  const c = document.getElementById("contenido");
  if (pestaña === "actividades") pestañaActividades(c, p, editable);
  if (pestaña === "recursos") pestañaRecursos(c, p, editable);
  if (pestaña === "cabecera") pestañaCabecera(c, p, editable);
  const env = document.getElementById("enviar");
  if (env) env.onclick = async () => {
    if (!p.registros.length) return aviso("Agrega al menos una actividad.", true);
    if (!p.personal.length && !confirm("No registraste personal. ¿Enviar de todas formas?")) return;
    if (!confirm("¿Enviar el parte? Ya no podrás modificarlo.")) return;
    env.disabled = true; env.textContent = "Enviando…";
    try { await api("enviar", { id }); aviso("Parte enviado ✔"); history.back(); }
    catch (e) { aviso(e.message, true); env.disabled = false; env.textContent = "Enviar parte"; }
  };
}

function pestañaActividades(c, p, editable) {
  c.innerHTML = (p.registros.length ? "" : `<div class="vacio">Sin actividades. Agrega la primera.</div>`) +
    p.registros.map((r) => `
      <div class="tarjeta click" data-r="${r.id}">
        <div class="entre"><strong>${esc(r.torre)} · ${esc(r.actividad)}</strong></div>
        <div class="suave">${esc(r.disciplina)} · ${r.metrado ?? 0} ${esc(r.unidad || "")}${r.avance_pct != null ? ` · ${r.avance_pct}% avance` : ""}</div>
        <div class="suave">📷 ${r.fotos.length} foto(s)</div>
      </div>`).join("") +
    (editable ? `<button class="btn" id="agregar" style="margin-bottom:70px">+ Agregar actividad</button>` : "");
  c.querySelectorAll("[data-r]").forEach((el) => (el.onclick = () =>
    irA(vActividad, [p.id, p.registros.find((r) => r.id === el.dataset.r), editable])));
  const a = document.getElementById("agregar");
  if (a) a.onclick = () => irA(vActividad, [p.id, null, true]);
}

function pestañaCabecera(c, p, editable) {
  c.innerHTML = `<form class="tarjeta" id="f">${formCabecera(p)}
    ${editable ? `<button class="btn" type="submit" style="margin-bottom:60px">Guardar cambios</button>` : ""}</form>`;
  if (!editable) c.querySelectorAll("input,select,textarea").forEach((e) => (e.disabled = true));
  document.getElementById("f").onsubmit = async (e) => {
    e.preventDefault();
    try { await api("editarParte", { id: p.id, ...Object.fromEntries(new FormData(e.target)) }); aviso("Guardado"); }
    catch (err) { aviso(err.message, true); }
  };
}

function pestañaRecursos(c, p, editable) {
  const L = S.cat.listas;
  const filaP = (x = {}) => `<div class="recurso" data-tipo="p">
      <select>${opciones(L.categoria, x.categoria, "Categoría")}</select>
      <input type="number" inputmode="numeric" min="0" placeholder="Cant." value="${esc(x.cantidad ?? "")}">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="HH" value="${esc(x.hh ?? "")}">
      <button class="quitar" type="button">×</button></div>`;
  const filaE = (x = {}) => `<div class="recurso eq" data-tipo="e">
      <select>${opciones(L.equipo, x.equipo, "Equipo")}</select>
      <input type="number" inputmode="numeric" min="0" placeholder="Cant." value="${esc(x.cantidad ?? "")}">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="H op" value="${esc(x.horas_op ?? "")}">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="H inop" value="${esc(x.horas_inop ?? "")}">
      <button class="quitar" type="button">×</button></div>`;
  c.innerHTML = `
    <div class="tarjeta"><div class="entre"><h2 style="margin:0">Personal</h2></div>
      <div class="recurso"><span class="enc">Categoría</span><span class="enc">Cant.</span><span class="enc">Horas-hombre</span><span></span></div>
      <div id="lp">${(p.personal.length ? p.personal : [{}]).map(filaP).join("")}</div>
      ${editable ? `<button class="btn sec mini" id="mp" type="button">+ Personal</button>` : ""}</div>
    <div class="tarjeta"><h2 style="margin:0">Equipos</h2>
      <div class="recurso eq"><span class="enc">Equipo</span><span class="enc">Cant.</span><span class="enc">H oper.</span><span class="enc">H inop.</span><span></span></div>
      <div id="le">${(p.equipos.length ? p.equipos : [{}]).map(filaE).join("")}</div>
      ${editable ? `<button class="btn sec mini" id="me" type="button">+ Equipo</button>` : ""}</div>
    ${editable ? `<button class="btn" id="guardar" style="margin-bottom:70px">Guardar personal y equipos</button>` : ""}`;
  const conectar = () => c.querySelectorAll(".quitar").forEach((b) => (b.onclick = () => b.parentElement.remove()));
  conectar();
  if (!editable) { c.querySelectorAll("input,select,.quitar").forEach((e) => (e.disabled = true)); return; }
  document.getElementById("mp").onclick = () => { document.getElementById("lp").insertAdjacentHTML("beforeend", filaP()); conectar(); };
  document.getElementById("me").onclick = () => { document.getElementById("le").insertAdjacentHTML("beforeend", filaE()); conectar(); };
  document.getElementById("guardar").onclick = async () => {
    const leer = (sel) => [...c.querySelectorAll(sel)].map((f) => [...f.querySelectorAll("select,input")].map((i) => i.value));
    const personal = leer("#lp .recurso").map(([categoria, cantidad, hh]) => ({ categoria, cantidad, hh })).filter((x) => x.categoria);
    const equipos = leer("#le .recurso").map(([equipo, cantidad, horas_op, horas_inop]) => ({ equipo, cantidad, horas_op, horas_inop })).filter((x) => x.equipo);
    try { await api("guardarRecursos", { parte_id: p.id, personal, equipos }); aviso("Personal y equipos guardados"); }
    catch (e) { aviso(e.message, true); }
  };
}

// ---------------------------------------------------------------- actividad + fotos
function vActividad(parteId, reg, editable) {
  const r = reg || {};
  const acts = S.cat.actividades;
  const disciplinas = [...new Set(acts.map((a) => a.disciplina))];
  let disc = r.disciplina || disciplinas[0];
  let registroId = r.id || null;
  let fotos = (r.fotos || []).map((f) => ({ ...f, src: MINIS[f.id] || "" }));
  barra(reg ? `${r.torre} · ${r.act_codigo}` : "Nueva actividad", S.yo.nombre);

  $app.innerHTML = `
    <div class="tarjeta">
      <label>Torre</label>
      <input id="torre" list="ltorres" placeholder="Escribe o elige (ej. T-045)" value="${esc(r.torre || "")}" autocapitalize="characters">
      <datalist id="ltorres">${S.cat.torres.map((t) => `<option value="${esc(t.codigo)}">${esc([t.tramo, t.tipo].filter(Boolean).join(" · "))}</option>`).join("")}</datalist>
      <label>Disciplina</label>
      <div class="segmento" id="disc">${disciplinas.map((d) => `<button type="button" data-d="${esc(d)}">${esc(d.replace("Obras ", ""))}</button>`).join("")}</div>
      <label>Actividad</label><select id="act"></select>
      <div class="fila">
        <div><label>Metrado del día <span id="uni"></span></label><input id="metrado" type="number" inputmode="decimal" step="any" min="0" value="${esc(r.metrado ?? "")}"></div>
        <div><label>% avance acumulado</label><input id="avance" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(r.avance_pct ?? "")}"></div>
      </div>
      <label>Comentario</label><textarea id="coment" placeholder="Detalle del trabajo, frente, restricciones…">${esc(r.comentario || "")}</textarea>
      <div class="gps" id="gps">📍 Obteniendo ubicación…</div>
    </div>
    <div class="tarjeta">
      <div class="entre"><h2 style="margin:0">Fotos</h2><span class="suave" id="nfotos"></span></div>
      <div class="fotos" id="fotos"></div>
      ${editable ? `<input type="file" id="cam" accept="image/*" capture="environment" hidden>
        <input type="file" id="gal" accept="image/*" multiple hidden>
        <div class="fila"><button class="btn ambar" id="bcam" type="button">📷 Tomar foto</button>
        <button class="btn sec" id="bgal" type="button">🖼 Galería</button></div>` : ""}
    </div>
    ${editable ? `<button class="btn" id="guardar">Guardar actividad</button>
      ${registroId ? `<button class="btn peligro" id="borrar">Eliminar actividad</button>` : ""}` : ""}
    <div style="height:30px"></div>`;

  const selAct = document.getElementById("act");
  const pintarDisc = () => {
    document.querySelectorAll("#disc button").forEach((b) => b.classList.toggle("activo", b.dataset.d === disc));
    const lista = acts.filter((a) => a.disciplina === disc);
    selAct.innerHTML = `<option value="">— Elegir actividad —</option>` +
      lista.map((a) => `<option value="${esc(a.codigo)}" ${a.codigo === r.act_codigo ? "selected" : ""}>${esc(a.codigo)} · ${esc(a.nombre)}</option>`).join("");
    pintarUnidad();
  };
  const pintarUnidad = () => {
    const a = acts.find((x) => x.codigo === selAct.value);
    document.getElementById("uni").textContent = a && a.unidad ? `(${a.unidad})` : "";
  };
  document.querySelectorAll("#disc button").forEach((b) => (b.onclick = () => { disc = b.dataset.d; pintarDisc(); }));
  selAct.onchange = pintarUnidad;
  pintarDisc();

  pedirGPS().then((g) => {
    const el = document.getElementById("gps");
    if (el) el.textContent = g ? `📍 ${g.lat.toFixed(6)}, ${g.lon.toFixed(6)} (±${g.prec} m)` : "📍 Sin ubicación (activa el GPS y da permiso al navegador)";
  });

  const datos = () => {
    const codigo = document.getElementById("torre").value.trim().toUpperCase();
    const torre = S.cat.torres.find((t) => t.codigo.toUpperCase() === codigo);
    return {
      torre, actividad: acts.find((a) => a.codigo === selAct.value),
      cuerpo: {
        torre: torre?.codigo, actividad: selAct.value,
        metrado: document.getElementById("metrado").value, avance_pct: document.getElementById("avance").value,
        comentario: document.getElementById("coment").value, lat: S.gps?.lat, lon: S.gps?.lon,
      },
    };
  };

  async function guardar(silencioso = false) {
    const d = datos();
    if (!d.torre) throw new Error("Elige una torre válida de la lista.");
    if (!d.actividad) throw new Error("Elige la actividad.");
    if (registroId) await api("editarRegistro", { id: registroId, ...d.cuerpo });
    else registroId = (await api("crearRegistro", { parte_id: parteId, ...d.cuerpo })).registro_id;
    if (!silencioso) aviso("Actividad guardada");
    return d;
  }

  const pintarFotos = () => {
    document.getElementById("nfotos").textContent = `${fotos.length} foto(s)`;
    document.getElementById("fotos").innerHTML = fotos.map((f, i) => `
      <div class="foto">${f.src ? `<img src="${esc(f.src)}" alt="">` : `<div class="cargando">…</div>`}
        ${f.subiendo ? `<div class="cargando">Subiendo…</div>` : ""}
        ${f.estado_subida ? `<span class="chip estado ${esc(f.estado_subida)}" title="${esc(f.error || "")}">${f.estado_subida === "subida" ? "✔ en Drive" : "sin subir"}</span>` : ""}
        ${editable && f.id ? `<button class="x" data-i="${i}" type="button">✕</button>` : ""}
      </div>`).join("") || `<p class="suave" style="grid-column:1/-1">Toma fotos de la actividad: quedan con sello de torre, actividad, fecha, hora y GPS.</p>`;
    document.querySelectorAll(".foto .x").forEach((b) => (b.onclick = async () => {
      const f = fotos[Number(b.dataset.i)];
      if (!confirm("¿Eliminar esta foto del parte?")) return;
      try { await api("borrarFoto", { id: f.id }); fotos = fotos.filter((x) => x !== f); pintarFotos(); }
      catch (e) { aviso(e.message, true); }
    }));
  };
  pintarFotos();
  // Miniaturas de fotos ya guardadas (se piden a Drive una por una)
  (async () => {
    for (const f of fotos.filter((x) => !x.src && x.id)) {
      try { f.src = MINIS[f.id] = (await api("miniatura", { id: f.id })).imagen; } catch { f.src = ""; }
      if (document.getElementById("fotos")) pintarFotos();
    }
  })();

  if (!editable) { $app.querySelectorAll("input,select,textarea").forEach((e) => (e.disabled = true)); return; }

  async function agregarFotos(archivos) {
    let d;
    try { d = await guardar(true); } catch (e) { return aviso(e.message, true); }
    if (!S.gps) await pedirGPS();
    for (const archivo of archivos) {
      const tomada = ahoraLocal();
      const item = { src: URL.createObjectURL(archivo), subiendo: true };
      fotos.push(item); pintarFotos();
      try {
        const blob = await sellarFoto(archivo, d, tomada);
        item.src = URL.createObjectURL(blob);
        const imagen = await aBase64(blob);
        const r = await api("subirFoto", { registro_id: registroId, imagen, tomada, lat: S.gps?.lat, lon: S.gps?.lon });
        Object.assign(item, r.foto, { subiendo: false });
        MINIS[r.foto.id] = item.src = imagen;
      } catch (e) {
        fotos = fotos.filter((x) => x !== item);
        aviso("No se pudo subir la foto: " + e.message, true);
      }
      pintarFotos();
    }
  }
  const cam = document.getElementById("cam"), gal = document.getElementById("gal");
  document.getElementById("bcam").onclick = () => cam.click();
  document.getElementById("bgal").onclick = () => gal.click();
  cam.onchange = () => { agregarFotos([...cam.files]); cam.value = ""; };
  gal.onchange = () => { agregarFotos([...gal.files]); gal.value = ""; };

  document.getElementById("guardar").onclick = async () => {
    try { await guardar(); history.back(); } catch (e) { aviso(e.message, true); }
  };
  const borrar = document.getElementById("borrar");
  if (borrar) borrar.onclick = async () => {
    if (!confirm("¿Eliminar esta actividad y sus fotos del parte?")) return;
    try { await api("borrarRegistro", { id: registroId }); history.back(); } catch (e) { aviso(e.message, true); }
  };
}

const aBase64 = (blob) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(blob); });

// Reduce la foto a 1920 px y le pone un sello con torre, actividad, fecha/hora y GPS.
async function sellarFoto(archivo, d, tomada) {
  let img;
  try { img = await createImageBitmap(archivo, { imageOrientation: "from-image" }); }
  catch { img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); }); }
  const max = 1920, k = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const fs = Math.max(16, Math.round(w / 45));
  const lineas = [
    `${d.torre.codigo} · ${d.actividad.codigo} ${d.actividad.nombre}`,
    `${tomada.replace("T", " ").slice(0, 16)}${S.gps ? ` · ${S.gps.lat.toFixed(6)}, ${S.gps.lon.toFixed(6)}` : ""}`,
    `${S.proyecto.codigo} · ${S.yo.nombre}`,
  ];
  const alto = fs * 1.35 * lineas.length + fs;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, h - alto, w, alto);
  ctx.fillStyle = "#fff";
  ctx.font = `600 ${fs}px system-ui, sans-serif`;
  ctx.textBaseline = "top";
  lineas.forEach((t, i) => ctx.fillText(t, fs * 0.7, h - alto + fs * 0.5 + i * fs * 1.35, w - fs * 1.4));
  return new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.82));
}

// ---------------------------------------------------------------- arranque
(async function () {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  history.replaceState({ n: 0 }, "");
  try {
    if (!S.token || !S.url) throw new Error();
    const r = await api("yo");
    S.yo = r.usuario; S.proyecto = r.proyecto;
    await cargarCatalogos();
    irA(vInicio, [], true);
  } catch { irA(vLogin, [], true); }
})();
