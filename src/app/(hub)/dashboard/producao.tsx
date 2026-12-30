import { cn } from "cn";
import { compararValores } from "@/dominio/valor";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { ROTULO_DA_ABA, type Aba, type Selecao } from "@/dominio/selecao";
import { producaoPorProfissional } from "@/painel/dashboard";
import { TabelaDeNumeros } from "@/components/tabela-de-numeros";
import { AlternarProducao } from "./alternar-producao";
import { Superficie } from "./bloco";
import { lerReceitaDoMes, lerRepasseDoMes, lerResultado, lerResumoDaReceita, type LinhaDaReceita } from "./dados";

/** O que o perfil pode ver: cada grupo de colunas só para quem abre a tela dele. */
export type ColunasDaProducao = { receita: boolean; repasse: boolean; contas: boolean };

/** Quantos profissionais aparecem um a um; o resto vira uma linha somada. */
const PROFISSIONAIS = 8;

type DaUnidade = {
  receita: Awaited<ReturnType<typeof lerReceitaDoMes>> | null;
  repasse: Awaited<ReturnType<typeof lerRepasseDoMes>> | null;
  resultado: Awaited<ReturnType<typeof lerResultado>> | null;
};

async function lerUnidade(mes: string, aba: Aba, colunas: ColunasDaProducao): Promise<DaUnidade> {
  const [receita, repasse, resultado] = await Promise.all([
    colunas.receita ? lerReceitaDoMes(mes, aba) : null,
    colunas.repasse ? lerRepasseDoMes(mes, aba) : null,
    colunas.contas ? lerResultado(mes, aba) : null,
  ]);
  return { receita, repasse, resultado };
}

type Medida = { chave: string; nome: string; regime: string; valor: (u: DaUnidade) => string; negativo?: (u: DaUnidade) => boolean };

/** As medidas na ordem de leitura. O regime vai escrito em cada uma, porque competência e caixa não se comparam. */
function medidasDe(colunas: ColunasDaProducao): Medida[] {
  const reais = (v: string | undefined) => (v === undefined ? "—" : formatarReais(v));
  return [
    ...(colunas.receita
      ? [
          { chave: "procedimentos", nome: "Procedimentos", regime: "no mês", valor: (u: DaUnidade) => (u.receita?.procedimentos ?? 0).toLocaleString("pt-BR") },
          { chave: "bruto", nome: "Produzido (bruto)", regime: "competência", valor: (u: DaUnidade) => reais(u.receita?.bruto) },
          { chave: "glosa", nome: "Glosa", regime: "competência", valor: (u: DaUnidade) => reais(u.receita?.glosa) },
          { chave: "liquido", nome: "Produzido (líquido)", regime: "competência", valor: (u: DaUnidade) => reais(u.receita?.liquido) },
        ]
      : []),
    ...(colunas.repasse
      ? [{ chave: "repasse", nome: "Repasse médico", regime: "lotes do mês", valor: (u: DaUnidade) => (u.repasse ? formatarCentavos(u.repasse.centavos) : "—") }]
      : []),
    ...(colunas.contas
      ? [
          { chave: "recebido", nome: "Recebido", regime: "caixa", valor: (u: DaUnidade) => reais(u.resultado?.recebido) },
          { chave: "pago", nome: "Pago", regime: "caixa", valor: (u: DaUnidade) => reais(u.resultado?.pago) },
          {
            chave: "realizado",
            nome: "Resultado",
            regime: "caixa",
            valor: (u: DaUnidade) => reais(u.resultado?.realizado),
            negativo: (u: DaUnidade) => u.resultado !== null && compararValores(u.resultado.realizado, "0") < 0,
          },
        ]
      : []),
  ];
}

/**
 * Tabela por unidade (aba Todas): uma medida por linha, com Stella, Sabin e o total lado a lado, para caber inteira no
 * bloco. O total é o da aba Todas no banco, não a soma das colunas: inclui o convênio sem unidade e as contas fora de
 * Stella e Sabin, como diz a nota.
 */
