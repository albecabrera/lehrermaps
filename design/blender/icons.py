"""
LehrerMaps: 3D-Symbole fuer die App-Bereiche und Ordner.

    blender --background --python icons.py -- [--only NAME] [--render] [--out ORDNER]

Modelle: icon-schule, icon-mathematik, icon-informatik, icon-spanisch,
icon-sport, icon-klasse. Bewusst wenige, kraeftige Formen, damit sie schon bei
44 Pixeln lesbar sind. Benoetigt portal.py und koffer_muellkorb.py im selben
Ordner. Bewegungen: client/src/lib/iconMotion.js.
"""
import importlib
import math
import os
import sys

import bpy
from mathutils import Vector

for folder in [os.path.dirname(os.path.abspath(globals().get('__file__', '')))] + \
        [os.path.dirname(bpy.path.abspath(t.filepath)) for t in bpy.data.texts if t.filepath]:
    if os.path.isfile(os.path.join(folder, 'portal.py')) and folder not in sys.path:
        sys.path.insert(0, folder)
portal = importlib.import_module('portal')
kit, flat = portal.kit, portal.flat
Part, root, circle, rounded_rect, facing_front = kit.Part, kit.root, kit.circle, kit.rounded_rect, kit.facing_front
PI = math.pi

kit.MATERIALS.update({
    'LM_Wand':     ('#F4E6C8', 0.0, 0.60, 0.0),
    'LM_Dach':     ('#D2562F', 0.0, 0.42, 0.0),
    'LM_Tuer':     ('#0F8F8B', 0.0, 0.38, 0.0),
    'LM_Fenster':  ('#4FA9E8', 0.0, 0.18, 0.0),
    'LM_Indigo':   ('#4F46E5', 0.0, 0.28, 0.0),
    'LM_Koenigsblau': ('#2563EB', 0.0, 0.28, 0.0),
    'LM_Anzeige':  ('#CFF3E4', 0.0, 0.30, 0.0),
})


def gable(part, x, y, z, width, depth, height, thickness, color):
    """Satteldach mit Ueberstand, Giebel nach vorn."""
    w, t = width / 2, thickness
    section = [(-w, 0), (0, height), (w, 0), (w, t), (0, height + t * 1.25), (-w, t)]
    part.loft([[(x + px, y + side * depth / 2, z + pz) for px, pz in section] for side in (-1, 1)], color)
    part.loft([[(x + px, y + side * (depth / 2 - 0.05), z + pz) for px, pz in
                ((-w + 0.05, 0), (0, height - 0.02), (w - 0.05, 0))] for side in (-1, 1)], 'LM_Wand')


