"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { trilhaDe } from "@/dominio/menu";
import { levarSelecao } from "@/dominio/selecao";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

/** Breadcrumb a partir da rota: seção › tela. A última etapa é a página atual. */
export function Trilha() {
  const passos = trilhaDe(usePathname());
  const atual = useSearchParams().toString();
  if (passos.length === 0) return null;

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {passos.map((passo, i) => {
          const ultimo = i === passos.length - 1;
          return (
            <Fragment key={passo.rotulo}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {ultimo ? (
                  <BreadcrumbPage>{passo.rotulo}</BreadcrumbPage>
                ) : passo.href ? (
                  <BreadcrumbLink asChild>
                    <Link href={levarSelecao(passo.href, atual)}>{passo.rotulo}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span>{passo.rotulo}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
