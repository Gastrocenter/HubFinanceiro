import { Suspense } from "react";
import { notFound } from "next/navigation";
import { HandCoins, Stethoscope, TrendingUp } from "lucide-react";
import { comQuery } from "@/dominio/endereco";
import { formatarData } from "@/dominio/formatar-data";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, type Aba, type Busca } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { ROTULO_DO_PERIODO, lerPeriodo, mediaPorDia, mesesDoPeriodo, type Periodo } from "@/medicos/ranking";
import { ROTULO_DA_SITUACAO, type SituacaoDoRepasse, type TituloComSituacao } from "@/repasses/situacao";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status, type Tom } from "@/components/status";
import { BlocoDaTela } from "@/components/bloco-da-tela";
import { TabelaDeNumeros } from "@/components/tabela-de-numeros";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lerCadastroDeProfissionais } from "../dados";
import { FiltroDePeriodo } from "../filtro-de-periodo";
import { lerTitulosComSituacao } from "../../repasses/dados";

type LinhaDoProfissional = { agrupamento: "mes" | "dia_semana" | "procedimento"; chave: string; procedimentos: number; dias: number | null; bruto: string; glosa: string };

const TOM: Record<SituacaoDoRepasse, Tom> = { pago: "sucesso", a_pagar: "info", sem_conta: "atencao", desconto: "neutro" };

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

async function lerProducao(id: number, de: string, ate: string, aba: Aba): Promise<LinhaDoProfissional[]> {
  const { data, error } = await criarClienteAdmin().rpc("producao_do_profissional", { p_profissional_id: id, p_mes_de: de, p_mes_ate: ate, p_aba: aba });
  if (error) throw new Error(`produção do profissional: ${error.message}`);
  return (data ?? []) as LinhaDoProfissional[];
}

