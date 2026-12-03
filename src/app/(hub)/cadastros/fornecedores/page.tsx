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
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vazio } from "@/components/vazio";
import { AbasDeCadastros } from "../abas-de-cadastros";
import { periodoDasPlanilhas } from "../preparar-omie/dados";

const nomeDaUnidade = (u: string) => (u === "stella" || u === "sabin" ? ROTULO_DA_ABA[u] : "Sem unidade");

/**
 * Fornecedores (issue 39), só leitura: os nomes de fornecedor e de prestador das contas, com o pago nos 12 meses e o
 * que está em aberto. É a mesma leitura e o mesmo filtro da planilha de fornecedores do Preparar Omie, sem paciente.
 * Criar ou editar continua no ProDoctor (e depois no Omie, issue 25).
 */
async function Conteudo({ busca }: { busca: Promise<{ q?: string }> }) {
  const sessao = await exigirAcesso("revisar_cadastros");
  const q = lerBusca(await busca);
  const hoje = hojeEmSaoPaulo();
  const { de, ate } = periodoDasPlanilhas(hoje);
  const db = criarClienteAdmin();
  const todas = linhasDoCadastro(
    await lerTudo<LinhaDeCadastro>((inicio, fim) => db.rpc("planilha_omie_cadastros", { p_de: de, p_ate: ate }).range(inicio, fim), "fornecedores"),
    "fornecedores",
  );
  const linhas = todas.filter((l) => contemBusca(l.nome, q));

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-4 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-2xl font-semibold sm:text-3xl">Cadastros</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Fornecedores e prestadores das contas do ProDoctor, de {formatarData(de)} a {formatarData(ate)}. Só leitura: criar
          e editar continua no ProDoctor.
        </p>
      </header>
      <AbasDeCadastros atual="fornecedores" busca={q} acaoDaBusca="/cadastros/fornecedores" prepararOmie={temPermissao(sessao.perfis, "preparar_omie")} />
      <p className="text-sm text-muted-foreground">
        {q ? `${linhas.length} de ${todas.length} com "${q}" no nome` : `${todas.length} fornecedores`}
      </p>
      {linhas.length === 0 ? (
        <Vazio icone={Truck} titulo="Nenhum fornecedor" descricao={q ? "Nenhum nome tem esse trecho." : "Nenhuma conta de fornecedor nos 12 meses."} />
      ) : (
        <div className="overflow-x-auto rounded-[20px] bg-card px-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Unidades</TableHead>
                <TableHead className="text-right">Contas</TableHead>
                <TableHead className="text-right">Pago em 12 meses</TableHead>
                <TableHead className="text-right">Em aberto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((l) => (
                <TableRow key={`${l.tipo}-${l.nome}`}>
                  <TableCell className="font-medium">{l.nome}</TableCell>
                  <TableCell className="text-muted-foreground">{l.tipo}</TableCell>
                  <TableCell className="text-muted-foreground">{l.unidades.map(nomeDaUnidade).sort().join(", ")}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.contas_no_periodo + l.contas_em_aberto}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.pago_no_periodo)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatarReais(l.valor_em_aberto)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={3}>Total</TableCell>
                <TableCell className="text-right tabular-nums">{linhas.reduce((s, l) => s + l.contas_no_periodo + l.contas_em_aberto, 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(somarValores(linhas.map((l) => l.pago_no_periodo)))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatarReais(somarValores(linhas.map((l) => l.valor_em_aberto)))}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}
    </div>
  );
}

export default function Fornecedores({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-5xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
