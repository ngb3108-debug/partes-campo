/* Partes de Campo – app web instalable para capataces. Servidor: Google Apps Script (ver config.js). */
"use strict";

const $app = document.getElementById("app");
const S = { yo: null, proyecto: null, cat: null, pila: [], token: localStorage.getItem("token"), url: localStorage.getItem("url") };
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
  document.getElementById("btnConfig").hidden = atras || !S.yo;
}

// ---------------------------------------------------------------- logo y títulos (se cambian en ⚙ Configuración)
const APA_BASE = { proyecto: "", titulo: "Registro diario de campo", subtitulo: "Líneas de transmisión", logo_barra: true, logo_id: "", logo: "", color: "#14324f" };
const ICONO_TORRE = `<svg class="ic-torre" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 22 11 2h2l4 20M4 7h16M5.5 12h13M8.2 16l7.6 5M15.8 16l-7.6 5M9.2 12l5.6 4M14.8 12l-5.6 4M4 7v2M20 7v2M5.5 12v2M18.5 12v2"/></svg>`;
const urlDe = (codigo) => Object.entries(window.PROYECTOS || {}).find(([k]) => k.toUpperCase() === String(codigo || "").trim().toUpperCase())?.[1];
const logoDe = (a) => a.logo || "logo.png";
let APA = APA_BASE;

function leerApariencia(url) {
  try { return { ...APA_BASE, ...JSON.parse(localStorage.getItem("apariencia:" + url) || "{}") }; } catch { return APA_BASE; }
}
function usarApariencia(a, url) {
  APA = a;
  try { localStorage.setItem("apariencia:" + url, JSON.stringify(a)); } catch { /* sin espacio: se vuelve a pedir la próxima vez */ }
  mostrarApariencia();
}
// Color de la barra: el texto pasa a negro o blanco según cuál se lea mejor
const esColor = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
function textoSobre(c) {
  const l = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0585 ? "#ffffff" : "#111820";
}
function pintarBarra(c) {
  if (!esColor(c)) c = APA_BASE.color;
  document.documentElement.style.setProperty("--barra", c);
  document.documentElement.style.setProperty("--barra-texto", textoSobre(c));
  document.querySelector('meta[name="theme-color"]').content = c;
}
// Tema claro / oscuro: lo elige cada usuario y queda en su celular
const temaElegido = () => { try { return localStorage.getItem("tema") || "auto"; } catch { return "auto"; } };
const sistemaOscuro = window.matchMedia("(prefers-color-scheme: dark)");
function aplicarTema() {
  const t = temaElegido();
  if (t === "oscuro" || (t === "auto" && sistemaOscuro.matches)) document.documentElement.dataset.tema = "oscuro";
  else delete document.documentElement.dataset.tema;
}
sistemaOscuro.addEventListener?.("change", aplicarTema);
aplicarTema();

// Pinta el logo y los títulos en la barra y, si está abierta, en la pantalla de ingreso (sin tocar lo que se está escribiendo)
function mostrarApariencia() {
  pintarBarra(APA.color);
  const barraLogo = document.getElementById("logoBarra");
  barraLogo.hidden = !APA.logo_barra || !S.yo;
  if (barraLogo.getAttribute("src") !== logoDe(APA)) barraLogo.src = logoDe(APA);
  document.title = APA.proyecto || "Partes de Campo";
  const caja = document.getElementById("portada");
  if (!caja) return;
  document.getElementById("titulo").textContent = APA.proyecto || "Partes de Campo";
  caja.querySelector("img").src = logoDe(APA);
  caja.querySelector("h2").textContent = APA.titulo;
  caja.querySelector("p").textContent = APA.subtitulo;
}
// Muestra al instante lo guardado en el celular y luego pregunta al servidor si algo cambió
async function cargarApariencia(url) {
  cargarApariencia.url = url;
  APA = url ? leerApariencia(url) : APA_BASE;
  mostrarApariencia();
  if (!url) return;
  try {
    const guardada = APA;
    const r = await (await fetch(`${url}?accion=apariencia&v=${encodeURIComponent(guardada.logo ? guardada.logo_id : "")}`)).json();
    if (!r.apariencia || cargarApariencia.url !== url) return;
    usarApariencia(unirApariencia(r.apariencia, guardada), url);
  } catch { /* sin señal: queda lo guardado */ }
}
const unirApariencia = (nueva, previa) =>
  ({ ...APA_BASE, ...nueva, logo: nueva.logo || (nueva.logo_id && nueva.logo_id === previa.logo_id ? previa.logo : "") });

// Navegación con soporte del botón "atrás" de Android
function irA(vista, args = [], reemplazar = false) {
  if (S.cerrarVisor) S.cerrarVisor();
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
window.addEventListener("popstate", () => { if (S.cerrarVisor) return S.cerrarVisor(); if (S.pila.length > 1) { S.pila.pop(); pintar(); } else history.pushState({}, ""); });
document.getElementById("btnAtras").onclick = () => history.back();
document.getElementById("btnConfig").onclick = () => irA(vConfig);
document.getElementById("btnMenu").onclick = async () => {
  if (!confirm("¿Cerrar sesión?")) return;
  await api("logout").catch(() => {});
  S.yo = null; S.token = null; localStorage.removeItem("token");
  irA(vLogin, [], true);
};

// ---------------------------------------------------------------- login
function vLogin() {
  barra(APA.proyecto || "Partes de Campo", "", false);
  const guard = JSON.parse(localStorage.getItem("acceso") || "{}");
  $app.innerHTML = `
    <div class="logo" id="portada"><img alt="Logo de la empresa"><h2></h2><p class="suave"></p></div>
    <form class="tarjeta" id="f">
      <label>Código de proyecto</label><input name="proyecto" required autocapitalize="characters" value="${esc(guard.proyecto)}">
      <label>Usuario</label><input name="usuario" required autocapitalize="none" autocomplete="username" value="${esc(guard.usuario)}">
      <label>PIN</label><input name="pin" required type="password" inputmode="numeric" autocomplete="current-password">
      <button class="btn" type="submit">Ingresar</button>
    </form>`;
  // El proyecto guardado, o el único que haya, decide qué logo y títulos se muestran
  const unicos = Object.keys(window.PROYECTOS || {});
  const elegir = (cod) => { const u = urlDe(cod) || (unicos.length === 1 ? urlDe(unicos[0]) : ""); if (u !== cargarApariencia.url) cargarApariencia(u); else mostrarApariencia(); };
  elegir(guard.proyecto);
  document.querySelector("#f [name=proyecto]").onchange = (e) => elegir(e.target.value);
  document.getElementById("f").onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    d.proyecto = d.proyecto.trim().toUpperCase();
    const url = urlDe(d.proyecto);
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
      cargarApariencia(url);
    } catch (err) { aviso(err.message, true); btn.disabled = false; btn.textContent = "Ingresar"; }
  };
}

async function cargarCatalogos() {
  S.cat = await api("catalogos");
  S.cat.listas = S.cat.listas || {};
}

// ---------------------------------------------------------------- configuración (tema: todos; apariencia: administradores)
// Reduce la imagen elegida y la pasa a PNG, para conservar el fondo transparente
async function prepararLogo(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const im = new Image();
    await new Promise((ok, mal) => { im.onload = ok; im.onerror = () => mal(new Error("No se pudo leer la imagen. Usa PNG o JPG.")); im.src = url; });
    const w = im.naturalWidth || 600, h = im.naturalHeight || 300, k = Math.min(1, 640 / w, 400 / h);
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}

const COLORES_BARRA = [["#14324f", "Azul"], ["#0f5c4d", "Verde"], ["#7a1f2b", "Vino"], ["#8a3b12", "Terracota"], ["#4a3578", "Morado"], ["#2b3138", "Gris oscuro"], ["#f2a900", "Ámbar"], ["#ffffff", "Blanco"]];
function vConfig() {
  const admin = !!S.yo.admin;
  barra("Configuración", admin ? "Tema, logo, títulos y color" : "Tema de la app");
  document.getElementById("btnConfig").hidden = true;
  const temas = [["auto", "Automático"], ["claro", "Claro"], ["oscuro", "Oscuro"]];
  $app.innerHTML = `<div class="tarjeta"><h2 style="margin:0 0 8px">Tema en este celular</h2>
    <div class="segmento" id="temas">${temas.map(([k, t]) => `<button type="button" data-tema-op="${k}">${t}</button>`).join("")}</div>
    <p class="suave" style="margin:8px 0 0">Automático sigue el modo claro u oscuro de tu celular. No cambia el de los demás usuarios.</p></div>
    <div id="soloAdmin"></div>`;
  const marcar = () => document.querySelectorAll("[data-tema-op]").forEach((x) => { const si = x.dataset.temaOp === temaElegido(); x.classList.toggle("activo", si); x.setAttribute("aria-pressed", si); });
  document.querySelectorAll("[data-tema-op]").forEach((x) => (x.onclick = () => { try { localStorage.setItem("tema", x.dataset.temaOp); } catch {} aplicarTema(); marcar(); }));
  marcar();
  if (admin) configAdmin(document.getElementById("soloAdmin"));
}

function configAdmin(zona) {
  const a = { ...APA };
  let logoNuevo = "", quitar = false;
  zona.innerHTML = `
    <form id="fc">
      <h2>Apariencia para todos</h2>
      <div class="previa">
        <div class="previa-barra"><img id="pvBarra" alt=""><b id="pvProyecto"></b></div>
        <div class="logo"><img id="pvLogo" alt="Vista previa del logo"><h2 id="pvTitulo"></h2><p class="suave" id="pvSub"></p></div>
      </div>
      <div class="tarjeta">
        <label>Logo de la empresa</label>
        <input type="file" id="archivoLogo" accept="image/*" hidden>
        <div class="fila">
          <button type="button" class="btn sec" id="elegirLogo" style="margin-top:0">Cambiar logo</button>
          <button type="button" class="btn sec" id="quitarLogo" style="margin-top:0">Usar el original</button>
        </div>
        <p class="suave" style="margin:8px 0 0">Mejor un PNG con fondo transparente.</p>
        <label class="chk" style="margin-top:12px"><input type="checkbox" name="logo_barra" ${a.logo_barra ? "checked" : ""}> Mostrar el logo también en la barra superior</label>
      </div>
      <div class="tarjeta">
        <label>Nombre del proyecto (barra superior)</label><input name="proyecto" required maxlength="120" value="${esc(a.proyecto || S.proyecto.nombre)}">
        <label>Título de la pantalla de ingreso</label><input name="titulo" maxlength="80" value="${esc(a.titulo)}">
        <label>Subtítulo</label><input name="subtitulo" maxlength="80" value="${esc(a.subtitulo)}">
      </div>
      <div class="tarjeta">
        <label style="margin-top:0">Color de la barra de título</label>
        <div class="colores">${COLORES_BARRA.map(([c, n]) => `<button type="button" data-color="${c}" style="background:${c}" title="${n}" aria-label="${n}"></button>`).join("")}
          <input type="color" name="color" value="${esc(esColor(a.color) ? a.color : APA_BASE.color)}" aria-label="Otro color"></div>
        <p class="suave" style="margin:8px 0 0">El último recuadro permite elegir cualquier otro color.</p>
      </div>
      <button class="btn" type="submit">Guardar para todos</button>
      <p class="suave" style="text-align:center">Los demás celulares lo verán al abrir la app.</p>
    </form>`;
  const f = document.getElementById("fc"), $ = (id) => document.getElementById(id);
  const previa = () => {
    const src = logoNuevo || (quitar ? "logo.png" : logoDe(a));
    const pb = zona.querySelector(".previa-barra");
    pb.style.background = f.color.value; pb.style.color = textoSobre(f.color.value);
    zona.querySelectorAll("[data-color]").forEach((x) => x.classList.toggle("activo", x.dataset.color === f.color.value));
    $("pvLogo").src = src; $("pvBarra").src = src;
    $("pvBarra").hidden = !f.logo_barra.checked;
    $("pvProyecto").textContent = f.proyecto.value;
    $("pvTitulo").textContent = f.titulo.value || APA_BASE.titulo;
    $("pvSub").textContent = f.subtitulo.value || APA_BASE.subtitulo;
    $("quitarLogo").disabled = !logoNuevo && (quitar || !a.logo);
  };
  f.oninput = previa;
  zona.querySelectorAll("[data-color]").forEach((x) => (x.onclick = () => { f.color.value = x.dataset.color; previa(); }));
  previa();
  $("elegirLogo").onclick = () => $("archivoLogo").click();
  $("quitarLogo").onclick = () => { logoNuevo = ""; quitar = true; previa(); };
  $("archivoLogo").onchange = async (e) => {
    const archivo = e.target.files[0]; e.target.value = "";
    if (!archivo) return;
    try { logoNuevo = await prepararLogo(archivo); quitar = false; previa(); } catch (err) { aviso(err.message, true); }
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = f.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Guardando…";
    try {
      const r = await api("guardarApariencia", { proyecto: f.proyecto.value, titulo: f.titulo.value, subtitulo: f.subtitulo.value,
        logo_barra: f.logo_barra.checked, color: f.color.value, logo: logoNuevo, quitar_logo: quitar, version: a.logo ? a.logo_id : "" });
      usarApariencia(unirApariencia(r.apariencia, a), S.url);
      S.proyecto.nombre = r.apariencia.proyecto;
      aviso("Cambios guardados");
      history.back();
    } catch (err) { aviso(err.message, true); btn.disabled = false; btn.textContent = "Guardar para todos"; }
  };
}

