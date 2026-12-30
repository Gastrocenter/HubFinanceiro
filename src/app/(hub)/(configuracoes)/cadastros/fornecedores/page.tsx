import { createHash } from "node:crypto";
import { Suspense } from "react";
import { TriangleAlert, Truck } from "lucide-react";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ROTULO_DA_ABA, hojeEmSaoPaulo } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { linhasDoCadastro, type LinhaDeCadastro } from "@/omie/planilhas";
import { AbasDaTela } from "@/components/abas-da-tela";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Vazio } from "@/components/vazio";
import { periodoDasPlanilhas } from "../preparar-omie/dados";
import { TabelaDeFornecedores, type ClienteDoOmie, type LinhaDeFornecedor } from "./tabela-de-fornecedores";

const nomeDaUnidade = (u: string) => (u === "stella" || u === "sabin" ? ROTULO_DA_ABA[u] : "Sem unidade");

type Lado = "fornecedores" | "clientes";
type Filtros = { lado?: string; omie?: string };

/** O código que o envio dá ao cadastro que o Hub cria no Omie, igual ao de `titulos_do_omie`. */
const integracaoDoHub = (tipo: string, nome: string) => `HUB-${createHash("md5").update(`${tipo}|${nome}`).digest("hex").slice(0, 24).toUpperCase()}`;

const FILTROS: { valor: string; rotulo: string; passa: (l: LinhaDeFornecedor) => boolean }[] = [
  { valor: "todos", rotulo: "Todos", passa: () => true },
  { valor: "ligados", rotulo: "Já ligados ao Omie", passa: (l) => l.ligacoes.length > 0 && l.ligacoes.every((x) => x.codigo !== null && !x.sumiu) },
  { valor: "sem-ligacao", rotulo: "Sem ligação em algum app", passa: (l) => l.ligacoes.some((x) => x.codigo === null) },
  { valor: "sumiu", rotulo: "Cadastro excluído no Omie", passa: (l) => l.ligacoes.some((x) => x.sumiu) },
  { valor: "sem-pagamento", rotulo: "Sem Pix ou conta no Omie", passa: (l) => l.ligacoes.some((x) => x.semPagamento) },
];

/**
 * Fornecedores e convênios das contas (issues 39 e 25): os nomes como o ProDoctor manda, com o realizado nos 12 meses
 * e o que está em aberto. É a mesma leitura e o mesmo filtro das planilhas do Preparar Omie, sem paciente. Criar ou
 * editar continua no ProDoctor; aqui só se liga o nome a um cadastro que já existe no Omie, por app.
 */
