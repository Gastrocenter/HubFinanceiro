import { useId } from "react";
import { cn } from "cn";

/** Um assunto dentro de uma tela: o título, a frase que o explica e, à direita, o filtro ou a ação só dele. */
export function BlocoDaTela({
  titulo,
  descricao,
  acoes,
  nota,
  id,
  className,
  children,
}: {
  titulo: string;
  descricao?: React.ReactNode;
  acoes?: React.ReactNode;
  /** De onde vêm os números e o que fica fora deles, em letra pequena no fim. */
  nota?: React.ReactNode;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const idDoTitulo = useId();
  return (
    <section id={id} aria-labelledby={idDoTitulo} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={idDoTitulo} className="font-heading text-lg font-semibold">{titulo}</h2>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
        </div>
        {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
      </div>
      {children}
      {nota && <p className="max-w-4xl text-xs text-muted-foreground">{nota}</p>}
    </section>
  );
}
