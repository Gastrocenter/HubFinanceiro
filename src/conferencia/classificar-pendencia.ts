import { formatarReais } from "@/dominio/formatar-reais";
import { rotuloDoMes } from "@/dominio/rotulo-do-mes";

/** Como a pendência aparece no painel de conferência (issue 08). */
export type Categoria = "excluido" | "glosa" | "de_para" | "repasse" | "omie" | "outra";

export type PendenciaDoPainel = { tipo: string; referencia: string; detalhes: Record<string, unknown> };

export type Classificacao = {
  categoria: Categoria;
  /** O registro de origem: como achá-lo no ProDoctor e onde ele aparece no Hub. */
  origem: { texto: string; link: string | null };
  /** De-para não se resolve à mão: fecha sozinho quando o cadastro é corrigido (D-C). */
  resolveAMao: boolean;
};

const comoTexto = (v: unknown) => (typeof v === "string" ? v : "");

/** "1:4521:2" → "Unidade 1, conta 4521, linha 2". */
function procedimento(chave: string) {
  const [unidade, conta, linha] = chave.split(":");
  return `Unidade ${unidade}, conta ${conta}, linha ${linha}`;
}

/** "PD-STELLA_CENTRAL-1-52001" → "nº 52001", o número que a pessoa vê no ProDoctor. Título do Hub (HUB-…) fica como é. */
export const numeroDaConta = (chave: string) => (/^PD-.+-(\d+)$/.exec(chave) ? `nº ${chave.split("-").at(-1)}` : chave);

const listaDeLotes = (lotes: string[]) =>
  lotes.length === 1 ? `lote ${lotes[0]}` : `lotes ${lotes.slice(0, -1).join(", ")} e ${lotes[lotes.length - 1]}`;

const NOME_DO_CADASTRO: Record<string, string> = { profissional: "Profissional", convenio: "Convênio" };

/** O app do Omie e a unidade têm o mesmo código (omie_apps.unidades). */
const NOME_DO_APP: Record<string, string> = { stella: "Stella Central", sabin: "Sabin" };

/**
 * De-para é todo tipo terminado em `_sem_par` ou `_ambiguo` (src/sync/vinculador.ts). A mesma regra está em
 * `resolver_pendencia` no banco: pelo sufixo, um cadastro novo nunca vira "resolvível à mão" por engano (D-C).
 */
const DE_PARA = /^(.+)_(sem_par|ambiguo)$/;

