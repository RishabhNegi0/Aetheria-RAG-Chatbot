import { PDFParse } from "pdf-parse";

console.log("PDFParse prototype keys:", Object.getOwnPropertyNames(PDFParse.prototype));

const dummyBuffer = Buffer.from("");
const parser = new PDFParse(dummyBuffer);
// Let's print the keys and see what's on the class itself
console.log("PDFParse static properties:", Object.getOwnPropertyNames(PDFParse));
