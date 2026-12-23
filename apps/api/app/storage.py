import os
from typing import Protocol
from urllib.parse import urlparse

import boto3


class PhotoStorage(Protocol):
    def put(self, key: str, content: bytes, content_type: str) -> None: ...

    def delete(self, key: str) -> None: ...

    def read_url(self, key: str) -> str: ...


class B2PhotoStorage:
    def __init__(
        self,
        endpoint_url: str,
        bucket: str,
        region: str,
        access_key_id: str,
        secret_access_key: str,
    ) -> None:
        parsed = urlparse(endpoint_url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError("B2 endpoint must be an HTTPS URL")
        self.bucket = bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint_url.rstrip("/"),
            region_name=region,
            aws_access_key_id=access_key_id,
            aws_secret_access_key=secret_access_key,
        )

    def put(self, key: str, content: bytes, content_type: str) -> None:
        self.client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=content,
            ContentType=content_type,
            ACL="private",
        )

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def read_url(self, key: str) -> str:
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=300,
        )


def configured_photo_storage() -> PhotoStorage | None:
    values = {
        "endpoint_url": os.getenv("KOSTARA_B2_ENDPOINT_URL"),
        "bucket": os.getenv("KOSTARA_B2_BUCKET"),
        "region": os.getenv("KOSTARA_B2_REGION"),
        "access_key_id": os.getenv("KOSTARA_B2_ACCESS_KEY_ID"),
        "secret_access_key": os.getenv("KOSTARA_B2_SECRET_ACCESS_KEY"),
    }
    if not any(values.values()):
        return None
    if not all(values.values()):
        raise RuntimeError("Backblaze B2 storage configuration is incomplete")
    return B2PhotoStorage(**values)  # type: ignore[arg-type]
