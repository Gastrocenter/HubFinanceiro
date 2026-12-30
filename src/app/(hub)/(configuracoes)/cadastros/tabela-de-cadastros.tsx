"use client";

import { useId, useState, useTransition } from "react";
import { Ellipsis } from "lucide-react";
import { formatarDocumento, LIMITE_DA_RAZAO_SOCIAL } from "@/cadastros/documento";
import type { SinaisComSugestao } from "@/cadastros/sinais";
import type { UnidadeDoConvenio } from "@/cadastros/unidade-do-convenio";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { avisosPorToast, BotaoDeEnvio, executarAcao, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Status, type Tom } from "@/components/status";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import { definirRecebedorDoMedico, definirUnidadeDoConvenio, marcarSemUnidadeDeProposito, revisarCadastro } from "./acoes";

/** Uma linha do de-para pronta para a tela; a situação já vem decidida do servidor. */
export type LinhaDeCadastro = {
  id: number;
  nome: string;
  codigo: string;
  /** `null` é ativo e visto na última sincronização (sem etiqueta). */
  situacao: { tom: Tom; texto: string } | null;
  /** Só enquanto falta revisar. */
  sinais: SinaisComSugestao | null;
  revisado: boolean;
  medico: boolean | null;
  /** Só para convênio (issue 13). */
  unidade: UnidadeDoConvenio;
  /** Convênio sem unidade de propósito: não avisa. */
  naoSeAplica: boolean;
  /** Só para profissional: quem recebe o repasse no Omie, por CNPJ ou CPF (issues 25 e 47). */
  profissionalId?: number | null;
  recebedor?: { documento: string; nome: string } | null;
};

