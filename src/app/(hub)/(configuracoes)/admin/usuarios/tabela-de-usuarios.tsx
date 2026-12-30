"use client";

import { useMemo, useState } from "react";
import { Ellipsis, UserPlus } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { colunasDe, DataTable, DataTableColumnHeader } from "@/components/data-table";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Status, type Tom } from "@/components/status";
import type { Perfil } from "@/dominio/permissoes";
import {
  NOME_MAXIMO,
  PERFIS,
  SENHA_MINIMA,
  bloqueioDeExclusao,
  bloqueioDeUltimoAdmin,
  nomeDoUsuario,
  rotuloDoPerfil,
  type EstadoDoUsuario,
  type ModoDeCriacao,
  type UsuarioComPerfis,
} from "@/admin/usuarios";
import { criarUsuario, desativarUsuario, excluirUsuario, renomearUsuario, salvarPerfis } from "./acoes";

/** A lista já formatada no servidor: data não atravessa a fronteira como `Date` sem motivo. */
export type UsuarioNaTela = UsuarioComPerfis & {
  estado: EstadoDoUsuario;
  ultimoAcesso: string | null;
};

const ESTADO: Record<EstadoDoUsuario, { texto: string; tom: Tom; explica: string | null }> = {
  ativo: { texto: "Com acesso", tom: "sucesso", explica: null },
  desativado: { texto: "Desativado", tom: "neutro", explica: "Não abre nenhuma tela" },
  "sem-perfil": { texto: "Sem perfil", tom: "atencao", explica: "Entra, mas não abre nenhuma tela" },
};

const alternar = (lista: readonly Perfil[], perfil: Perfil): Perfil[] =>
  lista.includes(perfil) ? lista.filter((p) => p !== perfil) : [...lista, perfil];

function CaixasDePerfil({ marcados, aoMudar }: { marcados: readonly Perfil[]; aoMudar: (novos: Perfil[]) => void }) {
  return (
    <div className="flex flex-col gap-3">
      {PERFIS.map((p) => (
        <Label key={p.valor} className="flex items-start gap-2 font-normal">
          <Checkbox
            name="perfis"
            value={p.valor}
            checked={marcados.includes(p.valor)}
            onCheckedChange={() => aoMudar(alternar(marcados, p.valor))}
            className="mt-0.5"
          />
          <span>
            {p.rotulo}
            <span className="block text-xs text-muted-foreground">{p.descricao}</span>
          </span>
        </Label>
      ))}
    </div>
  );
}

