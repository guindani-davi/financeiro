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

Por enquanto só conta corrente e cartão de crédito.

## Sincronizar

- **Automático**: todo dia de manhã (cron da Vercel, por volta das 6h).
- **Na hora**: **Sincronizar agora** na conexão. Relê o Pluggy; não força o banco a atualizar (o Meu Pluggy atualiza os bancos uma vez por dia).

O que acontece:

- Na primeira vez, entram as transações a partir do **dia seguinte** ao saldo inicial da conta. Ao criar a conta pelo vínculo, o saldo inicial é o de hoje: o histórico começa amanhã.
- Cada transação entra uma vez só, marcada **A revisar**, e só você a vê até revisar.
- As **pendentes no banco** são atualizadas até serem lançadas. Se uma some do banco, ela é cancelada: sai do saldo e da lista, mas não é apagada.
- No cartão, o sinal é o do app (compra negativa) e a competência é a da fatura prevista.
- Se o saldo do app não bater com o do banco, a conexão mostra a diferença. Em geral é saldo inicial errado ou um lançamento manual repetido.

## Revisar

Em **Lançamentos › A revisar** (ou pelo aviso no Início):

- Abra um lançamento para confirmar o tipo, dividir em itens (subcategorias), ajustar a competência e a descrição e anexar o comprovante. Conta, data e valor são os do banco.
- Ou selecione vários e aplique a mesma subcategoria de uma vez. Pagamentos de fatura, aplicações, resgates e estornos não levam subcategoria: é só confirmar.
- Depois de revisado, o lançamento aparece para a outra pessoa como qualquer outro (a mesada continua privada).
- Enquanto não revisa, o painel mostra o valor como **A classificar**.

## Sugestões de casamento

No topo de **A revisar**, o app sugere juntar o que é a mesma coisa:

- **Transferência entre contas**: a saída numa conta e a entrada na outra, de mesmo valor, até 2 dias de diferença (inclusive um Pix entre vocês dois). Aceita, vira uma transferência e não conta como despesa nem receita.
- **Pagamento de fatura**: a saída da conta corrente e o crédito no cartão. Aceito, vira um pagamento só.
- **Já lançado à mão**: quando você lançou uma compra antes de o banco mandar. Aceito, o lançamento do banco herda as subcategorias, a descrição e os comprovantes, e o manual sai.

**Ignorar** tira a sugestão só para você.

## Faturas e parcelas do cartão

Em **Contas**, abra o cartão e use **Faturas e parcelas**:

- **Faturas fechadas** que o banco informa: competência (mês do vencimento), fechamento, vencimento, total e se está paga, paga em parte ou em aberto.
- **Compras parceladas**: em que parcela está, quanto falta e o **saldo futuro comprometido** do cartão. Só o dono do cartão vê a lista de compras; a outra pessoa vê as faturas e o total comprometido.
- Na lista de lançamentos, a compra parcelada mostra "parcela 3/10".

## Regras

Em **Configurações › Regras** (ou, na revisão, **Criar regra a partir desta**):

- **Quando**: texto na descrição do banco, conta, entrada/saída, categoria do banco, documento da outra ponta do Pix e faixa de valor. Todas as preenchidas precisam casar.
- **Então**: tipo, subcategoria, pagar uma conta da casa do mês ([planejamento](planejamento.md)) e, se quiser, já marcar como revisada.
- A primeira regra que casar, pela prioridade (menor primeiro), decide. Elas valem para o que chega a partir de agora; para o que já está em **A revisar**, use **Aplicar regras**.
- As regras são do casal, menos as que levam à mesada (subcategoria privada): essas só você vê e só valem nas suas contas.

## Renovar e desconectar

- O consentimento vale 1 ano. Ao renovar no Meu Pluggy o itemId pode mudar: use **Trocar itemId**.
- **Desconectar** volta as contas vinculadas a manuais. Os lançamentos já importados continuam.

## Implantação

A sincronização automática precisa da variável `CRON_SECRET` na Vercel (pelo menos 32 caracteres aleatórios): a Vercel manda o valor ao chamar o cron. Sem ela, só o botão funciona.

A API precisa da variável `ENCRYPTION_KEY` na Vercel (32 bytes aleatórios em base64). Sem ela, as rotas do Open Finance respondem erro e o resto do app funciona normalmente. Se a chave for trocada ou perdida, as credenciais salvas deixam de abrir e cada um cadastra o secret de novo (nenhum outro dado depende dela).