async function Conteudo({ busca }: { busca: Promise<Filtros> }) {
  await exigirAcesso("revisar_cadastros");
  const pedido = await busca;
  const lado: Lado = pedido.lado === "clientes" ? "clientes" : "fornecedores";
  const { de, ate, mes } = periodoDasPlanilhas(hojeEmSaoPaulo());
  const db = criarClienteAdmin();
  const [cadastros, apps, clientes, ligacoes] = await Promise.all([
    lerTudo<LinhaDeCadastro>((inicio, fim) => db.rpc("planilha_omie_cadastros", { p_de: de, p_ate: ate }).range(inicio, fim), "fornecedores"),
    db.from("omie_apps").select("codigo, nome, unidades").order("codigo", { ascending: false }).then(({ data, error }) => {
      if (error) throw new Error(`ler apps do Omie: ${error.message}`);
      return (data ?? []) as { codigo: string; nome: string; unidades: string[] }[];
    }),
    lerTudo<{ app: string; codigo_omie: string; descricao: string | null; documento: string | null; codigo_integracao: string | null; pix: string | null; conta: string | null }>(
      (inicio, fim) =>
        db
          .from("omie_registros")
          .select("app, codigo_omie, descricao, codigo_integracao, documento:dados->>cnpj_cpf, pix:dados->dadosBancarios->>cChavePix, conta:dados->dadosBancarios->>conta_corrente")
          .eq("tipo", "cliente")
          .eq("excluido", false)
          .order("descricao")
          .order("app")
          .order("codigo_omie")
          .range(inicio, fim),
      "cadastros do Omie",
    ),
    lerTudo<{ app: string; tipo: string; nome: string; codigo_omie: string }>(
      (inicio, fim) => db.from("cadastro_omie_ligado").select("app, tipo, nome, codigo_omie").order("nome").order("app").order("tipo").range(inicio, fim),
      "cadastros ligados ao Omie",
    ),
  ]);

  const porApp: Record<string, ClienteDoOmie[]> = {};
  for (const c of clientes) (porApp[c.app] ??= []).push({ codigo: c.codigo_omie, nome: c.descricao ?? c.codigo_omie, documento: c.documento });
  const nomeNoOmie = new Map(clientes.map((c) => [`${c.app}|${c.codigo_omie}`, c.descricao ?? c.codigo_omie]));
  // Só o sim ou não sai daqui: o Pix e a conta não vão para o navegador.
  const comPagamento = new Set(clientes.filter((c) => c.pix?.trim() || c.conta?.trim()).flatMap((c) => [`${c.app}|${c.codigo_omie}`, `${c.app}|${c.codigo_integracao}`]));
  const ligado = new Map(ligacoes.map((l) => [`${l.app}|${l.tipo}|${l.nome}`, l.codigo_omie]));

  const todas: LinhaDeFornecedor[] = linhasDoCadastro(cadastros, lado).map((l) => ({
    tipo: l.tipo,
    nome: l.nome,
    unidades: l.unidades.map(nomeDaUnidade).sort().join(", "),
    contas: l.contas_no_periodo + l.contas_em_aberto,
    realizado: lado === "fornecedores" ? l.pago_no_periodo : l.recebido_no_periodo,
    emAberto: l.valor_em_aberto,
    ligacoes: apps
      .filter((a) => l.unidades.some((u) => a.unidades.includes(u)))
      .map((a) => {
        const codigo = ligado.get(`${a.codigo}|${l.tipo}|${l.nome}`) ?? null;
        const nome = codigo === null ? null : (nomeNoOmie.get(`${a.codigo}|${codigo}`) ?? null);
        return { app: a.codigo, nomeDoApp: a.nome, codigo, nome, sumiu: codigo !== null && nome === null, semPagamento: lado === "fornecedores" && !comPagamento.has(`${a.codigo}|${codigo ?? integracaoDoHub(l.tipo, l.nome)}`) };
      }),
  }));
  const filtros = lado === "fornecedores" ? FILTROS : FILTROS.filter((f) => f.valor !== "sem-pagamento");
  const filtro = filtros.find((f) => f.valor === pedido.omie) ?? FILTROS[0];
  const sumidos = todas.filter(FILTROS[3].passa).length;
  const href = (novo: string) => `/cadastros/fornecedores?${new URLSearchParams({ lado, omie: novo })}`;

  return (
    <Tela>
      <CabecalhoDaTela
        titulo="Fornecedores"
        descricao="De quem a clínica recebe e a quem paga, e o cadastro do Omie em que as contas de cada um entram. Criar e editar o nome continua no ProDoctor."
      />
      <AbasDaTela
        rotulo="Fornecedores ou convênios"
        atual={lado}
        abas={[
          { valor: "fornecedores", rotulo: "Fornecedores", href: "/cadastros/fornecedores?lado=fornecedores" },
          { valor: "clientes", rotulo: "Convênios", href: "/cadastros/fornecedores?lado=clientes" },
        ]}
      >
        <div className="flex flex-col gap-4">
          <p className="max-w-3xl text-sm text-muted-foreground">
            Quem ainda não está ligado é criado no Omie no primeiro envio. Se ele já existe lá, ligue antes, para não ficar com cadastro repetido. Valores
            de {rotuloDoMes(mes)} até hoje.
          </p>
          {sumidos > 0 && (
            <Alert variant="atencao">
              <TriangleAlert />
              <AlertTitle>{sumidos === 1 ? "1 cadastro ligado não existe mais no Omie" : `${sumidos} cadastros ligados não existem mais no Omie`}</AlertTitle>
              <AlertDescription>Escolha outro cadastro, ou deixe o Hub criar um novo no próximo envio.</AlertDescription>
            </Alert>
          )}
          {todas.length === 0 ? (
            <Vazio
              icone={Truck}
              titulo={lado === "fornecedores" ? "Nenhum fornecedor" : "Nenhum convênio"}
              descricao="Nenhuma conta nos últimos 12 meses. As contas chegam do ProDoctor na sincronização."
            />
          ) : (
            <TabelaDeFornecedores
              key={`${lado}-${filtro.valor}`}
              lado={lado}
              linhas={todas.filter(filtro.passa)}
              clientes={porApp}
              filtros={
                <FiltroNoEndereco
                  rotulo="Situação no Omie"
                  atual={filtro.valor}
                  opcoes={filtros.map((f) => ({ valor: f.valor, rotulo: `${f.rotulo} (${todas.filter(f.passa).length})`, href: href(f.valor) }))}
                />
              }
            />
          )}
        </div>
      </AbasDaTela>
    </Tela>
  );
}

export default function Fornecedores({ searchParams }: { searchParams: Promise<Filtros> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
