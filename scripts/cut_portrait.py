"""Takes the flat green out from behind a painted portrait, so it can stand on any colour."""
import numpy as np
from PIL import Image

# The biggest a portrait is ever shown.
SIZE = (480, 640)


def reach(start, open_):
    """Everything in `open_` that joins up with `start`."""
    got = start & open_
    while True:
        before = got.sum()
        for axis in (0, 1):
            for back in (False, True):
                g, o = (np.moveaxis(np.flip(m, axis) if back else m, axis, 0) for m in (got, open_))
                at = np.arange(g.shape[0])[:, None]
                last_got = np.maximum.accumulate(np.where(g, at, -1), 0)
                last_wall = np.maximum.accumulate(np.where(~o, at, -1), 0)
                g = np.moveaxis(o & (last_got > last_wall), 0, axis)
                got = np.flip(g, axis) if back else g
        if got.sum() == before:
            return got


def wider(m):
    out = m.copy()
    out[1:] |= m[:-1]
    out[:-1] |= m[1:]
    out[:, 1:] |= m[:, :-1]
    out[:, :-1] |= m[:, 1:]
    return out


def cut(img):
    """See-through behind the person. A picture that already is stays as it was."""
    if img.mode == 'RGBA' and np.asarray(img)[:20, :, 3].min() < 200:
        return img
    px = np.asarray(img.convert('RGB')).astype(np.float32)
    h, w, _ = px.shape
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    # Only the green parts of the edge count: wide wings can cover most of it.
    edge = np.concatenate([px[0], px[:int(h * 0.6), 0], px[:int(h * 0.6), -1]])
    green = edge[edge[:, 1] > np.maximum(edge[:, 0], edge[:, 2]) * 2]
    if len(green) < 50:
        return img.convert('RGBA')
    back = np.median(green, 0)
    far = np.sqrt(((px - back) ** 2).sum(2))
    border = np.zeros((h, w), bool)
    border[[0, -1]] = True
    border[:, [0, -1]] = True
    # From the border inwards, and gaps it can't reach, such as between an arm and the body.
    gone = reach(border | (far < 9), far < 34)
    # The last pixels before the edge are a mix, so take the green's share back out. Green clothes further in stay.
    band = gone
    for _ in range(max(2, round(w / 250))):
        band = wider(band)
    band = band & ~gone
    share = np.where(band, np.clip((g - np.maximum(r, b)) / (back[1] - max(back[0], back[2])), 0, 1), 0)
    solid = np.where(gone, 0, 1 - share)
    rgb = np.where(band[..., None], (px - back * share[..., None]) / np.maximum(solid, 0.05)[..., None], px)
    out = np.dstack([np.clip(rgb, 0, 255), solid * 255]).round().astype(np.uint8)
    out[gone] = 0
    return Image.fromarray(out, 'RGBA')


def finished(path):
    """The portrait as the game uses it."""
    img = cut(Image.open(path)).convert('RGBA')
    # Pillow weighs colours by how solid they are, so see-through pixels never tint the edge.
    return img.resize(SIZE, Image.LANCZOS)
