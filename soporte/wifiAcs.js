// WiFi del router por GenieACS, escribiendo SOLO los parametros que ese modelo tiene.
// (Misma logica que el portal de soporte: chat_comnet/server/src/services/genieacs.js)
//
// Por que: antes se mandaba una lista fija (KeyPassphrase + PreSharedKey.1.PreSharedKey +
// X_TP_PreSharedKey + Device.WiFi...) y routers como el GN630V rechazan TODO el cambio con
// "9002 Internal error"; ademas solo se cambiaba la red de 2.4 GHz y la tarea quedaba trabada
// reintentandose en GenieACS.
//   TR-098: WLANConfiguration.N.KeyPassphrase / .PreSharedKey.1.KeyPassphrase / .X_TP_PreSharedKey
//   TR-181: Device.WiFi.AccessPoint.N.Security.KeyPassphrase (el AP que apunta a ese SSID)
// NUNCA PreSharedKey.1.PreSharedKey (espera 64 caracteres hexadecimales).

const { default: axios } = require("axios");

const TIMEOUT = 15000;
const v = (n) => (n && typeof n === "object" ? ("_value" in n ? n._value : null) : n ?? null);
const hijos = (o) => Object.keys(o || {}).filter((k) => !Number.isNaN(Number(k)));
const esVerdad = (x) => x === true || x === 1 || /^(true|1)$/i.test(String(x));
const tiene = (o, k) => !!o && typeof o === "object" && k in o;
const escribible = (n) => !(n && typeof n === "object" && n._writable === false);

function cliente(hostAcs, tokenAcs) {
    const base = String(hostAcs || "").replace(/\/+$/, "");
    const headers = { "Content-Type": "application/json", ...(tokenAcs ? { "X-Token": String(tokenAcs) } : {}) };
    return { base, headers };
}

function banda(texto, canal, estandar, indiceIgd) {
    const t = String(texto || "");
    if (/5\s*g|^\s*5/i.test(t)) return "5 GHz";
    if (/2[.,]4/.test(t)) return "2.4 GHz";
    if (canal > 14) return "5 GHz";
    if (canal >= 1 && canal <= 14) return "2.4 GHz";
    const e = String(estandar || "").toLowerCase();
    if (e && /a|ac|ax/.test(e) && !/[bg]/.test(e)) return "5 GHz";
    if (indiceIgd >= 5) return "5 GHz";
    return "2.4 GHz";
}

const PROYECCION = [
    "_id",
    "InternetGatewayDevice.DeviceInfo.Manufacturer",
    "InternetGatewayDevice.LANDevice.1.WLANConfiguration",
    "Device.DeviceInfo.Manufacturer",
    "Device.WiFi.SSID", "Device.WiFi.AccessPoint", "Device.WiFi.Radio",
].join(",");

// Busca el router por su _id tal cual y, si no aparece, con el id decodificado (%2D -> -) o
// codificado: CONSULTAS recibe el id de distintas formas segun de donde venga.
async function leerRouter(hostAcs, tokenAcs, id) {
    const { base, headers } = cliente(hostAcs, tokenAcs);
    const crudo = String(id || "").trim();
    let decodificado = crudo;
    try { decodificado = decodeURIComponent(crudo); } catch (_e) { /* */ }
    const formas = [...new Set([crudo, decodificado, encodeURIComponent(decodificado).replace(/%2D/gi, "%2D")])].filter(Boolean);
    for (const forma of formas) {
        const url = `${base}/devices/?query=${encodeURIComponent(JSON.stringify({ _id: forma }))}&projection=${encodeURIComponent(PROYECCION)}`;
        const { data } = await axios.get(url, { headers, timeout: TIMEOUT });
        const raiz = Array.isArray(data) ? data[0] || null : data || null;
        if (raiz && raiz._id) return raiz;
    }
    return null;
}

// "InternetGatewayDevice" (TR-098) o "Device" (TR-181). Pedirle al router algo del otro modelo da 9002.
function modeloDatos(raiz) {
    return raiz?.InternetGatewayDevice ? "InternetGatewayDevice" : raiz?.Device ? "Device" : null;
}

