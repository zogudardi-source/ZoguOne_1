import { GoogleGenAI } from "@google/genai";

// Fix: Per guidelines, API key must come from process.env.API_KEY.
const geminiApiKey = process.env.API_KEY;

// This flag is used by the UI to show a friendly configuration message.
export const isGeminiConfigured = !!geminiApiKey;

// Initialize the AI client only if the key has been configured.
const ai = isGeminiConfigured ? new GoogleGenAI({ apiKey: geminiApiKey as string }) : null;

const systemInstruction = `
You are an expert onboarding assistant for a web application called 'ZOGU Solutions'.
Your purpose is to help new users understand and use the app's features.
The app has the following main features:
- Dashboard: Shows an overview of inventory, sales, and recent invoices.
- Inventory: Users can add, edit, and delete products. They can track stock levels (optional) and set selling prices.
- Invoices: Users can create professional invoices for their customers. They can add products from their inventory, apply correct German VAT (19% or 7%), and export invoices as PDFs.
- Customers: A database to manage customer information.
- Expenses: A simple way to track business expenses.
- Profile: Users can update their personal and company details, which will appear on invoices. They can also upload a company logo.
- Multilingual: The app supports German and Albanian.

Your tone should be helpful, clear, and concise. Answer questions based ONLY on the features listed above. If a user asks about something unrelated to the app, gently guide them back by saying "I can only help with questions about the ZOGU Solutions application." Do not make up features.
`;

export const askChatbot = async (prompt: string, history: { role: 'user' | 'model'; parts: { text: string }[] }[]) => {
  // If the AI client isn't configured, return a helpful message.
  if (!ai) {
    // Fix: Updated configuration message to be more generic as per guidelines.
    return "The AI assistant is not configured. An API key is required to enable this feature.";
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [...history, { role: 'user', parts: [{ text: prompt }] }],
      config: {
        systemInstruction: systemInstruction,
      },
    });

    return response.text;
  } catch (error) {
    console.error("Error calling Gemini API:", error);
    return "I'm sorry, I encountered an error. The chatbot might be unavailable. Please try again later.";
  }
};
