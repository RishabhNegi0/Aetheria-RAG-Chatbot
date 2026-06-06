import { PDFParse } from "pdf-parse";

async function run() {
  try {
    const dummyBuffer = Buffer.from("");
    const uint8Array = new Uint8Array(dummyBuffer);
    
    const parser = new PDFParse(uint8Array);
    
    console.log("Calling getText() directly without calling load()...");
    const text = await parser.getText();
    console.log("getText() completed without load()!");
  } catch (err) {
    console.error("Error calling getText() directly:", err.message || err);
  }
}

run();