// ---------------------------------------------------------------- inicio
async function vInicio() {
  const sup = !!S.yo.supervision;
  barra(S.proyecto.nombre, S.yo.nombre + (sup ? " · Supervisión" : ""), false);
  $app.innerHTML = `<p class="vacio">Cargando…</p>`;
  let partes = [];
  try { partes = (await api("partes")).partes; } catch (e) { aviso(e.message, true); }
  $app.innerHTML = `
    ${seccionesInicio("partes")}
    <h2>${sup ? "Partes enviados" : "Mis partes diarios"}</h2>
    ${partes.length ? "" : `<div class="vacio">${sup ? "Todavía no hay partes enviados." : "Aún no tienes partes. Crea el de hoy con el botón de abajo."}</div>`}
    ${partes.map((p) => `
      <div class="tarjeta click" data-id="${p.id}">
        <div class="entre"><strong>${esc(fechaLarga(p.fecha))}</strong><span class="chip ${esc(p.estado)}">${esc(p.estado)}</span></div>
        <div class="suave">${sup ? `${esc(p.responsable)} · ` : ""}${esc(p.frente || "Sin frente")} · ${p.n_actividades} actividad(es)${p.horas ? ` · <span style="color:var(--error)">${esc(p.horas)} h paralizadas</span>` : ""}</div>
        <div class="suave" style="font-size:12px">${esc(p.codigo)}</div>
      </div>`).join("")}
    ${sup ? "" : `<button class="btn ambar flotante" id="nuevo">+ Nuevo parte</button>`}`;
  $app.querySelectorAll("[data-id]").forEach((el) => (el.onclick = () => irA(vParte, [el.dataset.id, "actividades"])));
  if (!sup) document.getElementById("nuevo").onclick = () => irA(vCabecera, [null]);
  conectarSecciones();
}

// Pestañas de la pantalla principal
const SECCIONES = [["partes", "📋", "Mis partes"], ["torres", ICONO_TORRE, "Torres"], ["liberaciones", "📑", "Liberaciones"], ["gestion", "📚", "Gestión"], ["dashboard", "📊", "Dashboard"]];
const seccionesInicio = (activa) => `<div class="segmento secciones">${SECCIONES.map(([id, ic, tx]) =>
  `<button type="button" data-sec="${id}" class="${activa === id ? "activo" : ""}"><span>${ic}</span>${id === "partes" && S.yo.supervision ? "Partes" : tx}</button>`).join("")}</div>`;
function conectarSecciones() {
  $app.querySelectorAll("[data-sec]").forEach((b) => (b.onclick = () => {
    const v = { torres: vTorres, liberaciones: vLiberaciones, gestion: vGestion, dashboard: vDashboard }[b.dataset.sec] || vInicio;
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
    const lista = r.torres.filter((t) => !q || [t.codigo, t.tipo, t.tramo, t.estado, t.liberacion].join(" ").toUpperCase().includes(q));
    document.getElementById("lista").innerHTML = lista.slice(0, 120).map((t) => `
      <div class="tarjeta click" data-t="${esc(t.codigo)}">
        <div class="entre"><strong>${esc(t.codigo)}</strong>${t.estado ? `<span class="chip ${/CONCLU/.test(t.estado) ? "Enviado" : ""}">${esc(t.estado)}</span>` : ""}</div>
        <div class="suave">${esc([t.tipo, t.tramo].filter(Boolean).join(" · "))}${t.docs ? ` · 📄 ${t.docs}` : ""}${t.fotos ? ` · 📷 ${t.fotos}` : ""}${t.liberacion ? ` · <span class="lib ${claseLib(t.liberacion)}">${esc(t.liberacion)}</span>` : ""}</div>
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

const ICONO_DOC = { PDF: "📕", Imagen: "🖼", Planilla: "📊", DWG: "📐" };
const docHtml = (d) => `
  <button class="doc" data-doc="${esc(d.id)}" type="button">
    <span class="doc-ic">${ICONO_DOC[d.tipo] || "📄"}</span>
    <span class="doc-tx"><b>${esc(d.nombre)}</b><small>${esc(d.tipo)}${d.kb ? ` · ${d.kb >= 1024 ? (d.kb / 1024).toFixed(1) + " MB" : d.kb + " KB"}` : ""} · ${esc(fechaHora(d.actualizado))}</small></span>
  </button>`;
// Lista de documentos agrupada por carpeta
function docsHtml(docs, vacio, raiz = "(raíz)") {
  if (!docs.length) return `<p class="suave">${vacio}</p>`;
  const grupos = {};
  docs.forEach((d) => (grupos[d.carpeta || ""] = grupos[d.carpeta || ""] || []).push(d));
  return Object.keys(grupos).sort().map((g) => (g || raiz ? `<div class="doc-grupo">${esc(g || raiz)}</div>` : "") + grupos[g].map(docHtml).join("")).join("");
}
const conectarDocs = () => $app.querySelectorAll("[data-doc]").forEach((b) => (b.onclick = () => abrirDocumento(b)));

async function vTorre(codigo, soloGenerales) {
  barra(soloGenerales ? "Documentos generales" : `Torre ${codigo}`, S.proyecto.nombre);
  $app.innerHTML = `<p class="vacio">Cargando…</p>`;
  let t;
  try { t = await api("torre", { codigo }); } catch (e) { $app.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
  if (soloGenerales) {
    $app.innerHTML = `<div class="tarjeta">${docsHtml(t.generales, "No hay documentos generales.")}</div>`;
  } else {
    const i = t.info || {};
    // Con 44 actividades, las que no empezaron o no aplican van resumidas (salvo que ya tengan fotos)
    const noAplican = t.avance.filter((a) => a.avance === "N/A" && !(t.fotos || []).some((f) => f.hoja && f.hoja === a.hoja));
    const sinIniciar = t.avance.filter((a) => a.avance !== "N/A" && !Number(a.avance) && !a.inicio && !(t.fotos || []).some((f) => f.hoja && f.hoja === a.hoja));
    const conAvance = t.avance.filter((a) => !noAplican.includes(a) && !sinIniciar.includes(a));
    const listaCorta = (titulo, l) => l.length ? `<p class="suave" style="margin:10px 0 0"><b>${titulo}:</b> ${l.map((a) => esc(a.actividad)).join(", ")}.</p>` : "";
    const nFotos = (hoja) => (t.fotos || []).filter((f) => f.hoja && f.hoja === hoja).length;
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
      <div class="tarjeta"><h2 style="margin-top:0">Fotos${(t.fotos || []).length ? ` (${t.fotos.length})` : ""}</h2>
        ${(t.fotos || []).length ? `<div class="fotos" id="ultimas"></div>
          ${t.fotos.length > 6 ? `<button class="btn sec" id="verFotos" type="button">Ver las ${t.fotos.length} fotos</button>` : ""}`
          : `<p class="suave" style="margin:0">Todavía no hay fotos enviadas de esta torre.</p>`}</div>
      ${(t.liberaciones || []).length ? `<div class="tarjeta"><h2 style="margin-top:0">Liberación predial</h2>${t.liberaciones.map(tarjetaLib).join("")}</div>` : ""}
      <div class="tarjeta"><h2 style="margin-top:0">Avance por actividad</h2>
        ${t.avance.length ? conAvance.map((a) => `
          <div class="act">
            <div class="entre"><span>${esc(a.actividad)}</span>${a.avance === "N/A" ? `<span class="chip">N/A</span>` : ""}${nFotos(a.hoja) ? `<button type="button" class="enlace-fotos" data-hoja="${esc(a.hoja)}">📷 ${nFotos(a.hoja)} foto${nFotos(a.hoja) === 1 ? "" : "s"}</button>` : ""}</div>
            ${a.avance === "N/A" ? "" : barraAvance(a.avance)}
            ${a.patas ? `<div class="suave">${esc(a.patas)}</div>` : ""}
            ${a.inicio || a.fin || a.real ? `<div class="suave" style="font-size:12px">${a.real ? `Real ${esc(a.real)} ${esc(a.unidad || "")}` : ""}${a.oferta ? ` / oferta ${esc(a.oferta)}` : ""}${a.inicio ? ` · ${fechaDMY(a.inicio)} → ${a.fin ? fechaDMY(a.fin) : "…"}` : ""}</div>` : ""}
          </div>`).join("") + listaCorta("Sin iniciar", sinIniciar) + listaCorta("No aplican", noAplican) : `<p class="suave">La Matriz aún no publicó el avance de esta torre.</p>`}
        ${t.publicado ? `<p class="suave" style="font-size:12px;margin-bottom:0">Actualizado desde la Matriz: ${esc(fechaHora(t.publicado))}</p>` : ""}
      </div>
      <div class="tarjeta"><h2 style="margin-top:0">Documentos de la torre</h2>${docsHtml(t.documentos, "No hay documentos cargados para esta torre.")}</div>
      ${t.generales.length ? `<div class="tarjeta"><h2 style="margin-top:0">Documentos generales</h2>${docsHtml(t.generales, "")}</div>` : ""}
      <div style="height:20px"></div>`;
    if ((t.fotos || []).length) {
      mostrarFotos(document.getElementById("ultimas"), t.fotos.slice(0, 6), t.fotos);
      const todas = document.getElementById("verFotos");
      if (todas) todas.onclick = () => irA(vFotos, [t.codigo, t.fotos, ""]);
      $app.querySelectorAll("[data-hoja]").forEach((b) => (b.onclick = () => irA(vFotos, [t.codigo, t.fotos, b.dataset.hoja])));
    }
  }
  conectarDocs();
}

// ---------------------------------------------------------------- fotos de una torre
const GRANDES = new Map();  // últimas fotos abiertas en tamaño completo
const pieFoto = (f) => [f.fase, f.pata ? `Pata ${f.pata}` : "", f.avance === null || f.avance === undefined ? "" : `${f.avance}%`].filter(Boolean).join(" · ");

// Pinta los cuadros y pide las miniaturas de seis en seis. 'lista' es la que se recorre en el visor.
async function mostrarFotos(caja, fotos, lista) {
  caja.insertAdjacentHTML("beforeend", fotos.map((f) => `<button type="button" class="foto" data-foto="${esc(f.id)}" aria-label="${esc(`${f.actividad} ${pieFoto(f)} ${fechaDMY(f.fecha)}`)}">
    ${MINIS[f.id] ? `<img src="${MINIS[f.id]}" alt="">` : `<span class="cargando">…</span>`}${f.pata ? `<span class="chip pata-chip">${esc(f.pata)}</span>` : ""}</button>`).join(""));
  fotos.forEach((f) => (caja.querySelector(`[data-foto="${f.id}"]`).onclick = () => abrirVisor(lista, lista.indexOf(f))));
  const faltan = fotos.filter((f) => !MINIS[f.id]);
  for (let i = 0; i < faltan.length && caja.isConnected; i += 6) {
    const grupo = faltan.slice(i, i + 6);
    let r = {};
    try { r = (await api("miniaturas", { ids: grupo.map((f) => f.id) })).imagenes; } catch { /* quedan como cuadro; igual se pueden abrir */ }
    grupo.forEach((f) => {
      if (r[f.id]) MINIS[f.id] = r[f.id];
      const c = caja.querySelector(`[data-foto="${f.id}"] .cargando`);
      if (c) c.outerHTML = MINIS[f.id] ? `<img src="${MINIS[f.id]}" alt="">` : `<span class="cargando">📷 Ver</span>`;
    });
  }
}

function vFotos(codigo, fotos, hoja) {
  barra(`Fotos de ${codigo}`, S.proyecto.nombre);
  const nombres = {};
  fotos.forEach((f) => (nombres[f.hoja || f.actividad] = f.actividad));
  const claves = Object.keys(nombres);
  let elegida = claves.includes(hoja) ? hoja : "", hasta = 24;
  $app.innerHTML = `${claves.length > 1 ? `<div class="resumen-lib" id="filtros">${[["", "Todas"], ...claves.map((k) => [k, nombres[k]])].map(([k, n]) =>
    `<button type="button" class="lib filtro" data-k="${esc(k)}">${esc(n)} <b>${k ? fotos.filter((f) => (f.hoja || f.actividad) === k).length : fotos.length}</b></button>`).join("")}</div>` : ""}<div id="galeria"></div>`;
  const pintarG = () => {
    const lista = fotos.filter((f) => !elegida || (f.hoja || f.actividad) === elegida), g = document.getElementById("galeria");
    $app.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("sel", b.dataset.k === elegida));
    g.innerHTML = "";
    // un bloque por fecha y actividad
    const bloques = [];
    lista.slice(0, hasta).forEach((f) => {
      const k = f.fecha + "|" + f.actividad, u = bloques.find((x) => x.k === k);
      if (u) u.l.push(f); else bloques.push({ k, l: [f] });
    });
    const cajas = bloques.map(({ l }) => {
      g.insertAdjacentHTML("beforeend", `<div class="tarjeta"><div class="entre"><b>${esc(l[0].actividad)}</b><span class="suave">${fechaDMY(l[0].fecha)}</span></div>
        <div class="suave">${esc([...new Set(l.map((f) => f.responsable))].join(", "))}</div><div class="fotos"></div></div>`);
      return [g.lastElementChild.querySelector(".fotos"), l];
    });
    (async () => { for (const [caja, l] of cajas) if (caja.isConnected) await mostrarFotos(caja, l, lista); })();
    if (lista.length > hasta) {
      g.insertAdjacentHTML("beforeend", `<button class="btn sec" type="button" id="masFotos">Ver más (${lista.length - hasta})</button>`);
      document.getElementById("masFotos").onclick = () => { const y = window.scrollY; hasta += 24; pintarG(); window.scrollTo(0, y); };
    }
  };
  $app.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { elegida = b.dataset.k; hasta = 24; pintarG(); }));
  pintarG();
}

