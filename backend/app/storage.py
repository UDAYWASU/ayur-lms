import re, uuid
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from fastapi import HTTPException
from .db import settings

MAX = 25 * 1024 * 1024
ALLOWED = {
    "application/pdf", "image/png", "image/jpeg",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}
_s3 = boto3.client(
    "s3", endpoint_url=settings.s3_endpoint_url, region_name=settings.s3_region,
    aws_access_key_id=settings.s3_access_key_id, aws_secret_access_key=settings.s3_secret_access_key,
    config=Config(signature_version="s3v4", s3={"addressing_style": "path"}))

def new_key(prefix: str, filename: str):
    return f"{prefix}/{uuid.uuid4().hex}/{re.sub(r'[^A-Za-z0-9._-]', '_', filename)[-80:]}"

def upload_url(key, content_type, size):
    return _s3.generate_presigned_url("put_object", ExpiresIn=600, Params={
        "Bucket": settings.s3_bucket, "Key": key, "ContentType": content_type})

def download_url(key, name):
    safe = re.sub(r'[^A-Za-z0-9._-]', '_', name)
    return _s3.generate_presigned_url("get_object", ExpiresIn=300, Params={
        "Bucket": settings.s3_bucket, "Key": key,
        "ResponseContentDisposition": f'attachment; filename="{safe}"'})

def remove(key):
    if key:
        _s3.delete_object(Bucket=settings.s3_bucket, Key=key)

def check(key):
    try:
        size = _s3.head_object(Bucket=settings.s3_bucket, Key=key)["ContentLength"]
    except ClientError:
        raise HTTPException(400, "File was not uploaded")
    if size > MAX:
        remove(key)
        raise HTTPException(400, "File too large")