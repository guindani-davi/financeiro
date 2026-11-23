# Conectar os bancos (Open Finance)

Cada um faz isso com a própria conta do Meu Pluggy, em **Configurações › Open Finance**. A outra pessoa não vê as suas credenciais nem as suas conexões (G8).

## 1. Credenciais (uma vez)

1. Em **dashboard.pluggy.ai**, na sua aplicação (a mesma do guia de [inspeção](pluggy-inspecao.md)): copie o **Client ID** e o **Client Secret**. Se não tiver mais o secret, gere outro na página da aplicação.
2. No app: cole os dois e clique em **Testar e salvar**. O app testa no Pluggy antes de gravar; o secret fica cifrado (AES-256-GCM) e nunca mais aparece na tela.

## 2. Conectar um banco

1. Em **dashboard.pluggy.ai › Demo › Itens Conectados**, clique no banco e copie o **itemId**.
2. No app: cole o itemId, escolha a instituição e clique em **Conectar**. O Pluggy não informa o banco de um item do Meu Pluggy, por isso a escolha é sua.

## 3. Escolher as contas

Em **Contas do banco**, para cada conta do Pluggy:

- **Não importar**: nada chega dela (G9);
- **Criar conta nova**: cria a conta no app, com o saldo de hoje como saldo inicial;
- **uma conta existente**: liga a uma conta sua, do mesmo tipo, que ainda não esteja ligada a outro banco.

Por enquanto só conta corrente e cartão de crédito. A importação dos lançamentos chega no próximo PR (sincronização).

## Renovar e desconectar

- O consentimento vale 1 ano. Ao renovar no Meu Pluggy o itemId pode mudar: use **Trocar itemId**.
- **Desconectar** volta as contas vinculadas a manuais. Os lançamentos já importados continuam.

## Implantação

A API precisa da variável `ENCRYPTION_KEY` na Vercel (32 bytes aleatórios em base64). Sem ela, as rotas do Open Finance respondem erro e o resto do app funciona normalmente. Se a chave for trocada ou perdida, as credenciais salvas deixam de abrir e cada um cadastra o secret de novo (nenhum outro dado depende dela).
