import { Building2 } from "lucide-react";
import type { Aba } from "@/dominio/selecao";
import { Vazio } from "@/components/vazio";

/**
 * Receita e repasse ainda não separam a Albert Sabin (todo procedimento vem do local Stella Central; a separação
 * pelo convênio é a issue 13). Até lá a aba Albert Sabin avisa em vez de ficar vazia, e Stella Central diz que
 * mostra as duas unidades.
 */
export function AvisoDeUnidade({ aba, children }: { aba: Aba; children: React.ReactNode }) {
  if (aba === "sabin") {
    return (
      <Vazio
        icone={Building2}
        titulo="Produção da Albert Sabin ainda não separada no Hub"
        descricao="Todo procedimento chega do ProDoctor no local Stella Central. A separação pelo convênio vem a seguir; até lá, a aba Todas mostra as duas unidades juntas."
      />
    );
  }
  return (
    <>
      {aba === "stella" && (
        <p className="mt-4 rounded-xl border border-dashed px-4 py-2 text-sm text-muted-foreground">
          Até o Hub separar a Albert Sabin pelo convênio, Stella Central mostra a produção das duas unidades.
        </p>
      )}
      {children}
    </>
  );
}
