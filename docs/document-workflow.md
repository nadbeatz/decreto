# Fluxo documental e fila de revisão jurídica

## Objectivo

Transformar resultados de pesquisa externa em fichas documentais consistentes e itens de revisão, sem converter resultados de pesquisa em factos jurídicos validados.

## Ficha documental

O módulo `src/document-workflow.mjs` exporta `createDocumentSheet(candidate)`. A ficha contém:
- Identificador determinístico e chave de deduplicação;
- Título, instituição inferida a partir do domínio oficial quando possível, URL canónica e excerto;
- Data de publicação e metadados jurídicos disponíveis;
- Lista explícita de campos em falta;
- Tema sugerido por regras simples;
- `sourceVerification` e `legalValidationStatus` separados;
- Estado inicial `awaiting_review`.

A ficha não preenche número, série, edição, páginas, artigos, entrada em vigor, alterações ou revogações quando esses dados não foram fornecidos por uma fonte documental consultada. Os campos ausentes permanecem nulos ou vazios.

## Fila de revisão

`createReviewQueueItem(sheet)` cria um item `pending_review`, ligado à ficha, com tema, prioridade inicial e campos em falta. A prioridade automática é apenas uma triagem operacional; não representa avaliação jurídica.

Nenhum item é marcado como validado. A validação documental e jurídica continua a depender de revisão humana.

## Deduplicação persistente

`createPersistentDeduplicator({ store })` exige um adaptador com o método atómico `claim(key, value)`. A implementação do adaptador deve garantir unicidade transaccional (por exemplo, uma restrição UNIQUE e INSERT ... ON CONFLICT no armazenamento escolhido). A função devolve:
- `true`: a chave foi reclamada pela primeira vez;
- `false`: já existia.

Não usar uma sequência separada de SELECT e INSERT, porque duas execuções simultâneas poderiam aceitar a mesma novidade.

**Limitação deliberada nesta fase:** não existe ainda adaptador de produção ligado. O módulo não grava ficheiros locais nem faz escritas na Nhost. O armazenamento persistente só será activado depois de autorização específica e de confirmação do mecanismo, tabela e política de retenção.

## Integração com Nhost

Continua bloqueada. Não foram adicionadas escritas, migrações, ingestão ou indexação. Antes da activação será necessário aprovar:
1. Modelo/tabela de fila e chave única de deduplicação;
2. Estados e permissões de acesso;
3. Política de retenção e auditoria;
4. Operação atómica para registar ficha e item de revisão;
5. Testes de integração em ambiente controlado.

## Indexação

Continua bloqueada até à ingestão aprovada e revisão humana. O embedding deve manter exactamente 1536 dimensões, conforme o esquema confirmado de `source_chunks.embedding`.
