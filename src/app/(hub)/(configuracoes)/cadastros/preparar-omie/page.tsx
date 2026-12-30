import { Suspense } from "react";
import Link from "next/link";
import { Download, TriangleAlert } from "lucide-react";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import { PLANILHAS_DO_OMIE } from "@/omie/planilhas";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CabecalhoDaTela, Tela } from "@/components/tela";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";
import { lerPlanilha, periodoDasPlanilhas } from "./dados";

async function Conteudo() {
  await exigirAcesso("preparar_omie");
  const hoje = hojeEmSaoPaulo();
  const { mes } = periodoDasPlanilhas(hoje);
  const planilhas = await Promise.all(PLANILHAS_DO_OMIE.map(async (p) => ({ ...p, conteudo: await lerPlanilha(p.tipo, hoje) })));
  const avisos = planilhas.flatMap((p) => (p.conteudo.aviso ? [{ tipo: p.tipo, aviso: p.conteudo.aviso }] : []));

  return (
    <Tela largura="leitura">
      <CabecalhoDaTela
        titulo="Preparar Omie"
        descricao={`Planilhas para a contabilidade montar os dois apps do Omie, um por unidade. Totais de ${rotuloDoMes(mes)} até hoje, sem dado de paciente.`}
      />

      {avisos.map((a) => (
        <Alert key={a.tipo} variant="atencao">
          <TriangleAlert />
          <AlertTitle>Antes de baixar</AlertTitle>
          <AlertDescription>
            {a.aviso}{" "}
            {a.tipo === "categorias" && (
              <Link href="/cadastros/categorias?mostrar=sem-categoria">
                Abrir Categorias
              </Link>
            )}
          </AlertDescription>
        </Alert>
      ))}

      <div className="grid gap-4 md:grid-cols-2">
        {planilhas.map((p) => (
          <Card key={p.tipo}>
            <CardHeader>
              <CardTitle className="text-base">{p.titulo}</CardTitle>
              <CardDescription>{p.ondeEntra}</CardDescription>
            </CardHeader>
            <CardContent className="mt-auto flex flex-col gap-3">
              {p.cuidado && <p className="text-xs text-muted-foreground">{p.cuidado}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm tabular-nums text-muted-foreground">
                  {p.conteudo.linhas.length} {p.conteudo.linhas.length === 1 ? "linha" : "linhas"}
                </span>
                {/* Um arquivo, não uma página: <a> sem pré-carregamento. Cada download vai para a auditoria. */}
                <Button asChild size="sm" variant="outline">
                  <a href={`/cadastros/preparar-omie/${p.tipo}`} download aria-label={`Baixar a planilha ${p.titulo}`}>
                    <Download data-icon="inline-start" aria-hidden />
                    Baixar planilha
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">
        O código de cada fornecedor e médico não muda de um download para o outro. Cada download fica na auditoria com o seu nome.
      </p>
    </Tela>
  );
}

export default function PrepararOmie() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} />}>
      <Conteudo />
    </Suspense>
  );
}
