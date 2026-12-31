import asyncio
import hmac
import logging
import os
import time
import uuid

from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.datastructures import UploadFile

from engine import TryOnEngine


MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_REQUEST_BYTES = 2 * MAX_IMAGE_BYTES + 64 * 1024
MAX_IMAGE_PIXELS = 20_000_000
MAX_JOBS = 6
RESULT_TTL = 600

ALLOWED_CATEGORIES = {
    "tops",
    "bottoms",
    "one-pieces"
}

ALLOWED_PHOTO_TYPES = {
    "flat-lay",
    "model"
}

ALLOWED_FORMATS = {
    "JPEG",
    "PNG",
    "WEBP"
}


def decode_image(data: bytes) -> Image.Image:
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Ảnh phải có dung lượng tối đa 8 MB"
        )

    try:
        with Image.open(BytesIO(data)) as source:
            if source.format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=400,
                    detail="Chỉ hỗ trợ JPG, PNG và WEBP"
                )

            if source.width * source.height > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=400,
                    detail="Kích thước ảnh quá lớn"
                )

            image = ImageOps.exif_transpose(source)

            if "A" in image.getbands() or "transparency" in image.info:
                rgba = image.convert("RGBA")

                background = Image.new(
                    "RGB",
                    rgba.size,
                    (235, 235, 235)
                )

                background.paste(
                    rgba,
                    mask=rgba.getchannel("A")
                )

                image = background
            else:
                image = image.convert("RGB")

            image.thumbnail(
                (2048, 2048),
                Image.Resampling.LANCZOS
            )

            return image

    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(
            status_code=400,
            detail="Ảnh không hợp lệ hoặc không thể đọc"
        )


def authorize(request: Request) -> str:
    token = request.headers.get("X-TryOn-Token", "")
    expected = request.app.state.api_token

    if not hmac.compare_digest(
        token.encode("utf-8"),
        expected.encode("utf-8")
    ):
        raise HTTPException(
            status_code=401,
            detail="API token không hợp lệ"
        )

    owner = request.headers.get("X-TryOn-Owner", "")

    if not owner or len(owner) > 200:
        raise HTTPException(
            status_code=400,
            detail="Thiếu thông tin người dùng"
        )

    return owner


def cleanup_jobs(state):
    now = time.monotonic()

    expired = [
        job_id
        for job_id, job in state.jobs.items()
        if job["finished_at"] is not None
        and now - job["finished_at"] >= RESULT_TTL
    ]

    for job_id in expired:
        state.jobs.pop(job_id, None)


async def cleanup_loop(state):
    while True:
        await asyncio.sleep(30)
        cleanup_jobs(state)


def make_result(
    engine,
    person,
    garment,
    category,
    garment_photo_type,
    segmentation_free
):
    image = engine.generate(
        person_image=person,
        garment_image=garment,
        category=category,
        garment_photo_type=garment_photo_type,
        segmentation_free=segmentation_free
    )

    buffer = BytesIO()
    image.save(buffer, format="PNG")

    return buffer.getvalue()


async def process_job(
    state,
    job_id,
    person,
    garment,
    category,
    garment_photo_type,
    segmentation_free
):
    job = state.jobs[job_id]
    job["status"] = "running"

    try:
        result = await asyncio.to_thread(
            make_result,
            state.engine,
            person,
            garment,
            category,
            garment_photo_type,
            segmentation_free
        )

        job["result"] = result
        job["status"] = "completed"

    except Exception:
        logging.exception("Try-on generation failed")

        job["status"] = "failed"
        job["error"] = "AI chưa xử lý được ảnh. Vui lòng thử lại."

    finally:
        job["finished_at"] = time.monotonic()
        state.busy = False


@asynccontextmanager
async def lifespan(app: FastAPI):
    weights = os.getenv("FASHN_WEIGHTS_DIR", "")
    api_token = os.getenv("TRYON_API_TOKEN", "")

    if not weights:
        raise RuntimeError("Missing FASHN_WEIGHTS_DIR")

    if len(api_token) < 32:
        raise RuntimeError("TRYON_API_TOKEN must have at least 32 characters")

    app.state.api_token = api_token
    app.state.jobs = {}
    app.state.busy = False
    app.state.task = None

    app.state.engine = await asyncio.to_thread(
        TryOnEngine,
        Path(weights)
    )

    cleaner = asyncio.create_task(
        cleanup_loop(app.state)
    )

    try:
        yield

    finally:
        cleaner.cancel()

        await asyncio.gather(
            cleaner,
            return_exceptions=True
        )

        if app.state.task and not app.state.task.done():
            await app.state.task

        app.state.jobs.clear()
        app.state.engine = None


