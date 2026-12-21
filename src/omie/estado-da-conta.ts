import { textoDaProntidao, type Prontidao } from "./prontidao";

/**
 * O estado de uma conta a pagar ou a receber no Omie, na linha da tabela (issue 51). Junta a prontidão (o que falta) e o
 * último envio do título em que a conta está (`omie_envios`). A conta do ProDoctor nasce aprovada: o ProDoctor é a fonte
 * e a conferência é a da issue 08. O repasse tem aprovação própria, na tela de repasses.
 */

/** Os filtros da tabela (`?aprovacao=`): o que a fila `/omie` separava, agora na própria tabela. */
export const FILTROS_DO_OMIE = ["aprovada", "bloqueada", "erro", "mudou", "enviada"] as const;
export type FiltroDoOmie = (typeof FILTROS_DO_OMIE)[number];

export const ROTULO_DO_FILTRO: Record<FiltroDoOmie, string> = {
  aprovada: "Aprovadas",
  bloqueada: "Bloqueadas",
  erro: "Com erro",
  mudou: "Mudaram",
  enviada: "Enviadas",
};

/** O valor do endereço, ou null (todas). */
export function lerFiltroDoOmie(valor: string | undefined): FiltroDoOmie | null {
  return FILTROS_DO_OMIE.includes(valor as FiltroDoOmie) ? (valor as FiltroDoOmie) : null;
}

/** O último envio do título que contém a conta, e a data da baixa no Omie (`omie_baixas`), se já foi paga lá. */
export type EnvioDaConta = { chave: string; estado: "pendente" | "enviado" | "cancelado"; erro: string | null; pagoEm?: string | null };

export type EstadoDaContaNoOmie =
  /** Não vai ao Omie (transferência, caixa, fora do período). */
  | { estado: "fora" }
  /** Fora da leitura do resultado. */
  | { estado: "desconhecida" }
  /** Pronta: pode ir pelo botão da linha ou no lote. */
  | { estado: "aprovada"; app: string }
  /** Falta algo para o Omie aceitar; o motivo vai na linha. */
  | { estado: "bloqueada"; motivo: string }
  /** O último envio deu erro; pode ir de novo. */
  | { estado: "erro"; app: string; erro: string }
  /** Está no Omie e mudou no ProDoctor depois (pendência aberta na Conferência): enviar de novo ou cancelar. */
  | { estado: "mudou"; app: string | null; chave: string }
  /** Está no Omie (issue 28): em aberto, ou paga lá em `pagoEm` ("AAAA-MM-DD"), com o comprovante anexado no título. */
  | { estado: "enviada"; chave: string | null; pagoEm: string | null };

/** `mudou`: o título da conta tem a pendência "mudou no ProDoctor" aberta (`titulo_do_omie_mudou`). */
export function estadoDaContaNoOmie(p: Prontidao, envio?: EnvioDaConta, mudou = false): EstadoDaContaNoOmie {
  if (p.estado === "fora") return { estado: "fora" };
  if (p.estado === "desconhecida") return { estado: "desconhecida" };
  if (p.estado === "enviada" || envio?.estado === "enviado") {
    if (mudou && envio) return { estado: "mudou", app: p.estado === "enviada" ? p.app : null, chave: envio.chave };
    return { estado: "enviada", chave: envio?.chave ?? null, pagoEm: envio?.pagoEm ?? null };
  }
  // Bloqueada vence o erro: enquanto falta algo, reenviar daria o mesmo erro.
  if (p.estado === "falta") return { estado: "bloqueada", motivo: textoDaProntidao(p) };
  if (envio?.estado === "pendente" && envio.erro) return { estado: "erro", app: p.app, erro: envio.erro };
  return { estado: "aprovada", app: p.app };
}

export function rotuloDoEstado(e: EstadoDaContaNoOmie): string {
  switch (e.estado) {
    case "fora":
      return "Não vai ao Omie";
    case "desconhecida":
      return "—";
    case "aprovada":
      return "Aprovada";
    case "bloqueada":
      return "Bloqueada";
    case "erro":
      return "Erro no envio";
    case "mudou":
      return "Mudou no ProDoctor";
    case "enviada":
      return e.pagoEm ? "Pago no Omie" : "No Omie";
  }
}

/** Se a conta pode ir ao Omie agora (pelo botão da linha ou no lote). */
export const podeIrAoOmie = (e: EstadoDaContaNoOmie): e is Extract<EstadoDaContaNoOmie, { estado: "aprovada" | "erro" }> =>
  e.estado === "aprovada" || e.estado === "erro";

export function passaNoFiltro(e: EstadoDaContaNoOmie, filtro: FiltroDoOmie | null): boolean {
  return filtro === null || e.estado === filtro;
}