async function Painel({ id, mes, aba, periodo, verRepasse }: { id: number; mes: string; aba: Aba; periodo: Periodo; verRepasse: boolean }) {
  const doze = mesesDoPeriodo(mes, "12m");
  const doPeriodo = new Set(mesesDoPeriodo(mes, periodo));
  const [linhas, titulosPorMes] = await Promise.all([
    lerProducao(id, doze[0], mes, aba),
    verRepasse ? Promise.all(doze.map((m) => lerTitulosComSituacao(m, aba))) : null,
  ]);
  const porMes = new Map(linhas.filter((l) => l.agrupamento === "mes").map((l) => [l.chave, l]));
  const noPeriodo = [...porMes.values()].filter((l) => doPeriodo.has(l.chave));
  const procedimentos = noPeriodo.reduce((s, l) => s + l.procedimentos, 0);
  const titulos: (TituloComSituacao & { mes: string })[] =
    titulosPorMes?.flatMap((ts, i) => ts.filter((t) => t.profissional_id === id).map((t) => ({ ...t, mes: doze[i] }))) ?? [];
  const repasseNoPeriodo = titulos.filter((t) => doPeriodo.has(t.mes)).reduce((s, t) => s + BigInt(t.total_centavos), 0n);
  const maior = Math.max(1, ...doze.map((m) => porMes.get(m)?.procedimentos ?? 0));
  const porDia = new Map(linhas.filter((l) => l.agrupamento === "dia_semana").map((l) => [Number(l.chave), l]));
  const maisFeitos = linhas.filter((l) => l.agrupamento === "procedimento");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <BlocoDoMes fundo="escuro" titulo="Procedimentos" Icone={Stethoscope} valor={procedimentos.toLocaleString("pt-BR")}>
          {ROTULO_DO_PERIODO[periodo]} até {rotuloDoMes(mes)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(somarValores(noPeriodo.map((l) => l.bruto)))}>
          Glosa de {formatarReais(somarValores(noPeriodo.map((l) => l.glosa)))}
        </BlocoDoMes>
        <BlocoDoMes fundo="amarelo" titulo="Repasse" Icone={HandCoins} valor={verRepasse ? formatarCentavos(repasseNoPeriodo) : "—"}>
          {verRepasse ? "Dos lotes do período, como na tela de repasses" : "Seu perfil não vê a tela de repasses."}
        </BlocoDoMes>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="titulo-doze" className="rounded-[20px] bg-card p-4 sm:p-5">
          <h2 id="titulo-doze" className="font-heading text-lg font-semibold">Procedimentos em 12 meses</h2>
          <ol className="mt-4 flex h-44 items-end gap-1.5">
            {doze.map((m) => {
              const n = porMes.get(m)?.procedimentos ?? 0;
              return (
                <li key={m} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" aria-label={`${rotuloDoMes(m)}: ${n} procedimentos`}>
                  <span className="text-[0.65rem] tabular-nums text-muted-foreground">{n}</span>
                  <span className={doPeriodo.has(m) ? "w-full rounded-t-md bg-chart-2" : "w-full rounded-t-md bg-chart-5/60"} style={{ height: `${(n / maior) * 100}%` }} />
                  <span className="text-[0.65rem] text-muted-foreground">{rotuloDoMes(m).slice(0, 3)}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="titulo-dia" className="rounded-[20px] bg-card p-4 sm:p-5">
          <h2 id="titulo-dia" className="font-heading text-lg font-semibold">Média por dia da semana</h2>
          <p className="text-xs text-muted-foreground">Nos 12 meses, contando só os dias em que houve atendimento.</p>
          <Table className="mt-2">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-0">Dia</TableHead>
                <TableHead className="text-right">Dias atendidos</TableHead>
                <TableHead className="pr-0 text-right">Média</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DIAS.map((nome, i) => {
                const d = porDia.get(i + 1);
                return (
                  <TableRow key={nome}>
                    <TableCell className="pl-0">{nome}</TableCell>
                    <TableCell className="text-right tabular-nums">{d?.dias ?? 0}</TableCell>
                    <TableCell className="pr-0 text-right tabular-nums">{d ? mediaPorDia(d.procedimentos, d.dias ?? 0) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <BlocoDaTela titulo="Procedimentos mais feitos" descricao="Nos 12 meses.">
          <TabelaDeNumeros
            colunas={[
              { id: "procedimento", rotulo: "Procedimento", celula: (l) => l.chave },
              { id: "quantidade", rotulo: "Quantidade", numero: true, celula: (l) => l.procedimentos.toLocaleString("pt-BR") },
              { id: "bruto", rotulo: "Produzido", numero: true, noCartao: "destaque", celula: (l) => formatarReais(l.bruto) },
            ]}
            linhas={maisFeitos}
            chave={(l) => l.chave}
            vazio="Nenhum procedimento nos 12 meses."
          />
        </BlocoDaTela>

        {verRepasse && (
          <BlocoDaTela titulo="Histórico de repasse" descricao="Os lotes dos 12 meses, do mais novo para o mais antigo.">
            <TabelaDeNumeros
              colunas={[
                { id: "data", rotulo: "Data", className: "tabular-nums font-normal", celula: (t) => formatarData(t.data_repasse) },
                { id: "lote", rotulo: "Lote", className: "tabular-nums", celula: (t) => t.numero_repasse },
                { id: "valor", rotulo: "Valor", numero: true, noCartao: "destaque", celula: (t) => formatarCentavos(t.total_centavos) },
                {
                  id: "situacao",
                  rotulo: "Situação",
                  celula: (t) => (
                    <>
                      <Status tom={TOM[t.situacao]}>{ROTULO_DA_SITUACAO[t.situacao]}</Status>
                      {t.pagoEm && <span className="ml-2 text-xs text-muted-foreground">em {formatarData(t.pagoEm)}</span>}
                    </>
                  ),
                },
              ]}
              linhas={[...titulos].reverse()}
              chave={(t) => `${t.mes}-${t.numero_repasse}`}
              vazio="Nenhum lote de repasse nos 12 meses."
            />
          </BlocoDaTela>
        )}
      </div>
    </>
  );
}

async function Conteudo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_receita");
  const verRepasse = temPermissao(sessao.perfis, "ver_repasse");
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const profissional = (await lerCadastroDeProfissionais()).find((p) => p.id === id);
  if (!profissional) notFound();
  const hoje = hojeEmSaoPaulo();
  const endereco = await searchParams;
  const { mes, aba } = lerSelecao(endereco, hoje);
  const periodo = lerPeriodo(endereco);
  const query = paraQuery(endereco);

  return (
    <Tela>
      <CabecalhoDaTela
        titulo={profissional.nome}
        descricao={`${profissional.eh_medico ? "Médico" : profissional.eh_medico === false ? "Não é médico" : "A revisar em Cadastros"} · produção pela data do atendimento.`}
        voltar={{ href: comQuery("/medicos", query), rotulo: "Médicos" }}
      >
        <FiltroDePeriodo caminho={`/medicos/${id}`} query={query} periodo={periodo} />
        <ControleDePeriodo hoje={hoje} />
      </CabecalhoDaTela>
      <Suspense key={`${mes}-${aba}-${periodo}`} fallback={<EsqueletoDeTela indicadores={3} tabelas={2} soConteudo />}>
        <Painel id={id} mes={mes} aba={aba} periodo={periodo} verRepasse={verRepasse} />
      </Suspense>
    </Tela>
  );
}

export default function PaginaDoMedico(props: { params: Promise<{ id: string }>; searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={3} tabelas={2} largura="max-w-7xl" />}>
      <Conteudo {...props} />
    </Suspense>
  );
}
