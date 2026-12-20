# AP IMPORTADOS · Estoque

App web instalável (PWA) pra controlar o estoque dos lotes: entrada, baixa, busca por nome/SKU, lucro por lote, fotos e etiquetas QR. Next.js + Supabase, hospedado na Vercel. Custo: R$ 0.

## O que o app faz
- **Lotes:** lista com busca por nome, número ou cidade (ex.: "186", "Jundiaí"). Cada lote mostra custo total, custo por unidade, vendido, recebido, lucro realizado, quanto falta pra empatar e lucro final estimado.
- **Buscar:** acha qualquer produto por nome, marca, modelo, SKU ou lote. O botão **📷 QR** lê a etiqueta com a câmera e já abre a baixa do produto.
- **Entrada e baixa:** cada movimento fica no histórico (quem fez, quando). Baixa por venda ML, venda direta, defeito/perda, uso próprio ou ajuste. Na venda registra preço vendido, líquido recebido, nº do pedido e calcula o lucro (líquido menos o custo rateado do lote).
- **Fotos:** toque na foto do produto pra tirar com a câmera.
- **Etiquetas QR:** dentro do lote, "Imprimir etiquetas QR" (folha A4, uma por unidade).
- **Importar:** arquivo .xlsx/.csv ou colar direto do Google Planilhas. Reconhece as colunas sozinho (#, SKU, Produto, Marca, Voltagem, Qtd, Preço de venda...).
- **Baixar planilha:** exporta o lote em .csv (abre no Excel e no Google Planilhas).
- **Taxa do ML:** 35% por padrão (líquido = 65% do preço). Muda em Perfil > Taxa do Mercado Livre.
- **Acesso:** só entra quem o admin liberar. Quem criar conta sem estar liberado fica em "Aguardando liberação" e aparece pra você no Início.

## SKU
Formato `JUN186-001`: código do lote sem traço + número do item. Nas planilhas do Google a coluna SKU é uma fórmula que gera sozinha a partir da coluna #. No app, item cadastrado sem SKU ganha o próximo número do lote.

## Publicar pela primeira vez (uns 20 minutos)

### 1. Supabase (banco, login e fotos)
1. Em https://supabase.com, **New project**. Nome: `AP Importados`. Região: **South America (São Paulo)**. Guarde a senha do banco.
2. **SQL Editor > New query**: cole `supabase/schema.sql` inteiro e clique **Run**.
3. Nova query: cole `supabase/dados-iniciais.sql` e **Run** (cria os lotes 186 Jundiaí e 168 Goiânia com os custos).
4. Libere seu e-mail como admin (troque o e-mail e rode):
   ```sql
   insert into public.emails_permitidos (email, papel) values ('seu-email@gmail.com', 'admin')
     on conflict (email) do update set papel = 'admin';
   ```
5. **Authentication > Sign In / Providers > Email**: desligue **Confirm email** e salve.
6. **Project Settings > API** (ou Data API): copie a **Project URL** e a chave **anon public**.

### 2. Vercel (hospedagem)
1. Em https://vercel.com, entre com o GitHub, **Add New > Project** e importe o repositório `ap-importados-estoque`.
2. Em **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = chave anon public
3. **Deploy**. O endereço sai tipo `ap-importados-estoque.vercel.app`.

### 3. Primeiro uso
1. Abra o endereço no celular, toque em **Primeiro acesso**, use o e-mail liberado e crie a senha.
2. Instale na tela inicial (tela "Como instalar no celular").
3. **Importar** > cole a planilha do Google do lote (selecione da célula A1 até a última linha, Ctrl+C) > escolha o lote > Importar. Faça o mesmo com a de Goiânia.
4. Confira o valor do arremate e frete do lote 168 em Lotes > 168 > Editar.

### Se alguém esquecer a senha
No Supabase, SQL Editor (troque e-mail e senha provisória):
```sql
update auth.users set encrypted_password = crypt('senha-provisoria', gen_salt('bf'))
  where email = 'email@da.pessoa';
```

## Rodar no computador
```bash
cp .env.example .env.local   # preencha com os dados do Supabase
npm install
npm run dev
```

## Planilha do Google atualizando sozinha
O que muda no app (baixa, entrada, preço, nome do produto) vai pra planilha do lote em segundos. A planilha vira espelho do app: edite no app, não na planilha.

Colunas atualizadas (achando o produto pelo SKU): Produto, Marca, Voltagem, **Qtd = quanto ainda tem em estoque**, Preço de venda, Categoria, e no fim "Vendidas (app)", "Situação (app)" e "Atualizado (app)". Produto novo no app ganha linha nova antes do total. As fórmulas de faturamento continuam.

Instalar (uma vez só):
1. Supabase > SQL Editor: rode `supabase/sync-planilha.sql`. No fim ele mostra a **CHAVE**.
2. Abra uma das planilhas dos lotes > **Extensões > Apps Script**. Apague o que tiver, cole `planilha/sincronizar.gs` e preencha no topo a chave pública do Supabase e a CHAVE. Salve.
3. Lá em cima escolha a função **instalar** e clique em **Executar**. Autorize com sua conta Google.
4. **Implantar > Nova implantação** > tipo **App da Web** > Executar como: **Eu** > Quem pode acessar: **Qualquer pessoa** > Implantar. Copie o **URL do app da Web**.
5. Supabase > SQL Editor:
   ```sql
   update public.config set planilha_url = 'COLE_O_URL_AQUI' where id = 1;
   ```
Lote novo: cole o link da planilha dele em Lotes > Editar > "Planilha do Google".

## Aba Caixa (dinheiro em conta e contas a pagar)

Rode uma vez o arquivo `supabase/caixa.sql` no SQL Editor do Supabase. A aba só aparece pro admin.

Pra usar **Gastos** (gastos avulsos já pagos, com categoria e total do mês), rode também `supabase/gastos.sql`.

## Painel, encalhados e notificações

1. Rode `supabase/novidades.sql` no SQL Editor do Supabase.
2. Na Vercel (Settings > Environment Variables) adicione `NEXT_PUBLIC_VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`
   (gere com `npx web-push generate-vapid-keys`) e faça Redeploy.
3. No app, toque no sino > "Ligar notificações neste aparelho" > "Enviar teste".
   No iPhone, só funciona com o app instalado na tela de início.
