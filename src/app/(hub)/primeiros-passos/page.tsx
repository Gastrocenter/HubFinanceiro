import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ROTULO_DO_PERFIL } from "@/dominio/permissoes";
import { guiaPara, PALAVRAS_DO_HUB } from "@/dominio/primeiros-passos";
import { exigirAcesso } from "@/lib/sessao";

export const metadata = { title: "Primeiros passos · Hub Financeiro" };

/** Todo perfil que entra no Hub lê o guia; os passos já vêm filtrados pelas permissões dele. */
async function Conteudo() {
  const sessao = await exigirAcesso("acessar_painel");
  const momentos = guiaPara(sessao.perfis);
  const perfis = sessao.perfis.map((p) => ROTULO_DO_PERFIL[p]).join(" e ");

  return (
    <>
      <p className="mt-2 text-muted-foreground">
        Seu acesso é <strong className="text-foreground">{perfis}</strong>. Abaixo estão só as tarefas que o seu acesso
        permite. Se faltar alguma tela, peça a um administrador para ajustar o seu perfil.
      </p>

      <div className="mt-8 flex flex-col gap-8">
        {momentos.map((momento) => (
          <section key={momento.titulo} aria-labelledby={`momento-${momento.titulo}`}>
            <h2 id={`momento-${momento.titulo}`} className="font-heading text-xl font-semibold">
              {momento.titulo}
            </h2>
            <ol className="mt-3 flex flex-col gap-3">
              {momento.passos.map((passo) => (
                <li key={passo.titulo}>
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-3 text-base">
                        <span
                          aria-hidden
                          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground tabular-nums"
                        >
                          {passo.numero}
                        </span>
                        {passo.titulo}
                      </CardTitle>
                      <CardDescription className="text-sm">{passo.descricao}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Link href={passo.href} className="inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4">
                        {passo.rotuloDoLink}
                        <ArrowRight aria-hidden className="size-4" />
                      </Link>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <section className="mt-10" aria-labelledby="palavras-do-hub">
        <h2 id="palavras-do-hub" className="font-heading text-xl font-semibold">
          Palavras que aparecem nas telas
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          {PALAVRAS_DO_HUB.map((p) => (
            <div key={p.termo} className="rounded-lg bg-muted/50 p-3">
              <dt className="text-sm font-medium text-foreground">{p.termo}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{p.significado}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

export default function PrimeirosPassos() {
  return (
    <div className="mx-auto w-full min-w-0 max-w-4xl p-8 pt-4">
      <h1 className="text-4xl font-semibold tracking-tight">Primeiros passos</h1>
      <p className="mt-2 text-muted-foreground">Por onde começar e o que fazer em cada rotina.</p>
      <Suspense fallback={<Skeleton className="mt-6 h-64 rounded-[20px]" />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}
