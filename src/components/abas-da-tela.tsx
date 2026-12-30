"use client";

import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * As abas de uma tela (no máximo uma fileira, `docs/padrao-de-telas.md`). Cada aba é um endereço: o voltar do navegador e o
 * link copiado funcionam, e o servidor só lê o que a aba mostra. Filtro não é aba: usa `Select`.
 */
export function AbasDaTela({
  rotulo,
  atual,
  abas,
  children,
}: {
  rotulo: string;
  atual: string;
  abas: { valor: string; rotulo: string; href: string }[];
  children: React.ReactNode;
}) {
  return (
    <Tabs value={atual} activationMode="manual" className="gap-4">
      <div className="max-w-full overflow-x-auto">
        <TabsList aria-label={rotulo}>
          {abas.map((a) => (
            <TabsTrigger key={a.valor} value={a.valor} asChild>
              <Link href={a.href}>{a.rotulo}</Link>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value={atual}>{children}</TabsContent>
    </Tabs>
  );
}
