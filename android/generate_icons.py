"""
Generate minimal PNG launcher icons for Android mipmap folders.
Uses only stdlib (zlib, struct) - no Pillow needed.
Creates a simple blue circle with white clock hands.
"""
import zlib
import struct
import os
import math

BASE = r"c:\Users\Grandia\Documents\PROJECT\Android Timer\android\app\src\main\res"

SIZES = {
    "mipmap-mdpi":    48,
    "mipmap-hdpi":    72,
    "mipmap-xhdpi":   96,
    "mipmap-xxhdpi":  144,
    "mipmap-xxxhdpi": 192,
}

def make_png(size):
    """Generate a PNG with:
    - Dark navy blue background (#1A237E)
    - White circle border (clock)
    - Blue minute hand, white hour hand
    - White center dot
    """
    w = h = size
    # Background: dark navy #1A237E
    bg = (26, 35, 126)
    white = (255, 255, 255)
    accent = (79, 195, 247)   # #4FC3F7 light blue minute hand

    # Pixel buffer (RGBA)
    pixels = [list(bg + (255,)) for _ in range(w * h)]

    def px(x, y):
        return y * w + x

    def set_pixel(x, y, color, alpha=255):
        if 0 <= x < w and 0 <= y < h:
            pixels[px(x, y)] = list(color) + [alpha]

    def draw_circle_aa(cx, cy, r, color, thickness=1):
        """Draw antialiased circle ring."""
        for x in range(max(0, int(cx-r-2)), min(w, int(cx+r+3))):
            for y in range(max(0, int(cy-r-2)), min(h, int(cy+r+3))):
                dist = math.sqrt((x - cx)**2 + (y - cy)**2)
                # Outer edge
                diff_outer = abs(dist - r)
                if diff_outer <= thickness / 2 + 0.5:
                    alpha = max(0, min(255, int(255 * (1 - max(0, diff_outer - thickness/2)))))
                    # Blend with existing
                    cur = pixels[px(x, y)]
                    for i in range(3):
                        pixels[px(x, y)][i] = int(cur[i] * (1 - alpha/255) + color[i] * (alpha/255))
                    pixels[px(x, y)][3] = 255

    def fill_circle(cx, cy, r, color):
        for x in range(max(0, int(cx-r-1)), min(w, int(cx+r+2))):
            for y in range(max(0, int(cy-r-1)), min(h, int(cy+r+2))):
                dist = math.sqrt((x - cx)**2 + (y - cy)**2)
                if dist <= r:
                    pixels[px(x, y)] = list(color) + [255]
                elif dist <= r + 0.7:
                    a = 1 - (dist - r) / 0.7
                    cur = pixels[px(x, y)]
                    for i in range(3):
                        pixels[px(x, y)][i] = int(cur[i] * (1-a) + color[i] * a)
                    pixels[px(x, y)][3] = 255

    def draw_line(x0, y0, x1, y1, color, thickness=1):
        """Draw thick line using Bresenham + perpendicular fill."""
        dx = x1 - x0
        dy = y1 - y0
        length = math.sqrt(dx*dx + dy*dy) or 1
        # Normal vector
        nx = -dy / length
        ny = dx / length
        half = thickness / 2
        steps = int(length * 2) + 1
        for step in range(steps + 1):
            t = step / max(steps, 1)
            px_x = x0 + dx * t
            px_y = y0 + dy * t
            for s in range(int(-half - 1), int(half + 2)):
                sx = int(round(px_x + nx * s))
                sy = int(round(px_y + ny * s))
                dist_from_center = abs(s)
                if dist_from_center <= half:
                    set_pixel(sx, sy, color)
                elif dist_from_center <= half + 0.7:
                    a = 1 - (dist_from_center - half) / 0.7
                    if 0 <= sx < w and 0 <= sy < h:
                        cur = pixels[px(sx, sy)]
                        for i in range(3):
                            pixels[px(sx, sy)][i] = int(cur[i] * (1-a) + color[i] * a)
                        pixels[px(sx, sy)][3] = 255

    cx = cy = w / 2

    # Draw background circle (rounded icon)
    fill_circle(cx, cy, w * 0.47, bg)

    # Outer ring
    ring_r = w * 0.42
    ring_t = max(2, int(w * 0.04))
    draw_circle_aa(cx, cy, ring_r, white, ring_t)

    # Hour hand: 12 o'clock (pointing up), length ~25% of size
    hour_len = w * 0.26
    hour_thick = max(2, int(w * 0.055))
    draw_line(int(cx), int(cy), int(cx), int(cy - hour_len), white, hour_thick)

    # Minute hand: pointing to ~2:30 (45 degrees from 3 o'clock), length ~35%
    min_len = w * 0.32
    min_angle = math.radians(60)   # 60 deg clockwise from 12
    min_x = cx + math.sin(min_angle) * min_len
    min_y = cy - math.cos(min_angle) * min_len
    min_thick = max(2, int(w * 0.04))
    draw_line(int(cx), int(cy), int(min_x), int(min_y), accent, min_thick)

    # Center dot
    dot_r = max(2, w * 0.045)
    fill_circle(cx, cy, dot_r, white)

    # Tick marks at 12, 3, 6, 9
    tick_len = w * 0.06
    tick_thick = max(1, int(w * 0.03))
    for angle_deg in [0, 90, 180, 270]:
        angle = math.radians(angle_deg)
        outer_x = cx + math.sin(angle) * ring_r
        outer_y = cy - math.cos(angle) * ring_r
        inner_x = cx + math.sin(angle) * (ring_r - tick_len)
        inner_y = cy - math.cos(angle) * (ring_r - tick_len)
        draw_line(int(inner_x), int(inner_y), int(outer_x), int(outer_y), white, tick_thick)

    # Build PNG bytes
    def png_chunk(tag, data):
        c = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', c)

    # IHDR
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)  # 8-bit RGB (drop alpha for compat)

    # Build raw scanlines (RGB, filter byte 0)
    raw = b''
    for y in range(h):
        raw += b'\x00'
        for x in range(w):
            p = pixels[y * w + x]
            raw += bytes([p[0], p[1], p[2]])

    compressed = zlib.compress(raw, 9)

    png = (
        b'\x89PNG\r\n\x1a\n'
        + png_chunk(b'IHDR', ihdr)
        + png_chunk(b'IDAT', compressed)
        + png_chunk(b'IEND', b'')
    )
    return png


for folder, size in SIZES.items():
    folder_path = os.path.join(BASE, folder)
    os.makedirs(folder_path, exist_ok=True)
    png_data = make_png(size)
    for name in ["ic_launcher.png", "ic_launcher_round.png"]:
        path = os.path.join(folder_path, name)
        with open(path, 'wb') as f:
            f.write(png_data)
    print(f"Created {size}x{size} icons in {folder}")

print("Done! All launcher icons generated.")
