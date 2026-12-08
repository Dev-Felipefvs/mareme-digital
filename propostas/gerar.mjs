// Gera a página de proposta da MAREME a partir da ficha do cliente.
//
//   node propostas/gerar.mjs <slug>           -> rascunho de revisão interna (mostra as pendências)
//   node propostas/gerar.mjs <slug> --final   -> versão para o cliente (falha se faltar algum dado)
//
// Lê   propostas/clientes/<slug>.json
// Grava web/proposta/<slug>/index.html  (o layout é o mesmo para todos os clientes;
//       o estilo fica em web/proposta/assets/proposta.css)
//
// Regras do manual (MAREME_APRESENTACAO_COMERCIAL.md) que este script garante:
// - nenhum valor comercial é inventado: campo vazio vira pendência no rascunho e erro na versão final;
// - módulos opcionais sem conteúdo somem da página;
// - parcelas precisam somar o total, e percentuais, 100%;
// - noindex sempre; nada de travessão no texto.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const [slugArg, ...flags] = process.argv.slice(2);
const FINAL = flags.includes("--final");
if (!slugArg) { console.error("Uso: node propostas/gerar.mjs <slug> [--final]"); process.exit(1); }

const fichaPath = join(RAIZ, "propostas", "clientes", `${slugArg}.json`);
const d = JSON.parse(readFileSync(fichaPath, "utf8"));
const { cliente: c, projeto: p, oferta: o, entrega: e } = d;

// ---------- validação ----------
const erros = [];
const pend = [];
const falta = (cond, campo, texto, opcional = false) => { if (cond) pend.push({ campo, texto, opcional }); };
const vazio = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

if (c.slug !== slugArg) erros.push(`slug da ficha (${c.slug}) diferente do nome do arquivo (${slugArg})`);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.slug)) erros.push("slug inválido: use letras minúsculas, números e hífens");
for (const [nome, url] of [["previa_url", p.previa_url], ["portfolio_url", p.portfolio_url], ["instagram_url", c.instagram_url]]) {
  if (url && !/^https:\/\/[^\s]+$/.test(url)) erros.push(`${nome} precisa ser HTTPS`);
}
if (!/^55\d{10,11}$/.test(e.whatsapp_mareme_e164 || "")) erros.push("whatsapp_mareme_e164 precisa ter só dígitos com DDI 55, DDD e número");
for (const img of [p.capa?.desktop, p.capa?.celular]) {
  if (img && !existsSync(join(RAIZ, "web", "proposta", c.slug, img))) erros.push(`imagem da capa não encontrada: ${img}`);
}

falta(!c.objetivo_confirmado, "Objetivo e contexto", "Escritos a partir do Instagram, do Linktree, do Google e da prévia. Confirme se batem com o que o cliente te contou.");
falta(!p.previa_publicada, "Prévia publicada", `A prévia ainda não está no ar em ${p.previa_url}. No rascunho, os links apontam para a cópia local.`);
falta(!e.whatsapp_confirmado, "WhatsApp da Mareme", `Usando ${e.whatsapp_mareme_e164}, o mesmo do mareme.com.br. Confirme.`);
falta(vazio(o.total_centavos), "Valor total", "Sem valor confirmado para este cliente.");
falta(vazio(o.parcelas), "Parcelas e marcos", "Quantas parcelas, valor de cada uma e o que libera cada pagamento.");
falta(vazio(o.meio_pagamento), "Forma de pagamento", "Pix, cartão, boleto ou outro.");
falta(vazio(o.prazo_e_marco_inicial), "Prazo", "Prazo de entrega e a partir de quando ele conta.");
falta(vazio(o.validade), "Validade", "Até quando a proposta vale. Opcional: sem validade, a linha some.", true);
falta(vazio(o.revisoes), "Revisões", "Quantas rodadas de ajuste estão incluídas.");
falta(vazio(o.inclui), "O que está incluso", "Lista do que entra no valor.");
falta(vazio(o.fora_escopo), "Fora do escopo", "O que não entra no valor. Opcional, mas evita mal-entendido.", true);
falta(vazio(o.dominio?.condicao), "Domínio", "Se está incluso, por quanto tempo, quem paga a renovação e quanto custa.");
falta(vazio(o.hospedagem?.condicao), "Hospedagem", "Onde fica, se é gratuita e se o projeto é compatível.");
falta(vazio(o.suporte?.periodo) || vazio(o.suporte?.cobertura), "Suporte incluído", "Período, quando começa e o que cobre.");
falta(o.manutencao?.confirmado === null || o.manutencao?.confirmado === undefined, "Plano mensal de R$ 94", "Entra nesta proposta? Se sim, quando pode começar e o que cobre.");

