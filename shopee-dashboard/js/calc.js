// Motor de cálculo puro (sem DOM): roda no navegador e no Node (testes).
export const faixaDe = (preco, faixas) => faixas.find(f => f.ate == null || preco <= f.ate);

export function taxas(preco, cfg, vendedor) {
  const f = faixaDe(preco, cfg.faixas);
  const baixo = cfg.item_baixo && preco < cfg.item_baixo.abaixo;
  return {
    faixa: f,
    comissao: preco * f.comissao,
    fixa: baixo ? preco * cfg.item_baixo.fixa_pct : f.fixa,
    cpf: vendedor === "CPF" ? (cfg.cpf_extra_por_item || 0) : 0,
  };
}

export function analisar(k, p, cfg, preco = k.price) {
  const t = taxas(preco, cfg, p.vendedor);
  const imposto = preco * p.imposto, dev = preco * p.devolucao, perda = k.cost * p.quebra;
  const taxasShopee = t.comissao + t.fixa + t.cpf;
  const net = preco - taxasShopee - imposto - dev - k.ads - k.ship - k.pack - k.cost - k.ext - perda;
  const invest = k.cost + k.ext + k.pack + k.ship;
  return { preco, t, imposto, dev, perda, taxasShopee, net,
    margem: preco ? net / preco : 0, roi: invest ? net / invest : 0, invest };
}

// Menor preço (passo R$0,05) que entrega a margem desejada. Não é fórmula fechada porque as faixas da Shopee têm degraus.
export function precoMin(k, p, cfg, alvo = 0, max = 1500) {
  for (let pr = 1; pr <= max; pr += 0.05) if (analisar(k, p, cfg, pr).margem >= alvo) return Math.round(pr * 100) / 100;
  return null;
}

export function varrer(k, p, cfg, de, ate, passo) {
  const out = [];
  for (let pr = de; pr <= ate + 1e-9; pr += passo) out.push(analisar(k, p, cfg, pr));
  return out;
}

export function otimizar(k, p, cfg, folga = 0.25) {
  return varrer(k, p, cfg, k.price * (1 - folga), k.price * (1 + folga), 0.1)
    .reduce((m, a) => (a.margem > m.margem ? a : m));
}

export function simular(k, p, cfg, qtd, giro, fatorPreco = 1) {
  const a = analisar(k, p, cfg, k.price * fatorPreco);
  const vendidos = Math.round(qtd * Math.min(1, giro));
  const parados = qtd - vendidos;
  const invest = qtd * (k.cost + k.ext) + vendidos * (k.pack + k.ship);
  const lucro = vendidos * a.net - parados * (k.cost + k.ext);
  return { vendidos, parados, faturamento: vendidos * a.preco, lucro, invest, retorno: invest ? lucro / invest : 0, net: a.net };
}

export function cenarios(k, p, cfg, qtd, giro) {
  const defs = [["Pessimista", 0.9, Math.min(1, giro * 0.7), 0.25], ["Base", 1, giro, 0.5], ["Otimista", 1.05, 1, 0.25]];
  const lista = defs.map(([nome, fp, g, prob]) => ({ nome, prob, ...simular(k, p, cfg, qtd, g, fp) }));
  return { lista, esperado: lista.reduce((s, c) => s + c.prob * c.lucro, 0) };
}