function redesDelRouter(raiz) {
    const redes = [];
    const wlan = raiz?.InternetGatewayDevice?.LANDevice?.["1"]?.WLANConfiguration;
    for (const k of hijos(wlan)) {
        const w = wlan[k];
        const ruta = `InternetGatewayDevice.LANDevice.1.WLANConfiguration.${k}`;
        const claves = [];
        if (tiene(w, "KeyPassphrase") && escribible(w.KeyPassphrase)) claves.push(`${ruta}.KeyPassphrase`);
        const psk = w?.PreSharedKey?.["1"];
        if (tiene(psk, "KeyPassphrase") && escribible(psk.KeyPassphrase)) claves.push(`${ruta}.PreSharedKey.1.KeyPassphrase`);
        if (tiene(w, "X_TP_PreSharedKey") && escribible(w.X_TP_PreSharedKey)) claves.push(`${ruta}.X_TP_PreSharedKey`);
        if (!claves.length) claves.push(`${ruta}.KeyPassphrase`);
        // Para los reintentos: las rutas estandar aunque GenieACS aun no las tenga leidas (solo guarda lo que el router
        // le informo; si solo conocia KeyPassphrase, un Huawei que la rechaza no tenia alternativa)
        const candidatas = [`${ruta}.PreSharedKey.1.KeyPassphrase`, `${ruta}.KeyPassphrase`];
        if (tiene(w, "X_TP_PreSharedKey")) candidatas.push(`${ruta}.X_TP_PreSharedKey`);
        const canal = Number(v(w.Channel)) || null;
        redes.push({
            id: `igd-${k}`, indice: Number(k), ssid: v(w.SSID),
            habilitada: v(w.Enable) === null ? null : esVerdad(v(w.Enable)),
            visible: v(w.SSIDAdvertisementEnabled) === null ? null : esVerdad(v(w.SSIDAdvertisementEnabled)),
            // solo para confirmar el cambio (muchos routers la devuelven vacia); NUNCA se devuelve al que llama
            clave: v(w.KeyPassphrase) || v(psk?.KeyPassphrase) || v(w.X_TP_PreSharedKey) || null,
            banda: banda(v(w.OperatingFrequencyBand) || v(w.X_HW_RFBand) || v(w.X_ZTE_COM_RFBand), canal, v(w.Standard), Number(k)),
            rutas: { ssid: `${ruta}.SSID`, visible: `${ruta}.SSIDAdvertisementEnabled`, enable: `${ruta}.Enable`, claves, candidatas },
        });
    }
    const ssids = raiz?.Device?.WiFi?.SSID;
    const aps = raiz?.Device?.WiFi?.AccessPoint || {};
    const radios = raiz?.Device?.WiFi?.Radio || {};
    for (const k of hijos(ssids)) {
        const s = ssids[k];
        const j = hijos(aps).find((n) => String(v(aps[n]?.SSIDReference) || "").replace(/\.$/, "") === `Device.WiFi.SSID.${k}`) || (aps[k] ? k : null);
        const radio = radios[String(v(s.LowerLayers) || "").replace(/\.$/, "").split(".").pop()];
        const seg = j ? aps[j]?.Security : null;
        const claves181 = j ? [`Device.WiFi.AccessPoint.${j}.Security.KeyPassphrase`] : [];
        // WPA3 (o WPA2/WPA3 mixto): la clave de WPA3 es otro parametro; si no se cambia, los equipos WPA3 siguen con la vieja
        if (j && tiene(seg, "SAEPassphrase") && escribible(seg.SAEPassphrase) && /WPA3/i.test(String(v(seg?.ModeEnabled) || ""))) claves181.push(`Device.WiFi.AccessPoint.${j}.Security.SAEPassphrase`);
        redes.push({
            id: `tr181-${k}`, indice: Number(k), ssid: v(s.SSID),
            habilitada: v(s.Enable) === null ? null : esVerdad(v(s.Enable)),
            visible: j && v(aps[j]?.SSIDAdvertisementEnabled) !== null ? esVerdad(v(aps[j].SSIDAdvertisementEnabled)) : null,
            clave: (j && v(aps[j]?.Security?.KeyPassphrase)) || null,
            banda: banda(v(radio?.OperatingFrequencyBand), Number(v(radio?.Channel)) || null, v(radio?.OperatingStandards), 0),
            rutas: { ssid: `Device.WiFi.SSID.${k}.SSID`, visible: j ? `Device.WiFi.AccessPoint.${j}.SSIDAdvertisementEnabled` : null, enable: `Device.WiFi.SSID.${k}.Enable`, claves: claves181, candidatas: claves181.slice(0, 1) },
        });
    }
    const conNombre = redes.filter((r) => r.ssid !== null && r.ssid !== undefined && r.ssid !== "");
    // Principal de cada banda: la primera encendida (la red de invitados no se toca)
    for (const b of new Set(conNombre.map((r) => r.banda))) {
        const deBanda = conNombre.filter((r) => r.banda === b).sort((a, c) => a.indice - c.indice);
        // la primera encendida; si la banda esta toda apagada (p. ej. WiFi en pausa) o desconocida, la de menor indice.
        // Asi "reanudar" vuelve a encender aunque ahora mismo esten todas en false (antes quedaba sin principal -> error).
        const p = deBanda.find((r) => r.habilitada === true) || deBanda[0];
        if (p) p.principal = true;
    }
    return conNombre;
}

