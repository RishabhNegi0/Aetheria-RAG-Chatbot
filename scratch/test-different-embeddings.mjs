import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey });

const modelsToTry = [
  "text-embedding-004",
  "gemini-embedding-2",
  "gemini-embedding-001",
  "models/text-embedding-004",
  "models/gemini-embedding-2"
];

async function run() {
  for (const model of modelsToTry) {
    try {
      console.log(`Trying model: ${model}...`);
      const result = await ai.models.embedContent({
        model: model,
        contents: "Hello, testing embedding models.",
      });
      console.log(`SUCCESS with ${model}!`);
      if (result.embedding && result.embedding.values) {
        console.log(`  Dimension: ${result.embedding.values.length}`);
        console.log(`  First 3 values: ${result.embedding.values.slice(0, 3)}`);
      }
      return; // Stop on first success
    } catch (err) {
      console.log(`FAIL with ${model}: ${err.message || err}`);
    }
  }
}

run();
