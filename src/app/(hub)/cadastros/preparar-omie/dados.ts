import "server-only";
import { mesDe, somarMeses } from "@/dominio/selecao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import {
  planilhaDeCadastros,
  planilhaDeCategorias,
  planilhaDeMedicos,
  planilhaDeUnidades,
  type LinhaDeCadastro,
  type LinhaDeCategoria,
  type LinhaDeMedico,
  type Planilha,
  type TipoDePlanilha,
} from "@/omie/planilhas";

/** Os 12 meses que a sincronização guarda: do primeiro dia de 11 meses atrás até hoje. */
export function periodoDasPlanilhas(hoje: string) {
  const mes = somarMeses(mesDe(hoje), -11);
  return { de: `${mes}-01`, ate: hoje, mes };
}

async function rpc<T>(nome: string, args: Record<string, string>): Promise<T[]> {
  const { data, error } = await criarClienteAdmin().rpc(nome, args);
  if (error) throw new Error(`${nome}: ${error.message}`);
  return (data ?? []) as T[];
}

/** Lê do banco e monta a planilha. As somas são do banco (ADR-0004); nenhuma traz paciente (ADR-0005). */
export async function lerPlanilha(tipo: TipoDePlanilha, hoje: string): Promise<Planilha> {
  const { de, ate, mes } = periodoDasPlanilhas(hoje);
  switch (tipo) {
    case "categorias":
      return planilhaDeCategorias(await rpc<LinhaDeCategoria>("planilha_omie_categorias", { p_de: de, p_ate: ate }));
    case "clientes":
    case "fornecedores": {
      // Pode passar de 1000 linhas (o teto do PostgREST): lê em páginas, na ordem estável que a função já dá.
      const db = criarClienteAdmin();
      const linhas = await lerTudo<LinhaDeCadastro>(
        (inicio, fim) => db.rpc("planilha_omie_cadastros", { p_de: de, p_ate: ate }).range(inicio, fim),
        "planilha_omie_cadastros",
      );
      return planilhaDeCadastros(linhas, tipo);
    }
    case "medicos":
      return planilhaDeMedicos(await rpc<LinhaDeMedico>("planilha_omie_medicos", { p_de: mes }));
    case "unidades":
      return planilhaDeUnidades();
  }
}
