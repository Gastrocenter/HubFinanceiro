import Link from "next/link";
import { arredondarParaCentavos, formatarReais } from "@/dominio/formatar-reais";
import { formatarData } from "@/dominio/formatar-data";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Selecao } from "@/dominio/selecao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import {
  FILTROS_DE_GLOSA,
  comLista,
  faixaDaPagina,
  totalDePaginas,
  type FiltroDeGlosa,
  type LinhaDeProcedimento,
} from "@/receita/lista-de-procedimentos";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { BotaoDeExportar } from "@/components/botao-de-exportar";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { PaginasNoEndereco } from "@/components/paginas-no-endereco";
import { TabelaDeNumeros, type ColunaDeNumeros } from "@/components/tabela-de-numeros";

const ROTULO: Record<FiltroDeGlosa, string> = { todos: "Todos os procedimentos", glosa: "Com glosa", recuperado: "Recuperados" };

/**
 * A lista de procedimentos do mês (issue 38): filtro de glosa, 50 por página, e a soma do filtro
 * inteiro no rodapé. Sem paciente (ADR-0005). Com "Com glosa", o rodapé soma toda a glosa do mês.
 */
export async function ListaDeProcedimentos({
  selecao,
  filtro,
  pagina,
  query,
}: {
  selecao: Selecao;
  filtro: FiltroDeGlosa;
  pagina: number;
  /** A query atual da tela, para os links manterem a seleção. */
  query: string;
}) {
  const { de, ate } = faixaDaPagina(pagina);
  const { data, error } = await criarClienteAdmin()
    .rpc("listar_procedimentos", { p_mes: selecao.mes, p_aba: selecao.aba, p_filtro: filtro })
    .range(de, ate);
  if (error) throw new Error(`procedimentos de ${selecao.mes}: ${error.message}`);
  const linhas = (data ?? []) as LinhaDeProcedimento[];
  const total = linhas[0];
  const paginas = totalDePaginas(total?.total_linhas ?? 0);
  const link = (mudanca: Parameters<typeof comLista>[1]) => {
    const q = comLista(query, mudanca);
    return q ? `/receita?${q}` : "/receita";
  };
  const exportar = comLista(query, { pagina: 1 });

  const colunas: ColunaDeNumeros<LinhaDeProcedimento>[] = [
    { id: "data", rotulo: "Data", noCartao: "legenda", className: "whitespace-nowrap tabular-nums font-normal", celula: (l) => formatarData(l.data) },
    { id: "procedimento", rotulo: "Procedimento", noCartao: "titulo", celula: (l) => l.procedimento },
    { id: "profissional", rotulo: "Profissional", celula: (l) => l.profissional },
    { id: "convenio", rotulo: "Convênio", celula: (l) => l.convenio },
    { id: "bruto", rotulo: "Valor", numero: true, noCartao: "destaque", celula: (l) => formatarReais(l.bruto) },
    { id: "glosa", rotulo: "Glosa", numero: true, celula: (l) => realce(l.glosa, "text-destructive") },
    { id: "recuperado", rotulo: "Recuperado", numero: true, celula: (l) => realce(l.recuperado, "text-success") },
  ];
  const oQue = filtro === "glosa" ? "com glosa " : filtro === "recuperado" ? "com valor recuperado " : "";

  return (
    <BlocoDaTela
      titulo={`Procedimentos de ${rotuloDoMes(selecao.mes)}`}
      acoes={
        <>
          <FiltroNoEndereco
            rotulo="Filtro de glosa"
            atual={filtro}
            opcoes={FILTROS_DE_GLOSA.map((f) => ({ valor: f, rotulo: ROTULO[f], href: link({ filtro: f }) }))}
          />
          <BotaoDeExportar href={`/receita/exportar${exportar ? `?${exportar}` : ""}`} />
        </>
      }
    >
      <TabelaDeNumeros
        colunas={colunas}
        linhas={linhas}
        chave={(l) => l.id}
        vazio={
          pagina > 1 ? (
            <Link href={link({ pagina: 1 })} className="underline">Esta página não existe. Voltar à primeira.</Link>
          ) : (
            `Nenhum procedimento ${oQue}neste mês.`
          )
        }
        somas={
          total && [
            {
              chave: "total",
              rotulo: `${total.total_linhas.toLocaleString("pt-BR")} ${total.total_linhas === 1 ? "procedimento" : "procedimentos"} ${oQue}no mês`,
              valores: { bruto: formatarReais(total.total_bruto), glosa: formatarReais(total.total_glosa), recuperado: formatarReais(total.total_recuperado) },
            },
          ]
        }
      />
      <PaginasNoEndereco pagina={pagina} paginas={paginas} href={(p) => link({ pagina: p })} />
    </BlocoDaTela>
  );
}

/** A cor é só de quem tem valor; o zero a tabela já apaga. */
const realce = (valor: string, classe: string) =>
  arredondarParaCentavos(valor) === 0n ? formatarReais(valor) : <span className={`font-medium ${classe}`}>{formatarReais(valor)}</span>;
