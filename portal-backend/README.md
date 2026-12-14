# Portal do Associado — backend (Apps Script)

Login individual para cada associado ver seu histórico de contribuições (2025→atual),
sem expor dados no site estático. O site chama este Web App; ele valida e devolve só os dados da pessoa.

## Peças
- **Planilha-ponte (privada):** `CICLUJUR - Portal Associado (dados privados)`
  ID `1iPrCKGAAgY4JTGIbOB691MZ_K1m-cgDAHiGieypN0bc`
  Abas: `roster` (login, matrícula, PIN inicial) · `historico` (2025→atual) · `auth_state` (senhas — só o Apps Script escreve).
- **Exportador:** `Sistema CiclujurPA/portal_export.py` — regrava `roster`+`historico` do `ciclujur.db`. **Não** toca em `auth_state`.
- **Backend:** `Code.gs` (este diretório).
- **Site:** `gen_html_prestacao.py` (constante `PORTAL_API`) injeta a tela de login.

## Deploy do Web App (1ª vez)
1. Abra https://script.google.com → **Novo projeto**.
2. Cole o conteúdo de `Code.gs` (substituindo o `Code.gs` padrão). Salve.
3. **Implantar → Nova implantação → Tipo: App da Web**.
   - Descrição: `portal ciclujur`
   - **Executar como: Eu** (leandrofcontabil@gmail.com)
   - **Quem pode acessar: Qualquer pessoa**
4. **Implantar** → autorize o acesso (tela do Google; é seu próprio script lendo sua planilha).
5. Copie a **URL do app da Web** (`.../exec`).
6. Em `gen_html_prestacao.py`, ponha a URL em `PORTAL_API`, regenere o site e publique.

> Projeto Apps Script **standalone** (não precisa ficar vinculado à planilha): o ID da planilha
> já está fixo em `SHEET_ID` dentro do `Code.gs`. Mas a conta que publica precisa ter acesso de
> edição à planilha-ponte (leandrofcontabil é o dono — ok).

## Atualizar o código depois
Editou `Code.gs`? **Implantar → Gerenciar implantações →** (lápis) **→ Nova versão → Implantar**.
A URL `/exec` permanece a mesma (não precisa mexer no site).

## Reset de senha (tesouraria)
Esqueceu a senha → **a tesouraria reseta**, assim:
1. Abra a planilha-ponte → aba **`auth_state`**.
2. Apague a **linha inteira** da matrícula da pessoa.
3. Pronto: no próximo acesso ela entra de novo com o **PIN inicial** (4 últimos dígitos do celular) e define nova senha.

Trocar o celular de alguém? Atualize `associados.telefone` no sistema (o PIN inicial vem dos 4 últimos
dígitos), rode `portal_export.py`, e resete como acima se ela ainda não tiver senha própria.

## Segurança (resumo honesto)
- Senha nunca é guardada em texto — só `salt` + hash (HMAC-SHA256 iterado 50.000×).
- PIN inicial de 4 dígitos é fraco por natureza → por isso a troca obrigatória no 1º acesso.
- Bloqueio após 5 tentativas erradas (~15 min). Sem auto-reset: reset é manual pela tesouraria.
- O site estático **não** contém dados individuais; tudo vem do Web App após autenticar.
- CPF **nunca** entra na planilha-ponte nem no portal.
