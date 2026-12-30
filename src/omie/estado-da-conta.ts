import { textoDaProntidao, type Prontidao } from "./prontidao";

/**
 * O estado de uma conta a pagar ou a receber no Omie, na linha da tabela (issue 51). Junta a prontidão (o que falta), a
 * aprovação no Hub e o último envio do título em que a conta está (`omie_envios`).
 *
 * Decidido com o usuário em 21/12/2026: a conta a pagar em aberto só vai ao Omie depois de aprovada por uma pessoa no
 * Hub, e aprovar e enviar são passos separados. A taxa de cartão, a conta a receber e a conta já paga no ProDoctor vão
 * sem aprovação ("Pronta"). Quem decide é o banco (`conta_pede_aprovacao`); aqui vira rótulo e botões.
 */

/** Os filtros da tabela (`?aprovacao=`): o que a fila `/omie` separava, agora na própria tabela. */
export const FILTROS_DO_OMIE = ["esperando", "devolvida", "aprovada", "bloqueada", "erro", "mudou", "enviada"] as const;
export type FiltroDoOmie = (typeof FILTROS_DO_OMIE)[number];

export const ROTULO_DO_FILTRO: Record<FiltroDoOmie, string> = {
  esperando: "Esperando aprovação",
  devolvida: "Devolvidas",
  aprovada: "Prontas para enviar",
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
export type EnvioDaConta = { chave: string; estado: "pendente" | "enviado" | "cancelado"; erro: string | null; pagoEm?: string | null; excluidaEm?: string | null };

/**
 * A aprovação da conta a pagar em aberto (`prontidao_omie_das_contas`). Sem ela (undefined), a conta não passa por
 * aprovação. A decisão só vale para a origem de agora: se o ProDoctor mudou a conta, o banco já devolve "esperando".
 */
export type AprovacaoDaConta = {
  chave: string;
  /** Texto exato do valor do título: o banco confere que é o mesmo que a pessoa viu ao aprovar. */
  valor: string;
  situacao: "esperando" | "aprovada" | "devolvida";
  motivo: string | null;
  /** "Aprovada por Raíssa em 21/12/2026 14:30", montado no servidor com o nome de quem decidiu. */
  decisao: string | null;
};

export type EstadoDaContaNoOmie =
  /** Não vai ao Omie (transferência, caixa, fora do período). */
  | { estado: "fora" }
  /** Fora da leitura do resultado. */
  | { estado: "desconhecida" }
  /** Conta a pagar em aberto esperando uma pessoa aprovar no Hub; `falta` é o que ainda faltaria para o Omie. */
  | { estado: "esperando"; chave: string; valor: string; falta: string | null }
  /** Devolvida por quem aprova, com o motivo; pode ser aprovada depois. */
  | { estado: "devolvida"; chave: string; valor: string; motivo: string | null; decisao: string | null }
  /** Pode ir pelo botão da linha ou no lote: aprovada por alguém (`decisao`) ou sem precisar de aprovação. */
  | { estado: "aprovada"; app: string; decisao?: string | null }
  /** Falta algo para o Omie aceitar; o motivo vai na linha. */
  | { estado: "bloqueada"; motivo: string }
  /** O último envio deu erro; pode ir de novo. */
  | { estado: "erro"; app: string; erro: string }
  /** Foi enviada e alguém a excluiu no Omie (30/12/2026): pode ir de novo, só à mão. */
  | { estado: "excluida"; app: string }
  /** Está no Omie e mudou no ProDoctor depois (pendência aberta na Conferência): enviar de novo ou cancelar. */
  | { estado: "mudou"; app: string | null; chave: string }
  /** Está no Omie (issue 28): em aberto, ou paga lá em `pagoEm` ("AAAA-MM-DD"), com o comprovante anexado no título. */
  | { estado: "enviada"; chave: string | null; pagoEm: string | null };

/** `mudou`: o título da conta tem a pendência "mudou no ProDoctor" aberta (`titulo_do_omie_mudou`). */
export function estadoDaContaNoOmie(p: Prontidao, envio?: EnvioDaConta, mudou = false, aprovacao?: AprovacaoDaConta): EstadoDaContaNoOmie {
  if (p.estado === "fora") return { estado: "fora" };
  if (p.estado === "desconhecida") return { estado: "desconhecida" };
  if (p.estado === "enviada" || envio?.estado === "enviado") {
    if (mudou && envio) return { estado: "mudou", app: p.estado === "enviada" ? p.app : null, chave: envio.chave };
    return { estado: "enviada", chave: envio?.chave ?? null, pagoEm: envio?.pagoEm ?? null };
  }
  // A aprovação vem antes do que falta: primeiro alguém decide pagar, depois a conta fica pronta para o Omie.
  if (aprovacao?.situacao === "devolvida") {
    return { estado: "devolvida", chave: aprovacao.chave, valor: aprovacao.valor, motivo: aprovacao.motivo, decisao: aprovacao.decisao };
  }
  if (aprovacao?.situacao === "esperando") {
    return { estado: "esperando", chave: aprovacao.chave, valor: aprovacao.valor, falta: p.estado === "falta" ? textoDaProntidao(p) : null };
  }
  // Bloqueada vence o erro: enquanto falta algo, reenviar daria o mesmo erro.
  if (p.estado === "falta") return { estado: "bloqueada", motivo: textoDaProntidao(p) };
  if (envio?.estado === "pendente" && envio.erro) return { estado: "erro", app: p.app, erro: envio.erro };
  // A conta a pagar volta devolvida e, aprovada de novo, segue como qualquer aprovada.
  if (envio?.estado === "pendente" && envio.excluidaEm && !aprovacao) return { estado: "excluida", app: p.app };
  return aprovacao ? { estado: "aprovada", app: p.app, decisao: aprovacao.decisao } : { estado: "aprovada", app: p.app };
}

export function rotuloDoEstado(e: EstadoDaContaNoOmie): string {
  switch (e.estado) {
    case "fora":
      return "Não vai ao Omie";
    case "desconhecida":
      return "—";
    case "esperando":
      return "Esperando aprovação";
    case "devolvida":
      return "Devolvida";
    case "aprovada":
      return e.decisao ? "Aprovada" : "Pronta";
    case "bloqueada":
      return "Bloqueada";
    case "erro":
      return "Erro no envio";
    case "excluida":
      return "Excluída no Omie";
    case "mudou":
      return "Mudou no ProDoctor";
    case "enviada":
      return e.pagoEm ? "Pago no Omie" : "No Omie";
  }
}

/** Se a conta pode ir ao Omie agora (pelo botão da linha ou no lote). */
export const podeIrAoOmie = (e: EstadoDaContaNoOmie): e is Extract<EstadoDaContaNoOmie, { estado: "aprovada" | "erro" | "excluida" }> =>
  e.estado === "aprovada" || e.estado === "erro" || e.estado === "excluida";

/** Se quem aprova pode aprovar ou devolver a conta agora (na linha ou marcando várias). */
export const podeAprovar = (e: EstadoDaContaNoOmie): e is Extract<EstadoDaContaNoOmie, { estado: "esperando" | "devolvida" }> =>
  e.estado === "esperando" || e.estado === "devolvida";

export function passaNoFiltro(e: EstadoDaContaNoOmie, filtro: FiltroDoOmie | null): boolean {
  // A excluída no Omie está pronta para ir de novo: aparece em "Prontas para enviar".
  return filtro === null || e.estado === filtro || (filtro === "aprovada" && e.estado === "excluida");
}
