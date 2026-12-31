import { Suspense } from "react";
import { ArrowLeftRight, CircleCheck, Landmark, Link2 } from "lucide-react";
import { contasDoMesmoValor, sugerirPares, type LinhaDoExtrato } from "@/conciliacao/sugerir-par";
import { resumirConciliacao } from "@/conciliacao/resumo";
import { formatarData, formatarDataHora } from "@/dominio/formatar-data";
import { formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { temPermissao } from "@/dominio/permissoes";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, primeiro, ROTULO_DA_ABA, type Busca } from "@/dominio/selecao";
import { lerNomesDosUsuarios } from "@/admin/ler-usuarios";
import { AbasDaTela } from "@/components/abas-da-tela";
import { BlocoDoMes } from "@/components/bloco-do-mes";
import { ControleDePeriodo } from "@/components/controle-de-periodo";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { FiltroNoEndereco } from "@/components/filtro-no-endereco";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Vazio } from "@/components/vazio";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { rotuloDoApp } from "@/omie/aprovacao";
import { ImportarExtrato, UltimaImportacao } from "./importar";
import { lerCandidatas, lerContasConciliadas, lerContasCorrentes, lerLinhasDoExtrato, lerSaldoDoExtrato, lerUltimaImportacao, type Candidata, type ContaCorrente } from "./dados";
import { AceitarSugestoes, ListaDePendentes, TabelaDeResolvidas, type ContaNaTela, type LinhaPendente, type LinhaResolvida } from "./linhas";

const ABAS = [
  { valor: "pendentes", rotulo: "Pendentes" },
  { valor: "conciliadas", rotulo: "Conciliadas" },
  { valor: "ignoradas", rotulo: "Ignoradas" },
] as const;
type AbaDaConciliacao = (typeof ABAS)[number]["valor"];

/** Dias a mais em cada ponta do mês para achar a conta de um pagamento que caiu perto da virada. */
const FOLGA = 5;

const somarDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** "2026-11" → "2026-11-30": o dia 0 do mês seguinte é o último deste. */
const ultimoDia = (mes: string) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);

function contaNaTela(c: Candidata): ContaNaTela {
  return {
    id: c.id,
    nome: c.nome,
    numero: c.numero,
    descricao: c.descricao,
    dataTexto: formatarData(c.data),
    valorTexto: formatarReais(c.valor.replace("-", "")),
    situacao: c.efetivada ? (c.natureza === "pagar" ? "Paga" : "Recebida") : "Vence",
  };
}

function link(atual: URLSearchParams, mudanca: Record<string, string>) {
  const q = new URLSearchParams(atual);
  for (const [k, v] of Object.entries(mudanca)) q.set(k, v);
  return `/conciliacao?${q}`;
}

async function Conteudo({ busca }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_contas");
  const podeConciliar = temPermissao(sessao.perfis, "conciliar");
  const hoje = hojeEmSaoPaulo();
  const endereco = await busca;
  const { mes, aba } = lerSelecao(endereco, hoje);
  const atual = new URLSearchParams();
  for (const k of ["mes", "aba", "conta", "ver"]) {
    const v = primeiro(endereco, k);
    if (v) atual.set(k, v);
  }
  const db = criarClienteAdmin();
  // Na aba de uma unidade, só os bancos dela; em Todas, os das duas, com a unidade no nome.
  const contas = (await lerContasCorrentes(db)).filter((c) => aba === "todas" || c.unidades.includes(aba));
  const pedida = primeiro(endereco, "conta");
  const conta = contas.find((c) => c.chave === pedida) ?? contas[0];
  const ver = (ABAS.find((a) => a.valor === primeiro(endereco, "ver"))?.valor ?? "pendentes") as AbaDaConciliacao;

  return (
    <Tela>
      <CabecalhoDaTela titulo="Conciliação bancária" descricao="Confira cada linha do extrato do banco com a conta do Hub.">
        {conta && (
          <FiltroNoEndereco
            rotulo="Conta corrente"
            atual={conta.chave}
            opcoes={contas.map((c) => ({
              valor: c.chave,
              rotulo: aba === "todas" ? `${c.descricao} · ${rotuloDoApp(c.app)}` : c.descricao,
              href: link(atual, { conta: c.chave, ver: "pendentes" }),
            }))}
          />
        )}
        <ControleDePeriodo hoje={hoje} />
        {conta && !conta.omieCash && podeConciliar && <ImportarExtrato key={conta.chave} conta={conta.chave} nomeDaConta={conta.descricao} />}
      </CabecalhoDaTela>

      {conta ? (
        <Suspense key={`${conta.chave}-${mes}-${ver}`} fallback={<EsqueletoDeTela indicadores={3} tabelas={1} soConteudo />}>
          <DaConta conta={conta} mes={mes} ver={ver} atual={atual} podeConciliar={podeConciliar} />
        </Suspense>
      ) : (
        <Vazio
          icone={Landmark}
          titulo={aba === "todas" ? "Nenhuma conta corrente do Omie" : `Nenhuma conta corrente do Omie em ${ROTULO_DA_ABA[aba]}`}
          descricao="As contas correntes chegam com a leitura do Omie. Confira a sincronização em Conferência."
        />
      )}
    </Tela>
  );
}

