import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("ERROR: GEMINI_API_KEY is not set.");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function run() {
  try {
    console.log("Generating simple text using gemini-2.5-flash...");
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: "Hello, answer in one word: yes or no, are you working?",
    });
    console.log("Response:", response.text);
  } catch (err) {
    console.error("Error with gemini-2.5-flash:", err.message || err);
    
    try {
      console.log("Trying gemini-3-flash-preview...");
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: "Hello, answer in one word: yes or no, are you working?",
      });
      console.log("Response:", response.text);
    } catch (err2) {
      console.error("Error with gemini-3-flash-preview:", err2.message || err2);
    }
  }
}

run();
