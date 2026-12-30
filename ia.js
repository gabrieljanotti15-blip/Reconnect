// Assistente do site: entende pedidos sobre o Reconnect. Tudo roda no aparelho; nenhuma foto vai para uma IA externa.
const FACEAPI = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@" + "1.7.15";
const semAcento = t => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function entender(frase, nomes) {
  let t = semAcento(frase);
  // o nome mais comprido primeiro, para "Retiro 2026" não virar "Retiro"
  const palavras = x => " " + (semAcento(x).match(/[a-z0-9]+/g) || []).join(" ") + " ";
  const frasePalavras = palavras(t);
  let album = [...nomes].sort((a, b) => b.length - a.length).find(n => frasePalavras.includes(palavras(n))) || "";
  let candidatos = [];
  if (!album) {
    const pontos = nomes.map(nome => {
      const comuns = palavras(nome).trim().split(" ").filter(w => !/^(foto|fotos|album|melhores|todas|todos|evento|eventos|de|do|da)$/.test(w) && frasePalavras.includes(" " + w + " "));
      return {nome, comuns, nota: comuns.some(w => w.length > 3 && !/^\d+$/.test(w)) ? comuns.length : 0};
    });
    const max = Math.max(0, ...pontos.map(x => x.nota)), primeiros = max ? pontos.filter(x => x.nota === max) : [];
    if (primeiros.length === 1) {
      album = primeiros[0].nome;
      // tira o nome da frase para o "1" de "dia 1" não virar quantidade
      for (const w of primeiros[0].comuns) t = t.replace(new RegExp("\\b" + w + "\\b"), " ");
    } else candidatos = primeiros.map(x => x.nome);
  } else t = frasePalavras.replace(palavras(album), " ");
  const formato = (t.match(/\b(png|jpg|jpeg|original)\b/) || [""])[0];
  const n = +(t.match(/\b\d{1,3}\b/) || [0])[0];
  const tem = r => r.test(t);
  const baixar = tem(/\b(baix|download|salva)/);
  const acao =
    tem(/\bnao\b/) ? "fora" :
    tem(/\b(melhor|escolh|bonit|sorri|top\b)/) ? "melhores" :
    tem(/\b(limp|desmarc)/) ? "limpar" :
    baixar ? "baixar" :
    // "selecione 12 fotos" é pedir as 12 melhores
    n && tem(/\b(selecion|separ|marc|peg)/) ? "melhores" :
    tem(/\b(apresenta|slide|reproduz|(passa|passe|passar)\b)/) ? "apresentar" :
    tem(/\b(selecion|marc)/) && tem(/\btod/) ? "todas" :
    tem(/\b(evento|inscri|inscrev|agenda)/) ? "eventos" :
    album ? (tem(/\b(quando|onde|que horas|quanto|como)\b/) ? "fora" : "abrir") :
    tem(/\balbu/) ? "albuns" :
    tem(/\b(oi|ola|ajuda|o que voce|como funciona)\b/) ? "ajuda" : "fora";
  // "todos os álbuns" ou "olhe todos" já é o pedido de escolher as melhores entre todos
  const todosAlbuns = /\btod\w*( os| as)? albu/.test(t) || (/\b(olh|analis|procur)/.test(t) && /\btod[oa]s\b/.test(t));
  const final = todosAlbuns && /^(albuns|fora)$/.test(acao) && !/\b(nao|quais|quantos|list\w*)\b/.test(t) ? "melhores" : acao;
  return {acao: final, album, n, baixar, formato, candidatos, duvida: candidatos.length > 0, todosAlbuns, todas: tem(/\btod/)};
}

// nitidez (variação do laplaciano) e exposição, a partir dos pixels em RGBA
function qualidade(px, w, h) {
  const g = new Float32Array(w * h);
  let luz = 0;
  for (let i = 0; i < g.length; i++) luz += g[i] = .299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2];
  let s = 0, q = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
    s += l; q += l * l; n++;
  }
  return {nitidez: Math.min(1, (q / n - (s / n) ** 2) / 500), luz: 1 - Math.abs(luz / g.length - 128) / 128};
}
// impressão digital 8x8 para não escolher fotos quase iguais
function digital(img) {
  const c = document.createElement("canvas"); c.width = c.height = 8;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data, v = [];
  for (let i = 0; i < 256; i += 4) v.push(d[i] + d[i + 1] + d[i + 2]);
  const media = v.reduce((a, b) => a + b) / 64;
  return v.map(a => a > media);
}
const parecidas = (a, b) => a.filter((v, i) => v !== b[i]).length < 6;

