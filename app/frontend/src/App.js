import React, { useState, useRef, useEffect } from "react";

const API_BASE = process.env.REACT_APP_API_URL || "/api";
const STORAGE_KEY = "aichat_messages_v1";
const THEME_KEY = "aichat_theme_v1";

function renderMarkdownLite(text) {
  // Lightweight, safe-ish markdown: code blocks, inline code, bold, italics, links, line breaks
  const escapeHtml = (s) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  let html = escapeHtml(text);

  // code blocks ```...```
  html = html.replace(/```([\s\S]*?)```/g, (_, code) => {
    return `<pre class="code-block"><code>${code.trim()}</code></pre>`;
  });
  // inline code
  html = html.replace(/`([^`]+)`/g, "<code class=\"inline-code\">$1</code>");
  // bold
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  // italics
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  // links
  html = html.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  // line breaks
  html = html.replace(/\n/g, "<br/>");

  return html;
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function App() {
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [
      {
        role: "assistant",
        content: "Hi! I'm your AI assistant. Ask me anything 👋",
        ts: Date.now(),
      },
    ];
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "light");
  const [copiedIdx, setCopiedIdx] = useState(null);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {}
  }, [messages]);

  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height =
        Math.min(textareaRef.current.scrollHeight, 120) + "px";
    }
  }, [input]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg = { role: "user", content: text, ts: Date.now() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.content,
          history: newMessages.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply, ts: Date.now() },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "⚠️ Couldn't reach the server. Please check your connection and try again.",
          ts: Date.now(),
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const clearChat = () => {
    if (!window.confirm("Clear the entire conversation?")) return;
    const fresh = [
      { role: "assistant", content: "Hi! I'm your AI assistant. Ask me anything 👋", ts: Date.now() },
    ];
    setMessages(fresh);
  };

  const copyMessage = (content, idx) => {
    navigator.clipboard.writeText(content).then(() => {
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    });
  };

  const isDark = theme === "dark";

  return (
    <div className={`app-root ${isDark ? "dark" : "light"}`}>
      <style>{globalStyles}</style>
      <div className="chat-window">
        <div className="header">
          <div className="header-left">
            <div className="logo-dot" />
            <span>AI Chat</span>
          </div>
          <div className="header-right">
            <button
              className="icon-btn"
              title="Toggle theme"
              onClick={() => setTheme(isDark ? "light" : "dark")}
            >
              {isDark ? "☀️" : "🌙"}
            </button>
            <button className="icon-btn" title="Clear chat" onClick={clearChat}>
              🗑️
            </button>
          </div>
        </div>

        <div className="messages">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`row ${m.role === "user" ? "row-user" : "row-assistant"}`}
            >
              {m.role === "assistant" && <div className="avatar">🤖</div>}
              <div className="bubble-wrap">
                <div
                  className={`bubble ${m.role === "user" ? "bubble-user" : "bubble-assistant"} ${
                    m.error ? "bubble-error" : ""
                  }`}
                  dangerouslySetInnerHTML={{ __html: renderMarkdownLite(m.content) }}
                />
                <div className="meta-row">
                  <span className="time">{formatTime(m.ts || Date.now())}</span>
                  <button
                    className="copy-btn"
                    onClick={() => copyMessage(m.content, i)}
                    title="Copy"
                  >
                    {copiedIdx === i ? "Copied!" : "Copy"}
                  </button>
                </div>
              </div>
              {m.role === "user" && <div className="avatar user-avatar">🧑</div>}
            </div>
          ))}

          {loading && (
            <div className="row row-assistant">
              <div className="avatar">🤖</div>
              <div className="bubble bubble-assistant typing-bubble">
                <span className="dot" />
                <span className="dot" />
                <span className="dot" />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="input-row">
          <textarea
            ref={textareaRef}
            className="textarea"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
            rows={1}
          />
          <button className="send-btn" onClick={send} disabled={loading || !input.trim()}>
            {loading ? "..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}

const globalStyles = `
* { box-sizing: border-box; }
body { margin: 0; }
.app-root {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  transition: background 0.3s;
}
.app-root.light { background: linear-gradient(135deg, #e0e7ff, #f0f4ff); }
.app-root.dark { background: linear-gradient(135deg, #0f172a, #1e293b); }

.chat-window {
  width: 440px;
  height: 640px;
  max-width: 95vw;
  max-height: 92vh;
  border-radius: 16px;
  box-shadow: 0 12px 40px rgba(0,0,0,0.2);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.light .chat-window { background: #ffffff; }
.dark .chat-window { background: #1e293b; }

.header {
  background: linear-gradient(135deg, #4f46e5, #2563eb);
  color: #fff;
  padding: 16px 18px;
  font-weight: 600;
  font-size: 17px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header-left { display: flex; align-items: center; gap: 8px; }
.logo-dot {
  width: 10px; height: 10px; border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 8px #4ade80;
}
.header-right { display: flex; gap: 6px; }
.icon-btn {
  background: rgba(255,255,255,0.15);
  border: none;
  border-radius: 8px;
  width: 32px; height: 32px;
  cursor: pointer;
  font-size: 14px;
}
.icon-btn:hover { background: rgba(255,255,255,0.3); }

.messages {
  flex: 1;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}
.dark .messages { background: #1e293b; }
.light .messages { background: #fafbff; }

.row { display: flex; align-items: flex-end; gap: 8px; }
.row-user { flex-direction: row-reverse; }
.avatar {
  width: 28px; height: 28px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%;
  background: #e0e7ff;
  font-size: 14px;
  flex-shrink: 0;
}
.dark .avatar { background: #334155; }

.bubble-wrap { max-width: 75%; display: flex; flex-direction: column; }
.row-user .bubble-wrap { align-items: flex-end; }
.row-assistant .bubble-wrap { align-items: flex-start; }

.bubble {
  padding: 10px 14px;
  border-radius: 16px;
  font-size: 14.5px;
  line-height: 1.5;
  word-break: break-word;
}
.bubble-user {
  background: linear-gradient(135deg, #4f46e5, #2563eb);
  color: #fff;
  border-bottom-right-radius: 4px;
}
.bubble-assistant {
  background: #f1f5f9;
  color: #111;
  border-bottom-left-radius: 4px;
}
.dark .bubble-assistant { background: #334155; color: #f1f5f9; }
.bubble-error { background: #fee2e2; color: #991b1b; }

.code-block {
  background: #0f172a;
  color: #e2e8f0;
  padding: 10px;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 13px;
  margin: 6px 0;
}
.inline-code {
  background: rgba(0,0,0,0.08);
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 13px;
}

.meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 3px;
  font-size: 11px;
  color: #94a3b8;
}
.copy-btn {
  background: none;
  border: none;
  color: #94a3b8;
  cursor: pointer;
  font-size: 11px;
  padding: 0;
}
.copy-btn:hover { color: #2563eb; text-decoration: underline; }

.typing-bubble { display: flex; gap: 4px; align-items: center; padding: 14px 16px; }
.dot {
  width: 6px; height: 6px;
  background: #94a3b8;
  border-radius: 50%;
  animation: blink 1.4s infinite both;
}
.dot:nth-child(2) { animation-delay: 0.2s; }
.dot:nth-child(3) { animation-delay: 0.4s; }
@keyframes blink {
  0%, 80%, 100% { opacity: 0.3; }
  40% { opacity: 1; }
}

.input-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid #e2e8f0;
}
.dark .input-row { border-top: 1px solid #334155; background: #1e293b; }

.textarea {
  flex: 1;
  resize: none;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  font-family: inherit;
  outline: none;
  max-height: 120px;
}
.dark .textarea { background: #0f172a; color: #f1f5f9; border-color: #334155; }
.textarea:focus { border-color: #4f46e5; }

.send-btn {
  background: linear-gradient(135deg, #4f46e5, #2563eb);
  color: #fff;
  border: none;
  border-radius: 10px;
  padding: 10px 18px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s;
}
.send-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.messages::-webkit-scrollbar { width: 6px; }
.messages::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
.dark .messages::-webkit-scrollbar-thumb { background: #475569; }
`;