async function DaConta({
  conta,
  mes,
  ver,
  atual,
  podeConciliar,
}: {
  conta: ContaCorrente;
  mes: string;
  ver: AbaDaConciliacao;
  atual: URLSearchParams;
  podeConciliar: boolean;
}) {
  const db = criarClienteAdmin();
  const de = `${mes}-01`;
  const ate = ultimoDia(mes);
  const [linhas, saldo, importacao, nomes] = await Promise.all([
    lerLinhasDoExtrato(db, conta.app, conta.codigo, de, ate),
    lerSaldoDoExtrato(db, conta.app, conta.codigo),
    lerUltimaImportacao(db, conta.app, conta.codigo),
    lerNomesDosUsuarios(),
  ]);
  const origem = importacao && (
    <UltimaImportacao
      leitura={importacao.id}
      texto={`Último arquivo: ${formatarData(importacao.de)} a ${formatarData(importacao.ate)}, importado por ${(importacao.por && nomes.get(importacao.por)) ?? "alguém"} em ${formatarDataHora(importacao.em)}.`}
      podeDesfazer={podeConciliar}
    />
  );

  // Sem extrato não há o que somar: os números zerados diriam que está tudo conciliado.
  if (linhas.length === 0) {
    return saldo ? (
      <>
        <Vazio icone={Landmark} titulo={`Sem movimentos em ${rotuloDoMes(mes)}`} descricao={`O último extrato desta conta vai até ${formatarData(saldo.ate)}.`} />
        {origem}
      </>
    ) : (
      <Vazio
        icone={Landmark}
        titulo="Nenhum extrato desta conta ainda"
        descricao={
          conta.omieCash
            ? "O extrato da Omie.CASH vem direto do Omie, e essa leitura ainda não foi ligada."
            : podeConciliar
              ? "Baixe o extrato no site do banco, em OFX ou CSV, e use “Importar extrato”. Cada linha aparece aqui com a conta do Hub que combina com ela."
              : "Quem concilia precisa importar o arquivo do banco. Aí cada linha aparece aqui, com a conta do Hub que combina com ela."
        }
      />
    );
  }

  const r = resumirConciliacao(linhas);
  const pendentes = linhas.filter((l) => l.estado === "pendente");
  const resolvidas = linhas.filter((l) => l.estado === (ver === "ignoradas" ? "ignorada" : "conciliada"));

  const contagem: Record<AbaDaConciliacao, number> = { pendentes: r.pendentes, conciliadas: r.conciliadas, ignoradas: r.ignoradas };
  const base = (l: (typeof linhas)[number]) => ({
    id: l.id,
    dataTexto: formatarData(l.data),
    historico: l.historico,
    documento: l.documento,
    valorTexto: formatarReais(l.valor.replace("-", "")),
    entrada: !l.valor.startsWith("-"),
  });

  let lista: React.ReactNode;
  let aceitar: { linha: string; conta: string }[] = [];
  if (ver === "pendentes") {
    const candidatas = await lerCandidatas(db, conta.app, conta.codigo, somarDias(de, -FOLGA), somarDias(ate, FOLGA));
    const porId = new Map(candidatas.map((c) => [c.id, c]));
    const extrato: LinhaDoExtrato[] = pendentes.map((l) => ({ id: l.id, data: l.data, valor: l.valor, historico: l.historico }));
    const sugestoes = sugerirPares(extrato, candidatas, { janelaDeDias: FOLGA });
    const itens: LinhaPendente[] = pendentes.map((l, i) => {
      const s = sugestoes.get(l.id);
      const c = s ? porId.get(s.contaId) : undefined;
      const dias = s?.diasDeDiferenca ?? 0;
      return {
        ...base(l),
        sugestao:
          s && c
            ? {
                ...contaNaTela(c),
                confianca: s.confianca,
                motivo: [s.nomeBate ? "nome no histórico do banco" : "mesmo valor", dias === 0 ? "mesma data" : dias === 1 ? "1 dia de diferença" : `${dias} dias de diferença`].join(", "),
              }
            : null,
        alternativas: contasDoMesmoValor(extrato[i], candidatas).map(contaNaTela),
      };
    });
    aceitar = [...sugestoes.values()].filter((s) => s.confianca === "alta").map((s) => ({ linha: s.linhaId, conta: s.contaId }));
    lista =
      itens.length === 0 ? (
        <Vazio icone={CircleCheck} titulo="Nada pendente" descricao={`Todas as linhas de ${rotuloDoMes(mes)} desta conta já foram resolvidas.`} />
      ) : (
        <ListaDePendentes linhas={itens} podeConciliar={podeConciliar} />
      );
  } else {
    const pares = await lerContasConciliadas(db, resolvidas.map((l) => l.contaId).filter((x): x is string => x !== null));
    const itens: LinhaResolvida[] = resolvidas.map((l) => {
      const p = l.contaId ? pares.get(l.contaId) : undefined;
      return {
        ...base(l),
        par: p ? { id: l.contaId!, nome: p.nome, numero: p.numero, descricao: p.descricao, dataTexto: "", valorTexto: base(l).valorTexto, situacao: "" } : null,
        motivo: l.motivo,
        quem: (l.por && nomes.get(l.por)) ?? "alguém",
        quando: l.em ? formatarDataHora(l.em) : "—",
        noOmie: l.noOmie,
        deArquivo: l.deArquivo,
      };
    });
    lista = <TabelaDeResolvidas linhas={itens} ignoradas={ver === "ignoradas"} podeConciliar={podeConciliar} />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <BlocoDoMes fundo="amarelo" titulo="Falta conciliar" Icone={ArrowLeftRight} valor={formatarCentavos(r.pendenteCentavos)}>
          {r.pendentes === 0 ? "Nada pendente" : `${r.pendentes} ${r.pendentes === 1 ? "linha pendente" : "linhas pendentes"}`}
        </BlocoDoMes>
        <BlocoDoMes fundo="oliva" titulo="Conciliado" Icone={Link2} valor={formatarCentavos(r.conciliadoCentavos)}>
          {r.conciliadas} de {r.linhas} linhas{contagem.ignoradas > 0 && ` · ${contagem.ignoradas} ${contagem.ignoradas === 1 ? "ignorada" : "ignoradas"}`}
        </BlocoDoMes>
        <BlocoDoMes fundo="escuro" titulo="Saldo no extrato" Icone={Landmark} valor={saldo?.saldoAtual != null ? formatarReais(saldo.saldoAtual) : "—"}>
          {saldo ? `Até ${formatarData(saldo.ate)}, conforme ${saldo.deArquivo ? "o arquivo do banco" : "o Omie"}` : "O extrato não trouxe o saldo"}
        </BlocoDoMes>
      </div>
      {origem}

      <AbasDaTela
        rotulo="Situação das linhas"
        atual={ver}
        abas={ABAS.map((a) => ({ valor: a.valor, rotulo: `${a.rotulo} · ${contagem[a.valor]}`, href: link(atual, { conta: conta.chave, ver: a.valor }) }))}
      >
        <div className="flex flex-col gap-3">
          {podeConciliar && aceitar.length > 0 && <AceitarSugestoes pares={aceitar} />}
          {lista}
        </div>
      </AbasDaTela>
    </>
  );
}

export default function Conciliacao({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<EsqueletoDeTela indicadores={3} tabelas={1} largura="max-w-7xl" />}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}
