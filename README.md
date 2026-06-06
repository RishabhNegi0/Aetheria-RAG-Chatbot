# Aetheria RAG — Cognitive Chatbot

A production-ready, high-performance **Retrieval-Augmented Generation (RAG) Chatbot** featuring low-latency semantic search, cloud-native vector matching, and a premium glassmorphism interface.

Built using **Next.js (App Router)**, the official **@google/genai SDK**, and **Pinecone Serverless**.

---

## 🚀 Key Highlights & Architectural Features

*   **Near-Zero Latency Stream**: Combines Server-Sent Events (SSE) and `gemini-2.5-flash` to stream responses chunk-by-chunk while immediately displaying source citations before the text generation begins.
*   **Auto-Provisioned Cloud Index**: Connects to the Pinecone client and programmatically checks, provisions, and indexes a serverless database (`dimension: 3072`, `metric: cosine`, AWS `us-east-1` spec) on first load.
*   **Dual-Tier Cataloging**: Employs a local metadata manager (`data/document-list.json`) paired with cloud vector upserting. This eliminates listing latency in the sidebar directory and avoids unnecessary cloud requests.
*   **Intelligent Text Chunker**: Word-boundary aware text chunking (600-character segments, 150-character sliding overlap) ensuring semantic meaning is preserved without middle-of-word cuts.
*   **Recruiter-Friendly Design**: High-fidelity dark mode styling using HSL space-navy color tokens, custom keyframe transitions, drag-and-drop file uploader, typing indicators, and a modal citation inspector.

---

## 🛠️ Tech Stack & Dependencies

*   **Core**: Next.js 16 (App Router), React 19, TypeScript
*   **Vector Database**: Pinecone Cloud Vector Store (`@pinecone-database/pinecone`)
*   **Generative AI Models**:
    *   `gemini-embedding-2` (3072-dimension embeddings)
    *   `gemini-2.5-flash` (Conversational generation and context synthesis)
*   **File Parser**: Node.js class-based `pdf-parse` (with optimized ESM file URL worker pathing)
*   **Icons**: `lucide-react`
*   **Styling**: Vanilla CSS (Tailwind-free custom tokens for maximal design flexibility)

---

## 📐 Retrieval-Augmented Generation (RAG) Pipeline

```mermaid
graph TD
    User([User Interface]) -->|1. Upload File| APIUpload[API: /api/upload]
    User -->|4. Ask Question| APIChat[API: /api/chat]
    
    APIUpload -->|2. Word Chunking| Chunker[Chunking Service]
    Chunker -->|3. Get 3072-dim Vector| GeminiEmbed[Gemini API: gemini-embedding-2]
    GeminiEmbed -->|4. Batch Upsert| Pinecone[(Pinecone Cloud Index)]
    
    APIChat -->|5. Query Vector| GeminiEmbed
    APIChat -->|6. Cosine Similarity Query| Pinecone
    Pinecone -->|7. Top 4 Matching Contexts| APIChat
    APIChat -->|8. Generate Stream| GeminiChat[Gemini API: gemini-2.5-flash]
    GeminiChat -->|9. SSE Stream with Citations| User
```

---

## 📁 Directory Structure

```
├── data/
│   └── document-list.json      # Local sync catalog for indexed files (metadata only)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── chat/           # RAG retrieval & SSE chat streaming API
│   │   │   └── upload/         # PDF/TXT/MD parsing, embedding, & Pinecone indexing API
│   │   ├── globals.css         # Curated CSS custom variables and layout animations
│   │   ├── layout.tsx          # Meta tags & Google Font configuration
│   │   └── page.tsx            # Chat Console, sidebar catalog, and modals UI
│   └── lib/
│       └── vectorStore.ts      # Cloud Pinecone database client & schema manager
├── .env.example                # Template configuration for environment keys
├── .env.local                  # Private local secret credentials (gitignored)
└── tsconfig.json               # Path alias and module compiler options
```

---

## ⚙️ Installation & Setup

Follow these simple steps to run this project locally:

### 1. Prerequisites
- Node.js version 20+
- A Google Gemini API Key (obtain from [Google AI Studio](https://aistudio.google.com/))
- A Pinecone API Key (obtain from [Pinecone Dashboard](https://www.pinecone.io/))

### 2. Clone and Install
```bash
git clone https://github.com/RishabhNegi0/Aetheria-RAG-Chatbot.git
cd Aetheria-RAG-Chatbot
npm install
```

### 3. Environment Configuration
Create a `.env.local` file in the root directory and input your API keys:
```env
GEMINI_API_KEY=your_gemini_api_key_here
PINECONE_API_KEY=your_pinecone_api_key_here
PINECONE_INDEX=chatbot
```

### 4. Run Development Server
```bash
npm run dev
```
Open **`http://localhost:3000`** in your browser to experience the application.

---

## 🌟 Recruiter Review Highlights
If you are evaluating this project, check out these implementation highlights:
*   **[`src/lib/vectorStore.ts`](file:///c:/Users/risha/OneDrive/Documents/Chatbot/src/lib/vectorStore.ts)**: Highlights handling of multi-dimensional embeddings (3072 dims), lazy cloud index initialization, and polling checks.
*   **[`src/app/api/upload/route.ts`](file:///c:/Users/risha/OneDrive/Documents/Chatbot/src/app/api/upload/route.ts)**: Explores custom PDF parsing utilizing dynamic local worker loading to bypass standard Webpack/Next.js chunk errors on Windows.
*   **[`src/app/api/chat/route.ts`](file:///c:/Users/risha/OneDrive/Documents/Chatbot/src/app/api/chat/route.ts)**: Exhibits custom Server-Sent Events (SSE) creation. It first sends the matching metadata (allowing the client to render sources cited instantly), followed by the token stream.
