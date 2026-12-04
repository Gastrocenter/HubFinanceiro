import { Suspense } from "react";
import { Truck } from "lucide-react";
import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { ROTULO_DA_ABA, hojeEmSaoPaulo } from "@/dominio/selecao";
import { somarValores } from "@/dominio/valor";
import { exigirAcesso } from "@/lib/sessao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { linhasDoCadastro, type LinhaDeCadastro } from "@/omie/planilhas";
import { contemBusca, lerBusca } from "@/cadastros/busca";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Pilulas } from "@/components/pilulas";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vazio } from "@/components/vazio";
import { AbasDeCadastros } from "../abas-de-cadastros";
import { periodoDasPlanilhas } from "../preparar-omie/dados";
import { CadastroNoOmie, ProvedorDoOmie, type ClienteDoOmie } from "./cadastro-no-omie";

const nomeDaUnidade = (u: string) => (u === "stella" || u === "sabin" ? ROTULO_DA_ABA[u] : "Sem unidade");

type Lado = "fornecedores" | "clientes";
type Filtros = { q?: string; lado?: string };

/**
 * Fornecedores e convênios das contas (issues 39 e 25): os nomes como o ProDoctor manda, com o realizado nos 12 meses
 * e o que está em aberto. É a mesma leitura e o mesmo filtro das planilhas do Preparar Omie, sem paciente. Criar ou
 * editar continua no ProDoctor; aqui só se liga o nome a um cadastro que já existe no Omie, por app.
 */
async function Conteudo({ busca }: { busca: Promise<Filtros> }) {
  const sessao = await exigirAcesso("revisar_cadastros");
  const filtros = await busca;
  const q = lerBusca(filtros);
  const lado: Lado = filtros.lado === "clientes" ? "clientes" : "fornecedores";
  const hoje = hojeEmSaoPaulo();
  const { de, ate } = periodoDasPlanilhas(hoje);
  const db = criarClienteAdmin();
  const [cadastros, apps, clientes, ligacoes] = await Promise.all([
    lerTudo<LinhaDeCadastro>((inicio, fim) => db.rpc("planilha_omie_cadastros", { p_de: de, p_ate: ate }).range(inicio, fim), "fornecedores"),
    db.from("omie_apps").select("codigo, nome, unidades").order("codigo").then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string; unidades: string[] }[];
    }),
    lerTudo<{ app: string; codigo_omie: string; descricao: string | null; documento: string | null }>(
      (inicio, fim) =>
        db
          .from("omie_registros")
          .select("app, codigo_omie, descricao, documento:dados->>cnpj_cpf")
          .eq("tipo", "cliente")
          .eq("excluido", false)
          .order("descricao")
          .range(inicio, fim),
      "cadastros do Omie",
    ),
    lerTudo<{ app: string; tipo: string; nome: string; codigo_omie: string }>(
      (inicio, fim) => db.from("cadastro_omie_ligado").select("app, tipo, nome, codigo_omie").order("nome").range(inicio, fim),
      "cadastros ligados ao Omie",
    ),
  ]);
  const todas = linhasDoCadastro(cadastros, lado);
  const linhas = todas.filter((l) => contemBusca(l.nome, q));

  const appDaUnidade = new Map(apps.flatMap((a) => a.unidades.map((u) => [u, a.codigo] as const)));
  const ligado = new Map(ligacoes.map((l) => [`${l.app}|${l.tipo}|${l.nome}`, l.codigo_omie]));
  const porApp: Record<string, ClienteDoOmie[]> = {};
  for (const c of clientes) (porApp[c.app] ??= []).push({ codigo: c.codigo_omie, nome: c.descricao ?? c.codigo_omie, documento: c.documento });
  const ligacoesDe = (l: LinhaDeCadastro) =>
    [...new Set(l.unidades.map((u) => appDaUnidade.get(u)).filter((a): a is string => a !== undefined))]
      .sort()
      .map((app) => ({ app, codigo: ligado.get(`${app}|${l.tipo}|${l.nome}`) ?? null }));
  const realizado = (l: LinhaDeCadastro) => (lado === "fornecedores" ? l.pago_no_periodo : l.recebido_no_periodo);
  const href = (proximo: Lado) => `/cadastros/fornecedores?${new URLSearchParams({ lado: proximo, ...(q ? { q } : {}) })}`;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Cadastros</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {lado === "fornecedores" ? "Fornecedores e prestadores" : "Convênios"} das contas do ProDoctor, de {formatarData(de)} a{" "}
          {formatarData(ate)}. Criar e editar continua no ProDoctor. A coluna Omie diz em que cadastro do Omie as contas vão,
          em cada app.
        </p>
      </header>
      <AbasDeCadastros
        atual="fornecedores"
        busca={q}
        acaoDaBusca="/cadastros/fornecedores"
        manter={{ lado }}
        prepararOmie={temPermissao(sessao.perfis, "preparar_omie")}
      />
      <Pilulas
        rotulo="Lado do cadastro"
        opcoes={[
          { href: href("fornecedores"), rotulo: "Fornecedores", ativa: lado === "fornecedores" },
          { href: href("clientes"), rotulo: "Convênios", ativa: lado === "clientes" },
        ]}
      />
      <p className="text-sm text-muted-foreground">
        {q ? `${linhas.length} de ${todas.length} com "${q}" no nome` : `${todas.length} ${lado === "fornecedores" ? "fornecedores" : "convênios"}`}
        {clientes.length === 0 && ". O Omie ainda não tem cadastros: todos serão criados no envio."}
      </p>
      {linhas.length === 0 ? (
        <Vazio
          icone={Truck}
          titulo={lado === "fornecedores" ? "Nenhum fornecedor" : "Nenhum convênio"}
          descricao={q ? "Nenhum nome tem esse trecho." : "Nenhuma conta nos 12 meses."}
        />
      ) : (
        <ProvedorDoOmie clientes={porApp} nomeDoApp={Object.fromEntries(apps.map((a) => [a.codigo, a.nome]))}>
          <div className="overflow-x-auto rounded-[20px] bg-card px-1">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Unidades</TableHead>
                  <TableHead className="text-right">Contas</TableHead>
                  <TableHead className="text-right">{lado === "fornecedores" ? "Pago" : "Recebido"} em 12 meses</TableHead>
                  <TableHead className="text-right">Em aberto</TableHead>
                  <TableHead>Omie</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.map((l) => (
                  <TableRow key={`${l.tipo}-${l.nome}`}>
                    <TableCell className="font-medium">{l.nome}</TableCell>
                    <TableCell className="text-muted-foreground">{l.tipo}</TableCell>
                    <TableCell className="text-muted-foreground">{l.unidades.map(nomeDaUnidade).sort().join(", ")}</TableCell>
                    <TableCell className="text-right tabular-nums">{l.contas_no_periodo + l.contas_em_aberto}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(realizado(l))}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarReais(l.valor_em_aberto)}</TableCell>
                    <TableCell>
                      <CadastroNoOmie tipo={l.tipo} nome={l.nome} ligacoes={ligacoesDe(l)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={3}>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{linhas.reduce((s, l) => s + l.contas_no_periodo + l.contas_em_aberto, 0)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(somarValores(linhas.map(realizado)))}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(somarValores(linhas.map((l) => l.valor_em_aberto)))}</TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </ProvedorDoOmie>
      )}
    </div>
  );
}

export default function Fornecedores({ searchParams }: { searchParams: Promise<Filtros> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-5xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
