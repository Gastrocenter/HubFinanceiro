import { Suspense } from "react";
import { configuracoesPara } from "@/dominio/menu";
import { contarAvisosDoMenu } from "@/lib/contar-avisos-do-menu";
import { carregarSessao } from "@/lib/sessao";
import { MenuDeConfiguracoes } from "./menu-de-configuracoes";

/** Só monta o menu do que o perfil pode abrir; o acesso continua em cada página (`exigirAcesso`). */
async function MenuComSessao() {
  const sessao = await carregarSessao();
  return sessao ? <MenuDeConfiguracoes secoes={configuracoesPara(sessao.perfis)} avisos={contarAvisosDoMenu(sessao.perfis)} /> : null;
}

/**
 * As telas de Configurações (29/12/2026): Conferência, Cadastros, Omie, Usuários, Auditoria e Minha conta. A pasta entre
 * parênteses não entra no endereço: `/conferencia`, `/cadastros` e as outras continuam onde estavam.
 */
export default function LayoutDeConfiguracoes({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col xl:flex-row">
      <Suspense>
        <MenuComSessao />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
