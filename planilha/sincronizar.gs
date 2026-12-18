/**
 * AP IMPORTADOS · atualiza as planilhas dos lotes com o estoque do app.
 *
 * O app avisa este script sempre que algo muda (entrada, baixa, edição de produto).
 * Também roda sozinho a cada 5 minutos, por garantia.
 *
 * O que ele mexe em cada planilha (aba "Produtos"), achando o produto pelo SKU:
 *   Produto, Marca, Voltagem, Qtd (= quanto ainda tem em estoque), Preço de venda, Categoria
 *   + colunas "Vendidas (app)", "Situação (app)" e "Atualizado (app)" no fim da tabela.
 * Produto novo no app entra numa linha nova antes do total. As fórmulas da planilha continuam.
 */

// ====== PREENCHA AQUI ======
const SUPABASE_URL = 'https://izmrsegiaamhsxdwrkpz.supabase.co';
const SUPABASE_CHAVE_PUBLICA = 'COLE_AQUI_A_PUBLISHABLE_OU_ANON_KEY';
const CHAVE_PLANILHA = 'COLE_AQUI_A_CHAVE_QUE_O_SQL_MOSTROU';
// ===========================

const ABA = 'Produtos';
const EXTRAS = ['Vendidas (app)', 'Situação (app)', 'Atualizado (app)'];

/** Rode 1 vez (botão Executar com "instalar" selecionado) pra autorizar e ligar o ciclo de 5 min. */
function instalar() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sincronizar').timeBased().everyMinutes(5).create();
  sincronizar();
}

/** Chamado pelo app (aviso automático). */
function doPost() {
  sincronizar();
  return ContentService.createTextOutput('ok');
}

/** Abrir o endereço do script no navegador também atualiza. */
function doGet() {
  sincronizar();
  return ContentService.createTextOutput('Planilhas atualizadas: ' + new Date().toLocaleString('pt-BR'));
}

function sincronizar() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(25000)) return; // já tem uma atualização rodando
  try {
    const lotes = buscarDados();
    lotes.forEach((lote) => {
      if (!lote.planilha_id) return;
      try {
        atualizarPlanilha(lote);
      } catch (e) {
        console.error('Lote ' + lote.lote + ': ' + e);
      }
    });
  } finally {
    trava.releaseLock();
  }
}

function buscarDados() {
  const resp = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/planilha_dados', {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: SUPABASE_CHAVE_PUBLICA, Authorization: 'Bearer ' + SUPABASE_CHAVE_PUBLICA },
    payload: JSON.stringify({ p_chave: CHAVE_PLANILHA }),
    muteHttpExceptions: true,
  });
  if (resp.getResponseCode() !== 200) throw new Error('Supabase respondeu ' + resp.getResponseCode() + ': ' + resp.getContentText());
  return JSON.parse(resp.getContentText()) || [];
}

const normal = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function atualizarPlanilha(lote) {
  const aba = SpreadsheetApp.openById(lote.planilha_id).getSheetByName(ABA);
  if (!aba) throw new Error('Aba "' + ABA + '" não encontrada');

  // Cabeçalho e colunas extras
  let largura = aba.getLastColumn();
  let cab = aba.getRange(1, 1, 1, largura).getValues()[0].map(String);
  EXTRAS.forEach((t) => {
    if (cab.indexOf(t) < 0) {
      largura++;
      aba.getRange(1, largura).setValue(t).setFontWeight('bold');
      cab.push(t);
    }
  });
  const col = (teste) => cab.findIndex((t) => teste(normal(t))) + 1; // 1-based, 0 = não tem
  const C = {
    num: col((t) => t === '#'),
    sku: col((t) => t === 'sku'),
    produto: col((t) => t.startsWith('produto')),
    marca: col((t) => t.startsWith('marca')),
    voltagem: col((t) => t.startsWith('voltagem')),
    qtd: col((t) => t === 'qtd' || t.startsWith('quantidade')),
    preco: col((t) => t.startsWith('preco de venda')),
    categoria: col((t) => t.startsWith('categoria')),
    vendidas: col((t) => t === 'vendidas (app)'),
    situacao: col((t) => t === 'situacao (app)'),
    atualizado: col((t) => t === 'atualizado (app)'),
  };
  if (!C.num || !C.sku) throw new Error('Faltam as colunas # e SKU');

  // Linhas de produto = linhas com número na coluna #
  let ultima = aba.getLastRow();
  let dados = aba.getRange(1, 1, ultima, largura).getValues();
  const linhaDoSku = {};
  let ultimaItem = 1, maiorNum = 0;
  for (let i = 1; i < dados.length; i++) {
    const n = Number(dados[i][C.num - 1]);
    if (dados[i][C.num - 1] !== '' && Number.isFinite(n)) {
      ultimaItem = i + 1;
      maiorNum = Math.max(maiorNum, n);
      const sku = String(dados[i][C.sku - 1]).trim().toUpperCase();
      if (sku) linhaDoSku[sku] = i + 1;
    }
  }

  const agora = new Date();
  lote.produtos.forEach((p) => {
    let linha = linhaDoSku[String(p.sku).toUpperCase()];
    if (!linha) {
      // Produto novo: abre linha antes da última, copia a última pra cima (mantém fórmulas e totais)
      aba.insertRowBefore(ultimaItem);
      aba.getRange(ultimaItem + 1, 1, 1, largura).copyTo(aba.getRange(ultimaItem, 1, 1, largura));
      Object.keys(linhaDoSku).forEach((s) => { if (linhaDoSku[s] >= ultimaItem) linhaDoSku[s]++; });
      linha = ultimaItem + 1;
      ultimaItem = linha;
      // limpa os dados copiados da linha de cima (fórmulas ficam)
      aba.getRange(linha, 1, 1, largura).getFormulas()[0].forEach((f, j) => {
        if (!f) aba.getRange(linha, j + 1).clearContent();
      });
      // link de pesquisa no ML do produto novo (no lugar do link copiado da linha de cima)
      const pesquisa = col((t) => t.startsWith('pesquisa'));
      if (pesquisa) {
        const url = 'https://lista.mercadolivre.com.br/' + encodeURIComponent(normal(p.descricao).replace(/[^a-z0-9]+/g, '-'));
        aba.getRange(linha, pesquisa).setRichTextValue(
          SpreadsheetApp.newRichTextValue().setText('Abrir busca').setLinkUrl(url).build());
      }
      maiorNum++;
      aba.getRange(linha, C.num).setValue(maiorNum);
      linhaDoSku[String(p.sku).toUpperCase()] = linha;
      // o SKU sai pela fórmula da planilha; se o número não bater com o SKU do app, escreve na Obs.
      const esperado = Number(String(p.sku).split('-').pop());
      if (esperado !== maiorNum) {
        const obs = col((t) => t.startsWith('obs'));
        if (obs) aba.getRange(linha, obs).setValue('SKU no app: ' + p.sku);
      }
    }
    const escrever = (c, v) => { if (c && v !== null && v !== undefined) aba.getRange(linha, c).setValue(v); };
    escrever(C.produto, p.descricao);
    escrever(C.marca, p.marca);
    escrever(C.voltagem, p.voltagem);
    escrever(C.qtd, p.qtd_atual);
    escrever(C.preco, p.preco_venda);
    escrever(C.categoria, p.categoria);
    escrever(C.vendidas, p.vendidas);
    escrever(C.situacao, p.status);
    escrever(C.atualizado, agora);
  });
  if (C.atualizado) aba.getRange(2, C.atualizado, Math.max(1, ultimaItem - 1), 1).setNumberFormat('dd/MM HH:mm');
}
