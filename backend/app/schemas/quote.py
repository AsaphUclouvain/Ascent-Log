from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class QuoteBase(BaseModel):
    quote: str
    author: Optional[str] = None
    prompt: Optional[str] = None
    dataset_config: Optional[str] = None
    fetch_source: Optional[str] = None
    source_fetched_at: Optional[datetime] = None


class QuoteCreate(QuoteBase):
    pass


class QuoteOut(QuoteBase):
    id: int
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)
