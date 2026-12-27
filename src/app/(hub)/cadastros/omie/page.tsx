import Link from "next/link";
import { Suspense } from "react";
import { formatarData } from "@/dominio/formatar-data";
import { temPermissao } from "@/dominio/permissoes";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Status } from "@/components/status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AbasDeCadastros } from "../abas-de-cadastros";
import { definirContaCorrenteDaUnidade, definirDepartamentoDaUnidade } from "../acoes";
import { definirDataDeCorte, definirEnvioLigado } from "../../omie/acoes";
import { LigarEnvioAutomatico } from "../../omie/ligar-envio-automatico";

type App = { codigo: string; nome: string; unidades: string[]; data_de_corte: string | null; envio_ligado: boolean; envio_automatico_receber: boolean };
type Departamento = { app: string; codigo_omie: string; descricao: string | null; inativo: string | null };
type ContaCorrente = { app: string; codigo_omie: string; descricao: string | null; inativo: string | null; bloqueado: string | null };

/**
 * O de-para com o Omie num lugar só (issue 25): o departamento de cada unidade e o que ainda falta ligar. A categoria
 * do Omie fica em Categorias, o CNPJ ou CPF do médico em Profissionais e o cadastro do fornecedor em Fornecedores.
 */
async function Conteudo({ busca }: { busca: Promise<{ q?: string }> }) {
  const sessao = await exigirAcesso("revisar_cadastros");
  await busca;
  const db = criarClienteAdmin();
  const [apps, departamentos, ligados, itens, ligacoesDeItem, medicosSemPj, cadastrosLigados, contasCorrentes, ccLigadas] = await Promise.all([
    db.from("omie_apps").select("codigo, nome, unidades, data_de_corte, envio_ligado, envio_automatico_receber").order("codigo").then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as App[];
    }),
    lerTudo<Departamento>(
      (de, ate) =>
        db
          .from("omie_registros")
          .select("app, codigo_omie, descricao, inativo:dados->>inativo")
          .eq("tipo", "departamento")
          .eq("excluido", false)
          .order("descricao")
          .range(de, ate),
      "departamentos do Omie",
    ),
    db.from("departamento_omie_da_unidade").select("unidade, codigo_omie").then(({ data, error }) => {
      if (error) throw new Error(`ler departamentos das unidades: ${error.message}`);
      return new Map(((data ?? []) as { unidade: string; codigo_omie: string }[]).map((d) => [d.unidade, d.codigo_omie]));
    }),
    lerTudo<{ natureza: string; item: string; raizes: string[]; contas: number | string }>(
      (de, ate) => db.rpc("itens_para_categorizar").order("item").range(de, ate),
      "itens do plano",
    ),
    lerTudo<{ natureza: string; item: string }>(
      (de, ate) => db.from("categoria_omie_do_item").select("natureza, item").order("item").range(de, ate),
      "categorias do Omie dos itens",
    ),
    db.from("profissionais").select("id", { count: "exact", head: true }).eq("eh_medico", true).is("cnpj", null).is("cpf", null).then(({ count, error }) => {
      if (error) throw new Error(`contar médicos sem CNPJ ou CPF: ${error.message}`);
      return count ?? 0;
    }),
    db.from("cadastro_omie_ligado").select("app", { count: "exact", head: true }).then(({ count, error }) => {
      if (error) throw new Error(`contar cadastros ligados: ${error.message}`);
      return count ?? 0;
    }),
    lerTudo<ContaCorrente>(
      (de, ate) =>
        db
          .from("omie_registros")
          .select("app, codigo_omie, descricao, inativo:dados->>inativo, bloqueado:dados->>bloqueado")
          .eq("tipo", "conta_corrente")
          .eq("excluido", false)
          .order("descricao")
          .range(de, ate),
      "contas correntes do Omie",
    ),
    db.from("conta_corrente_omie_da_unidade").select("unidade, codigo_omie").then(({ data, error }) => {
      if (error) throw new Error(`ler contas correntes das unidades: ${error.message}`);
      return new Map(((data ?? []) as { unidade: string; codigo_omie: string }[]).map((d) => [d.unidade, d.codigo_omie]));
    }),
  ]);
  const ehAdmin = temPermissao(sessao.perfis, "preparar_omie");

  // Os itens que têm conta e podem ir ao Omie (raiz 0 não vai). Transferência e transição também não vão, mas a
  // tela de Categorias mostra o item mesmo assim; aqui é só a ordem de grandeza.
  const usados = itens.filter((i) => Number(i.contas) > 0 && i.raizes.some((r) => r !== "0"));
  const comOmie = new Set(ligacoesDeItem.map((l) => `${l.natureza}:${l.item}`));
  const semOmie = usados.filter((i) => !comOmie.has(`${i.natureza}:${i.item}`));

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Cadastros</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O que o Hub precisa saber para mandar uma conta ao Omie: o app (pela unidade), a categoria do Omie, o departamento
          e o fornecedor ou cliente. Só o envio automático, quando ligado, manda contas ao Omie.
        </p>
      </header>
      <AbasDeCadastros atual="omie" busca="" acaoDaBusca="/cadastros/omie" semBusca prepararOmie={temPermissao(sessao.perfis, "preparar_omie")} />

      <section className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Itens com conta sem categoria do Omie</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {semOmie.length} <span className="text-sm font-normal text-muted-foreground">de {usados.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <Link href="/cadastros/categorias" className="underline underline-offset-4">
              Ligar em Categorias
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Médicos sem CNPJ ou CPF</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{medicosSemPj}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <Link href="/cadastros?tipo=profissional&filtro=todos" className="underline underline-offset-4">
              Cadastrar em Profissionais
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Fornecedores e convênios ligados a um cadastro do Omie</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{cadastrosLigados}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            O resto é criado no envio.{" "}
            <Link href="/cadastros/fornecedores" className="text-foreground underline underline-offset-4">
              Ver Fornecedores
            </Link>
          </CardContent>
        </Card>
      </section>

      <h2 className="mt-4 text-base font-semibold">Apps, departamentos e contas correntes</h2>
      <p className="text-sm text-muted-foreground">
        Cada unidade manda as contas ao app dela, no departamento e na conta corrente escolhidos aqui (o Omie recusa a conta a
        pagar sem conta corrente; o financeiro troca na baixa, se precisar). Com o envio desligado, a coluna Omie de{" "}
        <Link href="/contas/pagar?aprovacao=aprovada" className="underline underline-offset-4">
          Contas a pagar e a receber
        </Link>{" "}
        mostra o estado de cada conta, mas o botão de enviar não.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {apps.map((app) => {
          const doApp = departamentos.filter((d) => d.app === app.codigo && d.inativo !== "S");
          const contasDoApp = contasCorrentes.filter((d) => d.app === app.codigo && d.inativo !== "S" && d.bloqueado !== "S");
          return (
            <Card key={app.codigo}>
              <CardHeader>
                <CardTitle className="text-base">{app.nome}</CardTitle>
                <CardDescription>
                  Data de corte: {app.data_de_corte ? formatarData(app.data_de_corte) : "ainda não definida"}. A partir dela, o
                  realizado das contas enviadas é a baixa do Omie; antes, a do ProDoctor.
                </CardDescription>
                {ehAdmin && (
                  <FormularioDeAcao acao={definirDataDeCorte} className="flex flex-wrap items-center gap-2 pt-1">
                    <input type="hidden" name="app" value={app.codigo} />
                    <label className="sr-only" htmlFor={`corte-${app.codigo}`}>
                      Mês do corte de {app.nome}
                    </label>
                    <input
                      id={`corte-${app.codigo}`}
                      type="month"
                      name="mes"
                      defaultValue={app.data_de_corte?.slice(0, 7) ?? ""}
                      className="h-8 rounded-md border bg-background px-2 text-sm"
                    />
                    <BotaoDeEnvio size="sm" variant="outline">
                      Salvar o corte
                    </BotaoDeEnvio>
                    {app.data_de_corte && (
                      <BotaoDeEnvio name="tirar" value="sim" size="sm" variant="ghost">
                        Tirar o corte
                      </BotaoDeEnvio>
                    )}
                  </FormularioDeAcao>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                  {app.envio_ligado ? <Status tom="sucesso">Envio ligado</Status> : <Status tom="neutro">Envio desligado</Status>}
                  {ehAdmin && (
                    <FormularioDeAcao acao={definirEnvioLigado}>
                      <input type="hidden" name="app" value={app.codigo} />
                      <BotaoDeEnvio name="ligado" value={app.envio_ligado ? "nao" : "sim"} size="sm" variant="outline">
                        {app.envio_ligado ? "Desligar o envio" : "Ligar o envio"}
                      </BotaoDeEnvio>
                    </FormularioDeAcao>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                  {!app.envio_automatico_receber ? (
                    <Status tom="neutro">Automático a receber desligado</Status>
                  ) : app.envio_ligado ? (
                    <Status tom="sucesso">Automático a receber ligado</Status>
                  ) : (
                    <Status tom="atencao">Automático a receber parado: o envio está desligado</Status>
                  )}
                  {ehAdmin && (
                    <LigarEnvioAutomatico
                      app={app.codigo}
                      nome={app.nome}
                      ligado={app.envio_automatico_receber}
                    />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Com o automático ligado, a conta a receber pronta vai ao Omie depois de cada sincronização do ProDoctor. A conta a
                  pagar continua no envio manual até existir a aprovação do pagamento.
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {app.unidades.map((unidade) => {
                  const atual = ligados.get(unidade) ?? null;
                  const valido = atual !== null && doApp.some((d) => d.codigo_omie === atual);
                  const ccAtual = ccLigadas.get(unidade) ?? null;
                  const ccValida = ccAtual !== null && contasDoApp.some((d) => d.codigo_omie === ccAtual);
                  return (
                    <div key={unidade} className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-medium">
                          {unidade === "stella" || unidade === "sabin" ? ROTULO_DA_ABA[unidade] : unidade}
                        </span>
                        {atual === null ? (
                          <Status tom="atencao">Sem departamento</Status>
                        ) : !valido ? (
                          <Status tom="erro">Departamento {atual} não existe mais no Omie</Status>
                        ) : null}
                      </div>
                      {doApp.length === 0 ? (
                        <p className="text-sm text-muted-foreground">O Omie deste app ainda não tem departamento ativo.</p>
                      ) : (
                        <FormularioDeAcao acao={definirDepartamentoDaUnidade} className="flex flex-wrap gap-2">
                          <input type="hidden" name="unidade" value={unidade} />
                          {doApp.map((d) => (
                            <BotaoDeEnvio
                              key={d.codigo_omie}
                              name="codigo"
                              value={d.codigo_omie}
                              size="sm"
                              variant={d.codigo_omie === atual ? "default" : "outline"}
                              aria-pressed={d.codigo_omie === atual}
                            >
                              {d.descricao ?? d.codigo_omie}
                            </BotaoDeEnvio>
                          ))}
                        </FormularioDeAcao>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                        <span className="text-muted-foreground">Conta corrente</span>
                        {ccAtual === null ? (
                          <Status tom="atencao">Sem conta corrente</Status>
                        ) : !ccValida ? (
                          <Status tom="erro">Conta {ccAtual} não existe mais ativa no Omie</Status>
                        ) : null}
                      </div>
                      {contasDoApp.length === 0 ? (
                        <p className="text-sm text-muted-foreground">O Omie deste app ainda não tem conta corrente ativa.</p>
                      ) : (
                        <FormularioDeAcao acao={definirContaCorrenteDaUnidade} className="flex flex-wrap gap-2">
                          <input type="hidden" name="unidade" value={unidade} />
                          {contasDoApp.map((d) => (
                            <BotaoDeEnvio
                              key={d.codigo_omie}
                              name="codigo"
                              value={d.codigo_omie}
                              size="sm"
                              variant={d.codigo_omie === ccAtual ? "default" : "outline"}
                              aria-pressed={d.codigo_omie === ccAtual}
                            >
                              {d.descricao ?? d.codigo_omie}
                            </BotaoDeEnvio>
                          ))}
                        </FormularioDeAcao>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default function OmieNosCadastros({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-5xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
