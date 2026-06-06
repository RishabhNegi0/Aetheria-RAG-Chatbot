import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { Pinecone } from "@pinecone-database/pinecone";

const LIST_PATH = path.join(process.cwd(), "data", "document-list.json");

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentName: string;
  content: string;
}

export interface DocumentMetadata {
  id: string;
  name: string;
  chunkCount: number;
  uploadedAt: string;
}

// Word-boundary aware text chunker
export function chunkText(text: string, chunkSize = 600, overlap = 150): string[] {
  if (!text) return [];
  const words = text.split(/\s+/);
  const chunks: string[] = [];
  let currentWords: string[] = [];
  let currentLen = 0;

  for (const word of words) {
    currentWords.push(word);
    currentLen += word.length + 1; // plus space character

    if (currentLen >= chunkSize) {
      chunks.push(currentWords.join(" "));
      
      // Build overlapping words
      let overlapLen = 0;
      const overlapWords: string[] = [];
      for (let i = currentWords.length - 1; i >= 0; i--) {
        const w = currentWords[i];
        if (overlapLen + w.length + 1 > overlap) break;
        overlapWords.unshift(w);
        overlapLen += w.length + 1;
      }
      currentWords = overlapWords;
      currentLen = overlapLen;
    }
  }

  if (currentWords.length > 0) {
    chunks.push(currentWords.join(" "));
  }

  return chunks;
}

class PineconeVectorStore {
  private pc: Pinecone | null = null;
  private ai: GoogleGenAI | null = null;
  private indexName = process.env.PINECONE_INDEX || "chatbot";
  private isIndexInitialized = false;
  private documentList: DocumentMetadata[] = [];

  constructor() {
    this.loadCatalog();
    this.initClients();
  }

  private initClients() {
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (geminiApiKey) {
      this.ai = new GoogleGenAI({ apiKey: geminiApiKey });
    }

    const pineconeApiKey = process.env.PINECONE_API_KEY;
    if (pineconeApiKey) {
      this.pc = new Pinecone({ apiKey: pineconeApiKey });
    }
  }

  private loadCatalog() {
    try {
      if (fs.existsSync(LIST_PATH)) {
        const data = fs.readFileSync(LIST_PATH, "utf-8");
        this.documentList = JSON.parse(data);
      } else {
        this.documentList = [];
        const dir = path.dirname(LIST_PATH);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }
    } catch (error) {
      console.error("Failed to load document list catalog:", error);
      this.documentList = [];
    }
  }

