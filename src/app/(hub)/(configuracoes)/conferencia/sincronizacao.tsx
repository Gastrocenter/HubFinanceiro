import { ChevronDown } from "lucide-react";
import { nomeDaEmpresa } from "@/conferencia/nome-da-empresa";
import type { StatusDaRota } from "@/conferencia/status-das-sincronizacoes";
import { formatarDataHora } from "@/dominio/formatar-data";
import { formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { Status } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROTA_CONTAS } from "@/contas/normalizar";
import { ROTA_REPASSES } from "@/repasse/normalizar";

export type Integridade = {
  empresa: string;
  job_id: number;
  rota: string;
  mes: string;
  concluido_em: string;
  linhas_bruto: number;
  linhas_hub: number;
  total_bruto: string;
  total_hub: string;
  titulos_bruto: number | null;
  titulos_hub: number | null;
  bate: boolean;
};

export const tipoDaExportacao = (rota: string) => (rota === ROTA_REPASSES ? "Repasses" : rota === ROTA_CONTAS ? "Contas a pagar e a receber" : "Receita");
/** "Omie: categorias" → "Categorias": a origem já é o título do cartão. */
const semPrefixo = (nome: string) => nome.replace(/^Omie: (.)/, (_, l: string) => l.toUpperCase());

function Origem({ titulo, rotas }: { titulo: string; rotas: StatusDaRota[] }) {
  const comProblema = rotas.filter((r) => r.parado || r.falhas > 0).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        <CardDescription>{comProblema === 0 ? "Tudo em dia" : `${comProblema} com problema`}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-border/60">
          {rotas.map((r) => (
            <li key={r.rota} className="flex flex-col gap-1 py-2 text-sm">
              <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span>{semPrefixo(r.nome)}</span>
                <span className="flex items-center gap-2 text-muted-foreground tabular-nums">
                  {r.parado ? <Status tom="erro">parada</Status> : r.falhas > 0 && <Status tom="atencao">falhou depois</Status>}
                  {formatarDataHora(r.ultimaConclusao)}
                </span>
              </span>
              {(r.parado || r.falhas > 0) && r.ultimoErro && <span className="text-xs break-words text-muted-foreground">{r.ultimoErro.slice(0, 200)}</span>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function TabelaDeIntegridade({ linhas }: { linhas: Integridade[] }) {
  return (
    <div className="overflow-hidden rounded-[20px] bg-card px-1">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Dados</TableHead>
            <TableHead>Mês</TableHead>
            <TableHead className="text-right">No ProDoctor</TableHead>
            <TableHead className="text-right">No Hub</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((i) => (
            <TableRow key={i.job_id}>
              <TableCell>{tipoDaExportacao(i.rota)}</TableCell>
              <TableCell>{rotuloDoMes(i.mes)}</TableCell>
              {([[i.total_bruto, i.linhas_bruto, i.titulos_bruto], [i.total_hub, i.linhas_hub, i.titulos_hub]] as const).map(([total, linhas, titulos], n) => (
                <TableCell key={n} className="text-right tabular-nums">
                  {formatarReais(total)}
                  <span className="block text-xs text-muted-foreground">
                    {linhas} linhas{titulos !== null && ` · ${titulos} títulos`}
                  </span>
                </TableCell>
              ))}
              <TableCell>{i.bate ? <Status tom="sucesso">igual</Status> : <Status tom="erro">diferente</Status>}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** De onde vêm os dados, quando chegaram e se batem com a origem. O que está certo fica resumido; o que não está, aberto. */
export function Sincronizacao({ status, integridade }: { status: StatusDaRota[]; integridade: Integridade[] }) {
  const origens = new Map<string, StatusDaRota[]>();
  for (const s of status) {
    const titulo = `${s.rota.startsWith("omie:") ? "Omie" : "ProDoctor"} · ${nomeDaEmpresa(s.empresa)}`;
    origens.set(titulo, [...(origens.get(titulo) ?? []), s]);
  }
  const diferentes = integridade.filter((i) => !i.bate);
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-heading text-lg font-medium">Última atualização</h2>
          <p className="text-sm text-muted-foreground">O Hub busca os dados todo dia. “Parada” é quando a última busca tem mais de um dia.</p>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
          {[...origens].map(([titulo, rotas]) => (
            <Origem key={titulo} titulo={titulo} rotas={rotas} />
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-heading text-lg font-medium">O Hub tem o mesmo que o ProDoctor?</h2>
          <p className="text-sm text-muted-foreground">
            {integridade.length === 0
              ? "Ainda não há mês para comparar."
              : diferentes.length === 0
                ? `Sim: as ${integridade.length} cargas dos últimos 119 dias têm o mesmo total e o mesmo número de linhas.`
                : `${diferentes.length} de ${integridade.length} cargas dos últimos 119 dias estão diferentes.`}
          </p>
        </div>
        {diferentes.length > 0 && <TabelaDeIntegridade linhas={diferentes} />}
        {integridade.length > 0 && (
          <Collapsible className="flex flex-col items-start gap-3">
            <CollapsibleTrigger asChild>
              <Button variant="outline" size="sm">
                Ver mês a mês
                <ChevronDown data-icon="inline-end" aria-hidden />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="w-full">
              <TabelaDeIntegridade linhas={integridade} />
            </CollapsibleContent>
          </Collapsible>
        )}
      </section>
    </div>
  );
}
