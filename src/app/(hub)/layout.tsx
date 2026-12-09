import { Suspense } from "react";
import { BarraLateral, BarraLateralCarregando } from "@/components/barra-lateral";
import { Trilha } from "@/components/trilha";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BuscaRapida } from "@/components/busca-rapida";
import { buscaPara, menuPara } from "@/dominio/menu";
import { carregarSessao } from "@/lib/sessao";

/** Lê a sessão (a mesma leitura da página, por `cache`) só para montar o menu; o acesso continua na página. */
async function BarraComSessao() {
  const sessao = await carregarSessao();
  return (
    <BarraLateral
      menu={sessao ? menuPara(sessao.perfis) : []}
      usuario={sessao ? { nome: sessao.nome, email: sessao.email, perfis: sessao.perfis } : null}
    />
  );
}

/** A busca rápida só oferece o que o perfil pode abrir; sem sessão, não aparece. */
async function BuscaComSessao() {
  const sessao = await carregarSessao();
  return sessao ? <BuscaRapida grupos={buscaPara(sessao.perfis)} /> : null;
}

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <Suspense fallback={<BarraLateralCarregando />}>
          <BarraComSessao />
        </Suspense>
        {/* min-w-0 aqui e w-full min-w-0 no container de cada tela: tabela larga rola dentro dela, nunca a página. */}
        <SidebarInset className="min-w-0 bg-background">
          <header className="flex shrink-0 items-center gap-3 px-4 pt-5 pb-1 md:px-8 print:hidden">
            <SidebarTrigger className="size-10 bg-primary text-primary-foreground md:hidden" aria-label="Mostrar ou esconder o menu" />
            <Suspense>
              <BuscaComSessao />
            </Suspense>
          </header>
          <div className="px-4 pt-2 md:px-8 print:hidden">
            <Suspense>
              <Trilha />
            </Suspense>
          </div>
          {children}
        </SidebarInset>
      </SidebarProvider>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
