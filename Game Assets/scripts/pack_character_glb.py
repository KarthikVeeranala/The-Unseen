"""
Blender 5.2.5 LTS Helper: Pack Mixamo FBX Skin + Animations into One Game-Ready GLB
Usage:
  blender --background --python pack_character_glb.py -- "<folder_with_fbxs>" "<out.glb>" "<mode:player|curse>"
"""
import bpy
import os
import sys

PLAYER_CLIP_MAP = [
    ("breathing", "Idle"),
    ("backward", "WalkBackward"),
    ("walking", "Walk"),
    ("running", "Run"),
    ("picking", "Interact"),
    ("button", "Interact"),
    ("dying", "Collapse"),
    ("knocked", "Collapse"),
    ("getting up", "WakeUp"),
    ("getting_up", "WakeUp"),
    ("step back", "Dodge"),
    ("dodg", "Dodge"),
    ("slash", "ForkStrike"),
    ("swing", "ForkStrike"),
    ("hit", "Hurt"),
    ("reaction", "Hurt"),
    ("spell", "Bind"),
    ("reaching", "Bind"),
    ("surrender", "HandsUp"),
    ("hands up", "HandsUp"),
    ("looking around", "LookAround"),
    ("look around", "LookAround"),
    ("crouch", "Crouch"),
    ("terrified", "Terrified"),
]

CURSE_CLIP_MAP = [
    ("idle", "Curse_Idle"),
    ("walking", "Curse_Stalk"),
    ("attack", "Curse_Attack"),
    ("hit", "Curse_Exposed"),
    ("reaction", "Curse_Exposed"),
    ("death", "Curse_Death"),
    ("dying", "Curse_Death"),
]

def map_clip_name(filename: str, mode: str) -> str:
    low = os.path.splitext(os.path.basename(filename))[0].lower()
    table = CURSE_CLIP_MAP if mode == "curse" else PLAYER_CLIP_MAP
    for key, target in table:
        if key in low:
            return target
    return os.path.splitext(os.path.basename(filename))[0]

def find_skin_fbx(folder: str) -> str:
    fbxs = [f for f in sorted(os.listdir(folder)) if f.lower().endswith(".fbx")]
    for f in fbxs:
        if "idle" in f.lower():
            return os.path.join(folder, f)
    return os.path.join(folder, max(fbxs, key=lambda fn: os.path.getsize(os.path.join(folder, fn))))

def pack_folder(fbx_dir: str, out_glb: str, mode: str = "player"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin_fbx = find_skin_fbx(fbx_dir)
    print(f"[{mode.upper()}] Base skin FBX: {os.path.basename(skin_fbx)}")
    bpy.ops.import_scene.fbx(filepath=skin_fbx)

    armature = next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)
    if not armature:
        raise RuntimeError(f"No Armature found in {skin_fbx}")

    kept_actions = []
    base_name = map_clip_name(skin_fbx, mode)
    if armature.animation_data and armature.animation_data.action:
        act0 = armature.animation_data.action
        act0.name = base_name
        act0.use_fake_user = True
        kept_actions.append(act0)
        armature.animation_data.action = None

    for fname in sorted(os.listdir(fbx_dir)):
        if not fname.lower().endswith(".fbx"):
            continue
        fpath = os.path.join(fbx_dir, fname)
        if os.path.abspath(fpath) == os.path.abspath(skin_fbx):
            continue

        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)
        bpy.ops.import_scene.fbx(filepath=fpath)
        new_objs = [o for o in bpy.data.objects if o not in before_objs]
        new_acts = [a for a in bpy.data.actions if a not in before_acts]

        clip_name = map_clip_name(fname, mode)
        for act in new_acts:
            act.name = clip_name
            act.use_fake_user = True
            kept_actions.append(act)

        for o in new_objs:
            bpy.data.objects.remove(o, do_unlink=True)

    for act in list(bpy.data.actions):
        if act not in kept_actions:
            bpy.data.actions.remove(act)

    if not armature.animation_data:
        armature.animation_data_create()
    for act in kept_actions:
        track = armature.animation_data.nla_tracks.new()
        track.name = act.name
        track.strips.new(act.name, int(act.frame_range[0]), act)

    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass

    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_anim_single_armature=True,
    )
    print(f"EXPORTED {out_glb} with actions: {[a.name for a in kept_actions]}")

if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(argv) < 2:
        raise SystemExit("Pass: <fbx_dir> <out_glb> [player|curse]")
    pack_folder(argv[0], argv[1], argv[2] if len(argv) > 2 else "player")
