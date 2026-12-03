import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { cn } from "cn";
import { somarDias } from "@/contas/periodo";
import { formatarData } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import { mesDe, type Aba } from "@/dominio/selecao";
import { CORTE_DO_CARTAO_PROPRIO, distribuirAcoes } from "@/painel/acoes";
import { atencaoDoDia, proximosVencimentos, type TomDeAtencao } from "@/painel/dashboard";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { contarPendenciasPorTipo, lerContasEmAberto, lerRepasseDoMes, lerSaudeDasSincronizacoes } from "./dados";

/** Até quantos dias à frente o painel olha os vencimentos. */
const HORIZONTE_EM_DIAS = 30;

/** O que cada perfil pode abrir: a ação só aparece para quem abre a tela dela (issue 19). */
export type PodeVer = { contas: boolean; repasse: boolean; conferencia: boolean; categorias: boolean };

/** Contas em aberto até o horizonte: a mesma leitura (em cache) serve aos próximos vencimentos e à caixa "Atenção". */
const contasEmAberto = (aba: Aba, hoje: string) => lerContasEmAberto(aba, hoje, somarDias(hoje, HORIZONTE_EM_DIAS));

/** "02/12" a partir de "2026-12-02". */
const diaEMes = (iso: string) => formatarData(iso).slice(0, 5);

/**
 * "Próximos vencimentos" do dashboard do finora: as próximas contas em aberto da aba, de hoje em diante. O botão abre a
 * tela de contas naquele dia e fornecedor; a baixa continua no ProDoctor (depois, no Omie).
 */
export async function ProximosVencimentos({ aba, hoje }: { aba: Aba; hoje: string }) {
  const lista = proximosVencimentos(await contasEmAberto(aba, hoje), hoje, aba);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl font-medium">Próximos vencimentos</CardTitle>
        <CardDescription>Contas em aberto que vencem de hoje até {diaEMes(somarDias(hoje, HORIZONTE_EM_DIAS))}.</CardDescription>
      </CardHeader>
      <CardContent>
        {lista.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nada em aberto nos próximos {HORIZONTE_EM_DIAS} dias.</p>
        ) : (
          <Table>
            <TableBody>
              {lista.map((c) => (
                <TableRow key={`${c.natureza}:${c.id}`}>
                  <TableCell className="tabular-nums whitespace-nowrap">{diaEMes(c.vencimento)}</TableCell>
                  <TableCell className="max-w-56">
                    <span className="block truncate font-medium">{c.fornecedor ?? c.categoria}</span>
                    {c.fornecedor && <span className="block truncate text-xs text-muted-foreground">{c.categoria}</span>}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-semibold tabular-nums whitespace-nowrap",
                      c.natureza === "receber" ? "text-success" : "text-destructive",
                    )}
                  >
                    {c.natureza === "receber" ? "+" : "−"} {formatarReais(c.valor)}
                  </TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-tile-foreground",
                        c.venceHoje ? "bg-tile-yellow" : "bg-tile-blue",
                      )}
                    >
                      {c.venceHoje ? "Vence hoje" : "A vencer"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Link href={c.href} className={buttonVariants({ size: "sm" })}>
                      Ver
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

const TOM: Record<TomDeAtencao, string> = {
  rosa: "bg-tile-pink text-tile-foreground hover:bg-tile-pink/80",
  claro: "bg-secondary text-secondary-foreground hover:bg-muted",
  escuro: "bg-primary text-primary-foreground hover:bg-primary/85",
};

/**
 * "Atenção" do dashboard do finora: o que pede ação hoje (vencido, vence hoje, esta semana), com as mesmas regras e os
 * mesmos links do quadro de ações (issue 19). Cada item só para quem abre a tela dele.
 */
export async function Atencao({ aba, hoje, pode }: { aba: Aba; hoje: string; pode: PodeVer }) {
  const [contas, repasse, pendencias, sincronizacoes] = await Promise.all([
    pode.contas ? contasEmAberto(aba, hoje) : undefined,
    pode.repasse ? lerRepasseDoMes(mesDe(hoje), aba) : undefined,
    pode.conferencia || pode.categorias ? contarPendenciasPorTipo() : undefined,
    pode.conferencia ? lerSaudeDasSincronizacoes() : undefined,
  ]);
  const itens = atencaoDoDia(
    distribuirAcoes({
      hoje,
      aba,
      corte: CORTE_DO_CARTAO_PROPRIO,
      contas,
      repasse,
      pendencias: pode.conferencia ? pendencias?.todas : undefined,
      semCategoria: pode.categorias ? pendencias?.semCategoria : undefined,
      sincronizacoesParadas: sincronizacoes?.paradas,
    }),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-xl font-medium">Atenção</CardTitle>
        <CardDescription>Vencido, vence hoje e esta semana. Clique para abrir já filtrado.</CardDescription>
      </CardHeader>
      <CardContent>
        {itens.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleCheck className="size-4 text-success" aria-hidden />
            Tudo em dia.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {itens.map((i) => (
              <li key={i.chave}>
                <Link
                  href={i.href}
                  className={cn(
                    "block rounded-2xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    TOM[i.tom],
                  )}
                >
                  {i.titulo}
                  {i.texto && <span className="tabular-nums"> · {i.texto}</span>}
                  {i.detalhe && <span className="mt-0.5 block text-xs font-normal opacity-80">{i.detalhe}</span>}
                  {i.acimaDoCorte > 0 && (
                    <span className="mt-0.5 block text-xs font-normal opacity-80">
                      + {i.acimaDoCorte} {i.acimaDoCorte === 1 ? "conta" : "contas"} acima de {formatarReais(CORTE_DO_CARTAO_PROPRIO)} em
                      item próprio
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
