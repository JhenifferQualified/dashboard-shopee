import { analisar, precoMin, otimizar, varrer, simular, cenarios } from "./calc.js";

const $ = id => document.getElementById(id);
const R = x => x.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const P = x => (x * 100).toFixed(1).replace(".", ",") + "%";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cls = x => (x < 0 ? "n" : "p");
const KEY = "shopee-dash-v2";
const FIELDS = ["pcs", "cost", "ext", "pack", "ship", "ads", "price"];

const DEFAULT = () => ({
  sel: 0,
  p: { nicho: "Esmaltes e panos de microfibra", vendedor: "CNPJ", imposto: 0.04, devolucao: 0.02, quebra: 0.01, alvo: 0.2, qtd: 60, giro: 0.9 },
  kits: [
    { n: "Kit 6 Panos Escama de Peixe (30x30cm)", pcs: 6, cost: 9, ext: 0, pack: 1, ship: 6, ads: 1.8, price: 34.9 },
    { n: "Super Combo 12 Panos Escama de Peixe", pcs: 12, cost: 18, ext: 0, pack: 1.5, ship: 8, ads: 2.5, price: 59.9 },
    { n: "Kit 5 Esmaltes Temáticos", pcs: 5, cost: 14, ext: 0, pack: 1.5, ship: 6, ads: 2, price: 39.9 },
    { n: "Kit 10 Esmaltes Salão / Manicure Pro", pcs: 10, cost: 26, ext: 0, pack: 2, ship: 8, ads: 3, price: 59.9 },
    { n: "Mega Combo Misto (6 Panos + 5 Esmaltes)", pcs: 11, cost: 22.99, ext: 0, pack: 2.2, ship: 9, ads: 3.5, price: 74.9 },
  ],
});

// Valores usados se data/taxas.json não puder ser lido (ex.: abrir o arquivo direto, sem servidor).
const CFG_PADRAO = { atualizado_em: "2026-10-21", confianca: "baixa", fontes: [], aviso: "Usando taxas embutidas (data/taxas.json indisponível).",
  faixas: [{ ate: 79.99, comissao: 0.2, fixa: 4.5 }, { ate: 99.99, comissao: 0.14, fixa: 16 }, { ate: 199.99, comissao: 0.14, fixa: 20 }, { ate: null, comissao: 0.14, fixa: 26 }],
  cpf_extra_por_item: 3, item_baixo: { abaixo: 8, fixa_pct: 0.5 } };

let S = carregar(), cfg = CFG_PADRAO;

function carregar() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.kits) && d.kits.length && d.p) return { ...DEFAULT(), ...d }; } catch {}
  return DEFAULT();
}
const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const kit = () => S.kits[Math.min(S.sel, S.kits.length - 1)];
const num = v => { const x = parseFloat(v); return Number.isFinite(x) && x >= 0 ? x : 0; };

async function lerJson(url, fallback) {
  try { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw 0; return await r.json(); } catch { return fallback; }
}

