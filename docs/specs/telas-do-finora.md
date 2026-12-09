# Telas do finora no Hub

**Origem:** conversa de 02/12/2026. O usuário quer as telas e o funcionamento do protótipo **finora** (pasta `controle-financeiro`, fora do repositório) no Hub. A identidade visual entrou em `bffd230` e o painel no formato do dashboard do finora entrou em `4bdc863`.

## Decisão
O finora é o **desenho das telas**, não a base do código. Ele guarda dados inventados no navegador, calcula dinheiro com número aproximado e deixa editar e excluir qualquer lançamento. O Hub continua sendo o sistema:
- o ProDoctor é a fonte, e o Hub nunca sobrescreve o que vem de lá;
- o dinheiro é exato (ADR-0004) e não há dado de paciente (ADR-0005);
- cada tela tem perfil e auditoria;
- o que o finora faz com botão (dar baixa, lançar, conciliar) vira tarefa enviada ao Omie (ADR-0006, issues 26 a 28).

Cada tela do finora vira uma issue. A issue copia o layout e o funcionamento de leitura, e troca a fonte dos dados pelas tabelas reais.

## Regras para todas as issues desta lista
- **Referência visual:** o arquivo da tela em `controle-financeiro/js/pages/`, com o CSS em `controle-financeiro/css/styles.css`. Use os componentes e as cores do Hub (`globals.css`), não o CSS do finora.
- **Responsivo como o finora:**
  - abaixo de 1200px, as grades de 4 colunas viram 2 e as colunas lado a lado viram uma;
  - abaixo de 820px, tudo vira uma coluna e as tabelas rolam dentro do cartão.
- **Mês, comparação e aba** vêm do controle comum (issue 12). Toda tela nova entra no menu e na busca rápida (⌘K) com a sua permissão.
- **Somas no banco** com `numeric`, devolvidas como texto. A tela só formata. As exclusões do resultado continuam num lugar só (`contas_do_resultado`).
- **Botão de ação** (baixar, pagar, lançar, fechar) só entra quando a issue do Omie correspondente estiver pronta. Até lá, o botão abre a tela de contas já filtrada.
- **Sem fonte, sem número:** o que o Hub não tem aparece como "—", com o motivo escrito, e nunca como estimativa.

## Mapa
| Finora | Issue | Situação |
|---|---|---|
| Dashboard | — | Feito (`4bdc863`) |
| Contas a pagar e a receber | 30 | Feita |
| Agenda financeira | 31 | Removida do Hub em 09/12/2026 (decisão da gestão) |
| Fluxo de caixa | 32 | Removido do Hub em 09/12/2026 (decisão da gestão) |
| DRE gerencial | 33 | Pronta (decidida pelas [planilhas da clínica](planilhas-da-clinica.md)) |
| Relatórios | 34 | Feita |
| Médicos e produtividade | 35 | Feita |
| Convênios | 36 | Feita |
| Repasse médico | 37 | Feita |
| Produção | 38 | Feita |
| Cadastros | 39 | Feita |
| Contas bancárias | 40 | Removida do Hub em 09/12/2026 (decisão da gestão) |
| Orçado × realizado (em Relatórios) | 41 | Espera decisão da gestão |
| Conciliação bancária | 28 | Vem com o Omie |
| Exportações no formato da clínica | 42 | Pronta |
| Configurações (backup e restaurar) | — | Não se aplica: o Hub tem banco. O equivalente é a tela de usuários (29). |

## Ordem sugerida
1. **30, 31 e 38:** as que o usuário mais abre, com dados prontos.
2. **37, 35 e 36:** a parte da clínica (repasse, médicos e convênios), que lê os atendimentos (`recebiveis`).
3. **32, 34, 39 e 40.**
4. **33 e 41,** depois das decisões da gestão.
