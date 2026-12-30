import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

/** A largura vem do tipo de tela (`docs/padrao-de-telas.md`), não de cada página. */
const LARGURA = { lista: "max-w-7xl", leitura: "max-w-5xl", formulario: "max-w-2xl" } as const;
export type LarguraDaTela = keyof typeof LARGURA;

/** A moldura de toda tela do Hub: margem, largura e distância entre os blocos. */
export function Tela({ largura = "lista", children }: { largura?: LarguraDaTela; children: React.ReactNode }) {
  return <div className={cn("mx-auto flex w-full min-w-0 flex-col gap-6 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4", LARGURA[largura])}>{children}</div>;
}

/** O topo de toda tela: o nome, uma frase do que se faz ali e, à direita, a ação principal. `voltar` é da tela de cima. */
export function CabecalhoDaTela({
  titulo,
  descricao,
  voltar,
  children,
}: {
  titulo: string;
  descricao?: React.ReactNode;
  voltar?: { href: string; rotulo: string };
  /** A ação principal (um botão) e, se houver, o período. */
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col items-start gap-3">
      {voltar && (
        <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
          <Link href={voltar.href}>
            <ArrowLeft data-icon="inline-start" aria-hidden />
            {voltar.rotulo}
          </Link>
        </Button>
      )}
      <div className="flex w-full flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 basis-72 grow">
          <h1 className="font-heading text-[1.75rem] leading-tight font-medium md:text-[2.125rem]">{titulo}</h1>
          {descricao && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{descricao}</p>}
        </div>
        {children && <div className="flex max-w-full flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}
