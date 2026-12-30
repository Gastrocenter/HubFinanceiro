import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ContadorDeAviso } from "@/components/contador-de-aviso";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { CabecalhoDaTela, Tela } from "@/components/tela";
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
    <Tela largura="leitura">
      <CabecalhoDaTela titulo="Configurações" descricao="Os dados que chegam ao Hub, a ligação com o Omie e quem tem acesso" />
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
    </Tela>
  );
}

export default function Configuracoes() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} />}>
      <Conteudo />
    </Suspense>
  );
}
