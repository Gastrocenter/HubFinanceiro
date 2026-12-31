import { describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chavePublica = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const TABELAS = ["perfis_usuarios", "auditoria", "sync_jobs", "prodoctor_payload_bruto", "unidades", "profissionais", "convenios", "de_para", "recebiveis", "pendencias", "repasses", "titulos_repasse", "plano_financeiro", "contas_pagar_receber", "categorias", "categoria_do_item", "grupos_do_dre", "grupo_do_item", "codigos_de_integracao", "omie_apps", "omie_jobs", "omie_payload_bruto", "omie_webhook_eventos", "omie_registros", "categoria_omie_do_item", "departamento_omie_da_unidade", "cadastro_omie_ligado", "omie_fila_de_envio", "extrato_leituras", "extrato_linhas", "conciliacoes", "conta_corrente_do_prodoctor"] as const;
/** Visões: não aceitam escrita por natureza (o Postgres recusa antes da permissão), então só a leitura é testada. */
const VISOES = ["categorias_omie_lancaveis"] as const;
const filtrosDeTeste = {
  p_natureza: "pagar", p_aba: "todas", p_de: "2026-10-01", p_ate: "2026-10-31", p_tipo_data: "vencimento",
  p_situacoes: [], p_categorias: [], p_fornecedor: null,
};
/** Corpos com colunas reais: assim a recusa só pode ser de permissão, não de pedido malformado. */
const CORPO_VALIDO: Record<(typeof TABELAS)[number], Record<string, unknown>> = {
  perfis_usuarios: { usuario_id: "00000000-0000-0000-0000-000000000000", perfil: "admin" },
  auditoria: { acao: "invasao" },
  sync_jobs: { empresa: "X", rota: "/x", caminho_da_lista: "x" },
  prodoctor_payload_bruto: { job_id: 1, empresa: "X", rota: "/x", corpo_pedido: {}, pagina: 1, payload: {} },
  unidades: { nome: "x" },
  profissionais: { nome: "x" },
  convenios: { nome: "x" },
  de_para: { empresa: "X", tipo: "unidade", codigo_origem: "1", nome_origem: "x", unidade_id: 1 },
  recebiveis: { empresa: "X", codigo_local: "1", conta: "1", linha: "1", mes: "2026-10", data: "2026-10-01" },
  pendencias: { tipo: "x", empresa: "X", referencia: "x", descricao: "x" },
  repasses: { empresa: "X", codigo_local: "1", conta: "1", linha: "1", mes: "2026-10", numero_repasse: "1", data_repasse: "2026-10-01", data: "2026-09-01" },
  titulos_repasse: { empresa: "X", mes: "2026-10", numero_repasse: "1", nome_profissional_origem: "x", data_repasse: "2026-10-01", linhas: 1, total_exato: "1", total_centavos: 100 },
  plano_financeiro: { empresa: "X", tipo: "conta_contabil", codigo: "1", nome: "x" },
  contas_pagar_receber: { empresa: "X", codigo_local: "1", numero: "1", mes: "2026-10", data_inclusao: "2026-10-01" },
  categorias: { natureza: "pagar", nome: "Invasão" },
  categoria_do_item: { natureza: "pagar", item: "x", categoria_id: 1 },
  grupos_do_dre: { slug: "invasao", nome: "Invasão", secao: "despesa", ordem: 99 },
  grupo_do_item: { natureza: "pagar", item: "x", grupo: "investimento" },
  codigos_de_integracao: { prefixo: "F", nome_comparavel: "invasao", nome: "Invasão", numero: 999 },
  omie_apps: { codigo: "invasao", nome: "Invasão" },
  omie_jobs: { app: "stella", tipo: "categoria", modo: "listar", chave_idempotencia: "invasao" },
  omie_payload_bruto: { job_id: 1, app: "stella", tipo: "categoria", pedido: {}, pagina: 1, payload: {} },
  omie_webhook_eventos: { payload: {} },
  omie_registros: { app: "stella", tipo: "categoria", codigo_omie: "invasao", dados: {} },
  categoria_omie_do_item: { app: "stella", natureza: "pagar", item: "x", codigo_omie: "1.01" },
  departamento_omie_da_unidade: { unidade: "stella", codigo_omie: "x" },
  cadastro_omie_ligado: { app: "stella", tipo: "Fornecedor", nome: "x", codigo_omie: "1" },
  extrato_leituras: { app: "stella", conta_corrente: "1", de: "2026-10-01", ate: "2026-10-31", pedido: {}, payload: {} },
  extrato_linhas: { app: "stella", conta_corrente: "1", codigo_omie: "1", data: "2026-10-01", valor: "1", historico: "x", dados: {}, ultima_leitura: 1 },
  conciliacoes: { linha_id: 1, estado: "ignorada", motivo: "x" },
  conta_corrente_do_prodoctor: { app: "stella", conta_corrente: "1", conta_do_prodoctor: "x" },
  omie_fila_de_envio: { chave: "PD-X-1-1", app: "stella", natureza: "receber", origem: {}, automatico: true },
};

/** Funções com argumentos reais, pelo mesmo motivo. */
const FUNCOES: Record<string, Record<string, unknown>> = {
  gravar_extrato: { p_leitura_id: 1, p_saldos: {}, p_movimentos: [] },
  candidatas_da_conciliacao: { p_app: "stella", p_conta_corrente: "1", p_de: "2026-10-01", p_ate: "2026-10-31" },
  conciliar_linha: { p_linha_id: 1, p_conta_id: 1, p_usuario: "00000000-0000-0000-0000-000000000000" },
  conciliar_linhas: { p_pares: [], p_usuario: "00000000-0000-0000-0000-000000000000" },
  ignorar_linha: { p_linha_id: 1, p_motivo: "x", p_usuario: "00000000-0000-0000-0000-000000000000" },
  desfazer_conciliacao: { p_linha_id: 1, p_usuario: "00000000-0000-0000-0000-000000000000" },
  importar_extrato: { p_app: "stella", p_conta_corrente: "1", p_formato: "ofx", p_de: "2026-10-01", p_ate: "2026-10-31", p_saldo: null, p_movimentos: [], p_usuario: "00000000-0000-0000-0000-000000000000" },
  desfazer_importacao: { p_leitura_id: 1, p_usuario: "00000000-0000-0000-0000-000000000000" },
  reivindicar_proximo_job: { p_posse_segundos: 60 },
  registrar_erro_job: { p_id: 1, p_mensagem: "x", p_definitivo: true },
  liberar_job: { p_id: 1 },
  reivindicar_job_omie: { p_posse_segundos: 60 },
  registrar_erro_job_omie: { p_id: 1, p_mensagem: "x", p_definitivo: true },
  liberar_job_omie: { p_id: 1 },
  marcar_ausentes_omie: { p_job_id: 1 },
  aplicar_plano_de_cadastro: { p_empresa: "X", p_tipo: "unidade", p_plano: {} },
  aplicar_mes_de_procedimentos: { p_empresa: "X", p_mes: "2026-10", p_diferenca: {} },
  conferir_receita_do_job: { p_job_id: 1 },
  resumo_receita: { p_mes: "2026-10", p_aba: "todas" },
  meses_com_receita: {},
  aplicar_mes_de_repasses: { p_empresa: "X", p_mes: "2026-10", p_diferenca: {} },
  conferir_repasse_do_job: { p_job_id: 1 },
  resumo_repasses: { p_mes: "2026-10", p_aba: "todas" },
  a_repassar: { p_aba: "todas" },
  meses_com_repasse: {},
  integridade_das_exportacoes: {},
  resolver_pendencia: { p_id: 1, p_usuario: "00000000-0000-0000-0000-000000000000", p_justificativa: "x" },
  aplicar_plano_financeiro: { p_empresa: "X", p_tipo: "conta_contabil", p_itens: [] },
  aplicar_mes_de_contas: { p_empresa: "X", p_mes: "2026-10", p_diferenca: {} },
  conferir_contas_do_job: { p_job_id: 1 },
  resumo_contas: { p_mes: "2026-10" },
  contas_a_pagar_do_mes: { p_mes: "2026-10" },
  meses_com_contas: {},
  totais_contas: { p_mes: "2026-10" },
  natureza_da_conta: { p_situacao: "PAGAR" },
  sinais_dos_profissionais: {},
  expurgar_payload_de_exportacao: { p_dias: 120 },
  revisar_cadastro: { p_de_para_id: 1, p_usuario: "00000000-0000-0000-0000-000000000000", p_eh_medico: true },
  itens_para_categorizar: {},
  definir_categoria_do_item: { p_natureza: "pagar", p_item: "x", p_categoria_id: 1, p_usuario: "00000000-0000-0000-0000-000000000000" },
  salvar_categoria: { p_natureza: "pagar", p_id: null, p_nome: "x", p_usuario: "00000000-0000-0000-0000-000000000000" },
  slug_da_categoria: { p_nome: "x" },
  item_sem_unidade: { p_nome: "x" },
  unidade_do_plano: { p_codigo: "1" },
  natureza_do_plano: { p_codigo: "1.01" },
  contas_filtradas: filtrosDeTeste,
  listar_contas: filtrosDeTeste,
  totais_contas_filtradas: filtrosDeTeste,
  resumo_por_categoria: filtrosDeTeste,
  conferir_itens_sem_categoria: {},
  conferir_convenios_sem_unidade: {},
  definir_unidade_do_convenio: { p_de_para_id: 1, p_unidade: "sabin", p_usuario: "00000000-0000-0000-0000-000000000000" },
  marcar_convenios_sem_unidade: { p_de_para_ids: [1], p_usuario: "00000000-0000-0000-0000-000000000000" },
  convenio_na_aba: { p_unidade: "sabin", p_aba: "todas" },
  validar_aba: { p_aba: "todas" },
  resultado_do_mes: { p_mes: "2026-10", p_aba: "todas", p_hoje: "2026-10-15" },
  contas_do_resultado: { p_aba: "todas" },
  planilha_omie_categorias: { p_de: "2026-01-01", p_ate: "2026-12-01" },
  planilha_omie_cadastros: { p_de: "2026-01-01", p_ate: "2026-12-01" },
  planilha_omie_medicos: { p_de: "2026-01" },
  realizado_por_mes: { p_aba: "todas", p_de: "2026-01", p_ate: "2026-10" },
  realizado_por_categoria: { p_mes: "2026-10", p_aba: "todas" },
  listar_procedimentos: { p_mes: "2026-10", p_aba: "todas", p_filtro: "todos" },
  producao_por_profissional: { p_mes_de: "2026-10", p_mes_ate: "2026-10", p_aba: "todas" },
  producao_do_profissional: { p_profissional_id: 1, p_mes_de: "2026-10", p_mes_ate: "2026-10", p_aba: "todas" },
  producao_por_convenio: { p_mes: "2026-10", p_aba: "todas" },
  resumo_do_convenio: { p_convenio_id: 1, p_mes_de: "2026-05", p_mes_ate: "2026-10" },
  contas_do_convenio: { p_convenio_id: 1 },
  contas_dos_lotes: { p_lotes: ["1"] },
  demonstrativo_de_repasse: { p_mes: "2026-10", p_aba: "todas", p_profissional_id: 1 },
  fluxo_de_caixa: { p_aba: "todas", p_de: "2026-10-01", p_ate: "2026-10-31" },
  maiores_por_valor: { p_natureza: "pagar", p_aba: "todas", p_de: "2026-10-01", p_ate: "2026-10-31" },
  movimento_por_conta_corrente: { p_aba: "todas", p_de: "2026-10-01", p_ate: "2026-10-31" },
  movimentos_da_conta_corrente: { p_aba: "todas", p_de: "2026-10-01", p_ate: "2026-10-31", p_conta: "x" },
  dre_do_periodo: { p_aba: "todas", p_mes_de: "2026-10", p_mes_ate: "2026-10" },
  contas_do_dre: { p_aba: "todas", p_mes: "2026-10", p_grupo: "investimento" },
  definir_grupo_do_item: { p_natureza: "pagar", p_item: "x", p_grupo: null, p_usuario: "00000000-0000-0000-0000-000000000000" },
  conferir_itens_sem_grupo_do_dre: {},
  nome_comparavel: { p_nome: "x" },
  codigos_de_integracao: { p_prefixo: "F", p_nomes: ["Invasão"] },
  categoria_principal_dos_fornecedores: { p_de: "2026-10-01", p_ate: "2026-10-31" },
  movimentos_do_periodo: { p_aba: "todas", p_de: "2026-10-01", p_ate: "2026-10-31" },
  cnpj_valido: { p_cnpj: "11222333000181" },
  cpf_valido: { p_cpf: "52998224725" },
  cpf_mascarado: { p_cpf: "52998224725" },
  definir_pj_do_profissional: { p_profissional_id: 1, p_cnpj: null, p_razao_social: null, p_usuario: "00000000-0000-0000-0000-000000000000" },
  app_da_unidade: { p_unidade: "stella" },
  definir_categoria_omie_do_item: { p_app: "stella", p_natureza: "pagar", p_item: "x", p_codigo: null, p_usuario: "00000000-0000-0000-0000-000000000000" },
  ligar_categorias_omie_sugeridas: { p_app: "stella", p_natureza: "pagar", p_ligacoes: [], p_usuario: "00000000-0000-0000-0000-000000000000" },
  departamento_omie_valido: { p_app: "stella", p_codigo: "x" },
  definir_departamento_da_unidade: { p_unidade: "stella", p_codigo: null, p_usuario: "00000000-0000-0000-0000-000000000000" },
  definir_cadastro_omie: { p_app: "stella", p_tipo: "Fornecedor", p_nome: "x", p_codigo: null, p_usuario: "00000000-0000-0000-0000-000000000000" },
  prontidao_omie: {},
  prontidao_omie_das_contas: { p_ids: [1] },
  registrar_aprovacoes_omie: { p_chaves: ["PD-X-1-1"], p_valores: [1], p_decisao: "aprovado", p_motivo: null, p_usuario: null },
  conferir_de_para_do_omie: {},
  definir_envio_automatico: { p_app: "stella", p_ligado: false, p_usuario: "00000000-0000-0000-0000-000000000000", p_natureza: "pagar" },
  prontos_para_o_automatico: {},
  soltar_excluidos_do_omie: {},
  favorecido_no_omie: { p_app: "stella", p_codigo: "1", p_integracao: null },
  favorecido_da_conta: { p_app: "stella", p_tipo: "Fornecedor", p_nome: "x" },
  conta_do_omie_cash: { p_app: "stella", p_codigo: "1" },
  favorecido_do_titulo: { p_chave: "x", p_app: "stella", p_codigo: "1", p_integracao: null, p_conta_corrente: "1", p_contas: [1] },
  baixas_do_omie_das_contas: {},
  enfileirar_envio_automatico: {},
  enfileirar_envio_em_massa: { p_natureza: "receber", p_aba: "todas", p_titulos: 1, p_total: 1, p_usuario: "00000000-0000-0000-0000-000000000000" },
  reivindicar_envios: { p_limite: 1, p_posse_segundos: 60 },
  concluir_envios: { p_resultados: [] },
  definir_perfis_do_usuario: {
    p_usuario: "00000000-0000-0000-0000-000000000000",
    p_perfis: ["admin"],
    p_ator: "00000000-0000-0000-0000-000000000000",
  },
};

function chamar(tabela: string, init: RequestInit = {}) {
  return fetch(`${url}/rest/v1/${tabela}`, {
    ...init,
    headers: {
      apikey: chavePublica!,
      Authorization: `Bearer ${chavePublica}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
}

describe.skipIf(!url || !chavePublica)("isolamento do navegador (chave pública)", () => {
  for (const visao of VISOES) {
    it(`não lê nada de ${visao}`, async () => {
      const resposta = await chamar(`${visao}?select=*`);
      const corpo = await resposta.json();
      expect(resposta.status).toBe(401);
      expect(corpo.code).toBe("42501");
    });
  }

  for (const tabela of TABELAS) {
    it(`não lê nada de ${tabela}`, async () => {
      const resposta = await chamar(`${tabela}?select=*`);
      const corpo = await resposta.json();
      // 42501 = permission denied. Um 404 (tabela inexistente) não vale como prova.
      expect(resposta.status).toBe(401);
      expect(corpo.code).toBe("42501");
    });

    it(`não grava em ${tabela}`, async () => {
      const corpo = CORPO_VALIDO[tabela];
      const resposta = await chamar(tabela, { method: "POST", body: JSON.stringify(corpo) });
      expect(resposta.status).toBe(401);
      expect((await resposta.json()).code).toBe("42501");
    });
  }

  for (const [funcao, argumentos] of Object.entries(FUNCOES)) {
    it(`não executa a função ${funcao}`, async () => {
      const resposta = await chamar(`rpc/${funcao}`, { method: "POST", body: JSON.stringify(argumentos) });
      expect(resposta.status).toBe(401);
      expect((await resposta.json()).code).toBe("42501");
    });
  }
});
