# 40 — Contas correntes: movimentos por conta

Status: removida em 09/12/2026 — a tela foi retirada do Hub por decisão da gestão. As funções do banco (`fluxo_de_caixa`, `movimentos_do_periodo`, `movimentos_da_conta_corrente`) continuam, sem uso.

**Tipo:** AFK · **Depende de:** 08b · **Origem:** conversa de 02/12/2026 ([telas do finora](../specs/telas-do-finora.md))

## Contexto
O finora tem "Contas bancárias" (`js/pages/bancos.js`): um cartão por conta, com saldo e movimentos. O Hub não sabe o saldo do banco, mas o ProDoctor diz em que conta cada pagamento ou recebimento foi baixado. O campo `conta` de `contas_pagar_receber` tem 10 contas diferentes, e `forma_efetivacao` tem 8 formas de pagamento.

## O que construir
Uma tela **Contas correntes** (`/contas-correntes`), com a permissão `ver_contas`, no mês e na aba:
- **Um cartão por conta:** entradas, saídas e resultado do mês, e quantas contas foram baixadas nela. Usa as cores do finora (rosa, azul, amarelo e oliva, uma por conta).
- **"Ver movimentos":** a lista de contas efetivadas naquela conta no mês, com data, descrição, fornecedor, forma de pagamento e valor. Ela abre a tela de contas filtrada.
- **Sem saldo:** a tela diz que o saldo vem do banco e entra com o Omie (issue 24, contas correntes). Até lá, mostra só o movimento.
- **Exclusões:** transferência entre contas aparece, porque aqui ela é movimento, mas marcada como transferência. Ela não entra no resultado.

## Fora
- **Nova conta, editar e transferência,** como no finora: as contas são do ProDoctor e, depois, do Omie.
- **Conciliação com o extrato:** é do Omie (issue 28).

## A verificar ao começar
- Se o filtro de contas da issue 11 já aceita a conta corrente. Se não, ele ganha esse filtro.
- Se os 10 valores de `conta` são contas de verdade ou também caixas e cartões, para agrupar e nomear.

## Critérios de aceite
- [ ] A soma das contas correntes no mês, sem as transferências, é igual ao realizado do painel na aba Todas.
- [ ] Cada cartão abre a lista de movimentos com o mesmo total.
