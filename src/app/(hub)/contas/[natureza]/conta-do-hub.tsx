"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { CampoDeEscolha } from "@/components/campo-de-escolha";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatarReais } from "@/dominio/formatar-reais";
import { MAXIMO_DE_PARCELAS, TIPOS_DE_FORNECEDOR, UNIDADES_DO_PLANO, type ContaDoHub } from "@/contas/conta-do-hub";
import { editarConta, excluirConta, lancarConta } from "./acoes";

/**
 * Conta a pagar lançada no Hub (issue 52, 22/12/2026). O formulário é controlado: o React limpa campos não controlados
 * depois da action, e o que a pessoa digitou se perderia num erro. A regra que vale é a do banco.
 */

export type ItemDoPlano = { codigo: string; nome: string; raiz: string; categoria: string | null };
export type OpcoesDaContaDoHub = { itens: ItemDoPlano[]; fornecedores: { nome: string; tipo: string }[] };

/** O valor exato ("1234.5") como a pessoa escreve ("1234,50"). */
const valorParaDigitar = (valor: string) => {
  const [inteiro, decimal = ""] = valor.split(".");
  return `${inteiro},${decimal.padEnd(2, "0")}`;
};

function Campos({ opcoes, inicial, parcelas }: { opcoes: OpcoesDaContaDoHub; inicial: ContaDoHub; parcelas: boolean }) {
  const id = useId();
  const [fornecedor, setFornecedor] = useState(inicial.fornecedor);
  const [tipo, setTipo] = useState<string>(inicial.tipo);
  const [descricao, setDescricao] = useState(inicial.descricao);
  const [documento, setDocumento] = useState(inicial.documento);
  const [raiz, setRaiz] = useState(inicial.item.split(".")[0] || "1");
  const [item, setItem] = useState(inicial.item);
  const [valor, setValor] = useState(inicial.valor ? valorParaDigitar(inicial.valor) : "");
  const [vencimento, setVencimento] = useState(inicial.vencimento);
  const [competencia, setCompetencia] = useState(inicial.competencia);
  const [quantas, setQuantas] = useState("1");

  const itens = opcoes.itens.filter((i) => i.raiz === raiz);
  const escolhido = opcoes.itens.find((i) => i.codigo === item);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field className="sm:col-span-2">
        <FieldLabel htmlFor={`${id}-fornecedor`}>Fornecedor</FieldLabel>
        <Input
          id={`${id}-fornecedor`}
          name="fornecedor"
          list={`${id}-fornecedores`}
          required
          maxLength={120}
          autoComplete="off"
          value={fornecedor}
          onChange={(e) => {
            setFornecedor(e.target.value);
            const conhecido = opcoes.fornecedores.find((f) => f.nome.toLowerCase() === e.target.value.trim().toLowerCase());
            if (conhecido) setTipo(conhecido.tipo);
          }}
        />
        <datalist id={`${id}-fornecedores`}>
          {opcoes.fornecedores.map((f) => (
            <option key={f.nome} value={f.nome} />
          ))}
        </datalist>
        <FieldDescription>Escolha um que já aparece nas contas ou escreva um novo. No envio, o Omie liga ou cria o cadastro.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-tipo`}>Tipo</FieldLabel>
        <input type="hidden" name="tipo" value={tipo} />
        <Select value={tipo} onValueChange={(v) => v && setTipo(v)}>
          <SelectTrigger id={`${id}-tipo`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {TIPOS_DE_FORNECEDOR.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-documento`}>Nº do documento (opcional)</FieldLabel>
        <Input id={`${id}-documento`} name="documento" maxLength={60} value={documento} onChange={(e) => setDocumento(e.target.value)} />
      </Field>
      <Field className="sm:col-span-2">
        <FieldLabel htmlFor={`${id}-descricao`}>Descrição</FieldLabel>
        <Input id={`${id}-descricao`} name="descricao" required maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-unidade`}>Unidade</FieldLabel>
        <Select
          value={raiz}
          onValueChange={(nova) => {
            if (!nova) return;
            setRaiz(nova);
            // O mesmo item na outra unidade, se existir: o nome é igual nas três raízes.
            const mesmo = opcoes.itens.find((i) => i.raiz === nova && i.nome === escolhido?.nome);
            setItem(mesmo?.codigo ?? "");
          }}
        >
          <SelectTrigger id={`${id}-unidade`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {UNIDADES_DO_PLANO.map((u) => (
              <SelectItem key={u.raiz} value={u.raiz}>
                {u.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-item`}>Item do plano</FieldLabel>
        <CampoDeEscolha
          id={`${id}-item`}
          name="item"
          valor={item}
          aoEscolher={setItem}
          opcoes={itens.map((i) => ({ valor: i.codigo, rotulo: i.nome, detalhe: i.categoria }))}
          vazio="Escolha o item"
          placeholder="Buscar item ou categoria"
        />
        <FieldDescription>
          {escolhido ? `Categoria: ${escolhido.categoria ?? "Sem categoria"}. ` : ""}A categoria, a linha do DRE e o Omie saem do item.
        </FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-valor`}>{parcelas ? "Valor total" : "Valor"}</FieldLabel>
        <Input
          id={`${id}-valor`}
          name="valor"
          required
          inputMode="decimal"
          placeholder="1.234,56"
          className="tabular-nums"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
      </Field>
      {parcelas && (
        <Field>
          <FieldLabel htmlFor={`${id}-parcelas`}>Parcelas</FieldLabel>
          <Input
            id={`${id}-parcelas`}
            name="parcelas"
            type="number"
            min={1}
            max={MAXIMO_DE_PARCELAS}
            required
            value={quantas}
            onChange={(e) => setQuantas(e.target.value)}
          />
          <FieldDescription>Uma por mês, a partir do vencimento. A última leva os centavos que sobram.</FieldDescription>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-vencimento`}>{parcelas && quantas !== "1" ? "Vencimento da 1ª parcela" : "Vencimento"}</FieldLabel>
        <Input id={`${id}-vencimento`} name="vencimento" type="date" required value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-competencia`}>Competência</FieldLabel>
        <Input id={`${id}-competencia`} name="competencia" type="date" required value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
        <FieldDescription>A data de entrada da conta, que o DRE por competência usa.</FieldDescription>
      </Field>
    </div>
  );
}

/** O botão "Nova conta" da tela de contas a pagar, para quem tem `lancar_despesa`. */
export function NovaConta({ opcoes, hoje }: { opcoes: OpcoesDaContaDoHub; hoje: string }) {
  const [aberto, setAberto] = useState(false);
  // Cada abertura começa limpa: a chave remonta os campos.
  const [vez, setVez] = useState(0);
  const vazia: ContaDoHub = { fornecedor: "", tipo: "Fornecedor", descricao: "", documento: "", item: "", valor: "", vencimento: "", competencia: hoje };
  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) setVez((n) => n + 1);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus data-icon="inline-start" aria-hidden />
          Nova conta
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <FormularioDeAcao acao={lancarConta} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Nova conta a pagar</DialogTitle>
            <DialogDescription>
              Para o que o ProDoctor não tem: aluguel, compras, serviços. A conta espera a aprovação de outra pessoa antes de ir ao
              Omie, e a baixa vem do Omie.
            </DialogDescription>
          </DialogHeader>
          <Campos key={vez} opcoes={opcoes} inicial={vazia} parcelas />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio>Lançar</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** Editar uma conta (uma parcela) do Hub. Abre pelo menu "⋯" da linha. */
export function EditarContaDoHub({ id, conta, numero, opcoes, aberto, setAberto }: {
  id: string; conta: ContaDoHub; numero: string; opcoes: OpcoesDaContaDoHub; aberto: boolean; setAberto: (v: boolean) => void;
}) {
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <FormularioDeAcao acao={editarConta} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Editar a conta {numero}</DialogTitle>
            <DialogDescription>Muda só esta conta (se for parcela, as outras ficam como estão). O antes e o depois vão para a auditoria.</DialogDescription>
          </DialogHeader>
          <input type="hidden" name="id" value={id} />
          {aberto && <Campos opcoes={opcoes} inicial={conta} parcelas={false} />}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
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

/** Excluir uma conta do Hub que nunca foi ao Omie, com confirmação. */
export function ExcluirContaDoHub({ id, numero, pessoa, valor, aberto, setAberto }: {
  id: string; numero: string; pessoa: string; valor: string; aberto: boolean; setAberto: (v: boolean) => void;
}) {
  return (
    <AlertDialog open={aberto} onOpenChange={setAberto}>
      <AlertDialogContent className="sm:max-w-lg">
        <FormularioDeAcao acao={excluirConta} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a conta {numero}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pessoa}, {formatarReais(valor)}. A conta some das telas e do DRE e não volta; o que ela era fica na auditoria. Se for
              parcela, as outras continuam.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input type="hidden" name="id" value={id} />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <BotaoDeEnvio variant="destructive">Excluir</BotaoDeEnvio>
          </AlertDialogFooter>
        </FormularioDeAcao>
      </AlertDialogContent>
    </AlertDialog>
  );
}
