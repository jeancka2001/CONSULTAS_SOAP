const { default: axios } = require("axios");
const { Console } = require("console");
const { CONNREFUSED } = require("dns");
const https = require("https");
const wifiAcs = require("./wifiAcs");

const agent = new https.Agent({ rejectUnauthorized: false }); // ⚠️ Solo para entornos de prueba

// 🔧 Helper para logging
function logRequest(name, url, start, status, error = null) {
  console.log("\n");
  const elapsed = (Date.now() - start) / 1000;
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`📡 ${name}`);
  console.log(`🌐 URL: ${url}`);
  console.log(`⏱️  Tiempo: ${elapsed.toFixed(2)}s`);
  if (status) console.log(`✅ HTTP ${status}`);
  if (error) console.error(`❌ Error: ${error}`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
}

/**
 * Consulta Mikrowisp → GetRouters
 */
async function GetRouters(id, config) {
  ENV = config;
  console.log("Configuración recibida en GetRouters:", { HOST_CONSULTA: ENV?.HOST_CONSULTA, TOKEN: ENV?.TOKEN ? "(configurado)" : null });
  const name = "GetRouters (Mikrowisp)";
  const url = `${ENV.HOST_CONSULTA}GetRouters`;
  console.log("URL construida para GetRouters:", url);
  // const url = `${process.env.HOST_CONSULTA}GetRouters`;
  const start = Date.now();

  try {
    // const payload = { token: process.env.TOKEN, id };
    const payload = { token: ENV.TOKEN, id };
    const { data, status } = await axios.post(url, payload);
    
    logRequest(name, url, start, status);
    return data;
  } catch (error) {
    logRequest(name, url, start, error.response?.status, error.message);
    return { status: false, error: error.response?.data || error.message };
  }
}

/**
 * Obtiene detalles de una ONU (SmartOLT)
 */
async function get_onu_details(onu_external_id, config) {
  ENV = config
  const name = "get_onu_details (SmartOLT)";
  const url = `${ENV.HOST_SMARTOLT}get_onu_details/${onu_external_id}`;
  console.log("URL construida para get_onu_details:", url);
  const start = Date.now();

  try {
    const { data, status } = await axios.get(url, {
      // headers: { "X-Token": process.env.TOKEN_SMARTOLT },
      headers: { "X-Token": ENV.TOKEN_SMARTOLT },
      httpsAgent: agent,
      proxy: false,
    });
    
    logRequest(name, url, start, status);
    return data;
  } catch (error) {
    logRequest(name, url, start, error.response?.status, error.message);
    return { status: false, error: error.response?.data || error.message };
  }
}

/**
 * Obtiene los puertos PON de una OLT (SmartOLT System)
 */
async function get_olt_pon_ports_details(olt_id, config) {
  const ENV = config;
  const name = "get_olt_pon_ports_details (SmartOLT System)";
  const url = `${ENV.HOST_SMARTOLT_SYSTEM}get_olt_pon_ports_details/${olt_id}`;
  const start = Date.now();

  try {
    const { data, status } = await axios.get(url, {
      // headers: { "X-Token": process.env.TOKEN_SMARTOLT },
      headers: { "X-Token": ENV.TOKEN_SMARTOLT },
      httpsAgent: agent,
      proxy: false,
    });
    
    logRequest(name, url, start, status);
    return data;
  } catch (error) {
    logRequest(name, url, start, error.response?.status, error.message);
    return { status: false, error: error.response?.data || error.message };
  }
}

/**
 * Obtiene el estado de una ONU (SmartOLT)
 */
async function get_onu_status(onu_external_id, config) {
  const ENV = config;
  const name = "get_onu_status (SmartOLT)";
  const url = `${ENV.HOST_SMARTOLT}get_onu_status/${onu_external_id}`;
  const start = Date.now();

  try {
    const { data, status } = await axios.get(url, {
      // headers: { "X-Token": process.env.TOKEN_SMARTOLT },
      headers: { "X-Token": ENV.TOKEN_SMARTOLT },
      httpsAgent: agent,
      proxy: false,
    });
    console.log("Respuesta de get_onu_status:", data);
    logRequest(name, url, start, status);
    return data;
  } catch (error) {
    logRequest(name, url, start, error.response?.status, error.message);
    return { status: false, error: error.response?.data || error.message };
  }
}

/**
 * Obtiene la potencia de señal de una ONU (SmartOLT)
 */