function bannerTaxas() {
  const dias = Math.floor((Date.now() - new Date(cfg.atualizado_em + "T12:00:00")) / 864e5);
  const velho = Number.isFinite(dias) && dias > 45;
  $("banner").className = "c" + (velho ? " old" : "");
  $("banner").textContent = `Taxas Shopee atualizadas em ${new Date(cfg.atualizado_em + "T12:00:00").toLocaleDateString("pt-BR")} · confiança: ${cfg.confianca}` +
    (velho ? ` · ATENÇÃO: dados com ${dias} dias, confira na Central do Vendedor` : "") + (cfg.aviso ? ` · ${cfg.aviso}` : "");
  $("fontes").innerHTML = (cfg.fontes || []).map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.nome)}</a>`).join(", ") || "embutidas";
}

function tabela() {
  $("kt").innerHTML = "<tr><th>Kit</th><th>Peças</th><th>Fornecedor</th><th>Extra</th><th>Embal.</th><th>Frete</th><th>Ads</th><th>Preço</th><th>Lucro</th><th>Margem</th><th>ROI</th><th></th></tr>" +
    S.kits.map((k, i) => `<tr><td><input aria-label="Nome do kit" data-i="${i}" data-f="n" value="${esc(k.n)}"></td>` +
      FIELDS.map(f => `<td><input aria-label="${f}" type="number" min="0" step="0.1" data-i="${i}" data-f="${f}" value="${k[f]}"></td>`).join("") +
      `<td id="L${i}"></td><td id="M${i}"></td><td id="O${i}"></td><td><button class="s" data-d="${i}" aria-label="Remover kit">✕</button></td></tr>`).join("");
  $("kit").innerHTML = S.kits.map((k, i) => `<option value="${i}">${esc(k.n)}</option>`).join("");
  S.sel = Math.min(S.sel, S.kits.length - 1); $("kit").value = S.sel;
}

function grafico(k) {
  const lo = Math.max(5, k.price * 0.6), hi = k.price * 1.6, pts = varrer(k, S.p, cfg, lo, hi, (hi - lo) / 120);
  const ys = pts.map(q => q.net), mn = Math.min(0, ...ys), mx = Math.max(0, ...ys), W = 640, H = 230, pd = 36;
  const X = x => pd + (x - lo) / (hi - lo) * (W - 2 * pd), Y = y => H - pd - (y - mn) / ((mx - mn) || 1) * (H - 2 * pd);
  const linha = pts.map((q, i) => (i ? "L" : "M") + X(q.preco).toFixed(1) + " " + Y(q.net).toFixed(1)).join("");
  const cortes = cfg.faixas.filter(f => f.ate != null && f.ate > lo && f.ate < hi).map(f =>
    `<line class="cl" x1="${X(f.ate)}" x2="${X(f.ate)}" y1="${pd / 2}" y2="${H - pd}"/><text class="tx" x="${X(f.ate) + 3}" y="${pd / 2 + 8}">degrau R$ ${(f.ate + 0.01).toFixed(0)}</text>`).join("");
  $("chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Lucro líquido por preço de venda"><line class="ax" x1="${pd}" x2="${W - pd}" y1="${Y(0)}" y2="${Y(0)}"/>${cortes}<path class="ln" d="${linha}"/>` +
    `<circle class="dot" r="5" cx="${X(k.price)}" cy="${Y(analisar(k, S.p, cfg).net)}"/><text class="tx" x="${pd}" y="${H - 8}">R$ ${lo.toFixed(0)}</text><text class="tx" x="${W - pd - 30}" y="${H - 8}">R$ ${hi.toFixed(0)}</text>` +
    `<text class="tx" x="4" y="${Y(mx) + 4}">${R(mx)}</text><text class="tx" x="4" y="${Y(mn) + 4}">${R(mn)}</text></svg>`;
}

function diagnostico(k, a) {
  const d = [], alvo = S.p.alvo;
  if (a.margem < 0) d.push(["n", `Prejuízo de ${R(-a.net)} por kit. Preço mínimo para empatar: ${R(precoMin(k, S.p, cfg, 0) ?? 0)}.`]);
  else if (a.margem < alvo) d.push(["w2", `Margem ${P(a.margem)} abaixo da meta de ${P(alvo)}. Preço para atingir a meta: ${R(precoMin(k, S.p, cfg, alvo) ?? 0)} ou reduza o custo/frete.`]);
  else d.push(["p", `Margem ${P(a.margem)} dentro da meta de ${P(alvo)}.`]);
  for (const f of cfg.faixas.filter(f => f.ate != null && f.ate > k.price * 0.75 && f.ate < k.price * 1.25)) {
    const abaixo = analisar(k, S.p, cfg, f.ate), acima = analisar(k, S.p, cfg, Math.round((f.ate + 0.01) * 100) / 100);
    d.push(["w2", `Degrau em R$ ${(f.ate + 0.01).toFixed(2)}: a margem vai de ${P(abaixo.margem)} (R$ ${f.ate}) para ${P(acima.margem)} (R$ ${(f.ate + 0.01).toFixed(2)}). Evite preços logo acima do degrau.`]);
  }
  const best = otimizar(k, S.p, cfg);
  if (Math.abs(best.preco - k.price) > 0.5) d.push(["p", `Melhor margem em ±25% do preço atual: ${P(best.margem)} vendendo a ${R(best.preco)}.`]);
  if ((k.ship + k.pack) / k.price > 0.25) d.push(["w2", `Frete + embalagem = ${P((k.ship + k.pack) / k.price)} do preço. Negocie frete, reduza peso/volume ou venda combos maiores.`]);
  if (k.ads / k.price > 0.08) d.push(["w2", `Ads consome ${P(k.ads / k.price)} do preço. Acima de ~8% costuma comprimir a margem.`]);
  if (S.p.giro < 0.7) d.push(["w2", `Giro esperado de ${P(S.p.giro)} é baixo: reduza o lote para limitar o estoque parado.`]);
  $("dx").innerHTML = d.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join("");
}