// Foto a pantalla completa. El botón "atrás" del celular la cierra.
function abrirVisor(lista, i) {
  const v = document.createElement("div");
  v.id = "visor"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Foto");
  v.innerHTML = `<div class="visor-arriba"><span id="vCuenta"></span><button type="button" class="icono" id="vBajar" aria-label="Descargar">⭳</button><button type="button" class="icono" id="vCerrar" aria-label="Cerrar">✕</button></div>
    <div class="visor-foto"><img id="vImg" alt=""><span id="vEstado"></span></div>
    <div class="visor-pie"><button type="button" class="icono" id="vAnt" aria-label="Anterior">‹</button><div id="vTexto"></div><button type="button" class="icono" id="vSig" aria-label="Siguiente">›</button></div>`;
  document.body.appendChild(v);
  document.body.style.overflow = "hidden";
  history.pushState({ visor: 1 }, "");
  const $ = (id) => document.getElementById(id), img = $("vImg");
  const teclas = (e) => { if (e.key === "Escape") history.back(); if (e.key === "ArrowLeft") ir(-1); if (e.key === "ArrowRight") ir(1); };
  S.cerrarVisor = () => { S.cerrarVisor = null; v.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", teclas); };
  document.addEventListener("keydown", teclas);
  const ver = async () => {
    const f = lista[i];
    $("vCuenta").textContent = `${i + 1} de ${lista.length}`;
    $("vAnt").disabled = i === 0; $("vSig").disabled = i === lista.length - 1;
    $("vTexto").innerHTML = `<b>${esc(f.actividad)}</b><span>${esc([pieFoto(f), fechaDMY(f.fecha), f.responsable].filter(Boolean).join(" · "))}</span>${f.comentario ? `<span>${esc(f.comentario)}</span>` : ""}`;
    img.alt = `${f.actividad} ${pieFoto(f)}`;
    let src = GRANDES.get(f.id);
    $("vBajar").disabled = !src;
    img.src = src || MINIS[f.id] || "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
    $("vEstado").textContent = src ? "" : "Cargando foto…";
    if (src) return;
    let falla = "";
    try {
      src = (await api("fotoTorre", { id: f.id })).imagen;
      GRANDES.set(f.id, src);
      if (GRANDES.size > 8) GRANDES.delete(GRANDES.keys().next().value);
    } catch (e) { falla = e.message; }
    if (lista[i] !== f || !v.isConnected) return;  // ya pasó a otra foto
    if (src) { img.src = src; $("vBajar").disabled = false; }
    $("vEstado").textContent = falla;
  };
  const ir = (d) => { if (lista[i + d]) { i += d; ver(); } };
  $("vAnt").onclick = () => ir(-1);
  $("vSig").onclick = () => ir(1);
  $("vCerrar").onclick = () => history.back();
  $("vBajar").onclick = () => { const a = document.createElement("a"); a.href = GRANDES.get(lista[i].id); a.download = lista[i].archivo; a.click(); };
  // deslizar con un dedo (si está ampliada con dos dedos, no cambia de foto)
  let x0 = null;
  v.ontouchstart = (e) => { x0 = e.touches.length === 1 && (window.visualViewport?.scale || 1) < 1.05 ? e.touches[0].clientX : null; };
  v.ontouchend = (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) ir(dx > 0 ? -1 : 1); };
  $("vCerrar").focus();
  ver();
}

// ---------------------------------------------------------------- dashboard (lo publica la Matriz)
const nro = (v, d = 2) => v === null || v === undefined ? "–" : Number(v).toLocaleString("es-PE", { maximumFractionDigits: d });
const porc = (v) => v === null || v === undefined ? "–" : `${nro(v * 100, Math.abs(v) < 0.1 ? 2 : 1)}%`;
const puntos = (v) => `${v > 0 ? "+" : ""}${nro(v * 100, 1)} pts`;

async function vDashboard() {
  const estaVista = S.pila[S.pila.length - 1];
  barra(S.proyecto.nombre, "Dashboard", false);
  $app.innerHTML = `${seccionesInicio("dashboard")}<p class="vacio">Cargando…</p>`;
  conectarSecciones();
  let d, falla = "";
  try { d = S.dashCache = await api("dashboard"); } catch (e) { falla = e.message; d = S.dashCache; }
  if (S.pila[S.pila.length - 1] !== estaVista) return;
  if (falla) aviso(falla, true);
  if (!d || !d.actividades.length) {
    $app.innerHTML = `${seccionesInicio("dashboard")}<div class="vacio">${d ? "La Matriz aún no publicó el dashboard.<br>En el Excel, hoja INICIO, pulsa PUBLICAR EN APP." : "No se pudo cargar el dashboard."}</div>`;
    return conectarSecciones();
  }
  const K = d.kpi, hayPlan = K.plan?.valor !== null && K.plan?.valor !== undefined, desv = K.desv?.valor;
  const cuadro = (k, valor) => K[k] ? `<div class="kpi"><small>${esc(K[k].titulo.toLowerCase())}</small><b>${valor}</b><small>${esc(k === "torres" ? "" : K[k].nota)}</small></div>` : "";
  const acts = d.actividades.filter((a) => a.torres), sinDatos = d.actividades.filter((a) => !a.torres);
  $app.innerHTML = `${seccionesInicio("dashboard")}
    <p class="suave" style="margin:2px 2px 10px">${esc(d.corte)} · Publicado ${esc(fechaHora(d.publicado))}</p>
    <div class="tarjeta">
      <div class="suave">Avance global</div>
      <div class="heroe">${porc(K.global?.valor)}</div>
      ${hayPlan ? `<div class="suave">Planificado ${porc(K.plan.valor)}${desv === null ? "" : ` · <b class="${desv < 0 ? "mal" : "bien"}">${desv < 0 ? "▼ Atrasado" : "▲ Al día"} ${puntos(desv)}</b>`}</div>`
        : `<div class="suave">Sin plan: faltan las fechas de CONFIG en la Matriz.</div>`}
    </div>
    <div class="kpis">${cuadro("torres", nro(K.torres?.valor, 0))}${cuadro("iniciadas", nro(K.iniciadas?.valor, 0))}
      ${cuadro("cimentacion", nro(K.cimentacion?.valor, 0))}${cuadro("concluidas", nro(K.concluidas?.valor, 0))}
      ${cuadro("plazo", K.plazo?.valor === null ? esc(K.plazo.texto) : porc(K.plazo?.valor))}</div>
    <div class="tarjeta"><h2 style="margin-top:0">Curva S: avance acumulado</h2><div id="curva"></div></div>
    <div class="tarjeta"><h2 style="margin-top:0">Avance por actividad</h2>
      ${hayPlan ? `<p class="suave leyenda"><i class="muestra"></i> Avance <i class="muestra-plan"></i> Planificado</p>` : ""}
      ${acts.map((a) => `<details class="act dash">
        <summary><div class="entre"><span>${esc(a.nombre)}</span><b>${porc(a.avance)}</b></div>
          <div class="medidor"><div style="width:${Math.min(100, (a.avance || 0) * 100)}%"></div>${a.plan === null ? "" : `<i style="left:${Math.min(100, a.plan * 100)}%"></i>`}</div>
          <div class="suave">${nro(a.listas, 0)} listas · ${nro(a.proceso, 0)} en proceso · ${nro(a.sin, 0)} sin iniciar</div></summary>
        <table class="ficha">
          ${a.plan === null ? "" : `<tr><th>Planificado</th><td>${porc(a.plan)}${a.desv === null ? "" : ` (${puntos(a.desv)})`}</td></tr>`}
          <tr><th>Torres que aplican</th><td>${nro(a.torres, 0)}</td></tr>
          <tr><th>Metrado oferta</th><td>${nro(a.oferta)} ${esc(a.unidad)}</td></tr>
          <tr><th>Metrado real</th><td>${a.real === null ? "–" : `${nro(a.real)} ${esc(a.unidad)}`}</td></tr>
          <tr><th>Ejecutado</th><td>${nro(a.ejecutado)} ${esc(a.unidad)}</td></tr>
          <tr><th>Saldo</th><td>${nro(a.saldo)} ${esc(a.unidad)}</td></tr>
          <tr><th>Peso</th><td>${porc(a.peso)}</td></tr>
          <tr><th>Último registro</th><td>${a.ultimo ? fechaDMY(a.ultimo) : "–"}</td></tr>
        </table></details>`).join("")}
      ${sinDatos.length ? `<p class="suave" style="margin-bottom:0">Sin torres o metrado de oferta: ${sinDatos.map((a) => esc(a.nombre)).join(", ")}.</p>` : ""}
    </div>
    ${d.cimentacion.length ? `<div class="tarjeta"><h2 style="margin-top:0">Tipo de cimentación</h2><table class="datos"><tr><th>Tipo</th><th>Torres</th><th>Patas</th></tr>
      ${d.cimentacion.map((x) => `<tr><td>${esc(x.tipo)}</td><td>${nro(x.torres, 0)}</td><td>${nro(x.patas, 0)}</td></tr>`).join("")}</table></div>` : ""}
    ${d.pintado.length ? `<div class="tarjeta"><h2 style="margin-top:0">Pintado de parrilla por capa</h2><table class="datos"><tr><th>Capa</th><th>Avance</th><th>Patas listas</th></tr>
      ${d.pintado.map((x) => `<tr><td>${esc(x.capa)}</td><td>${porc(x.avance)}</td><td>${esc(x.listas)}</td></tr>`).join("")}</table></div>` : ""}
    ${d.cambios.length ? `<div class="tarjeta"><h2 style="margin-top:0">Últimos cambios en torres</h2>${d.cambios.map((x) => `<div class="act">
      <div class="entre"><span><b>Torre ${esc(x.torre)}</b> · ${esc(x.campo)}</span><span class="suave">${fechaDMY(x.fecha)}</span></div>
      <div class="suave">${esc(x.antes || "–")} → ${esc(x.despues || "–")}</div></div>`).join("")}</div>` : ""}`;
  conectarSecciones();
  curvaS(document.getElementById("curva"), d.curva);
}

