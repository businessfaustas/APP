"""
Renders the two metal objects of the app (public/art/flag-metal.webp and tokens-metal.webp) with Blender's Cycles.

    python3.13 -m venv .venv && .venv/bin/pip install bpy pillow
    .venv/bin/python scripts/make-metal-art.py flag  1000 160 /tmp/flag.png
    .venv/bin/python scripts/make-metal-art.py coins 1000 160 /tmp/tokens.png

Arguments: object, size in pixels, samples, output file. Each takes about two minutes on four cores. The result is a transparent PNG:
trim it to its content, centre it on a square with a small margin, scale it to 900 px and save it as WebP (quality 84).
"""
import bpy, math, sys
from mathutils import Vector
which=sys.argv[1]; res=int(sys.argv[2]); spp=int(sys.argv[3]); out=sys.argv[4]
bpy.ops.preferences.addon_enable(module="cycles")
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
s=bpy.context.scene; s.render.engine='CYCLES'
s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.max_bounces=8
s.render.film_transparent=True; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
s.render.threads_mode='FIXED'; s.render.threads=3

def metal(name,col,rough,brush=(1,60,1),bump=.12,aniso=.6,rot=0,radial=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    b=n["Principled BSDF"]; b.inputs["Base Color"].default_value=(*col,1); b.inputs["Metallic"].default_value=1
    b.inputs["Roughness"].default_value=rough; b.inputs["Anisotropic"].default_value=aniso
    tc=n.new("ShaderNodeTexCoord"); mp=n.new("ShaderNodeMapping"); no=n.new("ShaderNodeTexNoise")
    mp.inputs["Scale"].default_value=brush; mp.inputs["Rotation"].default_value=(0,0,rot)
    no.inputs["Scale"].default_value=6; no.inputs["Detail"].default_value=6
    if radial:
        # concentric brushing: noise over the distance from the axis
        sep=n.new("ShaderNodeVectorMath"); sep.operation='LENGTH'
        fl=n.new("ShaderNodeVectorMath"); fl.operation='MULTIPLY'; fl.inputs[1].default_value=(1,1,0)
        l.new(tc.outputs["Object"],fl.inputs[0]); l.new(fl.outputs[0],sep.inputs[0])
        cx=n.new("ShaderNodeCombineXYZ"); l.new(sep.outputs["Value"],cx.inputs[0]); l.new(cx.outputs[0],mp.inputs["Vector"])
    else: l.new(tc.outputs["Object"],mp.inputs["Vector"])
    l.new(mp.outputs["Vector"],no.inputs["Vector"])
    bp=n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value=bump; bp.inputs["Distance"].default_value=.02
    l.new(no.outputs[0],bp.inputs["Height"]); l.new(bp.outputs["Normal"],b.inputs["Normal"])
    rr=n.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value=max(.05,rough-.1); rr.inputs["To Max"].default_value=rough+.12
    l.new(no.outputs[0],rr.inputs["Value"]); l.new(rr.outputs[0],b.inputs["Roughness"])
    return m
BLACK=metal("black",(.045,.042,.043),.33,brush=(1,42,1),bump=.22,aniso=.75,rot=math.radians(35))
BLACK2=metal("black2",(.045,.042,.043),.33,brush=(1,42,1),bump=.22,aniso=.75,rot=math.radians(-40))
COPPER=metal("copper",(1.0,.27,.07),.24,brush=(60,60,1),bump=.05)
EDGE=metal("edge",(.75,.42,.28),.16,bump=0)

def plate(pts,depth,front,bev=.09,rad=.35,name="p"):
    """rounded polygon -> extruded, bevelled solid; caps black, sides copper, bevel polished"""
    P=[Vector((x,y)) for x,y in pts]; n=len(P); ring=[]
    for i in range(n):
        a,b,c=P[i-1],P[i],P[(i+1)%n]
        u=(a-b).normalized(); v=(c-b).normalized()
        ang=u.angle(v); d=min(rad/math.tan(ang/2),(a-b).length*.45,(c-b).length*.45); r=d*math.tan(ang/2)
        bis=(u+v).normalized(); ce=b+bis*(r/math.sin(ang/2)); s0=b+u*d-ce; s1=b+v*d-ce
        a0=math.atan2(s0.y,s0.x); a1=math.atan2(s1.y,s1.x); da=(a1-a0+math.pi)%(2*math.pi)-math.pi
        for k in range(9): t=a0+da*k/8; ring.append((ce.x+r*math.cos(t),ce.y+r*math.sin(t)))
    m=bpy.data.meshes.new(name); N=len(ring)
    vs=[(x,y,depth/2) for x,y in ring]+[(x,y,-depth/2) for x,y in ring]
    fs=[tuple(range(N)),tuple(range(2*N-1,N-1,-1))]+[(i,i+N,(i+1)%N+N,(i+1)%N) for i in range(N)]
    m.from_pydata(vs,[],fs); m.update()
    o=bpy.data.objects.new(name,m); s.collection.objects.link(o)
    for mat in (front,COPPER,EDGE): m.materials.append(mat)
    for i,f in enumerate(m.polygons): f.material_index=0 if i<2 else 1
    bm=o.modifiers.new("b","BEVEL"); bm.width=bev; bm.segments=4; bm.limit_method='ANGLE'; bm.angle_limit=math.radians(50); bm.material=2
    bpy.context.view_layer.objects.active=o
    for f in m.polygons: f.use_smooth=(f.index>1)
    w=o.modifiers.new("w","WEIGHTED_NORMAL"); w.keep_sharp=True
    return o

def area(loc,to,size,power,col,sy=None):
    d=bpy.data.lights.new("a","AREA"); d.energy=power; d.color=col; d.size=size
    if sy: d.shape='RECTANGLE'; d.size_y=sy
    o=bpy.data.objects.new("a",d); s.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False
    return o
w=s.world or bpy.data.worlds.new("w"); s.world=w; w.use_nodes=True
w.node_tree.nodes["Background"].inputs[0].default_value=(.05,.018,.01,1); w.node_tree.nodes["Background"].inputs[1].default_value=.6
cam=bpy.data.cameras.new("c"); co=bpy.data.objects.new("c",cam); s.collection.objects.link(co); s.camera=co
def look(loc,to,lens): co.location=loc; co.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); cam.lens=lens
s.render.resolution_x=s.render.resolution_y=res; s.render.filepath=out
OR=(1,.30,.07); WH=(1,.93,.88)
if which=="flag":
    root=bpy.data.objects.new("root",None); s.collection.objects.link(root)
    D=1.9
    pole=plate([(-4.6,-8.4),(-2.5,-8.4),(-2.5,6.6),(-4.6,6.6)],D,BLACK2)
    up=plate([(-2.05,6.6),(7.6,6.6),(4.75,2.35),(-2.05,2.35)],D,BLACK)
    lo=plate([(-2.05,1.95),(4.75,1.95),(7.6,-2.3),(-2.05,-2.3)],D,BLACK2)
    for o in (pole,up,lo): o.parent=root
    lo.location.z=-.0
    root.rotation_euler=(math.radians(-20),math.radians(-30),math.radians(-6))
    co.location=(-.2,-.2,42); co.rotation_euler=(0,0,0); cam.lens=80
    area((17,3,3),(1,0,-1),12,5200,(1,.36,.1),22)      # copper sides, from the right
    area((2,-17,4),(1,0,-1),16,3200,(1,.33,.08),10)    # undersides
    area((-14,12,9),(-2,3,0),5,1100,WH,12)      # rim, top left
    area((13,10,19),(3,1,0),6,5200,(1,.36,.1),20)   # streak over the cloth
    area((-10,-2,18),(-3,-1,0),4,1700,WH,14)
