"""
ML Service for Persona Pattern — Anomaly Detection Pipeline.

Uses Isolation Forest (primary) + Local Outlier Factor (secondary)
to detect behavioral anomalies from 13-dimension feature vectors.
"""

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.preprocessing import StandardScaler
from typing import Optional, Tuple, Dict
import logging

logger = logging.getLogger(__name__)

# Minimum samples needed before model can be trained
MIN_BASELINE_SAMPLES = 20
# Refit interval (every N new samples)
REFIT_INTERVAL = 50

# Score thresholds
THRESHOLDS = {
    "normal": (0.0, 0.3),
    "monitor": (0.3, 0.5),
    "caution": (0.5, 0.75),
    "alert": (0.75, 1.0),
}

ACTIONS = {
    "normal": "No action required",
    "monitor": "Silently logging behavior",
    "caution": "Soft challenge — 2FA verification required",
    "alert": "Force logout — identity not verified",
}


class AnomalyDetector:
    """
    Combined Isolation Forest + LOF anomaly detector.
    
    Scoring formula: final_score = 0.7 * IF_score + 0.3 * LOF_score
    Both scores are normalized to [0, 1] where 1 = most anomalous.
    """

    def __init__(self):
        self.isolation_forest: Optional[IsolationForest] = None
        self.lof: Optional[LocalOutlierFactor] = None
        self.scaler: Optional[StandardScaler] = None
        self.is_trained: bool = False
        self.training_samples: int = 0
        self.samples_since_refit: int = 0

    def train(self, feature_vectors: np.ndarray) -> bool:
        """
        Train both models on baseline feature vectors.
        
        Args:
            feature_vectors: numpy array of shape (n_samples, 13)
        
        Returns:
            True if training succeeded, False otherwise.
        """
        if len(feature_vectors) < MIN_BASELINE_SAMPLES:
            logger.info(
                f"Not enough samples for training: {len(feature_vectors)}/{MIN_BASELINE_SAMPLES}"
            )
            return False

        try:
            # Fit scaler
            self.scaler = StandardScaler()
            scaled_data = self.scaler.fit_transform(feature_vectors)

            # Train Isolation Forest
            self.isolation_forest = IsolationForest(
                contamination=0.1,
                n_estimators=100,
                max_samples="auto",
                random_state=42,
            )
            self.isolation_forest.fit(scaled_data)

            # Train LOF (novelty=True for prediction on new data)
            self.lof = LocalOutlierFactor(
                novelty=True,
                n_neighbors=min(20, len(feature_vectors) - 1),
                contamination=0.1,
            )
            self.lof.fit(scaled_data)

            self.is_trained = True
            self.training_samples = len(feature_vectors)
            self.samples_since_refit = 0
            logger.info(f"Models trained on {len(feature_vectors)} samples")
            return True

        except Exception as e:
            logger.error(f"Training failed: {e}")
            return False

    def predict(self, feature_vector: np.ndarray) -> Dict:
        """
        Score a single feature vector for anomaly.
        
        Args:
            feature_vector: numpy array of shape (1, 13) or (13,)
        
        Returns:
            dict with score, if_score, lof_score, status, action
        """
        if not self.is_trained:
            return {
                "score": 0.0,
                "if_score": 0.0,
                "lof_score": 0.0,
                "status": "training",
                "action": "Building behavioral baseline...",
            }

        try:
            fv = feature_vector.reshape(1, -1)
            scaled = self.scaler.transform(fv)

            # Isolation Forest score
            # decision_function returns negative for anomalies, positive for normal
            if_raw = self.isolation_forest.decision_function(scaled)[0]
            # score_samples returns the anomaly score of the input (negative = anomaly)
            if_score = self._normalize_if_score(if_raw)

            # LOF score
            lof_raw = self.lof.decision_function(scaled)[0]
            lof_score = self._normalize_lof_score(lof_raw)

            # Combined score
            final_score = 0.7 * if_score + 0.3 * lof_score
            final_score = np.clip(final_score, 0.0, 1.0)

            status = self._get_status(final_score)
            action = ACTIONS[status]

            self.samples_since_refit += 1

            return {
                "score": round(float(final_score), 4),
                "if_score": round(float(if_score), 4),
                "lof_score": round(float(lof_score), 4),
                "status": status,
                "action": action,
            }

        except Exception as e:
            logger.error(f"Prediction failed: {e}")
            return {
                "score": 0.0,
                "if_score": 0.0,
                "lof_score": 0.0,
                "status": "error",
                "action": f"Prediction error: {str(e)}",
            }

    def should_refit(self) -> bool:
        """Check if model should be retrained with new data."""
        return self.samples_since_refit >= REFIT_INTERVAL

    def _normalize_if_score(self, raw_score: float) -> float:
        """
        Normalize Isolation Forest decision_function output to [0, 1].
        IF decision_function: positive = normal, negative = anomaly
        We want: 0 = normal, 1 = anomaly
        """
        # Typical range is roughly [-0.5, 0.5], sigmoid-like mapping
        score = 1.0 / (1.0 + np.exp(5.0 * raw_score))
        return float(np.clip(score, 0.0, 1.0))

    def _normalize_lof_score(self, raw_score: float) -> float:
        """
        Normalize LOF decision_function output to [0, 1].
        LOF decision_function: positive = normal, negative = anomaly
        """
        score = 1.0 / (1.0 + np.exp(3.0 * raw_score))
        return float(np.clip(score, 0.0, 1.0))

    @staticmethod
    def _get_status(score: float) -> str:
        """Map anomaly score to status label."""
        if score < 0.3:
            return "normal"
        elif score < 0.5:
            return "monitor"
        elif score < 0.75:
            return "caution"
        else:
            return "alert"


# Global detector instances per user (in-memory cache)
_detectors: Dict[str, AnomalyDetector] = {}


def get_detector(user_id: str) -> AnomalyDetector:
    """Get or create an anomaly detector for a user."""
    if user_id not in _detectors:
        _detectors[user_id] = AnomalyDetector()
    return _detectors[user_id]


def remove_detector(user_id: str):
    """Remove a user's detector (for GDPR deletion)."""
    _detectors.pop(user_id, None)
