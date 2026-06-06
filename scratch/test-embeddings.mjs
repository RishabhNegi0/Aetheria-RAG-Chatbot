import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
console.log("Using API Key starting with:", apiKey ? apiKey.substring(0, 5) + "..." : "undefined");

if (!apiKey) {
  console.error("ERROR: GEMINI_API_KEY is not set in environment.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function run() {
  try {
    const text = "Hello world! This is a test of the Gemini embedding model.";
    console.log("Generating embedding for:", text);

    // Test contents parameter directly
    const result = await ai.models.embedContent({
      model: "text-embedding-004",
      contents: text,
    });

    console.log("Embedding generated successfully!");
    if (result.embedding && result.embedding.values) {
      console.log("Dimension:", result.embedding.values.length);
      console.log("First 5 values:", result.embedding.values.slice(0, 5));
    } else {
      console.log("Result structure:", JSON.stringify(result, null, 2));
    }
  } catch (err) {
    console.error("Error generating embedding:", err);
  }
}

run();
