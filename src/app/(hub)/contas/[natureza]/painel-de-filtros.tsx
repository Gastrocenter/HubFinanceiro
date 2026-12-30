"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { contemBusca } from "@/cadastros/busca";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  alternar,
  comFiltros,
  comPeriodo,
  semFiltros,
  SITUACOES,
  type FiltrosDeContas,
  type SituacaoDoFiltro,
  type TipoDeData,
} from "@/contas/filtros";
import { ATALHOS_DE_PERIODO, periodoDoAtalho, type AtalhoDePeriodo } from "@/contas/periodo";
import type { FiltroDoOmie } from "@/omie/estado-da-conta";

const ROTULO_DO_ATALHO: Record<AtalhoDePeriodo, string> = {
  hoje: "Hoje",
  ontem: "Ontem",
  "esta-semana": "Esta semana",
  "este-mes": "Este mês",
  "mes-passado": "Mês passado",
};

export type OpcaoDeStatus = { valor: string; rotulo: string };
export type OpcaoDeCategoria = { slug: string; nome: string };

const mesmaLista = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * O botão "Filtros" (30/12/2026): status, categoria, período e as demais condições num lugar só, ao lado de "Colunas".
 * Só escreve no endereço ao aplicar; "Limpar" desliga tudo o que está aqui dentro.
 */
