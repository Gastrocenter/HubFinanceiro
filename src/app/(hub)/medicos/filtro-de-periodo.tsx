import { comQuery, trocarParametros } from "@/dominio/endereco";
import { PERIODOS, type Periodo } from "@/medicos/ranking";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";

const ROTULO: Record<Periodo, string> = { mes: "Só o mês", "3m": "3 meses até", "12m": "12 meses até" };

/** Só o mês, 3 ou 12 meses, terminando no mês escolhido ao lado (issue 35). Troca só o período no endereço. */
export function FiltroDePeriodo({ caminho, query, periodo }: { caminho: string; query: string; periodo: Periodo }) {
  return (
    <FiltroNoEndereco
      rotulo="Quantos meses somar"
      atual={periodo}
      opcoes={PERIODOS.map((p) => ({ valor: p, rotulo: ROTULO[p], href: comQuery(caminho, trocarParametros(query, { periodo: p === "mes" ? null : p })) }))}
    />
  );
}
