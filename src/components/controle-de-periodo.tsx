"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ABAS, lerSelecao, mesDe, mesesDoControle, mudarSelecao, somarMeses, type Aba, type Selecao } from "@/dominio/selecao";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** O endereço da tela atual com a seleção mudada. `hoje` vem do servidor, no fuso de São Paulo. */
function useSelecao(hoje: string) {
  const caminho = usePathname();
  const busca = useSearchParams();
  const selecao = lerSelecao(busca, hoje);
  const link = (mudanca: Partial<Selecao>) => {
    const q = mudarSelecao(busca.toString(), mudanca, hoje);
    return q ? `${caminho}?${q}` : caminho;
  };
  return { selecao, link };
}

function ListaDeMeses({ rotulo, valor, meses, aoEscolher, children }: {
  rotulo: string;
  valor: string;
  meses: string[];
  aoEscolher: (mes: string) => void;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-44 overflow-y-auto">
        <DropdownMenuLabel>{rotulo}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={valor} onValueChange={aoEscolher}>
          {meses.map((m) => (
            <DropdownMenuRadioItem key={m} value={m} className="tabular-nums">
              {rotuloDoMes(m)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Controle comum "Período · comparar com" (issue 12). Mora no endereço e acompanha a navegação entre telas
 * (o menu e a busca rápida levam a seleção junto).
 */
export function ControleDePeriodo({ hoje, className }: { hoje: string; className?: string }) {
  const router = useRouter();
  const { selecao, link } = useSelecao(hoje);
  const corrente = mesDe(hoje);
  const { periodo: lista, comparar: paraComparar } = mesesDoControle(selecao, hoje);

  return (
    <div role="group" aria-label="Período" className={cn("flex flex-wrap items-center gap-2 text-sm", className)}>
      <div className="flex items-center rounded-lg border bg-card">
        <Button variant="ghost" size="icon" asChild className="rounded-r-none">
          <Link href={link({ mes: somarMeses(selecao.mes, -1) })} aria-label="Mês anterior">
            <ChevronLeft />
          </Link>
        </Button>
        <ListaDeMeses rotulo="Período" valor={selecao.mes} meses={lista} aoEscolher={(mes) => router.push(link({ mes }))}>
          <Button variant="ghost" className="rounded-none font-medium tabular-nums" aria-label={`Período: ${rotuloDoMes(selecao.mes)}`}>
            <CalendarDays data-icon="inline-start" />
            {rotuloDoMes(selecao.mes)}
            {selecao.mes === corrente && <span className="font-normal text-muted-foreground">· em andamento</span>}
          </Button>
        </ListaDeMeses>
        <Button variant="ghost" size="icon" asChild className="rounded-l-none">
          <Link href={link({ mes: somarMeses(selecao.mes, 1) })} aria-label="Mês seguinte">
            <ChevronRight />
          </Link>
        </Button>
      </div>

      <ListaDeMeses
        rotulo="Comparar com"
        valor={selecao.comparar}
        meses={paraComparar}
        aoEscolher={(comparar) => router.push(link({ comparar }))}
      >
        <Button variant="ghost" size="sm" className="text-muted-foreground tabular-nums">
          comparar com {rotuloDoMes(selecao.comparar)}
          <ChevronDown data-icon="inline-end" />
        </Button>
      </ListaDeMeses>
    </div>
  );
}

const ROTULO_DA_ABA: Record<Aba, string> = { stella: "Stella Central", sabin: "Albert Sabin", todas: "Todas" };

/** Abas de unidade comuns (issue 12): Stella Central (com a TNI), Albert Sabin e Todas. Trocar mantém o resto. */
export function AbasDeUnidade({ hoje, className }: { hoje: string; className?: string }) {
  const { selecao, link } = useSelecao(hoje);
  return (
    <nav className={cn("flex gap-1 border-b", className)} aria-label="Unidade">
      {ABAS.map((aba) => (
        <Link
          key={aba}
          href={link({ aba })}
          aria-current={aba === selecao.aba ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-4 py-2 text-sm",
            aba === selecao.aba ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {ROTULO_DA_ABA[aba]}
        </Link>
      ))}
    </nav>
  );
}
