"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { SENHA_MINIMA } from "@/admin/usuarios";
import { criarClienteNavegador } from "@/lib/supabase/navegador";
import { registrarSenhaRedefinida } from "@/app/login/acoes";

type Estado = "verificando" | "pronto" | "link-invalido";

/** Convite (pessoa nova) ou redefinição ("Esqueceu a senha?"): o mesmo fluxo, com palavras diferentes. */
export type MotivoDaSenha = "convite" | "redefinicao";

const TEXTOS: Record<MotivoDaSenha, { titulo: string; descricao: string; conferindo: string; venceu: string; invalido: string }> = {
  convite: {
    titulo: "Definir senha de acesso",
    descricao: "Escolha a senha que você vai usar para entrar no Hub Financeiro.",
    conferindo: "Conferindo o convite…",
    venceu: "O convite venceu antes de a senha ser definida. Peça um novo convite.",
    invalido:
      "Este convite venceu ou já foi usado. Peça um convite novo a quem administra o Hub — ou entre, se você já tem senha.",
  },
  redefinicao: {
    titulo: "Criar uma senha nova",
    descricao: "Escolha a senha nova para entrar no Hub Financeiro. A antiga deixa de valer.",
    conferindo: "Conferindo o link…",
    venceu: "O link venceu antes de a senha ser trocada. Peça outro em \"Esqueceu a senha?\", no login.",
    invalido: "Este link venceu ou já foi usado. Peça outro em \"Esqueceu a senha?\", no login.",
  },
};

/** Quanto tempo esperar o Supabase ler o token do endereço antes de dizer que o link não vale mais. */
const ESPERA_DO_TOKEN = 4000;

/**
 * O convite chega por e-mail com o token no endereço. O cliente do Supabase o transforma em sessão sozinho; quando
 * isso acontece, a pessoa só precisa escolher a senha. Link usado, vencido ou aberto noutro navegador cai aqui.
 */
export function DefinirSenha({ motivo = "convite" }: { motivo?: MotivoDaSenha }) {
  const textos = TEXTOS[motivo];
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>("verificando");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    // Na redefinição, só vale a sessão que veio do link do e-mail (type=recovery): quem só tem o Hub aberto não troca a
    // senha por aqui sem a atual — para isso há "Minha conta". O endereço é lido antes de o cliente consumir o token.
    const veioDoLink = window.location.hash.includes("type=recovery");
    const supabase = criarClienteNavegador();
    let vivo = true;
    const aceitar = (temSessao: boolean) => {
      if (vivo && temSessao && (motivo === "convite" || veioDoLink)) setEstado("pronto");
    };

    // O token pode ter sido lido antes da inscrição: confere a sessão, e depois escuta.
    void supabase.auth.getSession().then(({ data }) => aceitar(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (evento === "PASSWORD_RECOVERY" && vivo && sessao) setEstado("pronto");
      else aceitar(Boolean(sessao));
    });

    const relogio = setTimeout(() => {
      if (vivo) setEstado((atual) => (atual === "verificando" ? "link-invalido" : atual));
    }, ESPERA_DO_TOKEN);

    return () => {
      vivo = false;
      clearTimeout(relogio);
      data.subscription.unsubscribe();
    };
  }, [motivo]);

  async function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    if (senha.length < SENHA_MINIMA) {
      setErro(`A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`);
      return;
    }
    if (senha !== confirmacao) {
      setErro("As duas senhas não são iguais.");
      return;
    }

    setSalvando(true);
    const { error } = await criarClienteNavegador().auth.updateUser({ password: senha });
    setSalvando(false);
    if (error) {
      setErro(
        error.message.toLowerCase().includes("expired") || error.message.toLowerCase().includes("session")
          ? textos.venceu
          : `Não foi possível definir a senha: ${error.message}`,
      );
      return;
    }
    if (motivo === "redefinicao") await registrarSenhaRedefinida().catch(() => undefined);
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md items-center p-6">
      <Card className="w-full">
        <CardHeader>
          <KeyRound className="mb-2 size-6 text-muted-foreground" aria-hidden />
          <CardTitle>{textos.titulo}</CardTitle>
          <CardDescription>{textos.descricao}</CardDescription>
        </CardHeader>
        <CardContent>
          {estado === "verificando" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              <Spinner /> {textos.conferindo}
            </p>
          )}

          {estado === "pronto" && (
            <form onSubmit={salvar} className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="senha-do-convite">Senha</FieldLabel>
                <Input
                  id="senha-do-convite"
                  type="password"
                  required
                  minLength={SENHA_MINIMA}
                  autoComplete="new-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <FieldDescription>Pelo menos {SENHA_MINIMA} caracteres.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="confirmacao-da-senha">Repita a senha</FieldLabel>
                <Input
                  id="confirmacao-da-senha"
                  type="password"
                  required
                  minLength={SENHA_MINIMA}
                  autoComplete="new-password"
                  value={confirmacao}
                  onChange={(e) => setConfirmacao(e.target.value)}
                />
              </Field>

              {erro && (
                <p role="alert" className="text-sm text-destructive">
                  {erro}
                </p>
              )}

              <Button type="submit" disabled={salvando}>
                {salvando && <Spinner data-icon="inline-start" />}
                Entrar no Hub
              </Button>
            </form>
          )}

          {estado === "link-invalido" && (
            <div className="flex flex-col gap-3 text-sm">
              <p>{textos.invalido}</p>
              <Button asChild variant="outline">
                <Link href="/login">Ir para o login</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
