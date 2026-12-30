import { Activity, Ban, HandCoins, Stethoscope } from "lucide-react";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { percentual } from "@/dominio/indicadores-financeiros";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Selecao } from "@/dominio/selecao";
import { variacao } from "@/dominio/variacao";
import type { ValorExato } from "@/dominio/valor";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { LinhaDeVariacao, avisoDoMes } from "@/components/linha-de-variacao";
import { Skeleton } from "@/components/ui/skeleton";
import { lerReceitaDoMes, lerRepasseDoMes, mesCorrente } from "../dashboard/dados";

/**
 * Os quatro blocos da produção (issue 38, como o finora): procedimentos, produzido (bruto), glosado com a taxa e o
 * repasse do mês, contra o mês de comparação. Receita e repasse vêm das mesmas leituras das telas de receita e de
 * repasses, então os números batem com elas.
 */
export async function BlocosDaProducao({ selecao, verRepasse }: { selecao: Selecao; verRepasse: boolean }) {
  const { mes, comparar, aba } = selecao;
  const [r, rc, repasse, repasseComparado] = await Promise.all([
    lerReceitaDoMes(mes, aba),
    lerReceitaDoMes(comparar, aba),
    verRepasse ? lerRepasseDoMes(mes, aba) : null,
    verRepasse ? lerRepasseDoMes(comparar, aba) : null,
  ]);
  const temComparado = rc.procedimentos > 0;
  const contra = rotuloDoMes(comparar);
  const aviso = avisoDoMes(mes, mesCorrente());
  const linha = (atual: bigint, anterior: bigint | null, polaridade: "positiva" | "negativa" = "positiva", escuro = false) => (
    <LinhaDeVariacao
      v={variacao(atual, anterior)}
      contra={contra}
      aviso={aviso}
      polaridade={polaridade}
      superficie={escuro ? "escuro" : "tile"}
    />
  );
  const centavos = (v: ValorExato) => arredondarParaCentavos(v);
  const taxa = percentual(centavos(r.glosa), centavos(r.bruto));

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <BlocoDoMes fundo="escuro" titulo="Procedimentos" Icone={Stethoscope} valor={r.procedimentos.toLocaleString("pt-BR")}>
        {temComparado ? `${rc.procedimentos.toLocaleString("pt-BR")} em ${contra}` : `Sem procedimentos em ${contra}`}
      </BlocoDoMes>
      <BlocoDoMes
        fundo="rosa"
        titulo="Produzido (bruto)"
        Icone={Activity}
        valor={formatarReais(r.bruto)}
        variacao={linha(centavos(r.bruto), temComparado ? centavos(rc.bruto) : null)}
      >
        Líquido {formatarReais(r.liquido)}
      </BlocoDoMes>
      <BlocoDoMes
        fundo="azul"
        titulo="Glosado"
        Icone={Ban}
        valor={formatarReais(r.glosa)}
        variacao={linha(centavos(r.glosa), temComparado ? centavos(rc.glosa) : null, "negativa")}
      >
        {taxa ? `${taxa.texto} do produzido` : "Sem produção no mês"}
      </BlocoDoMes>
      <BlocoDoMes
        fundo="amarelo"
        titulo="Repasse"
        Icone={HandCoins}
        valor={repasse ? formatarCentavos(repasse.centavos) : "—"}
        variacao={
          repasse && repasseComparado
            ? linha(BigInt(repasse.centavos), repasseComparado.titulos === 0 ? null : BigInt(repasseComparado.centavos), "negativa")
            : undefined
        }
      >
        {!repasse
          ? "Seu perfil não vê a tela de repasses."
          : repasse.titulos === 0
            ? `Nenhum título de repasse em ${rotuloDoMes(mes)}`
            : `${repasse.titulos} ${repasse.titulos === 1 ? "título" : "títulos"} em ${rotuloDoMes(mes)}`}
      </BlocoDoMes>
    </div>
  );
}

export function BlocosCarregando() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-36 rounded-[20px]" />
      ))}
    </div>
  );
}
