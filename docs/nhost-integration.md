# Integração Nhost — decreto.ao

## Estado

Esta branch inicia a adaptação do repositório ao esquema Nhost confirmado pelo responsável do projecto. Não executa SQL, migrações, ingestão nem escritas na base de dados.

## Modelo confirmado

- `legal_sources`: fonte documental; `validation_status` é texto.
- `legal_acts`: diploma; jurisdição por omissão `AO`; estado do tipo `legal_status`.
- `legal_versions`: versão do diploma; `verified` é booleano.
- `legal_provisions`: artigos e outras disposições, ligados a uma versão.
- `source_chunks`: fragmentos ligados a fonte, versão e disposição; embedding `vector(1536)`.

Relações confirmadas:
- `legal_versions.act_id -> legal_acts.id`
- `legal_versions.source_id -> legal_sources.id`
- `legal_provisions.version_id -> legal_versions.id`
- `legal_provisions.parent_id -> legal_provisions.id`
- `source_chunks.source_id -> legal_sources.id`
- `source_chunks.version_id -> legal_versions.id`
- `source_chunks.provision_id -> legal_provisions.id`

## Regra de recuperação

A primeira consulta de recuperação usa `legal_provisions` e só devolve disposições quando:
- a jurisdição do diploma é `AO`;
- `legal_versions.verified = true`;
- `legal_sources.validation_status` corresponde exactamente ao estado de validação configurado.

O projecto adopta `validated` como estado interno de validação documental. Este é um critério de aplicação, não um valor observado na base de dados nem uma certificação automática: uma fonte só deve receber este estado após revisão documental humana e confirmação da publicação oficial. A variável `LEGAL_SOURCE_VALIDATION_STATUS` pode substituir o valor por omissão quando o fluxo institucional de revisão o exigir.

O estado jurídico do diploma (`legal_acts.status`) é apresentado como metadado e não substitui a validação documental nem a verificação da versão. Estados conhecidos: `draft`, `in_force`, `amended`, `partially_repealed`, `repealed`, `historical`, `under_review`, `unverified`.

## Pesquisa semântica

A coluna `source_chunks.embedding` é `vector(1536)`. A integração de pesquisa vectorial fica para uma fase separada, depois de se confirmar o modelo de embeddings e a forma de gerar consultas com exactamente 1536 dimensões. A consulta inicial é lexical e não inventa embeddings.

## Fora do âmbito desta fase

- Não executar `schema.sql` antigo: cria tabelas incompatíveis (`utilizadores`, `diplomas`, `artigos`).
- Não executar `ingest.js` antigo: escreve nas tabelas antigas.
- Não criar tabelas, alterar tipos, inserir fontes ou modificar registos no Nhost.
- Não copiar credenciais para o GitHub, ficheiros versionados ou mensagens.
- Não ligar a base de dados Supabase `justiça` a este projecto.

## Pendências antes de activar a API

1. Confirmar o identificador público do projecto Nhost (subdomínio e região; nunca enviar passwords ou tokens).
2. Definir o valor exacto de `LEGAL_SOURCE_VALIDATION_STATUS` quando o fluxo de revisão documental for aprovado.
3. Definir autenticação da aplicação com Nhost Auth; o esquema confirmado não contém a antiga tabela local `utilizadores`.
4. Configurar os segredos directamente no ambiente de deployment, nunca neste repositório.
5. Validar a consulta com dados de teste autorizados e executar testes de integração sem escritas.
