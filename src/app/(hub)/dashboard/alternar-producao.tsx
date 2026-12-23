"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Por unidade × por profissional na seção de produção. As duas tabelas vêm prontas do servidor; aqui só se escolhe qual
 * mostrar (a outra fica oculta, sem nova consulta). Com uma tabela só (aba de uma unidade, ou perfil sem receita), não
 * há escolha.
 */
export function AlternarProducao({ unidade, profissional }: { unidade: React.ReactNode | null; profissional: React.ReactNode | null }) {
  const [vendo, setVendo] = useState<"unidade" | "profissional">(unidade ? "unidade" : "profissional");
  return (
    <div className="flex flex-col gap-3">
      {unidade && profissional && (
        <div className="flex gap-1" role="group" aria-label="Ver produção por">
          {(
            [
              ["unidade", "Por unidade"],
              ["profissional", "Por profissional"],
            ] as const
          ).map(([valor, rotulo]) => (
            <Button
              key={valor}
              size="sm"
              variant={vendo === valor ? "default" : "outline"}
              aria-pressed={vendo === valor}
              onClick={() => setVendo(valor)}
            >
              {rotulo}
            </Button>
          ))}
        </div>
      )}
      <div hidden={vendo !== "unidade"}>{unidade}</div>
      <div hidden={vendo !== "profissional"}>{profissional}</div>
    </div>
  );
}
