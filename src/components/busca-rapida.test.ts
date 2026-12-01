import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CommandDialog, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

// O diálogo de verdade abre num portal, que não existe sem navegador: aqui ele só repassa o conteúdo.
vi.mock("@/components/ui/dialog", () => {
  const Repassa = ({ children }: { children?: ReactNode }) => children;
  return { Dialog: Repassa, DialogContent: Repassa, DialogDescription: Repassa, DialogHeader: Repassa, DialogTitle: Repassa };
});

describe("busca rápida (⌘K)", () => {
  it("abre o diálogo com o campo e os destinos, sem derrubar a tela", () => {
    const html = renderToStaticMarkup(
      h(
        CommandDialog,
        { open: true },
        h(CommandInput, { placeholder: "Para onde você quer ir?" }),
        h(CommandList, null, h(CommandItem, null, "Repasses")),
      ),
    );
    expect(html).toContain("Para onde você quer ir?");
    expect(html).toContain("Repasses");
  });
});
