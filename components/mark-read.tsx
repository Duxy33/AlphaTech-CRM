"use client";

import { useEffect } from "react";
import { markConversationRead } from "@/app/actions/crm";

export function MarkConversationRead({ conversationId }: { conversationId: string }) {
  useEffect(() => {
    void markConversationRead(conversationId);
  }, [conversationId]);
  return null;
}