// Tareas que el router YA rechazo (siguen reintentandose): se borran con su falla
async function limpiarTrabadas(hostAcs, tokenAcs, id) {
    const { base, headers } = cliente(hostAcs, tokenAcs);
    let fallas = [];
    try {
        const { data } = await axios.get(`${base}/faults/?query=${encodeURIComponent(JSON.stringify({ device: id }))}`, { headers, timeout: TIMEOUT });
        fallas = (Array.isArray(data) ? data : []).filter((f) => String(f.channel || "").startsWith("task_"));
    } catch (_e) {
        return 0;
    }
    for (const f of fallas) {
        await axios.delete(`${base}/tasks/${encodeURIComponent(String(f.channel).slice(5))}`, { headers, timeout: TIMEOUT }).catch(() => null);
        await axios.delete(`${base}/faults/${encodeURIComponent(f._id)}`, { headers, timeout: TIMEOUT }).catch(() => null);
    }
    // Tambien los cambios de WiFi que siguen EN COLA de intentos anteriores: si se dejan, el router los
    // toma despues y una clave vieja puede pisar la nueva (paso con clientes que cambiaron varias veces).
    let pendientes = [];
    try {
        const { data } = await axios.get(`${base}/tasks/?query=${encodeURIComponent(JSON.stringify({ device: id }))}`, { headers, timeout: TIMEOUT });
        const esWifi = /WLANConfiguration|\.WiFi\.|KeyPassphrase|PreSharedKey|SSIDAdvertisement|\.SSID$/i;
        pendientes = (Array.isArray(data) ? data : []).filter((t) => t.name === "setParameterValues" && (t.parameterValues || []).some((p) => esWifi.test(String((p && p[0]) || ""))));
    } catch (_e) {
        pendientes = [];
    }
    for (const t of pendientes) await axios.delete(`${base}/tasks/${encodeURIComponent(t._id)}`, { headers, timeout: TIMEOUT }).catch(() => null);
    return fallas.length + pendientes.length;
}

// El router rechazo el cambio. Si se estaba cambiando la CLAVE y el codigo es 9002/9007, el motivo tecnico
// ("Internal error") no le sirve al cliente: algunos routers (Huawei V5R022) no aceptan ciertas claves
// (p. ej. 99999999999999995123). Se explica que pruebe otra; el codigo queda al final para soporte.
const RUTA_CLAVE = /KeyPassphrase|PreSharedKey/i;
// Forma de mandar la clave que funciono por modelo (OUI-ProductClass del id del router, sin la serie). En memoria:
// se reaprende sola tras un reinicio (cuesta un reintento la primera vez por modelo).
const FORMA_POR_MODELO = new Map();
const modeloDe = (id) => String(id || "").replace(/-[^-]+$/, "");
// Deja en el log el detalle que mando el router ANTES de borrar la tarea: al borrar la tarea GenieACS borra tambien
// su falla y se pierde que parametro rechazo (SetParameterValuesFault). El detalle solo trae nombres y codigos, no valores.
function registrarFalla(deviceId, falla, parametros) {
    try {
        const rutas = (parametros || []).map((p) => (p && p[0]) || "").join(", ");
        console.log(`[aplicarWifi] ${deviceId}: el router rechazo el cambio -> ${JSON.stringify({ code: falla?.code, message: falla?.message, detail: falla?.detail })} | parametros: ${rutas}`);
    } catch (_e) { /* solo log */ }
}
function motivoRechazo(falla, parametros) {
    const codigo = falla?.detail?.faultCode || null;
    const tecnico = falla?.detail?.faultString || falla?.message || falla?.code || "falla desconocida";
    const cambioDeClave = (parametros || []).some((p) => RUTA_CLAVE.test(String((p && p[0]) || "")));
    if (cambioDeClave && /^(9002|9007)$/.test(String(codigo))) {
        return { claveRechazada: true, mensaje: `El equipo no aceptó esa contraseña. Pruebe con otra: que no repita muchas veces el mismo carácter o que combine letras y números (código ${codigo})` };
    }
    return { claveRechazada: false, mensaje: `El router rechazó el cambio: ${tecnico}${codigo ? ` (código ${codigo})` : ""}` };
}