// Curva S en SVG: real (línea azul) y plan (línea gris punteada). Se toca o recorre para ver los valores de cada fecha.
function curvaS(caja, datos) {
  const t = datos.map((x) => Date.parse(x[0] + "T12:00:00")), reales = datos.filter((x) => x[1] !== null), hayPlan = datos.some((x) => x[2] !== null);
  if (datos.length < 2 || !(reales.length || hayPlan)) { caja.innerHTML = `<p class="suave">Todavía no hay fechas suficientes para dibujar la curva.</p>`; return; }
  const W = Math.max(260, caja.clientWidth), H = 220, m = { i: 46, d: 14, a: 12, b: 26 };
  const tope = Math.max(...datos.flatMap((x) => [x[1] || 0, x[2] || 0]));
  const max = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.4, 0.6, 0.8, 1].find((v) => v >= tope) || tope;
  // sin plan, el eje llega solo hasta el último registro
  const t0 = t[0], t1 = hayPlan ? t[t.length - 1] : Math.max(...datos.map((x, i) => x[1] === null ? 0 : t[i]));
  const X = (v) => m.i + (W - m.i - m.d) * (v - t0) / Math.max(1, t1 - t0), Y = (v) => H - m.b - (H - m.a - m.b) * v / max;
  const linea = (c) => datos.map((x, i) => x[c] === null || t[i] > t1 ? "" : `${X(t[i]).toFixed(1)},${Y(x[c]).toFixed(1)}`).filter(Boolean).join(" ");
  const corta = (v) => new Date(v).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "2-digit" });
  const eje = (v) => `${nro(v * 100, 2)}%`;
  const ultimo = reales[reales.length - 1];
  caja.innerHTML = `
    ${hayPlan ? `<p class="suave leyenda"><i class="linea-real"></i> Real <i class="linea-plan"></i> Planificado</p>` : ""}
    <div class="grafico"><svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Curva S de avance acumulado">
      ${[0, 0.25, 0.5, 0.75, 1].map((k) => `<line class="cuad" x1="${m.i}" x2="${W - m.d}" y1="${Y(max * k)}" y2="${Y(max * k)}"/><text x="${m.i - 6}" y="${Y(max * k) + 4}" text-anchor="end">${eje(max * k)}</text>`).join("")}
      <text x="${m.i}" y="${H - 6}">${corta(t0)}</text><text x="${W - m.d}" y="${H - 6}" text-anchor="end">${corta(t1)}</text>
      ${hayPlan ? `<polyline class="plan" points="${linea(2)}"/>` : ""}
      <polyline class="real" points="${linea(1)}"/>
      ${ultimo ? `<circle class="punto" r="4.5" cx="${X(Date.parse(ultimo[0] + "T12:00:00"))}" cy="${Y(ultimo[1])}"/>` : ""}
      <line class="guia" y1="${m.a}" y2="${H - m.b}" visibility="hidden"/></svg><div class="globo" hidden></div></div>
    <details><summary class="suave">Ver los datos en tabla</summary><div class="rueda"><table class="datos"><tr><th>Fecha</th><th>Real</th>${hayPlan ? "<th>Plan</th>" : ""}</tr>
      ${datos.filter((x) => x[1] !== null || x[2] !== null).map((x) => `<tr><td>${fechaDMY(x[0])}</td><td>${porc(x[1])}</td>${hayPlan ? `<td>${porc(x[2])}</td>` : ""}</tr>`).join("")}</table></div></details>`;
  const g = caja.querySelector(".grafico"), guia = g.querySelector(".guia"), globo = g.querySelector(".globo");
  const mover = (e) => {
    const x = (e.clientX - g.getBoundingClientRect().left) * W / g.clientWidth;
    let k = 0;
    t.forEach((v, i) => { if (v <= t1 && Math.abs(X(v) - x) < Math.abs(X(t[k]) - x)) k = i; });
    const px = X(t[k]);
    guia.setAttribute("x1", px); guia.setAttribute("x2", px); guia.setAttribute("visibility", "visible");
    globo.hidden = false;
    globo.innerHTML = `<b>${fechaDMY(datos[k][0])}</b>${datos[k][1] === null ? "" : `<br>Real ${porc(datos[k][1])}`}${datos[k][2] === null ? "" : `<br>Plan ${porc(datos[k][2])}`}`;
    globo.style.left = `${Math.min(Math.max(0, px + (px > W / 2 ? -globo.offsetWidth - 8 : 8)), W - globo.offsetWidth)}px`;
  };
  g.onpointerdown = g.onpointermove = mover;
  g.onpointerleave = () => { globo.hidden = true; guia.setAttribute("visibility", "hidden"); };
}

// ---------------------------------------------------------------- documentos de gestión
const ICONO_CAT = { "Procedimientos": "📘", "Instructivos": "📝", "Formatos de seguridad": "🦺", "Otros": "📁" };
const plano = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

async function vGestion() {
  const estaVista = S.pila[S.pila.length - 1];
  barra(S.proyecto.nombre, "Documentos de gestión", false);
  $app.innerHTML = `${seccionesInicio("gestion")}<p class="vacio">Cargando…</p>`;
  conectarSecciones();
  let r, falla = "";
  try { r = S.gestionCache = await api("gestion"); } catch (e) { falla = e.message; r = S.gestionCache; }
  if (S.pila[S.pila.length - 1] !== estaVista) return;  // ya cambió de pantalla mientras cargaba
  if (falla) aviso(falla, true);
  if (!r) { $app.innerHTML = `${seccionesInicio("gestion")}<div class="vacio">No se pudieron cargar los documentos.</div>`; return conectarSecciones(); }
  $app.innerHTML = `${seccionesInicio("gestion")}
    <input id="buscarDoc" type="search" placeholder="Buscar en todos los documentos" value="${esc(S.filtroDocs || "")}">
    <div id="listaDocs" style="margin-top:12px"></div>`;
  conectarSecciones();
  const campo = document.getElementById("buscarDoc"), caja = document.getElementById("listaDocs");
  const pintarD = () => {
    S.filtroDocs = campo.value;
    const q = plano(campo.value.trim());
    if (q) {
      const hay = r.documentos.filter((d) => plano([d.nombre, d.carpeta, d.categoria].join(" ")).includes(q));
      caja.innerHTML = hay.length ? r.categorias.map((c) => [c, hay.filter((d) => d.categoria === c)]).filter(([, l]) => l.length)
        .map(([c, l]) => `<div class="tarjeta"><div class="doc-grupo" style="margin-top:0">${esc(c)}</div>${l.map(docHtml).join("")}</div>`).join("")
        : `<div class="vacio">No hay documentos que coincidan.</div>`;
      return conectarDocs();
    }
    caja.innerHTML = r.categorias.map((c) => {
      const n = r.documentos.filter((d) => d.categoria === c).length;
      return `<button type="button" class="tarjeta categoria" data-cat="${esc(c)}"><span class="cat-ic">${ICONO_CAT[c] || "📄"}</span>
        <span class="cat-tx"><b>${esc(c)}</b><small>${n ? `${n} documento${n === 1 ? "" : "s"}` : "Sin documentos"}</small></span><span class="cat-ir">›</span></button>`;
    }).join("");
    caja.querySelectorAll("[data-cat]").forEach((b) => (b.onclick = () => irA(vCategoria, [b.dataset.cat])));
  };
  campo.oninput = pintarD;
  pintarD();
}

function vCategoria(categoria) {
  barra(categoria, "Documentos de gestión");
  const docs = S.gestionCache.documentos.filter((d) => d.categoria === categoria);
  $app.innerHTML = docs.length ? `<div class="tarjeta">${docsHtml(docs, "", "")}</div>`
    : `<div class="vacio">Todavía no hay documentos en ${esc(categoria)}.</div>`;
  conectarDocs();
}

// ---------------------------------------------------------------- liberaciones prediales
const claseLib = (e) => /LIBERAD|COMPLET|OK|SANEAD/i.test(e) ? "ok" : /RESTRIC|PARALIZ|CONFLICT|NO /i.test(e) ? "mal" : "pend";
const tarjetaLib = (x) => `<div class="act">
  <div class="entre"><span><b>${esc(x.torre)}</b>${x.tipo ? ` · ${esc(x.tipo)}` : ""}</span><span class="lib ${claseLib(x.estado)}">${esc(x.estado || "Sin estado")}</span></div>
  ${x.predio ? `<div class="suave">${esc(x.predio)}</div>` : ""}
  ${x.fecha ? `<div class="suave" style="font-size:12px">Liberada: ${esc(/^\d{4}-/.test(x.fecha) ? fechaDMY(x.fecha) : x.fecha)}</div>` : ""}
  ${x.restriccion ? `<div class="suave" style="font-size:12px;color:var(--rojo)">Restricción: ${esc(x.restriccion)}</div>` : ""}
  ${x.observaciones ? `<div class="suave" style="font-size:12px">${esc(x.observaciones)}</div>` : ""}</div>`;

async function vLiberaciones() {
  barra(S.proyecto.nombre, "Liberaciones prediales", false);
  $app.innerHTML = `${seccionesInicio("liberaciones")}<p class="vacio">Cargando…</p>`;
  conectarSecciones();
  let r;
  try { r = await api("liberaciones"); } catch (e) { aviso(e.message, true); r = { liberaciones: [] }; }
  const L = r.liberaciones;
  const cuenta = {};
  L.forEach((x) => (cuenta[x.estado || "Sin estado"] = (cuenta[x.estado || "Sin estado"] || 0) + 1));
  let filtro = S.filtroLib || "";
  $app.innerHTML = `${seccionesInicio("liberaciones")}
    ${L.length ? `<div class="resumen-lib">${Object.keys(cuenta).sort().map((k) =>
      `<button type="button" class="lib ${claseLib(k)} ${filtro === k ? "sel" : ""}" data-e="${esc(k)}">${esc(k)} <b>${cuenta[k]}</b></button>`).join("")}</div>
      <input id="buscarLib" type="search" placeholder="Buscar torre, predio o restricción" value="">` : ""}
    <p class="suave" style="margin:6px 2px">${r.publicado ? `Según la Matriz al ${esc(fechaHora(r.publicado))}` : "La Matriz aún no publicó las liberaciones."}</p>
    <div id="listaLib"></div>`;
  conectarSecciones();
  const pintarL = () => {
    const q = (document.getElementById("buscarLib")?.value || "").trim().toUpperCase();
    const lista = L.filter((x) => (!filtro || (x.estado || "Sin estado") === filtro) &&
      (!q || [x.torre, x.predio, x.tipo, x.estado, x.restriccion, x.observaciones].join(" ").toUpperCase().includes(q)));
    document.getElementById("listaLib").innerHTML = lista.length ? `<div class="tarjeta">${lista.map(tarjetaLib).join("")}</div>`
      : `<div class="vacio">${L.length ? "No hay liberaciones que coincidan." : "Sin datos de liberaciones."}</div>`;
  };
  $app.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => {
    filtro = S.filtroLib = filtro === b.dataset.e ? "" : b.dataset.e;
    $app.querySelectorAll("[data-e]").forEach((x) => x.classList.toggle("sel", x.dataset.e === filtro));
    pintarL();
  }));
  const bl = document.getElementById("buscarLib");
  if (bl) bl.oninput = pintarL;
  pintarL();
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
  const hubo = p.hubo_incidencias || "";
  return `
    <label>Fecha</label><input type="date" name="fecha" value="${esc(p.fecha || hoy())}" max="${hoy()}" ${p.id ? "disabled" : ""}>
    <label>Frente / cuadrilla</label><select name="frente">${opciones(L.frente, p.frente)}</select>
    <label>¿Hubo paralizaciones u otras incidencias?</label>
    <div class="segmento" id="hubo">
      <label class="radio ${hubo === "No" ? "activo" : ""}"><input type="radio" name="hubo_incidencias" value="No" ${hubo === "No" ? "checked" : ""}> No</label>
      <label class="radio ${hubo === "Sí" ? "activo" : ""}"><input type="radio" name="hubo_incidencias" value="Sí" ${hubo === "Sí" ? "checked" : ""}> Sí</label>
    </div>
    <div id="bloqueInc" ${hubo === "Sí" ? "" : "hidden"}>
      <div id="listaParal"></div>
      <button type="button" class="btn sec mini" id="masParal" style="margin-top:10px">+ Agregar otra paralización</button>
      <div id="fotosInc"></div>
    </div>
    <label>Observaciones</label><textarea name="observaciones">${esc(p.observaciones)}</textarea>`;
}