let modelos = null;
function carregarModelos() {
  return modelos ||= new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = FACEAPI + "/dist/face-api.js"; s.onload = ok; s.onerror = no;
    document.head.append(s);
  }).then(() => Promise.all([faceapi.nets.tinyFaceDetector.loadFromUri(FACEAPI + "/model"), faceapi.nets.faceExpressionNet.loadFromUri(FACEAPI + "/model")]))
    .catch(e => { modelos = null; throw e; });
}
const notas = {};
async function avaliar(f) {
  if (notas[f.id]) return notas[f.id];
  const r = await fetch(`https://lh3.googleusercontent.com/d/${f.id}=w800`, {referrerPolicy: "no-referrer", signal: AbortSignal.timeout(20000)});
  if (!r.ok) throw new Error("foto " + r.status);
  const bm = await createImageBitmap(await r.blob());
  const c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height;
  const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(bm, 0, 0); bm.close();
  const {nitidez, luz} = qualidade(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  const rostos = await faceapi.detectAllFaces(c, new faceapi.TinyFaceDetectorOptions({inputSize: 608, scoreThreshold: .4})).withFaceExpressions();
  const sorriso = rostos.length ? rostos.reduce((a, b) => a + b.expressions.happy, 0) / rostos.length : 0;
  return notas[f.id] = {id: f.id, nota: 2 * sorriso + Math.min(rostos.length, 6) / 6 + nitidez + luz, digital: digital(c)};
}

let ocupada = false, parada = false, pendente = "";
function dizer(texto, quem = "bot") {
  const p = el("p", texto, "fala " + quem);
  $("iaConversa").append(p); p.scrollIntoView({block: "nearest"});
  return p;
}
async function abrirAlbum(a) {
  if (!($("visor").open && atual === a && fotosAtuais.length)) {
    $("ia").close();
    if ($("visor").open) $("visor").close();
    await abrir(a);
  }
  return fotosAtuais.length > 0;
}
async function fotosDeTodos(lista = albuns) {
  const porAlbum = await Promise.all(lista.map(a => listarFotos(a.pasta)));
  // shortcut: até 30 fotos espalhadas por álbum para não travar o celular; aumente se ficar rápido
  return porAlbum.flatMap(l => l.filter((_, i) => i % Math.ceil(l.length / 30) === 0));
}
async function melhores(n, baixarDepois, deTodos) {
  const fotos = deTodos || fotosAtuais, album = atual;
  if (!$("ia").open) $("ia").showModal();
  const aviso = dizer("Preparando a análise…");
  try { await carregarModelos(); } catch { aviso.textContent = "Não consegui carregar a IA. Confira a internet e tente de novo."; return; }
  const lista = []; let falhas = 0;
  for (let i = 0; i < fotos.length; i++) {
    if (parada || atual !== album) { aviso.textContent = "Análise cancelada."; return; }
    aviso.textContent = `Olhando a foto ${i + 1} de ${fotos.length}…`;
    try { lista.push(await avaliar(fotos[i])); } catch { falhas++; }
  }
  if (!lista.length) { aviso.textContent = "Não consegui abrir as fotos para analisar. Tente de novo."; return; }
  const top = [];
  for (const f of lista.sort((a, b) => b.nota - a.nota)) {
    if (top.length === (n || 10)) break;
    if (!top.some(o => parecidas(o.digital, f.digital))) top.push(f);
  }
  if (deTodos) {
    // mostra as escolhidas como um álbum temporário, sem pasta no Drive
    listas["ia-melhores"] = Promise.resolve(top.map(t => fotos.find(f => f.id === t.id)));
    $("ia").close(); $("visor").close();
    await abrir({nome: "Melhores dos álbuns", pasta: "ia-melhores"});
    $("drive").hidden = $("partilhar").hidden = true;
  }
  escolhidas.clear(); top.forEach(f => escolhidas.add(f.id)); atualizarSel();
  const fim = `Selecionei ${top.length} foto(s) com mais sorrisos, nitidez e boa luz.` + (falhas ? ` ${falhas} não abriram.` : "");
  aviso.textContent = fim; $("progresso").textContent = fim;
  $("ia").close();
  if (baixarDepois) baixarLista(fotosAtuais.filter(f => escolhidas.has(f.id)));
}
// caixa de seleção de álbuns dentro da conversa
function escolherAlbuns(n, baixarDepois) {
  document.querySelector(".escolha")?.remove();
  const caixa = el("div", "", "fala bot escolha");
  caixa.append(el("strong", "De quais álbuns?"));
  const marcas = albuns.map(a => {
    const linha = el("label", ""), m = document.createElement("input");
    m.type = "checkbox"; m.checked = $("visor").open && atual === a;
    linha.append(m, a.nome); caixa.append(linha);
    return m;
  });
  const botao = el("button", "Escolher melhores");
  botao.type = "button";
  botao.onclick = async () => {
    const marcados = albuns.filter((_, i) => marcas[i].checked);
    if (ocupada || !marcados.length) return;
    ocupada = true; parada = false; caixa.remove();
    dizer(marcados.map(a => a.nome).join(", "), "eu");
    try {
      if (marcados.length === 1) {
        if (!await abrirAlbum(marcados[0])) { $("ia").showModal(); return dizer("Não consegui listar as fotos desse álbum agora."); }
        return await melhores(n, baixarDepois);
      }
      const aviso = dizer("Juntando as fotos dos álbuns…");
      const fotos = await fotosDeTodos(marcados);
      aviso.remove();
      if (!fotos.length) return dizer("Não consegui listar as fotos agora.");
      await melhores(n, baixarDepois, fotos);
    } finally { ocupada = false; }
  };
  caixa.append(botao);
  $("iaConversa").append(caixa); caixa.scrollIntoView({block: "nearest"});
}
async function pedir(frase) {
  frase = frase.trim();
  if (!frase || ocupada) return;
  ocupada = true; parada = false;
  $("iaTexto").value = ""; dizer(frase, "eu");
  try {
    const nomes = albuns.map(a => a.nome);
    let p = entender(frase, nomes), pedido = frase;
    // resposta à pergunta "de qual álbum?"
    const respostaTodos = /\btod[oa]s\b/i.test(frase);
    if (pendente && (respostaTodos || ["abrir", "fora", "albuns"].includes(p.acao))) {
      const junto = pendente + " " + (respostaTodos ? "todos os albuns" : frase), q = entender(junto, nomes);
      if (q.album || q.duvida || q.todosAlbuns) { p = q; pedido = junto; }
    }
    pendente = "";
    // o que a própria pessoa disse, antes da IA completar
    const citou = p.album || p.todosAlbuns;
    // respondeu escrevendo: a caixa antiga sai
    document.querySelector(".escolha")?.remove();
    // a IA conversa; as regras ficam em silêncio, de reserva para os comandos se ela falhar
    const r = await perguntarIa(pedido), ia = r.erro ? null : r;
    if (ia?.resposta) dizer(String(ia.resposta));
    else if (!ia && ["fora", "ajuda", "albuns"].includes(p.acao)) return dizer("A IA não respondeu. " + r.erro);
    if (ia?.acao === "responder" && p.acao !== "melhores") return;
    if (["melhores", "todas", "limpar", "baixar", "apresentar", "abrir"].includes(ia?.acao)) {
      const citado = nomes.includes(ia.album) ? ia.album : "";
      // "escolha e baixe" continua sendo escolher, mesmo que a IA responda só "baixar"
      p = {...p, acao: p.acao === "melhores" ? p.acao : ia.acao, album: citado || p.album, duvida: p.duvida && !citado,
        todosAlbuns: p.todosAlbuns || ia.album === "todos",
        n: Math.min(Math.max(parseInt(ia.n) || 0, 0), 100) || p.n, formato: ["png", "jpg"].includes(ia.formato) ? ia.formato : p.formato};
    }
    if (p.acao === "fora" || p.acao === "ajuda" || p.acao === "albuns") return;
    if (p.acao === "melhores" && !citou && albuns.length > 1) { pendente = pedido; return escolherAlbuns(p.n, p.baixar); }
    if (p.todosAlbuns && p.acao === "melhores") {
      const aviso = dizer("Juntando as fotos de todos os álbuns…");
      const todas = await fotosDeTodos();
      aviso.remove();
      if (!todas.length) return dizer("Não consegui listar as fotos agora.");
      return await melhores(p.n, p.baixar, todas);
    }
    if (p.todosAlbuns && p.acao === "baixar") return dizer("Não dá para baixar todos os álbuns de uma vez.");
    if (p.acao === "eventos") {
      const hoje = new Date().toLocaleDateString("sv-SE");
      const ativos = eventos.filter(e => !e.data_evento || e.data_evento >= hoje);
      if (!ativos.length) return dizer("Não há eventos publicados no momento.");
      ativos.forEach(e => dizer([e.titulo, quando(e)].filter(Boolean).join(": ")));
      return;
    }
    const a = albuns.find(x => x.nome === p.album) || (!p.duvida && (($("visor").open && atual) || (albuns.length === 1 && albuns[0])));
    if (!a) {
      pendente = pedido;
      // a IA já perguntou; só pergunta aqui se ela não disse nada
      if (!ia?.resposta) dizer("De qual álbum? " + (p.duvida ? p.candidatos : nomes).join(", "));
      return;
    }
    if (!await abrirAlbum(a)) { $("ia").showModal(); return dizer("Não consegui listar as fotos desse álbum agora."); }
    if (p.formato) { $("formato").value = p.formato; sincFormato($("formato")); }
    if (p.acao === "melhores") return await melhores(p.n, p.baixar);
    if (p.acao === "todas" || (p.acao === "baixar" && p.todas)) { escolhidas.clear(); fotosAtuais.forEach(f => escolhidas.add(f.id)); atualizarSel(); }
    if (p.acao === "limpar") { escolhidas.clear(); atualizarSel(); }
    if (p.acao === "baixar") {
      if (!escolhidas.size) { $("ia").showModal(); return dizer('Nenhuma foto selecionada. Peça "baixe todas" ou "escolha as melhores".'); }
      $("ia").close();
      return baixarLista(fotosAtuais.filter(f => escolhidas.has(f.id)));
    }
    $("ia").close();
    if (p.acao === "apresentar") { verFoto(0); if (!tocando) $("lbPlay").click(); }
  } finally { ocupada = false; }
}

$("visor").addEventListener("close", () => $("drive").hidden = $("partilhar").hidden = false);
$("abrirIa").onclick = $("iaNoAlbum").onclick = () => $("ia").showModal();
$("ia").onclose = () => { if (ocupada && !$("visor").open) parada = true; };
$("iaFechar").onclick = () => { parada = true; $("ia").close(); };
$("ia").oncancel = () => parada = true;
$("iaForm").onsubmit = e => { e.preventDefault(); pedir($("iaTexto").value); };
const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Voz) {
  const voz = new Voz(); voz.lang = "pt-BR";
  voz.onresult = e => pedir(e.results[0][0].transcript);
  voz.onerror = e => { if (e.error !== "aborted") dizer("Não consegui ouvir. Libere o microfone ou escreva o pedido."); };
  voz.onend = () => $("iaMic").classList.remove("ouvindo");
  $("iaMic").hidden = false;
  $("iaMic").onclick = () => { try { voz.start(); $("iaMic").classList.add("ouvindo"); } catch { voz.stop(); } };
}

