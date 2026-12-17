import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { documentoParaMostrar, normalizarDocumento } from "@/cadastros/documento";
import { formatarData } from "@/dominio/formatar-data";
import { arredondarParaCentavos, formatarCentavos, formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { hojeEmSaoPaulo, lerSelecao, primeiro, type Busca } from "@/dominio/selecao";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirAcesso } from "@/lib/sessao";
import { chaveDoProfissional } from "@/medicos/ranking";
import { montarExtrato, observacaoDaLinha, type LinhaDoExtrato } from "@/repasses/extrato";
import { rotuloDaUnidade, unidadesComDebito, type SaldoDoProfissional } from "@/repasses/saldo";
import {
  lerARepassar,
  lerDemonstrativo,
  lerProfissionaisDoCnpj,
  lerRecebedor,
  lerSaldosDoMes,
  type ARepassar,
  type Recebedor,
} from "../(hub)/repasses/dados";
import { Imprimir } from "./imprimir";

export const metadata: Metadata = { title: "Extrato de repasse" };

/**
 * O extrato do repasse para o médico (issue 49), fora do menu do Hub, para imprimir ou salvar em PDF. É o mesmo extrato
 * da tela de repasses, na aba Todas (com o débito de cada unidade), com o texto escrito para o médico: a parte
 * da clínica só aparece onde ele a devolve, e o CPF vai mascarado. `?profissional=` traz um médico; `?cnpj=` traz todos os
 * médicos que recebem pelo mesmo CNPJ (a EquipeDoc, issue 46), com o total do CNPJ. Sem paciente (ADR-0005).
 */
