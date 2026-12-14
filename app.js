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

const PATAS = ["A", "B", "C", "D"];
const fechaDMY = (iso) => iso ? `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}` : "";

// Convierte latitud/longitud (WGS84) a coordenadas UTM. Zona automática según la longitud.
function aUTM(lat, lon) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const zona = Math.floor((lon + 180) / 6) + 1;
  const lon0 = ((zona - 1) * 6 - 180 + 3) * Math.PI / 180;
  const φ = lat * Math.PI / 180, λ = lon * Math.PI / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(φ) ** 2);
  const T = Math.tan(φ) ** 2, C = ep2 * Math.cos(φ) ** 2, A = Math.cos(φ) * (λ - lon0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * φ
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * φ)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * φ)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * φ));
  const este = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let norte = k0 * (M + N * Math.tan(φ) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
    + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) norte += 10000000;
  const E = Math.round(este * 100) / 100, Nn = Math.round(norte * 100) / 100;
  return { zona: `${zona}${lat < 0 ? "S" : "N"}`, este: E, norte: Nn,
    texto: `UTM WGS84 Zona ${zona} ${lat < 0 ? "Sur" : "Norte"} · E ${E.toFixed(2)} · N ${Nn.toFixed(2)}` };
}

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
    (p) => { S.gps = { lat: p.coords.latitude, lon: p.coords.longitude, prec: Math.round(p.coords.accuracy) };
             S.gps.utm = aUTM(S.gps.lat, S.gps.lon); ok(S.gps); },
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
    ${seccionesInicio("partes")}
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
  conectarSecciones();
}

// Pestañas de la pantalla principal: Partes | Torres
const seccionesInicio = (activa) => `<div class="segmento" style="margin-bottom:6px">
  <button type="button" data-sec="partes" class="${activa === "partes" ? "activo" : ""}">📋 Mis partes</button>
  <button type="button" data-sec="torres" class="${activa === "torres" ? "activo" : ""}">🗼 Torres</button></div>`;
function conectarSecciones() {
  $app.querySelectorAll("[data-sec]").forEach((b) => (b.onclick = () => {
    const v = b.dataset.sec === "torres" ? vTorres : vInicio;
    S.pila[S.pila.length - 1] = { vista: v, args: [] };
    pintar();
  }));
}

// ---------------------------------------------------------------- consulta de torres
const pct = (v) => (v === null || v === undefined || v === "" || isNaN(v)) ? null : Math.round(Number(v) * 1000) / 10;
const barraAvance = (v) => {
  const p = pct(v);
  return p === null ? `<div class="suave">Sin datos</div>` :
    `<div class="avance"><div class="avance-barra"><div style="width:${Math.min(100, p)}%;background:${p >= 99.99 ? "var(--ok)" : "var(--azul2)"}"></div></div><b>${p}%</b></div>`;
};
const fechaHora = (s) => s ? `${fechaDMY(String(s).slice(0, 10))} ${String(s).slice(11, 16)}` : "";

