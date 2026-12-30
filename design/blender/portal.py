"""
LehrerMaps: 3D-Objekte fuer das Willkommensportal.

    blender --background --python portal.py -- [--only NAME] [--render] [--out ORDNER]

Modelle: informatik, spanisch, sport, logo, thema. Benoetigt die Datei
koffer_muellkorb.py im selben Ordner (gemeinsame Werkzeuge und Optionen).

Die Bewegungen stehen in client/src/lib/portalMotion.js; hier liegt nur die
Ruhestellung. Jedes bewegliche Teil hat seinen Ursprung im Drehpunkt.
"""
import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

for folder in [os.path.dirname(os.path.abspath(globals().get('__file__', '')))] + \
        [os.path.dirname(bpy.path.abspath(t.filepath)) for t in bpy.data.texts if t.filepath]:
    if os.path.isfile(os.path.join(folder, 'koffer_muellkorb.py')) and folder not in sys.path:
        sys.path.insert(0, folder)
kit = importlib.import_module('koffer_muellkorb')
Part, root, place, circle = kit.Part, kit.root, kit.place, kit.circle
rounded_rect, facing_front, PI = kit.rounded_rect, kit.facing_front, math.pi

kit.MATERIALS.update({
    'LM_Alu':        ('#C5D0DB', 0.75, 0.34, 0.0),
    'LM_Schirm':     ('#0E1B33', 0.0, 0.22, 0.0),
    'LM_Taste':      ('#22314A', 0.0, 0.50, 0.0),
    'LM_Cyan':       ('#22C7E6', 0.0, 0.25, 0.0),
    'LM_Blau':       ('#3B82F6', 0.0, 0.25, 0.0),
    'LM_Rot':        ('#DB3F2A', 0.0, 0.28, 0.0),
    'LM_Gelb':       ('#F8B824', 0.0, 0.30, 0.0),
    'LM_Weiss':      ('#F7F8FA', 0.0, 0.40, 0.0),
    'LM_Schwarz':    ('#1B2330', 0.0, 0.35, 0.0),
    'LM_Rasen':      ('#2C9A50', 0.0, 0.85, 0.0),
    'LM_Rasen_hell': ('#3BB062', 0.0, 0.85, 0.0),
    'LM_Navy':       ('#173B66', 0.0, 0.40, 0.0),
    'LM_Mond':       ('#CBD6FF', 0.0, 0.45, 0.0),
    'LM_Mond_dunkel': ('#9FB0EA', 0.0, 0.55, 0.0),
})


def flat(x, y, z):
    return Matrix.Translation((x, y, z))


# -------------------------------------------------------------- Informatik

LAPTOP_OPEN = -1.92


