import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("ERROR: GEMINI_API_KEY is not set.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function run() {
  try {
    console.log("Listing models...");
    const response = await ai.models.list();
    console.log("Available models:");
    for (const m of response.models || []) {
      console.log(`- ${m.name} (Supported: ${m.supportedGenerationMethods.join(", ")})`);
    }
  } catch (err) {
    console.error("Error listing models:", err);
  }
}

run();