export default function Pagina({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl p-8 text-sm text-neutral-500">Montando o extrato…</main>}>
      <Conteudo busca={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ busca: buscaPromessa }: { busca: Promise<Busca> }) {
  const sessao = await exigirAcesso("ver_repasse");
  const busca = await buscaPromessa;
  const pdf = primeiro(busca, "pdf") === "1";
  const { mes } = lerSelecao(busca, hojeEmSaoPaulo());
  const id = Number.parseInt(primeiro(busca, "profissional") ?? "", 10);
  const cnpj = normalizarDocumento(primeiro(busca, "cnpj") ?? "");

  let medicos: { id: number; nome: string }[] = [];
  let recebedor: Recebedor | null = null;
  if (cnpj) {
    medicos = await lerProfissionaisDoCnpj(cnpj);
    recebedor = medicos[0] ? await lerRecebedor(medicos[0].id) : null;
  } else if (Number.isSafeInteger(id) && id > 0) {
    recebedor = await lerRecebedor(id);
    medicos = recebedor ? [{ id: recebedor.id, nome: recebedor.nome }] : [];
  }
  if (!mes || !recebedor || medicos.length === 0) {
    return (
      <main className="mx-auto max-w-3xl p-8 text-sm">
        <p>Extrato não encontrado: confira o mês e o profissional.</p>
        <Link href="/repasses" className="underline">Voltar aos repasses</Link>
      </main>
    );
  }

  // O PDF vai para fora do Hub: fica na auditoria, como ficava o CSV do demonstrativo.
  if (pdf) {
    await registrarAuditoria({
      usuarioId: sessao.usuarioId,
      acao: "extrato_em_pdf",
      entidade: cnpj ? "cnpj" : "profissional",
      entidadeId: cnpj ? cnpj : String(recebedor.id),
      detalhes: { mes, medicos: medicos.map((m) => m.id) },
    });
  }

  const [saldos, aRepassar, ...demonstrativos] = await Promise.all([
    lerSaldosDoMes(mes),
    lerARepassar("todas"),
    ...medicos.map((m) => lerDemonstrativo(mes, "todas", m.id, null)),
  ]);
  const blocos = medicos.map((m, i) => {
    const chave = chaveDoProfissional(m.id, m.nome);
    const extrato = montarExtrato(demonstrativos[i], mes);
    const saldo = saldos.get(chave) ?? null;
    return { ...m, extrato, saldo, semRepasse: aRepassar.find((a) => chaveDoProfissional(a.profissional_id, a.nome) === chave) };
  });
  const porCnpj = Boolean(cnpj);
  const totalAPagar = blocos.reduce((s, b) => s + (b.saldo ? b.saldo.aPagar : b.extrato.total > 0n ? b.extrato.total : 0n), 0n);

  return (
    <main className="mx-auto max-w-5xl bg-white p-8 text-sm text-black print:max-w-none print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-neutral-500">Gastrocenter · Extrato de repasse</p>
          <h1 className="mt-1 text-xl font-semibold">{rotuloDoMes(mes)}</h1>
          <p className="mt-2">
            {porCnpj ? "Recebe" : "Médico"}: <strong>{porCnpj ? recebedor.razao_social : recebedor.nome}</strong>
          </p>
          <p>
            {recebedor.documento
              ? `${recebedor.razao_social && !porCnpj ? `${recebedor.razao_social} · ` : ""}${recebedor.documento.length === 11 ? "CPF" : "CNPJ"} ${documentoParaMostrar(recebedor.documento)}`
              : "Sem CNPJ ou CPF no cadastro do Hub"}
          </p>
          {porCnpj && <p className="text-neutral-600">{medicos.length} médicos neste CNPJ</p>}
        </div>
        <div className="flex items-center gap-3">
          <Imprimir automatico={pdf} />
          <Link href={`/repasses?mes=${mes}`} className="text-sm underline print:hidden">Voltar</Link>
        </div>
      </header>

      {blocos.map((b) => (
        <ExtratoDoMedico key={b.id} titulo={porCnpj} {...b} />
      ))}

      {porCnpj && (
        <p className="mt-8 flex justify-between border-t pt-3 text-base font-semibold">
          <span>Total a pagar ao CNPJ</span>
          <span className="tabular-nums">{formatarCentavos(totalAPagar)}</span>
        </p>
      )}

      <footer className="mt-8 border-t pt-3 text-xs text-neutral-600">
        <p>
          Valores calculados pelo ProDoctor. Taxa administrativa é o que sobra do valor depois do imposto e da sua parte;
          negativa quando você recebe mais que isso. &quot;No acerto&quot; é o que entra no pagamento: nos convênios comuns, a
          sua parte; quando você recebeu direto do convênio (Unimed), é negativo e devolve a parte da clínica. O débito que
          passa do que você tem a receber fica para os meses seguintes. O líquido soma os lotes do ProDoctor, cada um
          arredondado uma vez, então pode diferir em centavos da soma dos convênios. Os pacientes não aparecem neste extrato.
        </p>
        <p className="mt-1">Emitido em {formatarData(hojeEmSaoPaulo())}.</p>
      </footer>
    </main>
  );
}

function Dinheiro({ centavos, forte }: { centavos: bigint; forte?: boolean }) {
  return (
    <td className={cn("px-2 py-1 text-right tabular-nums", centavos === 0n && "text-neutral-400", centavos < 0n && "text-red-700", forte && "font-semibold")}>
      {formatarCentavos(centavos)}
    </td>
  );
}

const reais = (v: string) => arredondarParaCentavos(v);

function ExtratoDoMedico({
  nome, titulo, extrato, saldo, semRepasse,
}: {
  nome: string;
  titulo: boolean;
  extrato: ReturnType<typeof montarExtrato>;
  saldo: SaldoDoProfissional | null;
  semRepasse: ARepassar | undefined;
}) {
  const procedimentos = extrato.convenios.reduce((s, g) => s + g.linhas.length, 0);
  return (
    <section className="mt-6 break-inside-avoid-page print:break-before-auto">
      {titulo && <h2 className="text-base font-semibold">{nome}</h2>}
      <p className="text-neutral-600">
        {procedimentos === 0
          ? "Nenhum procedimento repassado neste mês."
          : `${procedimentos} ${procedimentos === 1 ? "procedimento" : "procedimentos"} em ${extrato.convenios.length} ${extrato.convenios.length === 1 ? "convênio" : "convênios"}`}
        {extrato.antigos > 0 && ` · ${extrato.antigos} de atendimentos de meses anteriores`}
        {extrato.glosados > 0 && ` · ${extrato.glosados} com glosa`}
      </p>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="border-b text-left text-xs text-neutral-600">
            <th className="px-2 py-1 font-medium">Convênio</th>
            <th className="px-2 py-1 text-right font-medium">Proced.</th>
            <th className="px-2 py-1 text-right font-medium">Valor</th>
            <th className="px-2 py-1 text-right font-medium">Imposto</th>
            <th className="px-2 py-1 text-right font-medium">Taxa adm.</th>
            <th className="px-2 py-1 text-right font-medium">Sua parte</th>
            <th className="px-2 py-1 text-right font-medium">Devolve à clínica</th>
            <th className="px-2 py-1 text-right font-medium">No acerto</th>
          </tr>
        </thead>
        <tbody>
          {extrato.convenios.map((g) => (
            <tr key={g.convenio} className="border-b border-neutral-200">
              <td className="px-2 py-1">{g.convenio}</td>
              <td className="px-2 py-1 text-right tabular-nums">{g.linhas.length}</td>
              <Dinheiro centavos={g.valor} />
              <Dinheiro centavos={g.imposto} />
              <Dinheiro centavos={g.taxa} />
              <Dinheiro centavos={g.parteMedico} />
              <Dinheiro centavos={g.devolvido} />
              <Dinheiro centavos={g.noAcerto} forte />
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t">
            <td colSpan={7} className="px-2 py-1">Líquido do mês</td>
            <Dinheiro centavos={extrato.total} forte />
          </tr>
          {saldo && saldo.anterior !== 0n && (
            <>
              {saldo.origem.map((o) => (
                <tr key={`${o.mes}-${o.unidade}`} className="text-neutral-600">
                  <td colSpan={8} className="px-2 py-0.5 pl-6 text-xs">
                    {rotuloDoMes(o.mes)}, {rotuloDaUnidade(o.unidade)}: {formatarCentavos(o.doMes)} no mês, débito de {formatarCentavos(o.debitoDepois)} depois dele
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={7} className="px-2 py-1">Débito de meses anteriores</td>
                <Dinheiro centavos={saldo.anterior} />
              </tr>
            </>
          )}
          {saldo && (
            <tr>
              <td colSpan={7} className="px-2 py-1 font-semibold">Valor a pagar</td>
              <Dinheiro centavos={saldo.aPagar} forte />
            </tr>
          )}
          {saldo &&
            saldo.porUnidade.length > 1 &&
            saldo.porUnidade.map((u) => (
              <tr key={`un-${u.unidade}`} className="text-neutral-600">
                <td colSpan={7} className="px-2 py-0.5 pl-6 text-xs">
                  {rotuloDaUnidade(u.unidade)}
                </td>
                <Dinheiro centavos={u.aPagar} />
              </tr>
            ))}
          {saldo && saldo.paraOProximo !== 0n && (
            <tr>
              <td colSpan={7} className="px-2 py-1">Débito para o próximo mês ({unidadesComDebito(saldo)})</td>
              <Dinheiro centavos={saldo.paraOProximo} />
            </tr>
          )}
        </tfoot>
      </table>

      {semRepasse && (
        <p className="mt-2 text-xs text-neutral-600">
          Ainda sem repasse no ProDoctor: {semRepasse.procedimentos} {semRepasse.procedimentos === 1 ? "procedimento" : "procedimentos"},{" "}
          {formatarReais(semRepasse.bruto)} de valor bruto, desde {rotuloDoMes(semRepasse.mes_mais_antigo)}. Entram num mês
          seguinte, quando o lote for fechado.
        </p>
      )}

      {extrato.convenios.length > 0 && (
        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b text-left text-neutral-600">
              <th className="px-2 py-1 font-medium">Atendimento</th>
              <th className="px-2 py-1 font-medium">Procedimento</th>
              <th className="px-2 py-1 text-right font-medium">Valor</th>
              <th className="px-2 py-1 text-right font-medium">Imposto</th>
              <th className="px-2 py-1 text-right font-medium">Taxa adm.</th>
              <th className="px-2 py-1 text-right font-medium">Sua parte</th>
              <th className="px-2 py-1 text-right font-medium">Devolve à clínica</th>
              <th className="px-2 py-1 text-right font-medium">No acerto</th>
            </tr>
          </thead>
          {extrato.convenios.map((g) => (
            <tbody key={g.convenio} className="break-inside-avoid-page">
              <tr className="bg-neutral-100 font-medium">
                <td colSpan={7} className="px-2 py-1">{g.convenio}</td>
                <Dinheiro centavos={g.noAcerto} forte />
              </tr>
              {g.linhas.map((p, i) => (
                <LinhaDoMedico key={i} p={p} />
              ))}
            </tbody>
          ))}
        </table>
      )}
    </section>
  );
}

function LinhaDoMedico({ p }: { p: LinhaDoExtrato }) {
  const observacao = observacaoDaLinha(p);
  return (
    <tr className="border-b border-neutral-100 align-top">
      <td className="px-2 py-1 tabular-nums">{formatarData(p.data)}</td>
      <td className="px-2 py-1">
        {p.procedimento}
        {observacao && <span className="block text-neutral-500">{observacao}</span>}
      </td>
      <Dinheiro centavos={reais(p.base_bruta)} />
      <Dinheiro centavos={reais(p.imposto)} />
      <Dinheiro centavos={reais(p.taxa)} />
      <Dinheiro centavos={reais(p.parte_medico)} />
      <Dinheiro centavos={p.recebidoDireto ? reais(p.parte_clinica) : 0n} />
      <Dinheiro centavos={reais(p.valor_repassado)} />
    </tr>
  );
}
