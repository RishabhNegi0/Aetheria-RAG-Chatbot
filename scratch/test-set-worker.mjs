import { PDFParse } from "pdf-parse";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

const possiblePaths = [
  path.join(process.cwd(), "node_modules/pdfjs-dist/build/pdf.worker.mjs"),
  path.join(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs")
];

const workingPath = possiblePaths.find(p => fs.existsSync(p));

async function run() {
  if (!workingPath) {
    console.log("No local worker file found!");
    return;
  }
  
  try {
    const workerUrl = pathToFileURL(workingPath).toString();
    console.log("Setting worker to file URL:", workerUrl);
    PDFParse.setWorker(workerUrl);
    
    // A 1-page blank PDF buffer:
    const minPdf = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length 21 >>\nstream\nBT /F1 12 Tf ET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f\n0000000009 00000 n\n0000000058 00000 n\n0000000115 00000 n\n0000000216 00000 n\ntrailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n288\n%%EOF"
    );
    
    const parser = new PDFParse(new Uint8Array(minPdf));
    const result = await parser.getText();
    console.log("SUCCESS! Parsed blank PDF text:", JSON.stringify(result.text));
  } catch (err) {
    console.error("Parsing failed:", err);
  }
}

run();
