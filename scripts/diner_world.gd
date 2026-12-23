class_name DinerWorld
extends Node3D

const BOOTH_MODEL_PATH := "res://assets/models/prop_diner_booth.glb"
const PROCESS_DURATION := 2.2

# Exact doorway-safe navigation spots shared with AlienCustomer!
const ENTRANCE_POS := Vector3(-1.8, 0.0, 3.85)
const RESTROOM_DOOR := Vector3(-4.2, 0.0, -0.80)
const RESTROOM_SPOT := Vector3(-4.85, 0.0, -2.75)
const ALLEY_SIDE_DOOR := Vector3(2.60, 0.0, 0.85)
const ALLEY_BACK_DOOR := Vector3(2.60, 0.0, -2.75)
const SMOKING_SPOT := Vector3(4.85, 0.0, -1.05)

const TABLE_CENTERS: Array[Vector3] = [
	Vector3(-4.5, 0.0, 1.55),
	Vector3(-1.8, 0.0, 1.55),
	Vector3( 0.85, 0.0, 1.55),
]
const TABLE_SEATS: Array[Vector3] = [
	Vector3(-3.82, 0.0, 1.55),
	Vector3(-1.12, 0.0, 1.55),
	Vector3( 1.52, 0.0, 1.55),
]

var stations: Array = []  # Array of Dictionary {id, kind, pos, node, item, progress, bar_mesh, processing_species, label_node}
var hide_spots: Array = []  # Array of Dictionary {id, name, pos, node, lid_node, label_node, hidden_body}
var _sound: DinerSound = null


func _ready() -> void:
	_sound = get_parent().get_node_or_null("DinerSound") as DinerSound
	_build_floors()
	_build_cutaway_walls()
	_build_dining_booths()
	_build_restroom_props()
	_build_smoking_alley_props()
	_build_kitchen_stations()


func is_secluded_spot(pos: Vector3) -> bool:
	# Restroom (NW) or Smoking Alley (East exterior)
	var in_restroom := pos.x < -2.45 and pos.z < -0.85
	var in_alley := pos.x > 2.65
	return in_restroom or in_alley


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
				st_node.add_child(meat)
				meat.position = Vector3(0.0, 0.94, 0.0)
				st["item"] = meat
				st["processing_species"] = -1
				var lbl_p: Label3D = st["label_node"]
				if lbl_p:
					lbl_p.text = "MEAT PROCESSOR [E]"
				if _sound:
					_sound.play_serve()
				var gm := get_parent().get_node_or_null("DinerGameManager") as DinerGameManager
				if gm:
					gm.spawn_popup(st_node.global_position + Vector3(0.0, 1.55, 0.0), "FRESH MEAT READY!", Color("#5CE66E"))
		elif bar:
			_update_station_bar(bar, 0.0, Color.WHITE)

	# Gently jiggle lids/doors on occupied hiding spots for cartoon comedy feedback
	var t_ms := float(Time.get_ticks_msec()) * 0.001
	for spot_var in hide_spots:
		var spot: Dictionary = spot_var
		var lid := spot["lid_node"] as Node3D
		if lid == null:
			continue
		var hb: KnockedOutBody = spot["hidden_body"]
		if hb != null and is_instance_valid(hb):
			var burst := maxf(0.0, sin(t_ms * 2.4))
			lid.rotation_degrees.z = sin(t_ms * 28.0) * 6.0 * burst
		else:
			lid.rotation_degrees.z = 0.0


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
			var lbl_p: Label3D = st["label_node"]
			if lbl_p:
				lbl_p.text = "MEAT PROCESSOR [E]"
		if str(st["id"]) == "crate_starter":
			var starter := ItemEntity.new()
			starter.setup(ItemEntity.ItemKind.RAW_BOAR)
			st_node.add_child(starter)
			starter.position = Vector3(0.0, 0.88, 0.0)
			st["item"] = starter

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


