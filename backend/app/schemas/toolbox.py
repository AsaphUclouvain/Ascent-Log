from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ToolboxTestCase(BaseModel):
    name: str
    run: str
    expected: Any = None


class ToolboxExample(BaseModel):
    title: str
    code: str


class ToolboxTopicSummary(BaseModel):
    slug: str
    name: str
    category: str
    description: str
    status: Optional[str] = None
    last_practiced_at: Optional[datetime] = None
    due_for_review: Optional[bool] = None
    attempts_count: int = 0


class ToolboxTopicDetail(BaseModel):
    slug: str
    name: str
    category: str
    description: str
    recognition: str
    contract: str
    invariant: str
    complexity: str
    signature: str
    starter: str
    prompt: str
    prelude: str = ""
    reference: Optional[str] = None
    examples: List[ToolboxExample] = []
    tests: List[ToolboxTestCase] = []
    mistakes: List[str] = []
    status: Optional[str] = None
    last_practiced_at: Optional[datetime] = None
    due_for_review: Optional[bool] = None
    attempts_count: int = 0


class ToolboxRunRequest(BaseModel):
    code: str = Field(..., max_length=20000)


class ToolboxTestResult(BaseModel):
    name: str
    passed: bool
    expected: Any = None
    actual: Any = None
    error: Optional[str] = None


class ToolboxRunResult(BaseModel):
    status: str
    message: Optional[str] = None
    passed: int = 0
    total: int = 0
    results: List[ToolboxTestResult] = []


class ToolboxAttemptCreate(BaseModel):
    code: str = Field(..., max_length=20000)
    confidence: int = Field(..., ge=1, le=5)
    note: Optional[str] = Field(None, max_length=500)


class ToolboxAttemptOut(BaseModel):
    id: int
    topic_slug: str
    created_at: Optional[datetime] = None
    passed: bool
    confidence: Optional[int] = None
    submitted_code: Optional[str] = None
    test_summary: Optional[Any] = None
    note: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)
