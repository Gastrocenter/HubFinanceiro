import "server-only";
import { mesDe, somarMeses } from "@/dominio/selecao";
import { lerTudo } from "@/lib/ler-tudo";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import {
  planilhaDeCadastros,
  planilhaDeCategorias,
  planilhaDeMedicos,
  planilhaDeUnidades,
  linhasDoCadastro,
  type LinhaDeCadastro,
  type LinhaDeCategoria,
  type LinhaDeMedico,
  type Planilha,
  type TipoDePlanilha,
} from "@/omie/planilhas";
import { tagsDasUnidades, type CadastroParaOmie } from "@/omie/modelo-de-cadastros";
import { normalizar } from "@/cadastros/busca";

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

/** Os códigos de integração destes nomes (F ou M), criando os que faltam na sequência (issue 42, decisão de 03/12/2026). */
async function codigosDe(prefixo: "F" | "M", nomes: string[]): Promise<Map<string, string>> {
  const linhas = await rpcComLista<{ nome: string; codigo: string }>("codigos_de_integracao", { p_prefixo: prefixo, p_nomes: nomes });
  return new Map(linhas.map((l) => [normalizar(l.nome), l.codigo]));
}

async function rpcComLista<T>(nome: string, args: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await criarClienteAdmin().rpc(nome, args);
  if (error) throw new Error(`${nome}: ${error.message}`);
  return (data ?? []) as T[];
}

/** O nome do Hub para a categoria do repasse médico (a observação dos médicos no Omie). */
const CATEGORIA_DOS_MEDICOS = "Repasse de honorário médico";

/**
 * Fornecedores ou médicos no modelo oficial do Omie (issue 42): o código estável, as tags de unidade e a observação
 * "Categoria: …", como a clínica já preenche. Os mesmos nomes da planilha CSV de antes (mesma leitura e filtro).
 */
export async function lerCadastrosParaOmie(tipo: "fornecedores" | "medicos", hoje: string): Promise<CadastroParaOmie[]> {
  const { de, ate, mes } = periodoDasPlanilhas(hoje);
  if (tipo === "medicos") {
    const medicos = await rpc<LinhaDeMedico>("planilha_omie_medicos", { p_de: mes });
    const codigos = await codigosDe("M", medicos.map((m) => m.nome));
    return medicos.flatMap((m) => {
      const codigo = codigos.get(normalizar(m.nome));
      return codigo ? [{ codigo, nome: m.nome, tags: ["Médico"], observacao: `Categoria: ${CATEGORIA_DOS_MEDICOS}` }] : [];
    });
  }
  const db = criarClienteAdmin();
  const [linhas, categorias] = await Promise.all([
    lerTudo<LinhaDeCadastro>((inicio, fim) => db.rpc("planilha_omie_cadastros", { p_de: de, p_ate: ate }).range(inicio, fim), "planilha_omie_cadastros"),
    rpc<{ nome: string; categoria: string }>("categoria_principal_dos_fornecedores", { p_de: de, p_ate: ate }),
  ]);
  const fornecedores = linhasDoCadastro(linhas, "fornecedores");
  const categoriaDe = new Map(categorias.map((c) => [normalizar(c.nome), c.categoria]));
  const codigos = await codigosDe("F", fornecedores.map((f) => f.nome));
  return fornecedores.flatMap((f) => {
    const codigo = codigos.get(normalizar(f.nome));
    const categoria = categoriaDe.get(normalizar(f.nome));
    return codigo ? [{ codigo, nome: f.nome, tags: tagsDasUnidades(f.unidades), observacao: categoria ? `Categoria: ${categoria}` : "" }] : [];
  });
}
