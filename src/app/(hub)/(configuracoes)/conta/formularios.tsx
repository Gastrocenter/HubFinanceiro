"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BotaoDeEnvio, FormularioDeAcao } from "@/components/formulario-de-acao";
import { NOME_MAXIMO, SENHA_MINIMA } from "@/admin/usuarios";
import { trocarMeuNome, trocarMinhaSenha } from "./acoes";

export function MeuNome({ nome, email }: { nome: string | null; email: string }) {
  const [valor, setValor] = useState(nome ?? "");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Nome</CardTitle>
        <CardDescription>É como o Hub mostra você no menu e na auditoria. Para entrar, continue usando {email}.</CardDescription>
      </CardHeader>
      <CardContent>
        <FormularioDeAcao acao={trocarMeuNome} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="meu-nome">Nome</FieldLabel>
            <Input
              id="meu-nome"
              name="nome"
              required
              minLength={2}
              maxLength={NOME_MAXIMO}
              autoComplete="name"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
            />
          </Field>
          <div>
            <BotaoDeEnvio disabled={valor.trim().length < 2 || valor.trim() === (nome ?? "")}>Salvar nome</BotaoDeEnvio>
          </div>
        </FormularioDeAcao>
      </CardContent>
    </Card>
  );
}

/** Os campos de senha não guardam estado: o formulário limpa sozinho depois do envio. */
export function MinhaSenha({ email }: { email: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Senha</CardTitle>
        <CardDescription>Para trocar, confirme a senha atual. A nova vale a partir do próximo login.</CardDescription>
      </CardHeader>
      <CardContent>
        <FormularioDeAcao acao={trocarMinhaSenha} className="flex flex-col gap-4">
          {/* Ajuda o gerenciador de senhas do navegador a saber de qual conta é a senha nova. */}
          <input type="text" name="usuario" value={email} autoComplete="username" readOnly hidden />
          <Field>
            <FieldLabel htmlFor="senha-atual">Senha atual</FieldLabel>
            <Input id="senha-atual" name="atual" type="password" required autoComplete="current-password" />
          </Field>
          <Field>
            <FieldLabel htmlFor="senha-nova">Nova senha</FieldLabel>
            <Input id="senha-nova" name="nova" type="password" required minLength={SENHA_MINIMA} autoComplete="new-password" />
            <FieldDescription>Pelo menos {SENHA_MINIMA} caracteres.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="senha-confirmacao">Repita a nova senha</FieldLabel>
            <Input id="senha-confirmacao" name="confirmacao" type="password" required minLength={SENHA_MINIMA} autoComplete="new-password" />
          </Field>
          <div>
            <BotaoDeEnvio>Trocar senha</BotaoDeEnvio>
          </div>
        </FormularioDeAcao>
      </CardContent>
    </Card>
  );
}