async function vTorres() {
  barra(S.proyecto.nombre, "Consulta de torres", false);
  $app.innerHTML = `${seccionesInicio("torres")}<p class="vacio">Cargando torres…</p>`;
  conectarSecciones();
  let r;
  try { r = S.torresCache = await api("torres"); } catch (e) { aviso(e.message, true); r = S.torresCache || { torres: [] }; }
  $app.innerHTML = `${seccionesInicio("torres")}
    <input id="buscar" type="search" placeholder="Buscar torre (ej. 121, T20N, SAT, L02)" value="${esc(S.filtroTorres || "")}">
    <p class="suave" style="margin:6px 2px">${r.publicado ? `Avance de la Matriz al ${esc(fechaHora(r.publicado))}` : "La Matriz aún no publicó el avance."}
      ${r.generales ? ` · <a href="#" id="verGen">${r.generales} documento(s) generales</a>` : ""}</p>
    <div id="lista"></div>`;
  conectarSecciones();
  const pintarLista = () => {
    const q = (document.getElementById("buscar").value || "").trim().toUpperCase();
    S.filtroTorres = q;
    const lista = r.torres.filter((t) => !q || [t.codigo, t.tipo, t.tramo, t.estado].join(" ").toUpperCase().includes(q));
    document.getElementById("lista").innerHTML = lista.slice(0, 120).map((t) => `
      <div class="tarjeta click" data-t="${esc(t.codigo)}">
        <div class="entre"><strong>${esc(t.codigo)}</strong>${t.estado ? `<span class="chip ${/CONCLU/.test(t.estado) ? "Enviado" : ""}">${esc(t.estado)}</span>` : ""}</div>
        <div class="suave">${esc([t.tipo, t.tramo].filter(Boolean).join(" · "))}${t.docs ? ` · 📄 ${t.docs}` : ""}</div>
        ${t.avance !== null && t.avance !== undefined ? barraAvance(t.avance) : ""}
      </div>`).join("") + (lista.length > 120 ? `<p class="suave">Mostrando 120 de ${lista.length}. Escribe para filtrar.</p>` : "") +
      (lista.length ? "" : `<div class="vacio">No hay torres que coincidan.</div>`);
    document.querySelectorAll("[data-t]").forEach((el) => (el.onclick = () => irA(vTorre, [el.dataset.t])));
  };
  document.getElementById("buscar").oninput = pintarLista;
  const gen = document.getElementById("verGen");
  if (gen) gen.onclick = (e) => { e.preventDefault(); irA(vTorre, [r.torres[0]?.codigo, true]); };
  pintarLista();
}

