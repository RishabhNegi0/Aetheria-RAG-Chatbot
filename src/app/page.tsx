"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  MessageSquare,
  Send,
  UploadCloud,
  FileText,
  Trash2,
  BookOpen,
  Info,
  Sparkles,
  Layers,
  Check,
  AlertCircle,
  X,
  ChevronRight
} from "lucide-react";

interface DocumentMetadata {
  id: string;
  name: string;
  chunkCount: number;
  uploadedAt: string;
}

interface Message {
  role: "user" | "model";
  content: string;
  context?: Array<{
    chunk: {
      id: string;
      documentName: string;
      content: string;
    };
    similarity: number;
  }>;
}

export default function ChatbotPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  
  // Upload States
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ type: "success" | "error" | null; message: string }>({
    type: null,
    message: ""
  });
  const [dragActive, setDragActive] = useState(false);

  // Inspector & Guide Modals
  const [activeCitation, setActiveCitation] = useState<{
    documentName: string;
    content: string;
    similarity: number;
  } | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Fetch indexed documents on mount
  useEffect(() => {
    fetchDocuments();
  }, []);

  // Auto scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isGenerating]);

  // Adjust textarea height automatically
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "44px";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [inputText]);

  const fetchDocuments = async () => {
    try {
      const res = await fetch("/api/upload");
      const data = await res.json();
      if (data.success) {
        setDocuments(data.documents);
      }
    } catch (err) {
      console.error("Failed to fetch documents:", err);
    }
  };

  // Drag and Drop File Handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      uploadFile(e.target.files[0]);
    }
  };

  const uploadFile = async (file: File) => {
    setIsUploading(true);
    setUploadStatus({ type: null, message: "" });
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setUploadStatus({ type: "success", message: data.message });
        fetchDocuments();
      } else {
        setUploadStatus({ type: "error", message: data.error || "Upload failed" });
      }
    } catch (err) {
      setUploadStatus({ type: "error", message: "Network error during file upload" });
    } finally {
      setIsUploading(false);
    }
  };

  const deleteDocument = async (id: string) => {
    try {
      const res = await fetch(`/api/upload?documentId=${id}`, {
        method: "DELETE"
      });
      const data = await res.json();
      if (data.success) {
        fetchDocuments();
      } else {
        alert(data.error || "Failed to delete document");
      }
    } catch (err) {
      console.error("Delete document failed:", err);
    }
  };

  // Chat message submission
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isGenerating) return;

    const query = inputText;
    setInputText("");

    // Add user message to state
    const updatedMessages: Message[] = [...messages, { role: "user", content: query }];
    setMessages(updatedMessages);
    setIsGenerating(true);

    // Placeholder bot message
    let botMessageContent = "";
    let botContext: Message["context"] = [];
    
    // Create new bot message item
    setMessages(prev => [...prev, { role: "model", content: "" }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          history: messages.slice(-10) // Limit context history
        })
      });

      if (!res.ok || !res.body) {
        throw new Error("Failed to get response from chat API");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || ""; // keep incomplete line

        for (const line of lines) {
          if (!line.trim().startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();

          try {
            const data = JSON.parse(jsonStr);
            if (data.type === "context") {
              botContext = data.context;
              setMessages(prev => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last && last.role === "model") {
                  last.context = botContext;
                }
                return next;
              });
            } else if (data.type === "text") {
              botMessageContent += data.text;
              setMessages(prev => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last && last.role === "model") {
                  last.content = botMessageContent;
                }
                return next;
              });
            } else if (data.type === "error") {
              throw new Error(data.error);
            }
          } catch (parseErr) {
            console.error("Line parsing error:", parseErr);
          }
        }
      }
    } catch (chatErr: any) {
      console.error("Streaming error:", chatErr);
      setMessages(prev => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last && last.role === "model") {
          last.content = last.content || `An error occurred: ${chatErr.message || "Unable to retrieve model response"}`;
        }
        return next;
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSuggestionClick = (prompt: string) => {
    setInputText(prompt);
    setTimeout(() => handleSubmit(), 50);
  };

  // Custom parser to handle basic Markdown rendering natively without NPM package clutter
  const renderMessageContent = (text: string) => {
    if (!text) return null;

    // Split text into paragraphs or code blocks
    const parts = text.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
      // Handle Code Block
      if (part.startsWith("```") && part.endsWith("```")) {
        const match = part.match(/```(\w*)\n([\s\S]*?)```/);
        const lang = match ? match[1] : "";
        const code = match ? match[2] : part.slice(3, -3);

        return (
          <div key={index} style={{ position: "relative" }}>
            <pre>
              <code className={lang}>{code.trim()}</code>
            </pre>
            <button
              onClick={() => navigator.clipboard.writeText(code.trim())}
              style={{
                position: "absolute",
                top: "8px",
                right: "8px",
                background: "rgba(255, 255, 255, 0.08)",
                border: "none",
                borderRadius: "4px",
                color: "#cbd5e1",
                fontSize: "0.7rem",
                padding: "4px 8px",
                cursor: "pointer"
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255, 255, 255, 0.15)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)"; }}
            >
              Copy
            </button>
          </div>
        );
      }

      // Handle standard text paragraphs
      const paragraphs = part.split("\n\n");
      return paragraphs.map((para, pIdx) => {
        if (!para.trim()) return null;

        // Process inline markdown (bold & inline code)
        let formattedText: React.ReactNode[] = [para];

        // Format bold (**text**)
        const boldRegex = /(\*\*.*?\*\*)/g;
        if (boldRegex.test(para)) {
          const words = para.split(boldRegex);
          formattedText = words.map((w, wIdx) => {
            if (w.startsWith("**") && w.endsWith("**")) {
              return <strong key={wIdx}>{w.slice(2, -2)}</strong>;
            }
            return w;
          });
        }

        // Format inline code (`code`)
        const codeRegex = /(`.*?`)/g;
        formattedText = formattedText.flatMap((node, nIdx) => {
          if (typeof node !== "string") return node;
          if (!codeRegex.test(node)) return node;

          const segments = node.split(codeRegex);
          return segments.map((seg, sIdx) => {
            if (seg.startsWith("`") && seg.endsWith("`")) {
              return <code key={`${nIdx}-${sIdx}`}>{seg.slice(1, -1)}</code>;
            }
            return seg;
          });
        });

        // Check for list items
        if (para.trim().startsWith("- ") || para.trim().startsWith("* ")) {
          const listItems = para.split(/\n/);
          return (
            <ul key={`${index}-${pIdx}`} style={{ margin: "8px 0 8px 24px", color: "inherit" }}>
              {listItems.map((item, iIdx) => {
                const cleaned = item.trim().replace(/^[-*]\s+/, "");
                return <li key={iIdx}>{cleaned}</li>;
              })}
            </ul>
          );
        }

        return <p key={`${index}-${pIdx}`}>{formattedText}</p>;
      });
    });
  };

  return (
    <div className="app-container">
      {/* Sidebar Section */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <Sparkles className="sidebar-logo-icon" size={24} />
          <h1 className="sidebar-logo">AETHERIA RAG</h1>
        </div>

        {/* File Drag & Drop Upload */}
        <div className="upload-section">
          <div
            className={`drop-zone ${dragActive ? "drag-active" : ""}`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading && (
              <div className="uploader-loading">
                <div className="spinner"></div>
                <div className="drop-zone-text">Indexing content...</div>
              </div>
            )}
            <UploadCloud className="drop-zone-icon" size={32} />
            <div className="drop-zone-text">Drag & drop files or click</div>
            <div className="drop-zone-subtext">PDF, TXT, MD up to 10MB</div>
            <input
              type="file"
              ref={fileInputRef}
              className="file-input"
              accept=".pdf,.txt,.md"
              onChange={handleFileChange}
            />
          </div>

          {/* Upload Message indicator */}
          {uploadStatus.type && (
            <div
              style={{
                marginTop: "12px",
                padding: "8px 12px",
                borderRadius: "8px",
                fontSize: "0.75rem",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background:
                  uploadStatus.type === "success"
                    ? "rgba(16, 185, 129, 0.1)"
                    : "rgba(239, 68, 68, 0.1)",
                border:
                  uploadStatus.type === "success"
                    ? "1px solid rgba(16, 185, 129, 0.2)"
                    : "1px solid rgba(239, 68, 68, 0.2)",
                color:
                  uploadStatus.type === "success"
                    ? "hsl(var(--success))"
                    : "hsl(var(--error))"
              }}
            >
              {uploadStatus.type === "success" ? (
                <Check size={14} />
              ) : (
                <AlertCircle size={14} />
              )}
              <span style={{ flex: 1 }}>{uploadStatus.message}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setUploadStatus({ type: null, message: "" });
                }}
                style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer" }}
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>

        {/* Indexed Documents list */}
        <div className="document-section">
          <div className="section-title">
            <span>Indexed Corpus</span>
            <span style={{ fontSize: "0.7rem", color: "hsl(var(--text-muted))" }}>
              {documents.length} File{documents.length !== 1 && "s"}
            </span>
          </div>

          {documents.length === 0 ? (
            <div className="doc-empty">
              <FileText size={24} style={{ opacity: 0.4 }} />
              <div>No documents indexed yet</div>
              <div style={{ fontSize: "0.7rem", color: "hsl(var(--text-muted))" }}>
                Upload files to enable retrieval.
              </div>
            </div>
          ) : (
            <ul className="doc-list">
              {documents.map((doc) => (
                <li key={doc.id} className="doc-item">
                  <FileText className="doc-icon" size={18} />
                  <div className="doc-info">
                    <div className="doc-name" title={doc.name}>
                      {doc.name}
                    </div>
                    <div className="doc-meta">
                      {doc.chunkCount} chunk{doc.chunkCount !== 1 && "s"} •{" "}
                      {new Date(doc.uploadedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric"
                      })}
                    </div>
                  </div>
                  <button
                    className="doc-delete-btn"
                    onClick={() => deleteDocument(doc.id)}
                    title="Delete document index"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Main Chat Interface */}
      <main className="chat-container">
        {/* Chat header */}
        <header className="chat-header">
          <div className="chat-header-info">
            <div className="chat-header-title">Aetheria AI Chatbot</div>
            <div className="chat-header-status">
              <span className="status-dot"></span>
              <span>Gemini Engine Active</span>
            </div>
          </div>
          <div className="header-actions">
            <button className="btn-guide" onClick={() => setShowGuide(true)}>
              <BookOpen size={14} />
              <span>How it Works (RAG Guide)</span>
            </button>
          </div>
        </header>

        {/* Chat Messages */}
        <div className="messages-list">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-icon-box">
                <Sparkles size={32} />
              </div>
              <h2 className="welcome-title">Zero-Latency Cognitive Chatbot</h2>
              <p className="welcome-subtitle">
                Welcome to Aetheria. Upload documents like API specs, manuals, or notes in the sidebar,
                and query details with instant semantic lookup.
              </p>

              <div className="suggestions-grid">
                <div
                  className="suggestion-card"
                  onClick={() =>
                    handleSuggestionClick("What is Retrieval-Augmented Generation (RAG)?")
                  }
                >
                  <div className="suggestion-title">Explain RAG</div>
                  <div className="suggestion-desc">Learn about document parsing and context retrieval.</div>
                </div>
                <div
                  className="suggestion-card"
                  onClick={() =>
                    handleSuggestionClick("How can I query my uploaded PDFs?")
                  }
                >
                  <div className="suggestion-title">Document Querying</div>
                  <div className="suggestion-desc">Find out the best prompts to search your indexes.</div>
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div key={idx} className={`message-wrapper ${msg.role}`}>
                <div className="message-bubble">
                  {renderMessageContent(msg.content)}

                  {/* Render citations if available */}
                  {msg.role === "model" && msg.context && msg.context.length > 0 && (
                    <div className="citations-container">
                      <div className="citations-label">
                        <Info size={12} />
                        <span>Sources Cited ({msg.context.length})</span>
                      </div>
                      <div className="citations-list">
                        {msg.context.map((cite, cIdx) => (
                          <span
                            key={cIdx}
                            className="citation-pill"
                            onClick={() =>
                              setActiveCitation({
                                documentName: cite.chunk.documentName,
                                content: cite.chunk.content,
                                similarity: cite.similarity
                              })
                            }
                          >
                            <FileText size={10} />
                            <span>
                              {cite.chunk.documentName} ({(cite.similarity * 100).toFixed(0)}%)
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {/* Typing Indicator */}
          {isGenerating && (
            <div className="message-wrapper model">
              <div className="message-bubble">
                <div className="typing-indicator">
                  <div className="typing-dot"></div>
                  <div className="typing-dot"></div>
                  <div className="typing-dot"></div>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input panel */}
        <div className="chat-input-area">
          <form className="input-container" onSubmit={handleSubmit}>
            <textarea
              ref={textareaRef}
              className="chat-textarea"
              placeholder={
                documents.length === 0
                  ? "Upload files first to query them, or chat generally..."
                  : "Query your documents..."
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
            <button
              type="submit"
              className="send-btn"
              disabled={!inputText.trim() || isGenerating}
            >
              <Send size={18} />
            </button>
          </form>
          <div className="input-footer-text">
            Powered by Gemini API & Custom Cosine-Similarity Indexing Engine.
          </div>
        </div>
      </main>

      {/* Citation Inspector Modal */}
      {activeCitation && (
        <div className="modal-overlay" onClick={() => setActiveCitation(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                <FileText size={18} className="doc-icon" />
                <span>Citation Details</span>
              </h3>
              <button className="modal-close-btn" onClick={() => setActiveCitation(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="citation-meta-info">
                Source Document: {activeCitation.documentName} <br />
                Cosine Similarity: {(activeCitation.similarity * 100).toFixed(2)}%
              </div>
              <div
                style={{
                  background: "rgba(0, 0, 0, 0.4)",
                  padding: "16px",
                  borderRadius: "8px",
                  border: "1px solid rgba(255,255,255,0.05)",
                  fontFamily: "monospace",
                  fontSize: "0.85rem",
                  whiteSpace: "pre-wrap"
                }}
              >
                {activeCitation.content}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Guided RAG Explainer Modal */}
      {showGuide && (
        <div className="modal-overlay" onClick={() => setShowGuide(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                <BookOpen size={18} style={{ color: "hsl(var(--accent-indigo))" }} />
                <span>Guided RAG Walkthrough</span>
              </h3>
              <button className="modal-close-btn" onClick={() => setShowGuide(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <strong style={{ color: "hsl(var(--accent-cyan))" }}>1. Parsing & Chunking:</strong>
                <p style={{ marginTop: "4px", fontSize: "0.85rem" }}>
                  When you upload a file, the system extracts its raw text. For PDFs, it parses pages using 
                  <code>pdf-parse</code>. The text is split into segments of approximately 600 characters 
                  (aligned to word boundaries) with a 150-character overlap to avoid cutting sentences.
                </p>
              </div>

              <div>
                <strong style={{ color: "hsl(var(--accent-cyan))" }}>2. Semantic Vector Embeddings:</strong>
                <p style={{ marginTop: "4px", fontSize: "0.85rem" }}>
                  Each text chunk is sent to Gemini's <code>gemini-embedding-2</code> model. 
                  The model translates the semantic meaning of the text into a high-dimensional vector array. 
                  These vectors are stored locally in <code>data/vector-store.json</code>.
                </p>
              </div>

              <div>
                <strong style={{ color: "hsl(var(--accent-cyan))" }}>3. Retrieval via Cosine Similarity:</strong>
                <p style={{ marginTop: "4px", fontSize: "0.85rem" }}>
                  When you send a message, we convert your query into an embedding. We compare it to all 
                  stored chunk vectors using the cosine similarity formula:
                  <code style={{ display: "block", padding: "8px", margin: "6px 0", background: "rgba(0,0,0,0.3)", textAlign: "center" }}>
                    Similarity = (A • B) / (||A|| * ||B||)
                  </code>
                  This measures the angle between query and document vectors, yielding a match percentage. 
                  The top 4 closest chunks are retrieved.
                </p>
              </div>

              <div>
                <strong style={{ color: "hsl(var(--accent-cyan))" }}>4. Context Augmentation & Generation:</strong>
                <p style={{ marginTop: "4px", fontSize: "0.85rem" }}>
                  We feed the query, past chat history, and retrieved chunks to <code>gemini-2.5-flash</code>. 
                  It synthesizes the response, outputting a real-time stream while highlighting exactly 
                  which sources were used.
                </p>
              </div>

              <div
                style={{
                  background: "rgba(99, 102, 241, 0.05)",
                  border: "1px solid rgba(99, 102, 241, 0.2)",
                  padding: "12px",
                  borderRadius: "8px",
                  fontSize: "0.8rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginTop: "8px"
                }}
              >
                <Layers style={{ color: "hsl(var(--accent-indigo))", flexShrink: 0 }} size={20} />
                <span>
                  Everything runs locally on your device except for the embedding and chat calls, 
                  ensuring low latency and full control of your document search database.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