/** O CNPJ ou CPF de quem recebe o repasse: sem ele, o repasse do médico não pode ir ao Omie (issue 27). */
function QuemRecebe({ linha, aoFechar }: { linha: LinhaDeCadastro; aoFechar: () => void }) {
  const id = useId();
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={definirRecebedorDoMedico} aoConcluir={aoFechar} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Quem recebe o repasse de {linha.nome}</DialogTitle>
            <DialogDescription>É o fornecedor do repasse no Omie. Para apagar, deixe os dois campos vazios: o repasse deixa de ir ao Omie.</DialogDescription>
          </DialogHeader>
          <input type="hidden" name="profissional" value={linha.profissionalId ?? ""} />
          <Field>
            <FieldLabel htmlFor={`${id}-documento`}>CNPJ ou CPF</FieldLabel>
            <Input
              id={`${id}-documento`}
              name="documento"
              defaultValue={linha.recebedor ? formatarDocumento(linha.recebedor.documento) : ""}
              autoComplete="off"
              spellCheck={false}
            />
            <FieldDescription>O CNPJ da empresa ou do grupo (como a EquipeDoc), ou o CPF do médico.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-nome`}>Razão social ou nome completo</FieldLabel>
            <Input id={`${id}-nome`} name="nome" defaultValue={linha.recebedor?.nome ?? ""} maxLength={LIMITE_DA_RAZAO_SOCIAL} />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio>Salvar</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** Trocar quem é médico muda o ranking de Médicos: confirma antes. */
function MudarParaMedico({ linha, aoFechar }: { linha: LinhaDeCadastro; aoFechar: () => void }) {
  const vira = linha.medico !== true;
  return (
    <AlertDialog open onOpenChange={(v) => !v && aoFechar()}>
      <AlertDialogContent>
        <FormularioDeAcao acao={revisarCadastro} aoConcluir={aoFechar} className="flex flex-col gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle>{vira ? `${linha.nome} é médico?` : `${linha.nome} não é médico?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {vira ? "Entra no ranking de Médicos, e dá para informar quem recebe o repasse." : "Sai do ranking de Médicos."} Dá para voltar atrás aqui
              mesmo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input type="hidden" name="id" value={linha.id} />
          <input type="hidden" name="medico" value={vira ? "sim" : "nao"} />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <BotaoDeEnvio>{vira ? "Marcar como médico" : "Marcar como não médico"}</BotaoDeEnvio>
          </AlertDialogFooter>
        </FormularioDeAcao>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Falta revisar: as duas respostas à vista, com a sugerida em destaque. Já revisado: uma ação, ou o menu. */
function AcoesDoProfissional({ linha }: { linha: LinhaDeCadastro }) {
  const [janela, setJanela] = useState<"recebe" | "medico" | null>(null);
  const fechar = () => setJanela(null);
  if (!linha.revisado) {
    return (
      <FormularioDeAcao acao={revisarCadastro} className="flex flex-wrap gap-2 sm:justify-end">
        <input type="hidden" name="id" value={linha.id} />
        <BotaoDeEnvio name="medico" value="sim" size="sm" variant={linha.sinais?.sugestao === "medico" ? "default" : "outline"}>
          É médico
        </BotaoDeEnvio>
        <BotaoDeEnvio name="medico" value="nao" size="sm" variant={linha.sinais?.sugestao === "nao_medico" ? "default" : "outline"}>
          Não é médico
        </BotaoDeEnvio>
      </FormularioDeAcao>
    );
  }
  const podeReceber = linha.medico === true && !!linha.profissionalId;
  return (
    <div className="flex items-center gap-2 sm:justify-end">
      {podeReceber && !linha.recebedor && (
        <Button size="sm" variant="outline" onClick={() => setJanela("recebe")} aria-label={`Informar o CNPJ ou CPF de ${linha.nome}`}>
          Informar CNPJ ou CPF
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${linha.nome}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {podeReceber && linha.recebedor && <DropdownMenuItem onSelect={() => setJanela("recebe")}>Mudar quem recebe o repasse</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => setJanela("medico")}>{linha.medico ? "Marcar como não médico" : "Marcar como médico"}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {janela === "recebe" && <QuemRecebe linha={linha} aoFechar={fechar} />}
      {janela === "medico" && <MudarParaMedico linha={linha} aoFechar={fechar} />}
    </div>
  );
}

function RevisaoSimples({ linha }: { linha: LinhaDeCadastro }) {
  if (linha.revisado) return null;
  return (
    <FormularioDeAcao acao={revisarCadastro} className="flex sm:justify-end">
      <input type="hidden" name="id" value={linha.id} />
      <BotaoDeEnvio size="sm" variant="outline">
        Confirmar cadastro
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

/** O Radix não aceita item de valor vazio; para a ação, vazio é "sem unidade". */
const SEM_UNIDADE = "nenhuma";
const NAO_SE_APLICA = "nao-se-aplica";
const UNIDADES = [
  { valor: "stella", rotulo: ROTULO_DA_ABA.stella },
  { valor: "sabin", rotulo: ROTULO_DA_ABA.sabin },
  { valor: SEM_UNIDADE, rotulo: "Sem unidade" },
  { valor: NAO_SE_APLICA, rotulo: "Não se aplica" },
] as const;

const unidadeAtual = (l: LinhaDeCadastro) => l.unidade ?? (l.naoSeAplica ? NAO_SE_APLICA : SEM_UNIDADE);
const rotuloDaUnidade = (l: LinhaDeCadastro) => UNIDADES.find((u) => u.valor === unidadeAtual(l))!.rotulo;

/** Escolher já salva, e o aviso confirma. Trocar muda a aba dos procedimentos do convênio (issue 13). */
function EscolherUnidade({ linha }: { linha: LinhaDeCadastro }) {
  const [mudando, iniciar] = useTransition();
  const atual = unidadeAtual(linha);
  return (
    <Select
      value={atual}
      disabled={mudando}
      onValueChange={(valor) => {
        if (!valor || valor === atual) return;
        const f = new FormData();
        f.set("id", String(linha.id));
        if (valor !== NAO_SE_APLICA) f.set("unidade", valor === SEM_UNIDADE ? "" : valor);
        iniciar(() => executarAcao(valor === NAO_SE_APLICA ? marcarSemUnidadeDeProposito : definirUnidadeDoConvenio, f, avisosPorToast));
      }}
    >
      <SelectTrigger size="sm" className="w-44" aria-label={`Unidade de ${linha.nome}`}>
        <SelectValue>{rotuloDaUnidade(linha)}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper">
        {/* De quem já tem unidade, "Não se aplica" tiraria o dinheiro da aba: primeiro se escolhe "Sem unidade". */}
        {UNIDADES.filter((u) => u.valor !== NAO_SE_APLICA || linha.unidade === null).map((u) => (
          <SelectItem key={u.valor} value={u.valor}>
            {u.rotulo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Nome({ linha }: { linha: LinhaDeCadastro }) {
  return (
    <span className="flex min-w-48 flex-col items-start gap-1 whitespace-normal">
      <span className="font-medium">{linha.nome}</span>
      {linha.situacao && <Status tom={linha.situacao.tom}>{linha.situacao.texto}</Status>}
    </span>
  );
}

function Papel({ linha }: { linha: LinhaDeCadastro }) {
  if (linha.revisado) return <span>{linha.medico ? "Médico" : "Não é médico"}</span>;
  const s = linha.sinais;
  return (
    <span className="flex min-w-40 flex-col items-start gap-1 whitespace-normal">
      <Status tom="atencao">A revisar</Status>
      {s && (
        <span className="text-xs text-muted-foreground">
          {s.sugestao === "medico" ? "Parece médico: " : s.sugestao === "nao_medico" ? "Não parece médico: " : ""}
          {s.motivo[0].toLowerCase() + s.motivo.slice(1)}
          {s.procedimentos > 0 && ` · ${s.procedimentos} procedimentos em ${s.meses} ${s.meses === 1 ? "mês" : "meses"}`}
        </span>
      )}
    </span>
  );
}

function Recebedor({ linha }: { linha: LinhaDeCadastro }) {
  if (linha.medico !== true) return <span className="text-muted-foreground">Só para médicos</span>;
  if (!linha.recebedor) return <Status tom="atencao">Falta o CNPJ ou CPF</Status>;
  return (
    <span className="flex min-w-48 flex-col whitespace-normal">
      <span>{linha.recebedor.nome}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{formatarDocumento(linha.recebedor.documento)}</span>
    </span>
  );
}

const c = colunasDe<LinhaDeCadastro>();

const nome = c.accessor((l) => `${l.nome} ${l.codigo}`, {
  id: "nome",
  meta: { rotulo: "Nome" },
  header: ({ column }) => <DataTableColumnHeader column={column} titulo="Nome" />,
  cell: ({ row }) => <Nome linha={row.original} />,
});

const revisao = c.display({ id: "revisao", header: () => <span className="sr-only">Ações</span>, cell: ({ row }) => <RevisaoSimples linha={row.original} /> });

const COLUNAS = {
  profissional: c.columns([
    nome,
    c.accessor((l) => (l.revisado ? (l.medico ? "Médico" : "Não é médico") : `A revisar ${l.sinais?.motivo ?? ""}`), {
      id: "papel",
      meta: { rotulo: "É médico?" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="É médico?" />,
      cell: ({ row }) => <Papel linha={row.original} />,
    }),
    c.accessor((l) => (l.recebedor ? `${l.recebedor.nome} ${l.recebedor.documento}` : ""), {
      id: "recebedor",
      meta: { rotulo: "Quem recebe o repasse" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Quem recebe o repasse" />,
      cell: ({ row }) => <Recebedor linha={row.original} />,
    }),
    c.display({ id: "acoes", header: () => <span className="sr-only">Ações</span>, cell: ({ row }) => <AcoesDoProfissional linha={row.original} /> }),
  ]),
  convenio: c.columns([
    nome,
    c.accessor((l) => rotuloDaUnidade(l), {
      id: "unidade",
      meta: { rotulo: "Unidade" },
      header: ({ column }) => <DataTableColumnHeader column={column} titulo="Unidade" />,
      cell: ({ row }) => <EscolherUnidade linha={row.original} />,
    }),
    revisao,
  ]),
  unidade: c.columns([nome, revisao]),
};

function Cartao({ linha, tipo }: { linha: LinhaDeCadastro; tipo: keyof typeof COLUNAS }) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex items-start justify-between gap-2">
        <Nome linha={linha} />
        {tipo === "profissional" && linha.revisado && <AcoesDoProfissional linha={linha} />}
      </div>
      {tipo === "profissional" && (
        <>
          <Papel linha={linha} />
          {linha.medico === true && linha.recebedor && <Recebedor linha={linha} />}
          {!linha.revisado && <AcoesDoProfissional linha={linha} />}
        </>
      )}
      {tipo === "convenio" && <EscolherUnidade linha={linha} />}
      {tipo !== "profissional" && <RevisaoSimples linha={linha} />}
    </div>
  );
}

/** Marcar vários de uma vez: não muda dinheiro (eles já aparecem só em Todas) e dá para desfazer um por um. */
function BarraDosSemUnidade({ linhas, limpar }: { linhas: LinhaDeCadastro[]; limpar: () => void }) {
  if (linhas.length === 0) {
    return <p className="text-sm text-muted-foreground">Marque os convênios que não são de nenhuma unidade para resolver vários de uma vez.</p>;
  }
  return (
    <FormularioDeAcao
      acao={marcarSemUnidadeDeProposito}
      aoConcluir={limpar}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-accent px-4 py-2 text-sm"
    >
      {linhas.map((l) => (
        <input key={l.id} type="hidden" name="id" value={l.id} />
      ))}
      <span aria-live="polite">
        <b className="font-medium">
          {linhas.length} {linhas.length === 1 ? "convênio marcado" : "convênios marcados"}.
        </b>{" "}
        <span className="text-muted-foreground">Param de avisar e continuam só em Todas. Nenhum valor muda.</span>
      </span>
      <span className="flex items-center gap-2 sm:ml-auto">
        <Button type="button" variant="ghost" size="sm" onClick={limpar}>
          Limpar
        </Button>
        <BotaoDeEnvio size="sm">Não se aplica</BotaoDeEnvio>
      </span>
    </FormularioDeAcao>
  );
}

const semUnidade = (l: LinhaDeCadastro) => l.unidade === null && !l.naoSeAplica;

export function TabelaDeCadastros({
  linhas,
  tipo,
  filtros,
  vazio,
}: {
  linhas: LinhaDeCadastro[];
  tipo: keyof typeof COLUNAS;
  filtros: React.ReactNode;
  vazio: string;
}) {
  const emLote = tipo === "convenio" && linhas.some(semUnidade);
  return (
    <DataTable
      columns={COLUNAS[tipo]}
      data={linhas}
      getRowId={(l) => String(l.id)}
      busca={{ placeholder: "Buscar pelo nome" }}
      filtros={filtros}
      tamanhoPagina={25}
      selecionavel={emLote}
      podeSelecionar={semUnidade}
      barraDeSelecao={emLote ? (marcadas, limpar) => <BarraDosSemUnidade linhas={marcadas} limpar={limpar} /> : undefined}
      cartao={(l) => <Cartao linha={l} tipo={tipo} />}
      vazio={vazio}
    />
  );
}
