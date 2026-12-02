"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bell, LayoutDashboard, LogOut, Search, Settings }  from "lucide-react";
import { sair } from "@/app/login/acoes";
import { itemAtivo, type GrupoDaBusca } from "@/dominio/menu";
import { cn } from "cn";
import { levarSelecao } from "@/dominio/selecao";
import { iconeDe } from "@/components/icones-do-menu";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";

const nada = () => () => {};
/** No Mac o atalho é ⌘K; nos outros, Ctrl K (as duas teclas funcionam em qualquer sistema). O servidor mostra ⌘. */
function useEhMac() {
  return useSyncExternalStore(nada, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => true);
}

/** Telas que viram atalho dentro da barra de busca ("Em:"). */
const ESCOPOS = [
  { href: "/contas/pagar", rotulo: "A pagar" },
  { href: "/contas/receber", rotulo: "A receber" },
  { href: "/receita", rotulo: "Receita" },
  { href: "/repasses", rotulo: "Repasses" },
];

/** Botões redondos do topo. */
const REDONDOS = [
  { href: "/conferencia", rotulo: "Conferência e pendências", Icone: Bell },
  { href: "/cadastros", rotulo: "Cadastros", Icone: Settings },
];

/** Busca rápida (⌘K / Ctrl K): pula para qualquer tela ou atalho que o perfil pode abrir. */
export function BuscaRapida({ grupos }: { grupos: GrupoDaBusca[] }) {
  const [aberta, setAberta] = useState(false);
  const [, iniciar] = useTransition();
  const router = useRouter();
  const atual = useSearchParams().toString();
  const ehMac = useEhMac();
  const caminho = usePathname();
  // Atalhos do topo só para as telas que o perfil já recebeu na busca.
  const permitidas = new Set(grupos.flatMap((g) => g.destinos.map((d) => d.href)));
  const escopos = ESCOPOS.filter((e) => permitidas.has(e.href));
  const redondos = REDONDOS.filter((r) => permitidas.has(r.href));
  const ativo = itemAtivo(caminho, escopos.map((e) => e.href));

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setAberta((v) => !v);
      }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, []);

  const ir = (href: string) => {
    setAberta(false);
    // Mês, comparação e aba acompanham a navegação entre telas (issue 12).
    router.push(levarSelecao(href, atual));
  };

  return (
    <>
      <span className="hidden size-11 shrink-0 place-items-center rounded-full bg-brand-300 text-tile-foreground sm:grid" aria-hidden>
        <Search className="size-4.5" />
      </span>
      <div className="flex h-11 min-w-0 max-w-3xl flex-1 items-center gap-2 rounded-full border-[1.5px] border-foreground/60 pr-2 focus-within:ring-3 focus-within:ring-brand-300">
        <button
          type="button"
          className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-full pl-4 text-left text-sm text-muted-foreground outline-none"
          onClick={() => setAberta(true)}
          aria-keyshortcuts={ehMac ? "Meta+K" : "Control+K"}
        >
          <Search className="size-4 shrink-0 sm:hidden" aria-hidden />
          <span className="truncate">Buscar tela…</span>
          <KbdGroup className="ml-auto hidden sm:inline-flex" aria-hidden>
            <Kbd>{ehMac ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </button>
        {escopos.length > 0 && (
          <nav className="hidden items-center gap-1.5 xl:flex" aria-label="Atalhos">
            <span className="text-sm font-semibold" aria-hidden>
              Em:
            </span>
            {escopos.map((e) => (
              <Link
                key={e.href}
                href={levarSelecao(e.href, atual)}
                aria-current={e.href === ativo ? "page" : undefined}
                className={cn(
                  "rounded-full border border-dashed border-foreground/40 px-3 py-0.5 text-xs font-semibold whitespace-nowrap hover:bg-card",
                  e.href === ativo && "border-solid border-primary bg-primary text-primary-foreground hover:bg-primary",
                )}
              >
                {e.rotulo}
              </Link>
            ))}
          </nav>
        )}
      </div>
      <div className="ml-auto flex shrink-0 gap-0.5">
        {redondos.map(({ href, rotulo, Icone }) => (
          <Link
            key={href}
            href={levarSelecao(href, atual)}
            aria-label={rotulo}
            title={rotulo}
            className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground outline-none hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-brand-300"
          >
            <Icone className="size-4.5" aria-hidden />
          </Link>
        ))}
      </div>

      <CommandDialog open={aberta} onOpenChange={setAberta}>
        <CommandInput placeholder="Para onde você quer ir?" />
        <CommandList>
          <CommandEmpty>Nenhuma tela com esse nome.</CommandEmpty>
          {grupos.map((g) => (
            <CommandGroup key={g.titulo} heading={g.titulo}>
              {g.destinos.map((d) => {
                const Icone = iconeDe(d.href) ?? LayoutDashboard;
                return (
                  <CommandItem key={d.href} value={d.href} keywords={[d.rotulo, ...d.palavras]} onSelect={() => ir(d.href)}>
                    <Icone aria-hidden />
                    {d.rotulo}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading="Conta">
            <CommandItem
              value="sair"
              keywords={["sair", "logout", "desconectar"]}
              onSelect={() => {
                setAberta(false);
                iniciar(() => sair());
              }}
            >
              <LogOut aria-hidden />
              Sair
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
