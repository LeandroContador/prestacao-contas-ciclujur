# Prestação de Contas — CICLUJUR/PA (Conta Cora)

Página pública de prestação de contas da conta operacional (Banco Cora) da
**CICLUJUR/PA**, aberta a todos os associados. Mostra entradas e saídas por
categoria, fluxo de caixa mês a mês (com detalhamento ao clicar) e o percentual
de associados em dia — tudo gerado a partir do sistema de Tesouraria.

É um site **estático** (um único `index.html`, sem servidor), pensado para
hospedagem gratuita com publicação automática a cada atualização.

---

## Conteúdo do repositório

| Arquivo | O que é |
|---|---|
| `index.html` | A página pronta (gerada). **É o único arquivo que precisa ser publicado.** |
| `publicar.ps1` | Script que regera a página e envia para o GitHub (commit + push). |
| `README.md` | Este arquivo. |

> O **gerador** (`gen_html_prestacao.py`) fica no projeto da Tesouraria
> (`../Sistema CiclujurPA/`), porque precisa acessar o banco `ciclujur.db`.
> Ele lê o banco e escreve o `index.html` aqui. O banco **nunca** vai para o repositório.

---

## Como atualizar a página (fechamento mensal)

1. No gerador, abra `../Sistema CiclujurPA/gen_html_prestacao.py` e acrescente a
   **linha do mês** em `FECHAMENTOS` com o saldo reconciliado com o extrato Cora.
   Exemplo, ao fechar dezembro:
   ```python
   FECHAMENTOS = {
       ...,
       11: 631.79,
       12: 000.00,   # <-- saldo da Cora em 31/12, conferido com o extrato
   }
   ```
2. Rode o script de publicação (regera + envia):
   ```powershell
   .\publicar.ps1
   ```
   Ou, só para gerar sem publicar:
   ```powershell
   cd "..\Sistema CiclujurPA"
   python gen_html_prestacao.py "..\prestacao-contas-site\index.html"
   ```
3. O gerador imprime uma **conferência** mês a mês. O campo *resíduo* é o valor
   das transferências internas (ex.: PagBank → Cora) — é esperado; qualquer outra
   divergência indica erro e deve ser investigada antes de publicar.

Tudo o mais (entradas/saídas por categoria, lançamentos analíticos das saídas,
% de adimplência) é calculado **direto do banco** a cada execução.

---

## Proteção de dados pessoais

A página é pública, então o gerador aplica automaticamente:

- **Remove CPF/CNPJ** de todas as descrições.
- **Remove nomes de pessoas** (associados e funcionários/colaboradores) dos
  lançamentos de saída. A base de associados é lida do banco; funcionários e
  colaboradores conhecidos ficam em `EXTRA_NOMES` no gerador. Há ainda uma rede
  de segurança que remove nomes não cadastrados. Empresas e órgãos
  (Equatorial, G North, Caixa Econômica, DARF/INSS/FGTS) são preservados.
- **Associados em dia**: mostrado só de forma **agregada** (percentual e
  contagem), sem identificar ninguém.

> Ao incluir um novo colaborador que recebe pagamentos, acrescente o nome em
> `EXTRA_NOMES` para garantir a proteção.

---

## Hospedagem (grátis, com deploy automático)

Qualquer uma das opções publica o `index.html` automaticamente a cada `git push`.

### Opção A — Cloudflare Pages (recomendada)
Aceita repositório privado de graça, domínio/subdomínio próprio e CDN rápido.
1. Suba este repositório para o GitHub (pode ser **privado**).
2. Em **Cloudflare → Pages → Create a project → Connect to Git**, selecione o repo.
3. Build command: *(em branco)*. Output directory: `/` (raiz).
4. Deploy. A cada `git push`, o site atualiza sozinho.

### Opção B — GitHub Pages
De graça para repositório **público** (em repo privado exige plano pago).
1. Suba o repositório para o GitHub.
2. **Settings → Pages → Source: Deploy from a branch → `main` / root**.
3. O site fica em `https://<usuario>.github.io/<repo>/`.

Como a página é totalmente anônima/agregada, não há problema em repositório público.

---

## Primeira configuração do Git (uma vez)

```powershell
cd "..\prestacao-contas-site"
git init
git add .
git commit -m "Prestacao de contas - versao inicial"
git branch -M main
git remote add origin https://github.com/<usuario>/<repo>.git
git push -u origin main
```

Depois disso, as atualizações mensais são só `.\publicar.ps1`.
