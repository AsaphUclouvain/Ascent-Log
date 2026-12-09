from tests.conftest import client

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def _upload(data: bytes, content_type: str, filename: str = "diagram.png"):
    return client.post(
        "/images/",
        content=data,
        headers={"Content-Type": content_type, "X-Filename": filename},
    )


def test_upload_and_fetch_image():
    resp = _upload(PNG_BYTES, "image/png")
    assert resp.status_code == 201, resp.text
    payload = resp.json()
    assert payload["id"] > 0
    assert payload["filename"] == "diagram.png"
    assert payload["content_type"] == "image/png"
    assert payload["size_bytes"] == len(PNG_BYTES)

    fetched = client.get(f"/images/{payload['id']}")
    assert fetched.status_code == 200
    assert fetched.headers["content-type"] == "image/png"
    assert fetched.content == PNG_BYTES


def test_upload_rejects_non_image():
    assert _upload(b"not an image", "text/plain", "notes.txt").status_code == 415


def test_upload_rejects_empty_file():
    assert _upload(b"", "image/png", "empty.png").status_code == 400


def test_upload_ignores_path_in_filename():
    resp = _upload(PNG_BYTES, "image/png", "../../etc/passwd.png")
    assert resp.status_code == 201
    assert resp.json()["filename"] == "passwd.png"


def test_missing_image_returns_404():
    assert client.get("/images/999999").status_code == 404