async function TabelaPorUnidade({ selecao, colunas }: { selecao: Selecao; colunas: ColunasDaProducao }) {
  const [stella, sabin, total] = await Promise.all([
    lerUnidade(selecao.mes, "stella", colunas),
    lerUnidade(selecao.mes, "sabin", colunas),
    lerUnidade(selecao.mes, "todas", colunas),
  ]);
  const de = (u: DaUnidade) =>
    function valorDaMedida(m: Medida) {
      return <span className={cn(m.negativo?.(u) && "text-destructive")}>{m.valor(u)}</span>;
    };
  return (
    <>
      <TabelaDeNumeros
        moldura={false}
        colunas={[
          {
            id: "medida",
            rotulo: "No mês",
            celula: (m) => (
              <>
                {m.nome} <span className="text-xs font-normal text-muted-foreground">· {m.regime}</span>
              </>
            ),
          },
          { id: "stella", rotulo: ROTULO_DA_ABA.stella, numero: true, celula: de(stella) },
          { id: "sabin", rotulo: ROTULO_DA_ABA.sabin, numero: true, celula: de(sabin) },
          { id: "total", rotulo: "Total", numero: true, noCartao: "destaque", className: "font-semibold", celula: de(total) },
        ]}
        linhas={medidasDe(colunas)}
        chave={(m) => m.chave}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        O total é o da clínica inteira: inclui o convênio sem unidade e as contas que não são de Stella nem de Sabin, por
        isso pode passar da soma das duas.
      </p>
    </>
  );
}

/** Os profissionais que mais produziram no mês (a mesma conta da tela de receita), o resto somado e o total. */
async function TabelaPorProfissional({ selecao }: { selecao: Selecao }) {
  const linhas = await lerResumoDaReceita(selecao.mes, selecao.aba);
  const total = linhas.find((l) => l.agrupamento === "total");
  const { maiores, outros } = producaoPorProfissional(
    linhas.filter((l) => l.agrupamento === "profissional"),
    PROFISSIONAIS,
  );
  if (maiores.length === 0) return <p className="text-sm text-muted-foreground">Nenhum procedimento neste mês.</p>;
  const valores = (l: Pick<LinhaDaReceita, "bruto" | "glosa" | "liquido">, procedimentos: number) => ({
    procedimentos: procedimentos.toLocaleString("pt-BR"),
    bruto: formatarReais(l.bruto),
    glosa: formatarReais(l.glosa),
    liquido: formatarReais(l.liquido),
  });
  return (
    <TabelaDeNumeros
      moldura={false}
      colunas={[
        {
          id: "nome",
          rotulo: "Profissional",
          celula: (l) => (
            <>
              {l.nome}
              {l.id === null && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(sem cadastro ligado)</span>}
            </>
          ),
        },
        { id: "procedimentos", rotulo: "Procedimentos", numero: true, celula: (l) => l.linhas.toLocaleString("pt-BR") },
        { id: "bruto", rotulo: "Bruto", numero: true, celula: (l) => formatarReais(l.bruto) },
        { id: "glosa", rotulo: "Glosa", numero: true, celula: (l) => formatarReais(l.glosa) },
        { id: "liquido", rotulo: "Líquido", numero: true, noCartao: "destaque", celula: (l) => formatarReais(l.liquido) },
      ]}
      linhas={maiores}
      chave={(l, i) => l.id ?? `sem-de-para-${i}`}
      somas={[
        ...(outros
          ? [
              {
                chave: "outros",
                rotulo: `Outros ${outros.profissionais} ${outros.profissionais === 1 ? "profissional" : "profissionais"}`,
                valores: valores(outros, outros.procedimentos),
              },
            ]
          : []),
        ...(total ? [{ chave: "total", rotulo: "Total", valores: valores(total, total.linhas) }] : []),
      ]}
    />
  );
}

/**
 * Produção do mês (redesenho de 23/12/2026): por unidade (só na aba Todas, com o caixa ao lado) e por profissional
 * (competência, a mesma conta da tela de receita). Nenhum número novo: cada um é o da tela dona.
 */
export function Producao({ selecao, colunas }: { selecao: Selecao; colunas: ColunasDaProducao }) {
  const porUnidade = selecao.aba === "todas" ? <TabelaPorUnidade selecao={selecao} colunas={colunas} /> : null;
  const porProfissional = colunas.receita ? <TabelaPorProfissional selecao={selecao} /> : null;
  return (
    <Superficie>
      <AlternarProducao unidade={porUnidade} profissional={porProfissional} />
    </Superficie>
  );
}
