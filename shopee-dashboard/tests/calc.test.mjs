import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analisar, taxas, precoMin, simular } from "../js/calc.js";
const cfg = JSON.parse(readFileSync(new URL("../data/taxas.json", import.meta.url)));
const p = { vendedor: "CNPJ", imposto: 0.04, devolucao: 0.02, quebra: 0, alvo: 0.2 };
const kit = { cost: 9, ext: 0, pack: 1, ship: 6, ads: 1.8, price: 34.9 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("faixa até R$79,99: 20% + R$4,50", () => { const t = taxas(79.99, cfg, "CNPJ"); near(t.comissao, 15.998); near(t.fixa, 4.5); });
test("degrau em R$80: 14% + R$16", () => { const t = taxas(80, cfg, "CNPJ"); near(t.comissao, 11.2); near(t.fixa, 16); });
test("CPF paga adicional por item", () => near(taxas(50, cfg, "CPF").cpf, 3));
test("item abaixo de R$8 paga 50% de taxa fixa", () => near(taxas(6, cfg, "CNPJ").fixa, 3));
test("ganho líquido do kit de 6 panos", () => near(analisar(kit, p, cfg).net, 34.9 - 6.98 - 4.5 - 1.396 - 0.698 - 1.8 - 6 - 1 - 9));
test("preço de equilíbrio dá lucro >= 0", () => assert.ok(analisar(kit, p, cfg, precoMin(kit, p, cfg, 0)).net >= 0));
test("sem venda, prejuízo = custo do estoque", () => near(simular(kit, p, cfg, 10, 0).lucro, -90));
