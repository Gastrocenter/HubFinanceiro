import { describe, expect, it } from "vitest";
import {
  codigoDoCliente,
  codigoDoTitulo,
  diferencasDaOrigem,
  motivoParaNaoEnviar,
  nomeNaFila,
  pedidoDoCliente,
  perfilDoEnvio,
  pedidoDoTitulo,
  resumoDoEnvio,
  textoDosBloqueios,
  valorParaOmie,
  type TituloDaFila,
} from "./envio";

const titulo = (t: Partial<TituloDaFila> = {}): TituloDaFila => ({
  chave: "PD-EMPRESA_A-1-100",
  app: "stella",
  unidade: "stella",
  natureza: "pagar",
  tipo: "conta",
  contas: [10],
  numeros: ["100"],
  vencimento: "2026-12-10",
  valor: "150.5",
  natureza_do_plano: "despesa",
  item: "Energia",
  categoria: "Utilidades",
  codigo_categoria: "2.01.03",
  codigo_departamento: "9001",
  id_conta_corrente: "7001",
  cliente_nome: "Fornecedor A",
  cliente_codigo_omie: null,
  cliente_integracao: "HUB-ABC",
  cliente_documento: null,
  cliente_a_criar: true,
  bloqueios: [],
  situacao: "nova",
  origem: null,
  enviado: null,
  codigo_omie: null,
  erro: null,
  envio_ligado: true,
  ...t,
});

describe("pedido do título ao Omie (issue 26)", () => {
  it("leva a chave como código de integração, a categoria, o departamento e a conta corrente", () => {
    expect(pedidoDoTitulo(titulo())).toEqual({
      codigo_lancamento_integracao: "PD-EMPRESA_A-1-100",
      codigo_cliente_fornecedor_integracao: "HUB-ABC",
      data_vencimento: "10/12/2026",
      data_previsao: "10/12/2026",
      valor_documento: 150.5,
      codigo_categoria: "2.01.03",
      id_conta_corrente: 7001,
      distribuicao: [{ cCodDep: "9001", nPerDep: 100 }],
      numero_documento: "100",
      observacao: "Hub: conta 100 do ProDoctor.",
    });
  });

  it("conta de paciente leva o nome dele só na observação (ADR-0011)", () => {
    const p = pedidoDoTitulo(titulo({ natureza: "receber", pacientes: ["Maria Teste", "Maria Teste"] }));
    expect(p.observacao).toBe("Hub: conta 100 do ProDoctor. Paciente: Maria Teste.");
    expect(pedidoDoTitulo(titulo({ natureza: "receber" })).observacao).toBe("Hub: conta 100 do ProDoctor.");
  });

  it("fornecedor ligado vai pelo código do Omie", () => {
    const p = pedidoDoTitulo(titulo({ cliente_codigo_omie: "123456", cliente_a_criar: false }));
    expect(p.codigo_cliente_fornecedor).toBe(123456);
    expect(p).not.toHaveProperty("codigo_cliente_fornecedor_integracao");
  });

  it("taxa de cartão do dia leva as contas na observação e não tem número de documento", () => {
    const p = pedidoDoTitulo(
      titulo({ chave: "HUB-TX-P-STELLA-20261210", tipo: "taxa_de_cartao", contas: [1, 2], numeros: ["7", "8"], valor: "3.33" }),
    );
    expect(p).not.toHaveProperty("numero_documento");
    expect(p.observacao).toBe("Hub: taxas de cartão de 10/12/2026, 2 conta(s) do ProDoctor (7, 8).");
    expect(p.valor_documento).toBe(3.33);
  });

  it("recusa título sem o de-para completo ou com valor não positivo", () => {
    expect(() => pedidoDoTitulo(titulo({ id_conta_corrente: null }))).toThrow(/conta corrente/);
    expect(() => pedidoDoTitulo(titulo({ valor: "0" }))).toThrow(/valor/);
  });

  it("o valor sai dos centavos exatos, sem resto de ponto flutuante", () => {
    expect(valorParaOmie("0.1")).toBe(0.1);
    expect(JSON.stringify(valorParaOmie("1234567.895"))).toBe("1234567.9");
    expect(JSON.stringify(valorParaOmie("19.99"))).toBe("19.99");
  });
});

