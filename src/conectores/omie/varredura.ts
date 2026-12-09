import { SERVICOS, TIPOS_DA_VARREDURA, dataDoOmie, type TipoOmie } from "./servicos";

export type JobPlanejado = {
  app: string;
  tipo: TipoOmie;
  modo: "listar";
  filtro: Record<string, unknown>;
  completa: boolean;
  chave_idempotencia: string;
};

/** Primeira leitura de movimentos de um app sem data de corte: os últimos 90 dias. */
const DIAS_SEM_CORTE = 90;

const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

/**
 * A varredura diária (issue 24), que pega o que o webhook perder.
 * - Categorias, departamentos e contas correntes: sempre a lista inteira (são poucos).
 * - Clientes e títulos: só o que mudou desde a véspera da última leitura que terminou, até hoje. Na primeira vez, e
 *   todo dia 1º, a lista inteira, para achar o que foi excluído sem aviso.
 * - Movimentos: pela data de alteração, a partir do corte do app na primeira vez. Viram a baixa de cada título (issue 28).
 * A chave leva o dia: o mesmo agendamento entregue duas vezes não duplica.
 */
export function planejarVarredura({
  apps,
  dia,
  ultimaLeitura,
}: {
  apps: readonly { codigo: string; dataDeCorte: string | null }[];
  dia: string;
  /** Dia ("AAAA-MM-DD") da última listagem concluída de cada app e tipo, na chave `app:tipo`. */
  ultimaLeitura: ReadonlyMap<string, string>;
}): JobPlanejado[] {
  const primeiroDoMes = dia.endsWith("-01");
  return apps.flatMap(({ codigo: app, dataDeCorte }) =>
    TIPOS_DA_VARREDURA.map((tipo): JobPlanejado => {
      const { filtroDeAlteracao } = SERVICOS[tipo];
      const ultima = ultimaLeitura.get(`${app}:${tipo}`);
      const chave_idempotencia = `varredura:${app}:${tipo}:${dia}`;
      const base = { app, tipo, modo: "listar" as const, chave_idempotencia };

      if (tipo === "movimento") {
        const desde = ultima ? somarDias(ultima, -1) : (dataDeCorte ?? somarDias(dia, -DIAS_SEM_CORTE));
        return { ...base, filtro: filtroDeAlteracao!(dataDoOmie(desde), dataDoOmie(dia)), completa: false };
      }
      if (!filtroDeAlteracao || !ultima || primeiroDoMes) return { ...base, filtro: {}, completa: true };
      return { ...base, filtro: filtroDeAlteracao(dataDoOmie(somarDias(ultima, -1)), dataDoOmie(dia)), completa: false };
    }),
  );
}
