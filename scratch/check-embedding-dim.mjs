import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey });

async function run() {
  try {
    const result = await ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: "Hello, testing dimension size.",
    });
    console.log("Vector dimension size:", result.embeddings[0].values.length);
  } catch (err) {
    console.error("Error:", err);
  }
}

run();
