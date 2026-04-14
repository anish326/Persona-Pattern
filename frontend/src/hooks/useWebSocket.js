import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * WebSocket hook for real-time communication with Persona Pattern backend.
 * Manages connection lifecycle, auto-reconnect, and message parsing.
 */
export function useWebSocket(userId) {
  const [isConnected, setIsConnected] = useState(false);
  const [score, setScore] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [status, setStatus] = useState('disconnected');
  const [baselineInfo, setBaselineInfo] = useState({ samples: 0, ready: false });
  const [scoreHistory, setScoreHistory] = useState([]);

  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 10;

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(`ws://localhost:8000/ws/${userId}`);

      ws.onopen = () => {
        console.log('[WS] Connected');
        setIsConnected(true);
        reconnectAttemptsRef.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case 'score':
              setScore(message.data);
              setStatus(message.data.status);
              setBaselineInfo({
                samples: message.data.baseline_samples,
                ready: message.data.is_baseline_ready,
              });
              setScoreHistory(prev => {
                const updated = [...prev, {
                  score: message.data.score,
                  status: message.data.status,
                  timestamp: message.data.timestamp,
                }];
                // Keep last 60 entries
                return updated.slice(-60);
              });
              break;

            case 'metrics':
              setMetrics(message.data);
              break;

            case 'status':
              console.log('[WS] Status:', message.data.message);
              if (message.data.is_trained !== undefined) {
                setBaselineInfo(prev => ({
                  ...prev,
                  ready: message.data.is_trained,
                  samples: message.data.training_samples || prev.samples,
                }));
              }
              break;

            case 'error':
              console.error('[WS] Error:', message.data.message);
              break;

            default:
              console.warn('[WS] Unknown message type:', message.type);
          }
        } catch (err) {
          console.error('[WS] Parse error:', err);
        }
      };

      ws.onclose = () => {
        console.log('[WS] Disconnected');
        setIsConnected(false);
        wsRef.current = null;

        // Auto-reconnect with exponential backoff
        if (reconnectAttemptsRef.current < maxReconnectAttempts) {
          const delay = Math.min(1000 * 2 ** reconnectAttemptsRef.current, 10000);
          reconnectAttemptsRef.current++;
          console.log(`[WS] Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current})`);
          reconnectTimeoutRef.current = setTimeout(connect, delay);
        }
      };

      ws.onerror = (err) => {
        console.error('[WS] Error:', err);
      };

      wsRef.current = ws;
    } catch (err) {
      console.error('[WS] Connection failed:', err);
    }
  }, [userId]);

  const send = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const sendFeatures = useCallback((features) => {
    send({ type: 'features', data: features });
  }, [send]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  return {
    isConnected,
    score,
    metrics,
    status,
    baselineInfo,
    scoreHistory,
    sendFeatures,
  };
}