const horasEntre = (a, b) => {
  if (!a || !b) return 0;
  const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  let x = m(b) - m(a); if (x < 0) x += 1440;
  return Math.round(x / 60 * 100) / 100;
};
const OTRO = "Otro (especificar)";
function filaParal(x = {}) {
  const motivos = S.cat.listas.motivo || [];
  const otro = !!x.motivo && !motivos.includes(x.motivo);
  return `<div class="paral">
    <div class="entre"><span class="horas"></span><button class="quitar" type="button" aria-label="Quitar paralización">×</button></div>
    <label style="margin-top:0">Motivo</label>
    <select class="p-motivo"><option value="">— Elegir —</option>${motivos.map((m) => `<option ${m === x.motivo ? "selected" : ""}>${esc(m)}</option>`).join("")}
      <option value="*" ${otro ? "selected" : ""}>${OTRO}</option></select>
    <input class="p-otro" maxlength="80" placeholder="Especifica el motivo" aria-label="Especifica el motivo" style="margin-top:8px" value="${esc(otro ? x.motivo : "")}" ${otro ? "" : "hidden"}>
    <div class="fila"><div><label>Desde</label><input type="time" class="p-ini" value="${esc(x.inicio || "")}"></div>
      <div><label>Hasta</label><input type="time" class="p-fin" value="${esc(x.fin || "")}"></div></div>
    <div class="fila"><div><label>Torre (opcional)</label><input class="p-torre" list="torresInc" autocapitalize="characters" placeholder="Todo el frente" value="${esc(x.torre || "")}"></div>
      <div><label>Personal parado</label><input type="number" class="p-personal" inputmode="numeric" min="0" value="${esc(x.personal ?? "")}"></div></div>
    <label>Comentario</label><textarea class="p-coment" placeholder="Qué trabajo se detuvo y qué se hizo">${esc(x.comentario || "")}</textarea></div>`;
}
const leerParal = (form) => [...form.querySelectorAll(".paral")].map((el) => {
  const v = (c) => el.querySelector(c).value.trim();
  return { motivo: v(".p-motivo") === "*" ? v(".p-otro") : v(".p-motivo"), otro: v(".p-motivo") === "*", inicio: v(".p-ini"), fin: v(".p-fin"),
    torre: v(".p-torre").toUpperCase(), personal: v(".p-personal"), comentario: v(".p-coment") };
});
// Datos del formulario; devuelve null (y avisa) si falta algo
function leerCabecera(form) {
  const d = { hubo_incidencias: form.querySelector('[name="hubo_incidencias"]:checked')?.value || "", frente: form.frente.value,
    observaciones: form.observaciones.value, fecha: form.fecha.value, paralizaciones: [] };
  const falta = (t) => { aviso(t, true); return null; };
  if (!d.hubo_incidencias) return falta("Indica si hubo paralizaciones o incidencias.");
  if (d.hubo_incidencias === "No") return d;
  d.paralizaciones = leerParal(form);
  if (!d.paralizaciones.length) return falta("Agrega la paralización.");
  for (const x of d.paralizaciones) {
    if (!x.motivo) return falta(x.otro ? "Especifica el motivo de la paralización." : "Elige el motivo de la paralización.");
    if (!x.inicio || !x.fin) return falta("Escribe desde y hasta qué hora fue la paralización.");
    if (x.inicio === x.fin) return falta("La hora de inicio y la de fin no pueden ser iguales.");
  }
  return d;
}

// Activa el Sí / No de incidencias y las fotos de la incidencia (solo cuando el parte ya existe)
function conectarIncidencias(form, p, editable) {
  const bloque = form.querySelector("#bloqueInc");
  form.querySelectorAll('[name="hubo_incidencias"]').forEach((r) => (r.onchange = () => {
    form.querySelectorAll("#hubo .radio").forEach((l) => l.classList.toggle("activo", l.querySelector("input").checked));
    bloque.hidden = r.value !== "Sí" || !r.checked;
    if (!bloque.hidden && !lista.children.length) agregar();
  }));
  const lista = form.querySelector("#listaParal");
  bloque.insertAdjacentHTML("beforeend", `<datalist id="torresInc">${S.cat.torres.map((t) => `<option value="${esc(t.codigo)}">`).join("")}</datalist>`);
  const agregar = (x) => {
    lista.insertAdjacentHTML("beforeend", filaParal(x));
    const el = lista.lastElementChild, q = (c) => el.querySelector(c);
    const horas = () => { const h = horasEntre(q(".p-ini").value, q(".p-fin").value), n = Number(q(".p-personal").value) || 0;
      q(".horas").textContent = h ? `${h} h paralizadas${n ? ` · ${r1(h * n)} HH` : ""}` : "Paralización"; };
    q(".p-motivo").onchange = (e) => { q(".p-otro").hidden = e.target.value !== "*"; if (e.target.value === "*") q(".p-otro").focus(); };
    el.addEventListener("input", horas); horas();
    q(".quitar").onclick = () => { el.remove(); if (!lista.children.length) agregar(); };
    if (!editable) q(".quitar").hidden = true;
  };
  (p?.paralizaciones || []).forEach(agregar);
  const mas = form.querySelector("#masParal");
  mas.hidden = !editable; mas.onclick = () => agregar();
  const caja = form.querySelector("#fotosInc");
  if (!p || !p.id) { caja.innerHTML = `<p class="suave">Después de crear el parte podrás cargar las fotos (al menos una es obligatoria).</p>`; return; }
  let fotos = (p.fotos_incidencia || []).map((f) => ({ ...f, src: MINIS[f.id] || "" }));
  const pintarF = () => {
    caja.innerHTML = `<label>Registro fotográfico (obligatorio)</label><div class="fotos">${fotos.map((f, i) => `
      <div class="foto">${f.src ? `<img src="${esc(f.src)}" alt="">` : `<div class="cargando">…</div>`}
        ${f.subiendo ? `<div class="cargando">Subiendo…</div>` : ""}
        ${editable && f.id ? `<button class="x" data-fi="${i}" type="button">✕</button>` : ""}</div>`).join("") ||
      `<p class="suave" style="grid-column:1/-1">Sin fotos todavía.</p>`}</div>
      ${editable ? `<input type="file" id="galInc" accept="image/*" multiple hidden><button class="btn sec" id="bInc" type="button">🖼 Cargar fotos de la paralización</button>` : ""}`;
    caja.querySelectorAll("[data-fi]").forEach((b) => (b.onclick = async () => {
      const f = fotos[Number(b.dataset.fi)];
      if (!confirm("¿Eliminar esta foto?")) return;
      try { await api("borrarFoto", { id: f.id }); fotos = fotos.filter((x) => x !== f); p.fotos_incidencia = fotos; pintarF(); } catch (e) { aviso(e.message, true); }
    }));
    const gal = caja.querySelector("#galInc");
    if (!gal) return;
    caja.querySelector("#bInc").onclick = () => gal.click();
    gal.onchange = async () => {
      for (const archivo of [...gal.files]) {
        const item = { src: URL.createObjectURL(archivo), subiendo: true };
        fotos.push(item); pintarF();
        try {
          const imagen = await aBase64(await reducirFoto(archivo));
          const r = await api("subirFotoIncidencia", { parte_id: p.id, imagen });
          Object.assign(item, r.foto, { subiendo: false }); MINIS[r.foto.id] = item.src = imagen;
        } catch (e) { fotos = fotos.filter((x) => x !== item); aviso("No se pudo subir la foto: " + e.message, true); }
        p.fotos_incidencia = fotos.filter((x) => x.id); pintarF();
      }
    };
  };
  pintarF();
  (async () => {
    for (const f of fotos.filter((x) => !x.src && x.id)) {
      try { f.src = MINIS[f.id] = (await api("miniatura", { id: f.id })).imagen; } catch { f.src = ""; }
      if (document.body.contains(caja)) pintarF();
    }
  })();
}

function vCabecera(parte) {
  barra("Nuevo parte", S.yo.nombre);
  $app.innerHTML = `<form class="tarjeta" id="f">${formCabecera(parte || {})}
    <button class="btn" type="submit">Crear parte y registrar avances</button></form>`;
  const form = document.getElementById("f");
  conectarIncidencias(form, null, true);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = leerCabecera(e.target);
    if (!d) return;
    try {
      const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Creando…";
      const r = await api("crearParte", d);
      S.pila.pop();
      irA(vParte, [r.parte.id, d.hubo_incidencias === "Sí" ? "cabecera" : "actividades"]);
      aviso(d.hubo_incidencias === "Sí" ? "Parte creado. Carga las fotos de la paralización." : "Parte creado");
    } catch (err) { aviso(err.message, true); const b = e.target.querySelector("button[type=submit]"); b.disabled = false; b.textContent = "Crear parte y registrar avances"; }
  };
}

