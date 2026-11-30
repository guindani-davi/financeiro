# Relatórios

> Regras em [casos de uso, UC-61](../arquitetura/diagramas/casos-de-uso.md#uc-61-gerar-relatórios).

Em **Relatórios** (menu principal), escolha o período (padrão: os últimos 12 meses) e, se quiser, a **pessoa** (dono da conta: você, o outro ou o Casal) e uma **conta**.

| Aba | O que mostra |
|---|---|
| Despesas por categoria | total do período por categoria, com o % e a média por mês; abra a categoria para ver as subcategorias |
| Evolução | receitas, despesas e saldo de cada mês, com barras; escolha uma categoria para ver o total dela mês a mês |
| Receitas por fonte | total do período por fonte (salário, Caju, rendimentos…), com o %; abra para ver o mês a mês. O que entrou em conta de benefício vem marcado |

- Mesma base do Início: competência e a parte do casal (depois das divisões, reembolsos e baixas). Transferências, aportes e pagamentos de fatura ficam fora.
- A mesada (e a receita privada) do outro aparece numa linha só; ao filtrar por uma conta, ela não aparece.
- O período vai até 36 meses.

## Exportar os lançamentos (CSV)

Em **Lançamentos**, **Exportar CSV** baixa os lançamentos com os filtros da tela (mês, conta, tipo, busca), todos de uma vez:

- uma linha por item (data, competência, conta, tipo, descrição, categoria, subcategoria, valor do item, valor do lançamento, parcela e com quem foi dividido);
- abre direto no Excel em português (`;`, vírgula decimal e acentos certos);
- só o que você vê na lista: a mesada do outro não entra.

## Histórico

No lançamento, na transferência, na conta, na reserva, na caixinha e no financiamento, **Histórico** mostra quem criou, alterou ou excluiu, quando e o que mudou (antes → depois).

- Uma linha por gravação: mudar a descrição e um item juntos aparece como uma alteração só.
- Na conta do outro, a mesada não aparece (nem o valor do lançamento, se ele tiver parte da mesada).