def build_informatik(scene):
    base_root = root('Informatik', scene)
    base = Part('Informatik_Laptop')
    base.plate(lambda i: rounded_rect(2.0, 1.32, 0.13, i), 0.09, flat(0, 0, 0), 'LM_Alu', bevel=0.022)
    base.plate(lambda i: rounded_rect(1.78, 0.66, 0.05, i, 3), 0.006, flat(0, 0.20, 0.088), 'LM_Schirm', bevel=0.002)
    accents = {(0, 0): 'LM_Rot', (3, 11): 'LM_Cyan', (2, 11): 'LM_Blau'}
    for row in range(4):
        for col in range(12):
            if row == 0 and 3 < col < 9:
                continue
            base.plate(lambda i: rounded_rect(0.122, 0.128, 0.022, i, 2), 0.026,
                       flat(-0.803 + col * 0.146, -0.035 + row * 0.155, 0.092),
                       accents.get((row, col), 'LM_Taste'), bevel=0.008)
    base.plate(lambda i: rounded_rect(0.70, 0.128, 0.022, i, 2), 0.026, flat(0.073, -0.035, 0.092),
               'LM_Taste', bevel=0.008)
    base.plate(lambda i: rounded_rect(0.56, 0.30, 0.04, i, 4), 0.004, flat(0, -0.40, 0.088), 'LM_Taste', bevel=0.001)
    base = base.build(scene, base_root)

    # Deckel liegt geschlossen auf; die Innenseite traegt den Bildschirm.
    hinge = (0, 0.62, 0.105)
    lid = Part('Informatik_Deckel', hinge)
    down = Matrix.Translation((0, 0, 0.165)) @ Matrix.Rotation(PI, 4, 'X')     # +Z zeigt nach unten
    lid.plate(lambda i: rounded_rect(2.0, 1.32, 0.13, i), 0.055, down, 'LM_Alu', bevel=0.016)
    lid.plate(lambda i: rounded_rect(1.86, 1.16, 0.07, i, 4), 0.058, down, 'LM_Schirm', bevel=0.002)
    # Codezeilen: nach dem Aufklappen ist lokale +Y-Richtung oben.
    lines = [(0, ((0.30, 'LM_Blau'), (0.42, 'LM_Weiss'))), (1, ((0.24, 'LM_Cyan'), (0.52, 'LM_Gelb'))),
             (2, ((0.44, 'LM_Weiss'), (0.20, 'LM_Rot'))), (2, ((0.62, 'LM_Cyan'),)),
             (1, ((0.34, 'LM_Blau'), (0.28, 'LM_Weiss'))), (0, ((0.22, 'LM_Gelb'),))]
    for row, (indent, words) in enumerate(lines):
        x = -0.78 + indent * 0.13
        for width, color in words:
            lid.plate(lambda i: rounded_rect(width, 0.07, 0.034, i, 3), 0.066,
                      down @ flat(x + width / 2, 0.40 - row * 0.155, 0), color, bevel=0.002)
            x += width + 0.07
    lid.tube([(-0.6, 0.63, 0.10), (0.6, 0.63, 0.10)], 0.035, 'LM_Taste', sides=12)
    lid = lid.build(scene, base_root)

    nodes = {'root': base_root, 'base': base, 'lid': lid}
    y, z = -0.62, 0.72
    for key, x, path, color in (
            ('L', -0.50, [(0.17, 0.30), (-0.17, 0), (0.17, -0.30)], 'LM_Cyan'),
            ('M', 0.0, [(0.12, 0.38), (-0.12, -0.38)], 'LM_Weiss'),
            ('R', 0.50, [(-0.17, 0.30), (0.17, 0), (-0.17, -0.30)], 'LM_Blau')):
        glyph = Part(f'Informatik_Code_{key}', (x, y, z))
        points = [Vector((x + px, y, z + pz)) for px, pz in path]
        for a, b in zip(points, points[1:]):
            glyph.tube([a, b], 0.085, color, sides=16)
        for p in points:
            glyph.blob(p, 0.085, color, segments=16)
        nodes['code' + key] = glyph.build(scene, base_root)
    return nodes


def rest_informatik(nodes, _):
    nodes['lid'].rotation_euler.x = LAPTOP_OPEN


# ---------------------------------------------------------------- Spanisch

def page_height(x):
    """Woelbung der Buchseiten: steil am Falz, flach am Rand."""
    x = abs(x)
    return 0.075 + 0.155 * math.sin(min(x / 0.30, 1) * PI / 2) * (1 - 0.55 * max(x - 0.30, 0) / 0.62)


def open_book(part, width, depth, cover, edge='LM_Karte'):
    part.plate(lambda i: rounded_rect(width * 2 + 0.12, depth + 0.12, 0.05, i, 4), 0.05, flat(0, 0, 0),
               cover, bevel=0.012)
    xs = [i / 14 * width for i in range(15)]
    for side in (-1, 1):
        outline = [(side * x, page_height(x / width * 0.92)) for x in xs] + [(side * width, 0.045), (0, 0.045)]
        part.loft([[(x, y, z) for x, z in outline] for y in (-depth / 2, depth / 2)], edge)