function render() {
  const k = kit(), a = analisar(k, S.p, cfg), q = Math.max(1, Math.round(S.p.qtd || 1)), giro = Math.min(1, Math.max(0.01, S.p.giro));
  S.kits.forEach((x, i) => { const y = analisar(x, S.p, cfg); $("L" + i).innerHTML = `<span class="${cls(y.net)}">${R(y.net)}</span>`; $("M" + i).textContent = P(y.margem); $("O" + i).textContent = P(y.roi); });
  const linhas = [["Preço de venda", k.price, "var(--ac)"], ["Comissão Shopee", -a.t.comissao, "var(--wa)"], ["Taxa fixa Shopee", -a.t.fixa, "var(--wa)"]];
  if (a.t.cpf) linhas.push(["Adicional CPF", -a.t.cpf, "var(--wa)"]);
  linhas.push(["Shopee Ads", -k.ads, "var(--wa)"], ["Imposto", -a.imposto, "var(--bad)"], ["Devolução (prov.)", -a.dev, "var(--bad)"], ["Frete", -k.ship, "var(--mu)"], ["Embalagem", -k.pack, "var(--mu)"],
    ["Custo fornecedor", -(k.cost + k.ext + a.perda), "var(--mu)"], ["Ganho líquido", a.net, a.net >= 0 ? "var(--ok)" : "var(--bad)"]);
  $("wf").innerHTML = linhas.map(l => `<div class="r"><span>${l[0]}</span><div class="bw"><i data-w="${k.price ? Math.min(100, Math.abs(l[1]) / k.price * 100) : 0}" data-c="${l[2]}"></i></div><em>${R(l[1])}</em></div>`).join("");
  $("wf").querySelectorAll("i").forEach(i => { i.style.width = i.dataset.w + "%"; i.style.background = i.dataset.c; });
  const g = a.margem >= S.p.alvo ? ["Saudável", "var(--ok)"] : a.margem >= 0.1 ? ["Abaixo da meta", "var(--wa)"] : ["Risco: margem baixa", "var(--bad)"];
  $("tag").textContent = g[0]; $("tag").style.background = g[1];
  $("faixa").textContent = `Faixa aplicada: ${P(a.t.faixa.comissao)} de comissão + ${R(a.t.fixa)} fixos (${P(a.taxasShopee / k.price)} do preço em taxas Shopee).`;
  const kp = [["Lucro por kit", R(a.net), a.net], ["Margem líquida", P(a.margem), a.margem], ["ROI", P(a.roi), a.roi], ["Lucro por peça", R(a.net / (k.pcs || 1)), a.net],
    ["Preço de equilíbrio", R(precoMin(k, S.p, cfg, 0) ?? 0), 1], ["Preço p/ margem-alvo", R(precoMin(k, S.p, cfg, S.p.alvo) ?? 0), 1]];
  $("kpi").innerHTML = kp.map(x => `<div class="k"><span>${x[0]}</span><b class="${x[2] < 0 ? "n" : ""}">${x[1]}</b></div>`).join("");
  diagnostico(k, a); grafico(k);
  const dp = [-0.1, -0.05, 0, 0.05, 0.1];
  $("sens").innerHTML = "<tr><th>Preço \\ Custo</th>" + dp.map(c => `<th>${c > 0 ? "+" : ""}${c * 100}%</th>`).join("") + "</tr>" +
    dp.map(p => `<tr><td>${p > 0 ? "+" : ""}${p * 100}% (${R(k.price * (1 + p))})</td>` + dp.map(c => {
      const m = analisar({ ...k, cost: k.cost * (1 + c) }, S.p, cfg, k.price * (1 + p)).margem;
      return `<td class="${p === 0 && c === 0 ? "cur " : ""}${m >= S.p.alvo ? "hm-ok" : m >= 0.1 ? "hm-wa" : "hm-bad"}">${P(m)}</td>`;
    }).join("") + "</tr>").join("");
  const b = simular(k, S.p, cfg, q, giro), cen = cenarios(k, S.p, cfg, q, giro);
  const sim = [["Investimento total", R(b.invest), 0], ["Faturamento esperado", R(b.faturamento), 0], ["Lucro líquido total", R(b.lucro), b.lucro], ["Retorno sobre o capital", P(b.retorno), b.lucro],
    ["Kits vendidos", `${b.vendidos} de ${q}`, 0], ["Estoque parado", `${b.parados} kits (${R(b.parados * (k.cost + k.ext))})`, 0], ["Payback", a.net > 0 ? Math.ceil((k.cost + k.ext + k.pack) / a.net) + " kit(s)" : "—", 0], ["Lucro por real investido", b.invest ? R(b.lucro / b.invest) : "—", b.lucro]];
  $("sim").innerHTML = sim.map(x => `<div class="k"><span>${x[0]}</span><b class="${x[2] < 0 ? "n" : x[2] > 0 ? "p" : ""}">${x[1]}</b></div>`).join("");
  $("sc").innerHTML = "<tr><th>Cenário</th><th>Prob.</th><th>Vendidos</th><th>Faturamento</th><th>Lucro</th></tr>" + cen.lista.map(c => `<tr><td>${c.nome}</td><td>${P(c.prob)}</td><td>${c.vendidos}</td><td>${R(c.faturamento)}</td><td class="${cls(c.lucro)}">${R(c.lucro)}</td></tr>`).join("") +
    `<tr><td><b>Valor esperado</b></td><td></td><td></td><td></td><td class="${cls(cen.esperado)}"><b>${R(cen.esperado)}</b></td></tr>`;
  $("sl").innerHTML = "<tr><th>Kits/mês</th><th>Faturamento</th><th>Custos totais</th><th>Lucro líquido</th><th>Margem</th></tr>" + [30, 60, 120, 250, 500].map(n => { const f = n * k.price, l = n * a.net; return `<tr><td>${n}</td><td>${R(f)}</td><td>${R(f - l)}</td><td class="${cls(l)}">${R(l)}</td><td>${P(a.margem)}</td></tr>`; }).join("");
  salvar();
}