async function get_onu_signal(onu_external_id, config) {
  const ENV = config;
  const name = "get_onu_signal (SmartOLT)";
  const url = `${ENV.HOST_SMARTOLT}get_onu_signal/${onu_external_id}`;
  const start = Date.now();

  try {
    const { data, status } = await axios.get(url, {
      // headers: { "X-Token": process.env.TOKEN_SMARTOLT },
      headers: { "X-Token": ENV.TOKEN_SMARTOLT },
      httpsAgent: agent,
      proxy: false,
    });
    logRequest(name, url, start, status);
    return data;
  } catch (error) {
    logRequest(name, url, start, error.response?.status, error.message);
    return { status: false, error: error.response?.data || error.message };
  }
}

const resincronizacion = async (idcliente, cfg) => {
  const ENV = cfg;
  const name = "resincronizacion (SmartOLT)";
  const baseUrl = String(ENV?.HOST_SMARTOLT || "").replace(/\/+$/, "");
  const url = `${baseUrl}/resync_config/${idcliente}`;
  const start = Date.now();

  const token = String(ENV?.TOKEN_SMARTOLT || "").trim();
  if (!token) {
    return { estado: "001", mensaje: "Token para Resincronizacion no configurado" };
  }
console.log("Llamando a URL de resincronizacion:", url);
  try {
    const { data, status } = await axios.post(url, {}, {
      headers: { "X-Token": token },
      httpsAgent: agent,
      proxy: false,
      timeout: 120000, // antes sin limite; /resincronizacion responde a los 20 s y esto sigue en segundo plano
    });
    logRequest(name, url, start, status);
    console.log("Respuesta de resincronizacion:", data);
    return data;
  } catch (error) {
    logRequest(name, url, start, error.response?.status, error.message);
    return error?.response?.data || { estado: "001", mensaje: error?.message || "Error de conexión" };
  }
};

// Lista tickets por usuario/cliente
const listarTicketsusuario = async (params, cfg) => {
  const ENV = (cfg);
  try {
    const url = ENV?.HOST_CONSULTA + "/ListTicket";
    const token =
      ENV?.TOKEN

    const payload = {
      ...params,
      token: token || params?.token,
    };

    if (!payload?.token) {
      return { estado: "001", mensaje: "Token para ListTicket no configurado" };
    }

    const { data } = await axios.post(url, payload, { timeout: 15000 });
    
    return data;
  } catch (error) {
    return error?.response?.data || { success: false, mensaje: "Error de conexión" };
  }
};

// Crea un ticket directamente en el backend
const Newtickte = async (parms, cfg) => {
  const ENV = (cfg);

  console.log("Parámetros recibidos en Newtickte:", parms);
  console.log("URL base para Newtickte:", ENV?.HOST_CONSULTA);
  console.log("Token para Newtickte:", ENV?.TOKEN ? `(${String(ENV.TOKEN).length} caracteres)` : null);
  try {
    const url = ENV?.HOST_CONSULTA + "NewTicket";
    const token = ENV?.TOKEN;

    const payload = {
      ...parms,
      token: token || parms?.token,
    };
    console.log("Payload construido para Newtickte:", { ...payload, token: payload.token ? "(oculto)" : null });
    if (!payload?.token) {
      return { estado: "001", mensaje: "Token para NewTicket no configurado" };
    }

    const { data } = await axios.post(url, payload, { timeout: 15000 });
    console.log("Crear ticket respuesta:", data);
    return data; // { estado: "exito", idticket, mensaje }
  } catch (error) {
    return (
      error?.response?.data || {
        estado: "001",
        mensaje: error?.message || "Error de conexión",
      }
    );
  }
};

// Crea ticket, previa verificación de abiertos
const CrearTicketConCheck = async (ticketData, cfg) => {
  const ENV = (cfg);
  try {
    // 1) Verificar tickets abiertos
    const idcliente = ticketData?.idcliente;
    if (!idcliente) {
      return { estado: "001", mensaje: "idcliente es requerido" };
    }

    const listado = await listarTicketsusuario({ idcliente }, ENV);
    const abiertosCount =
      (listado?.data?.abiertos ?? listado?.abiertos ?? (
        Array.isArray(listado?.data?.tickets)
          ? listado.data.tickets.filter((t) => t?.estado === "abierto").length
          : 0
      ));
    console.log(`Tickets abiertos para cliente ${idcliente}:`, abiertosCount);
    if (abiertosCount >= 1) {
      return {
        estado: "001",
        mensaje: "Ya existe un ticket abierto. Por favor, revise sus tickets.",
        abiertos: abiertosCount,
      };
    } else {
      // 2) Crear ticket usando configuración externa (URL + token)
      return await Newtickte(ticketData, ENV);
    }


  } catch (error) {
    if (error.response) {
      return {
        estado: "001",
        error: error.response.data || error.message,
        status: error.response.status,
      };
    }
    if (error.request) {
      return { estado: "001", error: "No se pudo conectar con el servidor externo" };
    }
    return { estado: "001", error: error.message || "Error interno" };
  }
};

