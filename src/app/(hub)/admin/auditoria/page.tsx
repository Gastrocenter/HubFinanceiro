import { Suspense } from "react";
import { quemFez, resumoDoEvento, rotuloDaAcao } from "@/admin/descrever-auditoria";
import { lerEmailsDosUsuarios } from "@/admin/ler-usuarios";
import { exigirAcesso } from "@/lib/sessao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Vazio } from "@/components/vazio";
import { TabelaDeAuditoria } from "./tabela-de-auditoria";

async function Conteudo() {
  await exigirAcesso("ver_auditoria");
  const [{ data, error }, emails] = await Promise.all([
    criarClienteAdmin()
      .from("auditoria")
      .select("id, ocorrido_em, usuario_id, acao, entidade, detalhes")
      .order("ocorrido_em", { ascending: false })
      .limit(100),
    lerEmailsDosUsuarios(),
  ]);
  if (error) throw new Error(error.message);

  return (
    <div className="mx-auto w-full min-w-0 max-w-4xl p-8">
      <h1 className="text-2xl font-semibold">Log de auditoria</h1>
      <p className="mt-1 text-sm text-muted-foreground">Quem fez o quê no Hub, dos 100 eventos mais recentes. Nada aqui pode ser apagado nem editado.</p>
      {(data ?? []).length === 0 ? (
        <Vazio titulo="Nenhum evento registrado" descricao="Login, revisão de cadastro e resolução de pendência ficam registrados aqui." />
      ) : (
      <TabelaDeAuditoria
        eventos={(data ?? []).map((e) => ({
          id: e.id,
          quando: e.ocorrido_em,
          quandoTexto: new Date(e.ocorrido_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
          acao: rotuloDaAcao(e.acao),
          usuario: quemFez(e.usuario_id, emails),
          detalhes: resumoDoEvento(e.detalhes),
        }))}
      />
      )}
    </div>
  );
}

export default function Auditoria() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} largura="max-w-4xl" />}>
      <Conteudo />
    </Suspense>
  );
}
