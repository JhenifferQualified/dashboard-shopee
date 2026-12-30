// Lê as fontes de scripts/fontes.json, extrai a tabela de taxas com a API da Anthropic,
// valida e atualiza data/taxas.json. Só grava se algo mudou. Falha (exit 1) se nada confiável for encontrado.
import { readFile, writeFile, appendFile } from "node:fs/promises";

const KEY = process.env.ANTHROPIC_API_KEY;
const MODELO = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
if (!KEY) { console.error("Defina o secret ANTHROPIC_API_KEY."); process.exit(1); }

const fontes = JSON.parse(await readFile("scripts/fontes.json", "utf8"));
const atual = JSON.parse(await readFile("data/taxas.json", "utf8"));

const texto = html => html.replace(/<(script|style|nav|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").slice(0, 60000);

async function extrair(f) {
  const r = await fetch(f.url, { headers: { "user-agent": "Mozilla/5.0 (compatible; taxas-bot)" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const conteudo = texto(await r.text());
  const prompt = `Do texto abaixo, extraia a tabela VIGENTE de taxas da Shopee Brasil para vendedor CNPJ (comissão percentual e taxa fixa por item, por faixa de preço do item).
Responda SOMENTE JSON: {"encontrou":boolean,"faixas":[{"ate":number|null,"comissao":number,"fixa":number}],"cpf_extra_por_item":number|null,"data_fonte":"YYYY-MM-DD"|null}
"ate" é o limite superior da faixa em reais (ex.: 79.99); a última faixa tem ate=null. "comissao" é fração (20% = 0.20). Se o texto não trouxer a tabela, encontrou=false. Não invente valores.
TEXTO:\n${conteudo}`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELO, max_tokens: 1200, messages: [{ role: "user", content: prompt }] }), signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const t = (await res.json()).content?.[0]?.text || "";
  return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
}

function valido(d) {
  if (!d?.encontrou || !Array.isArray(d.faixas) || d.faixas.length < 2 || d.faixas.length > 8) return false;
  let ant = 0;
  return d.faixas.every((f, i) => {
    const ultima = i === d.faixas.length - 1;
    const okAte = ultima ? f.ate === null : typeof f.ate === "number" && f.ate > ant;
    if (typeof f.ate === "number") ant = f.ate;
    return okAte && f.comissao >= 0.05 && f.comissao <= 0.3 && f.fixa >= 0 && f.fixa <= 60;
  }) && (d.cpf_extra_por_item == null || (d.cpf_extra_por_item >= 0 && d.cpf_extra_por_item <= 15));
}
const chave = d => JSON.stringify(d.faixas.map(f => [f.ate, +f.comissao.toFixed(4), +f.fixa.toFixed(2)]));

const ok = [];
for (const f of fontes) {
  try { const d = await extrair(f); if (valido(d)) { ok.push({ ...f, ...d }); console.log("OK   ", f.nome); } else console.log("SEM TABELA VÁLIDA", f.nome); }
  catch (e) { console.log("ERRO ", f.nome, e.message); }
}
if (!ok.length) { console.error("Nenhuma fonte retornou tabela válida. taxas.json mantido."); process.exit(1); }

// Candidato = fonte mais recente. Confiança alta só se outra fonte concordar exatamente.
ok.sort((a, b) => (b.data_fonte || "").localeCompare(a.data_fonte || ""));
const cand = ok[0], concordam = ok.filter(o => chave(o) === chave(cand)).length;
const confianca = concordam >= 2 ? "alta" : "revisar";
const hoje = new Date().toISOString().slice(0, 10);

const novo = { ...atual, atualizado_em: hoje, confianca, faixas: cand.faixas,
  cpf_extra_por_item: cand.cpf_extra_por_item ?? atual.cpf_extra_por_item,
  fontes: ok.filter(o => chave(o) === chave(cand)).map(o => ({ nome: o.nome, url: o.url, data: o.data_fonte || hoje })) };

const mudou = chave(atual) !== chave(cand) || (novo.cpf_extra_por_item !== atual.cpf_extra_por_item);
if (mudou) await writeFile("data/taxas.json", JSON.stringify(novo, null, 2) + "\n");
console.log(mudou ? `Taxas ALTERADAS (confiança: ${confianca}).` : "Sem mudanças.");
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `changed=${mudou}\nneeds_review=${confianca !== "alta"}\n`);
