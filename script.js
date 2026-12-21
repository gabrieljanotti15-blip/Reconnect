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
    fotosDe(a.pasta).then(ids => ids[0] && capa.prepend(foto(ids[0], 600)));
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
  img.referrerPolicy = "no-referrer"; img.alt = "";
  img.onerror = () => img.remove();
  img.src = `https://drive.google.com/thumbnail?id=${id}&sz=w${largura}`;
  return img;
}
let relogio;
async function passarFotos() {
  const ids = (await Promise.all(albuns.slice(0, 4).map(a => fotosDe(a.pasta))))
    .flatMap(l => l.slice(0, 4));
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
function abrir(a) {
  $("titulo").textContent = a.nome;
  $("previa").src = a.pasta ? "https://drive.google.com/embeddedfolderview?id=" + a.pasta + "#grid" : "about:blank";
  $("drive").href = "https://drive.google.com/drive/folders/" + a.pasta;
  $("partilhar").textContent = "Copiar link";
  $("visor").showModal();
}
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
  desenhar(); passarFotos();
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
lerChave().then(carregar);
