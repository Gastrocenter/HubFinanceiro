"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { ABAS, ROTULO_DA_ABA, lerSelecao, mesDe, mesesDoControle, mudarSelecao, somarMeses, type Selecao } from "@/dominio/selecao";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Botão dentro da pílula escura do período. */
const NA_PILULA =
  "hover:bg-primary-foreground/15 hover:text-primary-foreground aria-expanded:bg-primary-foreground/15 aria-expanded:text-primary-foreground dark:hover:bg-primary-foreground/15";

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
 * (o menu e a busca rápida levam a seleção junto). O "comparar com" só aparece com `comparar` (hoje, só no Dashboard, a única tela que compara meses).
 */
export function ControleDePeriodo({ hoje, className, comparar = false }: { hoje: string; className?: string; comparar?: boolean }) {
  const router = useRouter();
  const { selecao, link } = useSelecao(hoje);
  const corrente = mesDe(hoje);
  const { periodo: lista, comparar: paraComparar } = mesesDoControle(selecao, hoje);

  return (
    <div role="group" aria-label="Período" className={cn("flex flex-wrap items-center gap-2 text-sm", className)}>
      <div className="flex items-center rounded-full bg-primary p-0.5 text-primary-foreground">
        <Button variant="ghost" size="icon" asChild className={NA_PILULA}>
          <Link href={link({ mes: somarMeses(selecao.mes, -1) })} aria-label="Mês anterior">
            <ChevronLeft />
          </Link>
        </Button>
        <ListaDeMeses rotulo="Período" valor={selecao.mes} meses={lista} aoEscolher={(mes) => router.push(link({ mes }))}>
          <Button variant="ghost" className={cn(NA_PILULA, "tabular-nums")} aria-label={`Período: ${rotuloDoMes(selecao.mes)}`}>
            <CalendarDays data-icon="inline-start" />
            {rotuloDoMes(selecao.mes)}
            {selecao.mes === corrente && <span className="font-normal text-primary-foreground/70">· em andamento</span>}
          </Button>
        </ListaDeMeses>
        <Button variant="ghost" size="icon" asChild className={NA_PILULA}>
          <Link href={link({ mes: somarMeses(selecao.mes, 1) })} aria-label="Mês seguinte">
            <ChevronRight />
          </Link>
        </Button>
      </div>

      {comparar && (
        <ListaDeMeses
          rotulo="Comparar com"
          valor={selecao.comparar}
          meses={paraComparar}
          aoEscolher={(mes) => router.push(link({ comparar: mes }))}
        >
          <Button variant="ghost" size="sm" className="text-muted-foreground tabular-nums">
            comparar com {rotuloDoMes(selecao.comparar)}
            <ChevronDown data-icon="inline-end" />
          </Button>
        </ListaDeMeses>
      )}
    </div>
  );
}

/**
 * Abas de unidade comuns (issue 12): Todas, Stella Central (com a TNI) e Albert Sabin. Trocar mantém o resto. Desde
 * 26/12/2026 ficam na barra do topo, num controle só com contorno, como no finora.
 */
export function AbasDeUnidade({ hoje, className }: { hoje: string; className?: string }) {
  const { selecao, link } = useSelecao(hoje);
  return (
    <nav className={cn("flex shrink-0 rounded-full border-[1.5px] border-foreground/70 p-1", className)} aria-label="Unidade">
      {ABAS.map((aba) => (
        <Link
          key={aba}
          href={link({ aba })}
          aria-current={aba === selecao.aba ? "page" : undefined}
          className={cn(
            "rounded-full px-3 py-1 text-center text-sm font-semibold whitespace-nowrap transition-colors max-sm:flex-1 sm:px-4",
            aba === selecao.aba ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary",
          )}
        >
          {ROTULO_DA_ABA[aba]}
        </Link>
      ))}
    </nav>
  );
}

/** As telas que separam por unidade. O detalhe de um convênio não entra: o convênio já é de uma unidade. */
const TELAS_COM_UNIDADE = /^\/(dashboard|receita|repasses|dre|relatorios|convenios$|medicos|contas\/|conciliacao)/;

/**
 * A unidade na barra do topo (26/12/2026, como no finora): aparece só nas telas que separam por unidade. No celular
 * desce para uma linha própria, de ponta a ponta, porque não cabe ao lado da trilha, da busca e do assistente.
 */
export function UnidadeNoTopo({ hoje }: { hoje: string }) {
  const caminho = usePathname();
  return TELAS_COM_UNIDADE.test(caminho) ? <AbasDeUnidade hoje={hoje} className="max-sm:order-last max-sm:w-full" /> : null;
}
