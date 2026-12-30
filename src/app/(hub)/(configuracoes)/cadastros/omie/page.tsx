import { Fragment, Suspense } from "react";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { LinhaDeTarefa } from "@/components/linha-de-tarefa";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ItemGroup } from "@/components/ui/item";
import { definirContaCorrenteDaUnidade, definirDepartamentoDaUnidade } from "../acoes";
import { ChaveDoEnvio, EscolhaDoOmie, MudarCorte } from "./controles";
import { LigarEnvioAutomatico } from "@/app/(hub)/omie/ligar-envio-automatico";

type App = { codigo: string; nome: string; unidades: string[]; data_de_corte: string | null; envio_ligado: boolean; envio_automatico_receber: boolean; envio_automatico_pagar: boolean };
type Departamento = { app: string; codigo_omie: string; descricao: string | null; inativo: string | null };
type ContaCorrente = { app: string; codigo_omie: string; descricao: string | null; inativo: string | null; bloqueado: string | null };

/**
 * O de-para com o Omie num lugar só (issue 25): o departamento de cada unidade e o que ainda falta ligar. A categoria
 * do Omie fica em Categorias, o CNPJ ou CPF do médico em Profissionais e o cadastro do fornecedor em Fornecedores.
 */
async function Conteudo() {
  const sessao = await exigirAcesso("revisar_cadastros");
  const db = criarClienteAdmin();
  const [apps, departamentos, ligados, itensSemCategoria, medicosSemPj, contasCorrentes, ccLigadas] = await Promise.all([
    db.from("omie_apps").select("codigo, nome, unidades, data_de_corte, envio_ligado, envio_automatico_receber, envio_automatico_pagar").order("codigo", { ascending: false }).then(({ data, error }) => {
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
    // Uma pendência aberta por item com conta e sem categoria no app (`conferir_de_para_do_omie`, app com data de corte).
    lerTudo<{ id: number; empresa: string; natureza: string | null }>(
      (de, ate) =>
        db.from("pendencias").select("id, empresa, natureza:detalhes->>natureza").eq("tipo", "item_sem_categoria_do_omie").eq("estado", "aberta").order("id").range(de, ate),
      "itens sem categoria do Omie",
    ),
    db.from("profissionais").select("id", { count: "exact", head: true }).eq("eh_medico", true).is("cnpj", null).is("cpf", null).then(({ count, error }) => {
      if (error) throw new Error(`contar médicos sem CNPJ ou CPF: ${error.message}`);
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
    db.from("conta_corrente_omie_da_unidade").select("unidade, natureza, codigo_omie").then(({ data, error }) => {
      if (error) throw new Error(`ler contas correntes das unidades: ${error.message}`);
      return new Map(((data ?? []) as { unidade: string; natureza: string; codigo_omie: string }[]).map((d) => [`${d.unidade}:${d.natureza}`, d.codigo_omie]));
    }),
  ]);
  const ehAdmin = temPermissao(sessao.perfis, "preparar_omie");

  const faltam = [
    ...apps
      .flatMap((a) =>
        (["pagar", "receber"] as const).map((natureza) => ({
          app: a,
          natureza,
          quantas: itensSemCategoria.filter((i) => i.empresa === a.codigo && (i.natureza === "receber" ? "receber" : "pagar") === natureza).length,
        })),
      )
      .filter((f) => f.quantas > 0)
      .map((f) => ({
        quantas: f.quantas,
        titulo: `${f.quantas === 1 ? "item do plano" : "itens do plano"} a ${f.natureza} sem categoria do Omie, em ${f.app.nome}`,
        porque: "As contas desses itens não podem ser enviadas ao Omie.",
        acao: "Ligar ao Omie",
        href: `/cadastros/categorias?natureza=${f.natureza}&mostrar=sem-omie`,
      })),
    ...(medicosSemPj > 0
      ? [
          {
            quantas: medicosSemPj,
            titulo: medicosSemPj === 1 ? "médico sem CNPJ ou CPF" : "médicos sem CNPJ ou CPF",
            porque: "O repasse deles não pode ser enviado ao Omie.",
            acao: "Completar",
            href: "/cadastros?tipo=profissional&filtro=sem-recebedor",
          },
        ]
      : []),
  ];

  return (
    <Tela largura="leitura">
      <CabecalhoDaTela titulo="Ligações e envio" descricao="Como as contas do Hub chegam ao Omie, em cada unidade" />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {apps.map((app) => {
          const departamentosDoApp = departamentos.filter((d) => d.app === app.codigo && d.inativo !== "S");
          const contasDoApp = contasCorrentes.filter((d) => d.app === app.codigo && d.inativo !== "S" && d.bloqueado !== "S");
          return (
            <Card key={app.codigo}>
              <CardHeader>
                <CardTitle role="heading" aria-level={2} className="text-lg">
                  {app.nome}
                </CardTitle>
                {!ehAdmin && <CardDescription>Só o administrador liga e desliga o envio e muda o mês.</CardDescription>}
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <ChaveDoEnvio app={app.codigo} nome={app.nome} ligado={app.envio_ligado} automatico={app.envio_automatico_receber || app.envio_automatico_pagar} podeMudar={ehAdmin} />
                {(["receber", "pagar"] as const).map((natureza) => (
                  <LigarEnvioAutomatico
                    key={natureza}
                    app={app.codigo}
                    nome={app.nome}
                    natureza={natureza}
                    ligado={natureza === "pagar" ? app.envio_automatico_pagar : app.envio_automatico_receber}
                    envioLigado={app.envio_ligado}
                    podeMudar={ehAdmin}
                  />
                ))}
                {app.unidades.map((unidade) => {
                  // Um app com mais de uma unidade repete os campos: aí o rótulo diz de qual é.
                  const de = app.unidades.length > 1 ? ` de ${unidade === "stella" || unidade === "sabin" ? ROTULO_DA_ABA[unidade] : unidade}` : "";
                  return (
                    <Fragment key={unidade}>
                      <EscolhaDoOmie
                        acao={definirContaCorrenteDaUnidade}
                        unidade={unidade}
                        natureza="receber"
                        rotulo={`Conta de recebimento${de}`}
                        ajuda="As contas a receber entram no Omie nesta conta."
                        {...escolha(contasDoApp, ccLigadas.get(`${unidade}:receber`) ?? null, "conta corrente", "conta a receber")}
                      />
                      <EscolhaDoOmie
                        acao={definirContaCorrenteDaUnidade}
                        unidade={unidade}
                        natureza="pagar"
                        rotulo={`Conta de pagamento${de}`}
                        ajuda="As contas a pagar e os repasses entram no Omie nesta conta. Para pagar pelo Omie com token, escolha a Omie.CASH."
                        {...escolha(contasDoApp, ccLigadas.get(`${unidade}:pagar`) ?? null, "conta corrente", "conta a pagar")}
                      />
                      <EscolhaDoOmie
                        acao={definirDepartamentoDaUnidade}
                        unidade={unidade}
                        rotulo={`Departamento${de}`}
                        ajuda="Todas as contas da unidade vão neste departamento do Omie."
                        {...escolha(departamentosDoApp, ligados.get(unidade) ?? null, "departamento")}
                      />
                    </Fragment>
                  );
                })}
                <div className="flex items-start justify-between gap-4 text-sm">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">
                      {app.data_de_corte ? `Começo no Omie: ${rotuloDoMes(app.data_de_corte.slice(0, 7))}` : "Começo no Omie ainda não escolhido"}
                    </span>
                    <span className="text-muted-foreground">
                      {app.data_de_corte ? "Desse mês em diante, a conta já paga no ProDoctor também vai ao Omie. Antes dele, só a que está em aberto." : "Só a conta em aberto vai ao Omie."}
                    </span>
                  </div>
                  {ehAdmin && <MudarCorte app={app.codigo} nome={app.nome} mes={app.data_de_corte?.slice(0, 7) ?? null} />}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <section aria-labelledby="titulo-falta" className="flex flex-col gap-3">
        <div>
          <h2 id="titulo-falta" className="font-heading text-lg font-medium">
            {faltam.length === 0 ? "Nada falta para enviar" : "O que ainda impede o envio"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {apps.some((a) => a.data_de_corte === null)
              ? "O Hub só procura os itens sem categoria depois de escolhido o mês de começo no Omie."
              : faltam.length === 0
                ? "Todo item tem categoria do Omie e todo médico tem CNPJ ou CPF."
                : "Resolva para que nenhuma conta fique para trás."}
          </p>
        </div>
        {faltam.length > 0 && (
          <ItemGroup className="gap-2">
            {faltam.map((f) => (
              <LinhaDeTarefa key={f.titulo} {...f} />
            ))}
          </ItemGroup>
        )}
      </section>
    </Tela>
  );
}

/** As opções de um campo, a atual (se ainda existe no Omie) e o que está errado com ela. */
function escolha(registros: (Departamento | ContaCorrente)[], atual: string | null, oQue: string, quais = "conta") {
  const existe = atual !== null && registros.some((r) => r.codigo_omie === atual);
  return {
    opcoes: registros.map((r) => ({ codigo: r.codigo_omie, nome: r.descricao ?? r.codigo_omie })),
    atual: existe ? atual : null,
    erro:
      registros.length === 0
        ? `O Omie deste app ainda não tem ${oQue}. Crie no Omie; o Hub busca todo dia.`
        : atual === null
          ? `Escolha uma opção: sem ela, nenhuma ${quais} da unidade pode ir ao Omie.`
          : !existe
            ? "A opção que estava aqui não existe mais no Omie. Escolha outra."
            : null,
  };
}

export default function OmieNosCadastros() {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-5xl" />}>
      <Conteudo />
    </Suspense>
  );
}
