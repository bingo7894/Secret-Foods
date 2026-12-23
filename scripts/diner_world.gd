class_name DinerWorld
extends Node3D

const BOOTH_MODEL_PATH := "res://assets/models/prop_diner_booth.glb"
const CRATE_MODEL_PATH := "res://assets/models/prop_starter_crate.glb"
const PROCESSOR_MODEL_PATH := "res://assets/models/prop_meat_processor.glb"
const CHOP_MODEL_PATH := "res://assets/models/prop_chop_station.glb"
const GRILL_MODEL_PATH := "res://assets/models/prop_grill_station.glb"
const INCINERATOR_MODEL_PATH := "res://assets/models/prop_incinerator.glb"
const DUMPSTER_MODEL_PATH := "res://assets/models/prop_dumpster.glb"
const STALL_MODEL_PATH := "res://assets/models/prop_restroom_stall.glb"
const SINK_MODEL_PATH := "res://assets/models/prop_restroom_sink.glb"
const SODA_MACHINE_MODEL_PATH := "res://assets/models/prop_soda_machine.glb"
const WET_SIGN_MODEL_PATH := "res://assets/models/prop_wet_sign.glb"
const RADIO_MODEL_PATH := "res://assets/models/prop_radio.glb"

const OUTLINE_COLOR := Color("#4A2E1B")
const PROCESS_DURATION := 2.2
const MAX_SODA_USES := 3
const WET_SIGN_DOCK_POS := Vector3(-3.30, 0.0, -0.38)
const WET_SIGN_DEPLOY_POS := Vector3(-4.20, 0.0, -0.76)
const WET_SIGN_DURATION := 9.0
const RADIO_POS := Vector3(2.05, 0.0, 2.35)
const RADIO_DURATION := 8.0

# Exact doorway-safe navigation spots shared with AlienCustomer!
const ENTRANCE_POS := Vector3(-1.8, 0.0, 3.85)
const RESTROOM_DOOR := Vector3(-4.2, 0.0, -0.80)
const RESTROOM_SPOT := Vector3(-4.85, 0.0, -2.75)
const ALLEY_SIDE_DOOR := Vector3(2.60, 0.0, 0.85)
const ALLEY_BACK_DOOR := Vector3(2.60, 0.0, -2.75)
const SMOKING_SPOT := Vector3(4.85, 0.0, -1.05)

const TABLE_CENTERS: Array[Vector3] = [
	Vector3(-4.5, 0.0, 1.40),
	Vector3(-1.8, 0.0, 1.40),
	Vector3( 0.85, 0.0, 1.40),
]
const TABLE_APPROACH: Array[Vector3] = [
	Vector3(-4.08, 0.0, 2.15),
	Vector3(-1.38, 0.0, 2.15),
	Vector3( 1.27, 0.0, 2.15),
]
const TABLE_SEATS: Array[Vector3] = [
	Vector3(-4.08, 0.20, 1.40),
	Vector3(-1.38, 0.20, 1.40),
	Vector3( 1.27, 0.20, 1.40),
]

var stations: Array = []  # Array of Dictionary {id, kind, pos, node, item, progress, bar_mesh, processing_species, label_node}
var hide_spots: Array = []  # Array of Dictionary {id, name, pos, node, lid_node, label_node, hidden_body}
var soda_uses_left: int = MAX_SODA_USES
var wet_sign_timer: float = 0.0
var radio_timer: float = 0.0

var _sound: DinerSound = null
var _wet_sign_node: Node3D = null
var _wet_sign_label: Label3D = null
var _radio_node: Node3D = null
var _radio_label: Label3D = null
static var _outline_mat: StandardMaterial3D = null


func _ready() -> void:
	_sound = get_parent().get_node_or_null("DinerSound") as DinerSound
	_build_floors()
	_build_cutaway_walls()
	_build_dining_booths()
	_build_restroom_props()
	_build_smoking_alley_props()
	_build_kitchen_stations()
	_build_phase_a_props()
	_build_diner_dressings()


func is_secluded_spot(pos: Vector3) -> bool:
	# Restroom (NW) or Smoking Alley (East exterior)
	var in_restroom := pos.x < -2.45 and pos.z < -0.85
	var in_alley := pos.x > 2.65
	return in_restroom or in_alley


func is_restroom_blocked() -> bool:
	return wet_sign_timer > 0.0


func is_radio_playing() -> bool:
	return radio_timer > 0.0


func is_near_wet_sign(world_pos: Vector3, max_dist: float = 1.55) -> bool:
	if _wet_sign_node == null:
		return false
	var p2 := Vector2(world_pos.x, world_pos.z)
	var s2 := Vector2(_wet_sign_node.global_position.x, _wet_sign_node.global_position.z)
	return p2.distance_to(s2) < max_dist


func is_near_radio(world_pos: Vector3, max_dist: float = 1.55) -> bool:
	if _radio_node == null:
		return false
	var p2 := Vector2(world_pos.x, world_pos.z)
	var r2 := Vector2(_radio_node.global_position.x, _radio_node.global_position.z)
	return p2.distance_to(r2) < max_dist


func deploy_wet_sign() -> bool:
	if _wet_sign_node == null or wet_sign_timer > 0.0:
		return false
	wet_sign_timer = WET_SIGN_DURATION
	_wet_sign_node.position = WET_SIGN_DEPLOY_POS
	if _wet_sign_label:
		_wet_sign_label.text = "BLOCKED! (%.0fs)" % wet_sign_timer
		_wet_sign_label.modulate = Color("#FF6A4E")
	if _sound:
		_sound.play_sign()
	return true


