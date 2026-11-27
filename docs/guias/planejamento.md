# Planejamento

Em **Planejamento** (no menu; "Plano" no celular). Tudo aqui é do casal: os dois veem e alteram, e fica registrado no log.

## Contas da casa

Cada **compromisso** é algo que se repete todo mês: conta de luz, condomínio, internet, salário, aulas.

### Cadastrar

Em **Novo compromisso**:

- **Nome**, **tipo** (despesa ou receita) e **subcategoria**. A mesada não entra: os compromissos são do casal.
- **Vence no dia**: num mês mais curto, vale o último dia (dia 31 em fevereiro vira 28 ou 29).
- **Como é o valor**:
  - **Fixo**: o mesmo todo mês (internet, condomínio);
  - **Estimado**: um valor de partida (luz, água); a partir do próximo PR, a média das últimas contas pagas;
  - **Informado a cada mês**: aparece como "a informar" até alguém digitar (parcela do apartamento).
- **Começa em**: o primeiro mês que aparece.
- **Responsável**, **conta habitual**, **meio de pagamento** e **quantos dias antes lembrar** (os lembretes chegam num PR seguinte).
- **Essencial**: continua no previsto do modo Emergência (próximos PRs).

### Mudar o valor

Em **Editar compromisso**, preencha **Novo valor** e **Vale a partir de**. Os meses anteriores não mudam. Para mudar só um mês, use **Mudar previsto** na conta daquele mês.

### O mês

A tela mostra as contas do mês por vencimento, com **Previsto**, **Pago** e **A pagar** (na aba Receitas: recebido e a receber). Use as setas para ir a outros meses: os meses futuros aparecem sozinhos.

- **Atrasada**: passou do vencimento e ninguém ligou o pagamento.
- **Ligar pagamento**: mostra os lançamentos de até 15 dias antes ou depois do vencimento, ainda não ligados a outra conta. Escolha o que pagou. A conta fica **Paga**, com o valor, a data, a conta e quem pagou (o dono da conta). Só despesa paga conta (e só receita é entrada prevista).
- **Informar valor** / **Mudar previsto**: o valor daquele mês. **Voltar ao calculado** desfaz.
- **Pular**: o mês não teve a conta (ex.: isenção), com o motivo.
- **Desfazer**: paga ou pulada volta a prevista.

Se o lançamento ligado for excluído, ou o banco cancelar a transação, a conta volta a prevista.

### Arquivar

**Arquivar** tira o compromisso dos próximos meses. O mês atual e os anteriores ficam como estão. **Reativar** traz de volta.

## Implantação

O job diário `GET /api/jobs/daily-planning` (cron da Vercel às 7h de São Paulo) cria as contas do mês atual e do seguinte. Usa o mesmo `CRON_SECRET` da sincronização.
