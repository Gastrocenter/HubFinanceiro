import { classificarPendencia, type PendenciaDoPainel } from "./classificar-pendencia";

/**
 * A Conferência mostra tarefas, não linhas (issue 59): 225 convênios sem unidade são um trabalho só. Cada tipo de pendência
 * vira uma tarefa, com o que é, o que ela causa e o que fazer, em palavras de quem usa.
 */
export type Tarefa = {
  tipo: string;
  quantas: number;
  titulo: string;
  porque: string;
  fazer:
    /** Corrige-se em outra tela, e a pendência fecha sozinha. */
    | { como: "abrir"; rotulo: string; href: string }
    /** Uma pessoa confere e fecha aqui, com justificativa. */
    | ({ como: "conferir" } & Conferir);
};

export type Conferir = {
  /** O botão que fecha: diz o resultado, não "OK". */
  rotulo: string;
  /** O que acontece ao fechar, dito antes de confirmar. */
  consequencia: string;
  /** Várias de uma vez só quando fechar não muda dinheiro nem envio: é só dizer "eu vi". */
  emLote: boolean;
};

type Texto = { um: string; varios: string; porque: string; abrir?: string; conferir?: Conferir };

const SO_CONFIRMA: Conferir = {
  rotulo: "Marcar como conferida",
  consequencia: "Nenhum valor muda. A pendência sai da lista e fica na auditoria com o seu nome.",
  emLote: true,
};
const DIFERENCA_ACEITA: Conferir = { ...SO_CONFIRMA, emLote: false };

/** Na ordem em que aparecem: primeiro o que esconde ou trava dinheiro, depois o que só pede confirmação. */
const TEXTOS: Record<string, Texto> = {
  convenio_sem_unidade: {
    um: "convênio sem unidade",
    varios: "convênios sem unidade",
    porque: "A receita e os repasses deles só aparecem em Todas, nunca em Stella Central ou Sabin. Se for assim mesmo, marque “Não se aplica”.",
    abrir: "Escolher a unidade",
  },
  item_sem_categoria: {
    um: "item do plano sem categoria",
    varios: "itens do plano sem categoria",
    porque: "As contas desses itens aparecem como “Sem categoria”.",
    abrir: "Escolher a categoria",
  },
  item_sem_grupo_do_dre: {
    um: "item do plano sem grupo do DRE",
    varios: "itens do plano sem grupo do DRE",
    porque: "Sem o grupo, o DRE não sabe em que linha somar as contas desses itens.",
    abrir: "Escolher o grupo",
  },
  item_sem_categoria_do_omie: {
    um: "item do plano sem categoria do Omie",
    varios: "itens do plano sem categoria do Omie",
    porque: "As contas desses itens não podem ser enviadas ao Omie.",
    abrir: "Ligar ao Omie",
  },
  unidade_sem_departamento_do_omie: {
    um: "unidade sem departamento do Omie",
    varios: "unidades sem departamento do Omie",
    porque: "As contas da unidade não podem ser enviadas ao Omie.",
    abrir: "Escolher o departamento",
  },
  titulo_do_omie_mudou: {
    um: "conta mudou depois de ir ao Omie",
    varios: "contas mudaram depois de ir ao Omie",
    porque: "O Omie está com os dados antigos. Envie de novo ou cancele cada uma.",
    abrir: "Ver as contas",
  },
  titulo_do_omie_mudou_com_baixa: {
    um: "conta já paga no Omie mudou no ProDoctor",
    varios: "contas já pagas no Omie mudaram no ProDoctor",
    porque: "O pagamento já foi registrado no Omie, então o Hub não reenvia sozinho.",
    conferir: { rotulo: "Aceitar a mudança", consequencia: "O Hub passa a considerar certos os dados de agora do ProDoctor. Nada muda no Omie.", emLote: false },
  },
  valor_baixado_diferente: {
    um: "conta paga no Omie com outro valor",
    varios: "contas pagas no Omie com outro valor",
    porque: "O valor pago no Omie não é o valor da conta.",
    conferir: DIFERENCA_ACEITA,
  },
  paga_no_prodoctor_aberta_no_omie: {
    um: "conta paga no ProDoctor e aberta no Omie",
    varios: "contas pagas no ProDoctor e abertas no Omie",
    porque: "Os dois sistemas discordam. Se você der baixa no Omie, a pendência fecha sozinha.",
    conferir: DIFERENCA_ACEITA,
  },
  baixada_no_omie_aberta_no_prodoctor: {
    um: "conta paga no Omie e aberta no ProDoctor",
    varios: "contas pagas no Omie e abertas no ProDoctor",
    porque: "Os dois sistemas discordam. Se você der baixa no ProDoctor, a pendência fecha sozinha.",
    conferir: DIFERENCA_ACEITA,
  },
  titulo_excluido_no_omie: {
    um: "conta excluída no Omie",
    varios: "contas excluídas no Omie",
    porque: "O Hub enviou a conta e alguém a excluiu por lá.",
    conferir: DIFERENCA_ACEITA,
  },
  repasse_lancado_a_mao: {
    um: "repasse lançado à mão",
    varios: "repasses lançados à mão",
    porque: "Parecem repetir um repasse que o Hub já calcula. Por isso ficam fora do Omie, para não pagar em dobro.",
    conferir: {
      rotulo: "Não é o mesmo repasse",
      consequencia: "A conta volta a poder ser enviada ao Omie. Confirme só se ela não repete um repasse do Hub.",
      emLote: false,
    },
  },
  glosa_apos_repasse: {
    um: "glosa depois do repasse",
    varios: "glosas depois do repasse",
    porque: "O convênio glosou um procedimento que já tinha entrado no repasse do médico.",
    conferir: DIFERENCA_ACEITA,
  },
  repasse_sem_procedimento: {
    um: "repasse sem o procedimento na receita",
    varios: "repasses sem o procedimento na receita",
    porque: "O repasse veio do ProDoctor, mas o procedimento dele não.",
    conferir: SO_CONFIRMA,
  },
  conta_sumiu: {
    um: "conta apagada no ProDoctor",
    varios: "contas apagadas no ProDoctor",
    porque: "Já não entram nas somas do Hub. Falta confirmar que foram apagadas de propósito.",
    conferir: SO_CONFIRMA,
  },
  procedimento_sumiu: {
    um: "procedimento apagado no ProDoctor",
    varios: "procedimentos apagados no ProDoctor",
    porque: "Já não entram na receita. Falta confirmar que foram apagados de propósito.",
    conferir: SO_CONFIRMA,
  },
  repasse_sumiu: {
    um: "repasse apagado no ProDoctor",
    varios: "repasses apagados no ProDoctor",
    porque: "Já não entram nos totais de repasse. Falta confirmar que foram apagados de propósito.",
    conferir: SO_CONFIRMA,
  },
};
const ORDEM = Object.keys(TEXTOS);

