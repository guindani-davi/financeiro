# Anexar e baixar comprovante (UC-15)

O navegador nunca fala com o Supabase: o envio passa pela API, e o download usa uma URL assinada de curta duração gerada pela API.

## Envio

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AttachmentsController
    participant S as AttachmentsService
    participant TS as TransactionsService
    participant ST as SupabaseStorageService
    participant Rp as AttachmentsRepository
    participant DB as Postgres

    U->>W: escolhe o arquivo
    W->>W: foto? reduz até caber em 4 MB
    W->>C: POST /api/transactions/:id/attachments (multipart, até 4 MB)
    C->>S: upload(transactionId, arquivo, ctx)
    S->>TS: assertCanEdit(transactionId, ctx) (G1)
    alt sem permissão ou transação não visível
        S-->>W: 403 / 404
    end
    S->>S: tipo pelo conteúdo (assinatura do arquivo): PDF, JPEG, PNG ou HEIC
    alt tipo não permitido ou arquivo grande demais
        S-->>W: 422
    end
    S->>S: caminho transactions/aaaa/mm/<uuid>.<ext>
    S->>ST: upload(caminho, bytes, contentType)
    ST-->>S: ok
    S->>Rp: create(attachment)
    alt falha ao registrar
        Rp-->>S: erro
        S->>ST: remove(caminho) (compensação)
        S-->>W: 5xx
    else ok
        Rp-->>S: Attachment
        S-->>C: Attachment
        C-->>W: 201 { data }
    end
```

## Download

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AttachmentsController
    participant S as AttachmentsService
    participant TS as TransactionsService
    participant ST as SupabaseStorageService

    U->>W: toca no anexo
    W->>C: GET /api/attachments/:id/download-url
    C->>S: getDownloadUrl(id, ctx)
    S->>TS: findVisible(transactionId, ctx)
    alt transação com item privado e ctx.userId não é o dono da conta
        S-->>W: 404 (o anexo "não existe" para quem não vê)
    end
    S->>ST: createSignedUrl(caminho, 300 s, nome original)
    ST-->>S: URL assinada
    S-->>W: 200 { data: { url, expiresAt } }
    W->>W: abre a URL numa aba nova
```
