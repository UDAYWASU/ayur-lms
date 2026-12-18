import sys
from app.storage import _s3
from app.db import settings

origins = sys.argv[1:] or ["http://localhost:5173"]
_s3.put_bucket_cors(Bucket=settings.s3_bucket, CORSConfiguration={"CORSRules": [{
    "AllowedOrigins": origins, "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600}]})
print("CORS set for", origins)