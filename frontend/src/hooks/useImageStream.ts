import { useEffect, useRef, useState, useCallback } from "react";

export function useImageStream(wsUrl: string, onFrameReceived: (buffer: ArrayBuffer) => void) {

  const wsRef = useRef<WebSocket | null>(null);

  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {

    const ws = new WebSocket(wsUrl);

    ws.binaryType = "arraybuffer";

    ws.onopen = () => {

      setIsConnected(true);

    };

    ws.onclose = () => {

      setIsConnected(false);

    };

    ws.onmessage = (event: MessageEvent) => {

      if (event.data instanceof ArrayBuffer) {

        onFrameReceived(event.data);

      }

    };

    wsRef.current = ws;

    return () => {

      ws.close();

    };

  }, [wsUrl, onFrameReceived]);

  const streamFrame = useCallback((packet: ArrayBuffer) => {

    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    wsRef.current.send(packet);

  }, []);

  return {

    isConnected,

    streamFrame

  };

}