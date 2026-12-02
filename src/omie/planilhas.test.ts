import { describe, expect, it } from "vitest";
import {
  centavosParaPlanilha,
  montarCsv,
  planilhaDeCadastros,
  planilhaDeCategorias,
  planilhaDeMedicos,
  planilhaDeUnidades,
  valorParaPlanilha,
} from "./planilhas";

describe("montarCsv", () => {
  it("abre no Excel em português: BOM, ponto e vírgula, aspas só quando precisa e quebra CRLF", () => {
    const csv = montarCsv({ colunas: ["Nome", "Obs"], linhas: [["Clínica; Ltda", 'diz "oi"'], ["Simples", "duas\nlinhas"]] });
    expect(csv).toBe('﻿Nome;Obs\r\n"Clínica; Ltda";"diz ""oi"""\r\nSimples;"duas\nlinhas"\r\n');
  });

  it("neutraliza texto que o Excel leria como fórmula, sem mexer em número negativo", () => {
    const csv = montarCsv({ colunas: ["A", "B", "C"], linhas: [["=HYPERLINK(1)", "@soma", "-12,30"]] });
    expect(csv).toBe("﻿A;B;C\r\n'=HYPERLINK(1);'@soma;-12,30\r\n");
  });
});

describe("valores", () => {
  it("valor exato vira reais com vírgula, arredondado meio para cima uma vez", () => {
    expect(valorParaPlanilha("728160.325782")).toBe("728160,33");
    expect(valorParaPlanilha("0.005")).toBe("0,01");
    expect(valorParaPlanilha("-15.5")).toBe("-15,50");
    expect(valorParaPlanilha("0")).toBe("0,00");
  });

  it("centavos inteiros viram reais", () => {
    expect(centavosParaPlanilha("1501")).toBe("15,01");
    expect(centavosParaPlanilha("7")).toBe("0,07");
  });
});

describe("planilhas do Omie", () => {
  it("categorias: tipo do Omie pela natureza, itens do plano e o realizado", () => {
    const p = planilhaDeCategorias([
      { natureza: "pagar", categoria: "Pessoal", itens: "Salários | INSS", contas: 3, pago: "100.104", recebido: "0" },
      { natureza: "receber", categoria: "Sem categoria", itens: "", contas: 1, pago: "0", recebido: "5" },
    ]);
    expect(p.colunas).toEqual(["Categoria", "Tipo no Omie", "Itens do plano do ProDoctor", "Contas no período", "Pago no período", "Recebido no período", "Observação"]);
    expect(p.linhas).toEqual([
      ["Pessoal", "Despesa", "Salários | INSS", "3", "100,10", "0,00", ""],
      ["Sem categoria", "Receita", "", "1", "0,00", "5,00", "Itens ainda sem categoria no Hub: classificar antes de montar o plano."],
    ]);
    expect(p.aviso).toMatch(/sem categoria/);
    expect(planilhaDeCategorias([{ natureza: "pagar", categoria: "Pessoal", itens: "", contas: 0, pago: "0", recebido: "0" }]).aviso).toBeUndefined();
  });

  it("clientes são os convênios; fornecedores, os fornecedores e prestadores; unidade com o nome da clínica", () => {
    const linha = (tipo: string, nome: string, unidades: string[], pago: string, recebido: string, abertas: number, aberto: string) => ({
      tipo, nome, unidades, contas_no_periodo: 2, pago_no_periodo: pago, recebido_no_periodo: recebido, contas_em_aberto: abertas, valor_em_aberto: aberto,
    });
    const linhas = [
      linha("Convênio", "Plano X", ["sabin", "stella"], "0", "90.5", 1, "12.345"),
      linha("Fornecedor", "Papelaria Y", ["caixa", "stella"], "30", "0", 0, "0"),
      linha("Prestador de Serviço", "Contador Z", ["stella"], "500", "0", 1, "500"),
    ];
    const clientes = planilhaDeCadastros(linhas, "clientes");
    expect(clientes.colunas[0]).toBe("Nome/Razão Social");
    // Realizado no período e em aberto em colunas separadas: não se somam.
    expect(clientes.linhas).toEqual([["Plano X", "Convênio", "Albert Sabin, Stella Central", "2", "0,00", "90,50", "1", "12,35"]]);
    const fornecedores = planilhaDeCadastros(linhas, "fornecedores");
    expect(fornecedores.linhas.map((l) => [l[0], l[1], l[2]])).toEqual([
      ["Papelaria Y", "Fornecedor", "Sem unidade (caixa), Stella Central"],
      ["Contador Z", "Prestador de Serviço", "Stella Central"],
    ]);
  });

  it("médicos: total em reais e aviso de quem ainda não foi revisado", () => {
    const p = planilhaDeMedicos([
      { nome: "Dra. A", eh_medico: true, titulos: 2, total_centavos: "1501", ultimo_mes: "2026-11" },
      { nome: "Dr. B", eh_medico: null, titulos: 1, total_centavos: "100", ultimo_mes: "2026-10" },
    ]);
    expect(p.linhas).toEqual([
      ["Dra. A", "", "", "2", "15,01", "nov/2026", ""],
      ["Dr. B", "", "", "1", "1,00", "out/2026", "Ainda não revisado como médico em Cadastros."],
    ]);
  });

  it("unidades: uma linha por app do Omie", () => {
    expect(planilhaDeUnidades().linhas.map((l) => l[0])).toEqual(["Stella Central", "Albert Sabin"]);
  });
});
