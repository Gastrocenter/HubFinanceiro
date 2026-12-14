"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatarDocumento, LIMITE_DA_RAZAO_SOCIAL } from "@/cadastros/documento";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { Status, type Tom } from "@/components/status";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import type { SinaisComSugestao } from "@/cadastros/sinais";
import type { UnidadeDoConvenio } from "@/cadastros/unidade-do-convenio";
import { ROTULO_DA_ABA } from "@/dominio/selecao";
import { definirRecebedorDoMedico, definirUnidadeDoConvenio, revisarCadastro } from "./acoes";

/** Uma linha do de-para pronta para a tela; a situação já vem decidida do servidor. */
export type LinhaDeCadastro = {
  id: number;
  nome: string;
  codigo: string;
  /** `null` é ativo e visto na última sincronização (sem etiqueta). */
  situacao: { tom: Tom; texto: string } | null;
  sinais: SinaisComSugestao | null;
  revisado: boolean;
  medico: boolean | null;
  /** Só para convênio (issue 13). */
  unidade: UnidadeDoConvenio;
  /** Só para profissional: quem recebe o repasse no Omie, por CNPJ ou CPF (issues 25 e 47). */
  profissionalId?: number | null;
  recebedor?: { documento: string; nome: string } | null;
};

/** O CNPJ ou CPF de quem recebe o repasse: sem ele, o repasse do médico não pode ir ao Omie (issue 27). */
function RecebedorDoMedico({ linha }: { linha: LinhaDeCadastro }) {
  const [aberto, setAberto] = useState(false);
  if (linha.medico !== true || !linha.profissionalId) return <span className="text-muted-foreground/70">—</span>;
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <div className="flex min-w-40 flex-col items-start gap-1 text-xs whitespace-normal">
        {linha.recebedor ? (
          <>
            <span className="font-mono">{formatarDocumento(linha.recebedor.documento)}</span>
            <span className="text-muted-foreground">{linha.recebedor.nome}</span>
          </>
        ) : (
          <Status tom="atencao">Sem CNPJ ou CPF</Status>
        )}
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" aria-label={`CNPJ ou CPF de ${linha.nome}`}>
            {linha.recebedor ? "Trocar" : "Cadastrar"}
          </Button>
        </DialogTrigger>
      </div>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={definirRecebedorDoMedico} aoConcluir={() => setAberto(false)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Quem recebe o repasse</DialogTitle>
            <DialogDescription>
              {linha.nome}. Use o CNPJ da empresa (ou do grupo, como a EquipeDoc) ou o CPF do médico. É o fornecedor do repasse no Omie. Deixe os dois campos vazios para apagar.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="profissional" value={linha.profissionalId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`documento-${linha.id}`}>CNPJ ou CPF</Label>
            <Input
              id={`documento-${linha.id}`}
              name="documento"
              defaultValue={linha.recebedor ? formatarDocumento(linha.recebedor.documento) : ""}
              placeholder="00.000.000/0000-00 ou 000.000.000-00"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`razao-${linha.id}`}>Razão social ou nome completo</Label>
            <Input id={`razao-${linha.id}`} name="nome" defaultValue={linha.recebedor?.nome ?? ""} maxLength={LIMITE_DA_RAZAO_SOCIAL} />
          </div>
          <p className="text-xs text-muted-foreground">O número é conferido pelos dígitos verificadores. A mudança fica no log de auditoria com o seu usuário; o CPF aparece lá com parte escondida.</p>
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

function Sinais({ sinais }: { sinais: SinaisComSugestao | null }) {
  if (!sinais) return <span className="text-muted-foreground/70">—</span>;
  const rotulo = sinais.sugestao === "medico" ? "Médico" : sinais.sugestao === "nao_medico" ? "Não é médico" : "Revisar";
  const tom: Tom = sinais.sugestao === "medico" ? "info" : sinais.sugestao === "nao_medico" ? "neutro" : "atencao";
  return (
    <div className="flex min-w-56 flex-col gap-1 text-xs whitespace-normal">
      <Status tom={tom} className="w-fit">{rotulo}</Status>
      <p className="text-muted-foreground">{sinais.motivo}</p>
      <p className="text-muted-foreground">
        {sinais.procedimentos} procedimentos em {sinais.meses} meses
      </p>
    </div>
  );
}

function RevisaoDeProfissional({ linha }: { linha: LinhaDeCadastro }) {
  return (
    <FormularioDeAcao acao={revisarCadastro} className="flex items-center gap-2">
      <input type="hidden" name="id" value={linha.id} />
      {linha.revisado && (
        <span className="text-xs text-muted-foreground">{linha.medico ? "Médico" : "Não é médico"}</span>
      )}
      <BotaoDeEnvio
        name="medico"
        value="sim"
        size="sm"
        variant={linha.revisado && linha.medico === true ? "default" : "outline"}
        aria-pressed={linha.revisado && linha.medico === true}
      >
        É médico
      </BotaoDeEnvio>
      <BotaoDeEnvio
        name="medico"
        value="nao"
        size="sm"
        variant={linha.revisado && linha.medico === false ? "default" : "outline"}
        aria-pressed={linha.revisado && linha.medico === false}
      >
        Não é médico
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

function RevisaoSimples({ linha }: { linha: LinhaDeCadastro }) {
  if (linha.revisado) return <Status tom="sucesso">Confirmado</Status>;
  return (
    <FormularioDeAcao acao={revisarCadastro}>
      <input type="hidden" name="id" value={linha.id} />
      <BotaoDeEnvio size="sm" variant="outline">
        Confirmar
      </BotaoDeEnvio>
    </FormularioDeAcao>
  );
}

const OPCOES_DE_UNIDADE = [
  { valor: "stella", rotulo: ROTULO_DA_ABA.stella },
  { valor: "sabin", rotulo: ROTULO_DA_ABA.sabin },
  { valor: "", rotulo: "Sem unidade" },
] as const;

/** A unidade do convênio, com a escolhida marcada. Trocar audita e muda a aba dos procedimentos dele (issue 13). */
function UnidadeDoConvenioNaTabela({ linha }: { linha: LinhaDeCadastro }) {
  const atual = linha.unidade ?? "";
  return (
    <FormularioDeAcao acao={definirUnidadeDoConvenio} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={linha.id} />
      {linha.unidade === null && <Status tom="atencao">Sem unidade</Status>}
      {OPCOES_DE_UNIDADE.filter((o) => o.valor !== "" || linha.unidade !== null).map((o) => (
        <BotaoDeEnvio
          key={o.valor}
          name="unidade"
          value={o.valor}
          size="sm"
          variant={o.valor === atual ? "default" : "outline"}
          aria-pressed={o.valor === atual}
        >
          {o.rotulo}
        </BotaoDeEnvio>
      ))}
    </FormularioDeAcao>
  );
}

const c = colunasDe<LinhaDeCadastro>();

const nome = c.accessor("nome", {
  meta: { rotulo: "Nome" },
  header: ({ column }) => <DataTableColumnHeader column={column} titulo="Nome" />,
  cell: ({ getValue }) => <span className="block min-w-48 whitespace-normal">{getValue()}</span>,
});
const codigo = c.accessor("codigo", {
  meta: { rotulo: "Código" },
  header: "Código",
  enableSorting: false,
  cell: ({ getValue }) => <span className="font-mono text-xs text-muted-foreground">{getValue()}</span>,
});
const situacao = c.accessor((l) => l.situacao?.texto ?? "Ativo", {
  id: "situacao",
  meta: { rotulo: "Situação" },
  header: ({ column }) => <DataTableColumnHeader column={column} titulo="Situação" />,
  cell: ({ row }) => {
    const s = row.original.situacao;
    return s ? <Status tom={s.tom}>{s.texto}</Status> : <span className="text-xs text-muted-foreground">Ativo</span>;
  },
});

const colunasDeProfissional = c.columns([
  nome,
  codigo,
  situacao,
  c.accessor((l) => (l.sinais ? `${l.sinais.motivo} ${l.sinais.especialidades.join(" ")}` : ""), {
    id: "sugestao",
    meta: { rotulo: "Sugestão" },
    header: "Sugestão",
    enableSorting: false,
    cell: ({ row }) => <Sinais sinais={row.original.sinais} />,
  }),
  c.display({ id: "revisao", header: "Revisão", enableHiding: false, cell: ({ row }) => <RevisaoDeProfissional linha={row.original} /> }),
  c.accessor((l) => (l.recebedor ? `${l.recebedor.documento} ${l.recebedor.nome}` : ""), {
    id: "recebedor",
    meta: { rotulo: "CNPJ ou CPF (repasse)" },
    header: "CNPJ ou CPF (repasse)",
    enableSorting: false,
    cell: ({ row }) => <RecebedorDoMedico linha={row.original} />,
  }),
]);

const colunasDeConvenio = c.columns([
  nome,
  codigo,
  situacao,
  c.accessor((l) => (l.unidade ? ROTULO_DA_ABA[l.unidade] : "Sem unidade"), {
    id: "unidade",
    meta: { rotulo: "Unidade" },
    header: ({ column }) => <DataTableColumnHeader column={column} titulo="Unidade" />,
    cell: ({ row }) => <UnidadeDoConvenioNaTabela linha={row.original} />,
  }),
  c.display({ id: "revisao", header: "Revisão", enableHiding: false, cell: ({ row }) => <RevisaoSimples linha={row.original} /> }),
]);

const colunasSimples = c.columns([
  nome,
  codigo,
  situacao,
  c.display({ id: "revisao", header: "Revisão", enableHiding: false, cell: ({ row }) => <RevisaoSimples linha={row.original} /> }),
]);

const COLUNAS = { profissional: colunasDeProfissional, convenio: colunasDeConvenio, unidade: colunasSimples };

export function TabelaDeCadastros({ linhas, tipo }: { linhas: LinhaDeCadastro[]; tipo: keyof typeof COLUNAS }) {
  return (
    <DataTable
      className="mt-3"
      columns={COLUNAS[tipo]}
      data={linhas}
      getRowId={(l) => String(l.id)}
      busca={{ placeholder: "Buscar nome, código ou especialidade…" }}
      tamanhoPagina={25}
      vazio="Nenhum cadastro com esse texto."
    />
  );
}
