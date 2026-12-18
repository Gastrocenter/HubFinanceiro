import { describe, expect, it } from "vitest";
import { classificarPendencia } from "./classificar-pendencia";

describe("classificarPendencia", () => {
  it("procedimento e repasse que sumiram são 'excluído' e apontam para o registro no mês", () => {
    expect(classificarPendencia({ tipo: "procedimento_sumiu", referencia: "1:4521:2", detalhes: { mes: "2026-10" } })).toEqual({
      categoria: "excluido",
      origem: { texto: "Unidade 1, conta 4521, linha 2", link: "/receita?mes=2026-10" },
      resolveAMao: true,
    });
    expect(classificarPendencia({ tipo: "repasse_sumiu", referencia: "1:4521:2:8908", detalhes: { mes: "2026-10" } })).toEqual({
      categoria: "excluido",
      origem: { texto: "Unidade 1, conta 4521, linha 2, lote 8908", link: "/repasses?mes=2026-10" },
      resolveAMao: true,
    });
  });

  it("conta a pagar/receber que sumiu é 'excluído' e aponta para as contas do mês de vencimento (issue 08b)", () => {
    expect(
      classificarPendencia({ tipo: "conta_sumiu", referencia: "1:52001", detalhes: { mes: "2026-10", vencimento: "2026-11-05", situacao: "PAGAR" } }),
    ).toEqual({
      categoria: "excluido",
      origem: { texto: "Unidade 1, conta a pagar nº 52001", link: "/contas/pagar?aba=todas&de=2026-11-01&ate=2026-11-30" },
      resolveAMao: true,
    });
    // A receber vai para a página a receber (issue 11): a página antiga mostrava as duas.
    expect(
      classificarPendencia({ tipo: "conta_sumiu", referencia: "1:9", detalhes: { vencimento: "2026-02-10", situacao: "RECEBIDA" } }).origem,
    ).toEqual({ texto: "Unidade 1, conta a receber nº 9", link: "/contas/receber?aba=todas&de=2026-02-01&ate=2026-02-28" });
    expect(classificarPendencia({ tipo: "conta_sumiu", referencia: "1:52001", detalhes: { mes: "2026-10" } }).origem.link).toBe("/contas/pagar?aba=todas");
  });

  it("repasse sem procedimento aponta para o lote no mês do repasse", () => {
    expect(
      classificarPendencia({
        tipo: "repasse_sem_procedimento",
        referencia: "1:4521:2",
        detalhes: { mes: "2026-10", data: "2026-08-03", numero_repasse: "8908" },
      }),
    ).toEqual({
      categoria: "repasse",
      origem: { texto: "Unidade 1, conta 4521, linha 2, lote 8908", link: "/repasses?mes=2026-10" },
      resolveAMao: true,
    });
  });

  it("glosa após repasse aponta para o procedimento e os lotes, no mês do primeiro repasse", () => {
    expect(
      classificarPendencia({
        tipo: "glosa_apos_repasse",
        referencia: "1:4521:2|valorGlosa=30",
        detalhes: {
          procedimento: "1:4521:2",
          repasses: [
            { numeroRepasse: "8908", dataRepasse: "2026-10-20", valorRepassadoMedico: "82" },
            { numeroRepasse: "8999", dataRepasse: "2026-11-20", valorRepassadoMedico: "0" },
          ],
          glosa: { valorGlosa: { antes: null, depois: "30" } },
        },
      }),
    ).toEqual({
      categoria: "glosa",
      origem: { texto: "Unidade 1, conta 4521, linha 2, lotes 8908 e 8999", link: "/repasses?mes=2026-10" },
      resolveAMao: true,
    });
  });

  it("de-para aponta para os cadastros e não se resolve à mão (D-C)", () => {
    expect(classificarPendencia({ tipo: "profissional_sem_par", referencia: "Dra. Ana Teste", detalhes: { mes: "2026-10" } })).toEqual({
      categoria: "de_para",
      origem: { texto: "Profissional “Dra. Ana Teste”", link: "/cadastros" },
      resolveAMao: false,
    });
    expect(classificarPendencia({ tipo: "convenio_ambiguo", referencia: "Plano Teste", detalhes: {} }).origem.texto).toBe(
      "Convênio “Plano Teste”",
    );
    expect(classificarPendencia({ tipo: "unidade_sem_par", referencia: "7", detalhes: {} })).toMatchObject({
      categoria: "de_para",
      origem: { texto: "Unidade de código 7", link: "/cadastros" },
      resolveAMao: false,
    });
  });

  it("item sem categoria aponta para Cadastros → Categorias e não se resolve à mão (issue 11, D-5)", () => {
    expect(
      classificarPendencia({ tipo: "item_sem_categoria", referencia: "pagar:Frete de Compra", detalhes: { natureza: "pagar", item: "Frete de Compra" } }),
    ).toEqual({
      categoria: "de_para",
      origem: { texto: "Item “Frete de Compra” (a pagar) sem categoria", link: "/cadastros/categorias?natureza=pagar" },
      resolveAMao: false,
    });
    expect(
      classificarPendencia({ tipo: "item_sem_categoria", referencia: "receber:CPRE", detalhes: { natureza: "receber", item: "CPRE" } }).origem,
    ).toEqual({ texto: "Item “CPRE” (a receber) sem categoria", link: "/cadastros/categorias?natureza=receber" });
  });

  it("item sem grupo do DRE aponta para Categorias e não se resolve à mão (issue 33)", () => {
    expect(
      classificarPendencia({ tipo: "item_sem_grupo_do_dre", referencia: "receber:Receitas Tirzepatida", detalhes: { natureza: "receber", item: "Receitas Tirzepatida" } }),
    ).toEqual({
      categoria: "de_para",
      origem: { texto: "Item “Receitas Tirzepatida” (a receber) sem grupo do DRE", link: "/cadastros/categorias?natureza=receber" },
      resolveAMao: false,
    });
  });

  it("convênio sem unidade aponta para Cadastros → Convênios sem unidade e não se resolve à mão (issue 13)", () => {
    expect(classificarPendencia({ tipo: "convenio_sem_unidade", referencia: "82", detalhes: { nome: "Sabin Sinai", convenio_id: 82 } })).toEqual({
      categoria: "de_para",
      origem: { texto: "Convênio “Sabin Sinai” sem unidade", link: "/cadastros?tipo=convenio&filtro=sem-unidade" },
      resolveAMao: false,
    });
  });

  it("de-para do Omie aponta para onde se liga e não se resolve à mão (issue 25)", () => {
    expect(
      classificarPendencia({
        tipo: "item_sem_categoria_do_omie",
        referencia: "pagar:Energia",
        detalhes: { natureza: "pagar", item: "Energia", app: "sabin" },
      }),
    ).toEqual({
      categoria: "de_para",
      origem: { texto: "Item “Energia” (a pagar) sem categoria do Omie no app Sabin", link: "/cadastros/categorias?natureza=pagar" },
      resolveAMao: false,
    });
    expect(classificarPendencia({ tipo: "unidade_sem_departamento_do_omie", referencia: "stella", detalhes: { unidade: "stella" } })).toEqual({
      categoria: "de_para",
      origem: { texto: "Unidade Stella Central sem departamento do Omie", link: "/cadastros/omie" },
      resolveAMao: false,
    });
  });

  it("título enviado que mudou no ProDoctor leva à linha da conta e fecha sozinho (issue 51)", () => {
    expect(
      classificarPendencia({ tipo: "titulo_do_omie_mudou", referencia: "PD-X-1-9", detalhes: { app: "stella", natureza: "pagar" } }),
    ).toEqual({
      categoria: "omie",
      origem: {
        texto: "Título PD-X-1-9 (a pagar) mudou no ProDoctor depois do envio ao Omie Stella Central: envie de novo ou cancele",
        link: "/contas/pagar?aba=todas&aprovacao=mudou",
      },
      resolveAMao: false,
    });
  });

  it("título do Omie com baixa que mudou no ProDoctor se resolve à mão (issue 26)", () => {
    expect(
      classificarPendencia({ tipo: "titulo_do_omie_mudou_com_baixa", referencia: "PD-X-1-9", detalhes: { app: "sabin", natureza: "receber" } }),
    ).toEqual({
      categoria: "omie",
      origem: { texto: "Título PD-X-1-9 (a receber) já tem baixa no Omie Sabin e mudou no ProDoctor", link: "/contas/receber?aba=todas" },
      resolveAMao: true,
    });
  });

  it("repasse lançado à mão no ProDoctor se resolve à mão: resolver devolve a conta à fila (issue 27)", () => {
    expect(
      classificarPendencia({
        tipo: "repasse_lancado_a_mao",
        referencia: "PD-X-1-9",
        detalhes: { profissional: "Dra. Teste", mes: "2026-10" },
      }),
    ).toEqual({
      categoria: "omie",
      origem: {
        texto: "Conta PD-X-1-9 é repasse lançado à mão (Dra. Teste, 2026-10): fora da fila do Omie para não ir em dobro",
        link: "/contas/pagar?aba=todas",
      },
      resolveAMao: true,
    });
  });

  it("divergências de baixa entre o ProDoctor e o Omie (issue 28)", () => {
    const naConta = (tipo: string, detalhes: Record<string, unknown>) =>
      classificarPendencia({ tipo, referencia: "PD-STELLA_CENTRAL-1-52001", detalhes });
    expect(naConta("paga_no_prodoctor_aberta_no_omie", { natureza: "pagar", app: "stella" })).toEqual({
      categoria: "omie",
      origem: {
        texto: "Conta PD-STELLA_CENTRAL-1-52001 (a pagar) está paga no ProDoctor e em aberto no Omie Stella Central",
        link: "/contas/pagar?aba=todas",
      },
      resolveAMao: true,
    });
    expect(naConta("baixada_no_omie_aberta_no_prodoctor", { natureza: "receber", app: "sabin" }).origem).toEqual({
      texto: "Conta PD-STELLA_CENTRAL-1-52001 (a receber) tem baixa no Omie Sabin e está em aberto no ProDoctor",
      link: "/contas/receber?aba=todas",
    });
    expect(
      classificarPendencia({
        tipo: "valor_baixado_diferente",
        referencia: "PD-STELLA_CENTRAL-1-52001",
        detalhes: { natureza: "pagar", app: "stella", valor_pago: 90.5, valor: 100 },
      }).origem.texto,
    ).toBe("Título PD-STELLA_CENTRAL-1-52001 (a pagar): baixado R$ 90,50 no Omie Stella Central, a conta é de R$ 100,00");
    expect(
      classificarPendencia({ tipo: "titulo_excluido_no_omie", referencia: "HUB-RP-STELLA-3", detalhes: { natureza: "pagar", app: "stella" } }),
    ).toEqual({
      categoria: "omie",
      origem: { texto: "Título HUB-RP-STELLA-3 (a pagar) foi excluído no Omie Stella Central", link: "/contas/pagar?aba=todas&aprovacao=enviada" },
      resolveAMao: true,
    });
  });

  it("todo tipo que o Hub cria tem tratamento próprio (nenhum cai em 'outra')", () => {
    const tipos = [
      "procedimento_sumiu", "repasse_sumiu", "repasse_sem_procedimento", "glosa_apos_repasse", "conta_sumiu", "item_sem_categoria",
      "convenio_sem_unidade", "item_sem_grupo_do_dre", "item_sem_categoria_do_omie", "unidade_sem_departamento_do_omie",
      "titulo_do_omie_mudou_com_baixa", "titulo_do_omie_mudou", "repasse_lancado_a_mao", "paga_no_prodoctor_aberta_no_omie",
      "baixada_no_omie_aberta_no_prodoctor", "valor_baixado_diferente", "titulo_excluido_no_omie",
      "unidade_sem_par", "profissional_sem_par", "profissional_ambiguo", "convenio_sem_par", "convenio_ambiguo",
    ];
    for (const tipo of tipos) {
      expect(classificarPendencia({ tipo, referencia: "1:A:1", detalhes: {} }).categoria, tipo).not.toBe("outra");
    }
  });

  it("um cadastro novo sem par ou ambíguo também é de-para e não se resolve à mão (D-C)", () => {
    expect(classificarPendencia({ tipo: "especialidade_sem_par", referencia: "Gastro", detalhes: {} })).toEqual({
      categoria: "de_para",
      origem: { texto: "especialidade “Gastro”", link: "/cadastros" },
      resolveAMao: false,
    });
  });

  it("tipo que o painel não conhece aparece como 'outra', com a referência crua e sem link", () => {
    expect(classificarPendencia({ tipo: "tipo_novo", referencia: "X:1", detalhes: {} })).toEqual({
      categoria: "outra",
      origem: { texto: "X:1", link: null },
      resolveAMao: true,
    });
  });
});
