"use strict";
// Coleta de campo – NBR 10151:2019. Os dados ficam só no aparelho (IndexedDB) até a exportação.
// As chaves de cliente, equipamentos e clima são os mesmos rótulos da planilha coleta_campo.xlsx.

const AREAS = {
  "Área de residências rurais": [40, 35],
  "Área estritamente residencial urbana ou de hospitais ou de escolas": [50, 45],
  "Área mista predominantemente residencial": [55, 50],
  "Área mista com predominância de atividades comerciais e/ou administrativa": [60, 55],
  "Área mista com predominância de atividades culturais, lazer e turismo": [65, 55],
  "Área predominantemente industrial": [70, 60],
};
const SIMNAO = ["Sim", "Não"];
const PERIODOS = ["Diurno", "Noturno"];

// [chave, rótulo, tipo ou lista de opções, dica]
const F_CLIENTE = [
  ["Razão social", "Razão social *"], ["Nome fantasia", "Nome fantasia"], ["CNPJ", "CNPJ *"],
  ["Endereço", "Endereço *", "texto", "Rua, número, bairro"], ["CEP", "CEP"],
  ["Município/UF", "Município/UF *"], ["CNAE", "CNAE"], ["Grau de risco", "Grau de risco"],
  ["Objetivo da medição", "Objetivo da medição *", "longo"],
  ["Atividade desenvolvida", "Atividade desenvolvida *", "longo"],
  ["Horário de funcionamento", "Horário de funcionamento"],
  ["Períodos de operação da empresa", "Períodos de operação *", ["Diurno", "Diurno e Noturno", "Noturno"]],
  ["Método de medição", "Método de medição *", ["Simplificado", "Detalhado"]],
  ["Descrição do entorno", "Descrição do entorno *", "longo"],
  ["Receptores sensíveis próximos?", "Há receptores sensíveis próximos? *", SIMNAO],
  ["Tipo de área", "Tipo de área *", Object.keys(AREAS), "Vale para todos os pontos"],
  ["Tempo de medição (min)", "Tempo de medição (min) *", "numero", "Vale para todas as medições"],
  ["Tempo de integração T (min)", "Tempo de integração T (min) *", "numero", "Vale para todas as medições"],
  ["Zoneamento municipal", "Zoneamento municipal"],
  ["Justificativa da classificação da área", "Justificativa do tipo de área *", "longo"],
  ["Justificativa do tempo de medição e integração", "Justificativa do tempo de medição *", "longo"],
  ["Legislação municipal", "Legislação municipal", "texto", "Deixe vazio se não houver"],
  ["Limite municipal diurno (dB)", "Limite municipal diurno (dB)", "numero", "Só se houver lei local"],
  ["Limite municipal noturno (dB)", "Limite municipal noturno (dB)", "numero", "Só se houver lei local"],
];
const F_EQUIP = [
  ["Marca"], ["Modelo"], ["Classe", null, ["1", "2"]], ["Norma de referência"], ["Nº de série"],
  ["Certificado de calibração"], ["Data da calibração", null, "data"], ["Laboratório de calibração"],
];
const F_SONOMETRO = [...F_EQUIP, ["Microfone (marca, modelo e nº de série)"], ["Filtros de banda", null, ["1/1", "1/3", "Nenhum"]]];
const F_CALIBRADOR = [...F_EQUIP, ["Nível de ajuste (dB)", null, "numero"]];
const F_CLIMA = [
  ["Velocidade máxima do vento (m/s)", "Velocidade máxima do vento (m/s) *", "numero"],
  ["Houve chuva?", "Houve chuva? *", SIMNAO], ["Houve trovoada?", "Houve trovoada? *", SIMNAO],
  ["Protetor de vento utilizado?", "Protetor de vento utilizado? *", SIMNAO],
  ["Temperatura (°C)", "Temperatura (°C)", "numero"], ["Umidade relativa (%)", "Umidade relativa (%)", "numero"],
  ["Pressão atmosférica (hPa)", "Pressão atmosférica (hPa)", "numero"],
  ["Instrumento usado para o clima", "Instrumento usado para o clima"],
  ["Responsável pela coleta", "Responsável pela coleta"], ["Observações gerais", "Observações gerais", "longo"],
];
const F_FONTE = [
  ["Fonte", "Fonte *"], ["Localização", "Localização"],
  ["Tipo de som", "Tipo de som", ["Contínuo", "Intermitente", "Impulsivo", "Tonal"]],
  ["Horário de funcionamento", "Horário de funcionamento"],
  ["Funcionamento durante a medição", "Funcionamento durante a medição *", "longo"],
  ["Objeto de avaliação?", "Objeto de avaliação?", SIMNAO],
];
const F_RECEPTOR = [
  ["Receptor", "Receptor *"], ["Tipo", "Tipo"], ["Distância (m)", "Distância (m)", "numero"],
  ["Direção", "Direção"], ["Ponto associado", "Ponto associado"],
];
// dados do ponto: preenchidos uma vez, valem para o diurno e o noturno
const F_POSICAO = [
  ["descricao", "Descrição / endereço do ponto *", "longo"],
  ["altura", "Altura do microfone (m) *", "numero", "Entre 1,2 e 1,5 m"],
  ["distancia", "Distância a paredes, muros ou veículos (m) *", "numero", "2 m ou mais"],
  ["lat", "Latitude"], ["lon", "Longitude"],
];
const F_HORARIO = [["data", "Data *", "data"], ["hora", "Hora de início *", "hora"]];
const F_SONS = [
  ["impulsivo", "Percebeu som impulsivo da fonte? *", SIMNAO],
  ["tonal", "Percebeu som tonal (apito, zumbido) da fonte? *", SIMNAO],
  ["fontes", "Fontes percebidas *", "longo"],
  ["intrusivos", "Sons intrusivos excluídos", "longo"],
  ["obs", "Observações", "longo"],
];
const F_AVISO = [["laeq", "LAeq lido no visor (opcional)", "numero", "Só para avisar se é preciso medir o residual"]];
const F_RESIDUAL = [
  ["residual", "LAeq residual lido no visor (dB)", "numero"],
  ["local_residual", "Onde e quando o residual foi medido", "longo"],
  ["justificativa_residual", "Justificativa se o residual não foi medido", "longo"],
];

