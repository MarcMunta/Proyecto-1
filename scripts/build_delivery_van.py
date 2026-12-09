"""Build the original navigation van and its small preview with Python and Pillow."""

from collections import defaultdict
from json import dumps
from math import cos, hypot, pi, sin
from pathlib import Path
from struct import pack

from PIL import Image, ImageDraw


ASSETS = Path(__file__).resolve().parents[1] / 'src' / 'map' / 'assets'
PALETTE = {
    'Pearl body': ('#d9e9f4', 0.07),
    'Fleet lime': ('#c6f45b', 0.13),
    'Glass': ('#183148', 0.03),
    'Bumper': ('#283947', 0.03),
    'Tyres': ('#111c2c', 0.01),
    'Wheel hubs': ('#9db4c7', 0.08),
    'Headlights': ('#eefeff', 0.55),
    'Tail lights': ('#ff554d', 0.45),
}
meshes = defaultdict(list)


def normal(triangle):
    a, b, c = triangle
    u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(a, c)]
    cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    length = hypot(*cross)
    return tuple(axis / length for axis in cross)


def face(material, points, outside):
    for index in range(1, len(points) - 1):
        a, b, c = points[0], points[index], points[index + 1]
        direction = normal((a, b, c))
        if sum(axis * target for axis, target in zip(direction, outside)) < 0:
            b, c = c, b
        meshes[material].append((a, b, c))


def box(material, x, y, z, width, height, length):
    left, right = x - width / 2, x + width / 2
    low, high = y - height / 2, y + height / 2
    front, back = z - length / 2, z + length / 2
    for side, direction in ((left, -1), (right, 1)):
        face(material, [(side, low, front), (side, high, front), (side, high, back), (side, low, back)], (direction, 0, 0))
    for level, direction in ((low, -1), (high, 1)):
        face(material, [(left, level, front), (right, level, front), (right, level, back), (left, level, back)], (0, direction, 0))
    for end, direction in ((front, -1), (back, 1)):
        face(material, [(left, low, end), (left, high, end), (right, high, end), (right, low, end)], (0, 0, direction))


def profile(z, width, low, high):
    bevel = 0.14
    return [(x, y, z) for x, y in [(-width + bevel, low), (width - bevel, low), (width, low + bevel),
            (width, high - bevel), (width - bevel, high), (-width + bevel, high),
            (-width, high - bevel), (-width, low + bevel)]]


def wheel(material, x, z, radius, width):
    ends = [x - width / 2, x + width / 2]
    rings = [[(end, .40 + radius * cos(2 * pi * index / 14), z + radius * sin(2 * pi * index / 14))
              for index in range(14)] for end in ends]
    for index in range(14):
        next_index = (index + 1) % 14
        angle = 2 * pi * (index + .5) / 14
        face(material, [rings[0][index], rings[1][index], rings[1][next_index], rings[0][next_index]], (0, cos(angle), sin(angle)))
    for end, direction in zip(rings, [-1, 1]):
        face(material, end, (direction, 0, 0))


def van():
    # The glTF origin is on the road. The nose faces north (-Z).
    rings = [profile(*section) for section in [(-2.62, .88, .51, 1.15), (-2.45, 1.0, .43, 1.28),
             (-1.74, 1.07, .42, 1.36), (-1.10, 1.07, .42, 2.29), (-.74, 1.07, .42, 2.51),
             (2.36, 1.07, .42, 2.51), (2.63, .99, .47, 2.40)]]
    sides = [(0, -1, 0), (1, -1, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0), (-1, 1, 0), (-1, 0, 0), (-1, -1, 0)]
    for front, back in zip(rings, rings[1:]):
        for index, outside in enumerate(sides):
            following = (index + 1) % 8
            face('Pearl body', [front[index], front[following], back[following], back[index]], outside)
    face('Pearl body', rings[0], (0, 0, -1))
    face('Pearl body', rings[-1], (0, 0, 1))
    face('Glass', [(-.88, 1.48, -1.69), (.88, 1.48, -1.69), (.88, 2.19, -1.20), (-.88, 2.19, -1.20)], (0, 1, -1))
    box('Bumper', 0, .57, -2.63, 1.80, .20, .16)
    box('Bumper', 0, .58, 2.65, 2.01, .21, .15)
    box('Fleet lime', 0, 2.511, 1.15, 1.76, .015, 1.89)
    box('Bumper', 0, 1.47, 2.638, .033, 1.72, .021)
    for side in (-1, 1):
        x = side * 1.079
        face('Glass', [(x, 1.47, -1.64), (x, 1.47, -.48), (x, 2.24, -.48), (x, 2.19, -1.07)], (side, 0, 0))
        box('Fleet lime', x, 1.56, 1.05, .025, .75, 2.39)
        box('Bumper', x, .79, .76, .04, .12, 2.7)
        box('Headlights', side * .65, 1.02, -2.63, .29, .14, .033)
        box('Tail lights', side * .86, 1.14, 2.641, .14, .54, .036)
        box('Fleet lime', side * .42, 1.61, 2.636, .74, .55, .025)
        for z in (-1.64, 1.65):
            wheel('Tyres', side * 1.008, z, .40, .36)
            wheel('Wheel hubs', side * 1.20, z, .19, .04)


