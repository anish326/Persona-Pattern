"""Pydantic schemas for Persona Pattern API."""

from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime


class FeatureVector(BaseModel):
    """13-dimension behavioral feature vector extracted in the browser."""
    avg_key_dwell: float = Field(0.0, description="Average key press duration (ms)")
    avg_key_flight: float = Field(0.0, description="Average time between key presses (ms)")
    typing_speed_wpm: float = Field(0.0, description="Words per minute")
    key_rhythm_std: float = Field(0.0, description="Std dev of key press intervals")
    avg_mouse_speed: float = Field(0.0, description="Average mouse movement speed (px/ms)")
    mouse_direction_changes: float = Field(0.0, description="Number of direction changes per second")
    avg_click_interval: float = Field(0.0, description="Average time between clicks (ms)")
    scroll_speed_avg: float = Field(0.0, description="Average scroll speed (px/ms)")
    scroll_direction_ratio: float = Field(0.0, description="Ratio of downward to upward scrolls")
    pause_frequency: float = Field(0.0, description="Number of pauses per minute")
    pause_avg_duration: float = Field(0.0, description="Average pause duration (ms)")
    session_activity_ratio: float = Field(0.0, description="Ratio of active to idle time")
    interaction_entropy: float = Field(0.0, description="Shannon entropy of interaction types")

    def to_list(self) -> List[float]:
        """Convert to a flat list for ML model input."""
        return [
            self.avg_key_dwell,
            self.avg_key_flight,
            self.typing_speed_wpm,
            self.key_rhythm_std,
            self.avg_mouse_speed,
            self.mouse_direction_changes,
            self.avg_click_interval,
            self.scroll_speed_avg,
            self.scroll_direction_ratio,
            self.pause_frequency,
            self.pause_avg_duration,
            self.session_activity_ratio,
            self.interaction_entropy,
        ]


class AnomalyResult(BaseModel):
    """Result from the anomaly detection ML pipeline."""
    score: float = Field(..., ge=0.0, le=1.0, description="Combined anomaly score")
    if_score: float = Field(..., description="Isolation Forest raw score")
    lof_score: float = Field(..., description="LOF raw score")
    status: str = Field(..., description="Normal | Monitor | Caution | Alert")
    action: str = Field(..., description="Recommended action")
    timestamp: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class UserProfile(BaseModel):
    """User profile for API responses."""
    user_id: str
    display_name: str
    created_at: str
    baseline_samples: int = 0
    is_baseline_ready: bool = False


class CreateUserRequest(BaseModel):
    """Request to create a new user profile."""
    user_id: str
    display_name: str = "Demo User"


class ScoreHistoryEntry(BaseModel):
    """Single entry in score history."""
    score: float
    status: str
    timestamp: str


class WebSocketMessage(BaseModel):
    """Message format for WebSocket communication."""
    type: str  # "features" | "score" | "status" | "error"
    data: dict
    user_id: Optional[str] = None
