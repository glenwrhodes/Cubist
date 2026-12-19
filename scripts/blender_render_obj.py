# Renders a Cubist OBJ export (model.zip) in Blender, in background mode.
# Run by scripts/render-export.mjs:
#
#   blender -b --factory-startup --python-exit-code 1 \
#     --python scripts/blender_render_obj.py -- <model.zip> <out.png>
#
# Unzips with Python's zipfile (a real, independent unzipper), imports
# model.obj + model.mtl with Blender's own OBJ importer, and renders with
# Cycles from the same camera as Cubist's starting view. Prints one line,
# CUBIST_RENDER {...}, with what Blender found in the file.
import json
import math
import os
import shutil
import sys
import tempfile
import zipfile

import bpy
from mathutils import Vector

zip_path, out_path = sys.argv[sys.argv.index("--") + 1:][:2]

# Cubist's camera (Y up): position, orbit target and vertical field of view.
CAMERA_POS = (7.5, 6.5, 10.0)
CAMERA_TARGET = (1.0, 0.5, 1.0)
FOV_DEG = 45
WIDTH, HEIGHT = 1280, 720
BACKGROUND = (0x1D, 0x22, 0x30)  # Cubist's background colour (sRGB)


def yup(x, y, z):
    """Cubist/OBJ Y-up coordinates to Blender's Z-up, the same mapping the OBJ importer uses."""
    return Vector((x, -z, y))


def srgb_to_linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

work = tempfile.mkdtemp(prefix="cubist-blender-")
with zipfile.ZipFile(zip_path) as z:
    names = z.namelist()
    if "model.obj" not in names or "model.mtl" not in names:
        raise SystemExit(f"model.zip should hold model.obj and model.mtl, but has {names}")
    bad = z.testzip()
    if bad:
        raise SystemExit(f"{bad} in model.zip is damaged")
    z.extractall(work)

bpy.ops.wm.obj_import(filepath=os.path.join(work, "model.obj"))
shutil.rmtree(work, ignore_errors=True)  # everything is in Blender now (no textures to keep)
model = bpy.context.selected_objects[0]
mesh = model.data

# A dark floor just under the model, so the blocks sit on something and cast shadows.
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.001))
floor_mat = bpy.data.materials.new("floor")
floor_mat.diffuse_color = (0.012, 0.015, 0.025, 1)
bsdf = floor_mat.node_tree.nodes.get("Principled BSDF") if floor_mat.node_tree else None
if bsdf is None:
    floor_mat.use_nodes = True
    bsdf = floor_mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = floor_mat.diffuse_color
bsdf.inputs["Roughness"].default_value = 1.0
bpy.context.object.data.materials.append(floor_mat)

# World: the camera sees Cubist's dark background, but the scene is lit by a
# soft grey sky, so faces in shadow keep their colour.
world = bpy.data.worlds.new("cubist")
scene.world = world
if not world.node_tree:
    world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
seen = nodes["Background"]
seen.inputs["Color"].default_value = (*[srgb_to_linear(c) for c in BACKGROUND], 1)
sky = nodes.new("ShaderNodeBackground")
sky.inputs["Color"].default_value = (0.42, 0.44, 0.5, 1)
sky.inputs["Strength"].default_value = 1.0
light_path = nodes.new("ShaderNodeLightPath")
mix = nodes.new("ShaderNodeMixShader")
links.new(light_path.outputs["Is Camera Ray"], mix.inputs["Fac"])
links.new(sky.outputs["Background"], mix.inputs[1])
links.new(seen.outputs["Background"], mix.inputs[2])
links.new(mix.outputs["Shader"], nodes["World Output"].inputs["Surface"])

# Lights: a key sun from above right, and a weaker fill from the other side.
def sun(name, energy, elevation_deg, azimuth_deg):
    light = bpy.data.lights.new(name, "SUN")
    light.energy = energy
    light.angle = math.radians(8)
    obj = bpy.data.objects.new(name, light)
    scene.collection.objects.link(obj)
    obj.rotation_euler = (math.radians(90 - elevation_deg), 0, math.radians(azimuth_deg))
    return obj

sun("key", 2.2, 42, 30)
sun("fill", 0.5, 30, -150)

# Camera matching Cubist's starting view.
cam_data = bpy.data.cameras.new("cubist-camera")
cam_data.sensor_fit = "VERTICAL"
cam_data.angle_y = math.radians(FOV_DEG)
cam = bpy.data.objects.new("cubist-camera", cam_data)
scene.collection.objects.link(cam)
cam.location = yup(*CAMERA_POS)
cam.rotation_euler = (yup(*CAMERA_TARGET) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = WIDTH
scene.render.resolution_y = HEIGHT
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"  # palette colours shown as they are, not tone-mapped
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = os.path.abspath(out_path)
bpy.ops.render.render(write_still=True)

print("CUBIST_RENDER " + json.dumps({
    "faces": len(mesh.polygons),
    "triangles": sum(len(p.vertices) - 2 for p in mesh.polygons),
    "vertices": len(mesh.vertices),
    "materials": sorted(m.name for m in mesh.materials if m),
    "blender": bpy.app.version_string,
    "out": scene.render.filepath,
}))
