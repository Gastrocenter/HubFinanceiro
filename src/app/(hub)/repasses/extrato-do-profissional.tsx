import Link from "next/link";
import { FileText } from "lucide-react";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { TabelaDeNumeros, type SomaDaTabela } from "@/components/tabela-de-numeros";
import { CabecalhoDaTela } from "@/components/tela";
import { Button } from "@/components/ui/button";
import { formatarData as dataBr } from "@/dominio/formatar-data";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import type { Aba } from "@/dominio/selecao";
import { chaveDoProfissional } from "@/medicos/ranking";
import { montarExtrato, observacaoDaLinha } from "@/repasses/extrato";
import { rotuloDaUnidade, unidadesComDebito } from "@/repasses/saldo";
import { dinheiro } from "./celulas";
import { lerARepassar, lerDemonstrativo, lerRecebedor, type LinhaDoRepasse } from "./dados";

/** O PDF do médico: a página `/extrato`, que abre a janela de impressão para salvar em PDF. */
export const linkDoPdf = (mes: string, profissionalId: number) => `/extrato?mes=${mes}&profissional=${profissionalId}&pdf=1`;

const ancora = (convenio: string) => `convenio-${encodeURIComponent(convenio)}`;

/**
 * O extrato de um profissional no mês (issue 49): resumo por convênio e cada procedimento, sem paciente. Esta é a visão da
 * clínica, com a parte da clínica em todas as linhas; o PDF, que vai ao médico, só a mostra onde ele a devolve. O
 * líquido é o da linha dele na tabela; em Todas, o débito anterior leva até o valor a pagar.
 */