if (!vazio(o.parcelas)) {
  const soma = o.parcelas.reduce((s, x) => s + (x.valor_centavos || 0), 0);
  if (soma !== o.total_centavos) erros.push(`parcelas somam ${soma} centavos e o total é ${o.total_centavos}`);
  if (o.parcelas.some((x) => x.percentual != null)) {
    const pct = o.parcelas.reduce((s, x) => s + (x.percentual || 0), 0);
    if (pct !== 100) erros.push(`percentuais das parcelas somam ${pct}%`);
  }
}
if (o.manutencao?.confirmado && (vazio(o.manutencao.inicio) || vazio(o.manutencao.cobertura))) {
  erros.push("plano mensal confirmado sem início ou cobertura");
}

if (erros.length) { console.error("Erros na ficha:\n- " + erros.join("\n- ")); process.exit(1); }
const bloqueiam = pend.filter((x) => !x.opcional);
if (FINAL && bloqueiam.length) {
  console.error("Versão final bloqueada. Faltam:\n- " + bloqueiam.map((x) => `${x.campo}: ${x.texto}`).join("\n- "));
  process.exit(1);
}

// ---------- utilitários ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const brl = (cent) => (cent / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/ /g, " ");
const chip = (rotulo) => (FINAL ? "" : `<span class="pend">A definir · ${esc(rotulo)}</span>`);
const valorOu = (v, rotulo, fmt = esc) => (vazio(v) ? chip(rotulo) : fmt(v));

const previaHref = !p.previa_publicada && !FINAL && p.previa_url_local ? p.previa_url_local : p.previa_url;
const previaAncora = (a) => (a ? previaHref.replace(/\/?$/, "/") + "#" + a : null);
const waHref = `https://wa.me/${e.whatsapp_mareme_e164}?text=${encodeURIComponent(e.mensagem_whatsapp)}`;
const urlPagina = `https://mareme.com.br/proposta/${c.slug}/`;
const nome = c.chamada.nome;
const ext = 'target="_blank" rel="noopener"';

// ---------- blocos ----------
const revisao = FINAL ? "" : `
<aside class="revisao" aria-label="Revisão interna">
  <div class="wrap">
    <p><b>Rascunho para revisão interna.</b> Não enviar ao cliente. ${esc(e.versao || "")}</p>
    <details>
      <summary>${pend.length} pendência${pend.length === 1 ? "" : "s"} antes de liberar</summary>
      <ol>${pend.map((x) => `<li><b>${esc(x.campo)}${x.opcional ? " (opcional)" : ""}.</b> ${esc(x.texto)}</li>`).join("")}</ol>
      <p class="revisao-nota">Para gerar a versão do cliente: <code>node propostas/gerar.mjs ${esc(c.slug)} --final</code>. Ela só sai quando as pendências obrigatórias forem resolvidas.</p>
    </details>
  </div>
</aside>`;

const capa = p.capa ? `
      <div class="devices" aria-hidden="false">
        <figure class="device desktop"><span class="bar" aria-hidden="true"><i></i><i></i><i></i></span><img src="${esc(p.capa.desktop)}" width="1440" height="900" alt="${esc(p.capa.alt_desktop)}" fetchpriority="high"></figure>
        <figure class="device phone"><img src="${esc(p.capa.celular)}" width="780" height="1688" alt="${esc(p.capa.alt_celular)}"></figure>
      </div>` : "";

