# Inspeção dos dados do Meu Pluggy

> Fase 2, primeira tarefa (especificação, 6.4): ver o que o Open Finance entrega de verdade antes de fechar o mapeamento.

O script lê a API do Pluggy com as **suas** credenciais, só em memória, e grava **apenas um relatório anonimizado** em `inspection/` (pasta ignorada pelo Git). O relatório tem nomes de campos, tipos, contagens e valores de catálogo (tipo de conta, status, categoria do provedor). Não tem valores em dinheiro, descrições, nomes, documentos nem números de conta. Um teste (`scripts/pluggy/anonymize.test.mjs`) garante isso com dados falsos.

## 1. Preparar (uma vez, cada um com a própria conta)

1. Em **meu.pluggy.ai**: criar a conta e conectar os seus bancos (cada banco pede o CPF e a aprovação no app dele).
2. Em **dashboard.pluggy.ai**, com a mesma conta: criar uma aplicação.
3. Na aplicação: **Demo → Conectar Conta → MeuPluggy** (não o banco nem o Sandbox) e fazer login com a conta Meu Pluggy. Cada banco vira um item em "Itens Conectados".
4. Guardar no gerenciador de senhas:
   - o **Client ID** (lista de Aplicações);
   - o **Client Secret** (aparece uma vez só; se perder, gere outro na página da aplicação);
   - o **itemId** de cada banco (clique no item em "Itens Conectados").

## 2. Rodar

Na raiz do repositório:

```bash
npm run pluggy:inspect
```

Ele pede o Client ID, o Client Secret (sem mostrar na tela) e os itemIds separados por vírgula. Nada disso é gravado.

## 3. Conferir e compartilhar

1. Abra o arquivo que o script indicar (`inspection/pluggy-<data>.md`) e leia antes de compartilhar.
2. Mande o relatório para o desenvolvimento (ou cole na conversa). Os dois relatórios, o seu e o da Josy, mostram bancos diferentes.

## O que o relatório responde

- Quais tipos de conta e de transação cada banco entrega e com que sinal (débito negativo? compra no cartão positiva?).
- Se há dados de parcela (`creditCardMetadata`) e de Pix (`paymentData`) e com que frequência.
- Se as faturas de cartão (`/bills`) estão disponíveis no Meu Pluggy.
- Se caixinhas, reservas e investimentos aparecem (`/investments`).
- Quando o consentimento expira (a autorização dura 1 ano).