async function vTorre(codigo, soloGenerales) {
  barra(soloGenerales ? "Documentos generales" : `Torre ${codigo}`, S.proyecto.nombre);
  $app.innerHTML = `<p class="vacio">Cargando…</p>`;
  let t;
  try { t = await api("torre", { codigo }); } catch (e) { $app.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
  const docsHtml = (docs, vacio) => {
    if (!docs.length) return `<p class="suave">${vacio}</p>`;
    const grupos = {};
    docs.forEach((d) => (grupos[d.carpeta || "(raíz)"] = grupos[d.carpeta || "(raíz)"] || []).push(d));
    return Object.keys(grupos).sort().map((g) => `<div class="doc-grupo">${esc(g)}</div>` + grupos[g].map((d) => `
      <button class="doc" data-doc="${esc(d.id)}" type="button">
        <span class="doc-ic">${d.tipo === "PDF" ? "📕" : d.tipo === "Imagen" ? "🖼" : d.tipo === "Planilla" ? "📊" : d.tipo === "DWG" ? "📐" : "📄"}</span>
        <span class="doc-tx"><b>${esc(d.nombre)}</b><small>${esc(d.tipo)} · ${d.kb >= 1024 ? (d.kb / 1024).toFixed(1) + " MB" : d.kb + " KB"} · ${esc(fechaHora(d.actualizado))}</small></span>
      </button>`).join("")).join("");
  };
  if (soloGenerales) {
    $app.innerHTML = `<div class="tarjeta">${docsHtml(t.generales, "No hay documentos generales.")}</div>`;
  } else {
    const i = t.info || {};
    const fila = (k, v) => v === undefined || v === null || v === "" ? "" : `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
    const patas = i.patas ? ["A", "B", "C", "D"].map((k) => i.patas[k] ? `${k}: ${i.patas[k]}` : "").filter(Boolean).join(" · ") : "";
    $app.innerHTML = `
      <div class="tarjeta">
        <div class="entre"><h2 style="margin:0">${esc(t.codigo)}</h2>${i.estado ? `<span class="chip ${/CONCLU/.test(i.estado) ? "Enviado" : ""}">${esc(i.estado)}</span>` : ""}</div>
        ${i.avance !== undefined && i.avance !== null ? `<label>Avance global</label>${barraAvance(i.avance)}` : ""}
        <table class="ficha">${fila("Tipo de estructura", i.tipo)}${fila("Tramo", i.tramo)}${fila("Abscisa", i.abscisa)}${fila("Extensión", i.extension)}
          ${fila("Delta", i.delta)}${fila("Tipo de suelo", i.suelo)}${fila("Cimentación", i.cimentacion)}${fila("Por pata", patas)}
          ${fila("Cuenta en el avance", i.cuenta)}${fila("Observaciones", i.observaciones)}</table>
      </div>
      <div class="tarjeta"><h2 style="margin-top:0">Avance por actividad</h2>
        ${t.avance.length ? t.avance.map((a) => `
          <div class="act">
            <div class="entre"><span>${esc(a.actividad)}</span>${a.avance === "N/A" ? `<span class="chip">N/A</span>` : ""}</div>
            ${a.avance === "N/A" ? "" : barraAvance(a.avance)}
            ${a.patas ? `<div class="suave">${esc(a.patas)}</div>` : ""}
            ${a.inicio || a.fin || a.real ? `<div class="suave" style="font-size:12px">${a.real ? `Real ${esc(a.real)} ${esc(a.unidad || "")}` : ""}${a.oferta ? ` / oferta ${esc(a.oferta)}` : ""}${a.inicio ? ` · ${fechaDMY(a.inicio)} → ${a.fin ? fechaDMY(a.fin) : "…"}` : ""}</div>` : ""}
          </div>`).join("") : `<p class="suave">La Matriz aún no publicó el avance de esta torre.</p>`}
        ${t.publicado ? `<p class="suave" style="font-size:12px;margin-bottom:0">Actualizado desde la Matriz: ${esc(fechaHora(t.publicado))}</p>` : ""}
      </div>
      <div class="tarjeta"><h2 style="margin-top:0">Documentos de la torre</h2>${docsHtml(t.documentos, "No hay documentos cargados para esta torre.")}</div>
      ${t.generales.length ? `<div class="tarjeta"><h2 style="margin-top:0">Documentos generales</h2>${docsHtml(t.generales, "")}</div>` : ""}
      <div style="height:20px"></div>`;
  }
  $app.querySelectorAll("[data-doc]").forEach((b) => (b.onclick = () => abrirDocumento(b)));
}

async function abrirDocumento(boton) {
  const tx = boton.querySelector("small"), antes = tx.textContent;
  tx.textContent = "Descargando…"; boton.disabled = true;
  try {
    const r = await api("documento", { id: boton.dataset.doc });
    const bytes = Uint8Array.from(atob(r.datos), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: r.tipo || "application/octet-stream" }));
    const a = document.createElement("a");
    a.href = url; a.download = r.nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    aviso("Descargado: " + r.nombre);
  } catch (e) { aviso(e.message, true); }
  tx.textContent = antes; boton.disabled = false;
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
  const tabs = [["actividades", `Actividades (${p.registros.length})`], ["programacion", `Programación (${p.programacion.length})`],
    ["recursos", "Personal y equipos"], ["cabecera", "Clima e incidencias"]];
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
  if (pestaña === "programacion") pestañaProgramacion(c, p, editable);
  const env = document.getElementById("enviar");
  if (env) env.onclick = async () => {
    if (!p.registros.length) return aviso("Agrega al menos una actividad.", true);
    if (!p.personal.length && !confirm("No registraste personal. ¿Enviar de todas formas?")) return;
    if (!p.programacion.length && !confirm("No registraste la programación de mañana. ¿Enviar de todas formas?")) return;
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
        ${r.patas_hoy && r.patas_hoy.length ? `<div class="suave">Patas trabajadas hoy: ${esc(r.patas_hoy.join(", "))}</div>` : ""}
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
  barra(reg ? `${r.torre} · ${r.actividad}` : "Nueva actividad", S.yo.nombre);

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
      <div id="bloquePatas" hidden>
        <label>Avance por patas (% acumulado) — marca las patas trabajadas hoy</label>
        <div class="patas">${PATAS.map((k) => `
          <div class="pata" data-k="${k}">
            <label class="chk"><input type="checkbox" data-hoy="${k}"> Pata ${k}</label>
            <input type="number" inputmode="decimal" min="0" max="100" step="any" data-pct="${k}" placeholder="%">
          </div>`).join("")}</div>
        <div class="suave" id="previo"></div>
      </div>
      <label>Comentario</label><textarea id="coment" placeholder="Detalle del trabajo, frente, restricciones…">${esc(r.comentario || "")}</textarea>
      <div class="gps" id="gps">📍 Obteniendo ubicación…</div>
    </div>
    <div class="tarjeta">
      <div class="entre"><h2 style="margin:0">Fotos</h2><span class="suave" id="nfotos"></span></div>
      <div id="selPata" hidden><label>¿De qué pata es la foto?</label><div class="segmento" id="pataFoto"></div>
        <p class="suave" id="pataAyuda" style="margin:6px 0 0"></p></div>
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
      lista.map((a) => `<option value="${esc(a.codigo)}" ${a.codigo === r.act_codigo ? "selected" : ""}>${esc(a.nombre)}</option>`).join("");
    pintarUnidad();
  };
  const pintarUnidad = () => {
    const a = acts.find((x) => x.codigo === selAct.value);
    document.getElementById("uni").textContent = a && a.unidad ? `(${a.unidad})` : "";
    configurarPatas(a);
  };
  // ---- avance por patas
  let previo = null, consultaPrevio = 0, claveActual = null;
  const bloque = document.getElementById("bloquePatas");
  const inpAvance = document.getElementById("avance");
  let pataFoto = null;
  const pintarSelPata = () => {
    const sel = document.getElementById("selPata");
    if (!sel) return;
    sel.hidden = bloque.hidden;
    if (bloque.hidden) { pataFoto = null; return; }
    const hoy = PATAS.filter((k) => bloque.querySelector(`[data-hoy="${k}"]`).checked);
    if (!hoy.includes(pataFoto)) pataFoto = hoy.length === 1 ? hoy[0] : null;
    document.getElementById("pataFoto").innerHTML = hoy.map((k) =>
      `<button type="button" data-pf="${k}" class="${k === pataFoto ? "activo" : ""}">Pata ${k}</button>`).join("");
    document.getElementById("pataAyuda").textContent = !hoy.length ? "Primero marca arriba las patas trabajadas hoy."
      : pataFoto ? `Las fotos se guardarán como Pata ${pataFoto}.` : "Toca la pata antes de tomar la foto.";
    document.querySelectorAll("[data-pf]").forEach((b) => (b.onclick = () => { pataFoto = b.dataset.pf; pintarSelPata(); }));
  };
  const recalcular = () => {
    pintarSelPata();
    if (bloque.hidden) return;
    const vals = PATAS.map((k) => Number(bloque.querySelector(`[data-pct="${k}"]`).value) || 0);
    inpAvance.value = Math.round(vals.reduce((x, y) => x + y, 0) / PATAS.length * 10) / 10;
  };
  const marcarPata = (k) => {
    const hoyChk = bloque.querySelector(`[data-hoy="${k}"]`), pct = bloque.querySelector(`[data-pct="${k}"]`);
    pct.disabled = !hoyChk.checked || !editable;
    pct.closest(".pata").classList.toggle("activa", hoyChk.checked);
    if (!hoyChk.checked) pct.value = previo && previo.patas[k] != null ? previo.patas[k] : (r.patas && r.patas[k] != null && !(r.patas_hoy || []).includes(k) ? r.patas[k] : "");
    recalcular();
  };
  PATAS.forEach((k) => {
    bloque.querySelector(`[data-hoy="${k}"]`).onchange = () => { marcarPata(k); if (bloque.querySelector(`[data-hoy="${k}"]`).checked) bloque.querySelector(`[data-pct="${k}"]`).focus(); };
    bloque.querySelector(`[data-pct="${k}"]`).oninput = (e) => { if (Number(e.target.value) > 100) e.target.value = 100; recalcular(); };
  });
  async function configurarPatas(a) {
    const conPatas = !!(a && a.por_patas);
    bloque.hidden = !conPatas;
    inpAvance.readOnly = conPatas;
    inpAvance.title = conPatas ? "Se calcula con el promedio de las 4 patas" : "";
    if (!conPatas) { claveActual = null; pintarSelPata(); return; }
    const torreSel = document.getElementById("torre").value.trim().toUpperCase();
    if (claveActual === torreSel + "|" + a.codigo) return;  // misma torre y actividad: no tocar lo ya marcado
    claveActual = torreSel + "|" + a.codigo;
    // valores actuales del registro (si se está editando)
    PATAS.forEach((k) => {
      const hoyChk = bloque.querySelector(`[data-hoy="${k}"]`);
      hoyChk.checked = a.codigo === r.act_codigo && (r.patas_hoy || []).includes(k);
      bloque.querySelector(`[data-pct="${k}"]`).value = a.codigo === r.act_codigo && r.patas && r.patas[k] != null ? r.patas[k] : "";
      hoyChk.disabled = !editable;
    });
    const torre = document.getElementById("torre").value.trim().toUpperCase();
    const prev = document.getElementById("previo");
    previo = null;
    const turno = ++consultaPrevio;  // descarta respuestas viejas si el usuario cambia rápido de torre o actividad
    if (torre) {
      prev.textContent = "Buscando avance anterior…";
      let res = null;
      try { res = await api("avancePrevio", { torre, actividad: a.codigo, excluir: registroId }); } catch { res = null; }
      if (turno !== consultaPrevio) return;
      previo = res;
      const conPatas = previo && PATAS.some((k) => previo.patas[k] != null);
      prev.textContent = !previo || !previo.fecha ? "Sin avance anterior para esta torre y actividad."
        : conPatas ? `Último avance (${fechaDMY(previo.fecha)}): ` + PATAS.map((k) => `${k} ${previo.patas[k] ?? 0}%`).join(" · ")
        : `Último avance (${fechaDMY(previo.fecha)}): ${previo.avance ?? 0}% total, sin detalle por patas.`;
    } else prev.textContent = "Elige la torre para ver el avance anterior.";
    PATAS.forEach(marcarPata);
  }
  document.getElementById("torre").addEventListener("change", () => pintarUnidad());
  document.querySelectorAll("#disc button").forEach((b) => (b.onclick = () => { disc = b.dataset.d; pintarDisc(); }));
  selAct.onchange = pintarUnidad;
  pintarDisc();

  pedirGPS().then((g) => {
    const el = document.getElementById("gps");
    if (el) el.textContent = g ? `📍 ${g.utm.texto} (±${g.prec} m)` : "📍 Sin ubicación (activa el GPS y da permiso al navegador)";
  });

  const datos = () => {
    const codigo = document.getElementById("torre").value.trim().toUpperCase();
    const torre = S.cat.torres.find((t) => t.codigo.toUpperCase() === codigo);
    return {
      torre, actividad: acts.find((a) => a.codigo === selAct.value),
      cuerpo: {
        torre: torre?.codigo, actividad: selAct.value,
        metrado: document.getElementById("metrado").value, avance_pct: document.getElementById("avance").value,
        comentario: document.getElementById("coment").value, lat: S.gps?.lat, lon: S.gps?.lon, utm: S.gps?.utm,
        ...(bloque.hidden ? {} : {
          patas: Object.fromEntries(PATAS.map((k) => [k, bloque.querySelector(`[data-pct="${k}"]`).value])),
          patas_hoy: PATAS.filter((k) => bloque.querySelector(`[data-hoy="${k}"]`).checked),
        }),
      },
    };
  };

  async function guardar(silencioso = false) {
    const d = datos();
    if (!d.torre) throw new Error("Elige una torre válida de la lista.");
    if (!d.actividad) throw new Error("Elige la actividad.");
    if (d.cuerpo.patas_hoy && !d.cuerpo.patas_hoy.length) throw new Error("Marca al menos una pata trabajada hoy.");
    if (d.cuerpo.patas_hoy && d.cuerpo.patas_hoy.some((k) => d.cuerpo.patas[k] === "")) throw new Error("Escribe el % de cada pata marcada.");
    if (registroId) await api("editarRegistro", { id: registroId, ...d.cuerpo });
    else registroId = (await api("crearRegistro", { parte_id: parteId, ...d.cuerpo })).registro_id;
    if (!silencioso) aviso("Actividad guardada");
    return d;
  }

  const pintarFotos = () => {
    document.getElementById("nfotos").textContent = `${fotos.length} foto(s)`;
    document.getElementById("fotos").innerHTML = fotos.map((f, i) => `
      <div class="foto">${f.src ? `<img src="${esc(f.src)}" alt="">` : `<div class="cargando">…</div>`}
        ${f.pata ? `<span class="chip pata-chip">Pata ${esc(f.pata)}</span>` : ""}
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
    if (!bloque.hidden && !pataFoto) return aviso("Elige primero de qué pata es la foto.", true);
    let d;
    try { d = await guardar(true); } catch (e) { return aviso(e.message, true); }
    d.pata = bloque.hidden ? null : pataFoto;
    d.pctPata = d.pata ? d.cuerpo.patas[d.pata] : null;
    if (!S.gps) await pedirGPS();
    for (const archivo of archivos) {
      const tomada = ahoraLocal();
      const item = { src: URL.createObjectURL(archivo), subiendo: true, pata: d.pata };
      fotos.push(item); pintarFotos();
      try {
        const blob = await sellarFoto(archivo, d, tomada);
        item.src = URL.createObjectURL(blob);
        const imagen = await aBase64(blob);
        const r = await api("subirFoto", { registro_id: registroId, imagen, tomada, lat: S.gps?.lat, lon: S.gps?.lon, utm: S.gps?.utm, pata: d.pata });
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
  const listo = () => { if (!bloque.hidden && !pataFoto) { aviso("Elige primero de qué pata es la foto.", true); return false; } return true; };
  document.getElementById("bcam").onclick = () => listo() && cam.click();
  document.getElementById("bgal").onclick = () => listo() && gal.click();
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

// Logo de la empresa (archivo logo.png junto a la app). Si no existe, la foto sale sin logo.
let LOGO = null;
const cargarLogo = () => new Promise((ok) => {
  const i = new Image();
  i.onload = () => { LOGO = i; ok(i); };
  i.onerror = () => ok(null);
  i.src = "logo.png?v=" + Date.now().toString().slice(0, 7);
});

// Reduce la foto a 1920 px y le pone el sello: logo arriba a la derecha y datos abajo.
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
  const base = Math.min(w, h);

  // Logo arriba a la derecha, sobre una placa blanca para que se lea sobre cualquier fondo
  if (LOGO === null) await cargarLogo();
  if (LOGO) {
    const maxW = w * 0.30, maxH = h * 0.14;
    const esc2 = Math.min(maxW / LOGO.width, maxH / LOGO.height);
    const lw = LOGO.width * esc2, lh = LOGO.height * esc2, m = base * 0.03;
    ctx.save();
    ctx.shadowColor = "rgba(255,255,255,0.55)"; ctx.shadowBlur = Math.max(4, base * 0.006);
    ctx.drawImage(LOGO, w - lw - m, m, lw, lh);
    ctx.restore();
  }

  // Datos abajo
  const fs = Math.max(22, Math.round(base / 24));
  const [f, hm] = [tomada.slice(0, 10), tomada.slice(11, 16)];
  const lineas = [
    { t: `${d.torre.codigo}  ·  ${d.actividad.nombre}`, b: true },
    ...(d.pata ? [{ t: `Pata ${d.pata}${d.pctPata !== "" && d.pctPata != null ? `  ·  Avance ${d.pctPata}%` : ""}`, b: true }] : []),
    { t: `${fechaDMY(f)} ${hm}` },
    { t: S.gps ? S.gps.utm.texto : "Sin ubicación GPS" },
    { t: `${S.proyecto.nombre}  ·  ${S.yo.nombre}`, chico: true },
  ];
  const alto = lineas.reduce((acc, l) => acc + (l.chico ? fs * 0.8 : fs) * 1.3, 0) + fs * 0.9;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, h - alto, w, alto);
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "top";
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 3;
  let y = h - alto + fs * 0.45;
  for (const l of lineas) {
    const tam = l.chico ? Math.round(fs * 0.8) : fs;
    ctx.font = `${l.b ? 700 : 600} ${tam}px system-ui, -apple-system, Roboto, sans-serif`;
    ctx.fillText(l.t, fs * 0.6, y, w - fs * 1.2);
    y += tam * 1.3;
  }
  return new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.85));
}

function redondeado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill();
}

