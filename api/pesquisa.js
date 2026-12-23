import { searchAngolanLaw } from '../src/legal-service.mjs';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ erro: 'Método não permitido.' });
  }
  const query = String(req.query?.q ?? '').trim().slice(0, 500);
  if (!query) return res.status(400).json({ erro: 'Indique uma pergunta para pesquisar.' });

  try {
    const rows = await searchAngolanLaw(query, 8);
    return res.status(200).json({ resultados: rows });
  } catch (error) {
    console.error('[api/pesquisa]', error.message);
    return res.status(error.statusCode || 500).json({
      erro: error.statusCode === 503
        ? 'O serviço jurídico ainda não está totalmente configurado. Tente novamente mais tarde.'
        : 'Não foi possível efectuar a pesquisa jurídica.'
    });
  }
}