def speech_bubble(name, scene, parent, center, size, tail, color, text, text_color, text_size, turn=0.0):
    x, y, z = center
    w, h = size
    part = Part(name, (x + tail * 0.8, y, z - h / 2 - 0.12))
    front = facing_front(x, y + 0.09, z, turn)

    def outline(inset):
        points = rounded_rect(w, h, h * 0.42, inset, 8)
        # Unterkante: Spitze zwischen den beiden unteren Ecken einsetzen.
        k = 27
        grow = max(1 - inset / 0.05, 0.25)
        return points[:k] + [(tail - 0.11 + inset, -h / 2 + inset), (tail * 1.35, -h / 2 - 0.20 * grow),
                             (tail + 0.11 - inset, -h / 2 + inset)] + points[k:]
    layers = ((0.05, 0), (0.015, 0.02), (0, 0.055), (0, 0.125), (0.015, 0.16), (0.05, 0.18))
    part.loft([[front @ Vector((px, py, pz)) for px, py in outline(i)] for i, pz in layers], color)
    part.text(text, text_size, front @ flat(0, -0.01, 0.185), text_color, 0.012, 0.008)
    return part.build(scene, parent)


def build_spanisch(scene):
    base_root = root('Spanisch', scene)
    width, depth = 0.98, 1.24
    book = Part('Spanisch_Buch')
    open_book(book, width, depth, 'LM_Rot')
    for side in (-1, 1):                                    # Textzeilen folgen der Woelbung
        for row in range(6):
            end = 0.62 if row == 5 else 0.86
            path = [(side * x, 0.42 - row * 0.155, page_height(x / width * 0.92) + 0.003)
                    for x in [0.16 + i / 8 * (end - 0.16) for i in range(9)]]
            if side < 0:
                path.reverse()
            color = 'LM_Akzent' if row == 0 else 'LM_Taste'
            book.sweep(path, [(-0.018, -0.003), (0.018, -0.003), (0.018, 0.003), (-0.018, 0.003)],
                       color, side=(0, 1, 0))
    book.plate(lambda i: rounded_rect(0.075, 0.30, 0.01, i, 2), 0.012, flat(0.02, -depth / 2 - 0.10, 0.03),
               'LM_Gelb', bevel=0.003)
    book = book.build(scene, base_root)

    page = Part('Spanisch_Seite', (0, 0, 0.09))
    page.sweep([(i / 10 * 0.95, 0, 0.09 + 0.05 * math.sin(i / 10 * PI)) for i in range(11)],
               [(-0.60, -0.003), (0.60, -0.003), (0.60, 0.003), (-0.60, 0.003)], 'LM_Weiss', side=(0, 1, 0))
    page = page.build(scene, base_root)
    hola = speech_bubble('Spanisch_Hola', scene, base_root, (-0.22, -0.30, 1.12), (1.36, 0.62), -0.24,
                         'LM_Rot', '¡Hola!', 'LM_Weiss', 0.42)
    frage = speech_bubble('Spanisch_Frage', scene, base_root, (0.70, -0.02, 1.56), (0.74, 0.54), 0.10,
                          'LM_Gelb', '¿?', 'LM_Navy', 0.40)
    return {'root': base_root, 'book': book, 'page': page, 'hola': hola, 'frage': frage}


def rest_spanisch(nodes, _):
    nodes['page'].rotation_euler.y = -0.30


# ------------------------------------------------------------------- Sport