/** Fechar várias de uma vez só vale para os tipos que apenas pedem confirmação. O servidor também confere. */
export const podeConferirEmLote = (tipo: string): boolean => TEXTOS[tipo]?.conferir?.emLote ?? false;

export function montarTarefas(pendencias: readonly (PendenciaDoPainel & { descricao: string })[]): Tarefa[] {
  const porTipo = new Map<string, (PendenciaDoPainel & { descricao: string })[]>();
  for (const p of pendencias) porTipo.set(p.tipo, [...(porTipo.get(p.tipo) ?? []), p]);
  const lugar = (tipo: string) => (ORDEM.includes(tipo) ? ORDEM.indexOf(tipo) : ORDEM.length);
  return [...porTipo.entries()]
    .sort(([a], [b]) => lugar(a) - lugar(b) || a.localeCompare(b))
    .map(([tipo, doTipo]) => {
      const texto = TEXTOS[tipo];
      const { origem, resolveAMao } = classificarPendencia(doTipo[0]);
      return {
        tipo,
        quantas: doTipo.length,
        titulo: texto ? (doTipo.length === 1 ? texto.um : texto.varios) : doTipo[0].descricao,
        porque: texto?.porque ?? "Diferença entre o Hub e o ProDoctor.",
        // Quem decide se fecha à mão é a mesma regra do banco (`classificarPendencia`), não o texto.
        fazer: resolveAMao
          ? { como: "conferir", ...(texto?.conferir ?? DIFERENCA_ACEITA) }
          : { como: "abrir", rotulo: texto?.abrir ?? "Corrigir o cadastro", href: origem.link ?? "/cadastros" },
      };
    });
}
