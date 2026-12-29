from datetime import datetime
from enum import Enum
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class Difficulty(str, Enum):
    Easy = "Easy"
    Medium = "Medium"
    Hard = "Hard"


class Mode(str, Enum):
    """The session tab an attempt was logged from: All or one group (app/core/groups.py).
    A record only; no rule reads it. Sources are never tabs, so never a mode."""

    all = "all"
    neetcode_150 = "neetcode-150"
    blind_75 = "blind-75"
    all_sql = "all-sql"
    manual_entries = "manual-entries"

    @classmethod
    def _missing_(cls, value):
        # Values used before the tabs became groups.
        return {
            "neetcode_learning": cls.neetcode_150,
            "daily_recognition": cls.all,
            "sql_practice": cls.all_sql,
            "leetcode": cls.all,
            "datalemur": cls.all_sql,
        }.get(value)


MAX_TITLE_LEN = 300
MAX_URL_LEN = 2000
MAX_HTML_LEN = 500_000
MAX_TAGS = 50


class ProblemBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=MAX_TITLE_LEN)
    leetcode_url: Optional[str] = Field(None, max_length=MAX_URL_LEN)
    difficulty: Optional[Difficulty] = None
    patterns: Optional[List[str]] = Field(default_factory=list, max_length=MAX_TAGS)
    constraints_text: Optional[str] = Field(None, max_length=50_000)
    description_html: Optional[str] = Field(None, max_length=MAX_HTML_LEN)
    fetched_tags: Optional[List[str]] = Field(None, max_length=MAX_TAGS)
    fetched_difficulty: Optional[str] = Field(None, max_length=32)
    source_fetched_at: Optional[datetime] = None
    fetch_source: Optional[str] = Field(None, max_length=64)
    # The site the problem comes from: "leetcode" or "datalemur" (app/core/sources.py). Never a group..
    source: Optional[str] = Field(None, max_length=64)
    source_url: Optional[str] = Field(None, max_length=MAX_URL_LEN)


class ProblemCreate(ProblemBase):
    pass


class AddProblemRequest(BaseModel):
    """The Add Problem page: the user picks the source, pastes the problem's URL,
    and the page fills the rest from what it parsed."""

    source: Literal["leetcode", "datalemur"]
    url: str = Field(..., max_length=MAX_URL_LEN)
    title: str = Field(..., min_length=1, max_length=MAX_TITLE_LEN)
    difficulty: Optional[Difficulty] = None
    description_html: Optional[str] = Field(None, max_length=MAX_HTML_LEN)
    fetched_tags: Optional[List[str]] = Field(None, max_length=MAX_TAGS)
    fetched_difficulty: Optional[str] = Field(None, max_length=32)
    # DataLemur's own category ("SQL", "Python", ...): SQL questions join All SQL.
    category: Optional[str] = Field(None, max_length=64)
    force: bool = False


class ProblemUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=MAX_TITLE_LEN)
    leetcode_url: Optional[str] = Field(None, max_length=MAX_URL_LEN)
    difficulty: Optional[Difficulty] = None
    patterns: Optional[List[str]] = Field(None, max_length=MAX_TAGS)
    constraints_text: Optional[str] = Field(None, max_length=50_000)
    description_html: Optional[str] = Field(None, max_length=MAX_HTML_LEN)
    fetched_tags: Optional[List[str]] = Field(None, max_length=MAX_TAGS)
    fetched_difficulty: Optional[str] = Field(None, max_length=32)
    source_fetched_at: Optional[datetime] = None
    fetch_source: Optional[str] = Field(None, max_length=64)
    source: Optional[str] = Field(None, max_length=64)
    source_url: Optional[str] = Field(None, max_length=MAX_URL_LEN)


class ProblemOut(ProblemBase):
    id: int
    created_at: Optional[datetime] = None
    # The groups the problem is in, for the current user (neetcode-150, all-sql, ...).
    groups: List[str] = []
    model_config = ConfigDict(from_attributes=True)


class QuickAddRequest(BaseModel):
    leetcode_url: str


class GroupOut(BaseModel):
    slug: str
    name: str
    per_user: bool = False
    # Whether the mastery map offers this group (groups.NOT_ON_MAP).
    on_map: bool = True


class SourceOut(BaseModel):
    slug: str
    name: str
