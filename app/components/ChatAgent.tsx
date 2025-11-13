'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';

type MessageRole = 'user' | 'agent';

interface Message {
  id: string;
  role: MessageRole;
  content: string;
}

interface ChatResponse {
  message: string;
  meta: {
    tone: string;
    intent: string;
    confidence: number;
  };
}

const initialMessages: Message[] = [
  {
    id: 'intro',
    role: 'agent',
    content:
      "Hello! I'm your autonomous web agent. Ask me anything or give me a task, and I'll walk you through it."
  }
];

function createMessage(role: MessageRole, content: string): Message {
  return {
    id: `${role}-${Math.random().toString(36).slice(2)}`,
    role,
    content
  };
}

export function ChatAgent() {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    containerRef.current?.scrollTo({ top: containerRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    const userMessage = createMessage('user', trimmed);
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsThinking(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed, history: messages })
      });

      if (!response.ok) {
        throw new Error('Agent is unavailable. Please try again.');
      }

      const data: ChatResponse = await response.json();
      const agentMessage = createMessage('agent', data.message);
      setMessages((prev) => [...prev, agentMessage]);
    } catch (error) {
      console.error(error);
      setMessages((prev) => [
        ...prev,
        createMessage(
          'agent',
          "I'm having trouble formulating a response right now. Let's try that again in a moment."
        )
      ]);
    } finally {
      setIsThinking(false);
    }
  }

  return (
    <div className="chat-shell">
      <div className="chat-header">
        <div className="status-dot" aria-hidden />
        <div>
          <h1>Agentic Concierge</h1>
          <p>Always-on assistant that drafts plans, insights, and actionable steps.</p>
        </div>
      </div>

      <div className="chat-transcript" ref={containerRef} role="log" aria-live="polite">
        {messages.map((message) => (
          <div key={message.id} className={`chat-bubble ${message.role}`}>
            <span className="sender" aria-hidden>
              {message.role === 'agent' ? 'Agent' : 'You'}
            </span>
            <p>{message.content}</p>
          </div>
        ))}
        {isThinking && (
          <div className="chat-bubble agent thinking">
            <span className="sender" aria-hidden>
              Agent
            </span>
            <div className="thinking-dots" aria-label="Agent is composing a reply">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          aria-label="Chat input"
          placeholder="Ask for a plan, summary, or creative idea..."
          value={input}
          onChange={(event) => setInput(event.target.value)}
          disabled={isThinking}
        />
        <button type="submit" disabled={isThinking}>
          {isThinking ? 'Thinking…' : 'Send'}
        </button>
      </form>
    </div>
  );
}