func _add_box(parent: Node3D, pos: Vector3, size: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = pos
	mi.material_override = mat
	parent.add_child(mi)
	return mi


func _add_wall(pos: Vector3, size: Vector3, mat: Material) -> void:
	# Layer 1 (World) | Layer 2 (VisionWall) = 3 -> blocks BOTH movement AND alien raycast vision!
	var body := StaticBody3D.new()
	body.collision_layer = 3
	body.collision_mask = 0
	body.position = pos
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	body.add_child(cs)
	_add_box(body, Vector3.ZERO, size, mat)
	add_child(body)


func _build_floors() -> void:
	# Cozy outer grass lawn framing the cutaway diner!
	_add_box(self, Vector3(0.0, -0.14, 0.0), Vector3(36.0, 0.10, 32.0), _make_mat(Color("#5E8C4A"), 0.92))

	# Dining Room (Mint & Cream Checkerboard)
	var mint := _make_mat(Color("#B8E0D2"), 0.78)
	var cream := _make_mat(Color("#FFF5E6"), 0.78)
	for ix in range(9):
		for iz in range(5):
			var cx := -6.0 + float(ix)
			var cz := -0.3 + float(iz)
			_add_box(self, Vector3(cx, -0.05, cz), Vector3(1.0, 0.10, 1.0), mint if (ix + iz) % 2 == 0 else cream)

	# Restroom (Sky-Blue & White tiles)
	var blue := _make_mat(Color("#A8D8F0"), 0.65)
	var white := _make_mat(Color("#F7FBFF"), 0.65)
	for ix in range(4):
		for iz in range(4):
			_add_box(self, Vector3(-6.0 + float(ix), -0.05, -4.0 + float(iz)), Vector3(1.0, 0.10, 1.0), blue if (ix + iz) % 2 == 0 else white)

	# Kitchen (Warm Terracotta Checkerboard)
	var terra := _make_mat(Color("#D48A62"), 0.78)
	var tile_w := _make_mat(Color("#F2DEC4"), 0.78)
	for ix in range(5):
		for iz in range(4):
			_add_box(self, Vector3(-2.0 + float(ix), -0.05, -4.0 + float(iz)), Vector3(1.0, 0.10, 1.0), terra if (ix + iz) % 2 == 0 else tile_w)

	# Smoking Alley (Dark Exterior Cobblestone)
	_add_box(self, Vector3(4.5, -0.06, -0.15), Vector3(3.9, 0.10, 8.9), _make_mat(Color("#54525B"), 0.90))
	# Welcome Mat at Front Door
	_add_box(self, Vector3(-1.8, 0.01, 4.0), Vector3(1.6, 0.025, 0.65), _make_mat(Color("#D94E41"), 0.85))


func _build_cutaway_walls() -> void:
	var wall_m := _make_mat(Color("#F2E5CF"), 0.80)
	var brick_m := _make_mat(Color("#A65341"), 0.86)
	var trim_m := _make_mat(Color("#704732"), 0.76)

	# Back exterior wall
	_add_wall(Vector3(-2.0, 0.65, -4.55), Vector3(9.4, 1.30, 0.28), wall_m)
	# Left exterior wall
	_add_wall(Vector3(-6.55, 0.65, -0.15), Vector3(0.28, 1.30, 9.0), wall_m)
	# Front cutaway wall with Entrance Door gap at x in [-2.6, -1.0]
	_add_wall(Vector3(-4.60, 0.42, 4.25), Vector3(3.95, 0.84, 0.24), wall_m)
	_add_wall(Vector3( 0.85, 0.42, 4.25), Vector3(3.75, 0.84, 0.24), wall_m)

	# Restroom / Kitchen Divider (blocks Vision Cone completely!)
	_add_wall(Vector3(-2.45, 0.68, -2.70), Vector3(0.26, 1.36, 3.70), wall_m)

	# Restroom Front Wall with doorway gap at x in [-4.9, -3.5]
	_add_wall(Vector3(-5.72, 0.68, -0.80), Vector3(1.60, 1.36, 0.26), wall_m)
	_add_wall(Vector3(-2.98, 0.68, -0.80), Vector3(1.10, 1.36, 0.26), wall_m)

	# Kitchen / Dining Service Wall with doorway gap at x in [1.05, 2.35]
	_add_wall(Vector3(-0.70, 0.56, -0.80), Vector3(3.55, 1.12, 0.28), trim_m)

	# Exterior Brick Wall separating Diner from Smoking Alley!
	# Two doorway gaps: Back Kitchen Door z in [-3.4, -2.1], Side Dining Door z in [0.15, 1.55]
	_add_wall(Vector3(2.60, 0.72, -3.98), Vector3(0.30, 1.44, 1.15), brick_m)
	_add_wall(Vector3(2.60, 0.72, -0.98), Vector3(0.30, 1.44, 2.25), brick_m)
	_add_wall(Vector3(2.60, 0.72,  2.95), Vector3(0.30, 1.44, 2.75), brick_m)

	# Outer Alley fence (low cutaway)
	_add_wall(Vector3(6.45, 0.55, -0.15), Vector3(0.26, 1.10, 9.0), brick_m)

	# Crisp Overhead Room Signs
	_add_sign(Vector3(-4.5, 1.65, -4.4), "RESTROOM", Color("#7AE0FF"))
	_add_sign(Vector3(-0.2, 1.65, -4.4), "KITCHEN", Color("#FFD23F"))
	_add_sign(Vector3( 4.6, 1.75, -4.2), "SMOKE BREAK", Color("#FF74B8"))
	_add_sign(Vector3(-1.8, 1.35,  4.3), "EXIT / ENTRY", Color("#FFF3D6"))


func _build_dining_booths() -> void:
	for i in range(TABLE_CENTERS.size()):
		var pos := TABLE_CENTERS[i]
		var booth: Node3D
		if ResourceLoader.exists(BOOTH_MODEL_PATH):
			var sc: PackedScene = load(BOOTH_MODEL_PATH)
			booth = sc.instantiate() as Node3D
		else:
			booth = Node3D.new()
			_add_box(booth, Vector3(0.0, 0.4, 0.0), Vector3(0.9, 0.8, 1.0), _make_mat(Color("#D94343")))
		booth.position = pos
		add_child(booth)

		var body := StaticBody3D.new()
		body.collision_layer = 1
		body.position = pos
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(0.95, 0.85, 1.02)
		cs.shape = bs
		cs.position = Vector3(0.0, 0.42, 0.0)
		body.add_child(cs)
		add_child(body)


func _build_restroom_props() -> void:
	var porc := _make_mat(Color("#FFFFFF"), 0.25)
	# Toilet
	_add_box(self, Vector3(-5.85, 0.40, -3.70), Vector3(0.55, 0.80, 0.34), porc)
	_add_box(self, Vector3(-5.85, 0.22, -3.25), Vector3(0.46, 0.44, 0.56), porc)
	# Sky-blue Restroom Stall booth (Body Hiding Spot!)
	var stall_node := Node3D.new()
	stall_node.name = "HideSpot_RestroomStall"
	stall_node.position = Vector3(-5.85, 0.0, -3.45)
	add_child(stall_node)
	var stall_mat := _make_mat(Color("#5CAED6"), 0.60)
	var stall_door_mat := _make_mat(Color("#7DC7EA"), 0.55)
	_add_box(stall_node, Vector3(0.52, 0.58, 0.0), Vector3(0.08, 1.16, 1.18), stall_mat)
	var door_node := Node3D.new()
	door_node.position = Vector3(0.0, 0.58, 0.58)
	stall_node.add_child(door_node)
	_add_box(door_node, Vector3(0.0, 0.0, 0.0), Vector3(0.96, 1.02, 0.08), stall_door_mat)
	_add_box(door_node, Vector3(0.32, 0.0, 0.06), Vector3(0.10, 0.10, 0.06), _make_mat(Color("#FFD23F"), 0.35))
	var stall_lbl := _add_sign(Vector3(0.0, 1.48, 0.15), "STALL [E] HIDE", Color("#FFF8E8"), stall_node, 20)
	hide_spots.append({
		"id": "restroom_hide",
		"name": "STALL",
		"pos": Vector3(-5.85, 0.0, -3.45),
		"node": stall_node,
		"lid_node": door_node,
		"label_node": stall_lbl,
		"hidden_body": null,
	})
	# Sink + Mirror
	_add_box(self, Vector3(-3.35, 0.42, -3.95), Vector3(0.76, 0.84, 0.48), porc)
	_add_box(self, Vector3(-3.35, 0.98, -4.38), Vector3(0.78, 0.58, 0.05), _make_mat(Color("#B8ECFF"), 0.08))


func _build_smoking_alley_props() -> void:
	# Green Alley Dumpster (Body Hiding Spot!)
	var dump_node := Node3D.new()
	dump_node.name = "HideSpot_AlleyDumpster"
	dump_node.position = Vector3(5.60, 0.0, -3.65)
	add_child(dump_node)
	_add_box(dump_node, Vector3(0.0, 0.48, 0.0), Vector3(1.25, 0.96, 0.85), _make_mat(Color("#3F7D4C"), 0.72))
	var lid_node := Node3D.new()
	lid_node.position = Vector3(0.0, 0.98, 0.0)
	dump_node.add_child(lid_node)
	_add_box(lid_node, Vector3(0.0, 0.0, 0.0), Vector3(1.30, 0.12, 0.90), _make_mat(Color("#2D5235"), 0.65))
	var dump_lbl := _add_sign(Vector3(0.0, 1.48, 0.0), "DUMPSTER [E] HIDE", Color("#FFF8E8"), dump_node, 20)
	hide_spots.append({
		"id": "dumpster_hide",
		"name": "DUMPSTER",
		"pos": Vector3(5.60, 0.0, -3.65),
		"node": dump_node,
		"lid_node": lid_node,
		"label_node": dump_lbl,
		"hidden_body": null,
	})
	# Glowing retro streetlamp
	_add_box(self, Vector3(5.85, 1.25, -1.05), Vector3(0.10, 2.50, 0.10), _make_mat(Color("#2E2C33"), 0.5))
	var lamp := MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 0.22
	sp.height = 0.44
	lamp.mesh = sp
	lamp.position = Vector3(5.85, 2.55, -1.05)
	lamp.material_override = _make_mat(Color("#FFD23F"), 0.25, true, 1.8)
	add_child(lamp)
	# Ash tray barrel beside smoking spot
	_add_box(self, Vector3(5.45, 0.36, -0.35), Vector3(0.32, 0.72, 0.32), _make_mat(Color("#7A4929"), 0.68))


func _build_kitchen_stations() -> void:
	_add_station("crate_starter", "crate", Vector3(-1.60, 0.0, -1.55), "START MEAT [E]", Color("#C49A5A"))
	_add_station("processor", "processor", Vector3(0.15, 0.0, -1.55), "MEAT PROCESSOR [E]", Color("#B5BFC7"))
	_add_station("chop_board", "chop", Vector3(-1.55, 0.0, -3.65), "CHOP BOARD [E]", Color("#E8CFA6"))
	_add_station("grill_1", "grill", Vector3(-0.25, 0.0, -3.65), "GRILL 1 [E]", Color("#3B3A42"))
	_add_station("grill_2", "grill", Vector3( 0.85, 0.0, -3.65), "GRILL 2 [E]", Color("#3B3A42"))
	_add_station("incinerator", "incinerator", Vector3(1.90, 0.0, -3.65), "BURN EVIDENCE [E]", Color("#D94E2B"))
	reset_starter_crate()


func _add_station(sid: String, kind: String, pos: Vector3, label_text: String, col: Color) -> void:
	var node := Node3D.new()
	node.name = "Station_" + sid
	node.position = pos
	add_child(node)

	_add_box(node, Vector3(0.0, 0.40, 0.0), Vector3(0.86, 0.80, 0.76), _make_mat(col, 0.62))
	if kind == "incinerator":
		_add_box(node, Vector3(0.0, 0.84, 0.0), Vector3(0.58, 0.10, 0.50), _make_mat(Color("#FF7A1A"), 0.4, true))
	elif kind == "grill":
		_add_box(node, Vector3(0.0, 0.82, 0.0), Vector3(0.68, 0.05, 0.56), _make_mat(Color("#FF5A1A"), 0.5, true, 0.8))
	elif kind == "processor":
		# Chunky red stripe + metallic top hopper funnel
		_add_box(node, Vector3(0.0, 0.46, 0.0), Vector3(0.90, 0.18, 0.80), _make_mat(Color("#D94343"), 0.55))
		var hopper := MeshInstance3D.new()
		var hm := CylinderMesh.new()
		hm.top_radius = 0.36
		hm.bottom_radius = 0.22
		hm.height = 0.26
		hopper.mesh = hm
		hopper.position = Vector3(0.0, 0.90, 0.0)
		hopper.material_override = _make_mat(Color("#D8E0E8"), 0.35)
		node.add_child(hopper)

	var bar := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(0.76, 0.10, 0.10)
	bar.mesh = bm
	bar.position = Vector3(0.0, 1.48, 0.0)
	bar.material_override = _make_mat(Color("#5CE66E"), 0.4, true)
	bar.visible = false
	node.add_child(bar)

	var lbl := _add_sign(Vector3(0.0, 1.18, 0.0), label_text, Color("#FFF8E8"), node, 20)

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
	})


func _add_sign(pos: Vector3, text: String, col: Color, parent: Node3D = self, fsize: int = 28) -> Label3D:
	var lbl := Label3D.new()
	lbl.text = text
	lbl.font_size = fsize
	lbl.position = pos
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = col
	lbl.outline_size = 7
	lbl.outline_modulate = Color("#241812")
	parent.add_child(lbl)
	return lbl
