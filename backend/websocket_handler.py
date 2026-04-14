"""WebSocket connection manager for real-time behavioral data streaming."""

import json
import numpy as np
import logging
from fastapi import WebSocket
from typing import Dict, List
from datetime import datetime

from models import FeatureVector
from ml_service import get_detector, AnomalyDetector
from database import store_features, get_baseline_vectors, store_score

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active WebSocket connections."""

    def __init__(self):
        self.active_connections: Dict[str, set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, user_id: str):
        """Accept a new WebSocket connection."""
        await websocket.accept()
        if user_id not in self.active_connections:
            self.active_connections[user_id] = set()
        self.active_connections[user_id].add(websocket)
        logger.info(f"WebSocket connected: {user_id}")

        # Send initial status
        detector = get_detector(user_id)
        await self.send_json(user_id, {
            "type": "status",
            "data": {
                "connected": True,
                "is_trained": detector.is_trained,
                "training_samples": detector.training_samples,
                "message": "Connected to Persona Pattern",
            },
        })

    def disconnect(self, websocket: WebSocket, user_id: str):
        """Remove a WebSocket connection."""
        if user_id in self.active_connections:
            self.active_connections[user_id].discard(websocket)
            if not self.active_connections[user_id]:
                del self.active_connections[user_id]
        logger.info(f"WebSocket disconnected: {user_id}")

    async def send_json(self, user_id: str, data: dict):
        """Send JSON message to all devices of a specific user."""
        if user_id in self.active_connections:
            # Use list() to avoid dictionary changed size during iteration
            for ws in list(self.active_connections[user_id]):
                try:
                    await ws.send_json(data)
                except Exception as e:
                    logger.error(f"Failed to send to {user_id}: {e}")
                    self.disconnect(ws, user_id)

    async def process_features(self, user_id: str, raw_data: dict):
        """
        Process incoming feature vector:
        1. Validate and parse features
        2. Store in baseline
        3. Run anomaly detection
        4. Send score back to client
        """
        try:
            # Parse feature vector
            fv = FeatureVector(**raw_data)
            features_list = fv.to_list()

            # Store features in database
            sample_count = await store_features(user_id, features_list)

            # Get detector for this user
            detector = get_detector(user_id)

            # Check if we need to train or retrain
            if not detector.is_trained or detector.should_refit():
                baseline = await get_baseline_vectors(user_id)
                if len(baseline) >= 20:
                    vectors = np.array(baseline)
                    detector.train(vectors)
                    logger.info(f"Model {'retrained' if detector.is_trained else 'trained'} for {user_id} with {len(baseline)} samples")

            # Run prediction
            features_array = np.array(features_list)
            result = detector.predict(features_array)

            # Store score in history
            if result["status"] != "training":
                await store_score(
                    user_id,
                    result["score"],
                    result["if_score"],
                    result["lof_score"],
                    result["status"],
                )

            # Send result back to client
            await self.send_json(user_id, {
                "type": "score",
                "data": {
                    **result,
                    "baseline_samples": sample_count,
                    "is_baseline_ready": sample_count >= 20,
                    "timestamp": datetime.utcnow().isoformat(),
                },
            })

            # Send metrics update
            await self.send_json(user_id, {
                "type": "metrics",
                "data": {
                    "typing_speed": round(fv.typing_speed_wpm, 1),
                    "key_rhythm": round(fv.key_rhythm_std, 1),
                    "mouse_speed": round(fv.avg_mouse_speed, 2),
                    "direction_changes": round(fv.mouse_direction_changes, 1),
                    "scroll_speed": round(fv.scroll_speed_avg, 2),
                    "pause_frequency": round(fv.pause_frequency, 1),
                    "activity_ratio": round(fv.session_activity_ratio, 2),
                    "entropy": round(fv.interaction_entropy, 3),
                },
            })

        except Exception as e:
            logger.error(f"Error processing features for {user_id}: {e}")
            await self.send_json(user_id, {
                "type": "error",
                "data": {"message": str(e)},
            })


# Global connection manager
manager = ConnectionManager()
