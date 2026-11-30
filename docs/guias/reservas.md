# Reservas

> Regras em [casos de uso, UC-53, UC-54 e UC-37](../arquitetura/diagramas/casos-de-uso.md#uc-53-gerenciar-reservas). O dinheiro fica nas caixinhas ([investimentos](investimentos.md)); a reserva diz para que ele serve.

## Criar uma reserva

Em **Patrimônio › Reservas › Nova reserva**: nome, alvo (opcional) e prioridade (0 = mais importante).

- Sugestão para começar: **Reserva de emergência** e **Amortização do financiamento**.
- Na tela da reserva, **Editar** muda os dados (e a data do alvo); **Arquivar** tira da lista e do Início.

## Vincular caixinhas

Na reserva, **Vincular caixinha**:

| Quanto dela | Exemplo | Conta na reserva |
|---|---|---|
| A caixinha inteira | caixinha comum → emergência | todo o saldo |
| Um percentual | 60% da Turbo | 60% do saldo |
| Um valor fixo | R$ 2.000 da Turbo | R$ 2.000 (ou o saldo, se for menor) |

- **A partir de**: a data em que o vínculo começa a valer.
- No mesmo dia, uma caixinha não passa de 100% somando as reservas; a vinculada inteira não se divide com outra reserva.
- Para mudar a parte, **Encerrar** o vínculo atual numa data e vincular de novo a partir dela: o histórico de antes continua igual.
- Vinculou errado? Encerre no próprio dia em que começa: o vínculo some.

## Acompanhar

- **Reservas**: saldo de cada uma, % do alvo, barra de progresso e a projeção ("no ritmo dos últimos 6 meses, o alvo chega em N meses").
- Na reserva: as caixinhas vinculadas (vigentes e encerradas) e o saldo mês a mês.
- **Início**: as reservas com saldo e % do alvo, e o **patrimônio** (contas, benefício e caixinhas, menos o que se deve nos cartões e no financiamento).

## Destinar a sobra da mesada

Sobrou mesada? Faça o aporte na caixinha (Patrimônio › Investimentos) e, em **Planejamento › Mesada**, **Destinar a uma reserva**:

1. escolha o aporte (dos últimos 60 dias, numa caixinha vinculada a uma reserva);
2. a reserva e o valor (até o seu acumulado e o que resta do aporte).

O valor sai do seu acumulado. **Desfazer** devolve. Só você vê as suas destinações.
