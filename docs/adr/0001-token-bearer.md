# ADR 0001 — Sessão com token Bearer emitido pelo backend

**Status:** aceito (v1).

**Contexto.** No Next, o servidor do front assinava o token com `AUTH_SECRET`. Uma SPA não pode guardar esse segredo.

**Decisão.** O backend passa a emitir o token no `POST /auth/login`, **no mesmo formato** que o Next usa hoje ([doc backend 01](../backend/01-mudancas-auth.md)). O front envia `Authorization: Bearer`. O token fica em `localStorage` com "Permanecer conectado" (30 dias) ou em `sessionStorage` sem ele (12 h).

**Consequências.**
- `SessionGuard` inalterado; Next e Angular convivem.
- Sem CORS em mesma origem; sem CSRF (não é cookie).
- Risco de XSS lendo o token: mitigado por CSP e pelo Angular escapar o conteúdo; o modo cookie httpOnly fica documentado como endurecimento opcional (`authMode: "cookie"`).