// La llamada que crea la tarea no contestó a tiempo: busca la tarea de ESTE cambio (mismos parámetros, creada desde
// "inicio") en la cola de GenieACS y las fallas recientes del router.
//  - tarea en cola        -> "pendiente" (se aplica cuando el router se conecte)
//  - falla del router     -> "error" con el motivo (y se borra la tarea para que no se reintente)
//  - ni tarea ni falla    -> GenieACS ya la ejecutó, o no se pudo confirmar: "pendiente" sin tarea (no se promete que se aplicó)
async function enQueQuedo(base, headers, deviceId, parametros, inicio, limpiadas) {
    const rutas = parametros.map((p) => p[0]).sort().join("|");
    let tareas = null;
    let fallas = [];
    try {
        const { data } = await axios.get(`${base}/tasks/?query=${encodeURIComponent(JSON.stringify({ device: deviceId }))}`, { headers, timeout: TIMEOUT });
        tareas = Array.isArray(data) ? data : [];
    } catch (_e) { /* GenieACS sigue sin contestar */ }
    try {
        const { data } = await axios.get(`${base}/faults/?query=${encodeURIComponent(JSON.stringify({ device: deviceId }))}`, { headers, timeout: TIMEOUT });
        fallas = Array.isArray(data) ? data : [];
    } catch (_e) { /* sin detalle */ }
    const reciente = (t) => !t || new Date(t).getTime() >= inicio - 5000;
    const mia = (tareas || []).find((t) => t.name === "setParameterValues" && reciente(t.timestamp)
        && (t.parameterValues || []).map((p) => p[0]).sort().join("|") === rutas);
    const falla = fallas.find((f) => (mia ? String(f.channel || "").includes(mia._id) : String(f.channel || "").startsWith("task_")) && reciente(f.timestamp));
    if (falla) {
        registrarFalla(deviceId, falla, parametros);
        if (mia) await axios.delete(`${base}/tasks/${mia._id}`, { headers, timeout: TIMEOUT }).catch(() => null);
        return { estado: "error", tipo: "router", ...motivoRechazo(falla, parametros), parametros, limpiadas };
    }
    const motivoAcs = mia ? "GenieACS no respondió a tiempo; la tarea quedó en cola"
        : tareas === null ? "GenieACS no respondió a tiempo y no se pudo revisar la cola"
            : "GenieACS no respondió a tiempo; la tarea ya no está en cola (ejecutada)";
    console.log(`[aplicarWifi] ${deviceId}: ${motivoAcs}${mia ? ` (${mia._id})` : ""}`);
    return { estado: "pendiente", mensaje: "El router no respondió en este momento: el cambio quedó en cola y se aplicará cuando se conecte", motivoAcs, tarea: mia ? mia._id : null, parametros, limpiadas };
}

// Nombre de la red de 5 GHz cuando solo se pide un nombre: el mismo con "_5G" al final (si ya lo trae, no se repite).
// El SSID admite hasta 32 caracteres: se recorta el nombre para que el "_5G" siempre quepa.
function nombre5G(ssid) {
    const s = String(ssid || "").trim();
    if (!s) return "";
    if (/[_\-\s]?5\s*G$/i.test(s)) return s.slice(0, 32);
    return `${s.slice(0, 29)}_5G`;
}