// Obtiene dispositivos conectados (lista detallada por host) para un equipo
const DispositivosConectados = async ({ info }, cfg) => {
  const ENV = cfg;
console.log("id_external onu: ", info);
  const infoRaw = String(info).trim();
  let infoNormalizado = infoRaw;
  try {
    infoNormalizado = decodeURIComponent(infoRaw);
  } catch (_e) {
    infoNormalizado = infoRaw;
  }
  try {
    if (!info) {
      return { estado: "001", cantidad: 0, dispositivos: [], mensaje: "info es requerido" };
    }

    const hostACS = ENV?.HOST_ACS;
    const tokenAcs = ENV?.TOKEN_SMARTOLT;
    if (!hostACS) {
      return { estado: "001", cantidad: 0, dispositivos: [], mensaje: "HOST_ACS no configurado" };
    }
    if (!tokenAcs) {
      return { estado: "001", cantidad: 0, dispositivos: [], mensaje: "TOKEN_SMARTOLT no configurado" };
    }

    const commonHeaders = {
      "Content-Type": "application/json",
      "X-Token": String(tokenAcs),
    };

    // Servicio para actualizar los dispositivos conectados (no bloqueante si falla)
    try {
      const refrescos = await wifiAcs.refrescarHosts(hostACS, tokenAcs, infoNormalizado);
      console.log("Respuesta de refresco de dispositivos conectados:", refrescos);
    } catch (refreshErr) {
      console.warn("Advertencia: fallo al solicitar refresh de hosts (continuando):", refreshErr?.message || refreshErr);
    }

    // Evita doble encoding del _id (ej: %252D -> %25252D) al codificar el query completo.
    const query = JSON.stringify({ _id: infoNormalizado });
    const projection = [
      "Device.Hosts.Host",
      "Device.Hosts.HostNumberOfEntries",
      "InternetGatewayDevice.LANDevice.1.Hosts.Host",
      "InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries",
    ].join(",");
    const url = `${hostACS}/devices/?query=${encodeURIComponent(query)}&projection=${encodeURIComponent(projection)}`;

    console.log("Llamando a URL de DispositivosConectados:", url);
    const { data } = await axios.get(url, {
      headers: commonHeaders,
      timeout: 15000,
    });

    // El ACS responde típicamente un arreglo con el CPE en la posición 0
    let root = null;
    if (Array.isArray(data) && data.length) {
      root = data[0];
    } else if (typeof data === "object" && data) {
      root = data;
    }

    if (!root) {
      return { estado: "000", cantidad: 0, dispositivos: [] };
    }

    // Hosts puede venir en Device.Hosts.Host o InternetGatewayDevice.LANDevice.X.Hosts.Host
    const extractHostData = (deviceRoot) => {
      const byDevice = deviceRoot?.Device?.Hosts || null;
      if (byDevice && byDevice.Host) {
        return {
          hosts: byDevice.Host,
          count: byDevice?.HostNumberOfEntries?._value ?? byDevice?.HostNumberOfEntries ?? null,
        };
      }

      const lanDevice = deviceRoot?.InternetGatewayDevice?.LANDevice || null;
      if (lanDevice && typeof lanDevice === "object") {
        const lanKeys = Object.keys(lanDevice).filter((k) => !isNaN(Number(k)));
        for (const key of lanKeys) {
          const hostsObj = lanDevice?.[key]?.Hosts;
          if (hostsObj && hostsObj.Host) {
            return {
              hosts: hostsObj.Host,
              count: hostsObj?.HostNumberOfEntries?._value ?? hostsObj?.HostNumberOfEntries ?? null,
            };
          }
        }
      }

      return { hosts: {}, count: null };
    };

    let { hosts: hostsRaw, count: countFromCpe } = extractHostData(root);

    // Fallback: si solo llegó _id por proyección, consultar sin proyección para recuperar árbol completo.
    if (!hostsRaw || (typeof hostsRaw === "object" && !Array.isArray(hostsRaw) && Object.keys(hostsRaw).length === 0)) {
      try {
        const fallbackUrl = `${hostACS}/devices/?query=${encodeURIComponent(query)}`;
        console.log("Fallback sin projection en DispositivosConectados:", fallbackUrl);
        const { data: fallbackData } = await axios.get(fallbackUrl, {
          headers: commonHeaders,
          timeout: 15000,
        });

        if (Array.isArray(fallbackData) && fallbackData.length > 0) {
          root = fallbackData[0];
          const extracted = extractHostData(root);
          hostsRaw = extracted.hosts;
          countFromCpe = extracted.count;
        }
      } catch (fallbackErr) {
        console.warn("Advertencia: fallback sin projection falló:", fallbackErr?.message || fallbackErr);
      }
    }

    const getField = (h, field) => {
      if (!h) return null;
      // valor puede venir como { _value: '...' } o directamente como string/number
      if (h[field] == null) return null;
      if (typeof h[field] === "object" && h[field]._value !== undefined) return h[field]._value;
      return h[field];
    };

    const dispositivos = [];
    if (Array.isArray(hostsRaw)) {
      hostsRaw.forEach((h, idx) => {
        const nombre = getField(h, "HostName") || "Desconocido";
        const activoRaw = getField(h, "Active");
        const leaseRaw = getField(h, "LeaseTimeRemaining");
        dispositivos.push({
          index: idx,
          nombre,
          ip: getField(h, "IPAddress"),
          mac: getField(h, "MACAddress"),
          activo: activoRaw === "1" || activoRaw === 1 || String(activoRaw).toLowerCase() === "true",
          interfaz: getField(h, "InterfaceType"),
          lease: leaseRaw != null ? Number(leaseRaw) : null,
          source: getField(h, "AddressSource"),
        });
      });
    } else {
      const deviceKeys = Object.keys(hostsRaw).filter((k) => !isNaN(Number(k)));
      for (const k of deviceKeys) {
        const h = hostsRaw[k];
        const nombre = getField(h, "HostName") || "Desconocido";
        const activoRaw = getField(h, "Active");
        const leaseRaw = getField(h, "LeaseTimeRemaining");
        dispositivos.push({
          index: Number(k),
          nombre,
          ip: getField(h, "IPAddress"),
          mac: getField(h, "MACAddress"),
          activo: activoRaw === "1" || activoRaw === 1 || String(activoRaw).toLowerCase() === "true",
          interfaz: getField(h, "InterfaceType"),
          lease: leaseRaw != null ? Number(leaseRaw) : null,
          source: getField(h, "AddressSource"),
        });
      }
    }

    const cantidad = dispositivos.length > 0
      ? dispositivos.length
      : (countFromCpe != null ? Number(countFromCpe) || 0 : 0);

    let nombresTexto = "";
    let cantdisp = 0;
    for (const dispositivo of dispositivos) {
      cantdisp=cantdisp+1;
      nombresTexto += `\n ${cantdisp}.- Nombre: ${dispositivo.nombre || "Desconocido"}`;
    }
    if (!nombresTexto) {
      nombresTexto = null;
    }

    return { estado: "000", cantidad, dispositivos, nombresTexto, _id: root?._id };
  } catch (error) {
    return {
      estado: "001",
      cantidad: 0,
      dispositivos: [],
      mensaje: error?.response?.data || error?.message || "Error de conexión",
    };
  }
};