// ---------- armazenamento ----------
let db;
const pedido = (r) => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
function abrir() {
  const r = indexedDB.open("coleta-ruido", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("coletas", { keyPath: "id" });
    r.result.createObjectStore("fotos", { keyPath: "id" }).createIndex("coleta", "coleta");
  };
  return pedido(r);
}
const loja = (nome, modo = "readonly") => db.transaction(nome, modo).objectStore(nome);
const salvar = (c) => pedido(loja("coletas", "readwrite").put(c)).catch(() => alert("Não foi possível salvar. Verifique o espaço do aparelho."));
const fotosDe = (id) => pedido(loja("fotos").index("coleta").getAll(id));
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const tela = document.createElement("canvas");
  tela.width = Math.round(img.width * k);
  tela.height = Math.round(img.height * k);
  tela.getContext("2d").drawImage(img, 0, 0, tela.width, tela.height);
  return new Promise((ok) => tela.toBlob(ok, "image/jpeg", 0.85));
}

// ---------- interface ----------
const tela = document.getElementById("tela");
let urls = [];

function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...filhos.filter((f) => f != null && f !== false));
  return e;
}
const botao = (texto, acao, classe = "") => el("button", { type: "button", class: "acao " + classe, onclick: acao }, texto);
const item = (texto, selo, classe, acao) =>
  el("button", { type: "button", class: "item", onclick: acao }, el("span", {}, texto), selo ? el("span", { class: "selo " + classe }, selo) : null);
const aviso = (texto, grave) => el("div", { class: "aviso" + (grave ? " grave" : "") }, texto);
const ir = (...partes) => { location.hash = partes.join("/"); };

