export function extractGroqTextDelta(data) {
  if (!data || data === '[DONE]') return null;

  try {
    const event = JSON.parse(data);
    const content = event.choices?.[0]?.delta?.content;
    return typeof content === 'string' && content.length > 0 ? content : null;
  } catch {
    return null;
  }
}
