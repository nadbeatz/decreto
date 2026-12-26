# Persistência documental e fila de revisão — decreto.ao

## Componentes

- `src/document-workflow.mjs`: constrói fichas e itens de revisão; mantém os estados iniciais `not_validated` e `pending_review`.
- `src/nhost-document-store.mjs`: adaptador PostgreSQL para guardar ficha e fila numa única transacção.
- `migrations/001_document_intake_and_review_queue.sql`: migração aditiva com tabelas próprias para pré-ingestão e revisão.
- `api/revisao-documental.js`: API privada para inserir uma ficha na fila (POST) e consultar a fila (GET).

## Persistência e deduplicação

A tabela `document_intake_records` possui uma restrição UNIQUE em `deduplication_key`. A inserção usa `ON CONFLICT DO NOTHING`; a ficha e o item de revisão são criados na mesma transacção. Se a chave já existir, a API devolve `inserted: false` e não cria um segundo item.

As tabelas são separadas de `legal_sources`, `legal_acts`, `legal_versions`, `legal_provisions` e `source_chunks`. Assim, a descoberta não altera o corpus jurídico usado para respostas.

## API privada

Configurar `DOCUMENT_REVIEW_API_TOKEN` na Vercel com um valor aleatório de pelo menos 32 caracteres. O endpoint exige `Authorization: Bearer <token>` em todas as chamadas. Sem token, devolve 503; sem autorização, 401.

- `POST /api/revisao-documental`: recebe os metadados candidatos, cria a ficha e adiciona à fila. O estado da fonte é sempre forçado para `unverified`; o estado jurídico permanece `not_validated`.
- `GET /api/revisao-documental?status=pending_review&limit=50`: lista itens da fila. O limite é restringido no servidor.

O token é um segredo de servidor. Não o colocar no frontend, no GitHub, em logs, mensagens ou no monitor público. O endpoint não deve ser chamado directamente pelo browser.

## Activação necessária

A implementação está pronta no código, mas não se considera operacional em produção até:
1. Aplicar a migração no projecto Nhost exclusivo do decreto.ao;
2. Configurar `NHOST_DATABASE_URL` e `DOCUMENT_REVIEW_API_TOKEN` nas variáveis de ambiente da Vercel;
3. Confirmar que o token só fica disponível ao processo autorizado de monitorização/revisão;
4. Fazer um teste controlado de inserção e deduplicação, seguido de consulta GET;
5. Verificar logs e permissões.

A migração ainda não foi executada e não foram feitas escritas na Nhost durante o desenvolvimento. Não foi possível aplicar SQL remotamente porque esta sessão não dispõe de uma ligação administrativa ao projecto Nhost nem de credenciais de acesso. Não enviar passwords ou tokens no chat.

## Ingestão e indexação do corpus jurídico

A fila de revisão é uma área de quarentena documental, não a ingestão jurídica final. Após revisão humana, uma etapa separada deverá:
- Confirmar a publicação oficial e o documento integral;
- Extrair e validar texto, páginas, artigos, datas e alterações;
- Criar ou actualizar `legal_sources`, `legal_acts`, `legal_versions` e `legal_provisions`;
- Marcar a versão como verificada apenas após aprovação documental humana.

A indexação vectorial fica bloqueada até à aprovação e à definição do modelo de embeddings. A dimensão existente `vector(1536)` não pode ser alterada ou reduzida implicitamente.

## Segurança e limites

- Não tocar no projecto Supabase `justiça`.
- Não inserir credenciais no repositório.
- Não marcar fontes ou diplomas como juridicamente validados automaticamente.
- Não importar directamente resultados de pesquisa web para o corpus.
- Não executar a migração contra outra base de dados que não seja a instância Nhost dedicada do decreto.ao.
