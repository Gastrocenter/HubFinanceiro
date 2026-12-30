import { Status } from "@/components/status";
import { formatarCentavos } from "@/dominio/formatar-reais";
import { rotuloDaUnidade, type SaldoDoProfissional } from "@/repasses/saldo";

/** O que vai dentro das células das tabelas de repasse e do extrato da clínica. */

export function Nome({ nome, id, ehMedico }: { nome: string; id: number | null; ehMedico: boolean | null }) {
  return (
    <>
      {nome}
      {id === null && (
        <Status tom="erro" className="ml-2" title="Este nome do ProDoctor não está ligado a nenhum profissional em Cadastros">
          sem cadastro
        </Status>
      )}
      {ehMedico === false && <Status tom="neutro" className="ml-2">não é médico</Status>}
    </>
  );
}

/** Dinheiro numa célula: o negativo em destaque, para o desconto e o débito saltarem à vista. O zero a tabela apaga. */
export const dinheiro = (centavos: bigint): React.ReactNode =>
  centavos < 0n ? <span className="text-destructive">{formatarCentavos(centavos)}</span> : formatarCentavos(centavos);

/**
 * O débito de um profissional, por unidade: cada unidade é uma empresa (CNPJ e app do Omie próprios) e o débito de uma
 * não abate a outra. Sem débito, um traço, para os poucos que têm saltarem à vista.
 */
export function debito(saldo: SaldoDoProfissional | null, campo: "anterior" | "paraOProximo"): React.ReactNode {
  const partes = (saldo?.porUnidade ?? []).filter((u) => u[campo] !== 0n);
  if (partes.length === 0) return "—";
  return partes.map((u) => (
    <div key={u.unidade ?? "sem"} className="whitespace-nowrap">
      {dinheiro(u[campo])}
      <span className="block text-xs text-muted-foreground">{rotuloDaUnidade(u.unidade)}</span>
    </div>
  ));
}
