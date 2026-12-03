import { hojeEmSaoPaulo, lerSelecao } from "@/dominio/selecao";
import { baixarPlanilha } from "@/lib/baixar-planilha";
import { chaveDoProfissional } from "@/medicos/ranking";
import { planilhaDosRepasses, situacaoDoProfissional } from "@/repasses/situacao";
import { lerResumoDeRepasses, lerTitulosComSituacao } from "../dados";

/** "Exportar" da tela de repasses (issue 37): a tabela por profissional do mês e da aba, com a situação. */
export async function GET(pedido: Request) {
  const { mes, aba } = lerSelecao(new URL(pedido.url).searchParams, hojeEmSaoPaulo());
  return baixarPlanilha("ver_repasse", `repasses-${mes}-${aba}`, async () => {
    const [linhas, titulos] = await Promise.all([lerResumoDeRepasses(mes, aba), lerTitulosComSituacao(mes, aba)]);
    const chave = (l: { profissional_id: number | null; nome: string }) => chaveDoProfissional(l.profissional_id, l.nome);
    const profissionais = linhas
      .filter((l) => l.agrupamento === "profissional")
      .map((l) => ({ ...l, situacao: situacaoDoProfissional(titulos.filter((t) => chave(t) === chave(l))) }));
    return { planilha: planilhaDosRepasses(profissionais), detalhes: { mes, aba } };
  });
}