func toggle_radio() -> bool:
	if _radio_node == null:
		return false
	if radio_timer > 0.0:
		radio_timer = 0.0
		_radio_node.scale = Vector3.ONE
		if _radio_label:
			_radio_label.text = "RADIO [E] LURE BOAR"
			_radio_label.modulate = Color("#7AE0FF")
		if _sound:
			_sound.play_sign()
		return false
	radio_timer = RADIO_DURATION
	if _radio_label:
		_radio_label.text = "♫ LURING BOARS! (%.0fs)" % radio_timer
		_radio_label.modulate = Color("#FFD23F")
	if _sound:
		_sound.play_radio()
	return true


func dispense_lure_soda() -> ItemEntity:
	if soda_uses_left <= 0:
		return null
	soda_uses_left -= 1
	_refresh_soda_label()
	if _sound:
		_sound.play_soda()
	var cup := ItemEntity.new()
	cup.setup(ItemEntity.ItemKind.LURE_SODA)
	return cup


func _refresh_soda_label() -> void:
	for st_var in stations:
		var st: Dictionary = st_var
		if str(st["id"]) == "soda_machine":
			if soda_uses_left > 0:
				st["title"] = "CHILI SODA (%d)" % soda_uses_left
				st["prompt"] = "CHILI SODA (%d/%d) [E]" % [soda_uses_left, MAX_SODA_USES]
			else:
				st["title"] = "SODA EMPTY"
				st["prompt"] = "SODA EMPTY"


