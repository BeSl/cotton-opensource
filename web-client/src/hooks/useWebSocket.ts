import { useEffect, useRef, useState, useCallback } from "react";
import { parseRealtimeEvent } from "@cotton/chat-core/realtime";

interface UseWebSocketOptions {
  url: string;
  token: string;
  onMessage?: (data: unknown) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Event) => void;
  maxReconnectAttempts?: number;
}

export function useWebSocket({
  url,
  token,
  onMessage,
  onOpen,
  onClose,
  onError,
  maxReconnectAttempts = 10,
}: UseWebSocketOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [reconnectCount, setReconnectCount] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const shouldReconnectRef = useRef(true);
  const reconnectCountRef = useRef(0);
  const reconnectReasonRef = useRef<"idle" | "offline" | "fatal">("idle");
  const onMessageRef = useRef(onMessage);
  const onOpenRef = useRef(onOpen);
  const onCloseRef = useRef(onClose);
  const onErrorRef = useRef(onError);
  const connectRef = useRef<() => void>(() => {});

  useEffect(() => {
    onMessageRef.current = onMessage;
    onOpenRef.current = onOpen;
    onCloseRef.current = onClose;
    onErrorRef.current = onError;
  }, [onMessage, onOpen, onClose, onError]);

  const scheduleReconnect = useCallback(() => {
    if (!shouldReconnectRef.current) return;
    if (!navigator.onLine) {
      reconnectReasonRef.current = "offline";
      return;
    }
    if (reconnectCountRef.current >= maxReconnectAttempts) {
      reconnectReasonRef.current = "fatal";
      return;
    }

    const attempt = reconnectCountRef.current + 1;
    reconnectCountRef.current = attempt;
    setReconnectCount(attempt);
    const baseDelay = Math.min(1000 * 2 ** (attempt - 1), 15000);
    const jitter = Math.floor(Math.random() * 350);
    reconnectTimeoutRef.current = window.setTimeout(() => {
      if (document.visibilityState === "hidden") {
        reconnectReasonRef.current = "idle";
        return;
      }
      connectRef.current();
    }, baseDelay + jitter);
  }, [maxReconnectAttempts]);

  const connect = useCallback(() => {
    if (!token || !shouldReconnectRef.current) return;
    if (document.visibilityState === "hidden" || !navigator.onLine) return;
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const wsUrl = new URL(url);
      wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
      wsUrl.searchParams.set("token", token);

      const ws = new WebSocket(wsUrl.toString());
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setReconnectCount(0);
        reconnectCountRef.current = 0;
        reconnectReasonRef.current = "idle";
        onOpenRef.current?.();
      };

      ws.onmessage = (event) => {
        const data = parseRealtimeEvent(event.data);
        if (data) {
          onMessageRef.current?.(data);
        }
      };

      ws.onclose = (event) => {
        setIsConnected(false);
        wsRef.current = null;
        onCloseRef.current?.();

        if (event.code === 1008 || event.code === 4001 || event.code === 4401 || event.code === 4403) {
          reconnectReasonRef.current = "fatal";
          return;
        }

        scheduleReconnect();
      };

      ws.onerror = (error) => {
        onErrorRef.current?.(error);
      };
    } catch (error) {
      console.error("Failed to create WebSocket:", error);
    }
  }, [token, url, scheduleReconnect]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const disconnect = useCallback(() => {
    shouldReconnectRef.current = false;
    if (reconnectTimeoutRef.current !== null) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const send = useCallback((data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    } else {
      console.warn("WebSocket is not connected. Message not sent:", data);
    }
  }, []);

  useEffect(() => {
    shouldReconnectRef.current = true;
    connect();

    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  useEffect(() => {
    function handleOnline() {
      if (!isConnected) {
        reconnectReasonRef.current = "idle";
        connect();
      }
    }

    function handleVisibility() {
      if (document.visibilityState === "visible" && !isConnected && reconnectReasonRef.current !== "fatal") {
        connect();
      }
    }

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [connect, isConnected]);

  return {
    isConnected,
    send,
    disconnect,
    reconnect: connect,
    reconnectCount,
  };
}
