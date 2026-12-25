# Autenticação, tokens e deploy — decreto.ao

## Componentes actuais

- O browser carrega o SDK JavaScript do Nhost e cria o cliente com o subdomínio público e região.
- A rota pública `GET /api/config` entrega apenas o endereço OAuth validado a partir da variável de ambiente de servidor; não expõe segredos.
- O login usa o provider GitHub através de Nhost Auth.
- O browser cria um par PKCE, guarda temporariamente o verifier em `localStorage` e envia o challenge ao Nhost.
- O provider redirecciona para `NHOST_OAUTH_REDIRECT_URL`; o Nhost tem de ter a mesma URL exacta permitida em Auth > Redirect URLs.
- No callback, o browser lê `code`, consome e remove o PKCE verifier e chama `tokenExchange`.
- O SDK mantém a sessão do utilizador no browser; o logout envia o refresh token ao Nhost e limpa a sessão local.

## Fluxo de pedidos actual

1. O utilizador selecciona “Entrar com GitHub”.
2. O frontend inicia OAuth com PKCE e `redirectTo`.
3. O GitHub autentica o utilizador através do Nhost.
4. O Nhost redirecciona para a aplicação com um authorization code.
5. A aplicação troca o code + verifier por uma sessão Nhost.
6. O frontend chama `/api/perguntar` sem `Authorization` e sem cookies de sessão encaminhados deliberadamente.
7. A API usa segredos de servidor para Tavily, Groq e PostgreSQL/Nhost.

**Limitação de segurança importante:** neste estado do código, o login serve apenas para apresentar estado de sessão na interface. As rotas `/api/perguntar`, `/api/pesquisa` e `/api/fontes-web` não validam a sessão do utilizador. Por isso, o login não protege a API nem estabelece autorização. Não se deve anunciar a aplicação como área privada até implementar e testar validação JWT server-side e uma política de permissões.

## Credenciais e tokens

- `NHOST_DATABASE_URL`, `GROQ_API_KEY` e `TAVILY_API_KEY` são segredos apenas de servidor e devem existir em Vercel Environment Variables. Nunca usar prefixos públicos `VITE_`, `NEXT_PUBLIC_` ou inseri-los no HTML.
- O subdomínio e a região Nhost usados para inicializar o SDK são identificadores públicos, não passwords.
- O authorization code OAuth é de curta duração e só deve ser trocado uma vez, com o PKCE verifier correspondente.
- O PKCE verifier é temporário e removido da storage assim que consumido.
- Access/refresh tokens são geridos pelo SDK Nhost no browser. O access token não deve ser gravado em logs nem enviado para serviços externos.
- Para proteger APIs no futuro: enviar `Authorization: Bearer <accessToken>` e validar assinatura, issuer, audience, expiração e claims no servidor com configuração Nhost; rejeitar tokens ausentes/inválidos com 401. Verificar permissões antes de operações privilegiadas.

## Configuração da Vercel e Nhost

1. Na Vercel, definir `NHOST_OAUTH_REDIRECT_URL` com a URL canónica HTTPS final. O frontend obtém este valor por `GET /api/config`, em tempo de execução; não depende de variáveis `VITE_` nem de rebuild para o ler.
2. No Nhost, adicionar exactamente a mesma URL em Auth > Redirect URLs. Esquema, hostname, caminho e barra final têm de coincidir.
3. Confirmar o callback OAuth GitHub configurado no provider Nhost de acordo com as instruções do painel Nhost; não usar a URL da Vercel como callback do GitHub salvo quando o painel explicitamente o exigir.
4. Definir as variáveis de servidor: `NHOST_DATABASE_URL`, `LEGAL_SOURCE_VALIDATION_STATUS`, `GROQ_API_KEY`, `GROQ_MODEL`, `TAVILY_API_KEY`.
5. Aplicar as variáveis a Production e Preview apenas quando apropriado e redeploy.
6. Não adicionar credenciais ao repositório. O ficheiro `.env.example` contém apenas nomes e exemplos vazios.

## Vercel runtime

O projecto é uma aplicação Node.js ESM, com handlers em `api/*.js` e módulos partilhados em `src/*.mjs`. Não há runtime Python nesta árvore. `vercel.json` configura os handlers JavaScript. O limite de duração deve respeitar o máximo disponibilizado pelo plano e pelas opções de Fluid Compute da conta; não se deve assumir que um valor maior é aceite no plano Hobby.

## Âmbito e dados

Esta documentação não executa SQL, migrações, ingestões nem escritas na base de dados. A instância exclusiva PostgreSQL do Nhost mantém-se separada do projecto Supabase `justiça`.
