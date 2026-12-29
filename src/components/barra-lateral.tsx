"use client";

import { Suspense, use, useTransition } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronsUpDown, KeyRound, LayoutDashboard, LogOut } from "lucide-react";
import { iconeDe } from "@/components/icones-do-menu";
import { sair } from "@/app/login/acoes";
import type { AvisoDoMenu } from "@/dominio/avisos-do-menu";
import { itemAtivo, type SecaoDoMenu } from "@/dominio/menu";
import { levarSelecao } from "@/dominio/selecao";
import { ROTULO_DO_PERFIL, type Perfil } from "@/dominio/permissoes";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

/** Iniciais do nome ("Raíssa Souza" → "RS"); sem nome, as duas primeiras letras do e-mail. */
function iniciais(usuario: { nome: string | null; email: string }): string {
  if (usuario.nome) {
    const partes = usuario.nome.split(" ").filter(Boolean);
    const letras = partes.length > 1 ? partes[0][0] + partes[partes.length - 1][0] : partes[0].slice(0, 2);
    return letras.toUpperCase();
  }
  return usuario.email.split("@")[0].slice(0, 2).toUpperCase() || "?";
}

/** Botão rosa que recolhe o menu. No celular o menu é uma gaveta, aberta e fechada pelo topo. */
function Recolher() {
  const { toggleSidebar, state } = useSidebar();
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={state === "collapsed" ? "Abrir o menu" : "Recolher o menu"}
      className="mx-auto hidden size-6 place-items-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-sidebar-foreground md:grid group-data-[state=expanded]:absolute group-data-[state=expanded]:top-3 group-data-[state=expanded]:right-3"
    >
      <ChevronLeft className="size-3.5 group-data-[collapsible=icon]:rotate-180" aria-hidden />
    </button>
  );
}

function Marca() {
  return (
    <SidebarHeader className="relative items-stretch gap-3 pt-10 pb-3 group-data-[collapsible=icon]:pt-4">
      <Recolher />
      <Link
        href="/dashboard"
        className="rounded-xl text-center font-heading leading-none outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
      >
        <span className="block text-[1.6rem] font-semibold tracking-[-0.04em] group-data-[collapsible=icon]:hidden">
          Hub Financeiro
        </span>
        <span className="mt-1.5 block font-sans text-xs text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
          Gastrocenter
        </span>
        <span className="hidden text-xl font-semibold group-data-[collapsible=icon]:block" aria-hidden>
          H
        </span>
      </Link>
    </SidebarHeader>
  );
}

type Avisos = Promise<Record<string, AvisoDoMenu>>;

/** Quantas coisas esperam alguém na tela. Com o menu recolhido, só o ícone fica. */
function Contador({ avisos, href }: { avisos: Avisos; href: string }) {
  const aviso = use(avisos)[href];
  if (!aviso) return null;
  return (
    <span
      title={aviso.descricao}
      className="ml-auto shrink-0 rounded-full bg-sidebar-accent px-2 py-0.5 text-[0.6875rem] leading-none font-semibold text-sidebar-accent-foreground tabular-nums group-data-[collapsible=icon]:hidden"
    >
      <span aria-hidden>{aviso.texto}</span>
      <span className="sr-only">, {aviso.descricao}</span>
    </span>
  );
}

export function BarraLateral({
  menu,
  avisos,
  usuario,
}: {
  menu: SecaoDoMenu[];
  avisos?: Avisos;
  usuario: { nome: string | null; email: string; perfis: readonly Perfil[] } | null;
}) {
  const pathname = usePathname();
  const [saindo, iniciar] = useTransition();
  // Mês, comparação e aba acompanham a navegação entre telas (issue 12).
  const atual = useSearchParams().toString();
  const hrefAtivo = itemAtivo(pathname, menu.flatMap((s) => s.itens.map((i) => i.href)));

  return (
    <Sidebar variant="floating" collapsible="icon">
      <Marca />

      <SidebarContent className="gap-0.5">
        {menu.map((secao) => (
          <SidebarGroup key={secao.titulo} className="py-1">
            <SidebarGroupLabel className="h-7 group-data-[collapsible=icon]:-mt-7">{secao.titulo}</SidebarGroupLabel>
            <SidebarMenu>
              {secao.itens.map((item) => {
                const Icone = iconeDe(item.href) ?? LayoutDashboard;
                const ativo = item.href === hrefAtivo;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={ativo}
                      tooltip={item.rotulo}
                      className="h-8 gap-3 rounded-l-none rounded-r-[10px] border-l-2 border-transparent px-2.5 data-[active=true]:border-sidebar-primary data-[active=true]:bg-transparent data-[active=true]:text-sidebar-primary group-data-[collapsible=icon]:rounded-[10px] group-data-[collapsible=icon]:border-l-0"
                    >
                      <Link href={levarSelecao(item.href, atual)} aria-current={ativo ? "page" : undefined}>
                        <Icone />
                        <span className="truncate">{item.rotulo}</span>
                        {avisos && (
                          <Suspense fallback={null}>
                            <Contador avisos={avisos} href={item.href} />
                          </Suspense>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {usuario && (
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton size="lg" aria-label={`Conta de ${usuario.nome ?? usuario.email}`}>
                    <Avatar className="size-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-sidebar-accent text-xs text-sidebar-accent-foreground">
                        {iniciais(usuario)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="truncate text-sm">{usuario.nome ?? usuario.email}</span>
                      <span className="truncate text-xs text-sidebar-foreground/60">
                        {usuario.perfis.map((p) => ROTULO_DO_PERFIL[p]).join(", ")}
                      </span>
                    </span>
                    <ChevronsUpDown className="ml-auto" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="end" className="w-56">
                  <DropdownMenuLabel className="flex flex-col gap-0.5">
                    <span className="truncate text-sm text-foreground">{usuario.nome ?? usuario.email}</span>
                    {usuario.nome && <span className="truncate text-xs font-normal text-muted-foreground">{usuario.email}</span>}
                    <span className="text-xs font-normal text-muted-foreground">
                      {usuario.perfis.map((p) => ROTULO_DO_PERFIL[p]).join(", ") || "Sem perfil ativo"}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/conta">
                      <KeyRound />
                      Minha conta e senha
                    </Link>
                  </DropdownMenuItem>
                  {/* Chama a ação direto: um <form> dentro do menu é desmontado quando o menu fecha, antes do envio. */}
                  <DropdownMenuItem disabled={saindo} onSelect={() => iniciar(() => sair())}>
                    <LogOut />
                    {saindo ? "Saindo…" : "Sair"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      )}
      <SidebarRail />
    </Sidebar>
  );
}

/** Enquanto a sessão carrega: a mesma moldura, com itens-esqueleto. */
export function BarraLateralCarregando() {
  return (
    <Sidebar variant="floating" collapsible="icon">
      <Marca />
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {["60%", "80%", "70%", "85%", "65%"].map((largura, i) => (
              <SidebarMenuItem key={i}>
                <SidebarMenuSkeleton showIcon width={largura} />
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