app = FastAPI(
    title="FashionFit Virtual Try-On API",
    version="1.0.0",
    lifespan=lifespan
)


@app.get("/health")
async def health(request: Request):
    return {
        "ready": True,
        "busy": request.app.state.busy,
        "model": "FASHN VTON 1.5"
    }


@app.post("/jobs", status_code=202)
async def create_job(request: Request):
    owner = authorize(request)
    state = request.app.state

    cleanup_jobs(state)

    if state.busy:
        raise HTTPException(
            status_code=409,
            detail="AI đang xử lý một lượt thử đồ khác"
        )

    try:
        content_length = int(
            request.headers.get("content-length", "")
        )
    except ValueError:
        raise HTTPException(
            status_code=411,
            detail="Thiếu kích thước yêu cầu"
        )

    if content_length <= 0 or content_length > MAX_REQUEST_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Yêu cầu vượt quá dung lượng cho phép"
        )

    state.busy = True
    scheduled = False

    try:
        async with request.form(
            max_files=2,
            max_fields=3,
            max_part_size=1024
        ) as form:

            person_file = form.get("person")
            garment_file = form.get("garment")

            category = form.get("category", "tops")
            photo_type = form.get("garment_photo_type", "flat-lay")
            segmentation = form.get("segmentation_free", "false")

            if not isinstance(person_file, UploadFile):
                raise HTTPException(
                    status_code=400,
                    detail="Thiếu ảnh người mặc"
                )

            if not isinstance(garment_file, UploadFile):
                raise HTTPException(
                    status_code=400,
                    detail="Thiếu ảnh sản phẩm"
                )

            if category not in ALLOWED_CATEGORIES:
                raise HTTPException(
                    status_code=400,
                    detail="Loại trang phục không hợp lệ"
                )

            if photo_type not in ALLOWED_PHOTO_TYPES:
                raise HTTPException(
                    status_code=400,
                    detail="Loại ảnh sản phẩm không hợp lệ"
                )

            if segmentation not in {"true", "false"}:
                raise HTTPException(
                    status_code=400,
                    detail="Chế độ phân vùng không hợp lệ"
                )

            person_data = await person_file.read(
                MAX_IMAGE_BYTES + 1
            )

            garment_data = await garment_file.read(
                MAX_IMAGE_BYTES + 1
            )

            person = await asyncio.to_thread(
                decode_image,
                person_data
            )

            garment = await asyncio.to_thread(
                decode_image,
                garment_data
            )

        while len(state.jobs) >= MAX_JOBS:
            oldest = min(
                state.jobs,
                key=lambda item: state.jobs[item]["created_at"]
            )

            state.jobs.pop(oldest)

        job_id = str(uuid.uuid4())

        state.jobs[job_id] = {
            "owner": owner,
            "status": "queued",
            "created_at": time.monotonic(),
            "finished_at": None,
            "result": None,
            "error": None
        }

        state.task = asyncio.create_task(
            process_job(
                state,
                job_id,
                person,
                garment,
                category,
                photo_type,
                segmentation == "true"
            )
        )

        scheduled = True

        return {
            "job_id": job_id,
            "status": "queued"
        }

    finally:
        if not scheduled:
            state.busy = False


def get_owned_job(request: Request, job_id: str):
    owner = authorize(request)

    cleanup_jobs(request.app.state)

    job = request.app.state.jobs.get(job_id)

    if job is None or job["owner"] != owner:
        raise HTTPException(
            status_code=404,
            detail="Không tìm thấy lượt thử đồ"
        )

    return job


@app.get("/jobs/{job_id}")
async def job_status(request: Request, job_id: str):
    job = get_owned_job(request, job_id)

    return {
        "job_id": job_id,
        "status": job["status"],
        "error": job["error"]
    }


@app.get("/jobs/{job_id}/image")
async def job_image(request: Request, job_id: str):
    job = get_owned_job(request, job_id)

    if job["status"] != "completed":
        raise HTTPException(
            status_code=409,
            detail="Ảnh chưa sẵn sàng"
        )

    return Response(
        content=job["result"],
        media_type="image/png",
        headers={
            "Cache-Control": "no-store"
        }
    )