const reiniciarequipo = async (id, cfg) => {
  const ENV = (cfg);
  try {
    if (!id) {
      return { status: false, error: "id es requerido" };
    }
    const hostSmartOlt =ENV?.HOST_SMARTOLT;
    const tokenSmartOlt = ENV?.TOKEN_SMARTOLT;
console.log("Configuración recibida en reiniciarequipo:", { hostSmartOlt, tokenSmartOlt: tokenSmartOlt ? "(configurado)" : null });
    if (!hostSmartOlt) {
      return { status: false, error: "HOST_SMARTOLT no configurado" };
    }
    if (!tokenSmartOlt) {
      return { status: false, error: "TOKEN_SMARTOLT no configurado" };
    }

    const url = `${hostSmartOlt}/reboot/${id}`;
    console.log("Llamando a URL de reiniciarequipo:", url);
    const { data } = await axios.post(url, null, {
      headers: {
        "X-Token": String(tokenSmartOlt),
      },
      timeout: 20000,
      httpsAgent: agent,
      proxy: false,
    });
    console.log("Reinicio equipo respuesta:", data);
    return data;
  } catch (error) {
    return (
      error?.response?.data || {
        status: "001",
        error: error?.message || "Error de conexión",
      }
    );
  }
};

// Cierra un ticket (configurable por env; fallback al host base)
const CloseTicket = async (params, cfg) => {
  const ENV = (cfg);
  try {
    const url = ENV?.HOST_CONSULTA +"/CloseTicket";
    const token = ENV?.TOKEN;

    const payload = {
      ...params,
      token: token || params?.token,
      idticket: params?.idticket ,
      motivo_cierre: params?.motivo_cierre 
    };

    if (!payload?.token) {
      return { estado: "001", mensaje: "Token para CloseTicket no configurado" };
    }

    const { data } = await axios.post(url, payload, { timeout: 15000 });
    console.log("Cierre ticket respuesta:", data);
    return data;
  } catch (error) {
    return error?.response?.data || { estado: "001", mensaje: error?.message || "Error de conexión" };
  }
};

