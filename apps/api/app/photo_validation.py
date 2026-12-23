import io
import warnings
from pathlib import PurePath

from PIL import Image, UnidentifiedImageError

IMAGE_TYPES = {
    "image/jpeg": ("JPEG", {".jpg", ".jpeg"}),
    "image/png": ("PNG", {".png"}),
    "image/webp": ("WEBP", {".webp"}),
}
MAX_PHOTO_BYTES = 10 * 1024 * 1024


class InvalidPhoto(ValueError):
    pass


def validate_photo(content: bytes, content_type: str, filename: str) -> str:
    if not content or len(content) > MAX_PHOTO_BYTES:
        raise InvalidPhoto("Photo must be between 1 byte and 10 MB")
    media_type = content_type.split(";", 1)[0].strip().lower()
    expected = IMAGE_TYPES.get(media_type)
    if expected is None:
        raise InvalidPhoto("Only JPEG, PNG, and WebP photos are accepted")
    extension = PurePath(filename).suffix.lower()
    if extension not in expected[1]:
        raise InvalidPhoto("Photo extension does not match its MIME type")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(content)) as image:
                if image.format != expected[0]:
                    raise InvalidPhoto("Photo content does not match its MIME type")
                image.verify()
            with Image.open(io.BytesIO(content)) as image:
                image.load()
    except InvalidPhoto:
        raise
    except (
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
        OSError,
        ValueError,
        UnidentifiedImageError,
    ):
        raise InvalidPhoto("Photo content is invalid") from None
    return media_type
