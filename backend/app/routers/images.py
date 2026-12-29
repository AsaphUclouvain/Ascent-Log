from pathlib import Path
from urllib.parse import quote, unquote

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models, schemas
from ..core.auth import get_current_user
from ..core.config import MAX_IMAGE_BYTES, MAX_USER_IMAGE_BYTES
from ..core.dependencies import get_db

router = APIRouter(prefix="/images", tags=["images"])

ALLOWED_CONTENT_TYPES = {
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "image/bmp",
}


def _matches_magic(content_type: str, data: bytes) -> bool:
    if content_type == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")
    if content_type == "image/gif":
        return data.startswith((b"GIF87a", b"GIF89a"))
    if content_type == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if content_type == "image/bmp":
        return data.startswith(b"BM")
    return False


async def _read_bounded_body(request: Request, max_bytes: int) -> bytes:
    """Read request body incrementally so chunked uploads cannot exhaust memory."""
    buf = bytearray()
    async for chunk in request.stream():
        buf.extend(chunk)
        if len(buf) > max_bytes:
            raise HTTPException(413, f"Image exceeds {max_bytes // (1024 * 1024)} MB limit")
    return bytes(buf)


@router.post("/", response_model=schemas.ImageOut, status_code=201)
async def upload_image(request: Request, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    content_type = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            415,
            f"Unsupported image type: {content_type or 'unknown'}. "
            f"Allowed: {', '.join(sorted(ALLOWED_CONTENT_TYPES))}",
        )

    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > MAX_IMAGE_BYTES:
        raise HTTPException(413, f"Image exceeds {MAX_IMAGE_BYTES // (1024 * 1024)} MB limit")

    data = await _read_bounded_body(request, MAX_IMAGE_BYTES)
    if not data:
        raise HTTPException(400, "Empty image file")
    if not _matches_magic(content_type, data):
        raise HTTPException(415, f"File content does not match declared type {content_type}")

    used_bytes = (
        db.query(func.coalesce(func.sum(models.MarkdownImage.size_bytes), 0))
        .filter(models.MarkdownImage.user_id == user.id)
        .scalar()
        or 0
    )
    if used_bytes + len(data) > MAX_USER_IMAGE_BYTES:
        raise HTTPException(413, f"Image storage quota exceeded ({MAX_USER_IMAGE_BYTES // (1024 * 1024)} MB max)")

    raw_filename = unquote(request.headers.get("x-filename", "image"))
    filename = Path(raw_filename).name[:255] or "image"
    image = models.MarkdownImage(
        user_id=user.id,
        filename=filename,
        content_type=content_type,
        size_bytes=len(data),
        data=data,
    )
    db.add(image)
    db.commit()
    db.refresh(image)
    return image


@router.get("/{image_id}")
def get_image(image_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    image = db.get(models.MarkdownImage, image_id)
    if not image or image.user_id != user.id:
        raise HTTPException(404, "Image not found")
    return Response(
        content=image.data,
        media_type=image.content_type,
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "Content-Disposition": f"inline; filename*=UTF-8''{quote(image.filename)}",
            "X-Content-Type-Options": "nosniff",
        },
    )