func _process(delta: float) -> void:
	for st_var in stations:
		var st: Dictionary = st_var
		var kind := str(st["kind"])
		var item: ItemEntity = st["item"]
		var bar: MeshInstance3D = st["bar_mesh"]
		if kind == "grill" and item != null and is_instance_valid(item):
			var prog := float(st["progress"]) + delta
			st["progress"] = prog
			if item.is_prepped_meat():
				var ratio := clampf(prog / 3.5, 0.0, 1.0)
				_update_station_bar(bar, ratio, Color("#FFD23F") if ratio < 1.0 else Color("#5CE66E"))
				if prog >= 3.5:
					var cooked_kind := ItemEntity.ItemKind.DISH_BOAR_STEAK if item.kind == ItemEntity.ItemKind.PREPPED_BOAR else ItemEntity.ItemKind.DISH_DEER_BURGER
					item.setup(cooked_kind)
					st["progress"] = 0.0
					if _sound:
						_sound.play_serve()
			elif item.is_cooked_dish():
				var burn_ratio := clampf(prog / 11.0, 0.0, 1.0)
				_update_station_bar(bar, burn_ratio, Color("#5CE66E") if burn_ratio < 0.65 else Color("#FF5A4E"))
				if prog >= 11.0:
					item.setup(ItemEntity.ItemKind.BURNT_DISH)
					st["progress"] = 0.0
					if _sound:
						_sound.play_alert()
			else:
				_update_station_bar(bar, 0.0, Color.WHITE)
		elif kind == "processor" and int(st["processing_species"]) >= 0:
			var prog_p := float(st["progress"]) + delta
			st["progress"] = prog_p
			var ratio_p := clampf(prog_p / PROCESS_DURATION, 0.0, 1.0)
			_update_station_bar(bar, ratio_p, Color("#FF9B3D") if ratio_p < 1.0 else Color("#5CE66E"))
			var st_node := st["node"] as Node3D
			var wobble := sin(Time.get_ticks_msec() * 0.038) * 0.08
			st_node.scale = Vector3(1.0 + wobble, 1.0 - wobble, 1.0 + wobble)
			if prog_p >= PROCESS_DURATION:
				st_node.scale = Vector3.ONE
				st["progress"] = 0.0
				var sp_int := int(st["processing_species"])
				var meat_kind := ItemEntity.ItemKind.RAW_BOAR if sp_int == AlienCustomer.Species.BOAR else ItemEntity.ItemKind.RAW_DEER
				var meat := ItemEntity.new()
				meat.setup(meat_kind)
				meat.set_label_visible(false)
				st_node.add_child(meat)
				meat.position = Vector3(0.0, 0.96, 0.0)
				st["item"] = meat
				st["processing_species"] = -1
				st["prompt"] = "MEAT PROCESSOR [E]"
				if _sound:
					_sound.play_serve()
				var gm := get_parent().get_node_or_null("DinerGameManager") as DinerGameManager
				if gm:
					gm.spawn_popup(st_node.global_position + Vector3(0.0, 1.55, 0.0), "FRESH MEAT READY!", Color("#5CE66E"))
		elif bar:
			_update_station_bar(bar, 0.0, Color.WHITE)

	# Wet floor sign timer
	if wet_sign_timer > 0.0:
		wet_sign_timer = maxf(0.0, wet_sign_timer - delta)
		if _wet_sign_label:
			if wet_sign_timer > 0.0:
				_wet_sign_label.text = "BLOCKED! (%.0fs)" % ceil(wet_sign_timer)
			else:
				if _wet_sign_node:
					_wet_sign_node.position = WET_SIGN_DOCK_POS
				_wet_sign_label.text = "WET SIGN [E] BLOCK"
				_wet_sign_label.modulate = Color("#FFD23F")

	# Squeaky diner radio timer & bouncy cartoon animation
	if radio_timer > 0.0:
		radio_timer = maxf(0.0, radio_timer - delta)
		if _radio_node:
			var beat := absf(sin(Time.get_ticks_msec() * 0.018)) * 0.09
			_radio_node.scale = Vector3(1.0 + beat * 0.6, 1.0 - beat * 0.4, 1.0 + beat * 0.6)
		if _radio_label:
			if radio_timer > 0.0:
				_radio_label.text = "♫ LURING BOARS! (%.0fs)" % ceil(radio_timer)
			else:
				if _radio_node:
					_radio_node.scale = Vector3.ONE
				_radio_label.text = "RADIO [E] LURE BOAR"
				_radio_label.modulate = Color("#7AE0FF")

	# Gently jiggle lids/doors on occupied hiding spots for cartoon comedy feedback
	var t_ms := float(Time.get_ticks_msec()) * 0.001
	var chef_positions: Array[Vector2] = []
	var parent_node := get_parent()
	if parent_node:
		for ch in parent_node.get_children():
			if ch is ChefController:
				var cp := (ch as Node3D).global_position
				chef_positions.append(Vector2(cp.x, cp.z))

	# Always-on short titles + bright gold contextual [E] upgrade when Chef is nearby or busy!
	for st_var in stations:
		var st: Dictionary = st_var
		var lbl_s: Label3D = st["label_node"]
		if lbl_s == null:
			continue
		var sp: Vector3 = st["pos"]
		var st_kind := str(st["kind"])
		var st_it: ItemEntity = st["item"]
		var has_item := (st_it != null and is_instance_valid(st_it))
		var processing := (int(st["processing_species"]) >= 0)
		var busy := processing or (st_kind == "grill" and has_item)
		var near := _is_any_chef_near(chef_positions, sp, 1.58)
		lbl_s.visible = true
		if near or busy:
			var dynamic_text := str(st["prompt"])
			if processing:
				dynamic_text = "PROCESSING..."
			elif st_kind == "chop" and has_item:
				dynamic_text = "[E] CHOP MEAT!" if st_it.is_raw_meat() else "[E] TAKE %s" % st_it.get_display_name()
			elif (st_kind == "crate" or st_kind == "processor" or st_kind == "grill") and has_item:
				dynamic_text = "[E] TAKE %s" % st_it.get_display_name()
			lbl_s.text = dynamic_text
			lbl_s.scale = Vector3.ONE
			lbl_s.modulate = Color("#5CE66E") if (has_item and st_it.is_cooked_dish()) else Color("#FFD23F")
			lbl_s.modulate.a = 1.0
		else:
			lbl_s.text = str(st["title"])
			lbl_s.scale = Vector3(0.86, 0.86, 0.86)
			lbl_s.modulate = Color(1.0, 0.96, 0.88, 0.76)

	for spot_var in hide_spots:
		var spot: Dictionary = spot_var
		var lid := spot["lid_node"] as Node3D
		var hb: KnockedOutBody = spot["hidden_body"]
		var occupied := (hb != null and is_instance_valid(hb))
		var lbl_h: Label3D = spot["label_node"]
		if lbl_h:
			var hp: Vector3 = spot["pos"]
			var near_h := _is_any_chef_near(chef_positions, hp, 2.25)
			lbl_h.visible = true
			if near_h or occupied:
				lbl_h.text = "%s: HIDDEN! [E] TAKE" % str(spot["name"]) if occupied else "%s [E] HIDE" % str(spot["name"])
				lbl_h.scale = Vector3.ONE
				lbl_h.modulate = Color("#7AE0FF") if occupied else Color("#FFD23F")
				lbl_h.modulate.a = 1.0
			else:
				lbl_h.text = str(spot["name"])
				lbl_h.scale = Vector3(0.86, 0.86, 0.86)
				lbl_h.modulate = Color(1.0, 0.96, 0.88, 0.76)
		if lid == null:
			continue
		if occupied:
			var burst := maxf(0.0, sin(t_ms * 2.4))
			lid.rotation_degrees.z = sin(t_ms * 28.0) * 6.0 * burst
		else:
			lid.rotation_degrees.z = 0.0

	if _wet_sign_label and _wet_sign_node:
		_wet_sign_label.visible = true
		var near_ws := _is_any_chef_near(chef_positions, _wet_sign_node.global_position, 2.05)
		if wet_sign_timer > 0.0:
			_wet_sign_label.scale = Vector3.ONE
			_wet_sign_label.modulate = Color("#FF6A4E")
		elif near_ws:
			_wet_sign_label.text = "WET SIGN [E] BLOCK"
			_wet_sign_label.scale = Vector3.ONE
			_wet_sign_label.modulate = Color("#FFD23F")
		else:
			_wet_sign_label.text = "WET SIGN"
			_wet_sign_label.scale = Vector3(0.85, 0.85, 0.85)
			_wet_sign_label.modulate = Color(1.0, 0.94, 0.70, 0.76)

	if _radio_label and _radio_node:
		_radio_label.visible = true
		var near_rd := _is_any_chef_near(chef_positions, _radio_node.global_position, 2.05)
		if radio_timer > 0.0:
			_radio_label.scale = Vector3.ONE
			_radio_label.modulate = Color("#FFD23F")
		elif near_rd:
			_radio_label.text = "RADIO [E] LURE BOAR"
			_radio_label.scale = Vector3.ONE
			_radio_label.modulate = Color("#7AE0FF")
		else:
			_radio_label.text = "RADIO"
			_radio_label.scale = Vector3(0.85, 0.85, 0.85)
			_radio_label.modulate = Color(0.75, 0.94, 1.0, 0.76)


