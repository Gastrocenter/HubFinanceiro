import { Suspense } from "react";
import { connection } from "next/server";
import { BarraLateral, BarraLateralCarregando } from "@/components/barra-lateral";
import { Trilha } from "@/components/trilha";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BuscaRapida } from "@/components/busca-rapida";
import { UnidadeNoTopo } from "@/components/controle-de-periodo";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { PainelDoAssistente } from "@/components/assistente/painel-do-assistente";
import { ProvedorDoAssistente } from "@/components/assistente/provedor-do-assistente";
import { buscaPara, menuPara } from "@/dominio/menu";
import { temPermissao } from "@/dominio/permissoes";
import { contarAvisosDoMenu } from "@/lib/contar-avisos-do-menu";
import { carregarSessao } from "@/lib/sessao";

/** Lê a sessão (a mesma leitura da página, por `cache`) só para montar o menu; o acesso continua na página. */
async function BarraComSessao() {
  const sessao = await carregarSessao();
  return (
    <BarraLateral
      menu={sessao ? menuPara(sessao.perfis) : []}
      // Sem await: o menu aparece já, e os números entram quando o banco responde.
      avisos={sessao ? contarAvisosDoMenu(sessao.perfis) : undefined}
      usuario={sessao ? { nome: sessao.nome, email: sessao.email, perfis: sessao.perfis } : null}
    />
  );
}

/** A busca rápida só oferece o que o perfil pode abrir; sem sessão, não aparece. */
async function BuscaComSessao() {
  const sessao = await carregarSessao();
  return sessao ? <BuscaRapida grupos={buscaPara(sessao.perfis)} /> : null;
}

/** A unidade na barra do topo. `hoje` muda a cada dia, então é lido depois de `connection()`, na requisição. */
async function UnidadeComHoje() {
  await connection();
  return <UnidadeNoTopo hoje={hojeEmSaoPaulo()} />;
}

/** O ícone e o painel do assistente só para quem pode usá-lo (issue 43); a rota confere de novo a cada pergunta. */
async function AssistenteComSessao() {
  const sessao = await carregarSessao();
  return sessao && temPermissao(sessao.perfis, "usar_assistente") ? <PainelDoAssistente nome={sessao.nome} /> : null;
}

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      {/* A conversa com o assistente sobrevive à troca de tela: o painel e a página /assistente leem a mesma. */}
      <ProvedorDoAssistente>
        <SidebarProvider>
          <Suspense fallback={<BarraLateralCarregando />}>
            <BarraComSessao />
          </Suspense>
          {/* min-w-0 aqui e w-full min-w-0 no container de cada tela: tabela larga rola dentro dela, nunca a página. */}
          <SidebarInset className="min-w-0 bg-background">
            <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3 pb-0 md:px-8 print:hidden">
              <SidebarTrigger className="size-9 bg-primary text-primary-foreground md:hidden" aria-label="Mostrar ou esconder o menu" />
              {/* Uma linha só (22/12/2026): a trilha à esquerda; busca, conferência e cadastros como ícones à direita. */}
              <div className="min-w-0 flex-1">
                <Suspense>
                  <Trilha />
                </Suspense>
              </div>
              {/* A unidade à direita, antes da busca, como no finora (26/12/2026); o mês fica no cabeçalho de cada tela. */}
              <Suspense>
                <UnidadeComHoje />
              </Suspense>
              <Suspense>
                <BuscaComSessao />
              </Suspense>
              <Suspense>
                <AssistenteComSessao />
              </Suspense>
            </header>
            {children}
          </SidebarInset>
        </SidebarProvider>
      </ProvedorDoAssistente>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