function campos(lista, obj, aoMudar) {
  return lista.map(([chave, rotulo, tipo = "texto", dica]) => {
    const id = "f_" + chave.replace(/\W/g, "_") + "_" + novoId();
    let ctl;
    if (Array.isArray(tipo)) {
      ctl = el("select", { id }, el("option", { value: "" }, "—"), ...tipo.map((o) => el("option", { value: o }, o)));
    } else if (tipo === "longo") {
      ctl = el("textarea", { id });
    } else {
      ctl = el("input", { id, type: { data: "date", hora: "time" }[tipo] || "text", inputmode: tipo === "numero" ? "decimal" : null });
    }
    ctl.value = obj[chave] ?? "";
    ctl.dataset.chave = chave;
    ctl.addEventListener("input", () => { obj[chave] = ctl.value; aoMudar(); });
    return el("div", {}, el("label", { for: id }, rotulo || chave), ctl, dica ? el("small", {}, dica) : null);
  });
}

async function galeria(coleta, grupo, titulo, redesenhar) {
  const fotos = (await fotosDe(coleta.id)).filter((f) => f.grupo === grupo);
  const miniaturas = el("div", { class: "fotos" }, ...fotos.map((f) => {
    const url = URL.createObjectURL(f.blob);
    urls.push(url);
    return el("figure", {}, el("img", { src: url, alt: titulo }), el("button", {
      type: "button", "aria-label": "Excluir foto",
      onclick: async () => {
        if (!confirm("Excluir esta foto?")) return;
        await pedido(loja("fotos", "readwrite").delete(f.id));
        redesenhar();
      },
    }, "×"));
  }));
  const entrada = (extra) => {
    const i = el("input", { type: "file", accept: "image/*", class: "escondido", ...extra });
    i.addEventListener("change", async () => {
      for (const arq of i.files) {
        const blob = await reduzir(arq);
        await pedido(loja("fotos", "readwrite").put({ id: novoId(), coleta: coleta.id, grupo, blob }));
      }
      redesenhar();
    });
    return i;
  };
  return el("div", { class: "bloco" }, el("strong", {}, `${titulo} (${fotos.length})`), miniaturas,
    el("label", { class: "acao" }, "Tirar foto", entrada({ capture: "environment" })),
    el("label", { class: "acao secundario" }, "Escolher da galeria", entrada({ multiple: "" })));
}

// ---------- regras ----------
const num = (v) => {
  const t = String(v ?? "").trim().replace(",", ".");
  return t === "" || isNaN(Number(t)) ? null : Number(t);
};
const br = (v, casas = 1) => v.toFixed(casas).replace(".", ",");
const nomePonto = (p) => `Ponto ${String(p.n).padStart(2, "0")}`;
const pastaPonto = (p) => `PONTO_${String(p.n).padStart(2, "0")}`;

const limiteDe = (c, periodo) => num(c.cliente[`Limite municipal ${periodo.toLowerCase()} (dB)`])
  ?? (AREAS[c.cliente["Tipo de área"]]?.[periodo === "Diurno" ? 0 : 1] ?? null);
const grupoDe = (p, periodo, tipo) => `04_PONTOS/${pastaPonto(p)}/${periodo.toUpperCase()}${tipo ? "#" + tipo : ""}`;

