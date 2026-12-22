import struct
import zlib

GREEN, WHITE = b"\x1f\x6f\x5c", b"\xff\xff\xff"


def color(x, y):
    if 0.36 <= x < 0.64 and 0.38 <= y < 0.44:
        return GREEN
    if 0.36 <= x < 0.55 and 0.52 <= y < 0.58:
        return GREEN
    if 0.27 <= x < 0.73 and 0.27 <= y < 0.73:
        return WHITE
    return GREEN


def chunk(kind, data):
    body = kind + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))


for size in (192, 512):
    rows = b"".join(
        b"\0" + b"".join(color(x / size, y / size) for x in range(size)) for y in range(size)
    )
    with open(f"icon-{size}.png", "wb") as f:
        f.write(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows, 9))
            + chunk(b"IEND", b"")
        )
