# Recolha documental — Registo Civil

## Objectivo e limites

Este módulo inicia a recolha documental do domínio Registo Civil sem ligar à base de dados. Os candidatos iniciais são a Lei n.º 6/15, de 8 de Maio, e a Lei n.º 4/21, de 1 de Fevereiro. As referências em Lex Angola são apenas pistas secundárias; não constituem prova de publicação oficial.

O manifesto `data/intake/registo-civil-candidates.json` mantém ambos os diplomas em `pending_official_copy`. Os URLs oficiais directos estão deliberadamente vazios até serem localizados e confirmados no Diário da República ou na Imprensa Nacional.

## Fluxo de entrada

1. Um operador fornece o URL directo do PDF oficial.
2. O colector só aceita HTTPS nos domínios oficiais configurados.
3. Redireccionamentos são recusados para impedir que a origem mude sem controlo.
4. O conteúdo tem de ser PDF, respeitar o limite de tamanho e começar com a assinatura PDF.
5. É calculado SHA-256 e criado um registo em quarentena com estado `pending`.
6. Um revisor humano confirma edição, série, número, páginas, integridade, alterações e vigência.
7. Só uma etapa futura, separada e expressamente autorizada poderá escrever no Nhost.

## Estados

- `pending_official_copy`: ainda não foi obtido o exemplar oficial.
- `pending`: ficheiro recebido e inspeccionado tecnicamente, sem validação jurídica.
- `awaiting_human_validation`: encaminhado para revisão humana.
- `validated`: reservado a um processo de aprovação documental/jurídica, nunca atribuído pelo colector.

## Salvaguardas

- Nenhuma função deste módulo abre ligação ao Nhost.
- Nenhum registo é marcado como validado ou elegível para ingestão.
- Nenhuma fonte secundária é convertida em fonte oficial.
- O hash identifica o ficheiro recebido, mas não prova autenticidade ou vigência.
- Não executar os scripts antigos `schema.sql` ou `ingest.js`.

## Próxima dependência

É necessário identificar os URLs directos dos exemplares no portal oficial. Depois disso, o colector poderá descarregar os PDFs para armazenamento temporário de CI, gerar hashes e relatórios de revisão. A extracção de artigos, validação cruzada e ingestão no Nhost ficam bloqueadas até revisão e autorização próprias.
