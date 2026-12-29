"""
Extensible architecture for FUTURE chatbot image uploads and multimodal analysis.

IMPORTANT:
- This module is intentionally NOT wired to any active UI upload button or API route yet.
- When enabling crop-image analysis inside the chatbot, plug in a compatible
  vision-capable model provider (e.g. a vision-capable LLM or a dedicated
  plant-pathology microservice) implementing VisionModelProvider.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
import io
from typing import Optional

from PIL import Image, UnidentifiedImageError

from config import MAX_UPLOAD_IMAGE_BYTES

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}


@dataclass
class ImageValidationResult:
    is_valid: bool
    error: Optional[str] = None
    image_format: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    size_bytes: int = 0


@dataclass
class VisionAnalysisRequest:
    image_bytes: bytes
    mime_type: str
    user_question: str
    language: str = "en"
    conversation_context: list = field(default_factory=list)
    farm_context: Optional[dict] = None


@dataclass
class VisionAnalysisResponse:
    observations: str
    possible_issues: list
    precautions: list
    next_steps: list
    confidence_note: str
    provider: str
    model: str


def validate_image_bytes(
    content: bytes,
    content_type: Optional[str] = None,
    max_bytes: int = MAX_UPLOAD_IMAGE_BYTES,
) -> ImageValidationResult:
    """Reusable image validator ready for future chatbot image uploads."""
    if not content:
        return ImageValidationResult(is_valid=False, error="Uploaded image file is empty.")

    if len(content) > max_bytes:
        limit_mb = round(max_bytes / (1024 * 1024), 1)
        return ImageValidationResult(
            is_valid=False,
            error=f"Image exceeds maximum size of {limit_mb} MB.",
            size_bytes=len(content),
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        return ImageValidationResult(
            is_valid=False,
            error="Unsupported image type. Allowed formats: JPEG, PNG, WebP.",
            size_bytes=len(content),
        )

    try:
        with Image.open(io.BytesIO(content)) as img:
            img.verify()
        with Image.open(io.BytesIO(content)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_IMAGE_FORMATS:
                return ImageValidationResult(
                    is_valid=False,
                    error=f"Unsupported image format '{fmt}'. Allowed formats: JPEG, PNG, WebP.",
                    size_bytes=len(content),
                )
            width, height = img.size
            if width < 64 or height < 64:
                return ImageValidationResult(
                    is_valid=False,
                    error="Image resolution is too low (minimum 64x64 pixels).",
                    size_bytes=len(content),
                )
            return ImageValidationResult(
                is_valid=True,
                image_format=fmt,
                width=width,
                height=height,
                size_bytes=len(content),
            )
    except (UnidentifiedImageError, OSError):
        return ImageValidationResult(
            is_valid=False,
            error="File could not be decoded as a valid image.",
            size_bytes=len(content),
        )


class StorageBackend(ABC):
    """Abstract storage interface for persisting uploaded chat images in a future release."""

    @abstractmethod
    def save_image(self, content: bytes, filename: str, content_type: str) -> str:
        """Persist image bytes and return a storage key or signed reference."""


class VisionModelProvider(ABC):
    """Abstract provider interface for a vision-capable multimodal AI model."""

    @abstractmethod
    def analyze_crop_image(self, request: VisionAnalysisRequest) -> VisionAnalysisResponse:
        """Analyze a crop photo together with the user's question and farm context."""