def football(name, scene, parent, center, radius):
    """Abgestumpftes Ikosaeder: 12 schwarze Fuenfecke, 20 weisse Sechsecke."""
    phi = (1 + math.sqrt(5)) / 2
    ico = [Vector(v).normalized() for a in (-1, 1) for b in (-phi, phi)
           for v in ((0, a, b), (a, b, 0), (b, 0, a))]
    edge = min((ico[0] - v).length for v in ico[1:])
    near = {i: [j for j in range(12) if j != i and (ico[i] - ico[j]).length < edge * 1.1] for i in range(12)}
    cut = {(i, j): ico[i].lerp(ico[j], 1 / 3) for i in near for j in near[i]}
    faces = [([cut[i, j] for j in near[i]], 'LM_Schwarz') for i in near]
    for i in near:
        for j in near[i]:
            for k in near[j]:
                if i < j < k and k in near[i]:
                    faces.append(([cut[a, b] for a in (i, j, k) for b in (i, j, k) if a != b], 'LM_Weiss'))
    part, origin = Part(name, center), Vector(center)
    for corners, color in faces:
        middle = sum(corners, Vector()) / len(corners)
        normal = middle.normalized()
        u = (corners[0] - middle).normalized()
        v = normal.cross(u)
        corners.sort(key=lambda p: math.atan2((p - middle).dot(v), (p - middle).dot(u)))
        border = [a.lerp(b, s / 4) for a, b in zip(corners, corners[1:] + corners[:1]) for s in range(4)]
        rings = [[origin + middle.lerp(p, f).normalized() * radius * r for p in border]
                 for f, r in ((1.0, 0.955), (0.95, 0.992), (0.86, 1.0), (0.5, 1.0), (0.2, 1.0))]
        part.loft(rings, color)
    return part.build(scene, parent, sharp=60)


def build_sport(scene):
    base_root = root('Sport', scene)
    field = Part('Sport_Feld')
    w, d = 2.1, 1.44
    field.plate(lambda i: rounded_rect(w, d, 0.16, i), 0.11, flat(0, 0, 0), 'LM_Navy', bevel=0.02)
    field.plate(lambda i: rounded_rect(w - 0.08, d - 0.08, 0.13, i), 0.05, flat(0, 0, 0.09), 'LM_Rasen', bevel=0.012)
    for k in (-2, 0, 2):
        field.plate(lambda i: rounded_rect(0.28, d - 0.10, 0.01, i, 2), 0.003, flat(k * 0.29, 0, 0.139),
                    'LM_Rasen_hell', bevel=0.001)

    def line(points, closed=False):
        field.sweep([(x, y, 0.1435) for x, y in points], [(-0.013, -0.003), (0.013, -0.003), (0.013, 0.003),
                    (-0.013, 0.003)], 'LM_Weiss', closed=closed)
    line(rounded_rect(w - 0.24, d - 0.24, 0.03), True)
    line([(-0.62, 0.60), (-0.62, 0.14), (0.62, 0.14), (0.62, 0.60)][1:3])
    for x in (-0.62, 0.62):
        line([(x, 0.60), (x, 0.14)])
    line([(0.30 * math.cos(a), 0.14 - 0.24 * math.sin(a)) for a in (i / 16 * PI for i in range(17))])
    field = field.build(scene, base_root)

    goal = Part('Sport_Tor', (0, 0.52, 0.14))
    gw, gh, gy, back = 0.60, 0.74, 0.46, 0.70
    top = 0.14 + gh
    goal.tube([(-gw, gy, 0.14), (-gw, gy, top), (gw, gy, top), (gw, gy, 0.14)][0:2], 0.034, 'LM_Weiss', sides=12)
    goal.tube([(gw, gy, 0.14), (gw, gy, top)], 0.034, 'LM_Weiss', sides=12)
    goal.tube([(-gw, gy, top), (gw, gy, top)], 0.034, 'LM_Weiss', sides=12)
    for x in (-gw, gw):
        goal.blob((x, gy, top), 0.034, 'LM_Weiss', segments=12)
    slope = lambda t: (gy + 0.05 + (back - gy) * t, top - (gh - 0.02) * t)
    for i in range(13):                                     # Netz
        x = -gw + i * gw / 6
        y, z = slope(1)
        goal.tube([(x, gy, top), (x, *slope(0.05)), (x, y, z)], 0.006, 'LM_Weiss', sides=4)
    for i in range(1, 8):
        y, z = slope(i / 7)
        goal.tube([(-gw, gy, z), (-gw, y, z), (gw, y, z), (gw, gy, z)][1:3], 0.006, 'LM_Weiss', sides=4)
        for x in (-gw, gw):
            goal.tube([(x, gy, z), (x, y, z)], 0.006, 'LM_Weiss', sides=4)
    goal = goal.build(scene, base_root)

    cx, cy = -0.74, -0.38
    cone = Part('Sport_Huetchen', (cx, cy, 0.145))
    cone.plate(lambda i: rounded_rect(0.36, 0.36, 0.05, i, 4), 0.03, flat(cx, cy, 0.143), 'LM_Akzent', bevel=0.008)
    profile = [(0.140, 0.17), (0.108, 0.29), (0.078, 0.40), (0.046, 0.52), (0.036, 0.545), (0.02, 0.55)]
    cone.loft([[(cx + x, cy + y, z) for x, y in circle(r, 28)] for r, z in profile],
              ['LM_Akzent', 'LM_Weiss', 'LM_Akzent', 'LM_Akzent', 'LM_Akzent'])
    cone = cone.build(scene, base_root)
    ball = football('Sport_Ball', scene, base_root, (0.22, -0.34, 0.145 + 0.34), 0.34)
    return {'root': base_root, 'field': field, 'goal': goal, 'cone': cone, 'ball': ball}