elif which=="coins":
    import random; random.seed(4)
    def coin(z,dx,dy,rz):
        bpy.ops.mesh.primitive_cylinder_add(vertices=160,radius=4,depth=.92,location=(dx,dy,z)); o=bpy.context.object
        m=o.data
        for mat in (metal("cf",(.035,.034,.036),.3,brush=(9,1,1),bump=.14,radial=True),COPPER,EDGE): m.materials.append(mat)
        for f in m.polygons: f.material_index=0 if abs(f.normal.z)>.9 else 1; f.use_smooth=abs(f.normal.z)<.9
        b=o.modifiers.new("b","BEVEL"); b.width=.1; b.segments=4; b.limit_method='ANGLE'; b.material=2
        o.modifiers.new("w","WEIGHTED_NORMAL").keep_sharp=True
        o.rotation_euler=(0,0,rz); return o
    zs=[i*1.0 for i in range(5)]
    for i,z in enumerate(zs): coin(z,random.uniform(-.22,.22) if i else 0,random.uniform(-.22,.22) if i else 0,i)
    top=zs[-1]+.46
    # raised ring and flag on the top token
    bpy.ops.mesh.primitive_torus_add(major_radius=3.35,minor_radius=.07,major_segments=160,location=(0,0,top)); t=bpy.context.object; t.data.materials.append(EDGE)
    for f in t.data.polygons: f.use_smooth=True
    k=.29
    for pts in ([(-4.6,-7.4),(-2.9,-7.4),(-2.9,6.6),(-4.6,6.6)],[(-2.3,6.6),(7.0,6.6),(4.4,2.1),(7.0,-2.4),(-2.3,-2.4)]):
        o=plate([((x-1.0)*k,(y+.2)*k) for x,y in pts],.34,COPPER,bev=.04,rad=.1); o.location=(0,0,top+.1); 
        o.rotation_euler=(0,0,math.radians(-28))
    # one token leaning on the stack, with the flag on its face
    g=bpy.data.objects.new("g",None); s.collection.objects.link(g)
    c=coin(0,0,0,0); c.parent=g
    bpy.ops.mesh.primitive_torus_add(major_radius=3.35,minor_radius=.07,major_segments=160,location=(0,0,.46)); t2=bpy.context.object; t2.data.materials.append(EDGE); t2.parent=g
    for f in t2.data.polygons: f.use_smooth=True
    for pts in ([(-4.6,-7.4),(-2.9,-7.4),(-2.9,6.6),(-4.6,6.6)],[(-2.3,6.6),(7.0,6.6),(4.4,2.1),(7.0,-2.4),(-2.3,-2.4)]):
        o=plate([((x-1.0)*.27,(y+.2)*.27) for x,y in pts],.36,COPPER,bev=.05,rad=.1); o.location=(0,0,.6); o.parent=g
    g.location=(4.6,-4.6,3.35); g.rotation_euler=(math.radians(66),0,math.radians(30))
    look((7,-34,19),(1.7,-1.5,2.55),78)
    area((15,-6,5),(2,-1,2),9,4200,(1,.36,.1),12)
    area((-13,-2,13),(0,0,3),7,1300,WH,8)
    area((-8,-17,4),(1,-2,1),9,2200,(1,.33,.08))
    area((4,10,14),(0,0,4),6,1600,(1,.5,.25),12)
    area((4,-20,16),(4,-4,3),5,300,WH,3)
bpy.ops.render.render(write_still=True)