def rgb(name):
    text = PALETTE[name][0][1:]
    return tuple(int(text[index:index + 2], 16) / 255 for index in (0, 2, 4))


def write_model():
    data = bytearray()
    views, accessors, materials, primitives = [], [], [], []

    def add_accessor(values, descriptor, target):
        while len(data) % 4:
            data.append(0)
        views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(values), 'target': target})
        data.extend(values)
        accessors.append(dict(descriptor, bufferView=len(views) - 1))
        return len(accessors) - 1

    for name, triangles in meshes.items():
        points = [point for triangle in triangles for point in triangle]
        normals = [normal(triangle) for triangle in triangles for _ in range(3)]
        count = len(points)
        vector = {'componentType': 5126, 'type': 'VEC3', 'count': count}
        bounds = dict(min=list(map(min, zip(*points))), max=list(map(max, zip(*points))))
        positions = add_accessor(b''.join(pack('<3f', *point) for point in points), dict(vector, **bounds), 34962)
        directions = add_accessor(b''.join(pack('<3f', *point) for point in normals), vector, 34962)
        indices = add_accessor(pack(f'<{count}H', *range(count)), {'componentType': 5123, 'type': 'SCALAR', 'count': count}, 34963)
        linear = [channel ** 2.2 for channel in rgb(name)]
        materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [*linear, 1],
                          'metallicFactor': .03, 'roughnessFactor': .56},
                          'emissiveFactor': [color * PALETTE[name][1] for color in linear]})
        primitives.append({'attributes': {'POSITION': positions, 'NORMAL': directions}, 'indices': indices, 'material': len(materials) - 1})

    descriptor = {'asset': {'version': '2.0', 'generator': 'IA Delivery'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
                  'nodes': [{'name': 'Furgoneta de reparto', 'mesh': 0}], 'meshes': [{'primitives': primitives}],
                  'materials': materials, 'buffers': [{'byteLength': len(data)}], 'accessors': accessors, 'bufferViews': views}
    gltf = dumps(descriptor, separators=(',', ':')).encode()
    gltf += b' ' * (-len(gltf) % 4)
    data.extend(b'\0' * (-len(data) % 4))
    (ASSETS / 'delivery-van.glb').write_bytes(pack('<4sII', b'glTF', 2, 28 + len(gltf) + len(data))
        + pack('<I4s', len(gltf), b'JSON') + gltf + pack('<I4s', len(data), b'BIN\0') + data)


def write_preview():
    pitch = pi * .26
    size = 384
    image = Image.new('RGBA', (size, size))
    draw = ImageDraw.Draw(image)
    camera = (0, cos(pitch), sin(pitch))
    triangles = [(name, tri) for name, mesh in meshes.items() for tri in mesh]
    triangles.sort(key=lambda entry: sum(y * camera[1] + z * camera[2] for _, y, z in entry[1]))
    for name, triangle in triangles:
        vector = normal(triangle)
        if sum(left * right for left, right in zip(vector, camera)) <= 0:
            continue
        light = .78 + .22 * max(0, sum(left * right for left, right in zip(vector, (-.40, .86, .31))))
        color = tuple(min(255, round(piece * light * 255)) for piece in rgb(name))
        draw.polygon([(size / 2 + x * 77, size * .62 + (z * cos(pitch) - y * sin(pitch)) * 60)
                      for x, y, z in triangle], fill=(*color, 255))
    image.resize((128, 128), Image.Resampling.LANCZOS).save(ASSETS / 'delivery-van.png', optimize=True)


if __name__ == '__main__':
    ASSETS.mkdir(parents=True, exist_ok=True)
    van()
    write_model()
    write_preview()
