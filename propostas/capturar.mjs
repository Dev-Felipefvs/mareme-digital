// Captura a prévia do cliente para a capa da proposta (desktop 1440 e celular 390).
// Uso (via PowerShell, como em MEMORIA_PROJETO.md):
//   node propostas/capturar.mjs <slug> <url-da-previa>
// Precisa de puppeteer-core instalado em alguma pasta. Informe a pasta em PUPPETEER_DIR
// (padrão: %TEMP%\cilel-qa, onde ele já está instalado).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";

const [slug, url] = process.argv.slice(2);
if (!slug || !url) { console.error("Uso: node propostas/capturar.mjs <slug> <url>"); process.exit(1); }

const base = process.env.PUPPETEER_DIR || join(os.tmpdir(), "cilel-qa");
const require = createRequire(join(base, "package.json"));
const puppeteer = require("puppeteer-core");

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "web", "proposta", slug);
mkdirSync(destino, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: "new",
});
const telas = [
  { nome: "capa-desktop.jpg", width: 1440, height: 900, deviceScaleFactor: 1 },
  { nome: "capa-celular.jpg", width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];
for (const t of telas) {
  const page = await browser.newPage();
  await page.setViewport(t);
  await page.goto(url, { waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: join(destino, t.nome), type: "jpeg", quality: 78 });
  console.log("ok", t.nome);
  await page.close();
}
await browser.close();