// Crea y cierra el ticket de un cambio de WiFi SIN hacer esperar a quien llamó (se invoca sin await):
// el bot corta la llamada a los 30 s y el ticket no cambia lo que se le responde al cliente.
function ticketCambioWifiEnFondo(bodyTicket, ENV, etiqueta) {
  (async () => {
    const crea = await Newtickte(bodyTicket, ENV);
    const t = { creado: crea?.estado === "exito", idticket: crea?.idticket };
    if (t.creado && t.idticket) {
      const cierre = await CloseTicket({ idticket: String(t.idticket), motivo_cierre: bodyTicket.contenido }, ENV);
      t.cerrado = cierre?.estado === "exito";
    }
    console.log(`${etiqueta}: ticket`, t);
  })().catch((e) => console.error(`${etiqueta}: no se pudo crear/cerrar el ticket:`, e?.message || e));
}

const Cambiarclave = async (datos, cfg) => {
  const ENV = (cfg);
  try {
    const hostAcs = ENV?.HOST_ACS;
    const tokenAcs = ENV?.TOKEN_SMARTOLT;
    if (!hostAcs) return { estado: "001", mensaje: "HOST_ACS no configurado" };
    if (!tokenAcs) return { estado: "001", mensaje: "TOKEN_SMARTOLT no configurado" };

    const info = String(datos?.info || "").trim();
    const claveRaw = datos?.booleas ?? datos?.clave ?? datos?.password ?? datos?.contrasena;
    const clave = String(claveRaw || "").trim();

    if (!info || !clave) {
      return { estado: "001", mensaje: "info y booleas/clave son requeridos" };
    }

    const idcliente = datos?.idcliente;
    const nombre = datos?.nombre;
    const movil = datos?.movil;

    const hostAcsBase = String(hostAcs).replace(/\/+$/, "");
    // leerRouter (dentro de aplicarWifi) ya busca el router por su _id en sus distintas formas: no se consulta antes.
    const deviceId = info;

    // Solo los parametros que ESTE router tiene, en sus redes principales (2.4 y 5 GHz).
    // Antes: lista fija con PreSharedKey.1.PreSharedKey, X_TP_ y Device.* -> 9002 en routers como el GN630V.
    // Se responde apenas el router acepta (o deja en cola) la clave; el refresco y el ticket siguen en segundo plano.
    const aplicado = await wifiAcs.aplicarWifi(hostAcsBase, tokenAcs, deviceId, { clave }, { refrescoEnFondo: true });
    if (aplicado.estado === "error") {
      return { estado: "001", mensaje: aplicado.mensaje, deviceId, total_parametros: aplicado.parametros.length };
    }
    const setResp = aplicado.respuesta;
    const refreshOk = aplicado.estado === "aplicado";
    const refreshResp = aplicado.mensaje;

    if (idcliente) {
      const hoy = new Date().toISOString().split("T")[0];
      const asunto = "cambios - Se ha realizado correctamente, se cambio la contrasena del wifi";
      const solicitante = `Speedman ${nombre || ""}`.trim();
      const contenido = `cambios - Se ha realizado correctamente, se cambio la contrasena del wifi (${movil || ""}), LA NUEVA CONTRASEÑA ES: ${clave}`;
      ticketCambioWifiEnFondo({
        idcliente: String(idcliente),
        dp: 6,
        asunto,
        solicitante,
        fechavisita: hoy,
        turno: "TARDE",
        agendado: "RED SOCIAL",
        contenido,
      }, ENV, "Cambio de clave WiFi");
    }

    // "000" = el router aplicó la clave; "000_parcial" = el router no respondió y la clave quedó en cola en GenieACS
    // (se aplica cuando el router se conecte). El bot muestra un mensaje distinto para cada uno.
    return {
      estado: refreshOk ? "000" : "000_parcial",
      mensaje: refreshOk
        ? "Clave actualizada"
        : "Clave encolada: se aplicará cuando el router se conecte",
      deviceId,
      ...(refreshOk ? {} : { motivo_acs: aplicado.motivoAcs || null, tarea_acs: aplicado.tarea || null }),
      total_parametros: aplicado.parametros.length,
      setResp,
      refreshResp,
      ticket: { programado: !!idcliente },
    };
  } catch (error) {
    if (error.response) {
      return {
        estado: "001",
        mensaje: error.response.data || error.message,
        status: error.response.status,
      };
    }
    if (error.request) {
      return { estado: "001", mensaje: "No pudimos comunicarnos con su router en este momento. Intente de nuevo en unos minutos." };
    }
    return { estado: "001", mensaje: error?.message || "Error interno" };
  }
};

