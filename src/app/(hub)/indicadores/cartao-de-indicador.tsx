import type { LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Dica } from "@/components/indicadores/dica";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const FUNDOS = {
  amarelo: "bg-tile-yellow",
  rosa: "bg-tile-pink",
  oliva: "bg-tile-olive",
  azul: "bg-tile-blue",
} as const;

type Fundo = keyof typeof FUNDOS;

/**
 * Um indicador do dashboard: rótulo com o "como calculamos" ao lado, número grande, barra opcional e o contexto que
 * ajuda a ler o número. A tela nunca esconde a conta: o número e a ressalva moram no mesmo cartão.
 */
export function CartaoDeIndicador({
  rotulo,
  valor,
  Icone,
  fundo,
  dica,
  variacao,
  detalhe,
  barra,
  semFonte = false,
}: {
  rotulo: string;
  valor: string;
  Icone: LucideIcon;
  fundo: Fundo;
  dica?: string;
  variacao?: React.ReactNode;
  detalhe?: React.ReactNode;
  /** Fração 0–1 só para a largura; 1 = 100%. */
  barra?: { fracao: number; rotulo: string };
  /** O Hub não tem a fonte: mostra o vazio com o motivo em vez de estimar. */
  semFonte?: boolean;
}) {
  const largura = barra === undefined ? null : Math.max(0, Math.min(1, barra.fracao)) * 100;
  return (
    <Card className={cn("em-tile gap-0", FUNDOS[fundo])}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <CardDescription className="font-medium text-foreground">{rotulo}</CardDescription>
            {dica && <Dica texto={dica} rotulo={rotulo} />}
          </div>
          <span
            className={"grid size-9 shrink-0 place-items-center rounded-full bg-tile-foreground text-white"}
            aria-hidden
          >
            <Icone className="size-4" />
          </span>
        </div>
        <CardTitle className="font-heading text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{valor}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
        {largura !== null && barra && (
          <div className="flex flex-col gap-1">
            <Progress value={largura} aria-label={barra.rotulo} />
            <p className="text-xs">{barra.rotulo}</p>
          </div>
        )}
        {variacao}
        {detalhe}
        {semFonte && (
          <Badge variant="secondary" className="w-fit">
            Ainda não disponível
          </Badge>
        )}
      </CardContent>
    </Card>
  );
}