function baixar(nome, texto, tipo) { const u = URL.createObjectURL(new Blob([texto], { type: tipo })); const l = document.createElement("a"); l.href = u; l.download = nome; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }

function ligar() {
  document.querySelectorAll("[data-p]").forEach(el => {
    const k = el.dataset.p, pct = "pct" in el.dataset;
    el.value = pct ? +(S.p[k] * 100).toFixed(2) : S.p[k];
    el.addEventListener("input", () => { S.p[k] = el.type === "number" ? (pct ? num(el.value) / 100 : num(el.value)) : el.value; render(); });
  });
  $("kt").addEventListener("input", e => { const t = e.target, i = +t.dataset.i, f = t.dataset.f; if (!f) return; S.kits[i][f] = f === "n" ? t.value : num(t.value); if (f === "n") $("kit").options[i].text = t.value; render(); });
  $("kt").addEventListener("click", e => { const d = e.target.dataset.d; if (d !== undefined && S.kits.length > 1) { S.kits.splice(+d, 1); S.sel = 0; tabela(); render(); } });
  $("add").onclick = () => { S.kits.push({ n: "Novo kit", pcs: 1, cost: 10, ext: 0, pack: 1, ship: 6, ads: 1.5, price: 39.9 }); S.sel = S.kits.length - 1; tabela(); render(); };
  $("kit").onchange = () => { S.sel = +$("kit").value; render(); };
  $("exp").onclick = () => baixar("dashboard-shopee.json", JSON.stringify(S, null, 2), "application/json");
  $("csv").onclick = () => baixar("kits.csv", ["kit;preco;lucro;margem;roi", ...S.kits.map(k => { const a = analisar(k, S.p, cfg); return [`"${k.n.replace(/"/g, '""')}"`, k.price, a.net.toFixed(2), (a.margem * 100).toFixed(1), (a.roi * 100).toFixed(1)].join(";"); })].join("\n"), "text/csv");
  $("imp").onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(d.kits) || !d.kits.length || !d.p) throw 0; S = { ...DEFAULT(), ...d }; salvar(); location.reload(); } catch { alert("Arquivo inválido."); } };
  $("rst").onclick = () => { if (confirm("Restaurar os dados padrão? Suas edições serão perdidas.")) { S = DEFAULT(); salvar(); location.reload(); } };
}

(async () => {
  cfg = await lerJson("data/taxas.json", CFG_PADRAO);
  const sup = await lerJson("data/fornecedores.json", []);
  bannerTaxas(); tabela(); ligar(); render();
  $("sup").innerHTML = sup.map(s => `<div class="f"><b>${esc(s.nome)}</b>${esc(s.especialidade)}<small>${esc(s.contato)}${/^https?:\/\//.test(s.site || "") ? ` · <a href="${esc(s.site)}" target="_blank" rel="noopener">site</a>` : ""}</small><small>${esc(s.obs)}</small></div>`).join("");
})();