// Construye SSID válido (base + sufijo, evitando vacío)
function construirSSIDValido(base = "", sufijo = "") {
  const limpio = String(sufijo || "").trim();
  if (!limpio) return null;
  return `${base}${limpio}`;
}

// Cambia nombre SSID, refresca estado y opcionalmente crea/cierra ticket
const CambiarNombreSSID = async ({
  info,
  nombrered,
  sufijo,
  base,
  idcliente,
  nombre,
  movil,
}, cfg) => {
  const ENV = (cfg);
  try {
    if (!info) return { estado: "error", mensaje: "info es requerido" };

    const hostAcs = ENV?.HOST_ACS ;
    const tokenAcs = ENV?.TOKEN_SMARTOLT;
    console.log("Configuración recibida en CambiarNombreSSID:", { hostAcs, tokenAcs: tokenAcs ? `(${String(tokenAcs).length} caracteres)` : null });
    if (!hostAcs) return { estado: "error", mensaje: "HOST_ACS no configurado" };
    if (!tokenAcs) return { estado: "error", mensaje: "TOKEN_SMARTOLT no configurado" };

    let finalSSID = nombrered && String(nombrered).trim() ? String(nombrered).trim() : null;
    if (!finalSSID) {
      finalSSID = construirSSIDValido(base ||  sufijo);
    }
    if (!finalSSID) return { estado: "error", mensaje: "Ingrese un nombre para la red (no vacío)" };
console.log("idonu: ", info)  
    // 1) Cambiar nombre SSID solo en las redes principales (2.4 y 5 GHz), con los parametros del modelo
    const aplicado = await wifiAcs.aplicarWifi(hostAcs, tokenAcs, info, { ssid: finalSSID }, { refrescoEnFondo: true });
    if (aplicado.estado === "error") {
      return { estado: "001", mensaje: aplicado.mensaje };
    }
    const respNombre = { data: aplicado.respuesta };
    const respRefres = { data: aplicado.mensaje };

    // 3) Ticket (en segundo plano: no hace esperar al bot)
    const ticket = { programado: !!idcliente };
    if (idcliente) {
      const hoy = new Date().toISOString().split('T')[0];
      const asunto = `cambios - Se ha realizado correctamente, se cambio el nombre a (${finalSSID})`;
      const solicitante = `Speedman  ${nombre || ''}`.trim();
      const contenido = `cambios - Se ha realizado correctamente, se cambio el nombre a (${finalSSID}) (${movil || ''})`;
      ticketCambioWifiEnFondo({
        idcliente: String(idcliente),
        dp: 6,
        asunto,
        solicitante,
        fechavisita: hoy,
        turno: "TARDE",
        agendado: "RED SOCIAL",
        contenido,
      }, ENV, "Cambio de nombre WiFi");
    }
    console.log("Cambio nombre SSID:", {
      ssid: finalSSID,
      respNombre: respNombre?.data ?? respNombre,
      respRefres: respRefres?.data ?? respRefres,
      ticket,
    });

    return {
      estado: "000",
      mensaje: "Nombre de red actualizado",
      ssid: finalSSID,
      nombreResp: respNombre?.data ?? respNombre,
      refrescoResp: respRefres?.data ?? respRefres,
      ticket,
    };
  } catch (error) {
    if (error.response) {
      return { estado: "001", mensaje: error.response.data || error.message, status: error.response.status };
    }
    if (error.request) {
      return { estado: "001", mensaje: "No se pudo conectar con el servidor externo" };
    }
    return { estado: "001", mensaje: error?.message || "Error interno" };
  }
};

