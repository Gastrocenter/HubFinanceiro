import { describe, expect, it } from "vitest";
import { montarTarefas, podeConferirEmLote } from "./tarefas";

const p = (tipo: string, referencia = "1:1:1", detalhes: Record<string, unknown> = {}) => ({ tipo, referencia, detalhes, descricao: `Descrição de ${tipo}` });

describe("montarTarefas", () => {
  it("junta as pendências do mesmo tipo numa tarefa só, no plural certo", () => {
    const [t] = montarTarefas([p("convenio_sem_unidade"), p("convenio_sem_unidade")]);
    expect(t).toMatchObject({ quantas: 2, titulo: "convênios sem unidade", fazer: { como: "abrir", href: "/cadastros?tipo=convenio&filtro=sem-unidade" } });
    expect(montarTarefas([p("convenio_sem_unidade")])[0].titulo).toBe("convênio sem unidade");
  });

  it("o que esconde ou trava dinheiro vem antes do que só pede confirmação; tipo desconhecido fica no fim", () => {
    const tipos = montarTarefas([p("novidade"), p("conta_sumiu"), p("item_sem_categoria"), p("convenio_sem_unidade")]).map((t) => t.tipo);
    expect(tipos).toEqual(["convenio_sem_unidade", "item_sem_categoria", "conta_sumiu", "novidade"]);
  });

  it("tipo sem texto próprio usa a descrição e se confere uma a uma", () => {
    expect(montarTarefas([p("novidade")])[0]).toMatchObject({ titulo: "Descrição de novidade", fazer: { como: "conferir", emLote: false } });
  });

  it("de-para nunca se fecha à mão, mesmo sem texto próprio (D-C)", () => {
    expect(montarTarefas([p("profissional_sem_par", "145")])[0].fazer).toEqual({ como: "abrir", rotulo: "Corrigir o cadastro", href: "/cadastros" });
  });

  it("em lote só o que não muda dinheiro nem envio", () => {
    for (const t of ["conta_sumiu", "procedimento_sumiu", "repasse_sumiu", "repasse_sem_procedimento"]) expect(podeConferirEmLote(t)).toBe(true);
    for (const t of ["repasse_lancado_a_mao", "glosa_apos_repasse", "titulo_do_omie_mudou_com_baixa", "valor_baixado_diferente", "convenio_sem_unidade", "novidade"]) expect(podeConferirEmLote(t)).toBe(false);
  });

  it("sem pendência, sem tarefa", () => expect(montarTarefas([])).toEqual([]));
});
