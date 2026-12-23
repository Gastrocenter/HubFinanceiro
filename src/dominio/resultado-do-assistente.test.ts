import { describe, expect, it } from "vitest";
import { cartaoDaFerramenta } from "./resultado-do-assistente";

describe("cartaoDaFerramenta", () => {
  it("contas a pagar: total em destaque, vencida em alerta e link filtrado pelo fornecedor", () => {
    const cartao = cartaoDaFerramenta("contas_em_aberto", {
      aba: "todas",
      ate: "2026-12-30",
      quantidade: 2,
      total: "R$ 1.500,00",
      restantes: 0,
      contas: [
        { id: 1, natureza: "pagar", fornecedor: "Fornecedor A", valor: "R$ 1.000,00", vencimento: "2026-12-20", vencida: true, categoria: "Aluguel" },
        { id: 2, natureza: "pagar", fornecedor: null, valor: "R$ 500,00", vencimento: "2026-12-28", vencida: false, categoria: null },
      ],
    });
    expect(cartao?.titulo).toBe("A pagar em aberto até 30/12/2026");
    expect(cartao?.destaque).toEqual({ rotulo: "2 contas", valor: "R$ 1.500,00" });
    expect(cartao?.linhas?.[0]).toEqual({
      chave: "1",
      titulo: "Fornecedor A",
      detalhe: "Venceu 20/12/2026 · Aluguel",
      valor: "R$ 1.000,00",
      alerta: true,
      href: "/contas/pagar?mes=2026-12&aba=todas&fornecedor=Fornecedor+A",
    });
    expect(cartao?.linhas?.[1]).toMatchObject({ titulo: "Sem fornecedor", detalhe: "Vence 28/12/2026", alerta: false });
    expect(cartao?.link).toEqual({ rotulo: "Abrir contas a pagar", href: "/contas/pagar" });
  });

  it("contas das duas naturezas dizem em cada linha se é a pagar ou a receber", () => {
    const cartao = cartaoDaFerramenta("contas_em_aberto", {
      quantidade: 2,
      total: "R$ 0,00",
      contas: [
        { id: 1, natureza: "pagar", valor: "R$ 1,00", vencimento: "2026-12-20" },
        { id: 2, natureza: "receber", valor: "R$ 1,00", vencimento: "2026-12-21" },
      ],
    });
    expect(cartao?.titulo).toBe("Contas em aberto");
    expect(cartao?.linhas?.map((l) => l.detalhe)).toEqual(["Vence 20/12/2026 · A pagar", "Vence 21/12/2026 · A receber"]);
  });

  it("nenhuma conta vira aviso neutro", () => {
    const cartao = cartaoDaFerramenta("contas_em_aberto", { quantidade: 0, total: "R$ 0,00", contas: [] });
    expect(cartao?.aviso).toEqual({ texto: "Nada em aberto neste período.", tom: "neutro" });
  });

  it("indicadores pulam o que veio nulo e levam o mês ao link", () => {
    const cartao = cartaoDaFerramenta("indicadores_do_mes", {
      mes: "2026-11",
      liquido: "R$ 10,00",
      ebitda: null,
      taxaDeGlosa: "2,5%",
      pmrDias: 31,
    });
    expect(cartao?.titulo).toBe("Indicadores · nov/2026");
    expect(cartao?.metricas).toEqual([
      { rotulo: "Líquido", valor: "R$ 10,00" },
      { rotulo: "Taxa de glosa", valor: "2,5%" },
      { rotulo: "Prazo de recebimento (dias)", valor: "31" },
    ]);
    expect(cartao?.link?.href).toBe("/dashboard?mes=2026-11");
  });

  it("sincronização parada é alerta com os nomes", () => {
    expect(cartaoDaFerramenta("saude_das_sincronizacoes", { total: 3, paradas: ["Agenda"], emDia: false })?.aviso).toEqual({
      texto: "1 parada: Agenda.",
      tom: "alerta",
    });
    expect(cartaoDaFerramenta("saude_das_sincronizacoes", { total: 3, paradas: [], emDia: true })?.aviso?.tom).toBe("neutro");
  });

  it("telas só viram link quando o caminho é do Hub", () => {
    const cartao = cartaoDaFerramenta("onde_ir", {
      telas: [
        { rotulo: "Contas a pagar", href: "/contas/pagar", secao: "Financeiro" },
        { rotulo: "Fora", href: "https://exemplo.com" },
        { rotulo: "Protocolo", href: "//exemplo.com" },
      ],
    });
    expect(cartao?.linhas?.map((l) => l.href)).toEqual(["/contas/pagar"]);
  });

  it("sem permissão e falha viram aviso; nome desconhecido ou resultado sem forma não vira cartão", () => {
    expect(cartaoDaFerramenta("receita_do_mes", { erro: "sem_permissao" })?.aviso?.tom).toBe("alerta");
    expect(cartaoDaFerramenta("receita_do_mes", { erro: "falha_na_leitura" })?.titulo).toBe("Consulta falhou");
    expect(cartaoDaFerramenta("apagar_tudo", {})).toBeNull();
    expect(cartaoDaFerramenta("receita_do_mes", "texto")).toBeNull();
  });
});