/** Diálogo de trocar os perfis de um usuário que já existe (é também por onde se reativa). */
function EditarPerfis({ usuario, usuarios, aoFechar }: { usuario: UsuarioNaTela; usuarios: readonly UsuarioNaTela[]; aoFechar: () => void }) {
  const [marcados, setMarcados] = useState<Perfil[]>([...usuario.perfis]);
  const bloqueio = bloqueioDeUltimoAdmin(usuarios, usuario.usuarioId, marcados);
  const mudou = marcados.length !== usuario.perfis.length || marcados.some((p) => !usuario.perfis.includes(p));

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={salvarPerfis} aoConcluir={aoFechar} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Perfis de {nomeDoUsuario(usuario)}</DialogTitle>
            <DialogDescription>
              O perfil decide que telas a pessoa abre. Com mais de um, ela abre as de todos. A mudança vale na hora.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="usuarioId" value={usuario.usuarioId} />
          <CaixasDePerfil marcados={marcados} aoMudar={setMarcados} />
          {bloqueio && <p className="text-sm text-destructive">{bloqueio}</p>}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={!mudou || bloqueio !== null}>Salvar perfis</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** Tira o acesso agora, sem apagar o login. */
function DesativarAcesso({ usuario, aoFechar }: { usuario: UsuarioNaTela; aoFechar: () => void }) {
  return (
    <AlertDialog open onOpenChange={(v) => !v && aoFechar()}>
      <AlertDialogContent>
        <FormularioDeAcao acao={desativarUsuario} aoConcluir={aoFechar} className="flex flex-col gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar o acesso de {nomeDoUsuario(usuario)}?</AlertDialogTitle>
            <AlertDialogDescription>
              A pessoa deixa de abrir as telas na hora. Para voltar, é só dar um perfil a ela de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input type="hidden" name="usuarioId" value={usuario.usuarioId} />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <BotaoDeEnvio variant="destructive">Desativar acesso</BotaoDeEnvio>
          </AlertDialogFooter>
        </FormularioDeAcao>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Excluir de vez. Para confirmar, a pessoa digita o e-mail de quem sai: é a ação que não tem volta pela tela. Quando
 * não pode (a si mesmo, último admin), o diálogo explica o motivo.
 */
function ExcluirUsuario({
  usuario,
  usuarios,
  meuId,
  aoFechar,
}: {
  usuario: UsuarioNaTela;
  usuarios: readonly UsuarioNaTela[];
  meuId: string;
  aoFechar: () => void;
}) {
  const [confirmacao, setConfirmacao] = useState("");
  const bloqueio = bloqueioDeExclusao(usuarios, usuario.usuarioId, meuId);

  return (
    <AlertDialog open onOpenChange={(v) => !v && aoFechar()}>
      <AlertDialogContent>
        <FormularioDeAcao acao={excluirUsuario} aoConcluir={aoFechar} className="flex flex-col gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle>{bloqueio ? `Não dá para excluir ${nomeDoUsuario(usuario)}` : `Excluir ${nomeDoUsuario(usuario)}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {bloqueio ??
                "A pessoa perde o acesso na hora e o login deixa de existir. O que ela fez continua na auditoria. Não dá para desfazer: para voltar, só criando um usuário novo."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <input type="hidden" name="usuarioId" value={usuario.usuarioId} />
          {!bloqueio && (
            <Field>
              <FieldLabel htmlFor={`confirmar-${usuario.usuarioId}`}>
                <span>
                  Para confirmar, digite <span className="font-semibold break-all">{usuario.email}</span>
                </span>
              </FieldLabel>
              <Input
                id={`confirmar-${usuario.usuarioId}`}
                autoComplete="off"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
              />
            </Field>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">{bloqueio ? "Fechar" : "Cancelar"}</AlertDialogCancel>
            {!bloqueio && (
              <BotaoDeEnvio variant="destructive" disabled={confirmacao.trim().toLowerCase() !== usuario.email}>
                Excluir usuário
              </BotaoDeEnvio>
            )}
          </AlertDialogFooter>
        </FormularioDeAcao>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Dá ou troca o nome: é como o Hub chama a pessoa na lista, no menu e na auditoria. */
function EditarNome({ usuario, aoFechar }: { usuario: UsuarioNaTela; aoFechar: () => void }) {
  const [nome, setNome] = useState(usuario.nome ?? "");

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={renomearUsuario} aoConcluir={aoFechar} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Nome de {usuario.email}</DialogTitle>
            <DialogDescription>É como o Hub mostra a pessoa na lista, no menu e na auditoria. O e-mail de login não muda.</DialogDescription>
          </DialogHeader>
          <input type="hidden" name="usuarioId" value={usuario.usuarioId} />
          <Field>
            <FieldLabel htmlFor={`nome-${usuario.usuarioId}`}>Nome</FieldLabel>
            <Input
              id={`nome-${usuario.usuarioId}`}
              name="nome"
              required
              minLength={2}
              maxLength={NOME_MAXIMO}
              autoComplete="off"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={nome.trim().length < 2 || nome.trim() === (usuario.nome ?? "")}>Salvar nome</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** Diálogo de novo usuário: convite por e-mail (padrão) ou senha provisória entregue por fora. */
export function NovoUsuario() {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [modo, setModo] = useState<ModoDeCriacao>("convite");
  const [senha, setSenha] = useState("");
  const [perfis, setPerfis] = useState<Perfil[]>([]);

  const trocarAbertura = (v: boolean) => {
    setAberto(v);
    if (v) {
      setNome("");
      setEmail("");
      setModo("convite");
      setSenha("");
      setPerfis([]);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={trocarAbertura}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus data-icon="inline-start" />
          Novo usuário
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={criarUsuario} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Novo usuário do Hub</DialogTitle>
            <DialogDescription>
              Sem nenhum perfil, a pessoa entra mas não abre nenhuma tela. Dá para escolher depois.
            </DialogDescription>
          </DialogHeader>

          <Field>
            <FieldLabel htmlFor="nome-do-novo-usuario">Nome</FieldLabel>
            <Input
              id="nome-do-novo-usuario"
              name="nome"
              required
              minLength={2}
              maxLength={NOME_MAXIMO}
              autoComplete="off"
              placeholder="Ex.: Raíssa Souza"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
            <FieldDescription>É como o Hub mostra a pessoa. Para entrar, ela usa o e-mail.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="email-do-novo-usuario">E-mail</FieldLabel>
            <Input
              id="email-do-novo-usuario"
              name="email"
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Como definir a senha</legend>
            <RadioGroup name="modo" value={modo} onValueChange={(v) => setModo(v as ModoDeCriacao)}>
              <Label className="flex items-start gap-2 font-normal">
                <RadioGroupItem value="convite" className="mt-0.5" />
                <span>
                  Convidar por e-mail
                  <span className="block text-xs text-muted-foreground">A pessoa recebe o link e define a senha.</span>
                </span>
              </Label>
              <Label className="flex items-start gap-2 font-normal">
                <RadioGroupItem value="senha" className="mt-0.5" />
                <span>
                  Criar com senha
                  <span className="block text-xs text-muted-foreground">
                    Para quando o e-mail não chega. Você entrega a senha à pessoa.
                  </span>
                </span>
              </Label>
            </RadioGroup>
          </fieldset>

          {modo === "senha" && (
            <Field>
              <FieldLabel htmlFor="senha-do-novo-usuario">Senha provisória</FieldLabel>
              <Input
                id="senha-do-novo-usuario"
                name="senha"
                type="password"
                required
                minLength={SENHA_MINIMA}
                autoComplete="new-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
              <FieldDescription>Pelo menos {SENHA_MINIMA} caracteres.</FieldDescription>
            </Field>
          )}

          <fieldset>
            <legend className="mb-2 text-sm font-medium">O que a pessoa pode abrir</legend>
            <CaixasDePerfil marcados={perfis} aoMudar={setPerfis} />
          </fieldset>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio disabled={email.trim() === "" || nome.trim().length < 2}>{modo === "convite" ? "Convidar" : "Criar"}</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

type Abrindo = "nome" | "perfis" | "desativar" | "excluir" | null;

/** Uma ação à vista só para quem está sem acesso; o resto fica no "⋯" da linha. */
function AcoesDoUsuario({ usuario, usuarios, meuId }: { usuario: UsuarioNaTela; usuarios: readonly UsuarioNaTela[]; meuId: string }) {
  const [abrindo, setAbrindo] = useState<Abrindo>(null);
  const fechar = () => setAbrindo(null);
  const ativo = usuario.estado === "ativo";
  return (
    <div className="flex items-center justify-end gap-1">
      {!ativo && (
        <Button size="sm" variant="outline" onClick={() => setAbrindo("perfis")}>
          Dar acesso
        </Button>
      )}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Mais ações para ${nomeDoUsuario(usuario)}`}>
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setAbrindo("perfis")}>Mudar os perfis</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setAbrindo("nome")}>{usuario.nome ? "Mudar o nome" : "Dar um nome"}</DropdownMenuItem>
          <DropdownMenuSeparator />
          {ativo && <DropdownMenuItem onSelect={() => setAbrindo("desativar")}>Desativar o acesso</DropdownMenuItem>}
          <DropdownMenuItem variant="destructive" onSelect={() => setAbrindo("excluir")}>
            Excluir usuário
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {abrindo === "nome" && <EditarNome usuario={usuario} aoFechar={fechar} />}
      {abrindo === "perfis" && <EditarPerfis usuario={usuario} usuarios={usuarios} aoFechar={fechar} />}
      {abrindo === "desativar" && <DesativarAcesso usuario={usuario} aoFechar={fechar} />}
      {abrindo === "excluir" && <ExcluirUsuario usuario={usuario} usuarios={usuarios} meuId={meuId} aoFechar={fechar} />}
    </div>
  );
}

function Pessoa({ u, meuId }: { u: UsuarioNaTela; meuId: string }) {
  return (
    <span className="block min-w-0">
      <span className="font-medium">{nomeDoUsuario(u)}</span>
      {u.usuarioId === meuId && <span className="text-muted-foreground"> (você)</span>}
      {u.nome && <span className="block break-all text-muted-foreground">{u.email}</span>}
    </span>
  );
}

function Acesso({ u }: { u: UsuarioNaTela }) {
  const estado = ESTADO[u.estado];
  return (
    <span className="flex flex-col items-start gap-1">
      {u.estado === "ativo" ? (
        <span className="flex flex-wrap gap-1">
          {u.perfis.map((p) => (
            <Badge key={p} variant="outline">
              {rotuloDoPerfil(p)}
            </Badge>
          ))}
        </span>
      ) : (
        <Status tom={estado.tom}>{estado.texto}</Status>
      )}
      {estado.explica && <span className="text-xs text-muted-foreground">{estado.explica}</span>}
    </span>
  );
}

const c = colunasDe<UsuarioNaTela>();

export function TabelaDeUsuarios({ usuarios, meuId }: { usuarios: UsuarioNaTela[]; meuId: string }) {
  const colunas = useMemo(
    () =>
      c.columns([
        c.accessor((u) => nomeDoUsuario(u), {
          id: "pessoa",
          meta: { rotulo: "Pessoa" },
          header: ({ column }) => <DataTableColumnHeader column={column} titulo="Pessoa" />,
          cell: ({ row }) => <Pessoa u={row.original} meuId={meuId} />,
        }),
        c.display({ id: "acesso", meta: { rotulo: "O que pode abrir" }, header: "O que pode abrir", cell: ({ row }) => <Acesso u={row.original} /> }),
        c.display({
          id: "ultimo",
          meta: { rotulo: "Último acesso" },
          header: "Último acesso",
          cell: ({ row }) => <span className="whitespace-nowrap text-muted-foreground tabular-nums">{row.original.ultimoAcesso ?? "Nunca entrou"}</span>,
        }),
        c.display({
          id: "acoes",
          meta: { alinhar: "direita" },
          header: () => <span className="sr-only">Ações</span>,
          cell: ({ row }) => <AcoesDoUsuario usuario={row.original} usuarios={usuarios} meuId={meuId} />,
        }),
      ]),
    [usuarios, meuId],
  );
  return (
    <DataTable
      columns={colunas}
      data={usuarios}
      getRowId={(u) => u.usuarioId}
      tamanhoPagina={false}
      cartao={(u) => (
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-2">
            <Pessoa u={u} meuId={meuId} />
            <AcoesDoUsuario usuario={u} usuarios={usuarios} meuId={meuId} />
          </div>
          <Acesso u={u} />
          <span className="text-xs text-muted-foreground">{u.ultimoAcesso ? `Último acesso: ${u.ultimoAcesso}` : "Nunca entrou"}</span>
        </div>
      )}
      vazio="Nenhum usuário ainda. Convide a primeira pessoa em Novo usuário."
    />
  );
}