def build_schule(scene):
    base = root('Schule', scene)
    house = Part('Schule_Haus')
    house.plate(lambda i: rounded_rect(2.3, 1.3, 0.2, i), 0.10, flat(0, 0, 0), 'LM_Rasen', bevel=0.03)
    house.plate(lambda i: rounded_rect(0.60, 0.42, 0.04, i, 3), 0.03, flat(0, -0.42, 0.095), 'LM_Karte')
    for side in (-1, 1):                                     # Fluegel
        house.plate(lambda i: rounded_rect(0.80, 0.72, 0.04, i, 3), 0.62, flat(side * 0.62, 0.12, 0.09), 'LM_Wand')
        house.plate(lambda i: rounded_rect(0.90, 0.84, 0.05, i, 3), 0.13, flat(side * 0.62, 0.12, 0.70),
                    'LM_Dach', bevel=0.03)
        house.plate(lambda i: rounded_rect(0.40, 0.34, 0.05, i, 3), 0.03,
                    facing_front(side * 0.70, -0.235, 0.42), 'LM_Weiss')
        house.plate(lambda i: rounded_rect(0.30, 0.24, 0.03, i, 3), 0.04,
                    facing_front(side * 0.70, -0.235, 0.42), 'LM_Fenster')
    house.plate(lambda i: rounded_rect(0.80, 0.88, 0.03, i, 3), 1.02, flat(0, 0.06, 0.09), 'LM_Wand')
    gable(house, 0, 0.06, 1.08, 1.04, 1.04, 0.42, 0.10, 'LM_Dach')
    house.plate(lambda i: circle(0.20 - i, 32), 0.05, facing_front(0, -0.37, 1.02), 'LM_Weiss')
    house.plate(lambda i: circle(0.155 - i, 32), 0.056, facing_front(0, -0.37, 1.02), 'LM_Navy')
    house.plate(lambda i: rounded_rect(0.50, 0.60, 0.05, i, 3), 0.012, facing_front(0, -0.375, 0.40), 'LM_Schwarz',
                bevel=0.003)
    house.tube([(0, 0.06, 1.55), (0, 0.06, 2.10)], 0.024, 'LM_Weiss', sides=10)
    house = house.build(scene, base)

    nodes = {'root': base, 'house': house}
    for key, side in (('L', -1), ('R', 1)):
        x = side * 0.235
        door = Part(f'Schule_Tuer_{key}', (x, -0.385, 0.38))
        door.plate(lambda i: rounded_rect(0.225, 0.56, 0.02, i, 2), 0.035,
                   facing_front(side * 0.1175, -0.385, 0.39), 'LM_Tuer')
        door.blob((side * 0.045, -0.435, 0.38), 0.024, 'LM_Messing')
        nodes['door' + key] = door.build(scene, base)
    hands = Part('Schule_Zeiger', (0, -0.43, 1.02))
    hands.tube([(0, -0.435, 1.02), (0, -0.435, 1.13)], 0.017, 'LM_Weiss', sides=8)
    hands.tube([(0, -0.435, 1.02), (0.075, -0.435, 1.05)], 0.017, 'LM_Gelb', sides=8)
    nodes['hands'] = hands.build(scene, base)
    flag = Part('Schule_Fahne', (0, 0.06, 1.94))
    cloth = [(0.02 + i / 10 * 0.56, 0.06 + 0.045 * math.sin(i / 10 * PI * 1.7), 1.94) for i in range(11)]
    flag.sweep(cloth, [(-0.15, -0.012), (0.15, -0.012), (0.15, 0.012), (-0.15, 0.012)], 'LM_Akzent', side=(0, 0, 1))
    nodes['flag'] = flag.build(scene, base)
    return nodes


def build_mathematik(scene):
    base = root('Mathematik', scene)
    body = Part('Mathe_Rechner')
    front, z0 = -0.14, 1.0
    body.plate(lambda i: rounded_rect(1.42, 1.92, 0.24, i), 0.30, facing_front(0, 0.16, z0), 'LM_Koenigsblau', bevel=0.06)
    body.plate(lambda i: rounded_rect(1.14, 0.46, 0.09, i, 4), 0.016, facing_front(0, front + 0.004, 1.62), 'LM_Navy',
               bevel=0.004)
    body.plate(lambda i: rounded_rect(1.04, 0.36, 0.06, i, 4), 0.022, facing_front(0, front + 0.004, 1.62), 'LM_Anzeige',
               bevel=0.003)
    body.text('3,14', 0.34, facing_front(0.14, front - 0.022, 1.61), 'LM_Navy', 0.006, 0.010)
    body = body.build(scene, base)
    nodes = {'root': base, 'body': body}
    for row in range(3):
        for col in range(3):
            x, z = -0.40 + col * 0.40, 1.14 - row * 0.37
            key = Part(f'Mathe_Taste_{row * 3 + col + 1}', (x, front, z))
            color = 'LM_Akzent' if (row, col) == (2, 2) else 'LM_Gelb' if col == 2 else 'LM_Weiss'
            key.plate(lambda i: rounded_rect(0.31, 0.28, 0.08, i, 4), 0.10, facing_front(x, front + 0.01, z), color,
                      bevel=0.03)
            nodes[f'key{row}{col}'] = key.build(scene, base)
    x, y, z = 0.80, -0.42, 1.98
    plus = Part('Mathe_Plus', (x, y, z))
    for dx, dz in ((0.27, 0), (0, 0.27)):
        ends = [Vector((x - dx, y, z - dz)), Vector((x + dx, y, z + dz))]
        plus.tube(ends, 0.105, 'LM_Akzent', sides=16)
        for end in ends:
            plus.blob(end, 0.105, 'LM_Akzent', segments=16)
    nodes['plus'] = plus.build(scene, base)
    return nodes


