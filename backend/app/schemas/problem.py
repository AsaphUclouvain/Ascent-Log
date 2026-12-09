from datetime import datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class Difficulty(str, Enum):
    Easy = "Easy"
    Medium = "Medium"
    Hard = "Hard"


class Mode(str, Enum):
    neetcode_learning = "neetcode_learning"
    daily_recognition = "daily_recognition"
    sql_practice = "sql_practice"


class ProblemBase(BaseModel):
    title: str
    leetcode_url: Optional[str] = None
    difficulty: Optional[str] = None
    patterns: Optional[List[str]] = []
    constraints_text: Optional[str] = None
    description_html: Optional[str] = None
    fetched_tags: Optional[List[str]] = None
    fetched_difficulty: Optional[str] = None
    source_fetched_at: Optional[datetime] = None
    fetch_source: Optional[str] = None
    list_slug: Optional[str] = None
    attempts_count: int = 0


class ProblemCreate(ProblemBase):
    pass


class ManualEntryRequest(ProblemCreate):
    force: bool = False


class ProblemUpdate(BaseModel):
    title: Optional[str] = None
    leetcode_url: Optional[str] = None
    difficulty: Optional[str] = None
    patterns: Optional[List[str]] = None
    constraints_text: Optional[str] = None
    description_html: Optional[str] = None
    fetched_tags: Optional[List[str]] = None
    fetched_difficulty: Optional[str] = None
    source_fetched_at: Optional[datetime] = None
    fetch_source: Optional[str] = None


class ProblemOut(ProblemBase):
    id: int
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)


class QuickAddRequest(BaseModel):
    leetcode_url: str
    list_slug: str


class ProblemListOut(BaseModel):
    id: int
    name: str
    slug: str
    is_curated: bool
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)