const blocoApresentacao = `
<section class="hero" id="inicio" aria-labelledby="t-hero">
  <div class="wrap hero-grid">
    <div class="hero-txt">
      <p class="kicker">Proposta de site</p>
      <h1 id="t-hero">Uma proposta de site <em>${esc(c.chamada.para)}</em></h1>
      <p class="lead">${esc(p.lead)}</p>
      <div class="acts"><a class="btn" href="${esc(previaHref)}" ${ext}>Ver prévia</a></div>
    </div>${capa}
  </div>
</section>`;

const blocoObjetivo = `
<section class="sec" id="objetivo" aria-labelledby="t-obj">
  <div class="wrap narrow">
    <p class="kicker">O objetivo</p>
    <h2 id="t-obj">${esc(c.objetivo_comercial)}</h2>
    ${p.objetivo.map((t) => `<p class="body">${esc(t)}</p>`).join("\n    ")}
  </div>
</section>`;

const blocoPrevia = `
<section class="sec" id="previa" aria-labelledby="t-previa">
  <div class="wrap">
    <div class="previa-card">
      <div>
        <p class="kicker">Prévia navegável</p>
        <h2 id="t-previa">Navegue pelo site completo</h2>
        <p class="body">A prévia funciona no celular e no computador. Toque nos vídeos, nos pontos do mapa “Onde dói?” e nos cartões de mito ou verdade para ver como o paciente vai usar o site.</p>
        <p class="url"><span class="sr-only">Endereço da prévia: </span>${esc(p.previa_url.replace(/^https:\/\//, ""))}</p>
      </div>
      <a class="btn" href="${esc(previaHref)}" ${ext}>Ver prévia</a>
    </div>
  </div>
</section>`;

const blocoDecisoes = `
<section class="sec" id="decisoes" aria-labelledby="t-dec">
  <div class="wrap">
    <div class="sec-head">
      <p class="kicker">Decisões e benefícios</p>
      <h2 id="t-dec">O que eu pensei em cada parte do site</h2>
      <p class="body">Cada parte da prévia tem um motivo. Veja o que aparece, por que ficou assim e o que fica mais fácil para quem visita.</p>
    </div>
    <ol class="decisoes">
${p.secoes.map((s, i) => `      <li class="dec">
        <span class="n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
        <h3>${esc(s.nome)}</h3>
        <dl>
          <div><dt>O que aparece</dt><dd>${esc(s.aparece)}</dd></div>
          <div><dt>Por que assim</dt><dd>${esc(s.motivo)}</dd></div>
          <div class="ben"><dt>O que facilita</dt><dd>${esc(s.beneficio)}</dd></div>
        </dl>
        ${s.ancora ? `<a class="link" href="${esc(previaAncora(s.ancora))}" ${ext}>Ver na prévia<span class="sr-only">: ${esc(s.nome)}</span></a>` : ""}
      </li>`).join("\n")}
    </ol>
  </div>
</section>`;

const casos = (p.casos_aprovados || []).filter((x) => x.nome && x.url);
const depo = (p.depoimentos_autorizados || []).filter((x) => x.citacao && x.atribuicao);
const blocoMareme = `
<section class="sec" id="mareme" aria-labelledby="t-me">
  <div class="wrap me">
    <figure class="me-photo"><img src="/img/emerson.png" width="1025" height="1534" loading="lazy" alt="Emerson, desenvolvedor web e fundador da MAREME"></figure>
    <div>
      <p class="kicker">Quem faz</p>
      <h2 id="t-me">Prazer, sou o Emerson, da MAREME</h2>
      <p class="body">Sou desenvolvedor web e fundador da MAREME, em Maceió. Neste projeto eu cuidei do planejamento das seções, do design, da organização do conteúdo que você já tem e do desenvolvimento do site.</p>
      <p class="body">Você fala direto comigo, do primeiro contato até a entrega.</p>
      ${casos.length ? `<ul class="casos">${casos.map((x) => `<li><a href="${esc(x.url)}" ${ext}><b>${esc(x.nome)}</b><span>${esc(x.trabalho || "")}</span></a></li>`).join("")}</ul>` : ""}
      ${depo.length ? depo.map((x) => `<figure class="depo"><blockquote>“${esc(x.citacao)}”</blockquote><figcaption>${esc(x.atribuicao)}</figcaption></figure>`).join("") : ""}
      ${p.portfolio_url ? `<a class="btn ghost" href="${esc(p.portfolio_url)}" ${ext}>Ver portfólio</a>` : ""}
    </div>
  </div>
</section>`;

