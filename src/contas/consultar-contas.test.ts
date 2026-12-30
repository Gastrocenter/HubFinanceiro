import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));

import { lerUnidadesDasContas, unidadesPorConta } from "./consultar-contas";

describe("unidadesPorConta", () => {
  it("mapeia cada conta pela unidade do plano, inclusive Sabin", () => {
    const unidades = unidadesPorConta([
      { id: 10, unidade_do_plano: "stella" },
      { id: 11, unidade_do_plano: "sabin" },
      { id: "12", unidade_do_plano: "caixa" },
    ]);
    expect(unidades.get(10)).toBe("stella");
    expect(unidades.get(11)).toBe("sabin");
    expect(unidades.get(12)).toBe("caixa");
  });

  it("ignora valor desconhecido ou nulo, sem inventar unidade", () => {
    const unidades = unidadesPorConta([
      { id: 1, unidade_do_plano: "sabin" },
      { id: 2, unidade_do_plano: null },
      { id: 3, unidade_do_plano: "outra" },
    ]);
    expect([...unidades.entries()]).toEqual([[1, "sabin"]]);
  });
});

describe("lerUnidadesDasContas", () => {
  it("lê a unidade gravada no plano e não o codigo_local do ProDoctor", async () => {
    const chamadas: { tabela: string; colunas: string; ids: number[] }[] = [];
    const db = {
      from: (tabela: string) => ({
        select: (colunas: string) => ({
          in: async (_coluna: string, ids: number[]) => {
            chamadas.push({ tabela, colunas, ids });
            return {
              data: [
                { id: 10, unidade_do_plano: "stella" },
                { id: 11, unidade_do_plano: "sabin" },
              ],
              error: null,
            };
          },
        }),
      }),
    } as unknown as SupabaseClient;

    const unidades = await lerUnidadesDasContas(db, [10, 11]);

    expect(chamadas).toEqual([{ tabela: "contas_pagar_receber", colunas: "id, unidade_do_plano", ids: [10, 11] }]);
    expect(unidades.get(10)).toBe("stella");
    expect(unidades.get(11)).toBe("sabin");
  });
});