describe("repasse médico (issue 27)", () => {
  const repasse = (t: Partial<TituloDaFila> = {}) =>
    titulo({
      chave: "HUB-RPM-STELLA-7-202610",
      tipo: "repasse",
      contas: [],
      numeros: ["815"],
      origem: { mes: "2026-10", lotes: ["815"], anterior: "0", do_mes: "123456" },
      valor: "1234.56",
      natureza_do_plano: "pagar",
      item: "Repasse Honorários Médicos",
      cliente_nome: "Clínica Teste Ltda",
      cliente_integracao: "HUB-MEDICO-7",
      cliente_documento: "11222333000181",
      ...t,
    });

  it("um título por mês: o mês no número do documento, os lotes e o débito abatido na observação", () => {
    const p = pedidoDoTitulo(repasse());
    expect(p.numero_documento).toBe("RP 2026-10");
    expect(p.observacao).toBe("Hub: repasse médico, out/2026, lote 815 do ProDoctor.");
    const comDebito = repasse({ numeros: ["815", "820"], origem: { mes: "2026-10", lotes: ["815", "820"], anterior: "-34500", do_mes: "157956" } });
    expect(pedidoDoTitulo(comDebito)).toMatchObject({
      numero_documento: "RP 2026-10",
      observacao: "Hub: repasse médico, out/2026, lotes 815, 820 do ProDoctor, menos o débito anterior de R$ 345,00.",
    });
    expect(p.valor_documento).toBe(1234.56);
    expect(p.codigo_cliente_fornecedor_integracao).toBe("HUB-MEDICO-7");
  });

  it("pago à EquipeDoc, diz de qual médico é: na observação e na fila (issue 46)", () => {
    const t = repasse({ cliente_nome: "EquipeDoc Teste Ltda", cliente_codigo_omie: "77", origem: { medico: "Dr. Teste", mes: "2026-10" } });
    expect(pedidoDoTitulo(t)).toMatchObject({
      codigo_cliente_fornecedor: 77,
      observacao: "Hub: repasse médico de Dr. Teste, out/2026, lote 815 do ProDoctor.",
    });
    expect(nomeNaFila(t)).toBe("EquipeDoc Teste Ltda · Dr. Teste");
    expect(nomeNaFila(repasse({ cliente_nome: "Dr. Teste", origem: { medico: "Dr. Teste" } }))).toBe("Dr. Teste");
  });

  it("cria o cadastro do médico PJ com o CNPJ do Hub, na máscara do Omie", () => {
    expect(pedidoDoCliente(repasse())).toEqual({
      codigo_cliente_integracao: "HUB-MEDICO-7",
      razao_social: "Clínica Teste Ltda",
      nome_fantasia: "Clínica Teste Ltda",
      cnpj_cpf: "11.222.333/0001-81",
      tags: [{ tag: "Fornecedor" }],
    });
    expect(pedidoDoCliente(repasse({ cliente_documento: "12ABC34501DE35" })).cnpj_cpf).toBe("12.ABC.345/01DE-35");
    expect(pedidoDoCliente(repasse({ cliente_documento: "52998224725" })).cnpj_cpf).toBe("529.982.247-25");
  });

  it("médico sem CNPJ fica bloqueado com o motivo", () => {
    expect(motivoParaNaoEnviar(repasse({ cliente_documento: null, bloqueios: ["medico_sem_pj"] }))).toBe(
      "Médico sem CNPJ ou CPF no Hub.",
    );
  });

  it("não conta contas do ProDoctor no resumo", () => {
    expect(resumoDoEnvio([repasse(), repasse({ chave: "HUB-RPM-SABIN-7-202610", app: "sabin", valor: "0.44" })])).toMatchObject({
      titulos: 2,
      contas: 0,
      total: "1235",
    });
  });
});

describe("perfil do envio em massa (issue 57)", () => {
  it("mostra o período, o que venceu antes de hoje e a taxa de cartão", () => {
    const titulos = [
      titulo({ vencimento: "2027-01-05", valor: "10" }),
      titulo({ vencimento: "2026-08-01", valor: "20.10" }),
      titulo({ vencimento: "2026-12-28", valor: "0.33", tipo: "taxa_de_cartao" }),
    ];
    expect(perfilDoEnvio(titulos, "2026-12-28")).toEqual({
      de: "2026-08-01",
      ate: "2027-01-05",
      vencidos: { titulos: 1, total: "20.1" },
      taxasDeCartao: { titulos: 1, total: "0.33" },
    });
  });
});

