import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey });

async function run() {
  try {
    const result = await ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: "Hello, testing embedding shape.",
    });
    console.log("Response Keys:", Object.keys(result));
    console.log("Full Result:", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Error:", err);
  }
}

run();