def rest_sport(nodes, _):
    nodes['ball'].rotation_euler = (0.35, 0.2, 0.3)


# -------------------------------------------------------------------- Logo

def build_logo(scene):
    base_root = root('Logo', scene)
    book = Part('Logo_Buch')
    open_book(book, 1.0, 1.0, 'LM_Navy', 'LM_Weiss')
    book = book.build(scene, base_root)
    nodes = {'root': base_root, 'book': book}

    # Gefaltete Karte: drei Felder im Zickzack, das mittlere tritt zurueck.
    z0, h, t = 0.20, 1.12, 0.035
    folds = [(-0.90, -0.10), (-0.30, 0.12), (0.30, -0.10), (0.90, 0.12)]
    map_part = Part('Logo_Karte', (0, 0.05, z0))
    for (x1, y1), (x2, y2), color in zip(folds, folds[1:], ('LM_Futter', 'LM_Navy', 'LM_Futter')):
        slab = [(x1, y1 - t), (x2, y2 - t), (x2, y2 + t), (x1, y1 + t)]
        lift = [0.10 if abs(x) > 0.5 else 0 for x, _ in slab]
        map_part.loft([[(x, y, z0 + k) for (x, y), k in zip(slab, lift)],
                       [(x, y, z0 + h - k * 0.4) for (x, y), k in zip(slab, lift)]], color)

    def surface(x):
        for (x1, y1), (x2, y2) in zip(folds, folds[1:]):
            if x <= x2:
                return y1 + (y2 - y1) * (x - x1) / (x2 - x1) - t - 0.012
    for i in range(9):                                      # gestrichelte Route
        a, b = -0.74 + i * 0.135, -0.74 + i * 0.135 + 0.08
        map_part.tube([(x, surface(x), z0 + 0.50 + 0.17 * math.sin((x + 0.7) * 4.2)) for x in (a, b)],
                      0.028, 'LM_Weiss', sides=8)
    nodes['map'] = map_part.build(scene, base_root)

    x, y, z = 0.56, -0.12, 0.78
    pin = Part('Logo_Nadel', (x, y, z))
    profile = [(0.004, 0), (0.05, 0.10), (0.13, 0.25), (0.215, 0.40), (0.25, 0.52), (0.235, 0.63), (0.18, 0.72),
               (0.10, 0.765), (0.02, 0.78)]
    pin.loft([[(x + px, y + py, z + k) for px, py in circle(r, 28)] for r, k in profile], 'LM_Akzent')
    pin.plate(lambda i: circle(0.115 - i, 24), 0.05, facing_front(x, y - 0.215, z + 0.51), 'LM_Weiss')
    nodes['pin'] = pin.build(scene, base_root, sharp=50)
    return nodes


