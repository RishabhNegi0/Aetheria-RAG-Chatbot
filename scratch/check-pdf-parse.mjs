import { PDFParse } from "pdf-parse";

try {
  const dummyBuffer = Buffer.from("");
  const parser = new PDFParse(dummyBuffer);
  console.log("Successfully created parser instance:", parser);
  
  // Let's see what methods/properties the instance has
  console.log("Parser properties:", Object.keys(parser));
} catch (err) {
  console.log("Error during new PDFParse:", err.message || err);
}
