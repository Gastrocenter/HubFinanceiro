import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";

/** Uma tarefa numa lista (`ItemGroup`): quantas, o que é, o que causa, e a linha inteira leva ao lugar de resolver. */
export function LinhaDeTarefa({ quantas, titulo, porque, acao, href }: { quantas: number; titulo: string; porque: string; acao: string; href: string }) {
  return (
    <div role="listitem">
      <Item asChild variant="muted" className="rounded-[20px] bg-card px-4 py-3 [a]:hover:bg-secondary">
        <Link href={href}>
          <ItemMedia className="w-14 justify-end self-center font-heading text-2xl font-medium tabular-nums">{quantas}</ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="text-base">{titulo}</ItemTitle>
            <ItemDescription className="line-clamp-none">{porque}</ItemDescription>
          </ItemContent>
          <ItemActions className="text-sm font-medium max-sm:w-full max-sm:pl-[4.125rem]">
            {acao}
            <ChevronRight className="size-4" aria-hidden />
          </ItemActions>
        </Link>
      </Item>
    </div>
  );
}
