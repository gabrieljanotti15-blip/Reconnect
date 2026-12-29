// rode: node teste-ia.js
const assert = require("assert");
const s = require("fs").readFileSync(__dirname + "/ia.js", "utf8");
const semAcento = t => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const entender = eval("(" + s.slice(s.indexOf("function entender"), s.indexOf("// nitidez")) + ")");
const e = (f, nomes = ["Retiro 2026", "Culto"]) => entender(f, nomes);
assert.equal(e("fotos do passeio").acao, "fora");
assert.equal(e("passe as fotos").acao, "apresentar");
assert.equal(e("não baixe nada").acao, "fora");
assert.equal(e("melhores fotos do retiro").album, "Retiro 2026");
assert.equal(e("abrir oculto").album, "");
assert.equal(e("fotos do retiro", ["Retiro 2025", "Retiro 2026"]).duvida, true);
assert.equal(e("escolha as 5 melhores e baixe em JPG").formato, "jpg");
assert.equal(e("escolha as 10 melhores do Retiro 2026").n, 10);
assert.equal(e("quando é o retiro?").acao, "fora");
console.log("ok");