describe("cadastro criado no envio", () => {
  it("leva só o código de integração, o nome e a etiqueta", () => {
    expect(pedidoDoCliente(titulo({ natureza: "receber", cliente_nome: "Paciente particular", cliente_integracao: "HUB-PACIENTE-PARTICULAR" }))).toEqual({
      codigo_cliente_integracao: "HUB-PACIENTE-PARTICULAR",
      razao_social: "Paciente particular",
      nome_fantasia: "Paciente particular",
      tags: [{ tag: "Cliente" }],
    });
  });

  it("corta a razão social em 60 caracteres", () => {
    expect((pedidoDoCliente(titulo({ cliente_nome: "x".repeat(80) })).razao_social as string).length).toBe(60);
  });
});

describe("bloqueios e chave liga/desliga", () => {
  it("chave desligada impede o envio antes de qualquer falta", () => {
    expect(motivoParaNaoEnviar(titulo({ envio_ligado: false, bloqueios: ["categoria"] }))).toBe("O envio deste app está desligado.");
  });

  it("diz o motivo de cada bloqueio", () => {
    expect(motivoParaNaoEnviar(titulo({ bloqueios: ["categoria", "conta_corrente"] }))).toBe(
      "Sem categoria do Omie ligada e sem conta corrente da unidade.",
    );
    expect(textoDosBloqueios(["categoria_de_despesa"])).toBe("Conta a receber num item de despesa: o Omie não aceita");
    expect(textoDosBloqueios(["unidade", "ja_enviada", "novo"])).toBe(
      "Sem unidade, uma das contas já está noutro título enviado e novo",
    );
  });

  it("só nova, erro e mudou podem ir", () => {
    expect(motivoParaNaoEnviar(titulo())).toBeNull();
    expect(motivoParaNaoEnviar(titulo({ situacao: "mudou" }))).toBeNull();
    expect(motivoParaNaoEnviar(titulo({ situacao: "mudou_com_baixa" }))).toBe("Não está na fila.");
  });
});

describe("resumo da confirmação", () => {
  it("conta, soma exato, separa por app e lista os cadastros a criar uma vez", () => {
    const r = resumoDoEnvio([
      titulo({ valor: "0.1" }),
      titulo({ chave: "PD-EMPRESA_A-1-101", valor: "0.2", contas: [11] }),
      titulo({ chave: "HUB-TX-P-SABIN-20261210", app: "sabin", tipo: "taxa_de_cartao", contas: [12, 13], valor: "10", cliente_nome: "Operadora de cartão", cliente_integracao: "HUB-OPERADORA-CARTAO" }),
      titulo({ chave: "PD-EMPRESA_A-1-102", cliente_a_criar: false, cliente_codigo_omie: "5", contas: [14], valor: "1" }),
    ]);
    expect(r.titulos).toBe(4);
    expect(r.contas).toBe(5);
    expect(r.total).toBe("11.3");
    expect(r.porApp).toEqual([
      { app: "sabin", titulos: 1, total: "10" },
      { app: "stella", titulos: 3, total: "1.3" },
    ]);
    expect(r.aCriar).toEqual([
      { app: "sabin", nome: "Operadora de cartão" },
      { app: "stella", nome: "Fornecedor A" },
    ]);
  });
});

describe("antes e depois de um título que mudou no ProDoctor", () => {
  it("mostra só o que mudou, legível", () => {
    const antes = { vencimento: "2026-12-10", valor: "150.5", contas: [10], unidade: "stella", item: "despesa:Energia", cliente: "Fornecedor|Fornecedor A" };
    const depois = { ...antes, valor: "160", cliente: "Fornecedor|Fornecedor B" };
    expect(diferencasDaOrigem(antes, depois)).toEqual([
      { campo: "Valor", antes: "R$ 150,50", depois: "R$ 160,00" },
      { campo: "Fornecedor ou cliente", antes: "Fornecedor A", depois: "Fornecedor B" },
    ]);
    expect(diferencasDaOrigem(antes, { ...antes, vencimento: "2026-12-11" })).toEqual([
      { campo: "Vencimento", antes: "10/12/2026", depois: "11/12/2026" },
    ]);
  });
});

describe("resposta do Omie", () => {
  it("lê os códigos como texto", () => {
    expect(codigoDoTitulo({ codigo_lancamento_omie: 987, codigo_status: "0" })).toBe("987");
    expect(codigoDoCliente({ codigo_cliente_omie: 55 })).toBe("55");
    expect(codigoDoTitulo({})).toBeNull();
    expect(codigoDoTitulo(null)).toBeNull();
  });
});