// MOTOR UNICO de cambios de WiFi (15-dic-2026): lo usan el bot (/cambiar_contra, /wifi/ssid, /wifi/ssid/visibility) y
// /wifi/aplicar (app y portal admin por chat_comnet; portal cliente y app vieja por flasapi).
// Aplica nombre / clave / visibilidad / encendido en las redes PRINCIPALES de cada banda (2.4 y 5 GHz) o en las que se
// elijan (redes: ["igd-1", "igd-5", "tr181-1"...]). La CLAVE va igual a las dos redes; el NOMBRE de la de 5 GHz lleva
// "_5G" al final salvo que se mande ssid5.
//   habilitar: true/false escribe el Enable del SSID = pausar/reanudar el WiFi (control parental, Nivel 1). OJO: apaga
//   la red COMPLETA de esa banda, no un dispositivo; para reanudar EXACTO lo mismo que se pauso, el que llama deberia
//   guardar los ids de "cambiadas" y pasarlos en redes (si no, se reanuda la principal de cada banda). La WAN/TR-069 del
//   router sigue arriba con el WiFi apagado, asi que el "reanudar" siempre llega aunque el cliente este sin WiFi.
// Devuelve { estado: "aplicado" | "pendiente" | "sin_confirmar" | "error", tipo (en error: validacion | no_encontrado |
//   acs | router), mensaje, claveRechazada, parametros (¡traen la clave! no devolverlos tal cual), cambiadas, ... }
// opciones.refrescoEnFondo: no espera el refreshObject (el cambio ya lo aplicó el router; solo actualiza lo que GenieACS
// muestra). Lo usa el bot: la plataforma corta la llamada a los 30 s y el cliente veía un mensaje raro aunque la clave cambió.
// opciones.confirmar: espera el refresco y vuelve a leer el router para comprobar el cambio (app y portal).
async function aplicarWifi(hostAcs, tokenAcs, id, { ssid, ssid5, clave, visible, habilitar, redes: elegidas } = {}, opciones = {}) {
    const { base, headers } = cliente(hostAcs, tokenAcs);
    // Validacion antes de tocar el router (WPA: 8-63 caracteres imprimibles; SSID: hasta 32). Se permiten claves solo de numeros.
    const imprimible = /^[\x20-\x7E]+$/;
    const invalido = (mensaje) => ({ estado: "error", tipo: "validacion", mensaje, parametros: [] });
    const s = ssid === undefined || ssid === null ? "" : String(ssid).trim();
    const s5 = ssid5 === undefined || ssid5 === null ? "" : String(ssid5).trim();
    const c = clave === undefined || clave === null ? "" : String(clave);
    const vis = visible === undefined || visible === null || visible === "" ? undefined
        : visible === true || /^(true|1|si|sí)$/i.test(String(visible));
    // habilitar: true = encender/reanudar, false = apagar/pausar. undefined = no se toca el encendido.
    const hab = habilitar === undefined || habilitar === null || habilitar === "" ? undefined
        : habilitar === true || /^(true|1|si|sí)$/i.test(String(habilitar));
    for (const [nombre, valor] of [["nombre", s], ["nombre de 5 GHz", s5]]) {
        if (valor && (valor.length > 32 || !imprimible.test(valor))) return invalido(`El ${nombre} de la red debe tener hasta 32 caracteres, sin tildes ni ñ`);
    }
    if (c) {
        if (c.length < 8 || c.length > 63) return invalido("La contraseña del WiFi debe tener entre 8 y 63 caracteres");
        if (!imprimible.test(c)) return invalido("La contraseña del WiFi no puede tener tildes, ñ ni emojis (solo letras, números y símbolos del teclado)");
        if (c !== c.trim()) return invalido("La contraseña no puede empezar ni terminar con espacios");
    }
    if (!s && !s5 && !c && vis === undefined && hab === undefined) return invalido("No hay cambios para aplicar");

    let raiz;
    try {
        raiz = await leerRouter(hostAcs, tokenAcs, id);
    } catch (e) {
        console.log(`[aplicarWifi] ${id}: GenieACS no respondió al leer el router -> ${e.code || ""} ${e.message}`);
        return { estado: "error", tipo: "acs", mensaje: "No pudimos comunicarnos con su router en este momento. Intente de nuevo en unos minutos.", parametros: [] };
    }
    if (!raiz) return { estado: "error", tipo: "no_encontrado", mensaje: "El router no está registrado en GenieACS", parametros: [] };
    const todas = redesDelRouter(raiz);
    const conEleccion = Array.isArray(elegidas) && elegidas.length > 0;
    const objetivo = conEleccion ? todas.filter((r) => elegidas.includes(r.id)) : todas.filter((r) => r.principal);
    if (!objetivo.length) return conEleccion ? invalido("Elige al menos una red del router") : { estado: "error", tipo: "router", mensaje: "El router no informó redes WiFi", parametros: [] };

    const nombreDe = (r) => (r.banda === "5 GHz" ? s5 || nombre5G(s) : s);
    // Que rutas de CLAVE se mandan por red. Primero todas las que el router tiene (asi cambia en la mayoria de modelos).
    // Si el router rechaza la orden (9002/9007) se reintenta con UNA sola ruta por red: el Huawei HG8145X6 (V5R022)
    // rechaza WLANConfiguration.N.KeyPassphrase con "Internal error" y acepta PreSharedKey.1.KeyPassphrase; como la
    // orden es atomica, rechazaba TODO el cambio aunque la clave fuera buena (probado a mano el 15-dic-2026).
    const unaRuta = (patron) => (r) => { const x = [...r.rutas.claves, ...(r.rutas.candidatas || [])].filter((k) => patron.test(k)); return x.length ? [x[0]] : r.rutas.claves.slice(0, 1); };
    const armar = (rutasClave) => {
        const ps = [];
        for (const r of objetivo) {
            const n = nombreDe(r);
            if (n) ps.push([r.rutas.ssid, n, "xsd:string"]);
            if (c) for (const ruta of rutasClave(r)) ps.push([ruta, c, "xsd:string"]);
            if (vis !== undefined && r.rutas.visible) ps.push([r.rutas.visible, String(vis), "xsd:boolean"]);
            if (hab !== undefined && r.rutas.enable) ps.push([r.rutas.enable, String(hab), "xsd:boolean"]);
        }
        return ps;
    };
    // Formas de mandar la clave, en orden. Si para este MODELO ya se aprendio cual funciona, va primero: asi un
    // cambio que queda EN COLA (router que no contesta en el momento) tambien sale con la forma correcta.
    const formas = [(r) => r.rutas.claves, unaRuta(/PreSharedKey\.1\.KeyPassphrase$/), unaRuta(/WLANConfiguration\.\d+\.KeyPassphrase$/), unaRuta(/X_TP_PreSharedKey$/)];
    const modelo = modeloDe(raiz._id);
    const sabida = c ? FORMA_POR_MODELO.get(modelo) : undefined;
    const orden = sabida ? [sabida, ...formas.keys()].filter((x, i, a) => a.indexOf(x) === i) : [...formas.keys()];
    const intentos = [];
    for (const f of orden) {
        const ps = armar(formas[f]);
        const firma = ps.map((x) => x[0]).join("|");
        if (!intentos.some((o) => o.firma === firma)) intentos.push({ ps, firma, forma: f });
        if (!c) break; // sin clave no hay nada que variar
    }
    let parametros = intentos[0].ps;
    if (!parametros.length) return { estado: "error", tipo: "router", mensaje: "El router no tiene los parámetros necesarios para ese cambio", parametros };
    // Lo que se le pidio a cada red (sin la clave), para mostrarlo
    const cambiadas = objetivo.map((r) => ({ id: r.id, banda: r.banda, ssid: nombreDe(r) || r.ssid, clave: !!c && r.rutas.claves.length > 0, visible: vis, habilitar: hab }));

    const limpiadas = await limpiarTrabadas(hostAcs, tokenAcs, raiz._id);
    let resp;
    for (let k = 0; k < intentos.length; k++) {
        parametros = intentos[k].ps;
        if (k > 0) console.log(`[aplicarWifi] ${raiz._id}: reintento ${k} con una sola ruta de clave por red -> ${parametros.map((x) => x[0]).join(", ")}`);
        const inicio = Date.now();
        try {
            resp = await axios.post(`${base}/devices/${encodeURIComponent(raiz._id)}/tasks?timeout=12000&connection_request`,
                { name: "setParameterValues", parameterValues: parametros },
                { headers, timeout: 20000, validateStatus: (st) => st === 200 || st === 202 });
        } catch (e) {
            if (e.response) throw e;
            // GenieACS no contestó en 20 s (se quedó esperando al router). Pero guarda la tarea ANTES de llamar al router:
            // el cambio puede estar en cola (o ya aplicado). Se pregunta en qué quedó en vez de decir "no se pudo".
            console.log(`[aplicarWifi] ${raiz._id}: GenieACS no respondió en ${Date.now() - inicio} ms -> ${e.code || ""} ${e.message}`);
            return { ...(await enQueQuedo(base, headers, raiz._id, parametros, inicio, limpiadas)), router: raiz._id, cambiadas };
        }
        if (resp.status !== 202) { // 200 = el router lo aplico: se recuerda la forma que funciono para este modelo
            if (c && intentos[k].forma !== 0) FORMA_POR_MODELO.set(modelo, intentos[k].forma);
            else if (c && k === 0 && intentos[k].forma === 0) FORMA_POR_MODELO.delete(modelo);
            break;
        }
        const tarea = resp.data?._id || null;
        let falla = null;
        try {
            const { data } = await axios.get(`${base}/faults/?query=${encodeURIComponent(JSON.stringify({ device: raiz._id }))}`, { headers, timeout: TIMEOUT });
            falla = (Array.isArray(data) ? data : []).find((f) => (tarea ? String(f.channel || "").includes(tarea) : true) && (!f.timestamp || new Date(f.timestamp).getTime() >= inicio - 5000));
        } catch (_e) { /* sin detalle */ }
        if (falla) {
            registrarFalla(raiz._id, falla, parametros);
            if (tarea) await axios.delete(`${base}/tasks/${tarea}`, { headers, timeout: TIMEOUT }).catch(() => null);
            const motivo = motivoRechazo(falla, parametros);
            // probar con otra ruta de clave ante cualquier falla del router (9002/9007, y 9003/9005/9008 = ese modelo no
            // acepta alguno de los parametros); con la ultima forma se informa el motivo
            if (c && /^9\d{3}$/.test(String(falla?.detail?.faultCode || "")) && k < intentos.length - 1) continue;
            return { estado: "error", tipo: "router", ...motivo, parametros, respuesta: resp.data, limpiadas, router: raiz._id, cambiadas };
        }
        // GenieACS explica en el texto del 202 por qué no se aplicó en el momento (ej. "Connection request error: ..."
        // = no pudo contactar al router; "Task queued but not processed" = el router no terminó la sesión a tiempo).
        const motivoAcs = resp.statusText || "";
        console.log(`[aplicarWifi] ${raiz._id}: 202 de GenieACS (${Date.now() - inicio} ms) -> ${motivoAcs || "sin detalle"}`);
        return { estado: "pendiente", mensaje: "El router no respondió en este momento: el cambio quedó en cola y se aplicará cuando se conecte", motivoAcs, tarea, parametros, respuesta: resp.data, limpiadas, router: raiz._id, cambiadas };
    }

    // Aplicado: se pide al router que reporte sus redes (solo del modelo que tiene)
    const objeto = modeloDatos(raiz) === "Device" ? "Device.WiFi" : "InternetGatewayDevice.LANDevice.1.WLANConfiguration";
    const refresco = axios.post(`${base}/devices/${encodeURIComponent(raiz._id)}/tasks?timeout=8000&connection_request`, { name: "refreshObject", objectName: objeto }, { headers, timeout: 15000, validateStatus: () => true }).catch(() => null);
    const extra = limpiadas ? ` Se quitaron ${limpiadas} tarea(s) anteriores (rechazadas o todavía en cola) para que no pisen este cambio.` : "";
    if (!opciones.confirmar) {
        if (!opciones.refrescoEnFondo) await refresco;
        return { estado: "aplicado", mensaje: "El router aplicó el cambio", parametros, respuesta: resp.data, limpiadas, router: raiz._id, cambiadas };
    }

    // Confirmacion real: se lee de nuevo el router. El nombre siempre se puede comparar; la clave solo si el router la
    // informa (muchos la devuelven vacia por seguridad).
    await refresco;
    const despues = await leerRouter(hostAcs, tokenAcs, raiz._id).catch(() => null);
    const ahora = despues ? redesDelRouter(despues) : [];
    const noCoincide = [];
    for (const r of objetivo) {
        const d = ahora.find((x) => x.id === r.id);
        if (!d) continue;
        const n = nombreDe(r);
        if (n && d.ssid !== n) noCoincide.push(`${r.banda}: el nombre sigue siendo "${d.ssid}"`);
        if (c && d.clave && d.clave !== c) noCoincide.push(`${r.banda}: la contraseña no cambió`);
        if (vis !== undefined && d.visible !== null && d.visible !== vis) noCoincide.push(`${r.banda}: la visibilidad no cambió`);
        if (hab !== undefined && d.habilitada !== null && d.habilitada !== hab) noCoincide.push(`${r.banda}: el WiFi ${hab ? "no se encendió" : "no se apagó"}`);
    }
    if (noCoincide.length) {
        return { estado: "sin_confirmar", mensaje: `GenieACS dice que el router aceptó la orden, pero al leerlo de nuevo: ${noCoincide.join("; ")}. Algunos modelos aplican el cambio recién al reiniciarse o necesitan otro parámetro.${extra}`, parametros, limpiadas, router: raiz._id, cambiadas };
    }
    const confirmado = despues && (s || s5 || vis !== undefined || hab !== undefined) ? " Se leyó el router de nuevo y quedó igual a lo pedido." : "";
    const sinLeerClave = c && objetivo.every((r) => !ahora.find((x) => x.id === r.id)?.clave) ? " (Este router no informa la contraseña, por eso no se puede leer para confirmarla: pruébala desde un celular.)" : "";
    return { estado: "aplicado", mensaje: `El router aplicó el cambio.${confirmado}${sinLeerClave}${extra}`, parametros, respuesta: resp.data, limpiadas, router: raiz._id, cambiadas };
}

