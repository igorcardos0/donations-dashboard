# 01 — Mudanças de autenticação no backend (NestJS)

**Para:** quem mantém o `webhooks-nest-back`.
**Resumo:** o `POST /auth/login` passa a **devolver o token de sessão**. O formato do token é exatamente o que o Next já gera hoje, então o `SessionGuard` **não muda** e o painel Next continua funcionando durante a transição.

---

## Por que mudar

Hoje o fluxo é:

1. O servidor do Next chama `POST /auth/login`. O backend só valida a senha e devolve `{ ok, user: { email } }`.
2. **O Next assina o token** com `AUTH_SECRET` (`webhooks-next-front/src/lib/session.ts`) e guarda num cookie httpOnly.
3. O Next repassa esse token ao backend em `Authorization: Bearer …`, e o `SessionGuard` valida com o mesmo `AUTH_SECRET`.

O novo painel é uma SPA (Angular) que roda no navegador. Um segredo no navegador deixa de ser segredo, então **quem assina o token passa a ser o backend**.

---

## 1. `POST /auth/login` (alterado)

### Requisição

```http
POST /api/auth/login
Content-Type: application/json

{ "email": "ana@lusa.org", "password": "••••••", "remember": true }
```

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `email` | string | sim | case-insensitive |
| `password` | string | sim | |
| `remember` | boolean | não | `true` = sessão de 30 dias; `false`/ausente = 12 horas (mesmos valores do Next) |

### Resposta 200

```json
{
  "ok": true,
  "token": "eyJlbWFpbCI6ImFuYUBsdXNhLm9yZyIsImlhdCI6MTc5MDE5MDAwMCwiZXhwIjoxNzkwMjMzMjAwfQ.q3v…",
  "expiresAt": "2026-09-24T07:00:00.000Z",
  "user": { "id": 1, "email": "ana@lusa.org", "name": "Ana", "isAdmin": true, "permissions": [] }
}
```

- `user` tem o mesmo formato de `GET /users/me` (`CurrentUser`). O front ainda chama `/users/me` logo depois do login, que continua sendo a fonte da verdade das permissões.
- Campos novos não quebram o Next, que só lê `user.email`.

### Erros

| Status | Quando | Corpo |
|---|---|---|
| 400 | e-mail ou senha ausentes | `{ ok:false, statusCode:400, message:"Informe e-mail e senha.", error:"Bad Request" }` |
| 401 | credenciais inválidas **ou** usuário inativo | `{ ok:false, statusCode:401, message:"E-mail ou senha inválidos.", error:"Unauthorized" }` — mensagem genérica, sem dizer qual dos dois errou |
| 429 | limite de tentativas (item 4) | `{ ok:false, statusCode:429, message:"Muitas tentativas. Aguarde um minuto." }` |

### Formato do token (idêntico ao do Next)

```
base64url(JSON{ email, iat, exp }) + "." + base64url(HMAC-SHA256(payloadB64, AUTH_SECRET))
```

- `iat` e `exp` em **segundos**.
- base64url **sem** padding (`=`).
- A assinatura é o HMAC do **texto base64url do payload** (não do JSON cru).

Exemplo de implementação (adapte aos nomes de serviços do projeto):

```ts
// src/auth/session-token.ts
import { createHmac } from 'node:crypto';

export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 h
export const SESSION_REMEMBER_MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

export function createSessionToken(email: string, maxAgeSec: number, secret = process.env.AUTH_SECRET!) {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + maxAgeSec;
  const payload = Buffer.from(JSON.stringify({ email, iat, exp })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return { token: `${payload}.${signature}`, exp };
}
```

