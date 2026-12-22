// COLE AQUI os dados do seu projeto Supabase (nunca use a chave secreta / service_role)
const SUPABASE_URL = "https://sefuzyfihyfmakghmbww.supabase.co";
const SUPABASE_CHAVE = "sb_publishable_ehIXc66HryE4_NdOZ4tIrg_qQWGKEct";


const $ = id => document.getElementById(id);
const db = SUPABASE_URL.startsWith("http") ? supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE) : null;
let albuns = [], logado = false, senhaAdmin = "";

function el(tag, texto, classe) {
  const e = document.createElement(tag);
  e.textContent = texto; e.className = classe || "";
  return e;
}
async function excluir(botao, id) {
  if (botao.textContent !== "Confirmar") return botao.textContent = "Confirmar";
  const {data, error} = await db.rpc("excluir", {senha: senhaAdmin, alvo: id});
  $("msg").textContent = error || !data ? "Não foi possível excluir." : "Álbum excluído.";
  carregar();
}
function listarAdmin() {
  $("tabAlbuns").textContent = "Álbuns (" + albuns.length + ")";
  if (!albuns.length) return $("meus").replaceChildren(el("p", "Nenhum álbum publicado ainda.", "vazio"));
  $("meus").replaceChildren(...albuns.map(a => {
    const linha = el("div", "", "linha"), x = el("button", "Excluir");
    x.onclick = () => excluir(x, a.id);
    linha.append(el("span", a.nome[0].toUpperCase(), "ini"), el("span", a.nome, "nomeLinha"), x);
    return linha;
  }));
}
async function lerChave() {
  if (!db) return;
  const {data} = await db.from("config").select("valor").eq("nome", "google").maybeSingle();
  GOOGLE_CHAVE = data ? data.valor : "";
  $("api").value = GOOGLE_CHAVE;
}
function desenhar() {
  parado(giros);
  listarAdmin();
  const t = $("busca").value.trim().toLowerCase();
  const vistos = albuns.filter(a => a.nome.toLowerCase().includes(t));
  $("aviso").textContent = vistos.length ? "" : "Nenhum álbum por aqui ainda.";
  $("contagem").textContent = albuns.length + (albuns.length === 1 ? " álbum" : " álbuns");
  $("lista").replaceChildren(...vistos.map(a => {
    const card = el("article", ""), capa = el("button", "", "capa");
    capa.setAttribute("aria-label", "Ver fotos de " + a.nome);
    capa.onclick = () => abrir(a);
    capa.append(el("span", a.nome[0].toUpperCase(), "letra"), el("span", "", "sombra"), el("span", a.nome, "nome"), el("span", "Ver fotos →", "ver"));
    fotosDe(a.pasta).then(ids => girar(capa, ids.slice(0, 6), 600, giros));
    card.append(capa);
    return card;
  }));
}
// Chave de API do Google, restrita à Drive API e ao endereço do seu site
let GOOGLE_CHAVE = ""; // salva pelo painel admin
const cache = {};
function fotosDe(pasta) {
  if (!pasta || !GOOGLE_CHAVE) return Promise.resolve([]);
  const q = encodeURIComponent(`'${pasta}' in parents and mimeType contains 'image/' and trashed=false`);
  return cache[pasta] ||= fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=12&fields=files(id)&key=${GOOGLE_CHAVE}`)
    .then(r => r.ok ? r.json() : {files: []})
    .then(d => d.files.map(f => f.id), () => []);
}
function foto(id, largura) {
  const img = document.createElement("img");
  img.referrerPolicy = "no-referrer"; img.alt = ""; img.dataset.id = id;
  img.onerror = () => img.remove();
  img.src = `https://drive.google.com/thumbnail?id=${id}&sz=w${largura}`;
  return img;
}
let relogio;
async function passarFotos() {
  const ids = (await Promise.all(albuns.map(a => fotosDe(a.pasta)))).flatMap(l => l.slice(0, 6));
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  ids.splice(14);
  clearInterval(relogio);
  if (!ids.length) return;
  const painel = document.querySelector(".painel");
  painel.replaceChildren(...ids.map(id => foto(id, 1000)));
  let i = 0;
  const trocar = () => [...painel.children].forEach((f, n, todas) => f.classList.toggle("ativa", n === i % todas.length));
  trocar();
  relogio = setInterval(() => { i++; trocar(); }, 3500);
}
async function carregar() {
  if (!db) { albuns = [{id: 1, nome: "Álbum de exemplo", pasta: ""}]; return desenhar(); }
  const {data, error} = await db.from("albuns").select("*").order("criado_em", {ascending: false});
  if (error) return $("aviso").textContent = "Não foi possível carregar. Atualize a página.";
  albuns = data; desenhar(); passarFotos();
}
const giros = [], girosBanner = [];
const parado = lista => lista.splice(0).forEach(g => { clearTimeout(g); clearInterval(g); });
function girar(caixa, ids, largura, lista) {
  if (!ids.length) return;
  const imgs = ids.map(id => foto(id, largura));
  caixa.prepend(...imgs);
  imgs[0].classList.add("ativa");
  if (imgs.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  lista.push(setTimeout(() => lista.push(setInterval(() => {
    const v = imgs.filter(m => m.isConnected);
    if (v.length < 2) return;
    const i = v.findIndex(m => m.classList.contains("ativa"));
    if (i >= 0) v[i].classList.remove("ativa");
    v[(i + 1) % v.length].classList.add("ativa");
  }, 3000)), Math.random() * 2500));
}
const listas = {}, erros = {};
function motivo(pasta) {
  if (!GOOGLE_CHAVE) return "Falta salvar a chave do Google em Ajustes.";
  const e = erros[pasta];
  if (!e) return "A pasta não tem fotos direto nela (ou só tem subpastas).";
  const m = (e.message || "") + JSON.stringify(e.errors || []) + (e.status || "");
  if (/API key not valid|keyInvalid|API_KEY_INVALID/i.test(m)) return "A chave do Google é inválida. Copie de novo no Google Cloud.";
  if (/has not been used|accessNotConfigured|SERVICE_DISABLED|is disabled/i.test(m)) return "Ative a Google Drive API no projeto da chave.";
  if (/referer|referrer|IP address|API_KEY_HTTP|API_KEY_IP/i.test(m)) return "A restrição de site da chave não bate com o endereço do site. Para testar, tire a restrição de site.";
  if (e.code === 404 || /not found/i.test(m)) return "Pasta não encontrada. Confira o link e se ela está como Qualquer pessoa com o link.";
  return "Erro do Google (" + (e.code || "?") + "): " + (e.message || "sem detalhes");
}
function listarFotos(pasta) {
  if (!pasta || !GOOGLE_CHAVE) return Promise.resolve([]);
  return listas[pasta] ||= (async () => {
    const q = encodeURIComponent(`'${pasta}' in parents and mimeType contains 'image/' and trashed=false`);
    const tudo = []; let token = "";
    try {
      do {
        const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=200&orderBy=name&fields=nextPageToken,files(id,name)&key=${GOOGLE_CHAVE}${token && "&pageToken=" + token}`);
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { erros[pasta] = d.error || {code: r.status}; break; }
        tudo.push(...d.files); token = d.nextPageToken || "";
      } while (token && tudo.length < 400);
    } catch (e) { erros[pasta] = {message: "sem conexão com o Google"}; }
    if (!tudo.length) delete listas[pasta];
    else delete erros[pasta];
    return tudo;
  })();
}
const arquivo = f => `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&key=${GOOGLE_CHAVE}`;
function salvarArquivo(blob, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
let atual = null, fotosAtuais = [], posicao = 0;
function verFoto(i) {
  posicao = (i + fotosAtuais.length) % fotosAtuais.length;
  const f = fotosAtuais[posicao];
  $("lbImg").src = `https://drive.google.com/thumbnail?id=${f.id}&sz=w1600`;
  $("lbImg").referrerPolicy = "no-referrer";
  $("lbNome").textContent = f.name;
  atualizarSel();
  if (!$("lightbox").open) $("lightbox").showModal();
}
const escolhidas = new Set();
const formato = () => $("formato").value;
const cg = {
  abrir(titulo) {
    $("cgTitulo").textContent = titulo; $("cgTexto").textContent = "";
    $("cgDica").textContent = "Não feche esta página."; $("cgBarra").style.width = "0";
    $("cgBarra").classList.remove("indeterminada"); $("carregando").className = "";
    $("cgCancelar").hidden = false; $("cgFechar").hidden = $("cgDrive").hidden = true;
    $("cgDrive").href = $("drive").href;
    if (!$("carregando").open) $("carregando").showModal();
  },
  texto(t) { $("cgTexto").textContent = t; },
  prog(p) { $("cgBarra").classList.remove("indeterminada"); $("cgBarra").style.width = Math.round(p * 100) + "%"; },
  indet() { $("cgBarra").classList.add("indeterminada"); },
  fim(titulo, texto, estado) {
    $("cgTitulo").textContent = titulo; $("cgTexto").textContent = texto; $("cgDica").textContent = "";
    $("cgBarra").classList.remove("indeterminada"); $("cgBarra").style.width = estado === "erro" ? "0" : "100%";
    $("carregando").className = estado;
    $("cgCancelar").hidden = true; $("cgFechar").hidden = false; $("cgDrive").hidden = estado !== "erro";
    if (estado === "ok") setTimeout(() => { if ($("carregando").classList.contains("ok")) $("carregando").close(); }, 2500);
  }
};
let controle = null;
const abortou = () => new DOMException("Cancelado", "AbortError");
async function buscarFoto(f, sinal) {
  let motivoErro = "";
  try {
    const r = await fetch(arquivo(f), {signal: sinal});
    if (r.ok) return {blob: await r.blob(), reduzida: false};
    motivoErro = "erro " + r.status;
  } catch (e) { if (e.name === "AbortError") throw e; motivoErro = "o navegador bloqueou o acesso"; }
  try {
    const r = await fetch(`https://lh3.googleusercontent.com/d/${f.id}=w4000`, {signal: sinal});
    if (r.ok) return {blob: await r.blob(), reduzida: true};
  } catch (e) { if (e.name === "AbortError") throw e; }
  throw new Error(motivoErro);
}
async function converter(origem, tipo) {
  const img = await createImageBitmap(origem);
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext("2d");
  if (tipo !== "image/png") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0); img.close();
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error("falha")), tipo, 0.92));
}
async function preparar(f, fmt, sinal, aoConverter) {
  let {blob: original, reduzida} = await buscarFoto(f, sinal);
  let blob = original, nome = f.name, convertida = fmt === "original", falhaConv = false;
  if (!convertida) {
    aoConverter();
    const tipo = fmt === "png" ? "image/png" : "image/jpeg";
    try {
      try { blob = await converter(original, tipo); }
      catch (e) {
        // HEIC, TIFF ou foto grande demais: o Drive entrega uma versão que o navegador abre
        const r = await fetch(`https://lh3.googleusercontent.com/d/${f.id}=s4000`, {signal: sinal});
        if (!r.ok) throw e;
        blob = await converter(await r.blob(), tipo); reduzida = true;
      }
      nome = nome.replace(/\.[^.]+$/, "") + "." + fmt; convertida = true;
    } catch (e) { if (e.name === "AbortError") throw e; falhaConv = true; }
  }
  return {blob, nome, reduzida, falhaConv};
}
async function baixarLista(lista) {
  if (!lista.length) return;
  const fmt = formato(), ext = fmt.toUpperCase(), n = lista.length;
  controle = new AbortController();
  const sinal = controle.signal;
  cg.abrir(n === 1 ? "Preparando sua foto" : `Preparando ${n} fotos`);
  $("baixarTudo").disabled = $("lbBaixar").disabled = true;
  let falhas = 0, mantidas = 0, reduzidas = 0, erro = "";
  try {
    const zip = n > 1 && typeof JSZip !== "undefined" ? new JSZip() : null;
    if (n > 1 && !zip) throw new Error("o gerador de ZIP não carregou. Atualize a página");
    for (const [i, f] of lista.entries()) {
      if (sinal.aborted) throw abortou();
      cg.texto(n === 1 ? "Baixando a foto…" : `Foto ${i + 1} de ${n}: baixando…`);
      n === 1 ? cg.indet() : cg.prog(0.9 * i / n);
      try {
        const p = await preparar(f, fmt, sinal, () => cg.texto(n === 1 ? `Convertendo para ${ext}…` : `Foto ${i + 1} de ${n}: convertendo para ${ext}…`));
        if (sinal.aborted) throw abortou();
        if (p.falhaConv) mantidas++;
        if (p.reduzida) reduzidas++;
        zip ? zip.file(String(i + 1).padStart(3, "0") + "-" + p.nome, p.blob) : salvarArquivo(p.blob, p.nome);
      } catch (e) { if (e.name === "AbortError") throw e; falhas++; erro = e.message; }
    }
    if (falhas === n) return cg.fim("Não foi possível baixar", `O Google recusou o download (${erro}). Se você é da liderança, confira a chave e a Drive API em Ajustes.`, "erro");
    if (zip) {
      cg.texto("Montando o arquivo ZIP…");
      const blob = await zip.generateAsync({type: "blob", compression: "STORE"}, m => cg.prog(0.9 + 0.1 * m.percent / 100));
      salvarArquivo(blob, atual.nome.replace(/[^\w-]+/g, "_") + ".zip");
    }
    const avisos = [];
    if (falhas) avisos.push(`${falhas} foto(s) não baixaram.`);
    if (mantidas) avisos.push(`${mantidas} não puderam ser convertidas e vieram no formato original.`);
    if (reduzidas) avisos.push(`${reduzidas} vieram em tamanho reduzido.`);
    cg.fim(avisos.length ? "Pronto, com avisos" : "Pronto!", avisos.join(" ") || (n === 1 ? "A foto foi salva no seu aparelho." : "O ZIP foi salvo no seu aparelho."), avisos.length ? "erro" : "ok");
    if (avisos.length) $("cgDrive").hidden = true;
  } catch (e) {
    if (e.name === "AbortError") $("carregando").close();
    else cg.fim("Não foi possível baixar", e.message[0].toUpperCase() + e.message.slice(1) + ".", "erro");
  } finally { $("baixarTudo").disabled = !escolhidas.size; $("lbBaixar").disabled = false; controle = null; }
}
function atualizarSel() {
  document.querySelectorAll(".tile").forEach(t => {
    const on = escolhidas.has(t.dataset.id);
    t.classList.toggle("sel", on);
    t.querySelector(".marca").setAttribute("aria-pressed", on);
  });
  const n = escolhidas.size;
  $("contSel").textContent = n + (n === 1 ? " selecionada" : " selecionadas");
  $("baixarTudo").disabled = !n;
  $("baixarTudo").textContent = n ? `Baixar (${n})` : "Baixar";
  $("selTodas").textContent = n === fotosAtuais.length && n ? "Limpar seleção" : "Selecionar todas";
  const f = fotosAtuais[posicao];
  if (f) $("lbSel").textContent = escolhidas.has(f.id) ? "✓ Selecionada" : "Selecionar";
}
function alternar(id) { escolhidas.has(id) ? escolhidas.delete(id) : escolhidas.add(id); atualizarSel(); }
let tocando = null;
function parar() { clearInterval(tocando); tocando = null; $("lbPlay").textContent = "▶ Reproduzir"; }
async function abrir(a) {
  atual = a; fotosAtuais = [];
  parado(girosBanner); $("capaAlbum").replaceChildren(); $("capaAlbum").hidden = $("avisoVisor").hidden = true;
  $("titulo").textContent = a.nome;
  $("grade").hidden = $("barraSel").hidden = $("previa").hidden = true;
  escolhidas.clear();
  $("grade").replaceChildren(); $("progresso").textContent = "";
  $("drive").href = "https://drive.google.com/drive/folders/" + a.pasta;
  $("partilhar").textContent = "Copiar link";
  $("visor").showModal();
  const fotos = await listarFotos(a.pasta);
  if (atual !== a) return;
  if (!fotos.length) {
    $("avisoVisor").textContent = logado ? "Aviso para a liderança: " + motivo(a.pasta) : "Mostrando a prévia simples do Drive. Tente de novo mais tarde para selecionar e baixar fotos.";
    $("avisoVisor").hidden = false;
    $("previa").src = a.pasta ? "https://drive.google.com/embeddedfolderview?id=" + a.pasta + "#grid" : "about:blank";
    $("previa").hidden = false;
    return;
  }
  fotosAtuais = fotos;
  $("grade").replaceChildren(...fotos.map((f, i) => {
    const t = el("div", "", "tile"), ab = el("button", "", "abre"), mk = el("button", "✓", "marca");
    ab.append(foto(f.id, 400));
    ab.setAttribute("aria-label", "Abrir foto " + (i + 1)); ab.onclick = () => verFoto(i);
    mk.setAttribute("aria-label", "Selecionar foto " + (i + 1)); mk.onclick = () => alternar(f.id);
    t.dataset.id = f.id; t.append(ab, mk);
    return t;
  }));
  $("grade").hidden = $("barraSel").hidden = $("capaAlbum").hidden = false;
  girar($("capaAlbum"), fotos.slice(0, 10).map(f => f.id), 1000, girosBanner);
  atualizarSel();
}
$("capaAlbum").onclick = () => {
  const ativa = $("capaAlbum").querySelector(".ativa"), i = ativa ? fotosAtuais.findIndex(f => f.id === ativa.dataset.id) : 0;
  verFoto(Math.max(0, i));
};
$("visor").onclose = () => parado(girosBanner);
$("selTodas").onclick = () => {
  const todas = escolhidas.size === fotosAtuais.length;
  escolhidas.clear();
  if (!todas) fotosAtuais.forEach(f => escolhidas.add(f.id));
  atualizarSel();
};
$("baixarTudo").onclick = () => baixarLista(fotosAtuais.filter(f => escolhidas.has(f.id)));
const sincFormato = origem => {
  $("formato").value = $("formatoLb").value = origem.value;
  $("lbBaixar").textContent = formato() === "original" ? "Baixar foto" : "Baixar foto (" + formato().toUpperCase() + ")";
};
$("formato").onchange = () => sincFormato($("formato"));
$("formatoLb").onchange = () => sincFormato($("formatoLb"));
$("cgCancelar").onclick = () => controle && controle.abort();
$("cgFechar").onclick = () => $("carregando").close();
$("carregando").oncancel = e => { e.preventDefault(); controle ? controle.abort() : $("carregando").close(); };
$("lbAnt").onclick = () => { parar(); verFoto(posicao - 1); };
$("lbProx").onclick = () => { parar(); verFoto(posicao + 1); };
$("lbBaixar").onclick = () => baixarLista([fotosAtuais[posicao]]);
$("lbSel").onclick = () => alternar(fotosAtuais[posicao].id);
$("lbPlay").onclick = () => {
  if (tocando) return parar();
  $("lbPlay").textContent = "⏸ Pausar";
  tocando = setInterval(() => verFoto(posicao + 1), 3000);
};
$("lightbox").onclose = parar;
$("lightbox").onkeydown = e => { if (e.key === "ArrowLeft") { parar(); verFoto(posicao - 1); } if (e.key === "ArrowRight") { parar(); verFoto(posicao + 1); } };
function sessao(ativa) {
  logado = ativa; $("login").hidden = ativa; $("form").hidden = !ativa; desenhar();
}
document.querySelectorAll(".abas button[data-aba]").forEach(b => b.onclick = () => {
  document.querySelectorAll(".abas button[data-aba]").forEach(x => x.setAttribute("aria-selected", x === b));
  document.querySelectorAll(".aba").forEach(a => a.hidden = a.id !== "aba-" + b.dataset.aba);
  $("msg").textContent = "";
});
$("busca").oninput = desenhar;
$("partilhar").onclick = () => navigator.clipboard.writeText($("drive").href).then(() => $("partilhar").textContent = "Link copiado!");
$("senha").onkeydown = e => { if (e.key === "Enter") $("entrar").click(); };
$("abrirAdmin").onclick = () => $("admin").showModal();
$("entrar").onclick = async () => {
  if (!db) return $("msg").textContent = "Configure o Supabase primeiro.";
  const senha = $("senha").value;
  $("msg").textContent = "Entrando…";
  const {error} = await db.rpc("entrar", {senha});
  $("msg").textContent = error ? (error.message.includes("Senha") ? "Senha incorreta." : "Erro no banco. Rode o banco.sql.") : "";
  if (error) return;
  senhaAdmin = senha; $("senha").value = ""; sessao(true);
};
$("salvarApi").onclick = async () => {
  const valor = $("api").value.trim();
  const {error} = await db.rpc("salvar_chave", {senha: senhaAdmin, valor});
  $("msg").textContent = error ? "Não foi possível salvar. Rode o banco.sql." : "Chave salva!";
  if (error) return;
  GOOGLE_CHAVE = valor;
  Object.keys(cache).forEach(k => delete cache[k]);
  Object.keys(listas).forEach(k => delete listas[k]);
  desenhar(); passarFotos();
  if (albuns.length) {
    const n = (await listarFotos(albuns[0].pasta)).length;
    $("msg").textContent = n ? `Chave salva! Encontrei ${n} foto(s) em "${albuns[0].nome}".` : "Chave salva, mas: " + motivo(albuns[0].pasta);
  }
};
$("testarApi").onclick = async () => {
  GOOGLE_CHAVE = $("api").value.trim();
  if (!albuns.length) return $("diag").replaceChildren(el("p", "Publique um álbum primeiro para testar.", "dica"));
  $("diag").replaceChildren(el("p", "Testando…", "dica"));
  Object.keys(listas).forEach(k => delete listas[k]);
  const linhas = [];
  for (const a of albuns) {
    const f = await listarFotos(a.pasta);
    linhas.push(el("p", a.nome + ": " + (f.length ? f.length + " foto(s) encontradas ✓" : motivo(a.pasta)), "dica"));
  }
  $("diag").replaceChildren(...linhas);
};
$("sair").onclick = () => { senhaAdmin = ""; sessao(false); };
$("publicar").onclick = async () => {
  const nome = $("nome").value.trim(), m = $("link").value.match(/(?:folders\/|[?&]id=)([\w-]{10,})/);
  if (!nome || !m) return $("msg").textContent = "Informe o nome e o link de uma pasta do Drive.";
  $("msg").textContent = "Publicando…";
  const {error} = await db.rpc("publicar", {senha: senhaAdmin, nome, pasta: m[1]});
  $("msg").textContent = error ? "Não foi possível publicar. Rode o banco.sql." : "Publicado!";
  if (!error) { $("nome").value = $("link").value = ""; carregar(); }
};
// ===== Eventos =====
let eventos = [];
function urlOk(v) {
  v = v.trim().replace(/^http:\/\//i, "https://");
  if (!v) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v;
  return /^https:\/\/[^\s]+\.[^\s]+$/i.test(v) ? v : "";
}
function imagemDe(link) {
  link = link.trim();
  const d = link.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/);
  return d ? `https://drive.google.com/thumbnail?id=${d[1]}&sz=w1200` : urlOk(link);
}
function quando(e) {
  const dia = e.data_evento ? new Date(e.data_evento + "T12:00:00").toLocaleDateString("pt-BR", {weekday: "long", day: "numeric", month: "long"}) : "";
  return [dia, e.horario].filter(Boolean).join(" · ");
}
function abrirFlyer(e) {
  $("flyerImg").referrerPolicy = "no-referrer";
  $("flyerImg").src = e.flyer;
  $("flyerTitulo").textContent = e.titulo;
  $("flyerInsc").hidden = !e.inscricao;
  if (e.inscricao) $("flyerInsc").href = e.inscricao;
  $("flyerDlg").showModal();
}
function cartaoEvento(e) {
  const card = el("article", "", "evento"), capa = el("button", "", "flyerbtn");
  const q = quando(e);
  if (e.flyer) {
    const img = document.createElement("img");
    img.src = e.flyer; img.alt = ""; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
    img.onerror = () => { img.remove(); capa.classList.add("semfoto"); };
    capa.append(img);
    capa.onclick = () => abrirFlyer(e);
    capa.setAttribute("aria-label", "Ampliar flyer de " + e.titulo);
  } else { capa.disabled = true; capa.classList.add("semfoto"); }
  if (q) capa.append(el("span", q, "data"));
  if (!e.flyer && !q) capa.hidden = true;
  const corpo = el("div", "", "corpo");
  corpo.append(el("h3", e.titulo));
  if (e.descricao) corpo.append(el("p", e.descricao));
  const botoes = el("div", "", "botoes");
  if (e.inscricao) {
    const a = el("a", "Inscreva-se", "botao");
    a.href = e.inscricao; a.target = "_blank"; a.rel = "noopener noreferrer";
    botoes.append(a);
  }
  if (e.flyer) { const v = el("button", "Ver flyer", "suave"); v.onclick = () => abrirFlyer(e); botoes.append(v); }
  if (botoes.children.length) corpo.append(botoes);
  card.append(capa, corpo);
  return card;
}
function desenharEventos() {
  const hoje = new Date().toLocaleDateString("sv-SE");
  const ativos = eventos.filter(e => !e.data_evento || e.data_evento >= hoje);
  $("eventos").hidden = $("linkEventos").hidden = !ativos.length;
  $("listaEventos").replaceChildren(...ativos.map(cartaoEvento));
  $("tabEventos").textContent = "Eventos (" + eventos.length + ")";
  $("meusEventos").replaceChildren(...(eventos.length ? eventos.map(e => {
    const linha = el("div", "", "linha"), x = el("button", "Excluir"), nome = el("span", e.titulo, "nomeLinha");
    if (e.data_evento && e.data_evento < hoje) nome.append(el("span", "encerrado", "tag"));
    x.onclick = async () => {
      if (x.textContent !== "Confirmar") return x.textContent = "Confirmar";
      const {data, error} = await db.rpc("excluir_evento", {senha: senhaAdmin, alvo: e.id});
      $("msg").textContent = error || !data ? "Não foi possível excluir o evento." : "Evento excluído.";
      carregarEventos();
    };
    linha.append(el("span", e.titulo[0].toUpperCase(), "ini"), nome, x);
    return linha;
  }) : [el("p", "Nenhum evento publicado ainda.", "vazio")]));
}
async function carregarEventos() {
  if (!db) return;
  const {data, error} = await db.from("eventos").select("*").order("data_evento", {ascending: true, nullsFirst: false});
  if (error) return;
  eventos = data; desenharEventos();
}
$("publicarEv").onclick = async () => {
  const titulo = $("evTitulo").value.trim(), insc = urlOk($("evInsc").value), flyer = imagemDe($("evFlyer").value);
  if (!titulo) return $("msg").textContent = "Informe o nome do evento.";
  if ($("evInsc").value.trim() && !insc) return $("msg").textContent = "O link de inscrição precisa ser um endereço de site.";
  if ($("evFlyer").value.trim() && !flyer) return $("msg").textContent = "O link do flyer precisa ser de uma imagem ou de uma foto do Drive.";
  if (!insc && !flyer) return $("msg").textContent = "Coloque o link de inscrição, o flyer, ou os dois.";
  $("msg").textContent = "Publicando…";
  const {error} = await db.rpc("publicar_evento", {senha: senhaAdmin, titulo, data_evento: $("evData").value || null,
    horario: $("evHora").value.trim(), descricao: $("evDesc").value.trim(), flyer, inscricao: insc});
  $("msg").textContent = error ? "Não foi possível publicar. Rode o eventos.sql no Supabase." : "Evento publicado!";
  if (!error) { ["evTitulo", "evData", "evHora", "evDesc", "evFlyer", "evInsc"].forEach(i => $(i).value = ""); carregarEventos(); }
};
lerChave().then(carregar).then(carregarEventos);