def build_informatik(scene):
    base = root('Info', scene)
    tile = Part('Info_Kachel')
    tile.plate(lambda i: rounded_rect(2.1, 1.9, 0.42, i, 10), 0.26, facing_front(0, 0.20, 1.0), 'LM_Indigo', bevel=0.07)
    for i, color in enumerate(('LM_Rot', 'LM_Gelb', 'LM_Rasen_hell')):
        tile.blob((-0.72 + i * 0.20, -0.05, 1.70), 0.066, color, (1, 0.6, 1), segments=16)
    tile = tile.build(scene, base)
    nodes = {'root': base, 'tile': tile}
    y, z = -0.34, 0.94
    for key, x, path, color in (
            ('L', -0.60, [(0.19, 0.38), (-0.19, 0), (0.19, -0.38)], 'LM_Cyan'),
            ('M', 0.0, [(0.14, 0.48), (-0.14, -0.48)], 'LM_Weiss'),
            ('R', 0.60, [(-0.19, 0.38), (0.19, 0), (-0.19, -0.38)], 'LM_Cyan')):
        glyph = Part(f'Info_Code_{key}', (x, y, z))
        points = [Vector((x + px, y, z + pz)) for px, pz in path]
        for a, b in zip(points, points[1:]):
            glyph.tube([a, b], 0.115, color, sides=16)
        for p in points:
            glyph.blob(p, 0.115, color, segments=16)
        nodes['code' + key] = glyph.build(scene, base)
    return nodes


def build_spanisch(scene):
    base = root('Espanol', scene)
    big = portal.speech_bubble('Espanol_Enje', scene, base, (-0.14, 0, 0.98), (1.72, 1.32), -0.38, 'LM_Rot',
                               'ñ', 'LM_Gelb', 1.45)
    small = portal.speech_bubble('Espanol_Frage', scene, base, (0.74, -0.34, 1.62), (0.80, 0.72), 0.16, 'LM_Gelb',
                                 '¿', 'LM_Rot', 0.74)
    return {'root': base, 'big': big, 'small': small}


def build_sport(scene):
    base = root('Ballsport', scene)
    return {'root': base, 'ball': portal.football('Ballsport_Ball', scene, base, (0, 0, 1.0), 1.0)}


def build_klasse(scene):
    base = root('Klasse', scene)
    cap = Part('Klasse_Hut')
    cap.loft([[(x, y, z) for x, y in circle(r, 48)] for r, z in
              ((0.60, 0.30), (0.66, 0.34), (0.64, 0.86), (0.60, 0.92))], 'LM_Navy')
    cap.tube([(x, y, 0.40) for x, y in circle(0.668, 48)], 0.035, 'LM_Messing', closed=True, sides=10)
    cap.plate(lambda i: [((x - y) * 0.7071, (x + y) * 0.7071) for x, y in rounded_rect(1.75, 1.75, 0.10, i)], 0.10,
              flat(0, 0, 0.90), 'LM_Koenigsblau', bevel=0.03)
    cap.blob((0, 0, 1.01), 0.085, 'LM_Messing', (1, 1, 0.6), segments=20)
    cap = cap.build(scene, base)
    # Kordel haengt ueber die vordere Ecke; Drehpunkt an der Kante.
    edge = Vector((0.62, -0.56, 1.0))
    tassel = Part('Klasse_Quaste', edge)
    tassel.tube([(0, 0, 1.03), (0.34, -0.31, 1.035), edge, edge + Vector((0.03, -0.03, -0.12)),
                 edge + Vector((0.03, -0.03, -0.46))], 0.026, 'LM_Messing', sides=10)
    bottom = edge + Vector((0.03, -0.03, -0.46))
    tassel.blob(bottom, 0.075, 'LM_Messing', segments=16)
    tassel.loft([[bottom + Vector((x, y, z)) for x, y in circle(r, 16)] for r, z in
                 ((0.055, -0.03), (0.075, -0.10), (0.11, -0.36))], 'LM_Gelb')
    return {'root': base, 'cap': cap, 'tassel': tassel.build(scene, base)}


def model(build, target, distance, height=1.9):
    return dict(build=build, pose=lambda nodes, _: None, target=target, distance=distance, height=height, stills={'': 0})


MODELS = {
    'icon-schule': model(build_schule, (0, 0, 0.98), 5.3, 2.3),
    'icon-mathematik': model(build_mathematik, (0.12, 0, 1.12), 5.1),
    'icon-informatik': model(build_informatik, (0, 0, 0.98), 4.9),
    'icon-spanisch': model(build_spanisch, (0.12, 0, 1.02), 5.0),
    'icon-sport': model(build_sport, (0, 0, 1.0), 4.6),
    'icon-klasse': model(build_klasse, (0, 0, 0.68), 5.2, 2.7),
}

if __name__ == '__main__':
    kit.main(MODELS, 'icons')
