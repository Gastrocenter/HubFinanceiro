import { rotuloDoEstado, type EstadoDaContaNoOmie } from "@/omie/estado-da-conta";
import type { SituacaoDoFiltro } from "./filtros";

/**
 * A etapa de uma conta, numa coluna só (22/12/2026): junta a situação no ProDoctor e o estado no Omie, que antes eram
 * duas colunas e dois selos por linha. Enquanto a conta está no caminho do Omie, vale o estado dele (esperando aprovação,
 * pronta, no Omie, paga no Omie…); fora dele, vale a situação (em aberto, vencida, paga). A urgência do vencimento fica
 * na coluna de vencimento (`prazoDoVencimento`), porque cruza com qualquer etapa.
 *
 * `ordem` ordena a coluna pelo fluxo, não pelo texto: primeiro o que pede uma decisão, por último o que já foi pago.
 */
export type TomDaEtapa = "sucesso" | "atencao" | "erro" | "neutro" | "info";
export type Etapa = { rotulo: string; tom: TomDaEtapa; detalhe: string | null; ordem: number; paga: boolean };

export type ContaParaEtapa = {
  situacao: SituacaoDoFiltro;
  /** Data ISO do pagamento ou recebimento no ProDoctor (ou no Omie, depois do corte). */
  efetivacao: string;
  omie: EstadoDaContaNoOmie;
};

const data = (iso: string) => iso.split("-").reverse().join("/");

export function etapaDaConta(c: ContaParaEtapa, efetivado: "Pago" | "Recebido"): Etapa {
  const e = c.omie;
  const pagaNoProDoctor = c.situacao === "efetivada";
  const rotulo = rotuloDoEstado(e);
  switch (e.estado) {
    case "esperando":
      return { rotulo, tom: "info", detalhe: e.falta, ordem: 0, paga: pagaNoProDoctor };
    case "devolvida":
      return {
        rotulo,
        tom: "erro",
        detalhe: [e.motivo ? `Motivo: ${e.motivo}` : null, e.decisao].filter(Boolean).join(" · ") || null,
        ordem: 1,
        paga: pagaNoProDoctor,
      };
    case "bloqueada":
      return { rotulo, tom: "atencao", detalhe: e.motivo, ordem: 2, paga: pagaNoProDoctor };
    case "erro":
      return { rotulo, tom: "erro", detalhe: e.erro, ordem: 3, paga: pagaNoProDoctor };
    case "mudou":
      return { rotulo, tom: "atencao", detalhe: "Envie de novo para atualizar o Omie, ou cancele lá.", ordem: 4, paga: pagaNoProDoctor };
    case "aprovada":
      return {
        rotulo,
        tom: "sucesso",
        // Depois do corte, a conta já paga no ProDoctor também vai ao Omie, sem aprovação (ADR-0006).
        detalhe: e.decisao ?? (pagaNoProDoctor && c.efetivacao ? `${efetivado} no ProDoctor em ${data(c.efetivacao)}` : null),
        ordem: 5,
        paga: pagaNoProDoctor,
      };
    case "enviada":
      return e.pagoEm
        ? { rotulo, tom: "sucesso", detalhe: `em ${data(e.pagoEm)}`, ordem: 9, paga: true }
        : { rotulo, tom: "info", detalhe: null, ordem: 6, paga: pagaNoProDoctor };
    case "fora":
    case "desconhecida": {
      const fora = e.estado === "fora" ? "Não vai ao Omie" : null;
      if (pagaNoProDoctor) {
        return { rotulo: c.efetivacao ? `${efetivado} em ${data(c.efetivacao)}` : efetivado, tom: "sucesso", detalhe: fora, ordem: 9, paga: true };
      }
      return c.situacao === "vencida"
        ? { rotulo: "Vencida", tom: "erro", detalhe: fora, ordem: 7, paga: false }
        : { rotulo: "Em aberto", tom: "neutro", detalhe: fora, ordem: 8, paga: false };
    }
  }
}
