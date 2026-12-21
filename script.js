// COLE AQUI os dados do seu projeto Supabase (nunca use a chave secreta / service_role)
const SUPABASE_URL = "https://sefuzyfihyfmakghmbww.supabase.co";
const SUPABASE_CHAVE = "sb_publishable_ehIXc66HryE4_NdOZ4tIrg_qQWGKEct";

// E-mail do usuário admin criado no Supabase (fica oculto na tela, só a senha é digitada)
const ADMIN_EMAIL = "admin@gmail.com";

const $ = id => document.getElementById(id);
const db = SUPABASE_URL.startsWith("http") ? supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE) : null;
let albuns = [], logado = false;

function el(tag, texto, classe) {
  const e = document.createElement(tag);
  e.textContent = texto; e.className = classe || "";
  return e;
}
function desenhar() {
  const t = $("busca").value.trim().toLowerCase();
  const vistos = albuns.filter(a => a.nome.toLowerCase().includes(t));
  $("aviso").textContent = vistos.length ? "" : "Nenhum álbum por aqui ainda.";
  $("lista").replaceChildren(...vistos.map(a => {
    const card = el("article", ""), info = el("div", "", "info");
    const capa = el("button", a.nome[0].toUpperCase(), "capa");
    capa.setAttribute("aria-label", "Ver fotos de " + a.nome);
    capa.onclick = () => abrir(a);
    info.append(el("span", a.nome));
    if (logado) {
      const x = el("button", "Remover");
      x.onclick = async () => {
        if (x.textContent === "Remover") return x.textContent = "Confirmar";
        const {error} = await db.from("albuns").delete().eq("id", a.id);
        error ? $("aviso").textContent = "Não foi possível remover." : carregar();
      };
      info.append(x);
    }
    fotosDe(a.pasta).then(ids => ids[0] && capa.append(foto(ids[0], 600)));
    card.append(capa, info);
    return card;
  }));
}
// Chave de API do Google, restrita à Drive API e ao endereço do seu site
const GOOGLE_CHAVE = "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";
const cache = {};
function fotosDe(pasta) {
  if (!pasta || GOOGLE_CHAVE.startsWith("COLE")) return Promise.resolve([]);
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
$("busca").oninput = desenhar;
$("partilhar").onclick = () => navigator.clipboard.writeText($("drive").href).then(() => $("partilhar").textContent = "Link copiado!");
$("senha").onkeydown = e => { if (e.key === "Enter") $("entrar").click(); };
$("abrirAdmin").onclick = () => $("admin").showModal();
$("entrar").onclick = async () => {
  if (!db) return $("msg").textContent = "Configure o Supabase primeiro.";
  const {error} = await db.auth.signInWithPassword({email: ADMIN_EMAIL, password: $("senha").value});
  $("senha").value = "";
  $("msg").textContent = error ? "Senha incorreta." : "";
  if (!error) sessao(true);
};
$("sair").onclick = async () => { await db.auth.signOut(); sessao(false); };
$("publicar").onclick = async () => {
  const nome = $("nome").value.trim(), m = $("link").value.match(/(?:folders\/|[?&]id=)([\w-]{10,})/);
  if (!nome || !m) return $("msg").textContent = "Informe o nome e o link de uma pasta do Drive.";
  const {error} = await db.from("albuns").insert({nome, pasta: m[1]});
  $("msg").textContent = error ? "Não foi possível publicar. Confira o e-mail no SQL." : "Publicado!";
  if (!error) { $("nome").value = $("link").value = ""; carregar(); }
};
carregar().then(() => db && db.auth.getSession()).then(r => r && r.data.session && sessao(true));