// ---------------------------------------------------------------- parte (pestañas)
async function vParte(id, pestaña) {
  $app.innerHTML = `<p class="vacio">Cargando…</p>`;
  let p;
  try { p = (await api("verParte", { id })).parte; } catch (e) { aviso(e.message, true); return; }
  const editable = p.estado === "Borrador" && !S.yo.supervision;
  barra(fechaLarga(p.fecha), p.codigo);
  const tabs = [["actividades", `Actividades (${p.registros.length})`], ["programacion", `Programación (${p.programacion.length})`],
    ["recursos", "Personal y equipos"], ["cabecera", `Incidencias${p.paralizaciones.length ? ` (${p.paralizaciones.length})` : ""}`]];
  $app.innerHTML = `
    <div class="tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${k === pestaña ? "activo" : ""}">${t}</button>`).join("")}</div>
    ${S.yo.supervision ? `<div class="tarjeta suave">Parte de <b>${esc(p.responsable)}</b> · solo consulta.</div>` : editable ? "" : `<div class="tarjeta suave">Este parte ya fue <b>${esc(p.estado.toLowerCase())}</b>; solo se puede consultar.</div>`}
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
    const soloProg = !p.registros.length;
    if (soloProg && !p.programacion.length) return aviso("Registra al menos un avance o la programación de mañana.", true);
    const sinFoto = p.registros.find((r) => (r.patas_hoy || []).some((k) => !r.fotos.some((f) => f.pata === k)));
    if (sinFoto) return aviso(`${sinFoto.torre} · ${nombreAct(sinFoto)}: falta la foto de alguna pata trabajada.`, true);
    if (!p.hubo_incidencias) return aviso("Indica en «Incidencias» si hubo incidencias o paralizaciones.", true);
    if (p.hubo_incidencias === "Sí" && (!p.paralizaciones.length || p.paralizaciones.some((x) => !x.motivo || !x.inicio || !x.fin) || !p.fotos_incidencia.length))
      return aviso("Completa la paralización: motivo, horas y al menos una foto.", true);
    if (soloProg) {
      if (!confirm("No hay avance reportado en este parte.\n¿Seguro que quieres enviar SOLO la programación de mañana?")) return;
    } else {
      if (!p.personal.length && !confirm("No registraste personal. ¿Enviar de todas formas?")) return;
      if (!p.programacion.length && !confirm("No registraste la programación de mañana. ¿Enviar de todas formas?")) return;
    }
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
        <div class="entre"><strong>${esc(r.torre)} · ${esc(nombreAct(r))}</strong>${r.prog_id ? `<span class="chip">Programada</span>` : `<span class="chip">No programada</span>`}</div>
        <div class="suave">${r.avance_pct != null ? `${r.avance_anterior != null ? `${r.avance_anterior}% → ` : ""}${r.avance_pct}% acumulado` : ""}${r.metrado != null && r.metrado !== "" ? ` · ${r.metrado} ${esc(r.unidad || "")}` : ""}</div>
        ${r.patas_hoy && r.patas_hoy.length ? `<div class="suave">Patas trabajadas hoy: ${esc(r.patas_hoy.join(", "))}</div>` : ""}
        <div class="suave">📷 ${r.fotos.length} foto(s)${(r.patas_hoy || []).some((k) => !r.fotos.some((f) => f.pata === k)) ? ` · <b style="color:var(--rojo)">falta foto de pata ${esc(r.patas_hoy.filter((k) => !r.fotos.some((f) => f.pata === k)).join(", "))}</b>` : ""}</div>
      </div>`).join("") +
    (editable ? `<button class="btn" id="agregar" style="margin-bottom:70px">+ Registrar avance</button>` : "");
  c.querySelectorAll("[data-r]").forEach((el) => (el.onclick = () =>
    irA(vActividad, [p.id, p.registros.find((r) => r.id === el.dataset.r), editable])));
  const a = document.getElementById("agregar");
  if (a) a.onclick = () => irA(vElegirProgramada, [p]);
}

function pestañaCabecera(c, p, editable) {
  c.innerHTML = `<form class="tarjeta" id="f">${formCabecera(p)}
    ${p.horas_paralizadas ? `<p class="suave">Total de horas paralizadas: <b>${esc(p.horas_paralizadas)}</b></p>` : ""}
    ${editable ? `<button class="btn" type="submit" style="margin-bottom:60px">Guardar cambios</button>` : ""}</form>`;
  const form = document.getElementById("f");
  conectarIncidencias(form, p, editable);
  if (!editable) c.querySelectorAll("input,select,textarea").forEach((e) => (e.disabled = true));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = leerCabecera(e.target);
    if (!d) return;
    try {
      const r = await api("editarParte", { id: p.id, ...d });
      Object.assign(p, r.parte, { fotos_incidencia: p.fotos_incidencia });
      aviso(d.hubo_incidencias === "Sí" && !(p.fotos_incidencia || []).length ? "Guardado. Falta cargar al menos una foto de la paralización." : "Guardado",
        d.hubo_incidencias === "Sí" && !(p.fotos_incidencia || []).length);
    } catch (err) { aviso(err.message, true); }
  };
}

// Personal y equipos: los cargos y equipos de la hoja Listas aparecen ya escritos; solo se llena la cantidad.
function pestañaRecursos(c, p, editable) {
  const L = S.cat.listas;
  const fijosP = L.categoria || [], fijosE = L.equipo || [];
  const deP = (cat) => p.personal.find((x) => x.categoria === cat) || {};
  const deE = (eq) => p.equipos.find((x) => x.equipo === eq) || {};
  const filaP = (cat, x, libre) => `<div class="recurso" data-tipo="p">
      ${libre ? `<input class="nombre" placeholder="Otro cargo" value="${esc(cat || "")}">` : `<span class="nombre fijo">${esc(cat)}</span>`}
      <input type="number" inputmode="numeric" min="0" placeholder="Cant." value="${esc(x.cantidad || "")}">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="HH" value="${esc(x.hh || "")}">
      ${libre ? `<button class="quitar" type="button">×</button>` : "<span></span>"}</div>`;
  const filaE = (eq, x, libre) => `<div class="recurso eq" data-tipo="e">
      ${libre ? `<input class="nombre" placeholder="Otro equipo" value="${esc(eq || "")}">` : `<span class="nombre fijo">${esc(eq)}</span>`}
      <input type="number" inputmode="numeric" min="0" placeholder="Cant." value="${esc(x.cantidad || "")}">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="H op" value="${esc(x.horas_op || "")}">
      <input type="number" inputmode="decimal" min="0" step="0.5" placeholder="H inop" value="${esc(x.horas_inop || "")}">
      ${libre ? `<button class="quitar" type="button">×</button>` : "<span></span>"}</div>`;
  const otrosP = p.personal.filter((x) => !fijosP.includes(x.categoria));
  const otrosE = p.equipos.filter((x) => !fijosE.includes(x.equipo));
  c.innerHTML = `
    <div class="tarjeta"><h2 style="margin:0 0 6px">Personal</h2>
      <div class="recurso"><span class="enc">Cargo</span><span class="enc">Cant.</span><span class="enc">Horas-hombre</span><span></span></div>
      <div id="lp">${fijosP.map((k) => filaP(k, deP(k), false)).join("")}${otrosP.map((x) => filaP(x.categoria, x, true)).join("")}</div>
      ${editable ? `<button class="btn sec mini" id="mp" type="button">+ Otro cargo</button>` : ""}</div>
    <div class="tarjeta"><h2 style="margin:0 0 6px">Equipos</h2>
      <div class="recurso eq"><span class="enc">Equipo</span><span class="enc">Cant.</span><span class="enc">H oper.</span><span class="enc">H inop.</span><span></span></div>
      <div id="le">${fijosE.map((k) => filaE(k, deE(k), false)).join("")}${otrosE.map((x) => filaE(x.equipo, x, true)).join("")}</div>
      ${editable ? `<button class="btn sec mini" id="me" type="button">+ Otro equipo</button>` : ""}</div>
    ${editable ? `<button class="btn" id="guardar" style="margin-bottom:70px">Guardar personal y equipos</button>` : ""}`;
  const conectar = () => c.querySelectorAll(".quitar").forEach((b) => (b.onclick = () => b.parentElement.remove()));
  conectar();
  if (!editable) { c.querySelectorAll("input,select,.quitar").forEach((e) => (e.disabled = true)); return; }
  document.getElementById("mp").onclick = () => { document.getElementById("lp").insertAdjacentHTML("beforeend", filaP("", {}, true)); conectar(); };
  document.getElementById("me").onclick = () => { document.getElementById("le").insertAdjacentHTML("beforeend", filaE("", {}, true)); conectar(); };
  document.getElementById("guardar").onclick = async () => {
    const leer = (sel) => [...c.querySelectorAll(sel)].map((f) => [f.querySelector(".nombre").value ?? f.querySelector(".nombre").textContent,
      ...[...f.querySelectorAll("input[type=number]")].map((i) => i.value)]);
    const personal = leer("#lp .recurso").map(([categoria, cantidad, hh]) => ({ categoria: (categoria || "").trim(), cantidad, hh }))
      .filter((x) => x.categoria && Number(x.cantidad) > 0);
    const equipos = leer("#le .recurso").map(([equipo, cantidad, horas_op, horas_inop]) => ({ equipo: (equipo || "").trim(), cantidad, horas_op, horas_inop }))
      .filter((x) => x.equipo && Number(x.cantidad) > 0);
    try {
      const r = await api("guardarRecursos", { parte_id: p.id, personal, equipos });
      p.personal = r.parte.personal; p.equipos = r.parte.equipos;
      aviso(`Guardado: ${personal.reduce((a, x) => a + Number(x.cantidad), 0)} personas, ${equipos.length} equipo(s)`);
    } catch (e) { aviso(e.message, true); }
  };
}

// ---------------------------------------------------------------- actividad + fotos
const nombreFase = (f) => f ? f.charAt(0) + f.slice(1).toLowerCase() : "";
const nombreAct = (r) => `${r.actividad || r.nombre || ""}${r.fase && !String(r.actividad || r.nombre || "").includes(" - ") ? " – " + nombreFase(r.fase) : ""}`;
const num = (v) => (v === null || v === undefined || v === "" || isNaN(Number(v))) ? null : Number(v);
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;

// Lista de lo programado para la fecha del parte (por cualquier capataz): de aquí se registra el avance
async function vElegirProgramada(p) {
  barra("Registrar avance", `Programado para ${fechaDMY(p.fecha)}`);
  $app.innerHTML = `<p class="vacio">Buscando lo programado…</p>`;
  let r;
  try { r = await api("programado", { fecha: p.fecha, parte_id: p.id }); } catch (e) { aviso(e.message, true); r = { items: [] }; }
  const ya = new Set(p.registros.map((x) => x.prog_id).filter(Boolean));
  $app.innerHTML = `
    <p class="suave" style="margin:2px 2px 10px">Actividades que se programaron para el ${esc(fechaDMY(p.fecha))} (de todos los frentes). Toca la que vas a registrar.</p>
    ${r.items.length ? r.items.map((it, i) => `
      <div class="tarjeta click prog-item ${ya.has(it.id) ? "hecho" : ""}" data-i="${i}">
        <div class="entre"><strong>${esc(it.torre)} · ${esc(it.nombre)}</strong>${ya.has(it.id) ? `<span class="chip Enviado">En tu parte</span>` : it.registrado_por.length ? `<span class="chip">Registrado</span>` : ""}</div>
        <div class="suave">${it.meta != null ? `Meta ${esc(it.meta)}%${it.actual != null ? ` (estaba en ${esc(it.actual)}%)` : ""}` : it.metrado != null ? `Metrado ${esc(it.metrado)} ${esc(it.unidad || "")}` : ""}
          ${it.metrado != null && it.meta != null ? ` · ≈ ${esc(it.metrado)} ${esc(it.unidad || "")}` : ""}</div>
        <div class="suave" style="font-size:12px">Programó: ${esc(it.programo)}${it.frente ? ` · ${esc(it.frente)}` : ""}${it.registrado_por.length ? ` · Registró: ${esc(it.registrado_por.join(", "))}` : ""}</div>
        ${it.requerimientos ? `<div class="suave" style="font-size:12px">Requerimientos: ${esc(it.requerimientos)}</div>` : ""}
        ${it.motivo ? `<div class="suave" style="font-size:12px;color:var(--rojo)">Reproceso: ${esc(it.motivo)}</div>` : ""}
      </div>`).join("") : `<div class="vacio">No hay actividades programadas para el ${esc(fechaDMY(p.fecha))}.</div>`}
    <button class="btn sec" id="noProg" style="margin-bottom:30px">+ Actividad no programada</button>`;
  $app.querySelectorAll("[data-i]").forEach((el) => (el.onclick = () => {
    const it = r.items[Number(el.dataset.i)];
    const mio = p.registros.find((x) => x.prog_id === it.id);
    S.pila.pop();
    irA(vActividad, [p.id, mio || null, true, mio ? null : it]);
  }));
  document.getElementById("noProg").onclick = () => { S.pila.pop(); irA(vActividad, [p.id, null, true, null]); };
}

function vActividad(parteId, reg, editable, prog) {
  const r = { ...(reg || {}) };
  if (prog) Object.assign(r, { torre: prog.torre, act_codigo: prog.actividad, fase: prog.fase, prog_id: prog.id });
  const fijo = !!r.prog_id;  // torre y actividad vienen de la programación
  const acts = S.cat.actividades;
  const disciplinas = [...new Set(acts.map((a) => a.disciplina))];
  let disc = r.disciplina || (acts.find((a) => a.codigo === r.act_codigo) || {}).disciplina || disciplinas[0];
  let registroId = r.id || null;
  let fotos = (r.fotos || []).map((f) => ({ ...f, src: MINIS[f.id] || "" }));
  let fase = r.fase || "";
  barra(reg ? `${r.torre} · ${nombreAct(r)}` : prog ? `${prog.torre} · ${prog.nombre}` : "Actividad no programada", S.yo.nombre);

  $app.innerHTML = `
    <div class="tarjeta">
      ${prog || r.prog_id ? `<div class="aviso-prog">📅 Programada${prog ? ` por ${esc(prog.programo)}` : ""}${prog && prog.meta != null ? ` · meta ${esc(prog.meta)}%` : ""}${prog && prog.requerimientos ? `<br><small>Requerimientos: ${esc(prog.requerimientos)}</small>` : ""}</div>` : ""}
      <label>Torre</label>
      <input id="torre" list="ltorres" placeholder="Escribe o elige (ej. T121)" value="${esc(r.torre || "")}" autocapitalize="characters" ${fijo ? "readonly" : ""}>
      <datalist id="ltorres">${S.cat.torres.map((t) => `<option value="${esc(t.codigo)}">${esc([t.tramo, t.tipo].filter(Boolean).join(" · "))}</option>`).join("")}</datalist>
      <div ${fijo ? "hidden" : ""}><label>Disciplina</label>
      <div class="segmento" id="disc">${disciplinas.map((d) => `<button type="button" data-d="${esc(d)}">${esc(d.replace("Obras ", ""))}</button>`).join("")}</div></div>
      <label>Actividad</label><select id="act" ${fijo ? "disabled" : ""}></select>
      <div id="bloqueFase" hidden><label>Fase del pintado</label><div class="segmento fases" id="fase"></div>
        <p class="suave" style="margin:4px 0 0;font-size:12px">La capa 3 solo se aplica si no se alcanzó el espesor requerido.</p></div>
      <div class="ref" id="ref" hidden></div>
      <div id="bloquePatas" hidden>
        <label>Avance acumulado por pata (%) — marca las patas trabajadas hoy</label>
        <div class="patas">${PATAS.map((k) => `
          <div class="pata" data-k="${k}">
            <label class="chk"><input type="checkbox" data-hoy="${k}"> Pata ${k}</label>
            <input type="number" inputmode="decimal" min="0" max="100" step="any" data-pct="${k}" placeholder="%">
          </div>`).join("")}</div>
      </div>
      <div class="fila">
        <div id="cajaAvance"><label>% avance acumulado</label><input id="avance" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(r.avance_pct ?? "")}"></div>
        <div id="cajaMetrado"><label>Metrado del día <span id="uni"></span></label><input id="metrado" type="number" inputmode="decimal" step="any" min="0" value="${esc(r.metrado ?? "")}"></div>
      </div>
      <p class="suave" id="calc" style="margin:4px 0 0;font-size:12px"></p>
      <label>Comentario</label><textarea id="coment" placeholder="Detalle del trabajo, frente, restricciones…">${esc(r.comentario || "")}</textarea>
    </div>
    <div class="tarjeta">
      <div class="entre"><h2 style="margin:0">Fotos</h2><span class="suave" id="nfotos"></span></div>
      <div id="selPata" hidden><label>¿De qué pata son las fotos?</label><div class="segmento" id="pataFoto"></div>
        <p class="suave" id="pataAyuda" style="margin:6px 0 0"></p></div>
      <div class="fotos" id="fotos"></div>
      ${editable ? `<input type="file" id="gal" accept="image/*" multiple hidden>
        <button class="btn ambar" id="bgal" type="button">🖼 Cargar imágenes</button>` : ""}
    </div>
    ${editable ? `<button class="btn" id="guardar">Guardar actividad</button>
      ${registroId ? `<button class="btn peligro" id="borrar">Eliminar actividad</button>` : ""}` : ""}
    <div style="height:30px"></div>`;

  const selAct = document.getElementById("act");
  const bloque = document.getElementById("bloquePatas");
  const inpAvance = document.getElementById("avance"), inpMetrado = document.getElementById("metrado");
  const actual = () => acts.find((x) => x.codigo === selAct.value);
  let previo = null, consultaPrevio = 0, claveActual = null, pataFoto = null;

  const pintarDisc = () => {
    document.querySelectorAll("#disc button").forEach((b) => b.classList.toggle("activo", b.dataset.d === disc));
    const lista = acts.filter((a) => a.disciplina === disc || a.codigo === r.act_codigo);
    selAct.innerHTML = `<option value="">— Elegir actividad —</option>` +
      lista.map((a) => `<option value="${esc(a.codigo)}" ${a.codigo === r.act_codigo ? "selected" : ""}>${esc(a.nombre)}</option>`).join("");
    cambioActividad();
  };
  const pintarFases = () => {
    const a = actual();
    document.getElementById("bloqueFase").hidden = !(a && a.fases);
    if (!(a && a.fases)) { fase = ""; return; }
    document.getElementById("fase").innerHTML = a.fases.map((f) =>
      `<button type="button" data-f="${esc(f)}" class="${f === fase ? "activo" : ""}">${esc(nombreFase(f))}</button>`).join("");
    document.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => {
      if (!editable || (fijo && prog && prog.fase)) return;
      fase = b.dataset.f; pintarFases(); consultar();
    }));
  };
  const cambioActividad = () => {
    const a = actual();
    const modo = a ? a.modo : "";
    document.getElementById("uni").textContent = a && a.unidad ? `(${a.unidad})` : "";
    bloque.hidden = modo !== "patas";
    document.getElementById("cajaAvance").hidden = !modo || modo === "metrado";
    document.getElementById("cajaMetrado").hidden = !modo || modo === "pct";
    inpAvance.readOnly = modo === "patas";
    inpMetrado.readOnly = modo === "patas";
    pintarFases();
    consultar();
  };

  // ---- avance anterior (app + Matriz) y metrado de oferta
  async function consultar() {
    const a = actual();
    const torre = document.getElementById("torre").value.trim().toUpperCase();
    const ref = document.getElementById("ref");
    if (!a || !torre || (a.fases && !fase)) { ref.hidden = true; previo = null; claveActual = null; prepararPatas(); recalcular(); return; }
    const clave = [torre, a.codigo, fase].join("|");
    if (claveActual === clave) return;
    claveActual = clave;
    ref.hidden = false; ref.textContent = "Buscando avance anterior…";
    const turno = ++consultaPrevio;
    let res = null;
    try { res = await api("avancePrevio", { torre, actividad: a.codigo, fase, excluir: registroId }); } catch { res = null; }
    if (turno !== consultaPrevio) return;
    previo = res;
    const u = a.unidad || "";
    const lineas = [];
    if (!previo || (previo.avance == null && !previo.acumulado && !PATAS.some((k) => previo.patas[k] != null))) lineas.push("Sin avance anterior: es el primer registro.");
    else if (a.modo === "patas") lineas.push(`<b>Acumulado anterior:</b> ${(previo.aplican || PATAS).map((k) => `${k} ${previo.patas[k] ?? 0}%`).join(" · ")} → <b>${previo.avance ?? 0}%</b>`);
    else if (a.modo === "pct") lineas.push(`<b>Acumulado anterior:</b> ${previo.avance ?? 0}%`);
    else lineas.push(`<b>Acumulado anterior:</b> ${r3(previo.acumulado || 0)} ${esc(u)}`);
    if (previo && previo.fecha && lineas[0].startsWith("<b>")) lineas[0] += ` <small>(${previo.fuente === "matriz" ? "Matriz" : "último registro"} ${fechaDMY(String(previo.fecha).slice(0, 10))})</small>`;
    if (a.modo !== "pct" || (previo && previo.oferta)) lineas.push(previo && previo.oferta ? `<b>Metrado de oferta:</b> ${r3(previo.oferta)} ${esc(u)}` : `<span class="suave">Sin metrado de oferta en la Matriz.</span>`);
    if (a.modo === "patas" && previo && previo.aplican && previo.aplican.length < 4) lineas.push(`<small>Patas que aplican: ${previo.aplican.join(", ")}</small>`);
    ref.innerHTML = lineas.join("<br>");
    prepararPatas();
    recalcular();
  }

  const aplican = () => (previo && previo.aplican) || PATAS;
  function prepararPatas() {
    if (bloque.hidden) { pintarSelPata(); return; }
    const a = actual(), mismoReg = a && a.codigo === r.act_codigo && (r.fase || "") === fase;
    PATAS.forEach((k) => {
      const chk = bloque.querySelector(`[data-hoy="${k}"]`), inp = bloque.querySelector(`[data-pct="${k}"]`);
      const ap = aplican().includes(k);
      chk.disabled = !editable || !ap;
      chk.checked = ap && mismoReg && (r.patas_hoy || []).includes(k);
      inp.dataset.prev = previo && previo.patas[k] != null ? previo.patas[k] : 0;
      inp.value = !ap ? "" : chk.checked && r.patas && r.patas[k] != null ? r.patas[k] : inp.dataset.prev;
      inp.placeholder = ap ? "%" : "N/A";
      marcarPata(k, false);
    });
  }
  const marcarPata = (k, recalc = true) => {
    const chk = bloque.querySelector(`[data-hoy="${k}"]`), inp = bloque.querySelector(`[data-pct="${k}"]`);
    inp.disabled = !chk.checked || !editable;
    inp.closest(".pata").classList.toggle("activa", chk.checked);
    inp.closest(".pata").classList.toggle("na", !aplican().includes(k));
    if (!chk.checked && aplican().includes(k)) inp.value = inp.dataset.prev ?? 0;
    if (recalc) recalcular();
  };
  PATAS.forEach((k) => {
    bloque.querySelector(`[data-hoy="${k}"]`).onchange = () => { marcarPata(k); if (bloque.querySelector(`[data-hoy="${k}"]`).checked) bloque.querySelector(`[data-pct="${k}"]`).select(); };
    bloque.querySelector(`[data-pct="${k}"]`).oninput = (e) => { if (Number(e.target.value) > 100) e.target.value = 100; recalcular(); };
  });
  inpAvance.oninput = () => { if (Number(inpAvance.value) > 100) inpAvance.value = 100; recalcular(); };
  inpMetrado.oninput = () => recalcular();

  // Calcula avance total y metrado del día
  let calculo = { anterior: null };
  function recalcular() {
    pintarSelPata();
    const a = actual(), calc = document.getElementById("calc");
    calc.textContent = "";
    if (!a) return;
    const oferta = previo && previo.oferta;
    if (a.modo === "patas") {
      const ks = aplican();
      const ant = ks.reduce((x, k) => x + (num(previo && previo.patas[k]) || 0), 0) / ks.length;
      const nue = ks.reduce((x, k) => x + (num(bloque.querySelector(`[data-pct="${k}"]`).value) || 0), 0) / ks.length;
      inpAvance.value = r1(nue);
      inpMetrado.value = oferta ? Math.max(0, r3((nue - ant) / 100 * oferta)) : "";
      calculo.anterior = r1(ant);
      calc.textContent = `Avance de hoy: +${r1(nue - ant)}%` + (oferta ? ` × ${r3(oferta)} ${a.unidad || ""} = ${inpMetrado.value} ${a.unidad || ""}` : " (sin metrado de oferta)");
    } else if (a.modo === "pct") {
      calculo.anterior = previo ? num(previo.avance) : null;
      inpMetrado.value = "";
      if (inpAvance.value !== "") {
        const hoyP = r1(Number(inpAvance.value) - (calculo.anterior || 0));
        if (oferta) inpMetrado.value = Math.max(0, r3(hoyP / 100 * oferta));
        if (calculo.anterior != null || oferta) calc.textContent = `Avance de hoy: ${hoyP < 0 ? "" : "+"}${hoyP}%` + (oferta ? ` × ${r3(oferta)} ${a.unidad || ""} = ${inpMetrado.value} ${a.unidad || ""}` : "");
      }
    } else {
      const acum = (previo && previo.acumulado) || 0, hoyM = num(inpMetrado.value) || 0;
      calculo.anterior = oferta ? r1(acum / oferta * 100) : null;
      if (oferta) { inpAvance.value = r1(Math.min(100, (acum + hoyM) / oferta * 100)); calc.textContent = `Acumulado con hoy: ${r3(acum + hoyM)} de ${r3(oferta)} ${a.unidad || ""} (${inpAvance.value}%)`; }
      else if (acum || hoyM) calc.textContent = `Acumulado con hoy: ${r3(acum + hoyM)} ${a.unidad || ""}`;
    }
  }

  const patasHoy = () => bloque.hidden ? [] : PATAS.filter((k) => bloque.querySelector(`[data-hoy="${k}"]`).checked);
  function pintarSelPata() {
    const sel = document.getElementById("selPata");
    if (!sel) return;
    sel.hidden = bloque.hidden;
    if (bloque.hidden) { pataFoto = null; return; }
    const hoy = patasHoy();
    if (!hoy.includes(pataFoto)) pataFoto = hoy.length === 1 ? hoy[0] : null;
    document.getElementById("pataFoto").innerHTML = hoy.map((k) => {
      const n = fotos.filter((f) => f.pata === k && !f.subiendo).length;
      return `<button type="button" data-pf="${k}" class="${k === pataFoto ? "activo" : ""}">Pata ${k} <small>${n ? `(${n})` : "⚠"}</small></button>`;
    }).join("");
    const faltan = hoy.filter((k) => !fotos.some((f) => f.pata === k));
    document.getElementById("pataAyuda").textContent = !hoy.length ? "Primero marca arriba las patas trabajadas hoy."
      : !pataFoto ? "Toca la pata y luego carga sus fotos."
      : `Las imágenes se guardarán como Pata ${pataFoto}.` + (faltan.length ? ` Falta foto de: ${faltan.join(", ")}.` : " ✔ Todas las patas tienen foto.");
    document.querySelectorAll("[data-pf]").forEach((b) => (b.onclick = () => { pataFoto = b.dataset.pf; pintarSelPata(); }));
  }

  document.getElementById("torre").addEventListener("change", () => { claveActual = null; consultar(); });
  document.querySelectorAll("#disc button").forEach((b) => (b.onclick = () => { disc = b.dataset.d; pintarDisc(); }));
  selAct.onchange = () => { fase = ""; claveActual = null; cambioActividad(); };
  pintarDisc();

  const datos = () => {
    const codigo = document.getElementById("torre").value.trim().toUpperCase();
    const torre = S.cat.torres.find((t) => t.codigo.toUpperCase() === codigo);
    const a = actual();
    return {
      torre, actividad: a,
      cuerpo: {
        torre: torre?.codigo, actividad: selAct.value, fase, prog_id: r.prog_id || "",
        metrado: inpMetrado.value, avance_pct: inpAvance.value, avance_anterior: calculo.anterior ?? "",
        comentario: document.getElementById("coment").value,
        ...(bloque.hidden ? {} : {
          patas: Object.fromEntries(PATAS.map((k) => [k, aplican().includes(k) ? bloque.querySelector(`[data-pct="${k}"]`).value || "0" : ""])),
          patas_hoy: patasHoy(),
        }),
      },
    };
  };

  async function guardar(silencioso = false) {
    const d = datos();
    if (!d.torre) throw new Error("Elige una torre válida de la lista.");
    if (!d.actividad) throw new Error("Elige la actividad.");
    if (d.actividad.fases && !fase) throw new Error("Elige la fase del pintado.");
    if (d.cuerpo.patas_hoy && !d.cuerpo.patas_hoy.length) throw new Error("Marca al menos una pata trabajada hoy.");
    if (d.actividad.modo === "pct" && d.cuerpo.avance_pct === "") throw new Error("Escribe el % de avance acumulado.");
    if (d.actividad.modo === "metrado" && d.cuerpo.metrado === "") throw new Error("Escribe el metrado del día.");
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
      </div>`).join("") || `<p class="suave" style="grid-column:1/-1">Carga las fotos del trabajo (puedes elegir varias a la vez).${bloque.hidden ? "" : " Cada pata trabajada necesita al menos una foto."}</p>`;
    document.querySelectorAll(".foto .x").forEach((b) => (b.onclick = async () => {
      const f = fotos[Number(b.dataset.i)];
      if (!confirm("¿Eliminar esta foto del parte?")) return;
      try { await api("borrarFoto", { id: f.id }); fotos = fotos.filter((x) => x !== f); pintarFotos(); pintarSelPata(); }
      catch (e) { aviso(e.message, true); }
    }));
  };
  pintarFotos();
  (async () => {
    for (const f of fotos.filter((x) => !x.src && x.id)) {
      try { f.src = MINIS[f.id] = (await api("miniatura", { id: f.id })).imagen; } catch { f.src = ""; }
      if (document.getElementById("fotos")) pintarFotos();
    }
  })();

  if (!editable) { $app.querySelectorAll("input,select,textarea").forEach((e) => (e.disabled = true)); return; }

  async function agregarFotos(archivos) {
    if (!bloque.hidden && !pataFoto) return aviso("Elige primero de qué pata son las fotos.", true);
    try { await guardar(true); } catch (e) { return aviso(e.message, true); }
    const pata = bloque.hidden ? null : pataFoto;
    for (const archivo of archivos) {
      const item = { src: URL.createObjectURL(archivo), subiendo: true, pata };
      fotos.push(item); pintarFotos();
      try {
        const imagen = await aBase64(await reducirFoto(archivo));
        const res = await api("subirFoto", { registro_id: registroId, imagen, tomada: ahoraLocal(), pata });
        Object.assign(item, res.foto, { subiendo: false });
        MINIS[res.foto.id] = item.src = imagen;
      } catch (e) {
        fotos = fotos.filter((x) => x !== item);
        aviso("No se pudo subir la foto: " + e.message, true);
      }
      pintarFotos(); pintarSelPata();
    }
  }
  const gal = document.getElementById("gal");
  document.getElementById("bgal").onclick = () => {
    if (!bloque.hidden && !pataFoto) return aviso("Elige primero de qué pata son las fotos.", true);
    gal.click();
  };
  gal.onchange = () => { agregarFotos([...gal.files]); gal.value = ""; };

  document.getElementById("guardar").onclick = async () => {
    try {
      const d = await guardar(true);
      const faltan = (d.cuerpo.patas_hoy || []).filter((k) => !fotos.some((f) => f.pata === k));
      if (faltan.length) return aviso(`Guardado, pero falta cargar las fotos de la pata ${faltan.join(", ")}. Sin ellas no se podrá enviar el parte.`, true);
      aviso("Actividad guardada"); history.back();
    } catch (e) { aviso(e.message, true); }
  };
  const borrar = document.getElementById("borrar");
  if (borrar) borrar.onclick = async () => {
    if (!confirm("¿Eliminar esta actividad y sus fotos del parte?")) return;
    try { await api("borrarRegistro", { id: registroId }); history.back(); } catch (e) { aviso(e.message, true); }
  };
}

