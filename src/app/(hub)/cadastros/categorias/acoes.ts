"use server";

import { refresh } from "next/cache";
import { exigirAcesso } from "@/lib/sessao";
import { falha, sucesso, type ResultadoDeAcao } from "@/lib/resultado-de-acao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { lerNatureza, validarNomeDeCategoria, validarTrocaDeCategoria, type CategoriaDaLista } from "@/contas/categorias";
import { conferirItensSemCategoria } from "@/contas/conferir-itens-sem-categoria";
import { validarTrocaDeGrupo } from "@/dre/dre";

const AVISO_DE_PENDENCIAS = " As pendências de item sem categoria serão conferidas na próxima sincronização.";

async function lerCategorias(db: ReturnType<typeof criarClienteAdmin>): Promise<CategoriaDaLista[]> {
  // Lista curta (dezenas): uma página basta.
  const { data, error } = await db.from("categorias").select("id, natureza, nome").order("id").range(0, 999);
  if (error) throw new Error(`ler categorias: ${error.message}`);
  return (data ?? []) as CategoriaDaLista[];
}

/**
 * Troca a categoria de um item do plano (sem sufixo, vale para as três raízes). Admin e financeiro (D-11); o banco
 * grava e audita na mesma transação. Depois confere as pendências de item sem categoria (S5).
 */