export async function ExtratoDoProfissional({ mes, aba, l, voltar }: { mes: string; aba: Aba; l: LinhaDoRepasse; voltar: string }) {
  const [linhas, aRepassar, recebedor] = await Promise.all([
    lerDemonstrativo(mes, aba, l.profissional_id, l.profissional_id === null ? l.nome : null),
    lerARepassar(aba),
    l.profissional_id === null ? null : lerRecebedor(l.profissional_id),
  ]);
  const extrato = montarExtrato(linhas, mes);
  const semRepasse = aRepassar.find((a) => chaveDoProfissional(a.profissional_id, a.nome) === l.chave);
  const reais = (v: string) => dinheiro(arredondarParaCentavos(v));
  const soma = (chave: string, rotulo: React.ReactNode, centavos?: bigint): SomaDaTabela => ({
    chave,
    rotulo,
    valores: { noAcerto: centavos === undefined ? "" : dinheiro(centavos) },
  });
  const discreto = (texto: string) => <span className="pl-3 font-normal text-muted-foreground">{texto}</span>;
  const saldo = l.saldo;
  const somas: SomaDaTabela[] = [
    soma("liquido", "Líquido do mês", extrato.total),
    ...(saldo && saldo.anterior !== 0n
      ? [
          ...saldo.origem.map((o) =>
            soma(
              `${o.mes}-${o.unidade}`,
              discreto(`${rotuloDoMes(o.mes)}, ${rotuloDaUnidade(o.unidade)}: ${formatarCentavos(o.doMes)} no mês, débito de ${formatarCentavos(o.debitoDepois)} depois dele`),
            ),
          ),
          soma("anterior", "Débito de meses anteriores", saldo.anterior),
        ]
      : []),
    ...(saldo ? [soma("pagar", "Valor a pagar", saldo.aPagar)] : []),
    ...(saldo && saldo.porUnidade.length > 1
      ? saldo.porUnidade.map((u) => soma(`un-${u.unidade}`, discreto(`${rotuloDaUnidade(u.unidade)}: cada unidade tem o próprio débito e o próprio título no Omie`), u.aPagar))
      : []),
    ...(saldo && saldo.paraOProximo !== 0n ? [soma("proximo", `Débito para o próximo mês (${unidadesComDebito(saldo)})`, saldo.paraOProximo)] : []),
  ];
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

  return (
    <>
      <CabecalhoDaTela
        titulo={l.nome}
        descricao={[
          `Extrato do repasse de ${rotuloDoMes(mes)}`,
          `${plural(linhas.length, "procedimento", "procedimentos")} em ${plural(extrato.convenios.length, "convênio", "convênios")}`,
          extrato.antigos > 0 && `${extrato.antigos} de atendimentos de meses anteriores`,
          extrato.glosados > 0 && `${extrato.glosados} com glosa`,
        ]
          .filter(Boolean)
          .join(" · ")}
        voltar={{ href: voltar, rotulo: "Repasse médico" }}
      >
        {recebedor && recebedor.colegas > 0 && recebedor.documento && (
          <Button asChild variant="outline">
            <Link href={`/extrato?mes=${mes}&cnpj=${recebedor.documento}`} target="_blank">
              Extrato do CNPJ ({recebedor.colegas + 1} médicos)
            </Link>
          </Button>
        )}
        {recebedor && (
          <Button asChild>
            <Link href={linkDoPdf(mes, recebedor.id)} target="_blank">
              <FileText data-icon="inline-start" aria-hidden />
              PDF para o médico
            </Link>
          </Button>
        )}
      </CabecalhoDaTela>

      <BlocoDaTela
        titulo="Resumo por convênio"
        nota={
          semRepasse &&
          `Ainda sem repasse no ProDoctor: ${plural(semRepasse.procedimentos, "procedimento", "procedimentos")}, ${formatarReais(semRepasse.bruto)} de valor bruto, desde ${rotuloDoMes(semRepasse.mes_mais_antigo)}. Entram num mês seguinte, quando o lote for fechado; não fazem parte do valor a pagar.`
        }
      >
        <TabelaDeNumeros
          colunas={[
            {
              id: "convenio",
              rotulo: "Convênio",
              className: "min-w-44",
              celula: (g) => (
                <a href={`#${ancora(g.convenio)}`} className="underline-offset-4 hover:underline">
                  {g.convenio}
                </a>
              ),
            },
            { id: "procedimentos", rotulo: "Proced.", numero: true, celula: (g) => String(g.linhas.length) },
            { id: "valor", rotulo: "Valor", numero: true, celula: (g) => dinheiro(g.valor) },
            { id: "imposto", rotulo: "Imposto", numero: true, celula: (g) => dinheiro(g.imposto) },
            { id: "taxa", rotulo: "Taxa adm.", numero: true, celula: (g) => dinheiro(g.taxa) },
            { id: "medico", rotulo: "Parte do médico", numero: true, celula: (g) => dinheiro(g.parteMedico) },
            { id: "clinica", rotulo: "Parte da clínica", numero: true, celula: (g) => dinheiro(g.parteClinica) },
            { id: "noAcerto", rotulo: "No acerto", numero: true, noCartao: "destaque", className: "font-semibold", celula: (g) => dinheiro(g.noAcerto) },
          ]}
          linhas={extrato.convenios}
          chave={(g) => g.convenio}
          somas={somas}
        />
      </BlocoDaTela>

      {extrato.convenios.map((g) => (
        <BlocoDaTela
          key={g.convenio}
          id={ancora(g.convenio)}
          className="scroll-mt-4"
          titulo={g.convenio}
          descricao={
            <>
              {plural(g.linhas.length, "procedimento", "procedimentos")} · no acerto {formatarCentavos(g.noAcerto)}
            </>
          }
        >
          <TabelaDeNumeros
            colunas={[
              {
                id: "procedimento",
                rotulo: "Procedimento",
                className: "min-w-52 font-normal",
                celula: (p) => {
                  const observacao = observacaoDaLinha(p);
                  return (
                    <>
                      {p.procedimento}
                      {observacao && <span className="block text-xs font-normal text-muted-foreground">{observacao}</span>}
                    </>
                  );
                },
              },
              { id: "data", rotulo: "Atendimento", className: "tabular-nums", noCartao: "legenda", celula: (p) => dataBr(p.data) },
              { id: "lote", rotulo: "Lote", className: "tabular-nums text-muted-foreground", celula: (p) => p.numero_repasse },
              { id: "valor", rotulo: "Valor", numero: true, celula: (p) => reais(p.base_bruta) },
              { id: "imposto", rotulo: "Imposto", numero: true, celula: (p) => reais(p.imposto) },
              { id: "taxa", rotulo: "Taxa adm.", numero: true, celula: (p) => reais(p.taxa) },
              { id: "medico", rotulo: "Parte do médico", numero: true, celula: (p) => reais(p.parte_medico) },
              { id: "clinica", rotulo: "Parte da clínica", numero: true, celula: (p) => reais(p.parte_clinica) },
              { id: "noAcerto", rotulo: "No acerto", numero: true, noCartao: "destaque", className: "font-semibold", celula: (p) => reais(p.valor_repassado) },
            ]}
            linhas={g.linhas}
            chave={(_p, i) => i}
          />
        </BlocoDaTela>
      ))}
      <p className="max-w-4xl text-xs text-muted-foreground">
        Valores calculados pelo ProDoctor. Taxa administrativa é o que sobra do valor depois do imposto e da parte do médico;
        negativa quando o médico recebe mais que isso. No acerto é o que entra no pagamento: nos convênios comuns, a parte do
        médico; quando ele recebeu direto do convênio (Unimed), é negativo e devolve a parte da clínica. O líquido soma os
        lotes do ProDoctor, cada um arredondado uma vez, então pode diferir em centavos da soma dos convênios. O nome do
        paciente só existe no ProDoctor.
      </p>
    </>
  );
}
