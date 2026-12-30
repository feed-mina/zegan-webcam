"""이미 만들어 둔 블렌더 파일(blender/chick-face.blend)을 불러와, 표정과 조명만 정해 그린다.
  python nano/from_blend.py   →  nano/out/from_blend.png"""
from pathlib import Path
import bpy
HERE = Path(__file__).resolve().parent
bpy.ops.wm.open_mainfile(filepath=str(HERE.parent / 'blender/chick-face.blend'))
MOVES = dict(smileL=1, smileR=1, open=0.7, jaw=0.7, happyR=1, browUpL=0.5)      # 표정 이름 = 섞을 만큼
GLOSS = dict(skin=0.55, eye=0.08, beak=0.35)
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    for key in (o.data.shape_keys.key_blocks if o.data.shape_keys else []): key.value = MOVES.get(key.name, 0)
for m in bpy.data.materials:      # 점마다 칠해 둔 색을 재질에 잇는다
    m.use_nodes = True; n = m.node_tree; paint = n.nodes.new('ShaderNodeVertexColor'); skin = n.nodes['Principled BSDF']
    paint.layer_name = 'Color'; n.links.new(paint.outputs['Color'], skin.inputs['Base Color']); skin.inputs['Roughness'].default_value = GLOSS.get(m.name, 0.5)
s = bpy.context.scene; s.world = s.world or bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.78, 0.86, 1)
def lamp(at, power, size):
    o = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'AREA')); o.data.energy, o.data.size, o.location = power, size, at; s.collection.objects.link(o); look(o)
def look(o):
    c = o.constraints.new('TRACK_TO'); c.target, c.track_axis, c.up_axis = spot, 'TRACK_NEGATIVE_Z', 'UP_Y'
spot = bpy.data.objects.new('spot', None); spot.location = (0, 0, 0.42); s.collection.objects.link(spot)
for row in [((-2, -3, 2.5), 90, 1.5), ((2.5, -2, 0.8), 30, 2)]: lamp(*row)
s.camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.camera.location = (0.9, -3.6, 0.6); s.camera.data.lens = 85; s.collection.objects.link(s.camera); look(s.camera)
s.render.engine, s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'CYCLES', 'CPU', 48, False
s.render.resolution_x = s.render.resolution_y = 640; s.view_settings.view_transform = 'Standard'; s.render.filepath = str(HERE / 'out/from_blend.png'); bpy.ops.render.render(write_still=True)
