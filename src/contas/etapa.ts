import { rotuloDoEstado, type EstadoDaContaNoOmie } from "@/omie/estado-da-conta";
import type { SituacaoDoFiltro } from "./filtros";

/**
 * A etapa de uma conta, numa coluna só (22/12/2026): junta a situação no ProDoctor e o estado no Omie, que antes eram
 * duas colunas e dois selos por linha. Enquanto a conta está no caminho do Omie, vale o estado dele (esperando aprovação,
 * pronta, no Omie, paga no Omie…); fora dele, vale a situação (em aberto, vencida, paga). A urgência do vencimento fica
 * na coluna de vencimento (`prazoDoVencimento`), porque cruza com qualquer etapa.
 *
 * Paga vence tudo (30/12/2026): com a baixa do Omie ou a do ProDoctor, a etapa é "Pago", e o detalhe diz o que ainda falta
 * no Omie.
 *
 * `ordem` ordena a coluna pelo fluxo, não pelo texto: primeiro o que pede uma decisão, por último o que já foi pago.
 */
export type TomDaEtapa = "sucesso" | "atencao" | "erro" | "neutro" | "info";
export type Etapa = { rotulo: string; tom: TomDaEtapa; detalhe: string | null; ordem: number; paga: boolean };

export type ContaParaEtapa = {
  /** Vai ser paga pela Omie.CASH e o fornecedor não tem Pix nem conta no Omie: avisa antes de aprovar e de enviar. */
  semFavorecido?: boolean;
  situacao: SituacaoDoFiltro;
  /** Data ISO do pagamento ou recebimento no ProDoctor (ou no Omie, depois do corte). */
  efetivacao: string;
  omie: EstadoDaContaNoOmie;
};

const data = (iso: string) => iso.split("-").reverse().join("/");

/** O que falta no Omie de uma conta já paga no ProDoctor: sem isso, alguém poderia pagá-la de novo por lá. */
function ressalvaDoPago(e: EstadoDaContaNoOmie): string | null {
  switch (e.estado) {
    case "enviada":
      return "falta a baixa no Omie";
    case "mudou":
      return "mudou depois de ir ao Omie";
    case "erro":
      return `erro no envio ao Omie: ${e.erro}`;
    case "excluida":
      return "excluída no Omie";
    case "fora":
      return "Não vai ao Omie";
    case "desconhecida":
      return null;
    default:
      return "não está no Omie";
  }
}

const SEM_FAVORECIDO = "Falta Pix ou conta no Omie";

export function etapaDaConta(c: ContaParaEtapa, efetivado: "Pago" | "Recebido"): Etapa {
  const etapa = etapaSemAviso(c, efetivado);
  const avisa = c.semFavorecido && !etapa.paga && ["esperando", "aprovada", "devolvida"].includes(c.omie.estado);
  return avisa ? { ...etapa, detalhe: [SEM_FAVORECIDO, etapa.detalhe].filter(Boolean).join(" · ") } : etapa;
}

function etapaSemAviso(c: ContaParaEtapa, efetivado: "Pago" | "Recebido"): Etapa {
  const e = c.omie;
  const pagaNoProDoctor = c.situacao === "efetivada";
  const rotulo = rotuloDoEstado(e);
  const pagoEm = e.estado === "enviada" ? e.pagoEm : null;
  if (pagoEm || pagaNoProDoctor) {
    const quando = pagoEm
      ? `em ${data(pagoEm)}, no Omie`
      : c.efetivacao
        ? `em ${data(c.efetivacao)}${e.estado === "enviada" ? ", no ProDoctor" : ""}`
        : null;
    return { rotulo: efetivado, tom: "sucesso", detalhe: [quando, pagoEm ? null : ressalvaDoPago(e)].filter(Boolean).join(" · ") || null, ordem: 9, paga: true };
  }
  switch (e.estado) {
    case "esperando":
      return { rotulo, tom: "info", detalhe: e.falta, ordem: 0, paga: false };
    case "devolvida":
      return {
        rotulo,
        tom: "erro",
        detalhe: [e.motivo ? `Motivo: ${e.motivo}` : null, e.decisao].filter(Boolean).join(" · ") || null,
        ordem: 1,
        paga: false,
      };
    case "bloqueada":
      return { rotulo, tom: "atencao", detalhe: e.motivo, ordem: 2, paga: false };
    case "erro":
      return { rotulo, tom: "erro", detalhe: e.erro, ordem: 3, paga: false };
    case "excluida":
      return { rotulo, tom: "atencao", detalhe: "Envie de novo, se for o caso.", ordem: 4, paga: false };
    case "mudou":
      return { rotulo, tom: "atencao", detalhe: "Envie de novo para atualizar o Omie, ou cancele lá.", ordem: 4, paga: false };
    case "aprovada":
      return {
        rotulo,
        tom: "sucesso",
        detalhe: e.decisao ?? null,
        ordem: 5,
        paga: false,
      };
    case "enviada":
      return { rotulo, tom: "info", detalhe: null, ordem: 6, paga: false };
    case "fora":
    case "desconhecida": {
      const fora = e.estado === "fora" ? "Não vai ao Omie" : null;
      return c.situacao === "vencida"
        ? { rotulo: "Vencida", tom: "erro", detalhe: fora, ordem: 7, paga: false }
        : { rotulo: "Em aberto", tom: "neutro", detalhe: fora, ordem: 8, paga: false };
    }
  }
}
