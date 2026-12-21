/**
 * O estado do repasse no Omie, na linha da tabela de repasses (issue 51). O banco decide (`titulos_do_omie` põe o
 * bloqueio `sem_aprovacao` ou `devolvido`, e o envio recusa enquanto ele existe); aqui ele vira o rótulo, o detalhe e
 * quais botões aparecem. Nada daqui fala com o banco nem com o Omie.
 */
import { textoDosBloqueios, type Situacao } from "./envio";
import type { ValorExato } from "@/dominio/valor";
import { formatarData } from "@/dominio/formatar-data";

/** Uma linha de `repasses_do_mes_no_omie`: um médico numa unidade no mês. */
export type RepasseNoOmie = {
  chave: string;
  profissional_id: number | null;
  unidade: string | null;
  app: string | null;
  /** Texto exato: a leitura pede `valor::text`. */
  valor: ValorExato;
  bloqueios: string[];
  situacao: Situacao;
  erro: string | null;
  codigo_omie: string | null;
  envio_ligado: boolean;
  decisao: "aprovado" | "devolvido" | null;
  motivo: string | null;
  decidido_em: string | null;
  /** O id do usuário que decidiu por último; o nome vem do Auth no servidor. */
  decidido_por: string | null;
  /** A data da baixa no Omie ("AAAA-MM-DD"), de `omie_baixas`, quando o título já foi pago lá (issue 28). */
  pago_em?: string | null;
};

export type EstadoDoRepasse = "pendente" | "devolvido" | "aprovado" | "bloqueado" | "enviado" | "pago" | "cancelado" | "mudou";

export type LeituraDoRepasse = {
  estado: EstadoDoRepasse;
  rotulo: string;
  /** O que explica o estado: o que falta, o motivo da devolução, o erro do Omie. */
  detalhe: string | null;
  /** Aprovar e Devolver: só quando espera aprovação ou foi devolvido. */
  aprovavel: boolean;
  /** Enviar: aprovado, sem outro bloqueio e com o envio do app ligado. */
  enviavel: boolean;
};

const DA_APROVACAO = new Set(["sem_aprovacao", "devolvido"]);

export function lerRepasseNoOmie(r: RepasseNoOmie): LeituraDoRepasse {
  if (r.situacao === "enviado" && r.pago_em) {
    return { estado: "pago", rotulo: "Pago no Omie", detalhe: `em ${formatarData(r.pago_em)}`, aprovavel: false, enviavel: false };
  }
  if (r.situacao === "enviado") return { estado: "enviado", rotulo: "No Omie", detalhe: null, aprovavel: false, enviavel: false };
  if (r.situacao === "cancelado") return { estado: "cancelado", rotulo: "Cancelado no Omie", detalhe: null, aprovavel: false, enviavel: false };
  if (r.situacao === "mudou_com_baixa") {
    return { estado: "mudou", rotulo: "Mudou depois de pago", detalhe: "O Omie já tem a baixa: vira pendência na Conferência.", aprovavel: false, enviavel: false };
  }

  const outros = r.bloqueios.filter((b) => !DA_APROVACAO.has(b));
  const faltas = outros.length > 0 ? `${textoDosBloqueios(outros)}.` : null;
  const erro = r.situacao === "erro" && r.erro ? `O Omie recusou: ${r.erro}` : null;
  const mudou = r.situacao === "mudou" ? "Mudou no ProDoctor depois do envio." : null;
  const juntar = (...partes: (string | null)[]) => partes.filter(Boolean).join(" ") || null;

  if (r.bloqueios.includes("devolvido")) {
    return { estado: "devolvido", rotulo: "Devolvido", detalhe: juntar(r.motivo ? `Motivo: ${r.motivo}` : null, faltas), aprovavel: true, enviavel: false };
  }
  if (r.bloqueios.includes("sem_aprovacao")) {
    return { estado: "pendente", rotulo: "Esperando aprovação", detalhe: juntar(mudou, faltas, erro), aprovavel: true, enviavel: false };
  }
  if (outros.length > 0 || !r.envio_ligado) {
    return {
      estado: "bloqueado",
      rotulo: "Aprovado, bloqueado",
      detalhe: juntar(faltas, r.envio_ligado ? null : "O envio deste app está desligado."),
      aprovavel: false,
      enviavel: false,
    };
  }
  return { estado: "aprovado", rotulo: "Aprovado", detalhe: juntar(mudou, erro), aprovavel: false, enviavel: true };
}

/** "Stella" ou "Sabin" na linha de quem tem as duas unidades. */
export function rotuloDoApp(app: string | null): string {
  if (!app) return "Sem unidade";
  return app.charAt(0).toUpperCase() + app.slice(1);
}