# --------------------------------------------------------- Sonne und Mond

def build_thema(scene):
    base_root = root('Thema', scene)
    center = Vector((0, 0, 1))
    sun = Part('Thema_Sonne', center)
    sun.blob(center, 0.50, 'LM_Gelb', segments=36)
    for i in range(8):
        a = i * PI / 4
        axis = Vector((math.cos(a), 0, math.sin(a)))
        start, end = center + axis * 0.68, center + axis * 0.92
        sun.tube([start, end], 0.085, 'LM_Akzent', sides=14)
        sun.blob(start, 0.085, 'LM_Akzent', segments=14)
        sun.blob(end, 0.085, 'LM_Akzent', segments=14)
    sun = sun.build(scene, base_root)

    moon = Part('Thema_Mond', center)
    front = facing_front(0, 0.16, 1, 0.45)

    def crescent(inset):
        r, ri, shift = 0.82 - inset, 0.66 + inset, 0.42
        # Schnittwinkel des aeusseren und inneren Kreises
        cx = (r * r - ri * ri + shift * shift) / (2 * shift)
        a = math.acos(cx / r)
        b = math.acos((cx - shift) / ri)
        n = 30
        outer = [(r * math.cos(t), r * math.sin(t)) for t in (a + (2 * PI - 2 * a) * i / n for i in range(n + 1))]
        inner = [(shift + ri * math.cos(t), ri * math.sin(t))
                 for t in (2 * PI - b - (2 * PI - 2 * b) * i / n for i in range(1, n))]
        return outer + inner
    layers = ((0.10, 0), (0.035, 0.035), (0, 0.11), (0, 0.21), (0.035, 0.285), (0.10, 0.32))
    moon.loft([[front @ Vector((x + 0.12, y, z)) for x, y in crescent(i)] for i, z in layers], 'LM_Mond')
    for x, y, r in ((-0.48, 0.10, 0.075), (-0.34, -0.36, 0.055), (-0.30, 0.42, 0.045)):
        moon.plate(lambda i: circle(r - i, 18), 0.012, front @ flat(x, y, 0.318), 'LM_Mond_dunkel', bevel=0.004)
    moon = moon.build(scene, base_root, sharp=50)
    return {'root': base_root, 'sun': sun, 'moon': moon}


def rest_thema(nodes, dark):
    nodes['sun'].scale = [max(1 - dark, 0.001)] * 3
    nodes['moon'].scale = [max(dark, 0.001)] * 3


MODELS = {
    'informatik': dict(build=build_informatik, pose=rest_informatik, target=(0, 0.05, 0.62),
                       distance=5.2, height=2.5, stills={'': 0}),
    'spanisch': dict(build=build_spanisch, pose=rest_spanisch, target=(0, 0, 0.86),
                     distance=5.2, height=2.5, stills={'': 0}),
    'sport': dict(build=build_sport, pose=rest_sport, target=(0, 0.05, 0.42),
                  distance=5.2, height=2.5, stills={'': 0}),
    'logo': dict(build=build_logo, pose=lambda nodes, _: None, target=(0, 0, 0.78),
                 distance=5.0, height=2.0, stills={'': 0}),
    'thema': dict(build=build_thema, pose=rest_thema, target=(0, 0, 1.0),
                  distance=4.6, height=1.6, stills={'sonne': 0, 'mond': 1}),
}

if __name__ == '__main__':
    kit.main(MODELS, 'portal')
