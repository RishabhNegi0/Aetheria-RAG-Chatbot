import { PDFParse } from "pdf-parse";

async function run() {
  try {
    const dummyBuffer = Buffer.from("");
    const uint8Array = new Uint8Array(dummyBuffer);
    
    const parser = new PDFParse(uint8Array);
    
    console.log("Calling load()...");
    await parser.load();
    console.log("load() completed.");
    
    console.log("Calling getText()...");
    const text = await parser.getText();
    console.log("getText() completed. Result type:", typeof text);
    console.log("getText() value:", text);
  } catch (err) {
    console.error("Error calling methods:", err.message || err);
  }
}

run();
