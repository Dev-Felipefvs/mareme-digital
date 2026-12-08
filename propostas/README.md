# Propostas comerciais (modelo)

Página de proposta em `mareme.com.br/proposta/<slug>/`, seguindo `C:\Users\emers\Projetos\MAREME_APRESENTACAO_COMERCIAL.md`.

## Como fica organizado

| O quê | Onde | Muda por cliente? |
|---|---|---|
| Dados do cliente e da oferta | `propostas/clientes/<slug>.json` | Sim |
| Layout dos 9 blocos | `propostas/gerar.mjs` | Não |
| Estilo | `web/proposta/assets/proposta.css` | Não |
| Página gerada e capturas | `web/proposta/<slug>/` | Gerado |

## Nova proposta, passo a passo

1. Copie `clientes/higor-rego.json` para `clientes/<slug>.json` e troque os dados. Campo sem confirmação fica `null` (ou lista vazia). Nunca reaproveite valores de outro cliente.
2. Capturas da prévia (PowerShell):
   `$env:PUPPETEER_DIR='<pasta com puppeteer-core>'; node propostas/capturar.mjs <slug> <url-da-previa>`
3. Rascunho de revisão: `node propostas/gerar.mjs <slug>`. Mostra no topo uma faixa amarela com as pendências e marca cada campo faltando com "A definir".
4. Versão do cliente: `node propostas/gerar.mjs <slug> --final`. Só gera se não houver pendência obrigatória, se as parcelas somarem o total e se não houver marcador nem travessão.
5. Só faça commit e push de `web/proposta/<slug>/` depois de gerar com `--final` e com a autorização do Emerson.

## Regras que o gerador aplica

- `noindex, nofollow, noarchive` em toda proposta. A rota não entra no `sitemap.xml` nem na navegação.
- Plano mensal (R$ 94) só aparece se `oferta.manutencao.confirmado` for `true`, com início e cobertura.
- Bloco de portfólio mostra só `casos_aprovados` e `depoimentos_autorizados` preenchidos. Vazios somem.
- Botões com até 3 palavras: Ver prévia, Ver na prévia, Ver portfólio, Quero avançar, Baixar PDF.
- PDF só com `entrega.pdf_habilitado: true` e `entrega.pdf_url`.

## Limite da hospedagem

O site roda no GitHub Pages: não dá para configurar o cabeçalho `X-Robots-Tag` nem pôr senha no servidor. A proteção é a meta `noindex`. Quem tiver o link consegue abrir a proposta. Se um cliente exigir acesso restrito, a proposta precisa de outra hospedagem.
