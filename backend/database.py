"""SQLite database operations for Persona Pattern."""

import aiosqlite
import json
from datetime import datetime
from typing import Optional, List

DB_PATH = "persona_pattern.db"


async def init_db():
    """Initialize database tables."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                user_id TEXT PRIMARY KEY,
                display_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS baselines (
                user_id TEXT PRIMARY KEY,
                feature_vectors TEXT NOT NULL DEFAULT '[]',
                sample_count INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS score_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                score REAL NOT NULL,
                if_score REAL NOT NULL DEFAULT 0.0,
                lof_score REAL NOT NULL DEFAULT 0.0,
                status TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
            )
        """)
        await db.execute("PRAGMA foreign_keys = ON")
        await db.commit()


async def create_user(user_id: str, display_name: str) -> dict:
    """Create a new user profile."""
    now = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA foreign_keys = ON")
        await db.execute(
            "INSERT OR REPLACE INTO users (user_id, display_name, created_at) VALUES (?, ?, ?)",
            (user_id, display_name, now),
        )
        await db.execute(
            "INSERT OR REPLACE INTO baselines (user_id, feature_vectors, sample_count, updated_at) VALUES (?, '[]', 0, ?)",
            (user_id, now),
        )
        await db.commit()
    return {"user_id": user_id, "display_name": display_name, "created_at": now}


async def get_user(user_id: str) -> Optional[dict]:
    """Get user profile with baseline info."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            """SELECT u.user_id, u.display_name, u.created_at, 
                      COALESCE(b.sample_count, 0) as sample_count
               FROM users u LEFT JOIN baselines b ON u.user_id = b.user_id
               WHERE u.user_id = ?""",
            (user_id,),
        )
        row = await cursor.fetchone()
        if row:
            return {
                "user_id": row["user_id"],
                "display_name": row["display_name"],
                "created_at": row["created_at"],
                "baseline_samples": row["sample_count"],
                "is_baseline_ready": row["sample_count"] >= 20,
            }
    return None


async def delete_user(user_id: str) -> bool:
    """Delete user and all associated data (GDPR compliance)."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA foreign_keys = ON")
        cursor = await db.execute("DELETE FROM users WHERE user_id = ?", (user_id,))
        await db.commit()
        return cursor.rowcount > 0


async def store_features(user_id: str, features: List[float]) -> int:
    """Append feature vector to user baseline. Returns new sample count."""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT feature_vectors, sample_count FROM baselines WHERE user_id = ?",
            (user_id,),
        )
        row = await cursor.fetchone()
        if row:
            existing = json.loads(row[0])
            # Keep last 500 vectors for adaptive learning
            existing.append(features)
            if len(existing) > 500:
                existing = existing[-500:]
            count = len(existing)
            now = datetime.utcnow().isoformat()
            await db.execute(
                "UPDATE baselines SET feature_vectors = ?, sample_count = ?, updated_at = ? WHERE user_id = ?",
                (json.dumps(existing), count, now, user_id),
            )
            await db.commit()
            return count
    return 0


async def get_baseline_vectors(user_id: str) -> List[List[float]]:
    """Get all stored feature vectors for a user."""
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT feature_vectors FROM baselines WHERE user_id = ?",
            (user_id,),
        )
        row = await cursor.fetchone()
        if row:
            return json.loads(row[0])
    return []


async def store_score(user_id: str, score: float, if_score: float, lof_score: float, status: str):
    """Store anomaly score in history."""
    now = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO score_history (user_id, score, if_score, lof_score, status, timestamp) VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, score, if_score, lof_score, status, now),
        )
        # Keep only last 1000 entries per user
        await db.execute(
            """DELETE FROM score_history WHERE user_id = ? AND id NOT IN (
                SELECT id FROM score_history WHERE user_id = ? ORDER BY id DESC LIMIT 1000
            )""",
            (user_id, user_id),
        )
        await db.commit()


async def get_score_history(user_id: str, limit: int = 60) -> List[dict]:
    """Get recent score history."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT score, status, timestamp FROM score_history WHERE user_id = ? ORDER BY id DESC LIMIT ?",
            (user_id, limit),
        )
        rows = await cursor.fetchall()
        return [{"score": r["score"], "status": r["status"], "timestamp": r["timestamp"]} for r in reversed(rows)]
