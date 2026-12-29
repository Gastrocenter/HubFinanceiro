import { Suspense } from "react";
import Link from "next/link";
import { Download, TriangleAlert } from "lucide-react";
import { hojeEmSaoPaulo } from "@/dominio/selecao";
import { exigirAcesso } from "@/lib/sessao";
import { PLANILHAS_DO_OMIE } from "@/omie/planilhas";
import { EsqueletoDeTela } from "@/components/esqueleto-de-tela";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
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
    <div className="mx-auto w-full min-w-0 max-w-5xl p-8">
      <h1 className="text-2xl font-semibold">Preparar Omie</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        O que o Hub já sabe, para a contabilidade montar os dois apps do Omie (um por unidade) antes do primeiro
        lançamento. Totais de {rotuloDoMes(mes)} até hoje. Nenhuma planilha traz dado de paciente.
      </p>

      {avisos.map((a) => (
        <Alert key={a.tipo} variant="atencao" className="mt-6">
          <TriangleAlert />
          <AlertTitle>Antes de baixar</AlertTitle>
          <AlertDescription>
            {a.aviso}{" "}
            {a.tipo === "categorias" && (
              <Link href="/cadastros/categorias" className="underline underline-offset-4">
                Abrir Categorias
              </Link>
            )}
          </AlertDescription>
        </Alert>
      ))}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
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
                <a href={`/cadastros/preparar-omie/${p.tipo}`} download className={buttonVariants({ size: "sm", variant: "outline" })}>
                  <Download aria-hidden />
                  Baixar planilha
                </a>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted-foreground">
        Fornecedores e médicos saem no modelo oficial do Omie (xlsx), com os códigos de integração que a clínica já usa
        (F### e M###); um cadastro novo recebe o próximo número, e o código não muda entre downloads. As outras abrem no
        Excel, separadas por ponto e vírgula. Cada download fica no log de auditoria com o seu usuário.
      </p>
    </div>
  );
}

export default function PrepararOmie() {
  return (
    <Suspense fallback={<EsqueletoDeTela filtros={false} />}>
      <Conteudo />
    </Suspense>
  );
}