const parcelaDe = (etapa) => (o.parcelas || []).filter((x) => x.etapa === etapa);
const marcoPag = (etapa, rotulo) => {
  if (vazio(o.parcelas)) return `<p class="pag">${chip(rotulo)}</p>`;
  const ps = parcelaDe(etapa);
  return ps.length ? `<p class="pag">Pagamento: ${ps.map((x) => `${esc(brl(x.valor_centavos))}${x.percentual != null ? ` (${x.percentual}%)` : ""}`).join(" + ")}</p>` : "";
};
const passos = [
  { t: "Você aprova", d: "Você aprova a direção do site e confirma escopo, prazo e pagamento.", etapa: "aceite", rot: "pagamento no aceite" },
  { t: "Ajustes", d: "Faço os ajustes combinados e incluo os dados que ainda faltam, como o número do CREFITO e a sua formação.", etapa: "ajustes" },
  { t: "Testes", d: "Testo o site no celular e no computador: botões do WhatsApp, mapa, vídeos e formulário.", etapa: "testes" },
  { t: "Domínio e hospedagem", d: "Preparo o endereço do site e a hospedagem nas condições combinadas.", etapa: "dominio" },
  { t: "Publicação", d: "Com a sua aprovação final, o site vai ao ar e eu te entrego tudo funcionando.", etapa: "entrega", rot: "pagamento na entrega" },
  { t: "Suporte", d: "O suporte começa na data combinada e cobre os ajustes previstos.", etapa: "suporte" },
];
const blocoProcesso = `
<section class="sec" id="processo" aria-labelledby="t-proc">
  <div class="wrap">
    <div class="sec-head">
      <p class="kicker">Como seguimos</p>
      <h2 id="t-proc">Do aceite ao suporte</h2>
    </div>
    <ol class="passos">
${passos.map((s, i) => `      <li><span class="n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><h3>${esc(s.t)}</h3><p>${esc(s.d)}</p>${s.rot || parcelaDe(s.etapa).length ? marcoPag(s.etapa, s.rot || "") : ""}</li>`).join("\n")}
    </ol>
  </div>
</section>`;

const lista = (arr, rotulo) => (vazio(arr) ? chip(rotulo) : `<ul class="check">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
const dom = o.dominio || {};
const hosp = o.hospedagem || {};
const sup = o.suporte || {};
const man = o.manutencao || {};
const textoDominio = vazio(dom.condicao) ? chip("domínio") : esc([dom.condicao, dom.periodo_incluso, dom.renovacao].filter(Boolean).map((t) => t.replace(/[.\s]+$/, "")).join(". ") + ".".replace(/\.\./g, "."));
const textoHosp = vazio(hosp.condicao) ? chip("hospedagem") : esc(hosp.condicao);
const textoSup = vazio(sup.periodo) || vazio(sup.cobertura) ? chip("suporte incluído") : esc([sup.periodo, sup.marco_inicial, sup.cobertura].filter(Boolean).map((t) => t.replace(/[.\s]+$/, "")).join(". ") + ".".replace(/\.\./g, "."));
const mostrarManut = man.confirmado === true || (!FINAL && man.confirmado == null);
const blocoManut = !mostrarManut ? "" : `
      <div class="manut">
        <p class="kicker">Opcional, à parte do valor do site</p>
        <h3>Suporte mensal opcional · ${esc(brl(man.valor_centavos || 9400))} por mês</h3>
        <p>Depois do período de suporte incluído, você pode contratar meu acompanhamento mensal. Eu atualizo as informações do site, altero textos, adiciono novos vídeos e ajudo com os demais ajustes de manutenção que você precisar, dentro do escopo combinado.</p>
        ${man.confirmado ? `<p class="mini">Pode começar: ${esc(man.inicio)}. Cobre: ${esc(man.cobertura)}.</p>` : chip("confirmar se o plano entra, início e cobertura")}
      </div>`;

