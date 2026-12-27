import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import type { PerfilDoEnvio } from "@/omie/envio";

const titulos = (n: number) => `${n} ${n === 1 ? "título" : "títulos"}`;

/** De quando são as contas prontas: o envio em massa e o automático levam também o que está em aberto há meses. */
export function TextoDoPerfil({ perfil }: { perfil: PerfilDoEnvio }) {
  const { de, ate, vencidos, taxasDeCartao } = perfil;
  return (
    <ul className="flex flex-col gap-1 tabular-nums">
      <li>
        Vencimentos de {formatarData(de)} a {formatarData(ate)}.
      </li>
      {vencidos.titulos > 0 && (
        <li>
          <b>Já venceram:</b> {titulos(vencidos.titulos)}, {formatarReais(vencidos.total)}. Confira se já não estão no Omie.
        </li>
      )}
      {taxasDeCartao.titulos > 0 && (
        <li>
          Taxa de cartão: {titulos(taxasDeCartao.titulos)}, {formatarReais(taxasDeCartao.total)}.
        </li>
      )}
    </ul>
  );
}
