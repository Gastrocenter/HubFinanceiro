import { describe, expect, it } from "vitest";
import type { Resultado } from "@/contas/resultado";
import type { ContaEmAberto } from "./acoes";
import { atencaoDoDia, proximosVencimentos, saudacao, totaisDoMes, type ItemDeAtencao } from "./dashboard";
import { distribuirAcoes } from "./acoes";

const conta = (c: Partial<ContaEmAberto> & Pick<ContaEmAberto, "id" | "vencimento">): ContaEmAberto => ({
  natureza: "pagar",
  valor: "100",
  categoria: "Pessoal",
  categoriaSlug: "pessoal",
  fornecedor: null,
  ...c,
});

describe("saudacao", () => {
  it("bom dia até 11h, boa tarde até 17h, boa noite no resto", () => {
    expect(saudacao(0)).toBe("Boa noite");
    expect(saudacao(5)).toBe("Bom dia");
    expect(saudacao(11)).toBe("Bom dia");
    expect(saudacao(12)).toBe("Boa tarde");
    expect(saudacao(17)).toBe("Boa tarde");
    expect(saudacao(18)).toBe("Boa noite");
  });
});

describe("totaisDoMes", () => {
  it("receitas = recebido + a receber no mês; despesas = pago + a pagar; o vencido fica de fora", () => {
    const r = { recebido: "100.10", aReceber: "50.005", pago: "30", aPagar: "0.5", vencidoAReceber: "999", vencidoAPagar: "999" } as Resultado;
    expect(totaisDoMes(r)).toEqual({ receitas: "150.105", despesas: "30.5" });
  });
});

describe("proximosVencimentos", () => {
  const hoje = "2026-11-30";

  it("só o que vence de hoje em diante, do mais próximo ao mais distante; no mesmo dia, o maior primeiro", () => {
    const lista = proximosVencimentos(
      [
        conta({ id: 1, vencimento: "2026-11-29" }), // vencida: fica no "Atenção"
        conta({ id: 2, vencimento: "2026-12-02", valor: "10" }),
        conta({ id: 3, vencimento: "2026-11-30", valor: "5" }),
        conta({ id: 4, vencimento: "2026-12-02", valor: "900" }),
      ],
      hoje,
      "todas",
    );
    expect(lista.map((p) => p.id)).toEqual([3, 4, 2]);
    expect(lista[0].venceHoje).toBe(true);
    expect(lista[1].venceHoje).toBe(false);
  });

  it("corta na quantidade pedida", () => {
    const contas = Array.from({ length: 9 }, (_, i) => conta({ id: i, vencimento: `2026-12-0${i + 1}` }));
    expect(proximosVencimentos(contas, hoje, "todas", 6)).toHaveLength(6);
  });

  it("o link abre a tela de contas no mês do vencimento, naquele dia, em aberto, do mesmo fornecedor e aba", () => {
    const [p] = proximosVencimentos(
      [conta({ id: 7, natureza: "receber", vencimento: "2026-12-10", fornecedor: "Plano X" })],
      hoje,
      "sabin",
    );
    const url = new URL(p.href, "https://hub.local");
    expect(url.pathname).toBe("/contas/receber");
    expect(url.searchParams.get("mes")).toBe("2026-12");
    expect(url.searchParams.get("de")).toBe("2026-12-10");
    expect(url.searchParams.get("ate")).toBe("2026-12-10");
    expect(url.searchParams.getAll("situacao")).toEqual(["aberta"]);
    expect(url.searchParams.get("fornecedor")).toBe("Plano X");
    expect(url.searchParams.get("aba")).toBe("sabin");
  });
});

describe("atencaoDoDia", () => {
  const hoje = "2026-11-30";

  it("junta vencido, vence hoje e esta semana do quadro, nessa ordem, com o tom de cada tipo", () => {
    const quadro = distribuirAcoes({
      hoje,
      aba: "todas",
      corte: "5000",
      contas: [
        conta({ id: 1, vencimento: "2026-12-02", natureza: "receber" }),
        conta({ id: 2, vencimento: "2026-11-10" }),
      ],
      pendencias: 3,
    });
    const itens: ItemDeAtencao[] = atencaoDoDia(quadro);
    expect(itens.map((i) => [i.tipo, i.tom])).toEqual([
      ["contas_pagar", "rosa"],
      ["pendencias", "escuro"],
      ["contas_receber", "claro"],
    ]);
    expect(itens.every((i) => i.href.startsWith("/"))).toBe(true);
  });

  it("sem nada a fazer, lista vazia (o 'em dia' não entra)", () => {
    expect(atencaoDoDia(distribuirAcoes({ hoje, aba: "todas", corte: "5000", contas: [], pendencias: 0 }))).toEqual([]);
  });
});
