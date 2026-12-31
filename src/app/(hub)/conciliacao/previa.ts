/** Abaixo do limite de 1 MB das server actions do Next. Um mês de extrato costuma ter menos de 100 KB. */
export const TAMANHO_MAXIMO = 900_000;

/** O resumo do arquivo do banco antes de importar, já em texto. */
export type PreviaDoArquivo = {
  periodo: string;
  novos: number;
  repetidos: number;
  futuros: number;
  entradas: { quantos: number; total: string };
  saidas: { quantos: number; total: string };
  /** O número da conta no arquivo não é o da conta escolhida. */
  outraConta: boolean;
  /** Nenhum valor negativo: pode ser um CSV sem o sinal das saídas. */
  semSaidas: boolean;
};