const blocoInvestimento = `
<section class="sec" id="investimento" aria-labelledby="t-inv">
  <div class="wrap">
    <div class="sec-head">
      <p class="kicker">Investimento</p>
      <h2 id="t-inv">O que está incluso e como funciona</h2>
    </div>
    <div class="inv">
      <div class="inv-main">
        <p class="label">Valor do site</p>
        <p class="total">${vazio(o.total_centavos) ? chip("valor total") : esc(brl(o.total_centavos))}</p>
        <div class="parcelas">${vazio(o.parcelas) ? chip("parcelas e marcos") : `<ul>${o.parcelas.map((x) => `<li><b>${esc(brl(x.valor_centavos))}</b>${x.percentual != null ? ` (${x.percentual}%)` : ""} ${esc(x.marco)}</li>`).join("")}</ul>`}</div>
        <dl class="cond">
          <div><dt>Pagamento</dt><dd>${valorOu(o.meio_pagamento, "forma de pagamento")}</dd></div>
          <div><dt>Prazo</dt><dd>${valorOu(o.prazo_e_marco_inicial, "prazo e início da contagem")}</dd></div>
          <div><dt>Ajustes</dt><dd>${valorOu(o.revisoes, "revisões incluídas")}</dd></div>
          ${FINAL && vazio(o.validade) ? "" : `<div><dt>Validade</dt><dd>${valorOu(o.validade, "validade da proposta")}</dd></div>`}
        </dl>
      </div>
      <div class="inv-side">
        <h3>Incluso</h3>
        ${lista(o.inclui, "o que está incluso")}
        ${FINAL && vazio(o.fora_escopo) ? "" : `<h3>Fora do escopo</h3>${lista(o.fora_escopo, "o que fica fora")}`}
        <dl class="cond">
          <div><dt>Domínio</dt><dd>${textoDominio}</dd></div>
          <div><dt>Hospedagem</dt><dd>${textoHosp}</dd></div>
          <div><dt>Suporte incluído</dt><dd>${textoSup}</dd></div>
        </dl>
      </div>
    </div>${blocoManut}
    ${e.pdf_habilitado && e.pdf_url ? `<p class="pdf"><a class="link" href="${esc(e.pdf_url)}" ${ext}>Baixar PDF</a></p>` : ""}
  </div>
</section>`;

const pagamentoTexto = vazio(o.parcelas) || vazio(o.meio_pagamento) ? null
  : `${o.parcelas.map((x) => `${brl(x.valor_centavos)} ${x.marco}`).join(" e ")}, por ${o.meio_pagamento}.`;
const faq = [
  { p: "Quanto tempo leva para o site ficar pronto?", r: o.prazo_e_marco_inicial, rot: "prazo e início da contagem" },
  { p: "Como funciona o pagamento?", r: pagamentoTexto, rot: "parcelas, marcos e forma de pagamento" },
  { p: "O domínio está incluso? E a renovação?", r: vazio(dom.condicao) ? null : [dom.condicao, dom.periodo_incluso, dom.renovacao].filter(Boolean).map((t) => t.replace(/[.\s]+$/, "")).join(". ") + ".", rot: "domínio e renovação" },
  { p: "Onde o site fica hospedado?", r: hosp.condicao, rot: "hospedagem" },
  { p: "Quantos ajustes posso pedir?", r: o.revisoes, rot: "revisões incluídas" },
  { p: "O que o suporte cobre?", r: vazio(sup.periodo) || vazio(sup.cobertura) ? null : [sup.periodo, sup.marco_inicial, sup.cobertura].filter(Boolean).map((t) => t.replace(/[.\s]+$/, "")).join(". ") + ".", rot: "suporte incluído" },
  ...(man.confirmado === false ? [] : [{
    p: "Posso contratar suporte depois da entrega?",
    r: man.confirmado ? `Pode. O plano mensal custa ${brl(man.valor_centavos)} por mês, é opcional e fica à parte do valor do site. Ele pode começar ${man.inicio} e cobre ${man.cobertura}.` : null,
    rot: "plano mensal de R$ 94",
  }]),
  ...(p.faq_extra || []),
].filter((x) => !(FINAL && vazio(x.r)));
const blocoFaq = `
<section class="sec" id="perguntas" aria-labelledby="t-faq">
  <div class="wrap faq">
    <div class="sec-head">
      <p class="kicker">Perguntas</p>
      <h2 id="t-faq">Dúvidas comuns sobre a contratação</h2>
    </div>
    <div class="qas">
${faq.map((x) => `      <details class="qa"><summary>${esc(x.p)}</summary><div class="ans">${vazio(x.r) ? chip(x.rot) : esc(String(x.r).replace(/\.\./g, "."))}</div></details>`).join("\n")}
    </div>
  </div>
</section>`;

