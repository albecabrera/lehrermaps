"""
LehrerMaps: 3D-Modelle fuer das Reflexionsboard (Koffer und Muellkorb).

Terminal:
    blender --background --python koffer_muellkorb.py -- [Optionen]

    --out ORDNER     Zielordner (Standard: "out" neben diesem Skript)
    --only NAME      nur "koffer" oder "muellkorb"
    --render         zusaetzlich Standbilder (WebP, transparent) rendern
    --size PIXEL     Kantenlaenge der Standbilder (Standard 800)
    --samples N      Cycles-Samples (Standard 64)

Oder in Blender: Arbeitsbereich "Scripting", Datei oeffnen, "Run Script".
Das Skript legt eigene Szenen an und laesst vorhandene Szenen unberuehrt.

Ergebnis: koffer.glb, muellkorb.glb und lehrermaps-reflexion.blend.

Jedes bewegliche Teil ist ein eigener Knoten, dessen Ursprung im Drehpunkt
liegt. In three.js genuegt daher node.rotation.x (Bogenmass):

    Koffer_Deckel               0 ... -1.83   auf
    Koffer_Schnalle_L / _R      0 ...  2.00   auf
    Koffer_Anhaenger            rotation.z    pendeln
    Muellkorb_Deckel            0 ... -1.75   auf
    Muellkorb_Pedal             0 ...  0.22   getreten
    Muellkorb_Papier            position / rotation / scale (startet mit scale 0.001, also unsichtbar)

Dieselben Bewegungen liegen als Clips "Koffer_Oeffnen" und "Muellkorb_Einwurf"
in den GLB-Dateien (dafuer braucht three.js den AnimationMixer).

Benoetigt Blender 4.2 oder neuer.
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

FPS = 30
PI = math.pi

# Name: (Farbe, metallisch, Rauheit, Ledernarbung)
MATERIALS = {
    'LM_Leder':        ('#B5652F', 0.0, 0.46, 0.55),
    'LM_Leder_dunkel': ('#5B321B', 0.0, 0.50, 0.55),
    'LM_Futter':       ('#0F9E9A', 0.0, 0.85, 0.0),
    'LM_Messing':      ('#E3B04B', 1.0, 0.24, 0.0),
    'LM_Naht':         ('#F6DDA8', 0.0, 0.70, 0.0),
    'LM_Karte':        ('#FFF4C8', 0.0, 0.65, 0.0),
    'LM_Emaille':      ('#5F7F95', 0.1, 0.30, 0.0),
    'LM_Innen':        ('#26353F', 0.0, 0.75, 0.0),
    'LM_Gummi':        ('#232D31', 0.0, 0.70, 0.0),
    'LM_Akzent':       ('#E87824', 0.0, 0.35, 0.0),
    'LM_Papier':       ('#F7F8FA', 0.0, 0.80, 0.0),
}


# ---------------------------------------------------------------- Material

def linear(hex_color):
    values = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values] + [1.0]


def leather_normal_map(size=512, cells=1100):
    """Kachelbare Ledernarbung als Normal-Map, ohne externe Bilddatei."""
    name = 'LM_Leder_Normal'
    if name in bpy.data.images:
        return bpy.data.images[name]
    points = np.random.default_rng(7).random((cells, 2), dtype=np.float32)
    axis = (np.arange(size, dtype=np.float32) + 0.5) / size
    height = np.empty((size, size), dtype=np.float32)
    dx = np.abs(axis[:, None] - points[None, :, 0])
    dx = np.minimum(dx, 1 - dx) ** 2
    for row, y in enumerate(axis):
        dy = np.abs(y - points[:, 1])
        dist = np.sqrt(dx + np.minimum(dy, 1 - dy) ** 2)
        near = np.partition(dist, 1, axis=1)[:, :2]
        height[row] = near[:, 1] - near[:, 0]          # 0 in den Falten
    height = np.minimum(height * math.sqrt(cells), 0.55)
    for _ in range(3):
        height = (height * 2 + sum(np.roll(height, s, a) for s in (1, -1) for a in (0, 1))) / 6
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 4
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 4
    normal = np.stack([-gx, -gy, np.ones_like(gx)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[..., :3] = normal * 0.5 + 0.5
    image = bpy.data.images.new(name, size, size, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(rgba.ravel())
    image.update()
    image.pack()
    return image


def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    color, metallic, roughness, grain = MATERIALS[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = linear(color)
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    mat.diffuse_color = linear(color)
    if grain:
        texture = tree.nodes.new('ShaderNodeTexImage')
        texture.image = leather_normal_map()
        texture.location = (-700, -200)
        bump = tree.nodes.new('ShaderNodeNormalMap')
        bump.inputs['Strength'].default_value = grain
        bump.location = (-350, -200)
        tree.links.new(texture.outputs['Color'], bump.inputs['Color'])
        tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return mat


# --------------------------------------------------------------- Geometrie

def rounded_rect(width, depth, radius, inset=0.0, steps=7):
    """Abgerundetes Rechteck um den Ursprung als Liste von (x, y)."""
    hw, hd, r = width / 2 - inset, depth / 2 - inset, max(radius - inset, 0.004)
    points = []
    for corner, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(steps + 1):
            a = (corner + i / steps) * PI / 2
            points.append((sx * (hw - r) + r * math.cos(a), sy * (hd - r) + r * math.sin(a)))
    return points


def circle(radius, count):
    return [(radius * math.cos(2 * PI * i / count), radius * math.sin(2 * PI * i / count))
            for i in range(count)]


class Part:
    """Sammelt Geometrie in Weltkoordinaten; der Ursprung wird der Drehpunkt."""

    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot = name, Vector(pivot)
        self.bm, self.mats = bmesh.new(), []

    def slot(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def _finish_faces(self, faces, mat):
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        if isinstance(mat, str):
            for face in faces:
                face.material_index = self.slot(mat)

    def loft(self, rings, mat, caps=True, closed=False):
        """Verbindet gleich lange Ringe. mat: Name oder Liste je Abschnitt."""
        rows = [[self.bm.verts.new(p) for p in ring] for ring in rings]
        count, faces = len(rows[0]), []
        for i in range(len(rows) if closed else len(rows) - 1):
            a, b = rows[i], rows[(i + 1) % len(rows)]
            index = self.slot(mat if isinstance(mat, str) else mat[i])
            for j in range(count):
                k = (j + 1) % count
                face = self.bm.faces.new((a[j], a[k], b[k], b[j]))
                face.material_index = index
                faces.append(face)
        if caps and not closed:
            for row, name in ((rows[0], mat if isinstance(mat, str) else mat[0]),
                              (rows[-1], mat if isinstance(mat, str) else mat[-1])):
                face = self.bm.faces.new(row)
                face.material_index = self.slot(name)
                faces.append(face)
        self._finish_faces(faces, None)

    def sweep(self, path, section, mat, closed=False, side=None, scale=None):
        """Zieht einen Querschnitt (u, v) an einem Pfad entlang."""
        path = [Vector(p) for p in path]
        n, rings, up = len(path), [], None
        for i, p in enumerate(path):
            before = path[(i - 1) % n] if closed or i else p
            after = path[(i + 1) % n] if closed or i < n - 1 else p
            tangent = (after - before).normalized()
            if side:
                u = Vector(side)
            else:
                if up is None:
                    up = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((1, 0, 0))
                u = tangent.cross(up).normalized()
                up = u.cross(tangent).normalized()
            v = tangent.cross(u).normalized()
            s = scale[i] if scale else 1
            rings.append([p + u * a * s + v * b * s for a, b in section])
        self.loft(rings, mat, closed=closed)

    def tube(self, path, radius, mat, closed=False, sides=10, scale=None):
        self.sweep(path, circle(radius, sides), mat, closed, scale=scale)

    def strap(self, path, width, thickness, mat):
        section = rounded_rect(width, thickness, thickness * 0.45, steps=2)
        self.sweep(path, section, mat, side=(1, 0, 0))

    def plate(self, outline, thickness, matrix, mat, bevel=0.008):
        """Flache Platte in der lokalen XY-Ebene, Vorderseite +Z.

        outline(inset) liefert die Kontur."""
        layers = ((0, 0), (0, thickness - bevel), (bevel * 0.3, thickness - bevel * 0.3),
                  (bevel, thickness))
        self.loft([[matrix @ Vector((x, y, z)) for x, y in outline(i)] for i, z in layers], mat)

    def blob(self, center, radius, mat, flatten=(1, 1, 1), segments=12):
        before = set(self.bm.faces)
        matrix = Matrix.Translation(center) @ Matrix.Diagonal((*flatten, 1))
        bmesh.ops.create_uvsphere(self.bm, u_segments=segments, v_segments=max(6, segments // 2),
                                  radius=radius, matrix=matrix)
        self._finish_faces([f for f in self.bm.faces if f not in before], mat)

    def stitches(self, path, mat='LM_Naht', length=0.026, gap=0.02, radius=0.0045):
        """Kurze Stiche entlang eines Pfades."""
        path = [Vector(p) for p in path]
        travelled, target = 0.0, gap
        for a, b in zip(path, path[1:]):
            size = (b - a).length
            while size and target + length <= travelled + size:
                start = a.lerp(b, (target - travelled) / size)
                end = a.lerp(b, (target + length - travelled) / size)
                self.tube([start, end], radius, mat, sides=5)
                target += length + gap
            travelled += size
            target = max(target, travelled)

    def text(self, body, size, matrix, mat, depth=0.006, weight=0.0):
        curve = bpy.data.curves.new('LM_tmp', 'FONT')
        curve.body, curve.size, curve.extrude = body, size, depth
        curve.offset = weight
        curve.align_x, curve.align_y, curve.resolution_u = 'CENTER', 'CENTER', 3
        obj = bpy.data.objects.new('LM_tmp', curve)
        mesh = obj.to_mesh()
        mesh.transform(matrix)
        before = set(self.bm.faces)
        self.bm.from_mesh(mesh)
        faces = [f for f in self.bm.faces if f not in before]
        for face in faces:
            face.material_index = self.slot(mat)
        obj.to_mesh_clear()
        bpy.data.objects.remove(obj)
        bpy.data.curves.remove(curve)

    def build(self, scene, parent=None, sharp=35):
        bm = self.bm
        bm.normal_update()
        for edge in bm.edges:
            edge.smooth = len(edge.link_faces) == 2 and edge.calc_face_angle(PI) < math.radians(sharp)
        if any(MATERIALS[m][3] for m in self.mats):    # UV nur fuer genarbtes Leder
            uv = bm.loops.layers.uv.new('UVMap')
            for face in bm.faces:
                axis = max(range(3), key=lambda i: abs(face.normal[i]))
                u, v = ((1, 2), (0, 2), (0, 1))[axis]
                for loop in face.loops:
                    loop[uv].uv = (loop.vert.co[u] * 1.25, loop.vert.co[v] * 1.25)
        for face in bm.faces:
            face.smooth = True
        bmesh.ops.translate(bm, verts=bm.verts, vec=-self.pivot)
        mesh = bpy.data.meshes.new(self.name)
        bm.to_mesh(mesh)
        bm.free()
        for name in self.mats:
            mesh.materials.append(material(name))
        obj = bpy.data.objects.new(self.name, mesh)
        scene.collection.objects.link(obj)
        weighted = obj.modifiers.new('Normalen', 'WEIGHTED_NORMAL')
        weighted.keep_sharp = True
        return place(obj, self.pivot, parent)


def place(obj, position, parent=None):
    """Weltposition setzen; Knotennamen muessen fuer three.js exakt stimmen."""
    obj.location = Vector(position)
    if parent:
        obj.parent = parent
        obj.location -= parent.location
    return obj


def root(name, scene):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.2
    scene.collection.objects.link(empty)
    return empty


def facing_front(x, y, z, tilt=0.0):
    """Lokale +Z-Achse zeigt nach vorn (-Y), lokale +Y-Achse nach oben."""
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(PI / 2, 4, 'X') @ Matrix.Rotation(tilt, 4, 'Z')


# ------------------------------------------------------------------ Koffer

K_W, K_D, K_R = 2.2, 1.45, 0.24          # Breite, Tiefe, Eckenradius
K_BASE, K_LID = 0.56, 0.30               # Hoehe Unterteil und Deckel
K_ROUND, K_WALL = 0.10, 0.045
K_STRAP = 0.62                           # Abstand der Riemen von der Mitte


def shell_profile(height, offset=0.0, steps=6):
    """Aussenkontur (Einzug, z) vom Boden bis zur Naht."""
    curve = []
    for i in range(steps + 1):
        a = i / steps * PI / 2
        curve.append((K_ROUND - (K_ROUND + offset) * math.sin(a),
                      K_ROUND - (K_ROUND + offset) * math.cos(a)))
    return curve + [(-offset, height)]


def suitcase_half(part, height, to_world):
    """Halbschale mit Futter, Keder, Eckleder und Nieten."""
    def ring(inset, z):
        return [(x, y, to_world(z)) for x, y in rounded_rect(K_W, K_D, K_R, inset)]

    outer = [ring(i, z) for i, z in shell_profile(height)]
    inner = [ring(K_WALL, height), ring(K_WALL, 0.10), ring(K_WALL + 0.012, 0.07),
             ring(K_WALL + 0.045, K_WALL)]
    mats = ['LM_Leder'] * (len(outer) - 1) + ['LM_Leder_dunkel'] + ['LM_Futter'] * 3
    part.loft(outer + inner, mats)
    part.tube(ring(0.004, height - 0.024), 0.026, 'LM_Leder_dunkel', closed=True, sides=8)

    # Eckleder: folgt der Schale mit etwas Abstand.
    offset, overlap, steps = 0.012, 0.10, 7
    top = height - 0.075
    for corner in range(4):
        def strip(off):
            profile = [(0.17, -off)] + shell_profile(top, off)
            rows = []
            for inset, z in profile:
                full = rounded_rect(K_W, K_D, K_R, inset, steps)
                arc = [Vector((*p, to_world(z))) for p in full[corner * (steps + 1):(corner + 1) * (steps + 1)]]
                a = (corner * PI / 2, (corner + 1) * PI / 2)
                first = Vector((math.sin(a[0]), -math.cos(a[0]), 0)) * overlap
                last = Vector((-math.sin(a[1]), math.cos(a[1]), 0)) * overlap
                rows.append([arc[0] + first] + arc + [arc[-1] + last])
            return rows
        out, back = strip(offset), strip(-0.004)
        part.loft([o + b[::-1] for o, b in zip(out, back)], 'LM_Leder_dunkel')
        mid = out[-1][len(out[-1]) // 2]
        direction = Vector((mid.x, mid.y, 0)).normalized()
        for z in (K_ROUND + 0.03, top - 0.035):
            a = (corner + 0.5) * PI / 2
            sx, sy = (1, -1, -1, 1)[corner], (1, 1, -1, -1)[corner]
            r = K_R + offset
            spot = Vector((sx * (K_W / 2 - K_R), sy * (K_D / 2 - K_R), 0)) + \
                Vector((math.cos(a), math.sin(a), 0)) * r
            part.blob((spot.x, spot.y, to_world(z)), 0.019, 'LM_Messing', segments=10)


def strap_path(height, to_world, x, offset, front_only=False):
    half = [(-(K_D / 2 - i), to_world(z)) for i, z in shell_profile(height, offset)]
    flat = [(-(K_D / 2 - K_ROUND - t), to_world(-offset)) for t in (0.3, 0.2, 0.1)]
    front = [(x, y, z) for y, z in flat + half]
    if front_only:
        return front
    return [(x, -y, z) for _, y, z in reversed(front)] + front


def build_koffer(scene):
    base_root = root('Koffer', scene)
    front, seam = -K_D / 2, K_BASE

    body = Part('Koffer_Unterteil')
    suitcase_half(body, K_BASE, lambda z: z)
    for x in (-K_STRAP, K_STRAP):
        body.strap(strap_path(K_BASE - 0.05, lambda z: z, x, 0.012, True), 0.17, 0.024, 'LM_Leder_dunkel')

    # Griff mit Messinghaltern
    grip = []
    for i in range(17):
        t = i / 16
        grip.append((-0.25 * math.cos(t * PI) * (1.0 + 0.12 * math.sin(t * PI)),
                     front - 0.045 - 0.23 * math.sin(t * PI) ** 0.7, 0.33 - 0.05 * math.sin(t * PI)))
    body.tube(grip, 0.038, 'LM_Leder_dunkel', sides=14,
              scale=[0.62 + 0.38 * math.sin(i / 16 * PI) ** 0.5 for i in range(17)])
    for x in (-0.25, 0.25):
        body.plate(lambda i: rounded_rect(0.12, 0.17, 0.035, i, 4), 0.026,
                   facing_front(x, front + 0.002, 0.33), 'LM_Messing')
        body.tube([(x + px, front - 0.045, 0.33 + pz) for px, pz in circle(0.036, 16)], 0.013,
                  'LM_Messing', closed=True, sides=8)
        for z in (0.268, 0.392):
            body.blob((x, front - 0.024, z), 0.012, 'LM_Leder_dunkel', segments=8)
    for x in (-0.8, 0.8):                                    # Standfuesse
        for y in (-0.45, 0.45):
            body.blob((x, y, -0.008), 0.045, 'LM_Messing', (1, 1, 0.7))
    body = body.build(scene, base_root)

    # Deckel, Drehpunkt an der hinteren Naht
    hinge = (0, K_D / 2 + 0.012, seam)
    top = K_BASE + K_LID
    lid = Part('Koffer_Deckel', hinge)
    suitcase_half(lid, K_LID, lambda z: top - z)
    for x in (-K_STRAP, K_STRAP):
        lid.strap(strap_path(K_LID - 0.05, lambda z: top - z, x, 0.012), 0.17, 0.024, 'LM_Leder_dunkel')
        for side in (-0.066, 0.066):
            lid.stitches(strap_path(K_LID - 0.05, lambda z: top - z, x + side, 0.028))
    # Gummizug-Tasche im Deckel
    pocket = [(x, y, top - K_WALL - 0.012) for x, y in rounded_rect(K_W - 0.34, K_D - 0.36, 0.12)]
    lid.tube(pocket, 0.014, 'LM_Naht', closed=True, sides=6)
    for x in (-0.455, 0.455):
        for slope in (-1, 1):
            lid.tube([(x - 0.44, -0.51 * slope, top - K_WALL - 0.016),
                      (x + 0.44, 0.51 * slope, top - K_WALL - 0.016)], 0.012, 'LM_Naht', sides=6)
    lid = lid.build(scene, base_root)

    nodes = {'root': base_root, 'body': body, 'lid': lid}
    for key, x in (('L', -K_STRAP), ('R', K_STRAP)):
        z = seam - 0.17
        latch = Part(f'Koffer_Schnalle_{key}', (x, front - 0.034, z))
        latch.plate(lambda i: rounded_rect(0.13, 0.32, 0.035, i, 4), 0.024,
                    facing_front(x, front - 0.03, z + 0.14), 'LM_Messing')
        latch.plate(lambda i: circle(0.042 - i, 20), 0.022,
                    facing_front(x, front - 0.05, z + 0.21), 'LM_Messing')
        latch.plate(lambda i: rounded_rect(0.012, 0.036, 0.005, i, 2), 0.004,
                    facing_front(x, front - 0.071, z + 0.21), 'LM_Gummi', bevel=0.001)
        latch.tube([(x - 0.075, front - 0.034, z), (x + 0.075, front - 0.034, z)], 0.019,
                   'LM_Messing', sides=12)
        nodes['latch' + key] = latch.build(scene, base_root)

    # Anhaenger mit Initialen
    tx, tz = 0.40, 0.30
    tag = Part('Koffer_Anhaenger', (tx, front - 0.022, tz))
    tag.plate(lambda i: rounded_rect(0.17, 0.23, 0.03, i, 4), 0.014,
              facing_front(tx, front - 0.014, tz - 0.115), 'LM_Leder_dunkel', bevel=0.004)
    tag.plate(lambda i: rounded_rect(0.14, 0.165, 0.018, i, 4), 0.006,
              facing_front(tx, front - 0.026, tz - 0.127), 'LM_Karte', bevel=0.002)
    tag.text('LM', 0.088, facing_front(tx, front - 0.032, tz - 0.127), 'LM_Leder_dunkel', 0.003)
    tag.tube([(tx, front - 0.026, tz - 0.022), (tx - 0.05, front - 0.034, tz + 0.03),
              (0.285, front - 0.045, 0.335)], 0.008, 'LM_Naht', sides=6)
    nodes['tag'] = tag.build(scene, base_root)
    return nodes


# --------------------------------------------------------------- Muellkorb

M_H, M_BOTTOM, M_TOP = 1.28, 0.47, 0.59      # Hoehe, Radius unten und oben


def crumpled_paper(name, radius=0.2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    for vert in bm.verts:
        p = vert.co.normalized()
        coarse, _ = noise.voronoi(p * 1.25 + Vector((3.1, 1.7, 5.2)))
        fine, _ = noise.voronoi(p * 2.6 + Vector((0.4, 2.2, 1.3)))
        r = (0.86 + 0.20 * min(coarse[1] - coarse[0], 0.6) + 0.10 * min(fine[1] - fine[0], 0.5)
             + 0.10 * noise.noise(p * 1.5))
        vert.co = p * r * radius
    bm.normal_update()
    for edge in bm.edges:
        edge.smooth = edge.calc_face_angle(0) < math.radians(16)
    for face in bm.faces:
        face.smooth = True
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material('LM_Papier'))
    return mesh


def build_muellkorb(scene):
    base_root = root('Muellkorb', scene)
    count, flutes = 144, 24

    def radius_at(z):
        return M_BOTTOM + (M_TOP - M_BOTTOM) * z / M_H

    def ring(z, radius, depth=0.0):
        points = []
        for i in range(count):
            a = 2 * PI * i / count
            r = radius - depth * (0.5 - 0.5 * math.cos(a * flutes))
            points.append((r * math.cos(a), r * math.sin(a), z))
        return points

    body = Part('Muellkorb_Korpus')
    outer = [ring(0.05, radius_at(0.05) - 0.012), ring(0.062, radius_at(0.06)),
             ring(0.14, radius_at(0.14))]
    outer += [ring(z, radius_at(z), d) for z, d in
              ((0.165, 0.012), (0.20, 0.028), (0.60, 0.028), (1.05, 0.028), (1.09, 0.012))]
    outer += [ring(1.115, radius_at(1.115)), ring(M_H, M_TOP)]
    inner = [ring(M_H, M_TOP - 0.035), ring(0.12, M_BOTTOM - 0.04)]
    body.loft(outer + inner, ['LM_Emaille'] * len(outer) + ['LM_Innen'])

    def hoop(z, radius, thick, mat, sides=10):
        body.tube([(x, y, z) for x, y in circle(radius, 72)], thick, mat, closed=True, sides=sides)
    hoop(M_H - 0.004, M_TOP - 0.012, 0.028, 'LM_Messing')
    hoop(0.15, radius_at(0.15), 0.014, 'LM_Messing', 8)
    hoop(0.045, M_BOTTOM - 0.005, 0.045, 'LM_Gummi')

    for side in (-1, 1):                                      # Seitengriffe
        x = side * radius_at(1.0)
        path = [(x - side * 0.02 + side * 0.13 * math.sin(i / 12 * PI) ** 0.6,
                 -0.15 * math.cos(i / 12 * PI), 0.98) for i in range(13)]
        body.tube(path, 0.02, 'LM_Messing', sides=10)
        for y in (-0.15, 0.15):
            body.blob((x - side * 0.022, y, 0.98), 0.04, 'LM_Messing', (0.6, 1, 1))

    # Plakette mit Recycling-Pfeilen
    lean = Matrix.Rotation(math.atan((M_TOP - M_BOTTOM) / M_H), 4, 'X')
    badge = facing_front(0, -radius_at(0.66) + 0.045, 0.66) @ lean
    body.plate(lambda i: circle(0.205 - i, 48), 0.066, badge, 'LM_Messing', bevel=0.012)
    body.plate(lambda i: circle(0.178 - i, 48), 0.071, badge, 'LM_Akzent', bevel=0.003)
    for k in range(3):
        turn = badge @ Matrix.Translation((0, -0.012, 0.070)) @ Matrix.Rotation(k * 2 * PI / 3, 4, 'Z')
        arrow = [(-0.085, -0.072), (0.030, -0.072), (0.030, -0.092), (0.086, -0.052),
                 (0.030, -0.012), (0.030, -0.034), (-0.063, -0.034)]
        body.loft([[turn @ Vector((x, y, z)) for x, y in arrow] for z in (0, 0.007)], 'LM_Karte')
    for x in (-0.14, 0.14):                                   # Scharnier
        body.tube([(x - 0.06, M_TOP + 0.035, M_H + 0.012), (x + 0.06, M_TOP + 0.035, M_H + 0.012)],
                  0.028, 'LM_Messing', sides=12)
    body = body.build(scene, base_root)

    hinge = (0, M_TOP + 0.035, M_H + 0.012)
    lid = Part('Muellkorb_Deckel', hinge)
    edge, z0 = M_TOP + 0.022, M_H + 0.026
    dome = [(edge - 0.004, z0), (edge, z0 + 0.008), (edge, z0 + 0.05), (edge - 0.008, z0 + 0.064),
            (edge - 0.03, z0 + 0.072)]
    dome += [((edge - 0.03) * math.cos(a), z0 + 0.072 + 0.15 * math.sin(a))
             for a in (i / 9 * PI / 2 for i in range(1, 9))]
    under = [(r - 0.02 if r > 0.1 else r * 0.9, z - 0.022) for r, z in reversed(dome[3:])]
    rings = [[(x, y, z) for x, y in circle(r, 72)] for r, z in dome]
    # Aussen und innen als eine geschlossene Haut, Innenseite dunkel.
    lid.loft([[(x, y, z) for x, y in circle(r, 72)] for r, z in under] + rings,
             ['LM_Innen'] * len(under) + ['LM_Emaille'] * (len(rings) - 1))
    crown = z0 + 0.222
    lid.plate(lambda i: circle(0.13 - i, 32), 0.022, Matrix.Translation((0, 0, crown - 0.012)), 'LM_Messing')
    lid.tube([(-0.085 * math.cos(i / 12 * PI), 0, crown + 0.10 * math.sin(i / 12 * PI) ** 0.6)
              for i in range(13)], 0.02, 'LM_Messing', sides=10)
    lid.plate(lambda i: rounded_rect(0.12, 0.09, 0.02, i, 3), 0.018,
              Matrix.Translation((0, M_TOP + 0.02, M_H + 0.024)), 'LM_Messing', bevel=0.004)
    lid = lid.build(scene, base_root)

    pivot = (0, -M_BOTTOM + 0.03, 0.085)
    pedal = Part('Muellkorb_Pedal', pivot)
    pedal.plate(lambda i: rounded_rect(0.26, 0.24, 0.05, i, 5), 0.026,
                Matrix.Translation((0, -M_BOTTOM - 0.11, 0.072)), 'LM_Messing')
    for i in range(4):
        y = -M_BOTTOM - 0.18 + i * 0.036
        pedal.tube([(-0.085, y, 0.099), (0.085, y, 0.099)], 0.007, 'LM_Gummi', sides=6)
    pedal = pedal.build(scene, base_root)

    mesh = crumpled_paper('Muellkorb_Papier')
    nodes = {'root': base_root, 'body': body, 'lid': lid, 'pedal': pedal}
    for key, name, spot, turn in (
            ('paper', 'Muellkorb_Papier', PAPER_REST, (0, 0, 0)),
            ('old1', 'Muellkorb_Altpapier_1', (-0.24, 0.12, 0.80), (1, 2, 0.4)),
            ('old2', 'Muellkorb_Altpapier_2', (0.22, 0.20, 0.78), (2.4, 0.3, 1.9))):
        ball = bpy.data.objects.new(name, mesh)                # teilen sich ein Mesh
        scene.collection.objects.link(ball)
        place(ball, spot, base_root).rotation_euler = turn
        nodes[key] = ball
    return nodes


# --------------------------------------------------------------- Bewegung

PAPER_REST = (0.02, -0.12, 0.88)
PAPER_START = (0.0, -0.10, 2.35)


def phase(t, start, end):
    return min(max((t - start) / (end - start), 0.0), 1.0)


def ease_out(x):
    return 1 - (1 - x) ** 3


def ease_back(x, amount=1.4):
    """Schwingt leicht ueber das Ziel hinaus."""
    return 1 + (amount + 1) * (x - 1) ** 3 + amount * (x - 1) ** 2


def pose_koffer(nodes, t):
    """0,00 s Schnallen, 0,20 s Deckel, ab 0,85 s offen."""
    for key, delay in (('L', 0.0), ('R', 0.06)):
        nodes['latch' + key].rotation_euler.x = 2.0 * ease_back(phase(t, delay, delay + 0.28))
    nodes['lid'].rotation_euler.x = -1.83 * ease_back(phase(t, 0.2, 0.85), 0.9)
    swing = max(t - 0.1, 0)
    fade = 1 - phase(t, 1.1, 1.4)
    nodes['tag'].rotation_euler.y = 0.22 * math.sin(swing * 13) * math.exp(-swing * 3.2) * fade


def pose_muellkorb(nodes, t):
    """Pedal und Deckel auf, Papier faellt, Deckel klappt zu."""
    press = ease_out(phase(t, 0.0, 0.12)) - ease_out(phase(t, 0.92, 1.08))
    nodes['pedal'].rotation_euler.x = 0.22 * press
    close = phase(t, 0.98, 1.24)
    lid = ease_back(phase(t, 0.05, 0.42), 1.0) if t < 0.98 else 1 - close ** 2
    if t > 1.24:                                             # kurzes Nachklappern
        lid = 0.05 * abs(math.sin((t - 1.24) * PI / 0.13)) * (1 - phase(t, 1.24, 1.5))
    nodes['lid'].rotation_euler.x = -1.75 * lid
    paper, fall = nodes['paper'], phase(t, 0.38, 0.86) ** 2
    paper.location = Vector(PAPER_START).lerp(Vector(PAPER_REST), fall)
    paper.rotation_euler = (4.2 * (1 - fall), 2.6 * (1 - fall), 0)
    paper.scale = [max(ease_back(phase(t, 0.08, 0.34)), 0.001)] * 3


def bake(nodes, moving, pose, clip, seconds):
    """Legt die Bewegung je Knoten als NLA-Spur ab; gleiche Namen ergeben einen Clip."""
    for frame in range(round(seconds * FPS) + 1):
        pose(nodes, frame / FPS)
        for key in moving:
            for channel in ('location', 'rotation_euler', 'scale') if key == 'paper' else ('rotation_euler',):
                nodes[key].keyframe_insert(channel, frame=frame)
    for key in moving:
        data = nodes[key].animation_data
        action = data.action
        action.name = f'{clip}_{nodes[key].name}'
        slot = getattr(data, 'action_slot', None)
        data.action = None
        track = data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 0, action)
        if slot is not None and strip.action_slot is None:
            strip.action_slot = slot


def mute(nodes, value):
    for obj in nodes.values():
        for track in (obj.animation_data.nla_tracks if obj.animation_data else ()):
            track.mute = value


# ------------------------------------------------------------ Ausgabe

def studio(scene, target, distance, height, size, samples):
    def aim(obj, spot):
        obj.rotation_euler = (Vector(target) - Vector(spot)).to_track_quat('-Z', 'Y').to_euler()
        obj.location = spot
        scene.collection.objects.link(obj)

    camera = bpy.data.cameras.new('LM_Kamera')
    camera.lens = 70
    cam = bpy.data.objects.new('LM_Kamera', camera)
    aim(cam, (-distance * 0.36, -distance, height))
    scene.camera = cam
    for name, spot, power, extent, color in (
            ('LM_Hauptlicht', (-3.2, -3.4, 5.0), 330, 2.4, (1, 0.95, 0.88)),
            ('LM_Aufhellung', (4.2, -3.0, 2.2), 110, 3.0, (0.86, 0.93, 1)),
            ('LM_Kante', (1.5, 4.0, 4.0), 260, 2.0, (1, 1, 1))):
        light = bpy.data.lights.new(name, 'AREA')
        light.energy, light.size, light.color = power, extent, color
        aim(bpy.data.objects.new(name, light), spot)
    world = bpy.data.worlds.new('LM_Welt')
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    background.inputs['Color'].default_value = (0.82, 0.88, 0.95, 1)
    background.inputs['Strength'].default_value = 0.55
    scene.world = world
    render = scene.render
    render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = samples, True
    render.film_transparent = True
    # Unverfaelschte Farben, damit Standbild und three.js-Ansicht gleich wirken.
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = -0.25
    render.resolution_x = render.resolution_y = size
    render.image_settings.file_format = 'WEBP'
    render.image_settings.color_mode = 'RGBA'
    render.image_settings.quality = 88


def export(scene, objects, path):
    window = bpy.context.window
    if window:
        window.scene = scene
    with bpy.context.temp_override(scene=scene, view_layer=scene.view_layers[0]):
        for obj in scene.objects:
            obj.select_set(obj in objects)
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, use_active_scene=True,
            export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
            export_image_format='WEBP', export_image_quality=85,
            export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True)


def remove_previous():
    """Entfernt nur Szenen eines frueheren Laufs, damit Namen eindeutig bleiben."""
    for scene in [s for s in bpy.data.scenes if s.get('lehrermaps')]:
        if len(bpy.data.scenes) == 1:
            bpy.data.scenes.new('Scene')
        for obj in list(scene.objects):
            bpy.data.objects.remove(obj)
        bpy.data.scenes.remove(scene)
    for name in list(MATERIALS):
        if name in bpy.data.materials:
            bpy.data.materials.remove(bpy.data.materials[name])


MODELS = {
    'koffer': dict(build=build_koffer, pose=pose_koffer, clip='Koffer_Oeffnen', seconds=1.4,
                   moving=('lid', 'latchL', 'latchR', 'tag'), target=(0, 0.12, 0.76),
                   distance=6.0, height=3.0, stills={'zu': 0.0, 'auf': 1.4}),
    'muellkorb': dict(build=build_muellkorb, pose=pose_muellkorb, clip='Muellkorb_Einwurf', seconds=1.5,
                      moving=('lid', 'pedal', 'paper'), target=(0, 0.1, 1.22),
                      distance=6.6, height=3.3, stills={'zu': 1.5, 'auf': 0.6}),
}


def options(models):
    parser = argparse.ArgumentParser(prog='koffer_muellkorb.py')
    parser.add_argument('--out')
    parser.add_argument('--only', choices=models)
    parser.add_argument('--render', action='store_true')
    parser.add_argument('--size', type=int, default=800)
    parser.add_argument('--samples', type=int, default=64)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    if not args.out:
        here = os.path.dirname(os.path.abspath(__file__)) if os.path.isfile(globals().get('__file__', '')) \
            else os.path.join(os.path.expanduser('~'), 'lehrermaps-3d')
        args.out = os.path.join(here, 'out')
    args.out = os.path.abspath(args.out)
    return args


def main(models, title):
    if bpy.app.version < (4, 2, 0):
        raise SystemExit('Blender 4.2 oder neuer wird benoetigt.')
    args = options(models)
    os.makedirs(args.out, exist_ok=True)
    remove_previous()
    for name in [args.only] if args.only else models:
        model = models[name]
        scene = bpy.data.scenes.new('LM_' + name)
        scene['lehrermaps'] = True
        scene.render.fps = FPS
        nodes = model['build'](scene)
        for obj in nodes.values():
            if obj.name[-4:-3] == '.':
                raise RuntimeError(f'Name "{obj.name}" ist schon vergeben. Bitte in einer leeren Datei starten.')
        if model.get('clip'):
            scene.frame_start, scene.frame_end = 0, round(model['seconds'] * FPS)
            bake(nodes, model['moving'], model['pose'], model['clip'], model['seconds'])
        rest = next(iter(model['stills'].values()))
        model['pose'](nodes, rest)
        path = os.path.join(args.out, name + '.glb')
        export(scene, set(nodes.values()), path)
        print(f'LM {path}: {os.path.getsize(path) / 1024:.0f} KB')

        studio(scene, model['target'], model['distance'], model['height'], args.size, args.samples)
        if args.render:
            mute(nodes, True)
            for label, t in model['stills'].items():
                model['pose'](nodes, t)
                scene.render.filepath = os.path.join(args.out, f'{name}-{label}.webp' if label else f'{name}.webp')
                bpy.ops.render.render(write_still=True, scene=scene.name)
                print(f'LM {scene.render.filepath}')
            model['pose'](nodes, rest)
            mute(nodes, False)
    if bpy.app.background:                                   # leere Startszene entfernen
        for scene in [s for s in bpy.data.scenes if not s.get('lehrermaps')]:
            bpy.data.scenes.remove(scene)
    blend = f'lehrermaps-{args.only or title}.blend'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(args.out, blend), copy=True)


if __name__ == '__main__':
    main(MODELS, 'reflexion')