  private saveCatalog() {
    try {
      const dir = path.dirname(LIST_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(LIST_PATH, JSON.stringify(this.documentList, null, 2), "utf-8");
    } catch (error) {
      console.error("Failed to save document list catalog:", error);
    }
  }

  private async ensureIndex() {
    if (this.isIndexInitialized) return;
    
    if (!this.pc) {
      this.initClients();
      if (!this.pc) {
        throw new Error("Pinecone client not initialized. PINECONE_API_KEY is missing.");
      }
    }

    try {
      console.log("Checking if Pinecone index exists...");
      const listResponse = await this.pc.listIndexes();
      const exists = listResponse.indexes?.some(idx => idx.name === this.indexName);

      if (!exists) {
        console.log(`Pinecone index "${this.indexName}" not found. Auto-creating a serverless index...`);
        await this.pc.createIndex({
          name: this.indexName,
          dimension: 3072, // gemini-embedding-2 output vector dimension
          metric: "cosine",
          spec: {
            serverless: {
              cloud: "aws",
              region: "us-east-1" // AWS us-east-1 supports free-tier serverless index
            }
          }
        });

        console.log(`Waiting for Pinecone index "${this.indexName}" to be ready...`);
        let isReady = false;
        while (!isReady) {
          const desc = await this.pc.describeIndex(this.indexName);
          if (desc.status?.ready) {
            isReady = true;
          } else {
            await new Promise(r => setTimeout(r, 1000));
          }
        }
        console.log(`Pinecone index "${this.indexName}" is now fully provisioned and ready!`);
      } else {
        console.log(`Pinecone index "${this.indexName}" already exists and is ready.`);
      }

      this.isIndexInitialized = true;
    } catch (err) {
      console.error("Failed to verify/create Pinecone index:", err);
      throw err;
    }
  }

  public getDocuments(): DocumentMetadata[] {
    // Return synced local metadata file list quickly
    return this.documentList;
  }

  public async deleteDocument(documentId: string): Promise<boolean> {
    await this.ensureIndex();
    if (!this.pc) throw new Error("Pinecone not initialized");

    console.log(`Deleting vectors for document ID: ${documentId} in Pinecone.`);
    const index = this.pc.index(this.indexName);
    
    // Delete documents matching metadata filter
    await index.deleteMany({
      filter: {
        documentId: { "$eq": documentId }
      }
    });

    // Remove from catalog
    const initialLen = this.documentList.length;
    this.documentList = this.documentList.filter(doc => doc.id !== documentId);
    this.saveCatalog();

    return this.documentList.length < initialLen;
  }

  public async getEmbedding(text: string): Promise<number[]> {
    if (!this.ai) {
      this.initClients();
      if (!this.ai) {
        throw new Error("Gemini API client not initialized. GEMINI_API_KEY is missing.");
      }
    }
    const response = await this.ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: text,
    });
    if (!response.embeddings || response.embeddings.length === 0 || !response.embeddings[0].values) {
      throw new Error("Invalid response from embedding API");
    }
    return response.embeddings[0].values;
  }

  public async addDocument(documentName: string, text: string): Promise<string> {
    await this.ensureIndex();
    if (!this.pc) throw new Error("Pinecone not initialized");

    const documentId = "doc_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
    const textChunks = chunkText(text);
    
    console.log(`Chunking "${documentName}" into ${textChunks.length} chunks. Uploading vectors to Pinecone index...`);
    
    const index = this.pc.index(this.indexName);
    const upsertBatch: Array<{
      id: string;
      values: number[];
      metadata: {
        documentId: string;
        documentName: string;
        content: string;
      };
    }> = [];

    for (let i = 0; i < textChunks.length; i++) {
      const chunkTextContent = textChunks[i];
      const embedding = await this.getEmbedding(chunkTextContent);
      
      upsertBatch.push({
        id: `${documentId}_chunk_${i}`,
        values: embedding,
        metadata: {
          documentId,
          documentName,
          content: chunkTextContent
        }
      });
    }

    // Upsert vectors to Pinecone index in batches of 100 for safety
    for (let i = 0; i < upsertBatch.length; i += 100) {
      const batch = upsertBatch.slice(i, i + 100);
      await index.upsert({ records: batch });
      console.log(`Upserted batch of ${batch.length} vectors to Pinecone (${i + batch.length}/${upsertBatch.length})`);
    }

    // Sync metadata catalog
    this.documentList.push({
      id: documentId,
      name: documentName,
      chunkCount: textChunks.length,
      uploadedAt: new Date().toISOString()
    });
    this.saveCatalog();

    return documentId;
  }

  public async searchSimilarity(
    queryText: string,
    k = 4
  ): Promise<Array<{ chunk: DocumentChunk; similarity: number }>> {
    await this.ensureIndex();
    if (!this.pc) throw new Error("Pinecone not initialized");

    const queryVector = await this.getEmbedding(queryText);
    const index = this.pc.index(this.indexName);
    
    console.log(`Querying Pinecone index "${this.indexName}" for similar vectors.`);
    const queryResponse = await index.query({
      vector: queryVector,
      topK: k,
      includeMetadata: true
    });

    const matches = queryResponse.matches || [];
    return matches.map(match => ({
      chunk: {
        id: match.id,
        documentId: match.metadata?.documentId as string,
        documentName: match.metadata?.documentName as string,
        content: match.metadata?.content as string
      },
      similarity: match.score || 0
    }));
  }
}

export const vectorStore = new PineconeVectorStore();