const blocoProximo = `
<section class="sec cta" id="proximo-passo" aria-labelledby="t-cta">
  <div class="wrap narrow center">
    <p class="kicker">Próximo passo</p>
    <h2 id="t-cta">Gostou da direção? Vamos conversar.</h2>
    <p class="body">O botão abre o WhatsApp com uma mensagem pronta para mim. Você revisa e envia quando quiser.</p>
    <a class="btn big" href="${esc(waHref)}" ${ext}>Quero avançar</a>
  </div>
</section>`;

// ---------- página ----------
const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Proposta de site ${esc(c.chamada.para)} | MAREME</title>
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="googlebot" content="noindex, nofollow, noarchive">
<meta name="description" content="Prévia do site, decisões do projeto e condições de contratação.">
<meta name="theme-color" content="#030509">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="Proposta de site ${esc(c.chamada.para)}">
<meta property="og:description" content="Prévia do site, decisões do projeto e condições de contratação.">
<meta property="og:url" content="${esc(urlPagina)}">
${p.capa ? `<meta property="og:image" content="${esc(urlPagina + p.capa.desktop)}">` : ""}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Rethink+Sans:wght@500;600&family=Cormorant+Garamond:ital,wght@1,500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/proposta/assets/proposta.css">
</head>
<body data-modo="${FINAL ? "final" : "revisao"}">
<a class="skip" href="#conteudo">Pular para o conteúdo</a>${revisao}
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="https://mareme.com.br/" ${ext}><img src="/favicon.svg" width="32" height="32" alt=""><span>MAREME</span></a>
    <span class="top-tag">Proposta · ${esc(nome)}</span>
  </div>
</header>
<main id="conteudo" tabindex="-1">${blocoApresentacao}${blocoObjetivo}${blocoPrevia}${blocoDecisoes}${blocoMareme}${blocoProcesso}${blocoInvestimento}${blocoFaq}${blocoProximo}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <p><b>MAREME</b> · Sites profissionais para negócios locais · Maceió/AL</p>
    <p>Proposta preparada ${esc(c.chamada.para)}. Página de acesso por link, fora das buscas.</p>
  </div>
</footer>
</body>
</html>
`;

// ---------- checagens do texto ----------
if (/[—–]/.test(html)) { console.error("Há travessão (— ou –) no texto. Troque por ponto, vírgula ou dois-pontos."); process.exit(1); }
if (FINAL && /A definir|class="pend"|<!--\s*EDITAR/.test(html)) { console.error("Ainda há marcadores na versão final."); process.exit(1); }

const destino = join(RAIZ, "web", "proposta", c.slug);
mkdirSync(destino, { recursive: true });
writeFileSync(join(destino, "index.html"), html, "utf8");
console.log(`${FINAL ? "Versão final gravada" : "Rascunho de revisão gravado"} em web/proposta/${c.slug}/index.html`);
if (!FINAL && pend.length) console.log(`Pendências (${pend.length}):\n- ` + pend.map((x) => `${x.campo}: ${x.texto}`).join("\n- "));
