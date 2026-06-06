import { NextRequest, NextResponse } from "next/server";
import { vectorStore } from "@/lib/vectorStore";
import { PDFParse } from "pdf-parse";
import path from "path";
import { pathToFileURL } from "url";

// Set up the PDF worker path for pdf-parse to avoid Next.js bundling path issues
try {
  const workerPath = path.join(process.cwd(), "node_modules", "pdfjs-dist", "build", "pdf.worker.mjs");
  PDFParse.setWorker(pathToFileURL(workerPath).toString());
} catch (workerErr) {
  console.error("Failed to set PDF worker path:", workerErr);
}


export async function GET() {
  try {
    const docs = vectorStore.getDocuments();
    return NextResponse.json({ success: true, documents: docs });
  } catch (error: any) {
    console.error("Error listing documents:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to list documents" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file uploaded" },
        { status: 400 }
      );
    }

    const fileName = file.name;
    const fileExtension = fileName.split(".").pop()?.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    let text = "";

    if (fileExtension === "pdf") {
      try {
        const uint8Array = new Uint8Array(buffer);
        const parser = new PDFParse(uint8Array);
        const parsedResult = await parser.getText();
        text = parsedResult.text;
      } catch (pdfErr: any) {
        console.error("PDF Parsing Error:", pdfErr);
        return NextResponse.json(
          { success: false, error: "Failed to parse PDF file. Ensure it is not password-protected or corrupt." },
          { status: 400 }
        );
      }
    } else if (fileExtension === "txt" || fileExtension === "md") {
      text = buffer.toString("utf-8");
    } else {
      return NextResponse.json(
        { success: false, error: "Unsupported file type. Only PDF, TXT, and MD files are supported." },
        { status: 400 }
      );
    }

    if (!text.trim()) {
      return NextResponse.json(
        { success: false, error: "The uploaded file contains no readable text." },
        { status: 400 }
      );
    }

    // Index the file content in our local vector database
    const documentId = await vectorStore.addDocument(fileName, text);

    return NextResponse.json({
      success: true,
      documentId,
      fileName,
      message: `Successfully indexed "${fileName}"`
    });

  } catch (error: any) {
    console.error("Upload handler error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Internal server error during document upload" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get("documentId");

    if (!documentId) {
      return NextResponse.json(
        { success: false, error: "Missing documentId parameter" },
        { status: 400 }
      );
    }

    const deleted = await vectorStore.deleteDocument(documentId);

    if (deleted) {
      return NextResponse.json({ success: true, message: "Document deleted successfully" });
    } else {
      return NextResponse.json(
        { success: false, error: "Document not found" },
        { status: 404 }
      );
    }
  } catch (error: any) {
    console.error("Delete handler error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to delete document" },
      { status: 500 }
    );
  }
}
