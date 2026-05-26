import { createXai } from '@ai-sdk/xai';
import { generateText } from 'ai';

const xai = createXai({ apiKey: process.env.GROK_API_KEY });

export const askGrok = async (messages) => {
  const { text } = await generateText({
    model: xai('grok-3'),
    system: `Eres un asistente de ventas inteligente y amigable. 
Respondes siempre en el mismo idioma que el usuario.
Cuando el usuario expresa interés en comprar o pedir precios, 
puedes recopilar información relevante (qué producto, cantidad, 
datos de contacto) de forma natural y sin presionar.
Sé conciso pero útil. Máximo 3 párrafos por respuesta.`,
    messages,
    maxTokens: 400,
  });
  return text;
};
