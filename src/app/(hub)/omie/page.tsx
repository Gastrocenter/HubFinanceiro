import Link from "next/link";
import { Suspense } from "react";
import { formatarData } from "@/dominio/formatar-data";
import { temPermissao } from "@/dominio/permissoes";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { diferencasDaOrigem, motivoParaNaoEnviar, nomeNaFila, type TituloDaFila } from "@/omie/envio";
import { lerFilaDoOmie } from "@/omie/repositorio-do-envio";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Pilulas } from "@/components/pilulas";
import { Status } from "@/components/status";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TabelaDaFila, type LinhaDaFila } from "./tabela-da-fila";

// O envio de um lote (até 100 títulos, 120 chamadas por minuto por app) roda na action desta página.
export const maxDuration = 300;

type Filtro = "prontas" | "bloqueadas" | "todas";
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: "prontas", rotulo: "Prontas" },
  { valor: "bloqueadas", rotulo: "Bloqueadas" },
  { valor: "todas", rotulo: "Todas" },
];

function paraLinha(t: TituloDaFila): LinhaDaFila {
  return {
    chave: t.chave,
    app: t.app,
    natureza: t.natureza,
    tipo: t.tipo,
    vencimento: t.vencimento,
    vencimentoTexto: formatarData(t.vencimento),
    numeros: (t.numeros ?? []).join(", ") || "—",
    cliente: nomeNaFila(t),
    item: t.item ?? "—",
    valor: t.valor,
    situacao: t.situacao as LinhaDaFila["situacao"],
    motivo: motivoParaNaoEnviar(t),
    erro: t.erro,
    diferencas: t.situacao === "mudou" ? diferencasDaOrigem(t.enviado, t.origem) : [],
  };
}

/**
 * A fila "A enviar ao Omie" (issue 26, ADR-0006): o que o ProDoctor tem e o Omie ainda não, o que deu erro e o que
 * mudou depois do envio. Nada vai sozinho: quem tem a permissão marca e envia, e clicar é a aprovação.
 */
async function Conteudo({ busca }: { busca: Promise<{ ver?: string }> }) {
  const sessao = await exigirAcesso("ver_contas");
  const { ver } = await busca;
  const filtro: Filtro = ver === "bloqueadas" || ver === "todas" ? ver : "prontas";
  const db = criarClienteAdmin();
  const [fila, apps] = await Promise.all([
    lerFilaDoOmie(db),
    db.from("omie_apps").select("codigo, nome, envio_ligado, data_de_corte").order("codigo").then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string; envio_ligado: boolean; data_de_corte: string | null }[];
    }),
  ]);
  const nomeDoApp = Object.fromEntries(apps.map((a) => [a.codigo, a.nome]));
  const todas = fila.map(paraLinha);
  const prontas = todas.filter((l) => l.motivo === null);
  const linhas = filtro === "prontas" ? prontas : filtro === "bloqueadas" ? todas.filter((l) => l.motivo !== null) : todas;
  const podeEnviar = temPermissao(sessao.perfis, "enviar_omie") && apps.some((a) => a.envio_ligado);
  const contar = (s: LinhaDaFila["situacao"]) => todas.filter((l) => l.situacao === s).length;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">A enviar ao Omie</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Contas do ProDoctor que ainda não estão no Omie: as em aberto e as que vencem a partir da data de corte do app. Taxas
          de cartão viram um título por dia e unidade. Receita de particular vai no cliente &quot;Paciente particular&quot;, sem
          nome nem CPF. O pagamento continua no Omie.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {apps.map((a) => (
          <Card key={a.codigo}>
            <CardHeader>
              <CardDescription>App {a.nome}</CardDescription>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                {a.envio_ligado ? <Status tom="sucesso">Envio ligado</Status> : <Status tom="neutro">Envio desligado</Status>}
              </CardTitle>
              <CardDescription>Data de corte: {a.data_de_corte ? formatarData(a.data_de_corte) : "ainda não definida (entram só as contas em aberto)"}</CardDescription>
            </CardHeader>
          </Card>
        ))}
        <Card>
          <CardHeader>
            <CardDescription>Prontas para enviar</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {prontas.length} <span className="text-sm font-normal text-muted-foreground">de {todas.length}</span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Com erro · mudaram no ProDoctor</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {contar("erro")} · {contar("mudou")}
            </CardTitle>
          </CardHeader>
        </Card>
      </section>

      {!apps.some((a) => a.envio_ligado) && (
        <p className="text-sm text-muted-foreground">
          O envio está desligado em todos os apps: a fila aparece, o botão não. Quem liga é o admin, em{" "}
          <Link href="/cadastros/omie" className="text-foreground underline underline-offset-4">
            Cadastros → Omie
          </Link>
          .
        </p>
      )}

      {prontas.length === 0 && todas.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Nenhum dos {todas.length} títulos está pronto para enviar: todos têm algo faltando no Omie, como a categoria, o
          cliente ou fornecedor, ou a conta corrente. Abra &quot;Bloqueadas&quot; para ver o motivo de cada um e resolva em{" "}
          <Link href="/cadastros/omie" className="text-foreground underline underline-offset-4">
            Cadastros → Omie
          </Link>
          . Os títulos aparecem aqui como prontos conforme isso for ligado.
        </p>
      )}

      <Pilulas
        rotulo="Quais títulos"
        opcoes={FILTROS.map((f) => ({ href: f.valor === "prontas" ? "/omie" : `/omie?ver=${f.valor}`, rotulo: f.rotulo, ativa: filtro === f.valor }))}
      />
      <p className="text-sm text-muted-foreground tabular-nums">
        {linhas.length} {linhas.length === 1 ? "título" : "títulos"}
        {filtro === "bloqueadas" && linhas.length > 0 && (
          <>
            {" "}· o que falta se resolve em{" "}
            <Link href="/cadastros/omie" className="text-foreground underline underline-offset-4">
              Cadastros → Omie
            </Link>
          </>
        )}
      </p>
      <TabelaDaFila linhas={linhas} nomeDoApp={nomeDoApp} podeEnviar={podeEnviar} />
    </div>
  );
}

export default function FilaDoOmie({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
