/**
 * A fila de envio ao Omie (issue 57, ADR-0010): pega os pedidos em lotes e envia pelo mesmo caminho do botão
 * (`enviarAoOmie`), que relê cada título no banco. O banco e o Omie entram por dependências, para o teste trocar os dois.
 */
import type { ClienteOmie } from "@/conectores/omie/cliente";
import type { Origem, TituloDaFila } from "./envio";
import { enviarAoOmie, type RepositorioDoEnvio } from "./enviar";

/** `pedidoPor` nulo é o envio automático. Um lote é sempre de um pedido só, para a auditoria dizer quem foi. */
export type PedidoDeEnvio = { chave: string; origem: Origem; pedidoPor: string | null };
export type ResultadoDoPedido = { chave: string; resultado: "enviado" | "erro" | "descartado"; motivo: string | null };

export type FilaDeEnvio = {
  reivindicar: () => Promise<PedidoDeEnvio[]>;
  concluir: (resultados: ResultadoDoPedido[]) => Promise<void>;
};

/**
 * O título ainda é o que foi pedido? O que mudou no ProDoctor depois de enviado é decisão de uma pessoa (Conferência), e
 * o que mudou desde o pedido não é mais o que foi confirmado. As duas origens vêm de `jsonb`, com a mesma ordem de campos.
 */
export function continuaIgual(pedido: PedidoDeEnvio, titulo: TituloDaFila): boolean {
  return titulo.situacao !== "mudou" && JSON.stringify(pedido.origem) === JSON.stringify(titulo.origem);
}

export async function processarFilaDeEnvio({
  fila,
  repositorioDe,
  clienteDoApp,
  prazoFinal,
  agora = Date.now,
}: {
  fila: FilaDeEnvio;
  repositorioDe: (pedidoPor: string | null) => RepositorioDoEnvio;
  clienteDoApp: (app: string) => ClienteOmie;
  /** Não começa lote novo depois deste instante. */
  prazoFinal: number;
  agora?: () => number;
}): Promise<{ enviados: number; erros: number; descartados: number }> {
  const resumo = { enviados: 0, erros: 0, descartados: 0 };
  while (agora() < prazoFinal) {
    const pedidos = await fila.reivindicar();
    if (pedidos.length === 0) break;

    const porChave = new Map(pedidos.map((p) => [p.chave, p]));
    const mudaram = new Set<string>();
    const repositorio = repositorioDe(pedidos[0].pedidoPor);
    const r = await enviarAoOmie({
      chaves: [...porChave.keys()],
      clienteDoApp,
      repositorio: {
        ...repositorio,
        lerFila: async (chaves) =>
          (await repositorio.lerFila(chaves)).filter((t) => {
            const igual = continuaIgual(porChave.get(t.chave)!, t);
            if (!igual) mudaram.add(t.chave);
            return igual;
          }),
      },
    });

    await fila.concluir([
      ...r.enviados.map((chave) => ({ chave, resultado: "enviado" as const, motivo: null })),
      ...r.erros.map((e) => ({ chave: e.chave, resultado: "erro" as const, motivo: e.erro })),
      ...r.ignorados.map((i) => ({
        chave: i.chave,
        resultado: "descartado" as const,
        motivo: mudaram.has(i.chave) ? "Mudou no ProDoctor depois de entrar na fila." : i.motivo,
      })),
    ]);
    resumo.enviados += r.enviados.length;
    resumo.erros += r.erros.length;
    resumo.descartados += r.ignorados.length;
  }
  return resumo;
}