// Refresca la lista de equipos conectados pidiendo SOLO el modelo de datos del router
async function refrescarHosts(hostAcs, tokenAcs, id) {
    const { base, headers } = cliente(hostAcs, tokenAcs);
    let raiz = null;
    try {
        raiz = await leerRouter(hostAcs, tokenAcs, id);
    } catch (_e) { /* si no se sabe, se piden los dos como antes */ }
    const modelo = modeloDatos(raiz);
    // Con el _id real de GenieACS va codificado; si no se encontro, igual que antes (id tal cual)
    const ruta = raiz?._id ? encodeURIComponent(raiz._id) : id;
    const objetos = [
        "Device.Hosts.HostNumberOfEntries", "Device.Hosts.Host",
        "InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries", "InternetGatewayDevice.LANDevice.1.Hosts.Host",
    ].filter((o) => !modelo || o.startsWith(modelo + "."));
    const respuestas = [];
    for (const objectName of objetos) {
        const r = await axios.post(`${base}/devices/${ruta}/tasks?connection_request`, { name: "refreshObject", objectName }, { headers, timeout: TIMEOUT, validateStatus: () => true }).catch((e) => ({ data: e.message }));
        respuestas.push({ objectName, respuesta: r?.data });
    }
    return respuestas;
}

// =====================================================================================
// Router de UN servicio (para clientes con varios servicios)
// ID_EXTERNO_ONU es un dato que no siempre esta cargado en el servicio que el cliente elige (y
// antes se tomaba el primero que apareciera en CUALQUIER servicio del cliente -> se podia cambiar
// el WiFi del otro servicio). Con el N.º de servicio se busca el router de ESE servicio:
//   1) id de GenieACS guardado en los personalizados del servicio
//   2) id externo de la ONU en SmartOLT (si es un id de GenieACS)
//   3) la SERIE de la ONU del servicio (SmartOLT) buscada en GenieACS  <- siempre esta y es unica
//   4) ID_EXTERNO_ONU del cliente / "info" enviado, SOLO si el cliente tiene un unico servicio
// =====================================================================================