// Cambia la visibilidad del SSID (mostrar/ocultar) y refresca estado automáticamente
// Visibilidad del WiFi por el MOTOR UNICO (wifiAcs.aplicarWifi, 15-dic-2026): solo las redes principales (2.4 y 5 GHz)
// y solo si el router tiene ese parametro. Antes: comodin WLANConfiguration.*.SSIDAdvertisementEnabled (tocaba tambien
// las redes de invitados) y, como el bot manda "true"/"false" como TEXTO, siempre alternaba en vez de usar lo pedido.
// `visible`: true/false o "true"/"false"; si no viene, alterna segun la red principal.
const CambiarVisibilidadSSID = async ({ info, visible }, cfg) => {
  const ENV = (cfg);
  try {
    if (!info) return { estado: "error", mensaje: "info es requerido" };
    const hostAcs = ENV?.HOST_ACS;
    const tokenAcs = ENV?.TOKEN_SMARTOLT;
    if (!hostAcs) return { estado: "error", mensaje: "HOST_ACS no configurado" };
    if (!tokenAcs) return { estado: "error", mensaje: "TOKEN_SMARTOLT no configurado" };
    const hostAcsBase = String(hostAcs).replace(/\/+$/, "");

    const raiz = await wifiAcs.leerRouter(hostAcsBase, tokenAcs, info);
    if (!raiz) return { estado: "001", mensaje: "El router no está registrado en GenieACS" };
    const principal = wifiAcs.redesDelRouter(raiz).find((r) => r.principal);
    const actualVisible = principal ? principal.visible !== false : true;
    const pedido = typeof visible === "boolean" ? visible : /^(true|false)$/i.test(String(visible ?? "").trim()) ? /^true$/i.test(String(visible).trim()) : null;
    const nuevoVisible = pedido === null ? !actualVisible : pedido;

    const aplicado = await wifiAcs.aplicarWifi(hostAcsBase, tokenAcs, raiz._id, { visible: nuevoVisible }, { refrescoEnFondo: true });
    console.log("Cambio visibilidad SSID:", { _id: raiz._id, actualVisible, nuevoVisible, estado: aplicado.estado, mensaje: aplicado.mensaje });
    if (aplicado.estado === "error") return { estado: "001", mensaje: aplicado.mensaje, _id: raiz._id };
    return {
      estado: "000",
      anterior: actualVisible,
      solicitado: nuevoVisible,
      visible: nuevoVisible,
      resultado: aplicado.estado, // "aplicado" o "pendiente" (en cola hasta que el router se conecte)
      cambioResp: aplicado.mensaje,
      refrescoResp: aplicado.mensaje,
      _id: raiz._id,
      nombresTexto: null,
    };
  } catch (error) {
    if (error.response) {
      return { estado: "001", mensaje: error.response.data || error.message, status: error.response.status };
    }
    if (error.request) {
      return { estado: "001", mensaje: "No se pudo conectar con el servidor externo" };
    }
    return { estado: "001", mensaje: error?.message || "Error interno" };
  }
};

