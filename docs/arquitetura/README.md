# Arquitetura

> Arquitetura e padrões de código do app em produção (fases 0 a 6), atualizada em 2026-12-01. Base: [especificação](../especificacao.md) e o repositório de referência [`base-saas`](../referencia-base-saas.md).

## Documentos

| Documento | Conteúdo | Status |
|---|---|---|
| [01 — Monorepo](01-monorepo.md) | Estrutura de pastas, workspaces, ferramentas, scripts, hooks, CI/CD e deploy | Vigente |
| [02 — Back-end](02-backend.md) | Camadas, convenções de código, erros, banco, autenticação, testes | Vigente |
| [03 — Front-end](03-frontend.md) | Angular 22, estrutura por feature, OO no front, stores com signals, Signal Forms, HTTP e sessão, UI, testes | Vigente |
| [04 — Banco de dados](04-banco-de-dados.md) | Migrations, convenções de schema, auditoria, permissões, funções SQL, testes pgTAP, Storage e backups | Vigente |

## Diagramas

| Diagrama | Arquivo |
|---|---|
| Casos de uso | [diagramas/casos-de-uso.md](diagramas/casos-de-uso.md) |
| Classes do back-end | [diagramas/classes-backend.md](diagramas/classes-backend.md) |
| Classes do front-end | [diagramas/classes-frontend.md](diagramas/classes-frontend.md) |
| Modelo de dados (ER) | [diagramas/modelo-de-dados.md](diagramas/modelo-de-dados.md) |
| Sequência | [diagramas/sequencia/](diagramas/sequencia/README.md) |

### Convenções de diagramas

- **Ferramenta**: [Mermaid](https://mermaid.js.org/), em blocos ` ```mermaid ` dentro de arquivos Markdown. O texto fica versionado no Git e é renderizado como imagem.
- **Onde visualizar**:
  - **GitHub**: renderiza os blocos automaticamente ao abrir o arquivo.
  - **VS Code**: extensão *Markdown Preview Mermaid Support* (`bierner.markdown-mermaid`) e a pré-visualização do Markdown (`Ctrl+Shift+V`).
  - **Editor online**: [mermaid.live](https://mermaid.live) para rascunhar.
- **Casos de uso**: o Mermaid só tem diagrama de casos de uso em beta (`usecase-beta`, versão 12+), e o GitHub pode ainda não suportar. Por isso usamos **flowchart** com a notação: atores como nós retangulares, casos de uso como elipses (`([...])`) e o sistema como `subgraph`.
- **Sequência**: **um diagrama por funcionalidade** (caso de uso com fluxo não trivial), feitos à medida que cada fase do roadmap começa. CRUDs simples seguem o fluxo padrão de requisição e não ganham diagrama próprio.
- **Classes**: um diagrama da infraestrutura comum e um por módulo de domínio relevante.
- **Modelo de dados**: `erDiagram`, um por domínio, sem as colunas de auditoria. Atualizado na mesma migration que muda a tabela.
- **Idioma**: textos em português; nomes de classes, métodos e tabelas em inglês, iguais aos do código.
- **Atualização**: diagrama desatualizado é bug. Quem altera o fluxo ou a estrutura atualiza o diagrama no mesmo commit.
