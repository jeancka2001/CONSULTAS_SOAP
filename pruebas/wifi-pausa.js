// Prueba manual del CONTROL PARENTAL Nivel 1 (pausar / reanudar WiFi) router por router, usando el MOTOR UNICO (wifiAcs).
// NO expone nada a clientes: es una herramienta de laboratorio para ver que modelos aceptan el Enable del SSID por TR-069.
//
// Uso (desde la carpeta CONSULTAS):
//   node pruebas/wifi-pausa.js <idRouterGenieACS>                 -> SOLO LEE y muestra el estado actual (no cambia nada)
//   node pruebas/wifi-pausa.js <idRouterGenieACS> --off           -> PAUSA el WiFi (apaga) y confirma leyendo el router
//   node pruebas/wifi-pausa.js <idRouterGenieACS> --on            -> REANUDA el WiFi (enciende) y confirma
//   node pruebas/wifi-pausa.js <idRouterGenieACS> --off --redes igd-1,igd-5   -> solo esas redes (si no, las principales)
//   node pruebas/wifi-pausa.js <idRouterGenieACS> --host http://IP:7557       -> pasa la NBI de GenieACS a mano
//
// Config (orden de prioridad): flag --host / --token  >  variables de entorno HOST_ACS / TOKEN_SMARTOLT  >
// tenant "default" de config/tenants.json (o --tenant <key>). En este server la config real vive en la base de datos,
// asi que lo normal es pasar --host. NUNCA imprime el valor del token (solo si esta presente).
//
// OJO: --off apaga el WiFi de TODA esa banda (no un dispositivo). La WAN/TR-069 del router sigue arriba con el WiFi
// apagado, asi que --on siempre llega aunque el cliente este sin WiFi. Prueba primero en un router tuyo / de laboratorio.

const fs = require("fs");
const path = require("path");
const wifiAcs = require("../soporte/wifiAcs");

function valorDeFlag(args, flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

function cargarConfig(tenantKey, hostFlag, tokenFlag) {
  let cfg = {};
  try {
    const raw = fs.readFileSync(path.join(__dirname, "..", "config", "tenants.json"), "utf8");
    const all = JSON.parse(raw);
    cfg = { ...(all.default || {}), ...(all[tenantKey] || {}) };
  } catch (_e) { /* sin archivo valido: se usan flags o variables de entorno */ }
  return {
    HOST_ACS: hostFlag || process.env.HOST_ACS || cfg.HOST_ACS,
    TOKEN_SMARTOLT: tokenFlag || process.env.TOKEN_SMARTOLT || cfg.TOKEN_SMARTOLT,
  };
}

(async () => {
  const args = process.argv.slice(2);
  const flagsConValor = new Set(["--redes", "--tenant", "--host", "--token"]);
  const id = args.find((a, i) => !a.startsWith("--") && !flagsConValor.has(args[i - 1]));
  const tenantKey = valorDeFlag(args, "--tenant") || "default";
  const redesArg = args.includes("--redes") ? String(valorDeFlag(args, "--redes") || "").split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  const quiereOff = args.includes("--off");
  const quiereOn = args.includes("--on");

  if (!id) {
    console.error("Falta el id del router de GenieACS.\nUso: node pruebas/wifi-pausa.js <id> [--off|--on] [--redes igd-1,igd-5] [--tenant <key>]");
    process.exit(1);
  }
  if (quiereOff && quiereOn) { console.error("No uses --off y --on a la vez."); process.exit(1); }

  const { HOST_ACS, TOKEN_SMARTOLT } = cargarConfig(tenantKey, valorDeFlag(args, "--host"), valorDeFlag(args, "--token"));
  if (!HOST_ACS) { console.error("No encontre HOST_ACS. Pasalo con --host http://IP:7557 (o define la variable de entorno HOST_ACS)."); process.exit(1); }
  const host = String(HOST_ACS).replace(/\/+$/, "");
  console.log(`GenieACS: ${host}  | token: ${TOKEN_SMARTOLT ? "presente" : "(sin token)"}  | tenant: ${tenantKey}`);
  console.log(`Router:   ${id}`);

  // 1) Estado actual (lee el router) -- siempre, aunque luego se cambie
  let raiz;
  try {
    raiz = await wifiAcs.leerRouter(host, TOKEN_SMARTOLT, id);
  } catch (e) {
    console.error("Error leyendo el router desde GenieACS:", e.message);
    process.exit(1);
  }
  if (!raiz) { console.error("No se encontro el router en GenieACS (revisa el id)."); process.exit(1); }
  const antes = wifiAcs.redesDelRouter(raiz);
  console.log(`\nModelo de datos: ${wifiAcs.modeloDatos(raiz)}`);
  console.log("Redes WiFi detectadas (habilitada = encendida):");
  for (const r of antes) {
    console.log(`  - ${r.id.padEnd(9)} [${r.banda}]  habilitada=${r.habilitada}  visible=${r.visible}  principal=${!!r.principal}  ssid="${r.ssid}"`);
  }

  if (!quiereOff && !quiereOn) {
    console.log("\n(Solo lectura: no se cambio nada. Para probar: agrega --off para pausar o --on para reanudar.)");
    return;
  }

  // 2) Aplicar el cambio con confirmacion (el motor vuelve a leer el router para comprobar)
  const habilitar = quiereOn; // --on => true (encender), --off => false (apagar)
  console.log(`\n>>> ${habilitar ? "REANUDANDO (encender)" : "PAUSANDO (apagar)"} el WiFi${redesArg ? ` en ${redesArg.join(", ")}` : " (redes principales de cada banda)"} ...`);
  const r = await wifiAcs.aplicarWifi(host, TOKEN_SMARTOLT, id, { habilitar, redes: redesArg }, { confirmar: true });
  console.log(`\nResultado:  estado=${r.estado}`);
  console.log(`Mensaje:    ${r.mensaje}`);
  if (Array.isArray(r.cambiadas) && r.cambiadas.length) console.log(`Redes:      ${r.cambiadas.map((c) => `${c.id}[${c.banda}] -> ${c.habilitar}`).join(", ")}`);
  // Solo los NOMBRES de parametro (rutas), nunca valores: en pausa/reanudar no hay secretos, pero por costumbre.
  console.log(`Parametros: ${(r.parametros || []).map((p) => p[0]).join(", ") || "(ninguno)"}`);
  if (r.estado === "aplicado") console.log("\nOK: este modelo ACEPTA pausar/reanudar por TR-069.");
  else if (r.estado === "error" && r.tipo === "router") console.log("\nATENCION: este modelo RECHAZO el cambio (revisa el codigo arriba). Posible 9002 = no soporta escribir Enable asi.");
  else console.log(`\n(estado '${r.estado}': quedo en cola o sin confirmar; vuelve a correr en modo lectura en un minuto para ver si cambio.)`);
})().catch((e) => { console.error("Fallo inesperado:", e && e.message ? e.message : e); process.exit(1); });
