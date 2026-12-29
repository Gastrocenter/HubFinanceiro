"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, FileText, LayoutDashboard, Loader2, LogOut, Search, Stethoscope, Users } from "lucide-react";
import { buscarNoHub } from "@/app/(hub)/acoes-da-busca";
import { textoDaBusca, type GrupoDeAchados } from "@/dominio/busca-no-hub";
import { sair } from "@/app/login/acoes";
import type { GrupoDaBusca } from "@/dominio/menu";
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

/** Ícones do topo, à direita da busca: os mesmos do menu. */
const REDONDOS = [
  { href: "/conferencia", rotulo: "Conferência e pendências" },
  { href: "/cadastros", rotulo: "Cadastros" },
];

/** O ícone de cada grupo de dados achados. */
const ICONE_DO_GRUPO: Record<string, typeof Search> = {
  Profissionais: Stethoscope,
  Convênios: Building2,
  "Fornecedores e clientes": Users,
  Contas: FileText,
};

/** Espera a pessoa parar de digitar antes de perguntar ao servidor. */
const ESPERA_AO_DIGITAR = 250;

/**
 * Busca rápida (⌘K / Ctrl K): pula para qualquer tela ou atalho que o perfil pode abrir e, desde 22/12/2026, acha
 * os dados do Hub (profissionais, convênios, fornecedores e clientes, contas) pelo servidor.
 */
export function BuscaRapida({ grupos }: { grupos: GrupoDaBusca[] }) {
  const [aberta, setAberta] = useState(false);
  const [, iniciar] = useTransition();
  const router = useRouter();
  const atual = useSearchParams().toString();
  const ehMac = useEhMac();
  // Ícones do topo só para as telas que o perfil já recebeu na busca.
  const permitidas = new Set(grupos.flatMap((g) => g.destinos.map((d) => d.href)));
  const redondos = REDONDOS.filter((r) => permitidas.has(r.href));
  const [texto, setTexto] = useState("");
  const [achados, setAchados] = useState<GrupoDeAchados[]>([]);
  const [buscando, setBuscando] = useState(false);
  const pedido = useRef(0);

  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Cada tecla cancela a pergunta anterior; só a resposta do último texto vale.
  const aoDigitar = (valor: string) => {
    setTexto(valor);
    clearTimeout(espera.current);
    const meu = ++pedido.current;
    const termo = textoDaBusca(valor);
    if (!termo) {
      setAchados([]);
      setBuscando(false);
      return;
    }
    setBuscando(true);
    espera.current = setTimeout(() => {
      buscarNoHub(termo)
        .then((grupos) => {
          if (pedido.current === meu) setAchados(grupos);
        })
        .catch(() => {
          if (pedido.current === meu) setAchados([]);
        })
        .finally(() => {
          if (pedido.current === meu) setBuscando(false);
        });
    }, ESPERA_AO_DIGITAR);
  };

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

  const abrirOuFechar = (v: boolean) => {
    setAberta(v);
    if (!v) aoDigitar("");
  };

  const ir = (href: string) => {
    abrirOuFechar(false);
    // Mês, comparação e aba acompanham a navegação entre telas (issue 12).
    router.push(levarSelecao(href, atual));
  };

  return (
    <>
      {/* Topo discreto (22/12/2026): busca, conferência e cadastros como ícones pequenos à direita. A busca se abre
          num campo ao passar o mouse ou focar, e o clique abre a janela de busca. */}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => setAberta(true)}
          aria-label="Buscar no Hub"
          aria-keyshortcuts={ehMac ? "Meta+K" : "Control+K"}
          className="group flex h-9 w-9 items-center gap-2 overflow-hidden rounded-full border border-transparent px-2.5 text-sm text-muted-foreground outline-none transition-[width,background-color,border-color] duration-200 hover:w-60 hover:border-border hover:bg-card focus-visible:w-60 focus-visible:border-border focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-brand-300"
        >
          <Search className="size-4 shrink-0 text-foreground" aria-hidden />
          <span className="truncate whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            Buscar no Hub…
          </span>
          <KbdGroup className="ml-auto opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
            <Kbd>{ehMac ? "⌘" : "Ctrl"}</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </button>
        {redondos.map(({ href, rotulo }) => {
          const Icone = iconeDe(href) ?? LayoutDashboard;
          return (
            <Link
              key={href}
              href={levarSelecao(href, atual)}
              aria-label={rotulo}
              title={rotulo}
              className="grid size-9 place-items-center rounded-full text-foreground outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-brand-300"
            >
              <Icone className="size-4" aria-hidden />
            </Link>
          );
        })}
      </div>

      <CommandDialog open={aberta} onOpenChange={abrirOuFechar}>
        <CommandInput placeholder="Telas, médicos, convênios, fornecedores, contas…" value={texto} onValueChange={aoDigitar} />
        <CommandList>
          <CommandEmpty>{buscando ? "Buscando…" : "Nada encontrado."}</CommandEmpty>
          {/* Os dados achados vêm primeiro: as palavras deles levam o próprio texto digitado, para o filtro da lista não os esconder. */}
          {achados.map((g) => {
            const Icone = ICONE_DO_GRUPO[g.titulo] ?? Search;
            return (
              <CommandGroup key={g.titulo} heading={g.titulo}>
                {g.achados.map((a) => (
                  <CommandItem key={a.chave} value={a.chave} keywords={[texto, a.rotulo]} onSelect={() => ir(a.href)}>
                    <Icone aria-hidden />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{a.rotulo}</span>
                      <span className="truncate text-xs text-muted-foreground">{a.detalhe}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
          {buscando && achados.length === 0 && textoDaBusca(texto) && (
            <p className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground" role="status">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Buscando nos dados do Hub…
            </p>
          )}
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
                abrirOuFechar(false);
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
