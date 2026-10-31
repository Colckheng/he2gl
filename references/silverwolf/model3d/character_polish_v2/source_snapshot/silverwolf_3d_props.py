"""Small, original mesh props for the Silver Wolf Blender sprite rig.

All distances are Blender world units.  The shared grip is the root origin;
local -Y points toward the muzzle, and local +Z is the top of each weapon.
Nothing in this module imports or modifies the character mesh or rig.
"""
import math

import bpy
from mathutils import Matrix, Vector


def _material(name, color, metallic=0.0, glow=0.0):
    material = bpy.data.materials.new("SWProp_" + name)
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = 0.62
    if glow:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = glow
    return material


class Props:
    """A single animated grip root with three mutually exclusive mesh props.

    ``update`` takes a world-space aim vector (default world -Y). It follows the
    right wrist without a bone-parent dependency, so call it after posing and
    updating the armature. ``keyframe`` records the root and visible variant.
    ``objects`` includes the root, variant empties, and all child mesh objects.
    Rotate the complete character via its common parent, or rotate ``root``
    together with the character after ``update``; do not rotate every child.
    """

    def __init__(self, scene):
        self.scene = scene
        self.collection = bpy.data.collections.new("SW_3D_Props")
        scene.collection.children.link(self.collection)
        self.objects = []
        self.root = self._empty("SW_Props_Grip")
        self.root.rotation_mode = "QUATERNION"
        self.root.empty_display_size = 0.035
        self.groups = {}
        self.parts = {}
        self.kind = None
        self.materials = {
            "dark": _material("Graphite", (0.025, 0.029, 0.048), 0.18),
            "purple": _material("Violet", (0.30, 0.10, 0.58), 0.12),
            "silver": _material("Silver", (0.64, 0.72, 0.82), 0.35),
            "edge": _material("BladeEdge", (0.85, 0.93, 0.98), 0.30),
            "cyan": _material("Cyan", (0.035, 0.78, 0.95), 0.05, 0.55),
        }
        self.local_points = {
            "primary": {
                "grip": Vector((0, 0, 0)),
                "muzzle": Vector((0, -0.307, 0.064)),
                "support": Vector((0, -0.166, 0.024)),
            },
            "secondary": {
                "grip": Vector((0, 0, 0)),
                "muzzle": Vector((0, -0.204, 0.047)),
                "support": None,
            },
            "melee": {
                "grip": Vector((0, 0, 0)),
                "muzzle": Vector((0, -0.253, 0.020)),
                "support": None,
            },
        }
        for kind in self.local_points:
            self.groups[kind] = self._empty("SW_Prop_" + kind, self.root)
            self.parts[kind] = []
        self._build_primary()
        self._build_secondary()
        self._build_melee()
        self._show(None)

    def _empty(self, name, parent=None):
        obj = bpy.data.objects.new(name, None)
        self.collection.objects.link(obj)
        obj.parent = parent
        self.objects.append(obj)
        return obj

    def _mesh(self, kind, name, vertices, faces, material, bevel=0):
        mesh = bpy.data.meshes.new("SW_" + name)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        self.collection.objects.link(obj)
        obj.parent = self.groups[kind]
        obj.data.materials.append(self.materials[material])
        if bevel:
            modifier = obj.modifiers.new("Small machined edges", "BEVEL")
            modifier.width = bevel
            modifier.segments = 1
        self.parts[kind].append(obj)
        self.objects.append(obj)
        return obj

    def _box(self, kind, name, center, size, material, bevel=0.002):
        x, y, z = center
        a, b, c = (v / 2 for v in size)
        vertices = [(x + sx*a, y + sy*b, z + sz*c)
                    for sx, sy, sz in [(-1,-1,-1), (1,-1,-1),
                                      (1,1,-1), (-1,1,-1),
                                      (-1,-1,1), (1,-1,1),
                                      (1,1,1), (-1,1,1)]]
        faces = [(3,2,1,0), (4,5,6,7), (0,1,5,4),
                 (1,2,6,5), (2,3,7,6), (3,0,4,7)]
        return self._mesh(kind, name, vertices, faces, material, bevel)

    def _profile(self, kind, name, width, yz_points, material, bevel=0.002):
        # Enforce the same winding for both mesh caps and the side wall.
        points = list(yz_points)
        area = sum(a[0]*b[1] - b[0]*a[1]
                   for a, b in zip(points, points[1:] + points[:1]))
        if area < 0:
            points.reverse()
        count = len(points)
        vertices = [(x, y, z) for x in (-width/2, width/2)
                    for y, z in points]
        faces = [tuple(reversed(range(count))),
                 tuple(range(count, 2*count))]
        faces += [(i, (i+1) % count, (i+1) % count + count, i+count)
                  for i in range(count)]
        return self._mesh(kind, name, vertices, faces, material, bevel)

    def _barrel(self, kind, name, start, end, radius, material):
        # Eight sides retain clean faceted edges in the small game sprites.
        start, end = Vector(start), Vector(end)
        direction = (end-start).normalized()
        side = direction.cross(Vector((0, 0, 1))).normalized()
        up = side.cross(direction).normalized()
        vertices = []
        for center in (start, end):
            for index in range(8):
                angle = index * math.tau / 8
                vertices.append(center + radius * (math.cos(angle)*side + math.sin(angle)*up))
        faces = [tuple(reversed(range(8))), tuple(range(8, 16))]
        faces += [(i, (i+1) % 8, (i+1) % 8 + 8, i+8) for i in range(8)]
        return self._mesh(kind, name, vertices, faces, material)

    def _build_primary(self):
        k = "primary"
        self._profile(k, "RifleReceiver", 0.063,
                      [(0.045,0.011), (0.049,0.078), (0.023,0.101),
                       (-0.169,0.101), (-0.218,0.077), (-0.208,0.032),
                       (-0.069,0.015), (-0.047,-0.008)], "dark", 0.004)
        self._profile(k, "RifleStock", 0.045,
                      [(0.035,0.075), (0.092,0.088), (0.107,0.072),
                       (0.103,0.005), (0.082,0.003), (0.072,0.046),
                       (0.035,0.049)], "purple", 0.003)
        self._box(k, "RifleButt", (0,0.106,0.04), (0.053,0.013,0.083), "dark")
        self._profile(k, "RifleGrip", 0.035,
                      [(0.012,0.026), (-0.023,0.015), (-0.009,-0.066),
                       (0.021,-0.063)], "dark", 0.003)
        self._profile(k, "RifleMagazine", 0.036,
                      [(-0.064,0.025), (-0.106,0.029), (-0.117,-0.061),
                       (-0.077,-0.068)], "purple", 0.003)
        self._box(k, "RifleMagazineHeel", (0,-0.097,-0.067),
                  (0.041,0.045,0.011), "silver")
        self._barrel(k, "RifleBarrel", (0,-0.198,0.064),
                     (0,-0.286,0.064), 0.015, "silver")
        self._barrel(k, "RifleMuzzle", (0,-0.272,0.064),
                     (0,-0.305,0.064), 0.023, "dark")
        self._barrel(k, "RifleMuzzleOpening", (0,-0.305,0.064),
                     (0,-0.307,0.064), 0.012, "cyan")
        for side in (-1,1):
            self._box(k, "RifleSidePlate", (side*0.033,-0.101,0.069),
                      (0.006,0.139,0.038), "purple")
            self._box(k, "RifleEnergyStrip", (side*0.037,-0.12,0.074),
                      (0.004,0.089,0.009), "cyan", 0.001)
            self._box(k, "RifleSideMark", (side*0.037,-0.019,0.063),
                      (0.004,0.029,0.029), "silver", 0.001)
        self._box(k, "RifleTopRail", (0,-0.083,0.104),
                  (0.028,0.14,0.013), "silver")
        self._box(k, "RifleSight", (0,-0.025,0.125),
                  (0.022,0.035,0.034), "dark")
        self._box(k, "RifleSightGlass", (0,-0.044,0.13),
                  (0.015,0.003,0.019), "cyan", 0.001)

    def _build_secondary(self):
        k = "secondary"
        self._profile(k, "PistolFrame", 0.052,
                      [(0.028,0.074), (-0.186,0.074), (-0.202,0.053),
                       (-0.191,0.018), (-0.034,0.019), (-0.015,-0.014),
                       (0.028,0.008)], "dark", 0.003)
        self._profile(k, "PistolGrip", 0.042,
                      [(0.024,0.017), (-0.017,0.007), (-0.006,-0.078),
                       (0.036,-0.075)], "purple", 0.003)
        self._box(k, "PistolGripHeel", (0,0.014,-0.076),
                  (0.049,0.048,0.012), "silver")
        self._box(k, "PistolUpperSlide", (0,-0.09,0.072),
                  (0.042,0.201,0.020), "silver")
        self._barrel(k, "PistolMuzzle", (0,-0.186,0.047),
                     (0,-0.202,0.047), 0.017, "dark")
        self._barrel(k, "PistolMuzzleOpening", (0,-0.202,0.047),
                     (0,-0.204,0.047), 0.009, "cyan")
        for side in (-1,1):
            self._box(k, "PistolSidePanel", (side*0.028,-0.102,0.047),
                      (0.005,0.11,0.028), "purple")
            self._box(k, "PistolEnergyStrip", (side*0.031,-0.113,0.05),
                      (0.003,0.07,0.006), "cyan", 0.001)
        self._box(k, "PistolFrontSight", (0,-0.171,0.085),
                  (0.010,0.014,0.012), "cyan", 0.001)
        self._box(k, "PistolTriggerGuard", (0,-0.057,-0.018),
                  (0.020,0.058,0.012), "dark")
        self._box(k, "PistolGuardFront", (0,-0.084,-0.003),
                  (0.020,0.012,0.037), "dark")

    def _build_melee(self):
        k = "melee"
        self._box(k, "KnifeGrip", (0,0.011,0.012),
                  (0.032,0.087,0.033), "dark", 0.004)
        self._box(k, "KnifePommel", (0,0.057,0.012),
                  (0.038,0.012,0.040), "silver")
        for y in (-0.016,0.003,0.022,0.041):
            self._box(k, "KnifeGripBand", (0,y,0.012),
                      (0.034,0.006,0.035), "purple", 0.001)
        self._box(k, "KnifeGuard", (0,-0.04,0.018),
                  (0.070,0.016,0.026), "purple")
        self._profile(k, "KnifeBlade", 0.013,
                      [(-0.043,0.005), (-0.212,-0.003), (-0.253,0.020),
                       (-0.209,0.045), (-0.052,0.045)], "silver", 0)
        self._profile(k, "KnifeCuttingEdge", 0.014,
                      [(-0.051,0.005), (-0.212,-0.003), (-0.253,0.020),
                       (-0.204,0.009)], "edge", 0)
        for side in (-1,1):
            self._box(k, "KnifeEnergyLine", (side*0.0073,-0.12,0.027),
                      (0.0015,0.126,0.005), "cyan", 0)

    def _show(self, kind):
        self.kind = kind
        for name, objects in self.parts.items():
            hidden = name != kind
            for obj in [self.groups[name], *objects]:
                obj.hide_render = hidden
                obj.hide_viewport = hidden

    def update(self, arm, kind, aim=None, visible=True, phase=0):
        """Place the chosen prop on the evaluated wrist and return world anchors.

        ``phase`` is accepted for callers sharing the character animation API;
        recoil belongs to the wrist/aim pose so the prop never leaves its grip.
        For melee, ``muzzle`` names the blade tip. Unknown kinds raise clearly.
        """
        if kind is not None and kind not in self.groups:
            raise ValueError("Unknown 3D prop kind: " + str(kind))
        wrist = arm.pose.bones.get("右手首")
        if wrist is None:
            raise ValueError("Right wrist bone 右手首 is missing")
        grip = arm.matrix_world @ wrist.matrix.translation
        forward = Vector(aim if aim is not None else (0,-1,0))
        if forward.length_squared < 1e-12:
            raise ValueError("Prop aim must have nonzero length")
        forward.normalize()
        up_hint = Vector((0,0,1))
        if abs(forward.dot(up_hint)) > 0.98:
            up_hint = Vector((0,1,0))
        y_axis = -forward
        x_axis = y_axis.cross(up_hint).normalized()
        z_axis = x_axis.cross(y_axis).normalized()
        matrix = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
        matrix.translation = grip
        self.root.matrix_world = matrix
        self._show(kind if visible else None)
        points = self.local_points.get(kind)
        if points is None:
            return {"grip": grip.copy(), "muzzle": grip.copy(),
                    "support": None, "kind": None}
        return {key: matrix @ value if value is not None else None
                for key, value in points.items()} | {"kind": kind}

    def keyframe(self, frame):
        """Bake transform and visibility into the current Blender action."""
        for path in ("location", "rotation_quaternion", "scale"):
            self.root.keyframe_insert(data_path=path, frame=frame)
        for kind, objects in self.parts.items():
            for obj in [self.groups[kind], *objects]:
                for path in ("hide_render", "hide_viewport"):
                    obj.keyframe_insert(data_path=path, frame=frame)


def create_props(scene):
    return Props(scene)
