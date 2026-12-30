import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import type { ValorExato } from "@/dominio/valor";
import { rotuloDaForma, chaveDaForma } from "./forma";

/**
 * O que o pop-up da conta mostra além da linha da tabela (issue 30): lido só quando ele abre. Histórico e documento já são
 * nulos no banco para paciente (ADR-0005).
 */
export type DetalheNoBanco = {
  natureza_da_conta: "pagar" | "receber";
  historico: string | null;
  numero_documento: string | null;
  forma_efetivacao: string | null;
  conta: string | null;
  fatura: string | null;
  num_repasse: string | null;
  percentual_taxa: ValorExato | null;
  parcela: number | null;
  parcelas: number | null;
};

/** A venda que gerou a taxa de cartão, ou a taxa que a venda gerou. */
export type ContaLigada = { numero: string; valor: ValorExato; data_vencimento: string | null };

export type Dado = { rotulo: string; valor: string };
export type DetalheDoPopUp = { historico: string | null; dados: Dado[]; ligadas: { titulo: string; contas: string[] } | null };

/** O ProDoctor manda "0" no lugar de vazio em alguns números. */
const texto = (v: string | null) => (v?.trim() && v.trim() !== "0" ? v.trim() : null);
/** "2.5000" vira "2,5%"; zero não aparece. Só texto, sem conta (ADR-0004). */
function percentual(v: ValorExato | null): string | null {
  if (!v || !/[1-9]/.test(v)) return null;
  return `${(v.includes(".") ? v.replace(/\.?0+$/, "") : v).replace(".", ",")}%`;
}

/** Só o que está preenchido: campo vazio não vira linha. */
export function montarDetalhe(c: DetalheNoBanco, ligadas: readonly ContaLigada[]): DetalheDoPopUp {
  const pagar = c.natureza_da_conta === "pagar";
  const dados: [string, string | null][] = [
    [pagar ? "Forma de pagamento" : "Forma de recebimento", rotuloDaForma(chaveDaForma(c.forma_efetivacao))],
    ["Banco ou caixa", texto(c.conta)],
    ["Documento", texto(c.numero_documento)],
    ["Fatura do convênio", texto(c.fatura)],
    ["Lote do repasse", texto(c.num_repasse)],
    ["Taxa do cartão", percentual(c.percentual_taxa)],
    ["Parcela", c.parcela && c.parcelas && c.parcelas > 1 ? `${c.parcela} de ${c.parcelas}` : null],
  ];
  return {
    historico: texto(c.historico),
    dados: dados.flatMap(([rotulo, valor]) => (valor ? [{ rotulo, valor }] : [])),
    ligadas:
      ligadas.length === 0
        ? null
        : {
            titulo: pagar ? "Venda que gerou esta taxa" : "Taxa desta venda",
            contas: ligadas.map((l) => `Conta nº ${l.numero} · ${formatarReais(l.valor)} · vence em ${formatarData(l.data_vencimento)}`),
          },
  };
}
