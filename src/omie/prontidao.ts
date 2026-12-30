/**
 * Se uma conta está pronta para o Omie ou o que falta (issue 25). A regra é do banco (`prontidao_omie`, uma só para a
 * tela de contas e para as pendências); aqui ela vira texto para a tela.
 */

export type Falta = "unidade" | "categoria" | "categoria_de_despesa" | "departamento" | "conta_corrente" | "cliente";

/**
 * Uma linha de `prontidao_omie_das_contas`. `envio` é o estado do título do Omie em que a conta está (issue 26):
 * enviado, pendente (o último envio deu erro) ou cancelado; null se nunca foi.
 */
export type ProntidaoDoBanco = {
  id: number | string;
  app: string | null;
  fora: boolean;
  faltas: readonly string[];
  envio?: string | null;
  /**
   * A aprovação da conta a pagar em aberto (21/12/2026): null quando a conta não passa por aprovação. `chave` e `valor`
   * (texto exato) são os do título, que quem aprova confirma; motivo e quem decidiu só vêm se a decisão ainda vale.
   */
  chave?: string | null;
  valor?: string | null;
  aprovacao?: "esperando" | "aprovada" | "devolvida" | null;
  motivo?: string | null;
  decidido_por?: string | null;
  decidido_em?: string | null;
  /** A pagar pela Omie.CASH e o cadastro do fornecedor no Omie não tem Pix nem conta (issue 57). Não impede o envio. */
  sem_favorecido?: boolean;
};

export type Prontidao =
  | { estado: "fora" }
  | { estado: "pronta"; app: string }
  | { estado: "falta"; faltas: Falta[] }
  /** Já está num título do Omie (issue 26). */
  | { estado: "enviada"; app: string | null }
  /** A conta não está na leitura do resultado (situação fora de a pagar, paga, a receber e recebida). */
  | { estado: "desconhecida" };

const ORDEM: readonly Falta[] = ["unidade", "categoria", "categoria_de_despesa", "departamento", "conta_corrente", "cliente"];

const NOME_DA_FALTA: Record<Falta, string> = {
  unidade: "unidade",
  categoria: "categoria do Omie",
  categoria_de_despesa: "item de receita (o item é de despesa)",
  departamento: "departamento",
  conta_corrente: "conta corrente",
  cliente: "fornecedor ou cliente",
};

/**
 * A conta já paga que venceu antes do começo no Omie (`data_de_corte`) não vai para lá: o banco não monta título para ela
 * (`titulos_do_omie`). Sem app definido, vale o começo mais antigo. A que já está num título enviado continua como está.
 */
export function pagaAntesDoComeco(
  linha: ProntidaoDoBanco | undefined,
  conta: { paga: boolean; vencimento: string | null },
  apps: readonly { codigo: string; data_de_corte: string | null }[],
): boolean {
  if (!linha || !conta.paga || linha.envio === "enviado") return false;
  const comecos = apps.filter((a) => !linha.app || a.codigo === linha.app).flatMap((a) => a.data_de_corte ?? []).sort();
  return comecos.length === 0 || !conta.vencimento || conta.vencimento < comecos[0];
}

export function lerProntidao(linha: ProntidaoDoBanco | undefined): Prontidao {
  if (!linha) return { estado: "desconhecida" };
  if (linha.fora) return { estado: "fora" };
  if (linha.envio === "enviado") return { estado: "enviada", app: linha.app };
  const faltas = ORDEM.filter((f) => linha.faltas.includes(f));
  // Falta desconhecida (o banco ganhou uma nova antes da tela) também impede o envio.
  const desconhecidas = linha.faltas.filter((f) => !(ORDEM as readonly string[]).includes(f));
  if (faltas.length === 0 && desconhecidas.length === 0 && linha.app) return { estado: "pronta", app: linha.app };
  return { estado: "falta", faltas: faltas.length > 0 ? faltas : ["unidade"] };
}

/** "Falta categoria do Omie e departamento". */
export function textoDaProntidao(p: Prontidao): string {
  switch (p.estado) {
    case "fora":
      return "Não vai ao Omie";
    case "pronta":
      return "Pronta";
    case "enviada":
      return "Enviada";
    case "desconhecida":
      return "—";
    case "falta": {
      const nomes = p.faltas.map((f) => NOME_DA_FALTA[f]);
      const lista = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
      return `Falta ${lista}`;
    }
  }
}
