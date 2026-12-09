from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class ImageOut(BaseModel):
    id: int
    filename: str
    content_type: str
    size_bytes: int
    created_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)
