import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ContadorDeAviso } from "@/components/contador-de-aviso";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { iconeDe } from "@/components/icones-do-menu";
import { configuracoesPara } from "@/dominio/menu";
import { contarAvisosDoMenu } from "@/lib/contar-avisos-do-menu";
import { exigirAcesso } from "@/lib/sessao";

export const metadata: Metadata = { title: "Configurações · Hub Financeiro" };

/** A visão geral: cada tela de Configurações com uma frase do que se faz nela. Todo perfil tem ao menos a própria conta. */
async function Conteudo() {
  const sessao = await exigirAcesso("acessar_painel");
  const avisos = contarAvisosDoMenu(sessao.perfis);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-col gap-8 p-4 pt-2 sm:p-6 sm:pt-4 lg:p-8 lg:pt-4">
      <header>
        <h1 className="font-heading text-[1.75rem] font-medium md:text-[2.125rem]">Configurações</h1>
        <p className="mt-1 text-sm text-muted-foreground">Os dados que chegam ao Hub, a ligação com o Omie e quem tem acesso</p>
      </header>
      {configuracoesPara(sessao.perfis).map((s) => (
        <section key={s.titulo} aria-label={s.titulo} className="flex flex-col gap-3">
          <h2 className="font-heading text-lg font-medium">{s.titulo}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {s.itens.map((i) => {
              const Icone = iconeDe(i.href);
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    className="flex h-full items-start gap-3 rounded-[20px] bg-card p-4 outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {Icone && <Icone className="mt-0.5 size-5 shrink-0" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{i.rotulo}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{i.descricao}</span>
                    </span>
                    <Suspense fallback={null}>
                      <ContadorDeAviso avisos={avisos} href={i.href} className="mt-0.5 bg-primary text-primary-foreground" />
                    </Suspense>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default function Configuracoes() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} />}>
      <Conteudo />
    </Suspense>
  );
}