export function PainelDeFiltros({
  caminho,
  filtros,
  hoje,
  ligados,
  rotuloEfetivacao,
  rotuloEfetivada,
  rotuloPessoa,
  status,
  formas,
  rotuloDaForma,
  categorias,
}: {
  caminho: string;
  filtros: FiltrosDeContas;
  hoje: string;
  ligados: number;
  rotuloEfetivacao: string;
  rotuloEfetivada: string;
  rotuloPessoa: string;
  status: OpcaoDeStatus[];
  formas: OpcaoDeStatus[];
  rotuloDaForma: string;
  categorias: OpcaoDeCategoria[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState(filtros);
  const [buscaCategoria, setBuscaCategoria] = useState("");
  const muda = (m: Partial<FiltrosDeContas>) => setRascunho((r) => ({ ...r, ...m }));
  const periodoValido = rascunho.de !== "" && rascunho.ate !== "" && rascunho.de <= rascunho.ate;
  const categoriasFiltradas = categorias.filter((c) => contemBusca(c.nome, buscaCategoria));

  const mudancasDoRascunho = (): Partial<FiltrosDeContas> => {
    const m: Partial<FiltrosDeContas> = {};
    if (rascunho.de !== filtros.de || rascunho.ate !== filtros.ate) {
      // O período fica dentro de um mês só: o mês do topo passa a ser o do fim do período (issue 12).
      Object.assign(m, comPeriodo(filtros, rascunho));
    }
    if (rascunho.tipoDeData !== filtros.tipoDeData) m.tipoDeData = rascunho.tipoDeData;
    if (!mesmaLista(rascunho.situacoes, filtros.situacoes)) m.situacoes = rascunho.situacoes;
    if (!mesmaLista([...rascunho.categorias].sort(), [...filtros.categorias].sort())) m.categorias = rascunho.categorias;
    if ((rascunho.fornecedor ?? null) !== (filtros.fornecedor ?? null)) m.fornecedor = rascunho.fornecedor?.trim() || null;
    if (!mesmaLista([...rascunho.formas].sort(), [...filtros.formas].sort())) m.formas = rascunho.formas;
    if (rascunho.aprovacao !== filtros.aprovacao) m.aprovacao = rascunho.aprovacao;
    if (rascunho.fila !== filtros.fila) m.fila = rascunho.fila;
    return m;
  };

  const aplicar = () => {
    const mudanca = mudancasDoRascunho();
    setAberto(false);
    if (Object.keys(mudanca).length === 0) return;
    router.push(comFiltros(caminho, filtros, mudanca, hoje));
  };

  const limpar = () => {
    setAberto(false);
    router.push(comFiltros(caminho, filtros, semFiltros(filtros), hoje));
  };

  const rotuloDaSituacao: Record<SituacaoDoFiltro, string> = { aberta: "A vencer", efetivada: rotuloEfetivada, vencida: "Vencida" };
  const tipos: { valor: TipoDeData; rotulo: string }[] = [
    { valor: "vencimento", rotulo: "Vencimento" },
    { valor: "entrada", rotulo: "Entrada" },
    { valor: "efetivacao", rotulo: rotuloEfetivacao },
  ];

  return (
    <Sheet
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) {
          setRascunho(filtros);
          setBuscaCategoria("");
        }
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline">
          <SlidersHorizontal data-icon="inline-start" />
          Filtros{ligados > 0 && <span className="tabular-nums"> · {ligados}</span>}
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>Status, categoria, período e as demais condições da lista.</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-6 px-4">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Status</legend>
            <RadioGroup
              value={rascunho.aprovacao ?? "todas"}
              onValueChange={(v) => muda({ aprovacao: v === "todas" ? null : (v as FiltroDoOmie) })}
            >
              {status.map((s) => (
                <Label key={s.valor} className="flex items-center gap-2 font-normal">
                  <RadioGroupItem value={s.valor} />
                  {s.rotulo}
                </Label>
              ))}
            </RadioGroup>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Categoria</legend>
            <Input
              type="search"
              value={buscaCategoria}
              onChange={(e) => setBuscaCategoria(e.target.value)}
              placeholder="Buscar categoria"
              aria-label="Buscar categoria"
            />
            <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
              {categoriasFiltradas.map((c) => (
                <Label key={c.slug} className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={rascunho.categorias.includes(c.slug)}
                    onCheckedChange={() => muda({ categorias: alternar(rascunho.categorias, c.slug) })}
                  />
                  {c.nome}
                </Label>
              ))}
              {categoriasFiltradas.length === 0 && (
                <p className="text-xs text-muted-foreground">Nenhuma categoria com esse texto.</p>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Nenhuma marcada mostra todas.</p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">{rotuloDaForma}</legend>
            <div className="flex flex-col gap-2">
              {formas.map((f) => (
                <Label key={f.valor} className="flex items-center gap-2 font-normal">
                  <Checkbox checked={rascunho.formas.includes(f.valor)} onCheckedChange={() => muda({ formas: alternar(rascunho.formas, f.valor) })} />
                  {f.rotulo}
                </Label>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Nenhuma marcada mostra todas.</p>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Período</legend>
            <div className="flex flex-wrap gap-1.5">
              {ATALHOS_DE_PERIODO.map((a) => (
                <Button key={a} type="button" variant="outline" size="sm" onClick={() => muda(periodoDoAtalho(a, hoje))}>
                  {ROTULO_DO_ATALHO[a]}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Label className="flex flex-col items-start gap-1 text-xs">
                De
                <Input type="date" value={rascunho.de} onChange={(e) => muda({ de: e.target.value })} />
              </Label>
              <Label className="flex flex-col items-start gap-1 text-xs">
                Até
                <Input type="date" value={rascunho.ate} onChange={(e) => muda({ ate: e.target.value })} />
              </Label>
            </div>
            {!periodoValido && <p className="text-xs text-destructive">Escolha as duas datas, com o início antes do fim.</p>}
            <p className="text-xs text-muted-foreground">
              Para um dia só, use a mesma data nos dois campos. O período fica dentro de um mês: o mês do topo passa a ser o
              da data final, e o início é cortado no dia 1 dele.
            </p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Data usada no período</legend>
            <RadioGroup value={rascunho.tipoDeData} onValueChange={(v) => muda({ tipoDeData: v as TipoDeData })}>
              {tipos.map((t) => (
                <Label key={t.valor} className="flex items-center gap-2 font-normal">
                  <RadioGroupItem value={t.valor} />
                  {t.rotulo}
                </Label>
              ))}
            </RadioGroup>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Situação</legend>
            <div className="flex flex-col gap-2">
              {SITUACOES.map((s) => (
                <Label key={s} className="flex items-center gap-2 font-normal">
                  <Checkbox
                    checked={rascunho.situacoes.includes(s)}
                    onCheckedChange={() => muda({ situacoes: SITUACOES.filter((x) => alternar(rascunho.situacoes, s).includes(x)) })}
                  />
                  {rotuloDaSituacao[s]}
                </Label>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Nenhuma marcada mostra todas.</p>
          </fieldset>

          <Label className="flex flex-col items-start gap-1 text-sm font-medium">
            {rotuloPessoa}
            <Input
              type="search"
              value={rascunho.fornecedor ?? ""}
              onChange={(e) => muda({ fornecedor: e.target.value.trim() ? e.target.value : null })}
              placeholder="Parte do nome"
            />
            <span className="text-xs font-normal text-muted-foreground">Ao contrário da busca, vale também para os totais e o Exportar.</span>
          </Label>
        </div>

        <SheetFooter className="flex-row justify-end">
          <Button type="button" variant="ghost" onClick={limpar}>
            Limpar
          </Button>
          <Button type="button" disabled={!periodoValido} onClick={aplicar}>
            Aplicar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
