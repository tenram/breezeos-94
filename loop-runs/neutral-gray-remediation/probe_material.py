import bpy, json, os
from mathutils import Vector
OUT='/home/brainiac/projects/breezeos-94/assets/blender/out'
bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT,'breezeos94_production_bake.blend'))
obj=bpy.data.objects.get('BakedInPlace_walls')
mat=obj.data.materials[0] if obj and obj.data.materials else None
print(json.dumps({'object':obj.name if obj else None,'material':mat.name if mat else None,'nodes':[(n.type,n.name,getattr(n,'inputs',{}).get('Strength').default_value if n.type=='EMISSION' else None) for n in mat.node_tree.nodes] if mat else None},indent=2))
