import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, Scale, TrendingUp, Wallet } from "lucide-react";
import { comQuery } from "@/dominio/endereco";
import { formatarData } from "@/dominio/formatar-data";
import { centavosParaDesenho, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, paraQuery, somarMeses, type Busca } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { linkDaConta } from "@/contas/visao-do-mes";
import { margemCentavos, rotuloDaUnidade, taxaDeGlosa } from "@/convenios/convenios";
import type { LinhaDeProcedimento } from "@/receita/lista-de-procedimentos";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status } from "@/components/status";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type MesDoConvenio = { mes: string; procedimentos: number; bruto: string; glosa: string; recuperado: string; recebido: string; repasse_centavos: string };
type ContaDoConvenio = { id: number; numero: string; data_vencimento: string | null; valor: string; vencida: boolean; item: string };
type Convenio = { id: number; nome: string; unidade: string | null };

async function Painel({ convenio, mes, hoje, verRepasse }: { convenio: Convenio; mes: string; hoje: string; verRepasse: boolean }) {
  const db = criarClienteAdmin();
  const [meses, contas, glosas] = await Promise.all([
    db.rpc("resumo_do_convenio", { p_convenio_id: convenio.id, p_mes_de: somarMeses(mes, -5), p_mes_ate: mes }).then(({ data, error }) => {
      if (error) throw new Error(`resumo do convênio: ${error.message}`);
      return (data ?? []) as MesDoConvenio[];
    }),
    db.rpc("contas_do_convenio", { p_convenio_id: convenio.id, p_hoje: hoje }).then(({ data, error }) => {
      if (error) throw new Error(`contas do convênio: ${error.message}`);
      return (data ?? []) as ContaDoConvenio[];
    }),
    lerTudo<LinhaDeProcedimento>(
      (de, ate) => db.rpc("listar_procedimentos", { p_mes: mes, p_aba: "todas", p_filtro: "glosa", p_convenio_id: convenio.id }).range(de, ate),
      `glosas do convênio`,
    ),
  ]);
  const atual = meses.at(-1);
  const aReceber = somarValores(contas.map((c) => c.valor));
  const vencidas = contas.filter((c) => c.vencida).length;
  const taxa = atual ? taxaDeGlosa(atual.glosa, atual.bruto) : null;
  const maior = Math.max(1, ...meses.map((m) => centavosParaDesenho(m.bruto)));

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BlocoDoMes fundo="escuro" titulo="Produzido" Icone={TrendingUp} valor={formatarReais(atual?.bruto ?? "0")}>
          {atual?.procedimentos ?? 0} procedimentos em {rotuloDoMes(mes)}
        </BlocoDoMes>
        <BlocoDoMes fundo="rosa" titulo="Glosa" Icone={Ban} valor={formatarReais(atual?.glosa ?? "0")}>
          {taxa ? `${taxa.texto} do produzido` : "Sem produção no mês"} · recuperado {formatarReais(atual?.recuperado ?? "0")}
        </BlocoDoMes>
        <BlocoDoMes fundo="azul" titulo="A receber" Icone={Wallet} valor={formatarReais(aReceber)}>
          {contas.length} {contas.length === 1 ? "conta" : "contas"} em aberto{vencidas > 0 ? `, ${vencidas} vencidas` : ""}
        </BlocoDoMes>
        <BlocoDoMes
          fundo="amarelo"
          titulo="Margem"
          Icone={Scale}
          valor={verRepasse && atual ? formatarCentavos(margemCentavos(atual.bruto, atual.glosa, BigInt(atual.repasse_centavos))) : "—"}
        >
          {verRepasse
            ? `Produzido − glosa − parte do médico, ${formatarCentavos(atual?.repasse_centavos ?? "0")} nos lotes do mês`
            : "Seu perfil não vê a tela de repasses."}
        </BlocoDoMes>
      </div>

      <section aria-labelledby="titulo-evolucao" className="rounded-[20px] bg-card p-4 sm:p-5">
        <h2 id="titulo-evolucao" className="font-heading text-lg font-semibold">Evolução em 6 meses</h2>
        <div className="mt-3 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mês</TableHead>
                <TableHead className="w-1/3">Produzido</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="text-right">Glosa</TableHead>
                <TableHead className="text-right">Recebido</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {meses.map((m) => (
                <TableRow key={m.mes}>
                  <TableCell className="whitespace-nowrap">{rotuloDoMes(m.mes)}</TableCell>
                  <TableCell>
                    <span className="block h-2.5 rounded-full bg-chart-2" style={{ width: `${(centavosParaDesenho(m.bruto) / maior) * 100}%` }} aria-hidden />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.bruto)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.glosa)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(m.recebido)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Recebido: contas a receber do convênio baixadas no mês, pelo valor recebido. Não é o mesmo mês da produção.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="titulo-glosas" className="min-w-0">
          <h2 id="titulo-glosas" className="font-heading text-lg font-semibold">Glosas de {rotuloDoMes(mes)}</h2>
          <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Procedimento</TableHead>
                  <TableHead>Profissional</TableHead>
                  <TableHead className="text-right">Glosado</TableHead>
                  <TableHead className="text-right">Recuperado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {glosas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">Nenhuma glosa neste mês.</TableCell>
                  </TableRow>
                ) : (
                  glosas.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{formatarData(g.data)}</TableCell>
                      <TableCell className="max-w-56 truncate" title={g.procedimento}>{g.procedimento}</TableCell>
                      <TableCell className="whitespace-nowrap">{g.profissional}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarReais(g.glosa)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarReais(g.recuperado)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
              {glosas[0] && (
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={3}>{glosas[0].total_linhas} procedimentos com glosa</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(glosas[0].total_glosa)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(glosas[0].total_recuperado)}</TableCell>
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </div>
        </section>

        <section aria-labelledby="titulo-a-receber" className="min-w-0">
          <h2 id="titulo-a-receber" className="font-heading text-lg font-semibold">A receber</h2>
          <div className="mt-3 overflow-x-auto rounded-[20px] bg-card px-1">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Nº</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">Nenhuma conta em aberto.</TableCell>
                  </TableRow>
                ) : (
                  contas.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="tabular-nums">
                        {c.data_vencimento ? (
                          <Link
                            href={linkDaConta({ natureza: "receber", vencimento: c.data_vencimento, fornecedor: convenio.nome }, c.vencida ? "vencida" : "aberta", "todas", hoje)}
                            className="underline-offset-2 hover:underline"
                          >
                            {formatarData(c.data_vencimento)}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums">{c.numero}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatarReais(c.valor)}</TableCell>
                      <TableCell>{c.vencida ? <Status tom="atencao">Vencida</Status> : <Status tom="info">Em aberto</Status>}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    </>
  );
}

async function Conteudo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_receita");
  const verRepasse = temPermissao(sessao.perfis, "ver_repasse");
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const { data, error } = await criarClienteAdmin().from("convenios").select("id, nome, unidade").eq("id", id).maybeSingle();
  if (error) throw new Error(`convênio: ${error.message}`);
  if (!data) notFound();
  const convenio = data as Convenio;
  const hoje = hojeEmSaoPaulo();
  const endereco = await searchParams;
  const { mes } = lerSelecao(endereco, hoje);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <Link href={comQuery("/convenios", paraQuery(endereco))} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        Convênios
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-semibold sm:text-3xl">{convenio.nome}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{rotuloDaUnidade(convenio.unidade)} · do ProDoctor, só leitura.</p>
        </div>
        <ControleDePeriodo hoje={hoje} />
      </header>
      <Suspense key={mes} fallback={<EsqueletoDeTela indicadores={4} tabelas={2} largura="max-w-7xl" />}>
        <Painel convenio={convenio} mes={mes} hoje={hoje} verRepasse={verRepasse} />
      </Suspense>
    </div>
  );
}

export default function PaginaDoConvenio(props: { params: Promise<{ id: string }>; searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={4} tabelas={2} largura="max-w-7xl" />}>
      <Conteudo {...props} />
    </Suspense>
  );
}
