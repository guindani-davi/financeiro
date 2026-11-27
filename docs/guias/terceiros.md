# Terceiros: pessoas, rateio e reembolsos

Para gastos divididos com outras pessoas (pai, mãe, amigos). Tudo aqui é do casal: os dois veem e alteram, e fica registrado no log.

## Pessoas

Em **Configurações › Pessoas**: nome e, se quiser, CPF ou CNPJ, chave Pix e uma observação. O CPF serve para o app reconhecer o Pix de volta (veja Reembolsos). **Arquivar** tira a pessoa dos formulários; o histórico continua.

## Dividir um gasto

No lançamento (ou na revisão de um que veio do banco), em cada item de despesa: **Dividir com pessoas**.

- Cada parte tem a pessoa e o valor que ela deve devolver. O que sobra é do **casal** (aparece embaixo).
- **Dividir igualmente** divide o item entre o casal e as pessoas listadas; o centavo que sobra fica com o casal (R$ 100,00 ÷ 3 = 33,34 + 33,33 + 33,33).
- **Tudo para a pessoa**: com uma pessoa só, ela fica com o item inteiro.
- Item de **mesada** não é dividido (a outra pessoa veria a mesada), nem receita.

Só a **parte do casal** conta no Início, no orçamento e no previsto × realizado. As partes das pessoas ficam **em aberto** até o reembolso chegar.

## Compra parcelada

Ao dividir uma parcela de uma compra parcelada do cartão, o mesmo rateio vale para as outras parcelas da compra:

- as que já chegaram recebem os mesmos itens e partes;
- as próximas que o banco mandar já chegam classificadas, divididas e revisadas.

Dá para mudar uma parcela depois; a próxima segue a última editada.
Uma parcela que já tem estorno vinculado e ficaria inválida com a cópia fica como está.

## Reembolsos

Um reembolso é uma **entrada** que devolve dinheiro: o Pix do pai, o estorno da loja. Ele **nunca conta como receita**; o que ele faz depende de para onde vai o valor.

- **Lançar à mão**: em Novo lançamento, tipo **Reembolso** (sem itens). Os que vêm do banco como estorno já chegam como reembolso; uma receita importada pode virar reembolso na revisão.
- **Distribuir** (botão *Distribuir o reembolso* no lançamento, ou depois de revisar): o valor vai para
  - **partes de uma pessoa** em aberto: escolha a pessoa e vincule parte a parte ou **Quitar das mais antigas**;
  - **itens de uma compra** (estorno sem pessoa): abate a despesa **no mês da compra**, até a parte do casal no item;
  - o **excedente**: **crédito da pessoa** (abate os próximos valores dela) ou **receita** (Outras receitas › Outros, ou outra subcategoria de receita), no mês do reembolso.
- Um reembolso cobre várias partes, e uma parte pode receber vários reembolsos parciais. A soma nunca passa do reembolso, e uma parte nunca recebe mais que o esperado.

### Sugestões

No topo de **A revisar**, a seção **Reembolsos** sugere, com *Aceitar*, *Distribuir à mão* e *Ignorar*:

- entrada de alguém com o **CPF/CNPJ cadastrado numa pessoa** → as partes em aberto dela, das mais antigas para as mais novas, até o valor (aceitar revisa a entrada como reembolso);
- **estorno no cartão** → a compra do mesmo cartão com o mesmo valor, até 90 dias antes.

### Editar depois

Se um estorno abate um item, esse item não pode sumir nem deixar de ser despesa enquanto o vínculo existir (o app avisa: desvincule o reembolso antes). Mudar a subcategoria ou a descrição do item continua livre.