const aBase64 = (blob) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(blob); });

// Las fotos se suben tal como están (sin sello): solo se reducen a 2560 px para que suban rápido.
async function reducirFoto(archivo) {
  let img;
  try { img = await createImageBitmap(archivo, { imageOrientation: "from-image" }); }
  catch { img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = URL.createObjectURL(archivo); }); }
  const max = 2560, k = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.9));
}

// ---------------------------------------------------------------- programación de mañana
// Por actividad: torre, actividad (y fase), avance que se espera alcanzar como % promedio de la torre y lo que se
// requiere de la empresa. El metrado se calcula solo: (meta − avance actual) × metrado de oferta.
function pestañaProgramacion(c, p, editable) {
  const acts = S.cat.actividades;
  const manana = (() => { const d = new Date(p.fecha + "T12:00:00"); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
  let items = p.programacion.map((x) => ({ ...x }));
  const fechaProg = (p.programacion[0] && p.programacion[0].fecha_programada) || manana;
  const cache = S.cachePrevio = S.cachePrevio || {};
  const opcionesAct = (sel) => `<option value="">— Actividad —</option>` + [...new Set(acts.map((a) => a.disciplina))].map((dsc) =>
    `<optgroup label="${esc(dsc)}">${acts.filter((a) => a.disciplina === dsc).map((a) =>
      `<option value="${esc(a.codigo)}" ${a.codigo === sel ? "selected" : ""}>${esc(a.nombre)}</option>`).join("")}</optgroup>`).join("");
  const tarjeta = (it, i) => {
    const a = acts.find((x) => x.codigo === it.actividad);
    const conMeta = a && a.modo !== "metrado";
    return `<div class="tarjeta prog" data-i="${i}">
      <div class="entre"><b>Actividad ${i + 1}</b>${editable ? `<button class="quitar" data-quitar="${i}" type="button" style="width:40px">×</button>` : ""}</div>
      <div class="fila">
        <div style="flex:.8"><label>Torre</label><input data-c="torre" list="ltorresP" value="${esc(it.torre || "")}" autocapitalize="characters" placeholder="T121"></div>
        <div style="flex:1.6"><label>Actividad</label><select data-c="actividad">${opcionesAct(it.actividad)}</select></div>
      </div>
      ${a && a.fases ? `<label>Fase</label><select data-c="fase"><option value="">— Fase —</option>${a.fases.map((f) => `<option value="${esc(f)}" ${f === it.fase ? "selected" : ""}>${esc(nombreFase(f))}</option>`).join("")}</select>` : ""}
      <p class="suave ref-prog" data-ref="${i}" style="margin:6px 0 0;font-size:12px"></p>
      ${conMeta ? `<div class="fila">
        <div><label>Avance esperado (% promedio de la torre)</label><input data-c="meta" type="number" inputmode="decimal" min="0" max="100" step="any" value="${esc(it.meta ?? 100)}"></div>
        ${a.modo === "patas" ? `<div><label>Metrado ${a.unidad ? `(${esc(a.unidad)})` : ""}</label><input data-c="metrado" type="number" readonly value="${esc(it.metrado ?? "")}"></div>` : ""}
      </div>` : a ? `<label>Metrado a ejecutar ${a.unidad ? `(${esc(a.unidad)})` : ""}</label><input data-c="metrado" type="number" inputmode="decimal" step="any" min="0" value="${esc(it.metrado ?? "")}">` : ""}
      <div class="reproceso" data-rep="${i}" ${conMeta && num(it.actual) >= 100 ? "" : "hidden"}>
        <p class="aviso-rep">⚠ Esta actividad ya está al 100% en esta torre. Si se vuelve a hacer (por ejemplo, se movió la torre), escribe el motivo: quedará registrado como reproceso.</p>
        <label>Motivo del reproceso (obligatorio)</label><textarea data-c="motivo" rows="2" placeholder="Ej.: el cliente pidió reubicar la torre">${esc(it.motivo || "")}</textarea>
      </div>
      <label>Requerimientos a la empresa</label><textarea data-c="requerimientos" rows="2" placeholder="Materiales, equipos, personal, transporte, permisos…">${esc(it.requerimientos || "")}</textarea>
    </div>`;
  };
  const leer = () => {
    c.querySelectorAll(".prog").forEach((el) => {
      const it = items[Number(el.dataset.i)];
      el.querySelectorAll("[data-c]").forEach((i) => (it[i.dataset.c] = i.value.trim()));
      it.torre = (it.torre || "").toUpperCase();
    });
  };
  // Avance actual de la torre y metrado de oferta, para mostrar la referencia y calcular el metrado
  const referencia = async (i) => {
    const it = items[i], a = acts.find((x) => x.codigo === it.actividad), el = c.querySelector(`[data-ref="${i}"]`);
    if (!el) return;
    if (!a || !it.torre || (a.fases && !it.fase)) { el.textContent = ""; return; }
    const clave = [it.torre, a.codigo, it.fase || ""].join("|");
    if (!cache[clave]) {
      el.textContent = "Buscando avance actual…";
      try { cache[clave] = await api("avancePrevio", { torre: it.torre, actividad: a.codigo, fase: it.fase || "" }); } catch { cache[clave] = null; }
    }
    const pv = cache[clave], el2 = c.querySelector(`[data-ref="${i}"]`);
    if (!el2) return;
    if (a.modo === "metrado") {
      el2.textContent = pv ? `Acumulado: ${r3(pv.acumulado || 0)} ${a.unidad || ""}${pv.oferta ? ` de ${r3(pv.oferta)} (oferta)` : ""}` : "";
      return;
    }
    it.actual = pv && pv.avance != null ? pv.avance : 0;
    const meta = num(c.querySelector(`.prog[data-i="${i}"] [data-c="meta"]`)?.value);
    let txt = `Avance actual: ${it.actual}%`;
    if (a.modo === "patas" && pv && pv.patas && PATAS.some((k) => pv.patas[k] != null)) txt += ` (${(pv.aplican || PATAS).map((k) => `${k} ${pv.patas[k] ?? 0}%`).join(" · ")})`;
    if (a.modo === "patas") {
      const inp = c.querySelector(`.prog[data-i="${i}"] [data-c="metrado"]`);
      if (pv && pv.oferta && meta != null) {
        it.metrado = Math.max(0, r3((meta - it.actual) / 100 * pv.oferta));
        txt += ` · Oferta ${r3(pv.oferta)} ${a.unidad || ""}`;
      } else { it.metrado = ""; txt += " · sin metrado de oferta"; }
      if (inp) inp.value = it.metrado;
    }
    if (meta != null && meta < it.actual) txt += " ⚠ la meta es menor que el avance actual";
    el2.textContent = txt;
    const rep = c.querySelector(`[data-rep="${i}"]`);
    if (rep) rep.hidden = !(it.actual >= 100);
  };
  const pintar = () => {
    c.innerHTML = `
      <div class="tarjeta">
        <label>Fecha programada</label><input type="date" id="fprog" value="${esc(fechaProg)}" ${editable ? "" : "disabled"}>
        <p class="suave" style="margin:8px 0 0">Lo que se ejecutará ese día. Quien registre el avance ese día verá esta programación, aunque sea otro supervisor.</p>
      </div>
      <datalist id="ltorresP">${S.cat.torres.map((t) => `<option value="${esc(t.codigo)}">`).join("")}</datalist>
      ${items.length ? items.map(tarjeta).join("") : `<div class="vacio">Sin actividades programadas.</div>`}
      ${editable ? `<div class="fila"><button class="btn sec" id="copiar" type="button">↻ Continuar las de hoy</button>
        <button class="btn sec" id="otra" type="button">+ Agregar</button></div>
        <button class="btn" id="guardarProg" style="margin-bottom:70px">Guardar programación</button>` : ""}`;
    items.forEach((_, i) => referencia(i));
    if (!editable) { c.querySelectorAll("input,select,textarea").forEach((e) => (e.disabled = true)); return; }
    c.querySelectorAll('[data-c="actividad"],[data-c="fase"]').forEach((sel) => (sel.onchange = () => { leer(); pintar(); }));
    c.querySelectorAll('[data-c="torre"]').forEach((inp) => (inp.onchange = () => { leer(); referencia(Number(inp.closest(".prog").dataset.i)); }));
    c.querySelectorAll('[data-c="meta"]').forEach((inp) => (inp.oninput = () => {
      if (Number(inp.value) > 100) inp.value = 100;
      leer(); referencia(Number(inp.closest(".prog").dataset.i));
    }));
    c.querySelectorAll("[data-quitar]").forEach((b) => (b.onclick = () => { leer(); items.splice(Number(b.dataset.quitar), 1); pintar(); }));
    document.getElementById("otra").onclick = () => { leer(); items.push({}); pintar(); c.querySelector(".prog:last-of-type input")?.focus(); };
    document.getElementById("copiar").onclick = () => {
      leer();
      const nuevos = p.registros.filter((r) => (r.avance_pct ?? 0) < 100 &&
        !items.some((it) => it.torre === r.torre && it.actividad === r.act_codigo && (it.fase || "") === (r.fase || ""))).map((r) => ({
          torre: r.torre, actividad: r.act_codigo, fase: r.fase || "", meta: 100,
        }));
      if (!nuevos.length) return aviso("No hay actividades de hoy pendientes de terminar.");
      items.push(...nuevos); pintar(); aviso(`${nuevos.length} actividad(es) agregadas; revisa la meta y los requerimientos.`);
    };
    document.getElementById("guardarProg").onclick = async (e) => {
      leer();
      const vacios = items.filter((it) => !it.torre || !it.actividad);
      if (vacios.length) return aviso("Cada actividad programada necesita torre y actividad.", true);
      const sinFase = items.filter((it) => (acts.find((a) => a.codigo === it.actividad) || {}).fases && !it.fase);
      if (sinFase.length) return aviso("Elige la fase del pintado.", true);
      const sinMotivo = items.find((it) => num(it.actual) >= 100 && (acts.find((a) => a.codigo === it.actividad) || {}).modo !== "metrado" && !(it.motivo || "").trim());
      if (sinMotivo) return aviso(`${sinMotivo.torre}: la actividad ya está al 100%. Escribe el motivo del reproceso.`, true);
      for (const it of items) if (!(num(it.actual) >= 100)) it.motivo = "";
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
    cargarApariencia(S.url);
  } catch { irA(vLogin, [], true); }
})();