func _is_any_chef_near(chef_positions: Array[Vector2], target_pos: Vector3, radius: float) -> bool:
	var tp := Vector2(target_pos.x, target_pos.z)
	for cp: Vector2 in chef_positions:
		if cp.distance_to(tp) <= radius:
			return true
	return false


func _update_station_bar(bar: MeshInstance3D, ratio: float, col: Color) -> void:
	if bar == null:
		return
	bar.visible = ratio > 0.01
	bar.scale = Vector3(maxf(0.05, ratio), 1.0, 1.0)
	var m := bar.material_override as StandardMaterial3D
	if m:
		m.albedo_color = col


func find_nearest_station(world_pos: Vector3, max_dist: float = 1.45) -> Dictionary:
	var best: Dictionary = {}
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for st_var in stations:
		var st: Dictionary = st_var
		var sp: Vector3 = st["pos"]
		var d := p2.distance_to(Vector2(sp.x, sp.z))
		if d < best_d:
			best_d = d
			best = st
	return best


func find_nearest_hide_spot(world_pos: Vector3, max_dist: float = 1.80) -> Dictionary:
	var best: Dictionary = {}
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for spot_var in hide_spots:
		var spot: Dictionary = spot_var
		var sp: Vector3 = spot["pos"]
		var d := p2.distance_to(Vector2(sp.x, sp.z))
		if d < best_d:
			best_d = d
			best = spot
	return best


func start_processing_body(st: Dictionary, body: KnockedOutBody) -> bool:
	if st.is_empty() or body == null or not is_instance_valid(body):
		return false
	if str(st["kind"]) != "processor":
		return false
	if st["item"] != null and is_instance_valid(st["item"]):
		return false
	if int(st["processing_species"]) >= 0:
		return false
	st["processing_species"] = int(body.species)
	st["progress"] = 0.0
	var lbl: Label3D = st["label_node"]
	if lbl:
		lbl.text = "PROCESSING..."
	if _sound:
		_sound.play_grind()
	return true


func stash_body_in_spot(spot: Dictionary, body: KnockedOutBody) -> bool:
	if spot.is_empty() or body == null or not is_instance_valid(body):
		return false
	var existing: KnockedOutBody = spot["hidden_body"]
	if existing != null and is_instance_valid(existing):
		return false
	if body.get_parent() != null:
		body.get_parent().remove_child(body)
	var spot_node := spot["node"] as Node3D
	spot_node.add_child(body)
	body.position = Vector3.ZERO
	body.rotation = Vector3.ZERO
	body.set_hidden(true)
	spot["hidden_body"] = body
	var lbl: Label3D = spot["label_node"]
	if lbl:
		lbl.text = "%s: HIDDEN! [E] TAKE" % str(spot["name"])
		lbl.modulate = Color("#7AE0FF")
	if _sound:
		_sound.play_hide()
	return true


func retrieve_body_from_spot(spot: Dictionary) -> KnockedOutBody:
	if spot.is_empty():
		return null
	var body: KnockedOutBody = spot["hidden_body"]
	if body == null or not is_instance_valid(body):
		spot["hidden_body"] = null
		return null
	spot["hidden_body"] = null
	body.set_hidden(false)
	var lbl: Label3D = spot["label_node"]
	if lbl:
		lbl.text = "%s [E] HIDE" % str(spot["name"])
		lbl.modulate = Color("#FFF8E8")
	if _sound:
		_sound.play_hide()
	return body


func reset_starter_crate() -> void:
	for st_var in stations:
		var st: Dictionary = st_var
		if st["item"] != null and is_instance_valid(st["item"]):
			(st["item"] as Node).queue_free()
		st["item"] = null
		st["progress"] = 0.0
		st["processing_species"] = -1
		var st_node := st["node"] as Node3D
		if st_node:
			st_node.scale = Vector3.ONE
		if str(st["id"]) == "processor":
			st["prompt"] = "MEAT PROCESSOR [E]"
		if str(st["id"]) == "crate_starter":
			var starter := ItemEntity.new()
			starter.setup(ItemEntity.ItemKind.RAW_BOAR)
			starter.set_label_visible(false)
			st_node.add_child(starter)
			starter.position = Vector3(0.0, 0.90, 0.0)
			st["item"] = starter

	soda_uses_left = MAX_SODA_USES
	_refresh_soda_label()

	wet_sign_timer = 0.0
	if _wet_sign_node:
		_wet_sign_node.position = WET_SIGN_DOCK_POS
	if _wet_sign_label:
		_wet_sign_label.text = "WET SIGN [E] BLOCK"
		_wet_sign_label.modulate = Color("#FFD23F")

	radio_timer = 0.0
	if _radio_node:
		_radio_node.scale = Vector3.ONE
	if _radio_label:
		_radio_label.text = "RADIO [E] LURE BOAR"
		_radio_label.modulate = Color("#7AE0FF")

	for spot_var in hide_spots:
		var spot: Dictionary = spot_var
		spot["hidden_body"] = null
		var lid := spot["lid_node"] as Node3D
		if lid:
			lid.rotation_degrees.z = 0.0
		var lbl: Label3D = spot["label_node"]
		if lbl:
			lbl.text = "%s [E] HIDE" % str(spot["name"])
			lbl.modulate = Color("#FFF8E8")