export async function trocarCategoria(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const db = criarClienteAdmin();
  const troca = validarTrocaDeCategoria(
    { natureza: formulario.get("natureza"), item: formulario.get("item"), categoria: formulario.get("categoria") },
    await lerCategorias(db),
  );
  if (!troca.ok) return falha(troca.erro);

  const { data: mudou, error } = await db.rpc("definir_categoria_do_item", {
    p_natureza: troca.natureza,
    p_item: troca.item,
    p_categoria_id: troca.categoriaId,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível trocar a categoria: ${error.message}`);
  if (mudou === false) return sucesso("A categoria já era essa.");

  const conferiu = await conferirItensSemCategoria(db);
  refresh();
  const texto = troca.categoriaId === null ? `"${troca.item}" ficou sem categoria.` : `Categoria de "${troca.item}" trocada.`;
  return sucesso(conferiu ? texto : texto + AVISO_DE_PENDENCIAS);
}

/** Cria (sem `id`) ou renomeia uma categoria da lista a pagar ou a receber. Admin e financeiro, auditado. */
export async function salvarCategoria(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const naturezaBruta = formulario.get("natureza");
  if (naturezaBruta !== "pagar" && naturezaBruta !== "receber") return falha("Natureza inválida.");
  const natureza = lerNatureza(naturezaBruta);
  const idBruto = String(formulario.get("id") ?? "");
  const id = idBruto === "" ? undefined : Number(idBruto);
  if (id !== undefined && !Number.isInteger(id)) return falha("Categoria inválida.");

  const db = criarClienteAdmin();
  // As duas listas: o identificador da categoria é único entre elas (o filtro das páginas de contas é por ele).
  const todas = await lerCategorias(db);
  if (id !== undefined && !todas.some((c) => c.id === id && c.natureza === natureza)) return falha("Essa categoria não existe nesta lista.");
  const nome = validarNomeDeCategoria(String(formulario.get("nome") ?? ""), todas, id);
  if (!nome.ok) return falha(nome.erro);

  const { error } = await db.rpc("salvar_categoria", {
    p_natureza: natureza,
    p_id: id ?? null,
    p_nome: nome.nome,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível salvar a categoria: ${error.message}`);
  refresh();
  return sucesso(id === undefined ? `Categoria "${nome.nome}" criada.` : `Categoria renomeada para "${nome.nome}".`);
}

/**
 * Troca o grupo do DRE de um item do plano (issue 33). Mesma permissão das categorias; o banco grava e audita na mesma
 * transação. Depois confere as pendências de item sem grupo do DRE, que fecham sozinhas.
 */
export async function trocarGrupoDoDre(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const db = criarClienteAdmin();
  const { data: grupos, error: e1 } = await db.from("grupos_do_dre").select("slug");
  if (e1) return falha(`Não foi possível ler os grupos do DRE: ${e1.message}`);
  const troca = validarTrocaDeGrupo(
    { natureza: formulario.get("natureza"), item: formulario.get("item"), grupo: formulario.get("grupo") },
    (grupos ?? []) as { slug: string }[],
  );
  if (!troca.ok) return falha(troca.erro);

  const { data: mudou, error } = await db.rpc("definir_grupo_do_item", {
    p_natureza: troca.natureza,
    p_item: troca.item,
    p_grupo: troca.grupo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível trocar o grupo do DRE: ${error.message}`);
  if (mudou === false) return sucesso("O grupo já era esse.");

  const { error: e2 } = await db.rpc("conferir_itens_sem_grupo_do_dre");
  refresh();
  const texto = troca.grupo === null ? `"${troca.item}" ficou sem grupo do DRE.` : `Grupo do DRE de "${troca.item}" trocado.`;
  return sucesso(e2 ? `${texto} As pendências de item sem grupo serão conferidas na próxima sincronização.` : texto);
}

/**
 * Liga o item a uma categoria de um app do Omie (issues 25 e 58); `codigo` vazio desliga. Mesma permissão das
 * categorias; o banco confere que o código é lançável na natureza naquele app, grava e audita. Depois confere as pendências.
 */
export async function trocarCategoriaDoOmie(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const natureza = formulario.get("natureza");
  const item = formulario.get("item");
  const codigo = String(formulario.get("codigo") ?? "");
  const app = String(formulario.get("app") ?? "");
  if (app === "") return falha("App do Omie inválido.");
  if (natureza !== "pagar" && natureza !== "receber") return falha("Natureza inválida.");
  if (typeof item !== "string" || item.trim() === "") return falha("Item inválido.");

  const db = criarClienteAdmin();
  const { data: mudou, error } = await db.rpc("definir_categoria_omie_do_item", {
    p_app: app,
    p_natureza: natureza,
    p_item: item,
    p_codigo: codigo === "" ? null : codigo,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Não foi possível ligar ao Omie: ${error.message}`);
  if (mudou === false) return sucesso("A categoria do Omie já era essa.");

  const { error: e2 } = await db.rpc("conferir_de_para_do_omie");
  refresh();
  const texto = codigo === "" ? `"${item}" ficou sem categoria do Omie.` : `"${item}" ligado à categoria ${codigo} do Omie.`;
  return sucesso(e2 ? `${texto} As pendências do Omie serão conferidas na próxima sincronização.` : texto);
}

/** Grava as ligações sugeridas pelo nome que a pessoa deixou marcadas (issue 58): tudo ou nada, sem trocar as que existem. */
export async function ligarCategoriasSugeridas(formulario: FormData): Promise<ResultadoDeAcao> {
  const sessao = await exigirAcesso("revisar_cadastros");
  const natureza = formulario.get("natureza");
  const app = String(formulario.get("app") ?? "");
  if ((natureza !== "pagar" && natureza !== "receber") || app === "") return falha("Pedido inválido.");
  // "código|item": o código só tem números e pontos, então a primeira barra separa os dois.
  const ligacoes = formulario.getAll("ligacao").map((v) => {
    const [codigo, ...item] = String(v).split("|");
    return { codigo, item: item.join("|") };
  });
  if (ligacoes.length === 0) return falha("Marque ao menos um item.");

  const db = criarClienteAdmin();
  const { data: ligados, error } = await db.rpc("ligar_categorias_omie_sugeridas", {
    p_app: app,
    p_natureza: natureza,
    p_ligacoes: ligacoes,
    p_usuario: sessao.usuarioId,
  });
  if (error) return falha(`Nada foi ligado: ${error.message}`);
  const { error: e2 } = await db.rpc("conferir_de_para_do_omie");
  refresh();
  const texto = `${ligados} ${ligados === 1 ? "item ligado" : "itens ligados"} ao Omie.`;
  return sucesso(e2 ? `${texto} As pendências do Omie serão conferidas na próxima sincronização.` : texto);
}
