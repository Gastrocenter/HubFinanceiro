"use client";

import { useState } from "react";
import { Trash2, UserPlus, Users } from "lucide-react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { Vazio } from "@/components/vazio";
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

const ESTADO: Record<EstadoDoUsuario, { texto: string; variant: "secondary" | "outline" | "destructive"; dica: string }> = {
  ativo: { texto: "Ativo", variant: "secondary", dica: "Entra no Hub com os perfis abaixo." },
  desativado: { texto: "Desativado", variant: "outline", dica: "O login existe, mas nenhum perfil está ligado: cai em /sem-acesso." },
  "sem-perfil": { texto: "Sem perfil", variant: "destructive", dica: "O login existe e nunca teve perfil: cai em /sem-acesso." },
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
function EditarPerfis({
  usuario,
  usuarios,
  rotulo = "Perfis",
}: {
  usuario: UsuarioNaTela;
  usuarios: readonly UsuarioNaTela[];
  rotulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [marcados, setMarcados] = useState<Perfil[]>([...usuario.perfis]);
  const bloqueio = bloqueioDeUltimoAdmin(usuarios, usuario.usuarioId, marcados);
  const mudou = marcados.length !== usuario.perfis.length || marcados.some((p) => !usuario.perfis.includes(p));

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) setMarcados([...usuario.perfis]);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={usuario.estado === "ativo" ? "outline" : "default"} size="sm">
          {rotulo}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={salvarPerfis} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Perfis de {nomeDoUsuario(usuario)}</DialogTitle>
            <DialogDescription>
              Desmarcar todos tira o acesso na hora — o login continua, mas cai em /sem-acesso. Toda mudança fica na
              auditoria.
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

/** Tire o acesso agora, sem apagar o login: a pessoa cai em /sem-acesso no próximo clique. */
function DesativarAcesso({ usuario }: { usuario: UsuarioNaTela }) {
  const [aberto, setAberto] = useState(false);

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Desativar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={desativarUsuario} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Desativar o acesso de {nomeDoUsuario(usuario)}?</DialogTitle>
            <DialogDescription>
              O login continua existindo, mas a pessoa perde o acesso na hora e os perfis ficam desligados. Você pode
              reativar depois escolhendo os perfis de novo.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="usuarioId" value={usuario.usuarioId} />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio variant="destructive">Desativar acesso</BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Excluir de vez. Para confirmar, a pessoa digita o e-mail de quem sai: é a ação que não tem volta pela tela. Quando
 * não pode (a si mesmo, último admin), o botão continua lá e o diálogo explica o motivo.
 */
function ExcluirUsuario({ usuario, usuarios, meuId }: { usuario: UsuarioNaTela; usuarios: readonly UsuarioNaTela[]; meuId: string }) {
  const [aberto, setAberto] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const bloqueio = bloqueioDeExclusao(usuarios, usuario.usuarioId, meuId);

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) setConfirmacao("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${nomeDoUsuario(usuario)}`} title="Excluir usuário">
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={excluirUsuario} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Excluir {nomeDoUsuario(usuario)}?</DialogTitle>
            <DialogDescription>
              A pessoa perde o acesso na hora e o login deixa de existir. O que ela fez continua na auditoria. Para voltar,
              só criando um usuário novo com o mesmo e-mail.
            </DialogDescription>
          </DialogHeader>
          <input type="hidden" name="usuarioId" value={usuario.usuarioId} />
          {bloqueio ? (
            <p className="text-sm text-destructive">{bloqueio}</p>
          ) : (
            <Field>
              <FieldLabel htmlFor={`confirmar-${usuario.usuarioId}`}>
                Para confirmar, digite o e-mail <span className="font-semibold">{usuario.email}</span>
              </FieldLabel>
              <Input
                id={`confirmar-${usuario.usuarioId}`}
                autoComplete="off"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
              />
            </Field>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <BotaoDeEnvio
              variant="destructive"
              disabled={bloqueio !== null || confirmacao.trim().toLowerCase() !== usuario.email}
            >
              Excluir usuário
            </BotaoDeEnvio>
          </DialogFooter>
        </FormularioDeAcao>
      </DialogContent>
    </Dialog>
  );
}

/** Dá ou troca o nome: é como o Hub chama a pessoa na lista, no menu e na auditoria. */
function EditarNome({ usuario }: { usuario: UsuarioNaTela }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState(usuario.nome ?? "");

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v);
        if (v) setNome(usuario.nome ?? "");
      }}
    >
      <DialogTrigger asChild>
        <Button variant={usuario.nome ? "ghost" : "outline"} size="sm">
          {usuario.nome ? "Nome" : "Dar nome"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={renomearUsuario} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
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
function NovoUsuario() {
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
        <Button size="sm">
          <UserPlus data-icon="inline-start" />
          Novo usuário
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <FormularioDeAcao acao={criarUsuario} aoConcluir={() => setAberto(false)} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Novo usuário do Hub</DialogTitle>
            <DialogDescription>
              Nome, e-mail e senha de acesso ao Hub. Os perfis podem ficar para depois: sem nenhum, a pessoa entra e cai
              em /sem-acesso.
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
                    Para quando o e-mail não chega. Entregue a senha por fora.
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
            <legend className="mb-2 text-sm font-medium">Perfis (opcional)</legend>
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

export function TabelaDeUsuarios({ usuarios, meuId }: { usuarios: UsuarioNaTela[]; meuId: string }) {
  return (
    <section className="mt-6" aria-labelledby="titulo-usuarios">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-usuarios" className="text-base font-semibold">
          Quem entra no Hub
        </h2>
        <NovoUsuario />
      </div>

      {usuarios.length === 0 ? (
        <Vazio
          icone={Users}
          titulo="Nenhum usuário ainda"
          descricao="Convide a primeira pessoa. Ela recebe o e-mail e define a senha."
        />
      ) : (
        <Table className="mt-3">
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Perfis</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Último acesso</TableHead>
              <TableHead className="w-0">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {usuarios.map((u) => {
              const estado = ESTADO[u.estado];
              return (
                <TableRow key={u.usuarioId}>
                  <TableCell>
                    <span className="font-medium">{nomeDoUsuario(u)}</span>
                    {u.usuarioId === meuId && (
                      <Badge variant="outline" className="ml-2">
                        você
                      </Badge>
                    )}
                    {u.nome ? (
                      <span className="block text-xs text-muted-foreground">{u.email}</span>
                    ) : (
                      <span className="block text-xs text-muted-foreground">sem nome</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {u.perfis.length === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="flex flex-wrap gap-1">
                        {u.perfis.map((p) => (
                          <Badge key={p} variant="outline">
                            {rotuloDoPerfil(p)}
                          </Badge>
                        ))}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={estado.variant} title={estado.dica}>
                      {estado.texto}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{u.ultimoAcesso ?? "nunca"}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <EditarNome usuario={u} />
                      <EditarPerfis
                        usuario={u}
                        usuarios={usuarios}
                        rotulo={u.estado === "ativo" ? "Perfis" : u.estado === "desativado" ? "Reativar" : "Dar perfis"}
                      />
                      {u.estado === "ativo" && <DesativarAcesso usuario={u} />}
                      <ExcluirUsuario usuario={u} usuarios={usuarios} meuId={meuId} />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        {PERFIS.length} perfis possíveis. Um usuário pode acumular mais de um; a permissão é a soma deles.
      </p>
    </section>
  );
}
