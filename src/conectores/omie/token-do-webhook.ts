import { createHash, timingSafeEqual } from "node:crypto";

/**
 * O endereço do webhook vai cadastrado no Omie com `?token=<OMIE_WEBHOOK_TOKEN>`. Sem o token certo, o aviso é
 * recusado: qualquer um pode achar a URL, e o aviso, mesmo sendo só uma dica, gera leituras no Omie.
 * Sem token configurado, nada passa. A comparação é em tempo constante.
 */
export function tokenConfere(recebido: string | null, esperado: string | undefined): boolean {
  if (!esperado || esperado.length < 16 || !recebido) return false;
  const resumo = (t: string) => createHash("sha256").update(t).digest();
  return timingSafeEqual(resumo(recebido), resumo(esperado));
}
