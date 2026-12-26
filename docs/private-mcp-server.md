# Servidor MCP privado do decreto.ao

Endpoint Vercel: `/api/mcp` (Streamable HTTP, modo stateless).

## Ferramentas disponibilizadas

- `decreto_status`: consulta somente leitura da conectividade PostgreSQL e da presença das tabelas de intake/revisão.
- `listar_fila_revisao`: lista itens da fila de revisão humana, sem alterar estados.

O servidor não disponibiliza ferramentas para ingestão, indexação, validação jurídica, migrações ou escrita no corpus.

## Configuração Vercel

Definir `NHOST_DATABASE_URL` para a instância PostgreSQL exclusiva do decreto.ao e `DOCUMENT_REVIEW_API_TOKEN` com um segredo aleatório forte (mínimo 32 caracteres). Nunca reutilizar credenciais do Supabase justiça nem colocar segredos no Git.

A autenticação HTTP actual usa Bearer token partilhado. Antes de ligar o endpoint a um plugin remoto multiutilizador, é necessário configurar um mecanismo OAuth/OIDC suportado pelo cliente MCP ou um fluxo de credenciais seguro por utilizador. Não publicar nem distribuir o token estático num manifesto de plugin.

## Segurança

- Todas as chamadas MCP exigem Bearer token.
- O endpoint de diagnóstico e as ferramentas MCP fazem apenas SELECT.
- Os erros de ligação não devolvem credenciais ou detalhes internos.
- A fila mantém os estados jurídicos como não validados até revisão humana.