export function classificarPendencia({ tipo, referencia, detalhes }: PendenciaDoPainel): Classificacao {
  const mes = comoTexto(detalhes.mes);
  switch (tipo) {
    case "procedimento_sumiu":
      return { categoria: "excluido", origem: { texto: procedimento(referencia), link: `/receita?mes=${mes}` }, resolveAMao: true };
    case "conta_sumiu": {
      const [unidade, numero] = referencia.split(":");
      // Natureza pela situação, como no banco (natureza_da_conta): cada uma tem sua página (issue 11, D-1).
      const situacao = comoTexto(detalhes.situacao);
      const natureza = situacao === "RECEBER" || situacao === "RECEBIDA" ? "receber" : situacao === "PAGAR" || situacao === "PAGA" ? "pagar" : null;
      const mesDoVencimento = /^\d{4}-\d{2}/.test(comoTexto(detalhes.vencimento)) ? comoTexto(detalhes.vencimento).slice(0, 7) : "";
      let periodo = "";
      if (mesDoVencimento) {
        const [ano, mes] = mesDoVencimento.split("-").map(Number);
        const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
        periodo = `&de=${mesDoVencimento}-01&ate=${mesDoVencimento}-${String(ultimo).padStart(2, "0")}`;
      }
      return {
        categoria: "excluido",
        origem: {
          texto: `Conta a ${natureza ?? "pagar/receber"} nº ${numero}, unidade ${unidade}`,
          link: `/contas/${natureza ?? "pagar"}?aba=todas${periodo}`,
        },
        resolveAMao: true,
      };
    }
    case "item_sem_categoria": {
      // Como o de-para: fecha sozinha quando o item ganha categoria (issue 11, D-5); o banco recusa resolver à mão.
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      return {
        categoria: "de_para",
        origem: {
          texto: `Item “${comoTexto(detalhes.item)}” (${natureza === "pagar" ? "a pagar" : "a receber"}) sem categoria`,
          link: `/cadastros/categorias?natureza=${natureza}&mostrar=sem-categoria`,
        },
        resolveAMao: false,
      };
    }
    case "item_sem_grupo_do_dre": {
      // Fecha sozinha quando o item ganha um grupo do DRE em Categorias (issue 33); o banco recusa resolver à mão.
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      return {
        categoria: "de_para",
        origem: {
          texto: `Item “${comoTexto(detalhes.item)}” (${natureza === "pagar" ? "a pagar" : "a receber"}) sem grupo do DRE`,
          link: `/cadastros/categorias?natureza=${natureza}&mostrar=sem-grupo`,
        },
        resolveAMao: false,
      };
    }
    case "item_sem_categoria_do_omie": {
      // Fecha sozinha quando o item ganha categoria do Omie lançável no app (issue 25); o banco recusa resolver à mão.
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      const app = comoTexto(detalhes.app);
      return {
        categoria: "de_para",
        origem: {
          texto: `Item “${comoTexto(detalhes.item)}” (${natureza === "pagar" ? "a pagar" : "a receber"}) sem categoria do Omie${
            app ? ` no app ${NOME_DO_APP[app] ?? app}` : ""
          }`,
          link: `/cadastros/categorias?natureza=${natureza}&mostrar=sem-omie`,
        },
        resolveAMao: false,
      };
    }
    case "unidade_sem_departamento_do_omie": {
      const unidade = comoTexto(detalhes.unidade) || referencia;
      return {
        categoria: "de_para",
        origem: { texto: `Unidade ${NOME_DO_APP[unidade] ?? unidade} sem departamento do Omie`, link: "/cadastros/omie" },
        resolveAMao: false,
      };
    }
    case "titulo_do_omie_mudou_com_baixa": {
      // Issue 26: o título já tem baixa no Omie, então o Hub não reenvia nem cancela. Resolver à mão aceita o ProDoctor
      // de agora como a origem do título (o banco faz isso em resolver_pendencia).
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      const app = comoTexto(detalhes.app);
      return {
        categoria: "omie",
        origem: {
          texto: `Conta a ${natureza} ${numeroDaConta(referencia)} já tem baixa no Omie${app ? ` ${NOME_DO_APP[app] ?? app}` : ""} e mudou no ProDoctor`,
          link: `/contas/${natureza}?aba=todas`,
        },
        resolveAMao: true,
      };
    }
    case "titulo_do_omie_mudou": {
      // Issue 51: enviado, sem baixa, e mudou no ProDoctor. Fecha sozinha quando o título é reenviado ou cancelado, pela
      // linha da conta (coluna Omie, filtro "Mudaram").
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      const app = comoTexto(detalhes.app);
      return {
        categoria: "omie",
        origem: {
          texto: `Conta a ${natureza} ${numeroDaConta(referencia)} mudou no ProDoctor depois do envio ao Omie${app ? ` ${NOME_DO_APP[app] ?? app}` : ""}: envie de novo ou cancele`,
          link: `/contas/${natureza}?aba=todas&aprovacao=mudou`,
        },
        resolveAMao: false,
      };
    }
    case "repasse_lancado_a_mao": {
      // Issue 27: a conta casa com um repasse que o Hub gera, então sai da fila do Omie. Fecha sozinha quando deixa de
      // casar; resolver à mão diz "não é o mesmo repasse" e a conta volta para a fila.
      const profissional = comoTexto(detalhes.profissional);
      return {
        categoria: "omie",
        origem: {
          texto: [profissional, mes && `repasse de ${rotuloDoMes(mes)}`, `conta ${numeroDaConta(referencia)}`].filter(Boolean).join(", "),
          link: "/contas/pagar?aba=todas",
        },
        resolveAMao: true,
      };
    }
    case "paga_no_prodoctor_aberta_no_omie":
    case "baixada_no_omie_aberta_no_prodoctor": {
      // Issue 28: depois do corte vale a baixa do Omie; a do ProDoctor só confere. Fecha sozinha quando as duas batem;
      // resolvida à mão, não reabre enquanto a divergência for a mesma.
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      const app = NOME_DO_APP[comoTexto(detalhes.app)] ?? comoTexto(detalhes.app);
      const estado =
        tipo === "paga_no_prodoctor_aberta_no_omie"
          ? `está ${natureza === "pagar" ? "paga" : "recebida"} no ProDoctor e em aberto no Omie ${app}`
          : `tem baixa no Omie ${app} e está em aberto no ProDoctor`;
      return {
        categoria: "omie",
        origem: { texto: `Conta a ${natureza} ${numeroDaConta(referencia)} ${estado}`, link: `/contas/${natureza}?aba=todas` },
        resolveAMao: true,
      };
    }
    case "valor_baixado_diferente": {
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      const app = NOME_DO_APP[comoTexto(detalhes.app)] ?? comoTexto(detalhes.app);
      const reais = (v: unknown) => (typeof v === "number" || typeof v === "string" ? formatarReais(String(v)) : "—");
      return {
        categoria: "omie",
        origem: {
          texto: `Conta a ${natureza} ${numeroDaConta(referencia)}: baixado ${reais(detalhes.valor_pago)} no Omie ${app}, a conta é de ${reais(detalhes.valor)}`,
          link: `/contas/${natureza}?aba=todas`,
        },
        resolveAMao: true,
      };
    }
    case "titulo_excluido_no_omie": {
      const natureza = comoTexto(detalhes.natureza) === "receber" ? "receber" : "pagar";
      const app = NOME_DO_APP[comoTexto(detalhes.app)] ?? comoTexto(detalhes.app);
      return {
        categoria: "omie",
        origem: { texto: `Conta a ${natureza} ${numeroDaConta(referencia)} foi excluído no Omie ${app}`, link: `/contas/${natureza}?aba=todas&aprovacao=enviada` },
        resolveAMao: true,
      };
    }
    case "convenio_sem_unidade":
      // Fecha sozinha quando o convênio ganha unidade em Cadastros (issue 13); o banco recusa resolver à mão.
      return {
        categoria: "de_para",
        origem: {
          texto: `Convênio “${comoTexto(detalhes.nome) || referencia}” sem unidade`,
          link: "/cadastros?tipo=convenio&filtro=sem-unidade",
        },
        resolveAMao: false,
      };
    case "repasse_sumiu": {
      const lote = referencia.split(":")[3];
      return {
        categoria: "excluido",
        origem: { texto: `${procedimento(referencia)}, ${listaDeLotes([lote])}`, link: `/repasses?mes=${mes}` },
        resolveAMao: true,
      };
    }
    case "repasse_sem_procedimento":
      return {
        categoria: "repasse",
        origem: { texto: `${procedimento(referencia)}, ${listaDeLotes([comoTexto(detalhes.numero_repasse)])}`, link: `/repasses?mes=${mes}` },
        resolveAMao: true,
      };
    case "glosa_apos_repasse": {
      const repasses = Array.isArray(detalhes.repasses) ? (detalhes.repasses as Record<string, unknown>[]) : [];
      const lotes = repasses.map((r) => comoTexto(r.numeroRepasse));
      const mesDoRepasse = comoTexto(repasses[0]?.dataRepasse).slice(0, 7);
      return {
        categoria: "glosa",
        origem: {
          texto: `${procedimento(comoTexto(detalhes.procedimento) || referencia.split("|")[0])}, ${listaDeLotes(lotes)}`,
          link: mesDoRepasse ? `/repasses?mes=${mesDoRepasse}` : "/repasses",
        },
        resolveAMao: true,
      };
    }
  }
  const dePara = DE_PARA.exec(tipo);
  if (dePara) {
    const qual = dePara[1];
    const nome = qual === "unidade" ? `Unidade de código ${referencia}` : `${NOME_DO_CADASTRO[qual] ?? qual} “${referencia}”`;
    return { categoria: "de_para", origem: { texto: nome, link: "/cadastros" }, resolveAMao: false };
  }
  return { categoria: "outra", origem: { texto: referencia, link: null }, resolveAMao: true };
}