```ts
// src/auth/auth.controller.ts (trecho)
@Post('login')
@Throttle({ default: { limit: 5, ttl: 60_000 } })
async login(@Body() dto: LoginDto) {
  const user = await this.authService.validateCredentials(dto.email, dto.password); // já existe hoje
  if (!user || !user.isActive) throw new UnauthorizedException('E-mail ou senha inválidos.');

  const maxAge = dto.remember ? SESSION_REMEMBER_MAX_AGE : SESSION_MAX_AGE;
  const { token, exp } = createSessionToken(user.email, maxAge);
  await this.usersService.touchLastLogin(user.id);

  return {
    ok: true,
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
    user: { id: user.id, email: user.email, name: user.name, isAdmin: user.isAdmin, permissions: user.permissions },
  };
}
```

> O `SessionGuard` já verifica esse formato com `AUTH_SECRET`. **Nada muda nele.** O backend simulado do front (`src/mocks/db/token.ts`) implementa o mesmo algoritmo e serve de referência.

---

## 2. `POST /auth/logout` (novo, simples)

```http
POST /api/auth/logout
Authorization: Bearer <token>
```

Resposta: `200 { "ok": true }`. Sem estado no modo Bearer: o front apaga o token local. O front chama e não espera resposta.

Se o item 5 (revogação) for implementado, o logout grava `sessions_revoked_at = now()` do usuário.

---

## 3. CORS

Só é necessário quando o front e a API ficam em **origens diferentes** (topologia B do doc 02). Com reverse proxy no mesmo domínio (topologia A) não precisa.

```ts
// main.ts
app.enableCors({
  origin: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],
  credentials: false, // Bearer não precisa de cookies
  maxAge: 600,
});
```

`.env`: `CORS_ORIGINS=https://painel.example.org,http://localhost:4200`

---

## 4. Limite de tentativas no login

Com o token saindo direto do backend, o login fica exposto ao navegador. Use `@nestjs/throttler`: 5 tentativas por minuto por IP + e-mail no `POST /auth/login`. Resposta 429 com mensagem em pt-BR.

---

## 5. (Opcional, recomendado) Revogar sessões

O token é *stateless*. Para "sair de todos os dispositivos", desativar um usuário ou trocar a senha com efeito imediato:

- Coluna `users.sessions_revoked_at TIMESTAMP NULL`.
- No `SessionGuard`, recusar tokens com `iat < sessions_revoked_at`.
- Preencher a coluna no logout, na troca de senha (`PATCH /users/:id/password`) e ao desativar o usuário.

---

## 6. (Opcional) Modo cookie httpOnly

Mais resistente a XSS, mas exige front e API no mesmo site (`painel.x.org` + `api.x.org`) e cuidado com CSRF. O front já suporta: `config.json → "authMode": "cookie"` passa a usar `withCredentials` em vez do header. Nesse modo o login grava `Set-Cookie: nova_session=<token>; HttpOnly; Secure; SameSite=Lax; Path=/` e o `SessionGuard` passa a aceitar o cookie além do header. **Não é necessário para a v1.**

---

## Como testar

```bash
# 1) login devolve token
curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@exemplo.org","password":"SENHA","remember":false}' | jq

# 2) o token funciona nas rotas protegidas (SessionGuard inalterado)
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@exemplo.org","password":"SENHA"}' | jq -r .token)
curl -s http://localhost:3000/api/users/me -H "Authorization: Bearer $TOKEN" | jq

# 3) senha errada → 401 genérico
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' -d '{"email":"admin@exemplo.org","password":"x"}'
```

### Checklist

- [ ] Login devolve `token`, `expiresAt` e `user`.
- [ ] `remember:true` gera `exp` 30 dias à frente; sem ele, 12 h.
- [ ] Token do login é aceito em `GET /users/me`.
- [ ] Token gerado pelo Next continua aceito (mesmo segredo e formato).
- [ ] Usuário inativo recebe 401 com a mesma mensagem de senha errada.
- [ ] 6ª tentativa em 1 minuto recebe 429.
- [ ] CORS liberado só para as origens do `CORS_ORIGINS` (se usar a topologia B).
- [ ] Painel Next continua entrando normalmente.
