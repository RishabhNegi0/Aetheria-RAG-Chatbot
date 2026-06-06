import { NextRequest } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { vectorStore } from "@/lib/vectorStore";

export async function POST(req: NextRequest) {
  try {
    const { message, history = [] } = await req.json();

    if (!message) {
      return new Response(JSON.stringify({ error: "Missing message parameter" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not set on the server" }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }

    const ai = new GoogleGenAI({ apiKey });

    // 1. Search similarity in vector store
    let retrievedContext: Array<{
      chunk: {
        id: string;
        documentName: string;
        content: string;
      };
      similarity: number;
    }> = [];

    try {
      const searchResults = await vectorStore.searchSimilarity(message, 4);
      // Map to return simplified structures to client
      retrievedContext = searchResults.map(r => ({
        chunk: {
          id: r.chunk.id,
          documentName: r.chunk.documentName,
          content: r.chunk.content
        },
        similarity: r.similarity
      }));
    } catch (err: any) {
      console.error("Vector search failed, proceeding with empty context:", err);
    }

    // 2. Build system instruction with retrieved context
    let systemInstruction = `You are a helpful and intelligent AI Chatbot equipped with Retrieval-Augmented Generation (RAG). 
You answer questions based on the retrieved document context.

`;

    if (retrievedContext.length > 0) {
      systemInstruction += `RETRIEVED CONTEXT FROM UPLOADED DOCUMENTS:
${retrievedContext.map((item, idx) => `[Source ${idx + 1}] File: ${item.chunk.documentName} (Similarity: ${(item.similarity * 100).toFixed(1)}%)
Content: ${item.chunk.content}`).join("\n\n")}

INSTRUCTIONS FOR ANSWERING:
1. Answer the user's question accurately using ONLY the retrieved context above where possible.
2. Cite your sources by naming the file (e.g. "[filename.pdf]" or "As mentioned in filename.txt") whenever referring to the information.
3. If the answer cannot be found in the provided context, state that clearly (e.g., "I couldn't find this info in your uploaded documents..."), but answer using your general knowledge afterward if relevant. Keep it distinct.
4. Keep responses structured, concise, and professional. Use markdown formatting (bullet points, bolding, code block highlighting) for readability.`;
    } else {
      systemInstruction += `Currently, there are no documents uploaded or indexed. 
State this clearly to the user if they ask questions about documents (e.g., "Please upload a document in the sidebar to search contents..."), and answer their message using your general knowledge in a polite manner.`;
    }

    // 3. Format history and current message for Gemini
    const contents = history.map((h: any) => ({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.content }]
    }));

    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    // 4. Generate content stream
    const responseStream = await ai.models.generateContentStream({
      model: "gemini-2.5-flash",
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.3 // Keep it focused and deterministic for RAG
      }
    });

    // 5. Create SSE ReadableStream
    const encoder = new TextEncoder();
    const customStream = new ReadableStream({
      async start(controller) {
        // First send metadata of search results
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "context", context: retrievedContext })}\n\n`)
        );

        try {
          for await (const chunk of responseStream) {
            if (chunk.text) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "text", text: chunk.text })}\n\n`)
              );
            }
          }
        } catch (streamErr: any) {
          console.error("Error streaming content:", streamErr);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "error", error: streamErr.message || "Streaming interrupted" })}\n\n`)
          );
        } finally {
          controller.close();
        }
      }
    });

    return new Response(customStream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive"
      }
    });

  } catch (error: any) {
    console.error("Chat API error:", error);
    return new Response(JSON.stringify({ error: error.message || "Internal server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
