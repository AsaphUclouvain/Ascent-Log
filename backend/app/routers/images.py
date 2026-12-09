from pathlib import Path
from urllib.parse import quote, unquote

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..core.dependencies import get_db
from ..core.auth import get_current_user
from .. import models, schemas

router = APIRouter(prefix="/images", tags=["images"])

ALLOWED_CONTENT_TYPES = {
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "image/bmp",
}
MAX_IMAGE_BYTES = 10 * 1024 * 1024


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

    data = await request.body()
    if not data:
        raise HTTPException(400, "Empty image file")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, f"Image exceeds {MAX_IMAGE_BYTES // (1024 * 1024)} MB limit")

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
            "Cache-Control": "public, max-age=31536000, immutable",
            "Content-Disposition": f"inline; filename*=UTF-8''{quote(image.filename)}",
            "X-Content-Type-Options": "nosniff",
        },
    )