func _make_mat(col: Color, rough: float = 0.72, unshaded: bool = false, emit_e: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	if emit_e > 0.0:
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = emit_e
	return m


func _apply_toon_outline(node: Node) -> void:
	if _outline_mat == null:
		_outline_mat = StandardMaterial3D.new()
		_outline_mat.cull_mode = BaseMaterial3D.CULL_FRONT
		_outline_mat.grow = true
		_outline_mat.grow_amount = 0.015
		_outline_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_outline_mat.albedo_color = OUTLINE_COLOR
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is StandardMaterial3D:
					var cloned := mat.duplicate() as StandardMaterial3D
					if not cloned.emission_enabled:
						cloned.next_pass = _outline_mat
					mi.set_surface_override_material(s, cloned)
	for ch in node.get_children():
		_apply_toon_outline(ch)


func _load_prop(path: String, fallback_size: Vector3, fallback_col: Color) -> Node3D:
	if ResourceLoader.exists(path):
		var sc: PackedScene = load(path)
		if sc:
			var inst := sc.instantiate() as Node3D
			_apply_toon_outline(inst)
			return inst
	var fb := Node3D.new()
	_add_box(fb, Vector3(0.0, fallback_size.y * 0.5, 0.0), fallback_size, _make_mat(fallback_col, 0.62))
	return fb


func _find_child_node_containing(root_node: Node, needle: String) -> Node3D:
	var low := needle.to_lower()
	for ch in root_node.get_children():
		if low in ch.name.to_lower() and ch is Node3D:
			return ch as Node3D
		var nested := _find_child_node_containing(ch, needle)
		if nested != null:
			return nested
	return null


func _add_box(parent: Node3D, pos: Vector3, size: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = pos
	mi.material_override = mat
	parent.add_child(mi)
	return mi


func _add_prop_collider(pos: Vector3, size: Vector3) -> StaticBody3D:
	# Layer 1 (World) ONLY so waist-high props block movement without blocking Layer 2 eye-level Vision Cones!
	var body := StaticBody3D.new()
	body.collision_layer = 1
	body.collision_mask = 0
	body.position = pos
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	cs.position = Vector3(0.0, size.y * 0.5, 0.0)
	body.add_child(cs)
	add_child(body)
	return body


func _add_wall(pos: Vector3, size: Vector3, mat: Material, cap_mat: Material = null, visual_height: float = -1.0) -> void:
	# Layer 1 (World) | Layer 2 (VisionWall) = 3 -> blocks BOTH movement AND alien raycast vision!
	# Keep CollisionShape3D at full height so raycasts stay occluded even when cutaway visuals are lowered.
	var body := StaticBody3D.new()
	body.collision_layer = 3
	body.collision_mask = 0
	body.position = pos
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	body.add_child(cs)
	var vh := visual_height if visual_height > 0.0 else size.y
	var vy := (vh - size.y) * 0.5
	_add_box(body, Vector3(0.0, vy, 0.0), Vector3(size.x, vh, size.z), mat)
	if cap_mat != null:
		_add_box(body, Vector3(0.0, vy + vh * 0.5 + 0.03, 0.0), Vector3(size.x + 0.04, 0.06, size.z + 0.04), cap_mat)
	add_child(body)


func _build_floors() -> void:
	# Rich evening pine lawn framing the lit cutaway diner!
	_add_box(self, Vector3(0.0, -0.14, 0.0), Vector3(38.0, 0.10, 34.0), _make_mat(Color("#263B32"), 0.94))
	# Dark wood diner foundation deck underneath rooms for strong diorama framing
	_add_box(self, Vector3(0.0, -0.09, -0.15), Vector3(14.2, 0.08, 10.2), _make_mat(Color("#3E291C"), 0.85))
	# Front dark asphalt street strip with dashed warm center lines
	_add_box(self, Vector3(0.0, -0.10, 7.4), Vector3(36.0, 0.09, 5.5), _make_mat(Color("#252830"), 0.92))
	var road_line_m := _make_mat(Color("#D8B86A"), 0.72)
	for i in range(9):
		_add_box(self, Vector3(-12.0 + float(i) * 3.0, -0.05, 7.4), Vector3(1.5, 0.02, 0.16), road_line_m)

	# Dining Room (Rich Honey-Oak & Caramel — zero white glare!)
	var honey := _make_mat(Color("#C2A074"), 0.68)
	var caramel := _make_mat(Color("#96724C"), 0.68)
	for ix in range(9):
		for iz in range(5):
			var cx := -6.0 + float(ix)
			var cz := -0.3 + float(iz)
			_add_box(self, Vector3(cx, -0.05, cz), Vector3(1.0, 0.10, 1.0), honey if (ix + iz) % 2 == 0 else caramel)

	# Restroom (Soft Slate-Blue & Muted Periwinkle)
	var slate := _make_mat(Color("#6692AE"), 0.56)
	var peri := _make_mat(Color("#93B0C2"), 0.56)
	for ix in range(4):
		for iz in range(4):
			_add_box(self, Vector3(-6.0 + float(ix), -0.05, -4.0 + float(iz)), Vector3(1.0, 0.10, 1.0), slate if (ix + iz) % 2 == 0 else peri)

	# Kitchen (Rich Terracotta & Warm Sandstone)
	var terra := _make_mat(Color("#9C4E35"), 0.68)
	var sand := _make_mat(Color("#BE966E"), 0.68)
	for ix in range(5):
		for iz in range(4):
			_add_box(self, Vector3(-2.0 + float(ix), -0.05, -4.0 + float(iz)), Vector3(1.0, 0.10, 1.0), terra if (ix + iz) % 2 == 0 else sand)

	# Smoking Alley (Deep Dusk Cobblestone)
	_add_box(self, Vector3(4.5, -0.06, -0.15), Vector3(3.9, 0.10, 8.9), _make_mat(Color("#3B3A44"), 0.88))
	# Welcome Mat at Front Door
	_add_box(self, Vector3(-1.8, 0.01, 4.0), Vector3(1.6, 0.025, 0.65), _make_mat(Color("#B83A30"), 0.80))


func _build_cutaway_walls() -> void:
	var wall_m := _make_mat(Color("#D4BA98"), 0.78)
	var brick_m := _make_mat(Color("#8F4133"), 0.84)
	var trim_m := _make_mat(Color("#5C3A26"), 0.72)
	var cap_m := _make_mat(Color("#472A19"), 0.66)

	# Back exterior wall (full height frames the diorama cleanly)
	_add_wall(Vector3(-2.0, 0.65, -4.55), Vector3(9.4, 1.30, 0.28), wall_m, cap_m)
	# Left exterior wall
	_add_wall(Vector3(-6.55, 0.65, -0.15), Vector3(0.28, 1.30, 9.0), wall_m, cap_m, 0.92)
	# Front cutaway wall with Entrance Door gap at x in [-2.6, -1.0] (low cutaway for sightlines!)
	_add_wall(Vector3(-4.60, 0.42, 4.25), Vector3(3.95, 0.84, 0.24), wall_m, cap_m, 0.44)
	_add_wall(Vector3( 0.85, 0.42, 4.25), Vector3(3.75, 0.84, 0.24), wall_m, cap_m, 0.44)

	# Restroom / Kitchen Divider (tall physics/vision layer = 3, slightly lower crisp visual)
	_add_wall(Vector3(-2.45, 0.68, -2.70), Vector3(0.26, 1.36, 3.70), wall_m, cap_m, 1.12)

	# Restroom Front Wall with doorway gap at x in [-4.9, -3.5]
	_add_wall(Vector3(-5.72, 0.68, -0.80), Vector3(1.60, 1.36, 0.26), wall_m, cap_m, 0.72)
	_add_wall(Vector3(-2.98, 0.68, -0.80), Vector3(1.10, 1.36, 0.26), wall_m, cap_m, 0.72)

	# Kitchen / Dining Service Wall with doorway gap at x in [1.05, 2.35] (LOW 0.56m visual so Chef & Processor shine!)
	_add_wall(Vector3(-0.70, 0.56, -0.80), Vector3(3.55, 1.12, 0.28), trim_m, cap_m, 0.56)

	# Exterior Brick Wall separating Diner from Smoking Alley!
	# Two doorway gaps: Back Kitchen Door z in [-3.4, -2.1], Side Dining Door z in [0.15, 1.55]
	_add_wall(Vector3(2.60, 0.72, -3.98), Vector3(0.30, 1.44, 1.15), brick_m, cap_m, 1.15)
	_add_wall(Vector3(2.60, 0.72, -0.98), Vector3(0.30, 1.44, 2.25), brick_m, cap_m, 1.05)
	_add_wall(Vector3(2.60, 0.72,  2.95), Vector3(0.30, 1.44, 2.75), brick_m, cap_m, 0.72)

	# Outer Alley fence (low cutaway)
	_add_wall(Vector3(6.45, 0.55, -0.15), Vector3(0.26, 1.10, 9.0), brick_m, cap_m, 0.62)

	# Crisp High-Contrast Overhead Room Signs (clear of top HUD cards!)
	_add_sign(Vector3(-4.5, 1.42, -4.18), "RESTROOM", Color("#7AE0FF"), self, 28, 10)
	_add_sign(Vector3(-0.1, 1.42, -4.18), "KITCHEN", Color("#FFD23F"), self, 28, 10)
	_add_sign(Vector3( 4.6, 1.48, -4.20), "SMOKE BREAK", Color("#FF74B8"), self, 28, 10)
	_add_sign(Vector3(-1.8, 0.92,  4.40), "EXIT / ENTRY", Color("#FFF3D6"), self, 26, 9)


func _build_dining_booths() -> void:
	for i in range(TABLE_CENTERS.size()):
		var pos := TABLE_CENTERS[i]
		var booth := _load_prop(BOOTH_MODEL_PATH, Vector3(0.9, 0.8, 1.0), Color("#D94343"))
		booth.position = pos
		booth.scale = Vector3(0.76, 0.88, 0.84)
		add_child(booth)

		# Full-booth solid collider covering both red benches and center table!
		_add_prop_collider(pos, Vector3(1.34, 0.85, 0.82))


func _build_restroom_props() -> void:
	# Sky-blue Restroom Stall booth (Body Hiding Spot!)
	var stall_node := Node3D.new()
	stall_node.name = "HideSpot_RestroomStall"
	stall_node.position = Vector3(-5.85, 0.0, -3.45)
	add_child(stall_node)
	_add_prop_collider(Vector3(-5.85, 0.0, -3.45), Vector3(0.96, 1.15, 1.06))

	var stall_mesh := _load_prop(STALL_MODEL_PATH, Vector3(1.0, 1.15, 1.15), Color("#5CAED6"))
	stall_node.add_child(stall_mesh)

	var door_node := _find_child_node_containing(stall_mesh, "Stall_Door")
	if door_node == null:
		door_node = Node3D.new()
		door_node.position = Vector3(0.0, 0.58, 0.56)
		stall_node.add_child(door_node)
		_add_box(door_node, Vector3.ZERO, Vector3(0.92, 0.98, 0.08), _make_mat(Color("#7DC7EA"), 0.55))

	var stall_lbl := _add_sign(Vector3(0.0, 1.62, 0.15), "STALL", Color("#FFF8E8"), stall_node, 28, 10)
	hide_spots.append({
		"id": "restroom_hide",
		"name": "STALL",
		"pos": Vector3(-5.85, 0.0, -3.45),
		"node": stall_node,
		"lid_node": door_node,
		"label_node": stall_lbl,
		"hidden_body": null,
	})

	# Restroom Sink + Mirror
	var sink := _load_prop(SINK_MODEL_PATH, Vector3(0.76, 0.84, 0.48), Color("#FFFFFF"))
	sink.position = Vector3(-3.35, 0.0, -4.05)
	add_child(sink)
	_add_prop_collider(Vector3(-3.35, 0.0, -4.05), Vector3(0.74, 0.95, 0.48))


func _build_smoking_alley_props() -> void:
	# Green Alley Dumpster (Body Hiding Spot!)
	var dump_node := Node3D.new()
	dump_node.name = "HideSpot_AlleyDumpster"
	dump_node.position = Vector3(5.60, 0.0, -3.65)
	add_child(dump_node)
	_add_prop_collider(Vector3(5.60, 0.0, -3.65), Vector3(1.22, 1.00, 0.84))

	var dump_mesh := _load_prop(DUMPSTER_MODEL_PATH, Vector3(1.25, 0.96, 0.85), Color("#3F7D4C"))
	dump_node.add_child(dump_mesh)

	var lid_node := _find_child_node_containing(dump_mesh, "Dumpster_Lid")
	if lid_node == null:
		lid_node = Node3D.new()
		lid_node.position = Vector3(0.0, 0.96, 0.0)
		dump_node.add_child(lid_node)
		_add_box(lid_node, Vector3.ZERO, Vector3(1.28, 0.12, 0.88), _make_mat(Color("#2D5235"), 0.65))

	var dump_lbl := _add_sign(Vector3(0.0, 1.62, 0.0), "DUMPSTER", Color("#FFF8E8"), dump_node, 28, 10)
	hide_spots.append({
		"id": "dumpster_hide",
		"name": "DUMPSTER",
		"pos": Vector3(5.60, 0.0, -3.65),
		"node": dump_node,
		"lid_node": lid_node,
		"label_node": dump_lbl,
		"hidden_body": null,
	})

	# Glowing retro streetlamp + warm pool light
	_add_box(self, Vector3(5.85, 1.25, -1.05), Vector3(0.10, 2.50, 0.10), _make_mat(Color("#2E2C33"), 0.5))
	_add_prop_collider(Vector3(5.85, 0.0, -1.05), Vector3(0.22, 1.50, 0.22))
	var lamp := MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 0.22
	sp.height = 0.44
	lamp.mesh = sp
	lamp.position = Vector3(5.85, 2.55, -1.05)
	lamp.material_override = _make_mat(Color("#FFD23F"), 0.25, true, 1.8)
	add_child(lamp)
	var alley_light := OmniLight3D.new()
	alley_light.position = Vector3(5.65, 2.15, -1.05)
	alley_light.light_color = Color("#FFD57A")
	alley_light.omni_range = 5.0
	alley_light.light_energy = 0.85
	add_child(alley_light)

	# Ash tray barrel beside smoking spot
	_add_box(self, Vector3(5.45, 0.36, -0.35), Vector3(0.32, 0.72, 0.32), _make_mat(Color("#7A4929"), 0.68))
	_add_prop_collider(Vector3(5.45, 0.0, -0.35), Vector3(0.34, 0.80, 0.34))


func _build_kitchen_stations() -> void:
	_add_station("crate_starter", "crate", Vector3(-1.60, 0.0, -1.55), "START MEAT", "START MEAT [E]", Color("#C49A5A"), CRATE_MODEL_PATH)
	_add_station("processor", "processor", Vector3(0.15, 0.0, -1.55), "PROCESSOR", "MEAT PROCESSOR [E]", Color("#B5BFC7"), PROCESSOR_MODEL_PATH)
	_add_station("chop_board", "chop", Vector3(-1.55, 0.0, -3.65), "CHOP BOARD", "CHOP BOARD [E]", Color("#E8CFA6"), CHOP_MODEL_PATH)
	_add_station("grill_1", "grill", Vector3(-0.25, 0.0, -3.65), "GRILL 1", "GRILL 1 [E]", Color("#3B3A42"), GRILL_MODEL_PATH)
	_add_station("grill_2", "grill", Vector3( 0.85, 0.0, -3.65), "GRILL 2", "GRILL 2 [E]", Color("#3B3A42"), GRILL_MODEL_PATH)
	_add_station("incinerator", "incinerator", Vector3(1.90, 0.0, -3.65), "INCINERATOR", "BURN EVIDENCE [E]", Color("#D94E2B"), INCINERATOR_MODEL_PATH)
	_add_station("soda_machine", "soda", Vector3(-5.75, 0.0, 0.25), "CHILI SODA (3)", "CHILI SODA (3/3) [E]", Color("#D94343"), SODA_MACHINE_MODEL_PATH)
	reset_starter_crate()


func _build_phase_a_props() -> void:
	# Wet Floor Sign (NO physics collider so Chefs always pass freely through Restroom door!)
	_wet_sign_node = Node3D.new()
	_wet_sign_node.name = "Prop_WetFloorSign"
	_wet_sign_node.position = WET_SIGN_DOCK_POS
	add_child(_wet_sign_node)
	var sign_mesh := _load_prop(WET_SIGN_MODEL_PATH, Vector3(0.50, 0.72, 0.42), Color("#FFD23F"))
	_wet_sign_node.add_child(sign_mesh)
	_wet_sign_label = _add_sign(Vector3(0.0, 1.24, 0.0), "WET SIGN", Color("#FFD23F"), _wet_sign_node, 26, 10)

	# Squeaky Diner Radio (sits on Dining Room east side, lures Boar-folk to Smoking Alley)
	_radio_node = Node3D.new()
	_radio_node.name = "Prop_DinerRadio"
	_radio_node.position = RADIO_POS
	add_child(_radio_node)
	_add_prop_collider(RADIO_POS, Vector3(0.50, 0.85, 0.36))
	var radio_mesh := _load_prop(RADIO_MODEL_PATH, Vector3(0.54, 0.80, 0.36), Color("#34A0A4"))
	_radio_node.add_child(radio_mesh)
	_radio_label = _add_sign(Vector3(0.0, 1.48, 0.0), "RADIO", Color("#7AE0FF"), _radio_node, 26, 10)


func _build_diner_dressings() -> void:
	# Warm overhead kitchen light pool
	var k_light := OmniLight3D.new()
	k_light.position = Vector3(0.0, 2.4, -2.5)
	k_light.light_color = Color("#FFF0D6")
	k_light.omni_range = 5.5
	k_light.light_energy = 0.45
	add_child(k_light)

	# Chunky decorative bushes outside front entrance & side lawn
	var bush_dark := _make_mat(Color("#3F7A3E"), 0.82)
	var bush_lite := _make_mat(Color("#5CA84C"), 0.78)
	var bush_spots: Array[Vector3] = [
		Vector3(-5.8, 0.0, 5.2), Vector3(-4.2, 0.0, 5.3),
		Vector3( 1.2, 0.0, 5.2), Vector3( 2.8, 0.0, 5.3),
		Vector3(-7.6, 0.0, -2.6), Vector3(-7.6, 0.0, 1.2),
		Vector3( 7.6, 0.0, -2.2), Vector3( 7.6, 0.0, 2.0),
	]
	for i in range(bush_spots.size()):
		var bp := bush_spots[i]
		var bm := SphereMesh.new()
		bm.radius = 0.52 + float(i % 2) * 0.14
		bm.height = bm.radius * 1.5
		var mi := MeshInstance3D.new()
		mi.mesh = bm
		mi.position = bp + Vector3(0.0, bm.radius * 0.55, 0.0)
		mi.material_override = bush_dark if i % 2 == 0 else bush_lite
		add_child(mi)

	# Cute warm stepping stones leading to Front Door
	var stone_m := _make_mat(Color("#E3D8C5"), 0.88)
	for i in range(3):
		_add_box(self, Vector3(-1.8 + (0.18 if i % 2 == 1 else -0.14), -0.06, 4.9 + float(i) * 0.78), Vector3(0.75, 0.06, 0.45), stone_m)


func _add_station(sid: String, kind: String, pos: Vector3, title_text: String, prompt_text: String, col: Color, model_path: String = "") -> void:
	var node := Node3D.new()
	node.name = "Station_" + sid
	node.position = pos
	add_child(node)
	_add_prop_collider(pos, Vector3(0.78, 0.92, 0.68))

	var prop := _load_prop(model_path, Vector3(0.86, 0.80, 0.76), col)
	node.add_child(prop)

	var bar := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(0.76, 0.10, 0.10)
	bar.mesh = bm
	bar.position = Vector3(0.0, 1.56, 0.0)
	bar.material_override = _make_mat(Color("#5CE66E"), 0.4, true)
	bar.visible = false
	node.add_child(bar)

	var lbl := _add_sign(Vector3(0.0, 1.50, 0.0), title_text, Color(1.0, 0.96, 0.88, 0.76), node, 28, 10)

	stations.append({
		"id": sid,
		"kind": kind,
		"pos": pos,
		"node": node,
		"item": null,
		"progress": 0.0,
		"bar_mesh": bar,
		"processing_species": -1,
		"label_node": lbl,
		"title": title_text,
		"prompt": prompt_text,
	})


func _add_sign(pos: Vector3, text: String, col: Color, parent: Node3D = self, fsize: int = 28, outline_sz: int = 10) -> Label3D:
	var lbl := Label3D.new()
	lbl.text = text
	lbl.font_size = fsize
	lbl.position = pos
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = col
	lbl.outline_size = outline_sz
	lbl.outline_modulate = Color("#1A100B")
	parent.add_child(lbl)
	return lbl
