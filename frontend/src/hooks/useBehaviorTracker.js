import { useEffect, useRef, useCallback } from 'react';
import { extractFeatures } from '../utils/featureExtractor';

// Feature extraction interval (ms)
const EXTRACTION_INTERVAL = 2000;

/**
 * React hook that attaches DOM event listeners to capture behavioral data
 * and periodically extracts + sends feature vectors via WebSocket.
 * 
 * Privacy: Raw events are cleared from memory after each extraction cycle.
 * Only processed feature vectors are transmitted.
 */
export function useBehaviorTracker(sendFeatures, isConnected) {
  const bufferRef = useRef(createEmptyBuffer());

  function createEmptyBuffer() {
    return {
      keydowns: [],
      keyups: [],
      mousemoves: [],
      clicks: [],
      scrolls: [],
      windowStart: Date.now(),
      windowEnd: Date.now(),
    };
  }

  // Event handlers
  const handleKeyDown = useCallback((e) => {
    bufferRef.current.keydowns.push({
      key: e.key,
      timestamp: Date.now(),
    });
  }, []);

  const handleKeyUp = useCallback((e) => {
    bufferRef.current.keyups.push({
      key: e.key,
      timestamp: Date.now(),
    });
  }, []);

  const handleMouseMove = useCallback((e) => {
    // Throttle: capture every 50ms at most
    const moves = bufferRef.current.mousemoves;
    const now = Date.now();
    if (moves.length > 0 && now - moves[moves.length - 1].timestamp < 50) return;
    
    moves.push({
      x: e.clientX,
      y: e.clientY,
      timestamp: now,
    });
  }, []);

  const handleClick = useCallback((e) => {
    bufferRef.current.clicks.push({
      x: e.clientX,
      y: e.clientY,
      timestamp: Date.now(),
    });
  }, []);

  const handleScroll = useCallback((e) => {
    bufferRef.current.scrolls.push({
      deltaY: e.deltaY,
      timestamp: Date.now(),
    });
  }, []);

  // Periodic feature extraction and send
  useEffect(() => {
    const interval = setInterval(() => {
      if (!isConnected) return;

      const buffer = bufferRef.current;
      buffer.windowEnd = Date.now();

      // Need at least some events to extract meaningful features
      const totalEvents = buffer.keydowns.length + buffer.mousemoves.length +
                          buffer.clicks.length + buffer.scrolls.length;
      
      if (totalEvents < 3) return;

      // Extract features from buffer
      const features = extractFeatures(buffer);

      // Send to backend via WebSocket
      sendFeatures(features);

      // Clear buffer — PRIVACY: raw events are discarded
      bufferRef.current = createEmptyBuffer();
    }, EXTRACTION_INTERVAL);

    return () => clearInterval(interval);
  }, [sendFeatures, isConnected]);

  // Attach event listeners
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('click', handleClick);
    document.addEventListener('wheel', handleScroll, { passive: true });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('click', handleClick);
      document.removeEventListener('wheel', handleScroll);
    };
  }, [handleKeyDown, handleKeyUp, handleMouseMove, handleClick, handleScroll]);
}