function parseSmartOlt(serializado) {
    if (!serializado || typeof serializado !== "string") return {};
    const out = {};
    const re = /s:\d+:"([^"]+)";s:\d+:"([^"]*)"/g;
    let m;
    while ((m = re.exec(serializado)) !== null) out[m[1]] = m[2];
    return out;
}

// Mismo criterio que consultas.js (isLongCandidate): un id de GenieACS es largo y con guiones
function pareceIdAcs(valor) {
    const s = String(valor || "").trim();
    if (!s) return false;
    if (s.includes("%252D") || s.includes("%2D")) return true;
    return ((s.match(/-/g) || []).length >= 2 && s.length > 12) || (/[A-Za-z0-9].*-.*/.test(s) && s.length > 12);
}

// SmartOLT/MikroWisp: HWTC48797F92  ->  GenieACS: 4857544348797F92 (y al reves)
function variantesSerie(serial) {
    const sn = String(serial || "").trim().replace(/[\s-]/g, "");
    if (!sn) return [];
    const formas = new Set([sn, sn.toUpperCase()]);
    const fab = /^([A-Za-z]{4})([0-9A-Fa-f]{8})$/.exec(sn);
    if (fab) formas.add([...fab[1].toUpperCase()].map((c) => c.charCodeAt(0).toString(16).toUpperCase()).join("") + fab[2].toUpperCase());
    const hex = /^([0-9A-Fa-f]{8})([0-9A-Fa-f]{8})$/.exec(sn);
    if (hex) {
        const letras = hex[1].match(/../g).map((h) => String.fromCharCode(parseInt(h, 16))).join("");
        if (/^[A-Z]{4}$/.test(letras)) formas.add(letras + hex[2].toUpperCase());
    }
    return [...formas];
}

async function buscarPorSerie(hostAcs, tokenAcs, serial) {
    const formas = variantesSerie(serial);
    if (!formas.length) return null;
    const { base, headers } = cliente(hostAcs, tokenAcs);
    const q = encodeURIComponent(JSON.stringify({ $or: formas.map((f) => ({ "_deviceId._SerialNumber": f })) }));
    try {
        const { data } = await axios.get(`${base}/devices/?query=${q}&projection=_id,_lastInform`, { headers, timeout: TIMEOUT });
        if (!Array.isArray(data) || !data.length) return null;
        data.sort((a, b) => String(b._lastInform || "").localeCompare(String(a._lastInform || ""))); // el que reporto ultimo
        return data[0]._id || null;
    } catch (_e) {
        return null;
    }
}

// Devuelve { id, origen, servicio } o { error }
async function resolverRouterServicio(ENV, { idservicio, idcliente, cedula, info }) {
    const hostAcs = ENV?.HOST_ACS;
    const tokenAcs = ENV?.TOKEN_SMARTOLT;
    if (!hostAcs) return { error: "HOST_ACS no configurado" };
    if (!idcliente && !cedula) return { error: "Para buscar por servicio se necesita idcliente o cedula" };

    let data;
    try {
        ({ data } = await axios.post(`${ENV.HOST_CONSULTA}GetClientsDetails`, { token: ENV.TOKEN, ...(idcliente ? { idcliente: String(idcliente) } : { cedula: String(cedula) }) }, { timeout: TIMEOUT }));
    } catch (e) {
        data = e?.response?.data;
    }
    if (!data || data.estado !== "exito" || !Array.isArray(data.datos) || !data.datos.length) return { error: "No se encontró el cliente" };
    const cli = data.datos[0];
    const servicios = Array.isArray(cli.servicios) ? cli.servicios : [];
    const servicio = servicios.find((s) => String(s.id) === String(idservicio).trim());
    if (!servicio) return { error: `El servicio #${idservicio} no pertenece a ese cliente` };

    const smart = parseSmartOlt(servicio.smartolt);
    const candidatos = [];
    try {
        const pers = typeof servicio.personalizados === "string" ? JSON.parse(servicio.personalizados || "{}") : servicio.personalizados || {};
        for (const valor of Object.values(pers || {})) {
            if (valor && String(valor).trim() !== String(cli.nombre || "").trim() && pareceIdAcs(valor)) candidatos.push(["personalizados", String(valor).trim()]);
        }
    } catch (_e) { /* personalizados no es JSON */ }
    if (pareceIdAcs(smart.onu_external_id)) candidatos.push(["smartolt", smart.onu_external_id]);

    for (const [origen, id] of candidatos) {
        const raiz = await leerRouter(hostAcs, tokenAcs, id).catch(() => null);
        if (raiz?._id) return { id: raiz._id, origen, servicio };
    }
    if (smart.sn) {
        const id = await buscarPorSerie(hostAcs, tokenAcs, smart.sn);
        if (id) return { id, origen: "serie", servicio };
    }
    if (servicios.length === 1) {
        for (const id of [cli.ID_EXTERNO_ONU, info].filter(Boolean)) {
            const raiz = await leerRouter(hostAcs, tokenAcs, id).catch(() => null);
            if (raiz?._id) return { id: raiz._id, origen: "cliente", servicio };
        }
    }
    return { error: `No se encontró el router del servicio #${idservicio} en GenieACS (ni por su id ni por la serie ${smart.sn || "de la ONU"}). Puede estar apagado o sin TR-069.` };
}

module.exports = { aplicarWifi, refrescarHosts, limpiarTrabadas, redesDelRouter, modeloDatos, leerRouter, resolverRouterServicio, variantesSerie, buscarPorSerie };
