# Diagramas de sequência

Um diagrama por funcionalidade (caso de uso com fluxo não trivial). Os IDs vêm do [catálogo de casos de uso](../casos-de-uso.md#catálogo). Os diagramas de cada fase são feitos no início dela.

| Diagrama | Casos de uso | Fase |
|---|---|---|
| [Fluxo padrão de requisição](requisicao-padrao.md) | todos (base para CRUDs) | 0 |
| [Entrar](auth-login.md) | UC-01 | 0 |
| [Renovar sessão](auth-refresh.md) | UC-02 | 0 |
| [Renovar sessão no front (401 → refresh → repete)](front-renovar-sessao.md) | UC-02 | 0 |
| [Sair](auth-logout.md) | UC-03 | 0 |
| [Redefinição de senha](auth-password-reset.md) | UC-04, UC-05 | 0 |
| [Backup e teste de restauração](job-backup.md) | — (GitHub Actions) | 0 |
| [Lançar transação manual com itens](tx-lancar-com-itens.md) | UC-12, UC-13 | 1 |
| [Registrar transferência](tx-transferencia.md) | UC-14 | 1 |
| [Anexar e baixar comprovante](tx-anexo.md) | UC-15 | 1 |
| [Consultar transações com privacidade](tx-listar-com-privacidade.md) | UC-16, UC-17 | 1 |
| [Painel do mês (simples)](painel-do-mes.md) | UC-60 | 1 |
| [Conectar conta via Open Finance](of-conectar.md) | UC-20 | 2 |
| [Sincronizar transações e aplicar regras](of-sincronizar.md) | UC-21, UC-22 | 2 |
| [Job diário do planejamento](plan-job-diario.md) | UC-31, UC-38 | 3 |