function avisosMedicao(c, p, periodo) {
  const m = p.medicoes[periodo], r = [];
  if (m.data && m.hora) {
    const domingo = new Date(m.data + "T12:00").getDay() === 0;
    const noturno = m.hora >= "22:00" || m.hora < (domingo ? "09:00" : "07:00");
    if (noturno !== (periodo === "Noturno")) r.push([`${m.hora} não pertence ao período ${periodo.toLowerCase()}.`, true]);
  }
  const altura = num(p.altura), dist = num(p.distancia);
  if (altura !== null && (altura < 1.2 || altura > 1.5)) r.push(["Microfone fora de 1,2 a 1,5 m: a altura será declarada no laudo."]);
  if (dist !== null && dist < 2 && !m.obs) r.push(["Menos de 2 m de superfície refletora: explique em Observações."]);
  if (m.impulsivo === "Sim" || m.tonal === "Sim") r.push(["Som impulsivo ou tonal exige o método detalhado.", true]);
  const limite = limiteDe(c, periodo), total = num(m.laeq), res = num(m.residual);
  if (limite !== null && total !== null) {
    const corr = (m.impulsivo === "Sim" ? 5 : 0) + (m.tonal === "Sim" ? 5 : 0);
    if (total + corr > limite) {
      if (res === null) r.push([`Acima do limite (${br(total + corr)} > ${limite} dB). MEÇA O SOM RESIDUAL antes de sair.`, true]);
      else if (res > total) r.push(["Residual maior que o som total: confira.", true]);
      else if (total - res < 3) r.push(["Diferença total − residual menor que 3 dB: resultado inconclusivo."]);
      if (res !== null && !m.local_residual) r.push(["Informe onde e quando o residual foi medido."]);
    }
  }
  return r;
}

function faltasMedicao(p, periodo, fotos) {
  const m = p.medicoes[periodo], f = [];
  for (const [chave, rotulo] of F_POSICAO) if (rotulo.endsWith("*") && !p[chave]) f.push(rotulo.slice(0, -2));
  for (const [chave, rotulo] of [...F_HORARIO, ...F_SONS]) if (rotulo.endsWith("*") && !m[chave]) f.push(rotulo.slice(0, -2));
  const tem = (tipo) => fotos.some((x) => x.grupo === grupoDe(p, periodo, tipo));
  if (!tem()) f.push("Foto do ponto");
  if (!tem("tabela")) f.push("Imagem do resultado");
  return f;
}

function difAjuste(a) {
  const i = num(a.inicial), f = num(a.final);
  return i === null || f === null ? null : Math.round(Math.abs(f - i) * 100) / 100;
}

// ---------- exportação ----------
async function exportar(c) {
  const arquivos = [{ nome: "coleta.json", dados: JSON.stringify({ versao: 1, ...c }, null, 1) }];
  const contagem = {};
  for (const f of (await fotosDe(c.id)).sort((a, b) => a.id.localeCompare(b.id))) {
    const n = (contagem[f.grupo] = (contagem[f.grupo] || 0) + 1);
    const [pasta, tipo = "foto"] = f.grupo.split("#");
    const base = pasta === "05_IMAGENS/mapa" || pasta === "05_IMAGENS/logo"
      ? (n === 1 ? pasta : `${pasta}_${n}`) : `${pasta}/${tipo}_${String(n).padStart(2, "0")}`;
    arquivos.push({ nome: base + ".jpg", dados: f.blob });
  }
  const nome = `coleta_${(c.nome || "cliente").replace(/[\\/:*?"<>|]+/g, "-")}_${new Date().toISOString().slice(0, 10)}.zip`;
  return new File([await criarZip(arquivos)], nome, { type: "application/zip" });
}

