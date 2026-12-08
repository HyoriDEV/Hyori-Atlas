"use client";

import { useEffect, useRef, useState } from "react";
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";
import { ArrowClockwise, PaperPlaneRight, Robot } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

type ChatMessage = { role: "user" | "assistant"; content: string };

function renderMarkdown(text: string) {
  return DOMPurify.sanitize(marked.parse(text, { async: false }) as string);
}

export function AssistantChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send() {
    const question = input.trim();
    if (!question || loading) return;

    const next: ChatMessage[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/staff/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error ?? "Erreur de l'assistant");
      }
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (err) {
      // Retire la question pour pouvoir la renvoyer telle quelle.
      setMessages(messages);
      setInput(question);
      setError(err instanceof Error ? err.message : "Erreur de l'assistant");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex h-[calc(100dvh-12rem)] min-h-[420px] flex-col gap-0 p-0">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {messages.length === 0 && (
          <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 text-center text-sm">
            <Robot className="size-8" />
            <p>Pose une question sur le règlement ou les procédures d&apos;entretien.</p>
            <p className="text-xs">L&apos;assistant peut se tromper : vérifie avant de sanctionner.</p>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
          >
            {message.role === "user" ? (
              <div className="bg-primary text-primary-foreground max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap">
                {message.content}
              </div>
            ) : (
              <div
                className="bg-muted max-w-[85%] rounded-lg px-3 py-2 text-sm [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_strong]:font-semibold [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(message.content) }}
              />
            )}
          </div>
        ))}

        {loading && <div className="text-muted-foreground text-sm italic">L&apos;assistant réfléchit…</div>}
        <div ref={bottomRef} />
      </div>

      <div className="border-t p-3 sm:p-4">
        {error && <p className="text-destructive mb-2 text-sm">{error}</p>}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="Ta question… (Entrée pour envoyer, Maj+Entrée pour un saut de ligne)"
            maxLength={4000}
            rows={2}
            className="min-h-0 resize-none"
            disabled={loading}
          />
          <div className="flex flex-col gap-2">
            <Button type="submit" size="icon" disabled={loading || !input.trim()} aria-label="Envoyer">
              <PaperPlaneRight />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={loading || messages.length === 0}
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              aria-label="Nouvelle conversation"
            >
              <ArrowClockwise />
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
