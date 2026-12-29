import { arredondarParaCentavos } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";

export type EstadoDaLinha = "pendente" | "conciliada" | "ignorada";

/** Os números do topo da conciliação (issue 56), em centavos inteiros: nada de ponto flutuante em dinheiro. */
export type ResumoDaConciliacao = {
  linhas: number;
  pendentes: number;
  conciliadas: number;
  ignoradas: number;
  /** Soma com sinal das linhas pendentes: o que falta explicar no extrato. */
  pendenteCentavos: bigint;
  conciliadoCentavos: bigint;
  /** Linhas resolvidas (conciliadas ou ignoradas) sobre o total, de 0 a 100, arredondado para baixo. Nulo sem linhas. */
  percentual: number | null;
};

export function resumirConciliacao(linhas: readonly { valor: ValorExato; estado: EstadoDaLinha }[]): ResumoDaConciliacao {
  const r: ResumoDaConciliacao = {
    linhas: linhas.length,
    pendentes: 0,
    conciliadas: 0,
    ignoradas: 0,
    pendenteCentavos: 0n,
    conciliadoCentavos: 0n,
    percentual: null,
  };
  for (const l of linhas) {
    const c = arredondarParaCentavos(l.valor);
    if (l.estado === "pendente") {
      r.pendentes++;
      r.pendenteCentavos += c;
    } else if (l.estado === "conciliada") {
      r.conciliadas++;
      r.conciliadoCentavos += c;
    } else r.ignoradas++;
  }
  if (r.linhas > 0) r.percentual = Math.floor(((r.conciliadas + r.ignoradas) * 100) / r.linhas);
  return r;
}
