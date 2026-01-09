
import { GoogleGenAI, Type } from "@google/genai";
import { Product } from "../types";

// Always use const ai = new GoogleGenAI({apiKey: process.env.API_KEY});
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const geminiService = {
  async generateProductDescription(productName: string, category: string): Promise<string> {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Escreva uma descrição atraente e curta para um produto de estoque. Nome: ${productName}, Categoria: ${category}. Seja profissional.`,
      });
      return response.text || "Descrição não gerada.";
    } catch (error) {
      console.error("Error generating description:", error);
      return "Erro ao gerar descrição.";
    }
  },

  async getInventoryInsights(products: Product[]): Promise<string> {
    try {
      const prompt = `Analise este estoque e dê 3 recomendações rápidas de negócio: ${JSON.stringify(products.map(p => ({ n: p.name, s: p.stock, m: p.minStockAlert })))}`;
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
      });
      return response.text || "Sem insights no momento.";
    } catch (error) {
      return "Não foi possível carregar insights agora.";
    }
  }
};