// ---------------------------------------------------------------- programación de mañana
function pestañaProgramacion(c, p, editable) {
  const acts = S.cat.actividades;
  const manana = (() => { const d = new Date(p.fecha + "T12:00:00"); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
  let items = p.programacion.map((x) => ({ ...x }));
  const fechaProg = (p.programacion[0] && p.programacion[0].fecha_programada) || manana;
  const opcionesAct = (sel) => `<option value="">— Actividad —</option>` + [...new Set(acts.map((a) => a.disciplina))].map((dsc) =>
    `<optgroup label="${esc(dsc)}">${acts.filter((a) => a.disciplina === dsc).map((a) =>
      `<option value="${esc(a.codigo)}" ${a.codigo === sel ? "selected" : ""}>${esc(a.nombre)}</option>`).join("")}</optgroup>`).join("");
  const tarjeta = (it, i) => {
    const a = acts.find((x) => x.codigo === it.actividad);
    return `<div class="tarjeta prog" data-i="${i}">
      <div class="entre"><b>Actividad ${i + 1}</b>${editable ? `<button class="quitar" data-quitar="${i}" type="button" style="width:40px">×</button>` : ""}</div>
      <div class="fila">
        <div style="flex:.8"><label>Torre</label><input data-c="torre" list="ltorresP" value="${esc(it.torre || "")}" autocapitalize="characters" placeholder="T-046"></div>
        <div style="flex:1.6"><label>Actividad</label><select data-c="actividad">${opcionesAct(it.actividad)}</select></div>
      </div>
      ${a && a.por_patas ? `<label>Patas a intervenir</label><div class="patas-chips">${PATAS.map((k) =>
        `<label class="chk chip-pata"><input type="checkbox" data-pata="${k}" ${(it.patas || []).includes(k) ? "checked" : ""}> ${k}</label>`).join("")}</div>
        <label>Avance que se espera alcanzar en esas patas (%)</label>
        <input data-c="meta" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(it.meta ?? 100)}">` : ""}
      <div class="fila">
        <div><label>Metrado prog. ${a && a.unidad ? `(${esc(a.unidad)})` : ""}</label><input data-c="metrado" type="number" inputmode="decimal" step="any" min="0" value="${esc(it.metrado ?? "")}"></div>
        <div><label>Personal (cant.)</label><input data-c="personal" type="number" inputmode="numeric" min="0" value="${esc(it.personal ?? "")}"></div>
      </div>
      <label>Observaciones / requerimientos</label><input data-c="observaciones" value="${esc(it.observaciones || "")}" placeholder="Materiales, equipos, permisos…">
    </div>`;
  };
  const leer = () => {
    c.querySelectorAll(".prog").forEach((el) => {
      const it = items[Number(el.dataset.i)];
      el.querySelectorAll("[data-c]").forEach((i) => (it[i.dataset.c] = i.value.trim()));
      it.torre = (it.torre || "").toUpperCase();
      it.patas = [...el.querySelectorAll("[data-pata]:checked")].map((x) => x.dataset.pata);
    });
  };
  const pintar = () => {
    c.innerHTML = `
      <div class="tarjeta">
        <label>Fecha programada</label><input type="date" id="fprog" value="${esc(fechaProg)}" ${editable ? "" : "disabled"}>
        <p class="suave" style="margin:8px 0 0">Registra lo que tu frente ejecutará ese día. Con esto se arma la programación diaria del proyecto.</p>
      </div>
      <datalist id="ltorresP">${S.cat.torres.map((t) => `<option value="${esc(t.codigo)}">`).join("")}</datalist>
      ${items.length ? items.map(tarjeta).join("") : `<div class="vacio">Sin actividades programadas.</div>`}
      ${editable ? `<div class="fila"><button class="btn sec" id="copiar" type="button">↻ Continuar las de hoy</button>
        <button class="btn sec" id="otra" type="button">+ Agregar</button></div>
        <button class="btn" id="guardarProg" style="margin-bottom:70px">Guardar programación</button>` : ""}`;
    if (!editable) { c.querySelectorAll("input,select").forEach((e) => (e.disabled = true)); return; }
    c.querySelectorAll('[data-c="actividad"]').forEach((sel) => (sel.onchange = () => { leer(); pintar(); }));
    c.querySelectorAll("[data-quitar]").forEach((b) => (b.onclick = () => { leer(); items.splice(Number(b.dataset.quitar), 1); pintar(); }));
    document.getElementById("otra").onclick = () => { leer(); items.push({ patas: [] }); pintar(); c.querySelector(".prog:last-of-type input")?.focus(); };
    document.getElementById("copiar").onclick = () => {
      leer();
      const nuevos = p.registros.filter((r) => (r.avance_pct ?? 0) < 100 &&
        !items.some((it) => it.torre === r.torre && it.actividad === r.act_codigo)).map((r) => ({
          torre: r.torre, actividad: r.act_codigo,
          patas: r.patas ? PATAS.filter((k) => (r.patas[k] ?? 0) < 100) : [],
        }));
      if (!nuevos.length) return aviso("No hay actividades de hoy pendientes de terminar.");
      items.push(...nuevos); pintar(); aviso(`${nuevos.length} actividad(es) agregadas; completa metrado y personal.`);
    };
    document.getElementById("guardarProg").onclick = async (e) => {
      leer();
      const vacios = items.filter((it) => !it.torre || !it.actividad);
      if (vacios.length) return aviso("Cada actividad programada necesita torre y actividad.", true);
      const b = e.target; b.disabled = true; b.textContent = "Guardando…";
      try {
        const r = await api("guardarProgramacion", { parte_id: p.id, fecha_programada: document.getElementById("fprog").value, items });
        p.programacion = r.parte.programacion; items = p.programacion.map((x) => ({ ...x }));
        aviso("Programación guardada"); pintar();
        const tab = document.querySelector('[data-tab="programacion"]'); if (tab) tab.textContent = `Programación (${items.length})`;
      } catch (err) { aviso(err.message, true); b.disabled = false; b.textContent = "Guardar programación"; }
    };
  };
  pintar();
}

// ---------------------------------------------------------------- arranque
(async function () {
  if ("serviceWorker" in navigator) {
    // Cuando se instala una versión nueva de la app, recarga una sola vez para usarla
    // (en la primera visita no hay versión anterior: no se recarga para no borrar lo que se está escribiendo)
    let recargado = !navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!recargado) { recargado = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
  }
  history.replaceState({ n: 0 }, "");
  try {
    if (!S.token || !S.url) throw new Error();
    const r = await api("yo");
    S.yo = r.usuario; S.proyecto = r.proyecto;
    await cargarCatalogos();
    irA(vInicio, [], true);
  } catch { irA(vLogin, [], true); }
})();
