"use client";

import { createBrowserClient } from "@supabase/ssr";

/**
 * Cliente com a chave pública, usado só para o que exige o navegador: aceitar o convite e definir a senha.
 * Ele não lê nem grava tabela do Hub (ADR-0002; RLS sem policy para `anon`/`authenticated`).
 */
export function criarClienteNavegador() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