// ===== IA externa (função "ia" do Supabase) =====
async function chamarIa(body) {
  if (!db) return {erro: "Configure o Supabase primeiro."};
  const {data, error} = await db.functions.invoke("ia", {body});
  if (!error) return data;
  const s = error.context?.status;
  return {erro: s === 404 ? 'A função "ia" não existe no Supabase. Crie com esse nome exato e publique.'
    : s === 401 ? 'A função "ia" recusou o acesso. Desligue "Verify JWT" nela.'
    : s ? `A função "ia" deu erro ${s}. Veja os Logs dela no Supabase.`
    : 'Não consegui falar com a função "ia". Confira se ela foi publicada e a internet.'};
}
async function perguntarIa(texto) {
  const historico = [...$("iaConversa").children].slice(-7, -1).map(p => (p.classList.contains("eu") ? "Pessoa: " : "Você: ") + p.textContent);
  const aviso = dizer("…");
  const r = await chamarIa({tipo: "pedido", texto, historico, albuns: albuns.map(a => a.nome),
    eventos: eventos.filter(e => !e.data_evento || e.data_evento >= new Date().toLocaleDateString("sv-SE")).map(e => [e.titulo, e.data_evento, e.horario].filter(Boolean).join(" "))});
  aviso.remove();
  return r;
}
async function adminIa(tipo) {
  const saida = $("iaStatus");
  saida.textContent = "Aguarde…";
  const r = await chamarIa({tipo, senha: senhaAdmin, provedor: $("iaProvedor").value, modelo: $("iaModelo").value, chave: $("iaChave").value});
  if (r.erro) return saida.textContent = r.erro;
  if (typeof (tipo === "testar" ? r.ok : r.temChave) !== "boolean") return saida.textContent = 'A função "ia" está com o código errado. Cole todo o ia-funcao.ts nela e publique de novo.';
  if (tipo === "testar") return saida.textContent = "Funcionando.";
  if (r.provedor) $("iaProvedor").value = r.provedor;
  $("iaModelo").value = r.modelo; $("iaChave").value = "";
  $("iaChave").placeholder = r.temChave ? "Chave salva. Cole outra para trocar." : "Cole a chave aqui";
  saida.textContent = r.temChave ? (tipo === "salvar" ? "Salvo." : "Chave configurada.") : "Nenhuma chave salva ainda.";
}
$("tabIa").addEventListener("click", () => adminIa("status"));
$("iaSalvar").onclick = () => adminIa("salvar");
$("iaTestar").onclick = () => adminIa("testar");
$("sair").addEventListener("click", () => { $("iaChave").value = $("iaModelo").value = ""; $("iaStatus").textContent = ""; });
