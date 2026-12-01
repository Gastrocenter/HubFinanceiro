/** "2026-10-05" → "05/10/2026"; sem data, "—". */
export const formatarData = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

/** Data e hora em São Paulo (a clínica é de lá); sem data, "nunca". */
export const formatarDataHora = (valor: Date | string | null): string =>
  valor === null
    ? "nunca"
    : (valor instanceof Date ? valor : new Date(valor)).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      });
