import { searchWebSources } from '../src/web-research.mjs';

export function createWebSourcesHandler({ search = searchWebSources } = {}) {
  return async function handler(req, res) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ erro: 'Método não permitido.' });
    }

    const query = String(req.query?.q ?? '').trim().slice(0, 500);
    if (!query) {
      return res.status(400).json({ erro: 'Indique uma pesquisa para descobrir fontes externas.' });
    }

    try {
      const fontes = await search(query, { maxResults: 8, jurisdiction: 'AO' });
      return res.status(200).json({
        consulta: query,
        fontes_externas: fontes,
        estado_validacao: 'nao_verificado',
        aviso: 'Resultados externos são pistas de pesquisa. Não constituem legislação validada e não são inseridos no corpus jurídico.'
      });
    } catch (error) {
      console.error('[api/fontes-web]', error.message);
      const status = Number.isInteger(error.statusCode) ? error.statusCode : 502;
      return res.status(status).json({
        erro: status === 503
          ? 'A pesquisa externa não está configurada ou atingiu o limite do fornecedor.'
          : status === 504
            ? 'A pesquisa externa excedeu o tempo limite.'
            : 'Não foi possível pesquisar fontes externas.'
      });
    }
  };
}

export default createWebSourcesHandler();