// ANTES (hasta 15-dic-2026): comodin en todas las redes y lectura/refresco a mano. Se deja comentado como referencia.
// const CambiarVisibilidadSSID_ANTES = async ({ info, visible }, cfg) => {
//   const ENV = (cfg);
//   try {
//     if (!info) return { estado: "error", mensaje: "info es requerido" };
//
//     const hostAcs = ENV?.HOST_ACS;
//     const tokenAcs = ENV?.TOKEN_SMARTOLT;
//     if (!hostAcs) return { estado: "error", mensaje: "HOST_ACS no configurado" };
//     if (!tokenAcs) return { estado: "error", mensaje: "TOKEN_SMARTOLT no configurado" };
//
//     const urlDevices = `${hostAcs}/devices/?query=${encodeURIComponent(JSON.stringify({ _id: String(info) }))}&projection=${encodeURIComponent("InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.SSIDAdvertisementEnabled")}`;
//     const urlChange = `${hostAcs}/devices/${info}/tasks`;
//     const urlRefresh = `${hostAcs}/devices/${info}/tasks?connection_request`;
//
//     const requestConfig = {
//       headers: {
//         "Content-Type": "application/json",
//         "X-Token": String(tokenAcs),
//       },
//       timeout: 15000,
//     };
//
//     // 1) Leer visibilidad actual del equipo
//     const { data: devData } = await axios.get(urlDevices, requestConfig);
//     let root = null;
//     if (Array.isArray(devData)) {
//       const first = devData[0];
//       if (Array.isArray(first) && first.length && typeof first[0] === "object") {
//         root = first[0];
//       } else if (typeof first === "object") {
//         root = first;
//       }
//     } else if (typeof devData === "object" && devData) {
//       root = devData;
//     }
//
//     const actualVisible = Boolean(
//       root?.InternetGatewayDevice?.LANDevice?.["1"]?.WLANConfiguration?.["1"]?.SSIDAdvertisementEnabled?._value
//     );
//
//     // 2) Determinar nuevo estado (usa `visible` si viene; si no, alterna)
//     const nuevoVisible = typeof visible === "boolean" ? visible : !actualVisible;
//
//     // Validación de IP (dejar comentada por ahora)
//     // const clientIP = "";
//     // const cleanedIP = String(clientIP).replace(/\./g, "");
//     // const allowedFragment = "45224";
//     // if (!cleanedIP.startsWith(allowedFragment)) {
//     //   return { estado: "001", mensaje: "IP no autorizada", ip: clientIP };
//     // }
//
//     // 3) Cambiar visibilidad (equivalente a changessi)
//     const cambioResp = await axios.post(
//       urlChange,
//       {
//         name: "setParameterValues",
//         parameterValues: [
//           [
//             "InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.SSIDAdvertisementEnabled",
//             String(nuevoVisible),
//             "xsd:boolean",
//           ],
//         ],
//       },
//       requestConfig
//     );
//
//     // 4) Refrescar estado (equivalente a refres2)
//     const refrescoResp = await axios.post(
//       urlRefresh,
//       {
//         name: "refreshObject",
//         objectName: "InternetGatewayDevice.LANDevice.1.WLANConfiguration.*.SSIDAdvertisementEnabled",
//       },
//       requestConfig
//     );
//
//     // 5) Verificar estado actualizado y devolver info util
//     const { data: verData } = await axios.get(urlDevices, requestConfig);
//     let verRoot = null;
//     if (Array.isArray(verData)) {
//       const first = verData[0];
//       if (Array.isArray(first) && first.length && typeof first[0] === "object") {
//         verRoot = first[0];
//       } else if (typeof first === "object") {
//         verRoot = first;
//       }
//     } else if (typeof verData === "object" && verData) {
//       verRoot = verData;
//     }
//
//     const actualizadoVisible = Boolean(
//       verRoot?.InternetGatewayDevice?.LANDevice?.["1"]?.WLANConfiguration?.["1"]?.SSIDAdvertisementEnabled?._value
//     );
//
//     let nombresTexto = null;
//     console.log("Cambio visibilidad SSID:", {
//       actualVisible,
//       nuevoVisible,
//       actualizadoVisible,
//       cambioResp: cambioResp?.data ?? cambioResp,
//       refrescoResp: refrescoResp?.data ?? refrescoResp,
//       _id: verRoot?._id || root?._id || null,
//       nombresTexto,
//     });
//
//     return {
//       estado: "000",
//       anterior: actualVisible,
//       solicitado: nuevoVisible,
//       visible: actualizadoVisible,
//       cambioResp: cambioResp?.data ?? cambioResp,
//       refrescoResp: refrescoResp?.data ?? refrescoResp,
//       _id: verRoot?._id || root?._id || null,
//       nombresTexto,
//     };
//   } catch (error) {
//     if (error.response) {
//       return { estado: "001", mensaje: error.response.data || error.message, status: error.response.status };
//     }
//     if (error.request) {
//       return { estado: "001", mensaje: "No se pudo conectar con el servidor externo" };
//     }
//     return { estado: "001", mensaje: error?.message || "Error interno" };
//   }
// };

module.exports = {
  GetRouters,
  get_onu_details,
  get_olt_pon_ports_details,
  get_onu_status,
  get_onu_signal,
  listarTicketsusuario,
  Newtickte,
  CrearTicketConCheck,
  DispositivosConectados,
  reiniciarequipo,
  Cambiarclave,
  CloseTicket,
  CambiarNombreSSID,
  CambiarVisibilidadSSID,
  resincronizacion,
};