function baixar(arquivo) {
  const url = URL.createObjectURL(arquivo);
  el("a", { href: url, download: arquivo.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- telas ----------
async function inicio() {
  const coletas = await pedido(loja("coletas").getAll());
  return ["Coleta de Ruído",
    botao("+ Nova coleta", async () => {
      const nome = prompt("Nome do cliente / unidade:");
      if (!nome || !nome.trim()) return;
      const ultima = coletas[coletas.length - 1];
      const c = {
        id: novoId(), nome: nome.trim(), cliente: { "Método de medição": "Simplificado" },
        equipamentos: ultima ? structuredClone(ultima.equipamentos) : [
          { Marca: "Instrutherm", Modelo: "DEC-6000", "Norma de referência": "IEC 61672" },
          { Marca: "Instrutherm", Modelo: "CAL-5000", "Norma de referência": "IEC 60942" }],
        campo: {}, ajustes: { Diurno: {}, Noturno: {} }, fontes: [], receptores: [], pontos: [],
      };
      await salvar(c);
      ir(c.id);
    }),
    ...coletas.reverse().map((c) => item(c.nome, `${c.pontos.length} ponto(s)`, "", () => ir(c.id))),
    coletas.length ? null : el("p", {}, "Nenhuma coleta neste aparelho."),
  ];
}

async function menu(c) {
  const preenchido = (obj, lista) => {
    const obrig = lista.filter(([, r]) => r && r.endsWith("*"));
    const n = obrig.filter(([k]) => obj[k]).length;
    return [`${n}/${obrig.length}`, n === obrig.length ? "ok" : "falta"];
  };
  return [c.nome,
    item("Pontos de medição", `${c.pontos.length}`, c.pontos.length ? "ok" : "falta", () => ir(c.id, "pontos")),
    item("Cliente", ...preenchido(c.cliente, F_CLIENTE), () => ir(c.id, "cliente")),
    item("Equipamentos", "", "", () => ir(c.id, "equipamentos")),
    item("Ajuste com o calibrador", "", "", () => ir(c.id, "ajustes")),
    item("Condições ambientais", ...preenchido(c.campo, F_CLIMA), () => ir(c.id, "clima")),
    item("Fontes sonoras", `${c.fontes.length}`, c.fontes.length ? "ok" : "falta", () => ir(c.id, "fontes")),
    item("Receptores", `${c.receptores.length}`, "", () => ir(c.id, "receptores")),
    item("Mapa e logo", "", "", () => ir(c.id, "imagens")),
    botao("Conferir e exportar", () => ir(c.id, "exportar")),
    botao("Excluir esta coleta", async () => {
      if (!confirm(`Excluir "${c.nome}" e todas as fotos deste aparelho? Não dá para desfazer.`)) return;
      for (const f of await fotosDe(c.id)) await pedido(loja("fotos", "readwrite").delete(f.id));
      await pedido(loja("coletas", "readwrite").delete(c.id));
      ir("");
    }, "perigo"),
  ];
}

function listaEditavel(c, chave, campos_, nome, titulo, redesenhar) {
  return [titulo,
    ...c[chave].map((o, i) => el("div", { class: "bloco" }, ...campos(campos_, o, () => salvar(c)),
      botao("Remover " + nome, async () => {
        if (!confirm("Remover este item?")) return;
        c[chave].splice(i, 1);
        await salvar(c);
        redesenhar();
      }, "perigo"))),
    botao("+ Adicionar " + nome, async () => { c[chave].push({}); await salvar(c); redesenhar(); }),
  ];
}

async function ajustes(c, redesenhar) {
  const blocos = [];
  for (const periodo of PERIODOS) {
    const a = c.ajustes[periodo];
    const res = el("div");
    const atualizar = () => {
      const d = difAjuste(a);
      res.replaceChildren(...(d === null ? [] : [aviso(d > 0.5
        ? `Diferença de ${br(d, 2)} dB: acima de 0,5 dB. Descarte os resultados e meça de novo.`
        : `Diferença de ${br(d, 2)} dB: válida.`, d > 0.5)]));
    };
    atualizar();
    blocos.push(el("div", { class: "bloco" }, el("strong", {}, `Série ${periodo.toLowerCase()}`),
      ...campos([["data", "Data", "data"], ["inicial", "Ajuste inicial (dB)", "numero"], ["final", "Ajuste final (dB)", "numero"]],
        a, () => { atualizar(); salvar(c); }), res,
      await galeria(c, `03_CALIBRACAO_CAMPO/INICIAL/${periodo.toLowerCase()}`, "Foto do ajuste inicial", redesenhar),
      await galeria(c, `03_CALIBRACAO_CAMPO/FINAL/${periodo.toLowerCase()}`, "Foto do ajuste final", redesenhar)));
  }
  return ["Ajuste com o calibrador", ...blocos];
}

function situacao(c, p, periodo, fotos) {
  if (!p.medicoes[periodo].data) return ["não medido", ""];
  if (avisosMedicao(c, p, periodo).some(([, grave]) => grave)) return ["atenção", "alerta"];
  return faltasMedicao(p, periodo, fotos).length ? ["incompleto", "falta"] : ["completo", "ok"];
}

async function pontos(c) {
  const fotos = await fotosDe(c.id);
  return ["Pontos de medição",
    ...c.pontos.map((p) => el("button", { type: "button", class: "item", onclick: () => ir(c.id, "ponto", p.n, "Diurno") },
      el("span", {}, nomePonto(p), el("small", {}, p.descricao || "")),
      el("span", { class: "selos" }, ...PERIODOS.map((periodo) => {
        const [t, classe] = situacao(c, p, periodo, fotos);
        return el("span", { class: "selo " + classe }, `${periodo}: ${t}`);
      })))),
    botao("+ Novo ponto", async () => {
      const n = c.pontos.reduce((max, p) => Math.max(max, p.n), 0) + 1;
      const ultimo = c.pontos[c.pontos.length - 1];
      c.pontos.push({ n, altura: ultimo?.altura || "1,2", medicoes: { Diurno: {}, Noturno: {} } });
      await salvar(c);
      ir(c.id, "ponto", n, "Diurno");
    }),
  ];
}

async function ponto(c, p, periodo, redesenhar) {
  const m = p.medicoes[periodo];
  const avisos = el("div"), relogio = el("p", {});
  const atualizar = () => avisos.replaceChildren(...avisosMedicao(c, p, periodo).map(([t, g]) => aviso(t, g)));
  const mudou = () => { atualizar(); salvar(c); };
  const preencher = () => tela.querySelectorAll("[data-chave]").forEach((i) => {
    if (i.dataset.chave === "lat" || i.dataset.chave === "lon") i.value = p[i.dataset.chave] || "";
  });
  const localizar = () => navigator.geolocation?.getCurrentPosition(
    (g) => { p.lat = g.coords.latitude.toFixed(6); p.lon = g.coords.longitude.toFixed(6); preencher(); mudou(); },
    () => alert("Não foi possível obter o GPS. Libere a localização ou digite as coordenadas."),
    { enableHighAccuracy: true, timeout: 20000 });
  const cronometro = botao(m.inicio ? "Encerrar medição" : "Iniciar medição (data e hora)", async () => {
    if (m.inicio) {
      delete m.inicio;
    } else {
      if (m.hora && !confirm("Substituir a data e a hora já registradas?")) return;
      const d = new Date(), z = (x) => String(x).padStart(2, "0");
      m.data = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
      m.hora = `${z(d.getHours())}:${z(d.getMinutes())}`;
      m.inicio = d.getTime();
      if (!p.lat) localizar();
    }
    await salvar(c);
    redesenhar();
  });
  if (m.inicio) {
    const previsto = c.cliente["Tempo de medição (min)"];
    const tique = () => {
      if (!relogio.isConnected && relogio.dataset.ligado) return clearInterval(t);
      relogio.dataset.ligado = 1;
      const s = Math.floor((Date.now() - m.inicio) / 1000);
      relogio.textContent = `Medindo há ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`
        + (previsto ? ` (previsto: ${previsto} min)` : "");
    };
    const t = setInterval(tique, 1000);
    tique();
  }
  atualizar();
  const galeriaDe = (tipo, titulo) => galeria(c, grupoDe(p, periodo, tipo), titulo, redesenhar);
  const outro = p.medicoes.Diurno;
  const abas = el("div", { class: "abas" }, ...PERIODOS.map((x) =>
    el("button", { type: "button", class: x === periodo ? "ativa" : "", onclick: () => ir(c.id, "ponto", p.n, x) }, x)));
  return [nomePonto(p),
    el("div", { class: "bloco" }, el("strong", {}, "Dados do ponto (diurno e noturno)"),
      ...campos(F_POSICAO, p, mudou), botao("Usar o GPS", localizar, "secundario")),
    abas,
    avisos,
    el("div", { class: "bloco" }, cronometro, relogio, ...campos(F_HORARIO, m, mudou)),
    el("div", { class: "bloco" },
      periodo === "Noturno" && outro.fontes && !m.fontes ? botao("Repetir os sons percebidos no diurno", async () => {
        for (const k of ["impulsivo", "tonal", "fontes"]) m[k] = outro[k];
        await salvar(c);
        redesenhar();
      }, "secundario") : null,
      ...campos(F_SONS, m, mudou)),
    await galeriaDe("", "Fotos do ponto"),
    await galeriaDe("tabela", "Resultado: tabela do medidor"),
    await galeriaDe("grafico", "Resultado: gráfico (se houver)"),
    el("div", { class: "bloco" }, ...campos(F_AVISO, m, mudou)),
    el("details", { class: "bloco", open: m.residual || avisosMedicao(c, p, periodo).some(([t]) => t.includes("RESIDUAL")) ? "" : false },
      el("summary", {}, "Som residual (se passar do limite)"),
      ...campos(F_RESIDUAL, m, mudou), await galeriaDe("residual", "Imagem do resultado do residual")),
    botao("Concluir", () => ir(c.id, "pontos")),
    botao("Excluir este ponto (os dois períodos)", async () => {
      if (!confirm(`Excluir ${nomePonto(p)}, com os dados e fotos dos dois períodos?`)) return;
      for (const f of await fotosDe(c.id)) {
        if (f.grupo.startsWith(`04_PONTOS/${pastaPonto(p)}/`)) await pedido(loja("fotos", "readwrite").delete(f.id));
      }
      c.pontos = c.pontos.filter((x) => x !== p);
      await salvar(c);
      ir(c.id, "pontos");
    }, "perigo"),
  ];
}

async function telaExportar(c) {
  const fotos = await fotosDe(c.id), pend = [];
  for (const [k, r] of F_CLIENTE) if (r.endsWith("*") && !c.cliente[k]) pend.push(`Cliente: ${r.slice(0, -2)}`);
  for (const [k, r] of F_CLIMA) if (r.endsWith("*") && !c.campo[k]) pend.push(`Clima: ${r.slice(0, -2)}`);
  if (c.campo["Houve chuva?"] === "Sim" || c.campo["Houve trovoada?"] === "Sim") pend.push("Não é permitido medir com chuva ou trovoada.");
  if (!c.fontes.length) pend.push("Nenhuma fonte sonora descrita.");
  if (c.cliente["Receptores sensíveis próximos?"] === "Sim" && !c.receptores.length) pend.push("Receptores sensíveis não descritos.");
  if (!fotos.some((f) => f.grupo === "05_IMAGENS/mapa")) pend.push("Sem mapa (pode ser incluído no computador).");
  let medidas = 0;
  for (const p of c.pontos) for (const periodo of PERIODOS) {
    if (!p.medicoes[periodo].data) continue;
    medidas++;
    const rot = `${nomePonto(p)} ${periodo.toLowerCase()}`;
    const falta = faltasMedicao(p, periodo, fotos);
    if (falta.length) pend.push(`${rot}: falta ${falta.join(", ")}`);
    for (const [t, grave] of avisosMedicao(c, p, periodo)) if (grave) pend.push(`${rot}: ${t}`);
    const a = c.ajustes[periodo], d = difAjuste(a);
    if (d === null) pend.push(`Ajuste ${periodo.toLowerCase()} incompleto.`);
    else if (d > 0.5) pend.push(`Ajuste ${periodo.toLowerCase()} acima de 0,5 dB.`);
  }
  if (!medidas) pend.push("Nenhuma medição registrada.");
  const arquivo = await exportar(c);
  const podeEnviar = navigator.canShare?.({ files: [arquivo] });
  return ["Conferir e exportar",
    ...(pend.length ? [...new Set(pend)].map((t) => aviso(t)) : [el("p", {}, "Nenhuma pendência de campo.")]),
    el("p", {}, `${medidas} medição(ões), ${fotos.length} foto(s), ${br(arquivo.size / 1048576)} MB. Você pode exportar mesmo com pendências.`),
    podeEnviar ? botao("Enviar (OneDrive, e-mail...)", () => navigator.share({ files: [arquivo] }).catch(() => {})) : null,
    botao("Baixar o arquivo .zip", () => baixar(arquivo), podeEnviar ? "secundario" : ""),
  ];
}

// coletas feitas na primeira versão: leva área, tempos e coordenadas para o lugar novo
function migrar(c) {
  for (const p of c.pontos) {
    c.cliente["Tipo de área"] ||= p.area || "";
    for (const m of Object.values(p.medicoes)) {
      c.cliente["Tempo de integração T (min)"] ||= m.integracao || "";
      c.cliente["Tempo de medição (min)"] ||= m.duracao && num(m.duracao) > 0 ? m.duracao : "";
      p.lat ||= m.lat || "";
      p.lon ||= m.lon || "";
    }
  }
}

// ---------- rotas ----------
let vez = 0;
async function desenhar() {
  const minha = ++vez;
  const [id, secao, n, periodo] = location.hash.slice(1).split("/").map(decodeURIComponent);
  const rolagem = window.scrollY;
  urls.forEach(URL.revokeObjectURL);
  urls = [];
  const c = id ? await pedido(loja("coletas").get(id)) : null;
  if (c) migrar(c);
  const redesenhar = () => desenhar();
  let r;
  if (!c) r = await inicio();
  else if (secao === "cliente") r = ["Cliente", ...campos(F_CLIENTE, c.cliente, () => salvar(c))];
  else if (secao === "equipamentos") {
    r = ["Equipamentos", el("p", {}, "Copie exatamente como está nos certificados."),
      el("div", { class: "bloco" }, el("strong", {}, "Sonômetro"), ...campos(F_SONOMETRO, c.equipamentos[0], () => salvar(c))),
      el("div", { class: "bloco" }, el("strong", {}, "Calibrador acústico"), ...campos(F_CALIBRADOR, c.equipamentos[1], () => salvar(c)))];
  } else if (secao === "clima") r = ["Condições ambientais", ...campos(F_CLIMA, c.campo, () => salvar(c))];
  else if (secao === "ajustes") r = await ajustes(c, redesenhar);
  else if (secao === "fontes") r = listaEditavel(c, "fontes", F_FONTE, "fonte", "Fontes sonoras", redesenhar);
  else if (secao === "receptores") r = listaEditavel(c, "receptores", F_RECEPTOR, "receptor", "Receptores", redesenhar);
  else if (secao === "imagens") {
    r = ["Mapa e logo", await galeria(c, "05_IMAGENS/mapa", "Mapa com os pontos", redesenhar),
      await galeria(c, "05_IMAGENS/logo", "Logo do cliente", redesenhar)];
  } else if (secao === "pontos") r = await pontos(c);
  else if (secao === "ponto" && c.pontos.some((p) => p.n === Number(n))) {
    r = await ponto(c, c.pontos.find((p) => p.n === Number(n)), periodo, redesenhar);
  } else if (secao === "exportar") r = await telaExportar(c);
  else r = await menu(c);
  if (minha !== vez) return;
  const [titulo, ...filhos] = r;
  const mesma = tela.dataset.rota === location.hash;
  tela.dataset.rota = location.hash;
  document.getElementById("titulo").textContent = titulo;
  document.getElementById("voltar").style.visibility = c ? "visible" : "hidden";
  tela.replaceChildren(...filhos.filter(Boolean));
  window.scrollTo(0, mesma ? rolagem : 0);
}

document.getElementById("voltar").addEventListener("click", () => {
  const [id, secao] = location.hash.slice(1).split("/");
  if (secao === "ponto") ir(id, "pontos");
  else if (secao) ir(id);
  else ir("");
});

(async () => {
  db = await abrir();
  navigator.storage?.persist?.();
  window.addEventListener("hashchange", desenhar);
  await desenhar();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
