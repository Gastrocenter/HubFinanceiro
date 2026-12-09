import { DefinirSenha } from "@/app/convite/definir-senha";

/** Destino do link de "Esqueceu a senha?". Fica abaixo de /login, que já é rota pública. */
export default function RedefinirSenha() {
  return <DefinirSenha motivo="redefinicao" />;
}
