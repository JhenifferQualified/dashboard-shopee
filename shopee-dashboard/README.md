# Dashboard Shopee

Página estática (HTML/CSS/JS puro, sem dependências) para calcular margem, taxas da Shopee por faixa de preço, simulador de compra e diagnóstico. Dados salvos no navegador (localStorage); exporta/importa JSON e CSV.

## Publicar no GitHub Pages
1. Crie um repositório e envie estes arquivos para a branch `main`.
2. **Settings → Pages → Source: GitHub Actions**. O workflow `pages.yml` publica a cada push.
3. Teste local: `npm run dev` e abra http://localhost:8080 (abrir o `index.html` direto funciona, mas usa taxas embutidas).

## Atualização automática das taxas
A Shopee não tem API pública de taxas (a Central do Vendedor exige login). Por isso o workflow `atualizar-taxas.yml` roda toda segunda:
1. baixa as páginas listadas em `scripts/fontes.json`;
2. usa a API da Anthropic para extrair a tabela de faixas;
3. valida (faixas crescentes, % entre 5 e 30, fixa até R$ 60);
4. se **2+ fontes concordam**, faz commit e republica; se divergem, abre um **Pull Request** para você revisar;
5. se nada válido for encontrado, o workflow falha e o GitHub avisa você. O `taxas.json` anterior é mantido.

Configuração: **Settings → Secrets and variables → Actions → New secret** `ANTHROPIC_API_KEY`; **Settings → Actions → General → Workflow permissions: Read and write** e marque *Allow GitHub Actions to create pull requests*. Cada execução usa poucas chamadas pagas da API.
Adicione a URL oficial da Shopee em `scripts/fontes.json` se tiver uma página pública estável.

## Limites conhecidos
- Fontes de imprensa podem divergir ou atrasar; confira sempre na Central do Vendedor.
- A regra de CPF (adicional de R$ 3 por item) é descrita de formas diferentes pelas fontes.
- Não considera frete grátis/cupons/Pix além do que está embutido nas faixas; Ads, frete, imposto e devolução são premissas suas.
- Não é aconselhamento contábil.

## Testes
`npm test` (motor de cálculo em `js/calc.js`).
