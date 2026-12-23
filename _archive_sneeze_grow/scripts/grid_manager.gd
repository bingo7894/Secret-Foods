class_name GridManager
extends Node3D

signal status_message(text: String)
signal bell_rung()
signal wave_started()
signal wave_finished(total_score: int, delivered: int, max_chain: int)
signal score_changed(score: int, chain: int, delivered: int)

const GRID_SIZE := Vector2i(5, 5)
const TILE_SIZE := 1.0
const TABLE_TOP_Y := 0.08
# Extended right-side chute basket cell (outside 0..4 planting grid!)
const BASKET_CELL := Vector2i(5, 2)
const BASKET_WORLD_POS := Vector3(3.16, 0.06, 0.0)
const PADDLE_REACH_OFFSET := 0.65
const PADDLE_HIT_RADIUS := 1.75
const PADDLE_MAX_HEIGHT := 2.60
const UNIFIED_TABLE_PATH := "res://assets/models/planting_table_5x5.glb"
const TABLE_TILE_PATH := "res://assets/models/table_tile.glb"
const TABLE_TILE_FALLBACK := "res://assets/models/table_tile_test.glb"
const BASKET_MODEL_PATH := "res://assets/models/delivery_basket.glb"
const BELL_MODEL_PATH := "res://assets/models/wave_bell.glb"

const PLANT_PATHS: Array[String] = [
	"res://data/plants/sneeze_chili.tres",
	"res://data/plants/pop_corn.tres",
	"res://data/plants/shy_cloud.tres",
	"res://data/plants/bouncy_shroom.tres",
	"res://data/plants/plump_berry.tres",
	"res://data/plants/bongo_melon.tres",
	"res://data/plants/chomp_trap.tres",
	"res://data/plants/pollen_puff.tres",
]

# Dictionary keys are Vector2i; untyped for Godot 4.3+ compatibility
var placed_plants: Dictionary = {}
var tray_datas: Array[PlantData] = []
var tray_positions: Array[Vector3] = []
var bell_world_pos: Vector3 = Vector3(-3.05, 0.0, 2.05)

# Stage modifiers (6 Overcooked! kitchens!)
var current_stage: Dictionary = {}
var basket_cell: Vector2i = BASKET_CELL
var basket_base_world_pos: Vector3 = BASKET_WORLD_POS
var disabled_cells: Array[Vector2i] = []
var blocked_cells: Array[Vector2i] = []
var lava_cells: Array[Vector2i] = []
var sunbeam_cells: Array[Vector2i] = []
var ice_perimeter_active: bool = false
var wind_drift_x: int = 0
var split_stream_active: bool = false
var moving_basket_active: bool = false
var sunbeam_active: bool = false
var saboteur_manager: SaboteurManager = null

# Active Wave state
var wave_active: bool = false
var active_projectiles: Array = []
var pending_plant_actions: int = 0
var wave_score: int = 0
var delivered_count: int = 0
var max_chain: int = 0
var paddle_saves_count: int = 0
var pot_crashes_count: int = 0
var active_hazards: Array = []
var sound_synth: SoundSynth = null
var order_manager: OrderManager = null
var wave_manager: WaveManager = null

var _next_proj_id: int = 1
var _wave_check_pending: bool = false
var _bell_cooldown: float = 0.0
var _bell_visual: Node3D
var _bell_root: StaticBody3D
var _basket_root: Node3D
var _dock_collider: CollisionShape3D
var _stage_obstacles_root: Node3D
var _unified_table_node: Node3D = null
var _tray_nodes: Array[StaticBody3D] = []
var _preview_mesh: ImmediateMesh
var _preview_node: MeshInstance3D
var _player_previews: Dictionary = {}
var _registered_players: Array = []


func _ready() -> void:
	sound_synth = SoundSynth.new()
	sound_synth.name = "SoundSynth"
	add_child(sound_synth)
	order_manager = get_parent().get_node_or_null("OrderManager") as OrderManager
	wave_manager = get_parent().get_node_or_null("WaveManager") as WaveManager
	if order_manager:
		order_manager.order_expired.connect(_on_order_expired)
	_build_table_grid()
	_build_room_bounds()
	_build_delivery_basket()
	_build_wave_bell()
	_build_supply_trays()
	_stage_obstacles_root = Node3D.new()
	_stage_obstacles_root.name = "StageObstacles"
	add_child(_stage_obstacles_root)
	_build_preview_drawer()


func _process(delta: float) -> void:
	if _bell_cooldown > 0.0:
		_bell_cooldown = maxf(0.0, _bell_cooldown - delta)
	_redraw_previews()
	_update_paddle_highlights()
	_update_hazards()


func _on_order_expired(ord: Dictionary, penalty: int) -> void:
	wave_score = maxi(0, wave_score - penalty)
	if sound_synth:
		sound_synth.play_order_fail()
	emit_signal("score_changed", wave_score, max_chain, delivered_count)
	emit_signal("status_message", "%s EXPIRED! -$%d" % [str(ord.get("name", "Order")), penalty])
	spawn_floating_text(BASKET_WORLD_POS + Vector3(0.0, 1.35, 0.0), "EXPIRED -$%d" % penalty, Color("#FF5A4E"))


func reset_shift_state() -> void:
	wave_score = 0
	delivered_count = 0
	max_chain = 0
	paddle_saves_count = 0
	pot_crashes_count = 0
	pending_plant_actions = 0
	wave_active = false
	_bell_cooldown = 0.0
	clear_all_hazards()
	for p_item in active_projectiles.duplicate():
		if is_instance_valid(p_item):
			p_item.queue_free()
	active_projectiles.clear()
	reset_all_plant_charges()
	emit_signal("score_changed", wave_score, max_chain, delivered_count)


func clear_all_hazards() -> void:
	for h_item in active_hazards.duplicate():
		if is_instance_valid(h_item):
			h_item.queue_free()
	active_hazards.clear()


func register_player(p: Node3D) -> void:
	if p != null and not (p in _registered_players):
		_registered_players.append(p)


func unregister_player(p: Node3D) -> void:
	_registered_players.erase(p)


func is_on_garden_bed(world_pos: Vector3) -> bool:
	return absf(world_pos.x) <= 2.62 and absf(world_pos.z) <= 2.62


func get_projectiles_in_paddle_range(swing_origin: Vector3, swing_forward: Vector3) -> Array[ProjectileArc]:
	var fwd := Vector3(swing_forward.x, 0.0, swing_forward.z)
	if fwd.length_squared() < 0.001:
		fwd = Vector3(0.0, 0.0, -1.0)
	fwd = fwd.normalized()
	var strike_center := swing_origin + fwd * PADDLE_REACH_OFFSET
	var hits: Array[ProjectileArc] = []
	for item in active_projectiles:
		if not is_instance_valid(item):
			continue
		var proj := item as ProjectileArc
		if not proj.is_flying:
			continue
		var flat_dist := Vector2(proj.global_position.x - strike_center.x, proj.global_position.z - strike_center.z).length()
		if flat_dist <= PADDLE_HIT_RADIUS and proj.global_position.y <= TABLE_TOP_Y + PADDLE_MAX_HEIGHT:
			hits.append(proj)
	return hits


func will_paddle_aim_basket(swing_origin: Vector3, swing_forward: Vector3) -> bool:
	var fwd := Vector3(swing_forward.x, 0.0, swing_forward.z)
	if fwd.length_squared() < 0.001:
		return false
	fwd = fwd.normalized()
	var basket_world := grid_to_world(basket_cell, TABLE_TOP_Y)
	var to_basket := Vector3(basket_world.x - swing_origin.x, 0.0, basket_world.z - swing_origin.z)
	var basket_dist := to_basket.length()
	return basket_dist > 0.1 and basket_dist <= 4.8 and fwd.dot(to_basket.normalized()) >= 0.45


func _update_paddle_highlights() -> void:
	for item in active_projectiles:
		if not is_instance_valid(item):
			continue
		var proj := item as ProjectileArc
		if not proj.is_flying:
			proj.set_paddle_highlight(false)
			continue
		var in_range := false
		for p_node in _registered_players:
			if not is_instance_valid(p_node):
				continue
			var p := p_node as Node3D
			if p.get("held_plant") != null:
				continue
			var fwd_v: Vector3 = p.get("forward_vec")
			var fwd := Vector3(fwd_v.x, 0.0, fwd_v.z)
			if fwd.length_squared() < 0.001:
				fwd = Vector3(0.0, 0.0, -1.0)
			fwd = fwd.normalized()
			var strike_center := p.global_position + fwd * PADDLE_REACH_OFFSET
			var flat_dist := Vector2(proj.global_position.x - strike_center.x, proj.global_position.z - strike_center.z).length()
			if flat_dist <= PADDLE_HIT_RADIUS and proj.global_position.y <= TABLE_TOP_Y + PADDLE_MAX_HEIGHT:
				in_range = true
				break
		proj.set_paddle_highlight(in_range)


func _update_hazards() -> void:
	for i in range(active_hazards.size() - 1, -1, -1):
		if not is_instance_valid(active_hazards[i]):
			active_hazards.remove_at(i)

	for p_node in _registered_players:
		if not is_instance_valid(p_node):
			continue
		var slip := ice_perimeter_active and not is_on_garden_bed(p_node.global_position)
		var mess := false
		var p_pos := Vector2(p_node.global_position.x, p_node.global_position.z)
		for lc: Vector2i in lava_cells:
			var lw := grid_to_world(lc, TABLE_TOP_Y)
			if p_pos.distance_to(Vector2(lw.x, lw.z)) <= 0.48:
				if p_node.has_method("apply_burn"):
					p_node.call("apply_burn", 1.1)
		for h_item in active_hazards:
			if not is_instance_valid(h_item):
				continue
			var hz := h_item as ElementalHazard
			var d := p_pos.distance_to(Vector2(hz.global_position.x, hz.global_position.z))
			if d <= hz.radius:
				match hz.hazard_type:
					ElementalHazard.HazardType.FIRE:
						if p_node.has_method("apply_burn"):
							p_node.call("apply_burn", 1.2)
					ElementalHazard.HazardType.PUDDLE:
						slip = true
					ElementalHazard.HazardType.MESS:
						mess = true
		if p_node.has_method("set_hazard_surface"):
			p_node.call("set_hazard_surface", slip, mess)

	# Airborne popcorn drifting too close to floor fire gets scorched/burnt,
	# Tape pads freeze passing produce in mid-air hover, and Sunbeam/Lava tiles roast produce!
	for proj_item in active_projectiles:
		if not is_instance_valid(proj_item):
			continue
		var proj := proj_item as ProjectileArc
		if not proj.is_flying:
			continue
		if proj.global_position.y < TABLE_TOP_Y + 1.4:
			var pc := world_to_grid(proj.global_position)
			if (pc in sunbeam_cells) and not proj.has_tag("Roasted") and not proj.has_tag("Burnt"):
				proj.apply_tag("Roasted")
				spawn_floating_text(proj.global_position + Vector3(0.0, 0.35, 0.0), "SUN ROAST!", Color("#FFD23F"))
			elif (pc in lava_cells) and not proj.has_tag("Roasted") and not proj.has_tag("Burnt"):
				proj.apply_tag("Roasted")
				spawn_floating_text(proj.global_position + Vector3(0.0, 0.35, 0.0), "LAVA ROAST!", Color("#FF6A1A"))
		if proj.global_position.y > TABLE_TOP_Y + 0.90:
			continue
		var pr_pos := Vector2(proj.global_position.x, proj.global_position.z)
		for h_item in active_hazards:
			if not is_instance_valid(h_item):
				continue
			var hz := h_item as ElementalHazard
			var dist := pr_pos.distance_to(Vector2(hz.global_position.x, hz.global_position.z))
			if hz.hazard_type == ElementalHazard.HazardType.FIRE and dist <= hz.radius:
				if not proj.has_tag("Burnt"):
					proj.apply_tag("Roasted")
					if proj.has_tag("Roasted"):
						proj.apply_tag("Roasted")
					spawn_floating_text(proj.global_position + Vector3(0.0, 0.35, 0.0), "SCORCHED!", Color("#FF6A1A"))
				break
			elif hz.hazard_type == ElementalHazard.HazardType.TAPE and dist <= hz.radius:
				if proj.tape_freeze_timer <= 0.0:
					proj.freeze_on_tape(2.5)
					spawn_floating_text(proj.global_position + Vector3(0.0, 0.35, 0.0), "TAPED!", Color("#FFE65E"))
				break


# --- Coordinate Helpers ---

func clear_placed_plants() -> void:
	for cell in placed_plants.keys():
		var old_p: BasePlant = placed_plants[cell]
		if is_instance_valid(old_p):
			old_p.queue_free()
	placed_plants.clear()


func apply_stage_layout(stage: Dictionary) -> void:
	current_stage = stage
	clear_placed_plants()
	clear_all_hazards()

	disabled_cells.clear()
	for c: Vector2i in stage.get("disabled_cells", []):
		disabled_cells.append(c)

	blocked_cells.clear()
	for c: Vector2i in stage.get("blocked_cells", []):
		blocked_cells.append(c)

	lava_cells.clear()
	for c: Vector2i in stage.get("lava_cells", []):
		lava_cells.append(c)

	sunbeam_cells.clear()
	for c: Vector2i in stage.get("sunbeam_cells", []):
		sunbeam_cells.append(c)
	sunbeam_active = not sunbeam_cells.is_empty()

	ice_perimeter_active = bool(stage.get("ice_perimeter", false))
	split_stream_active = bool(stage.get("split_river", false))
	moving_basket_active = bool(stage.get("moving_basket", false))
	wind_drift_x = 1 if str(stage.get("wind_mode", "none")) != "none" else 0

	# Move Basket & its collider
	basket_cell = stage.get("basket_cell", BASKET_CELL)
	basket_base_world_pos = stage.get("basket_world_pos", BASKET_WORLD_POS)
	if _basket_root:
		_basket_root.position = basket_base_world_pos
	if _dock_collider:
		_dock_collider.position = Vector3(basket_base_world_pos.x, 0.35, basket_base_world_pos.z)

	# Move Bell
	bell_world_pos = stage.get("bell_world_pos", Vector3(-3.05, 0.0, 2.05))
	if _bell_root:
		_bell_root.position = bell_world_pos

	# Reposition supply trays ("front_row" vs "split_banks" vs "river_docks")
	var t_mode := str(stage.get("trays_mode", "front_row"))
	var xs: Array[float] = [-3.08, -2.20, -1.32, -0.44, 0.44, 1.32, 2.20, 3.08]
	if t_mode == "split_banks":
		xs = [-3.35, -2.50, -1.65, -0.80, 0.80, 1.65, 2.50, 3.35]
	elif t_mode == "river_docks":
		xs = [-3.95, -3.10, -2.25, -1.40, 1.40, 2.25, 3.10, 3.95]
	for i in range(mini(_tray_nodes.size(), xs.size())):
		var tp := Vector3(xs[i], 0.0, 4.25 if t_mode != "river_docks" else 4.05)
		_tray_nodes[i].position = tp
		if i < tray_positions.size():
			tray_positions[i] = tp

	# Reset external conveyor/raft velocities and respawn players safely on solid ground!
	var p1_spawn: Vector3 = stage.get("p1_spawn", Vector3(-0.8, 0.0, 3.25))
	for p_node in _registered_players:
		if not is_instance_valid(p_node):
			continue
		if p_node.has_method("set_external_velocity"):
			p_node.call("set_external_velocity", Vector3.ZERO)
		var pid: int = int(p_node.get("player_index"))
		if pid == 0:
			p_node.global_position = p1_spawn
		else:
			p_node.global_position = Vector3(-p1_spawn.x if absf(p1_spawn.x) > 1.2 else 1.6, 0.0, p1_spawn.z)

	_rebuild_stage_obstacles(str(stage.get("theme", "greenhouse")))


func _rebuild_stage_obstacles(theme_id: String) -> void:
	if _stage_obstacles_root == null:
		return
	for ch in _stage_obstacles_root.get_children():
		ch.queue_free()

	# Blocked cells (Rooftop stone planters / Ice crystal pillar)
	for c: Vector2i in blocked_cells:
		var obs := StaticBody3D.new()
		obs.position = grid_to_world(c, 0.0)
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(0.78, 1.15, 0.78)
		cs.shape = bs
		cs.position = Vector3(0.0, 0.575, 0.0)
		obs.add_child(cs)

		var mi := MeshInstance3D.new()
		var mat := StandardMaterial3D.new()
		if theme_id == "ice":
			var prism := CylinderMesh.new()
			prism.top_radius = 0.08
			prism.bottom_radius = 0.38
			prism.height = 1.18
			prism.radial_segments = 6
			mi.mesh = prism
			mi.position = Vector3(0.0, 0.62, 0.0)
			mat.albedo_color = Color(0.56, 0.86, 1.0, 0.88)
			mat.roughness = 0.14
			mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			mat.emission_enabled = true
			mat.emission = Color("#8AD8FF")
			mat.emission_energy_multiplier = 0.35
		else:
			var bm := BoxMesh.new()
			bm.size = Vector3(0.80, 0.66, 0.80)
			mi.mesh = bm
			mi.position = Vector3(0.0, 0.38, 0.0)
			mat.albedo_color = Color("#9B6B52")
			mat.roughness = 0.78
			var bush := MeshInstance3D.new()
			var sp := SphereMesh.new()
			sp.radius = 0.36
			sp.height = 0.52
			bush.mesh = sp
			bush.position = Vector3(0.0, 0.78, 0.0)
			var bmat := StandardMaterial3D.new()
			bmat.albedo_color = Color("#5CA84C")
			bmat.roughness = 0.82
			bush.material_override = bmat
			obs.add_child(bush)
		mi.material_override = mat
		obs.add_child(mi)
		_stage_obstacles_root.add_child(obs)

	# Glowing molten lava pits (auto-roast flying produce + burn players!)
	for lc: Vector2i in lava_cells:
		var pit := Node3D.new()
		pit.position = grid_to_world(lc, TABLE_TOP_Y)
		var rim := MeshInstance3D.new()
		var rm := BoxMesh.new()
		rm.size = Vector3(0.92, 0.04, 0.92)
		rim.mesh = rm
		rim.position = Vector3(0.0, 0.015, 0.0)
		var rmat := StandardMaterial3D.new()
		rmat.albedo_color = Color("#2D2224")
		rmat.roughness = 0.92
		rim.material_override = rmat
		pit.add_child(rim)

		var core := MeshInstance3D.new()
		var cm := BoxMesh.new()
		cm.size = Vector3(0.74, 0.045, 0.74)
		core.mesh = cm
		core.position = Vector3(0.0, 0.025, 0.0)
		var cmat := StandardMaterial3D.new()
		cmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		cmat.albedo_color = Color("#FF6A1A")
		core.material_override = cmat
		pit.add_child(core)
		_stage_obstacles_root.add_child(pit)

	# Glowing sunbeam auto-roast tiles
	for sc: Vector2i in sunbeam_cells:
		var disc := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.45
		cyl.bottom_radius = 0.47
		cyl.height = 0.018
		cyl.radial_segments = 24
		disc.mesh = cyl
		var smat := StandardMaterial3D.new()
		smat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		smat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		smat.albedo_color = Color(1.0, 0.86, 0.25, 0.46)
		disc.material_override = smat
		disc.position = grid_to_world(sc, TABLE_TOP_Y + 0.02)
		_stage_obstacles_root.add_child(disc)


func grid_to_world(cell: Vector2i, y_height: float = TABLE_TOP_Y) -> Vector3:
	if cell == basket_cell:
		var bx := _basket_root.position.x if _basket_root else basket_base_world_pos.x
		var bz := _basket_root.position.z if _basket_root else basket_base_world_pos.z
		return Vector3(bx, y_height, bz)
	var half_x: float = (float(GRID_SIZE.x) - 1.0) * 0.5 * TILE_SIZE
	var half_z: float = (float(GRID_SIZE.y) - 1.0) * 0.5 * TILE_SIZE
	return Vector3(float(cell.x) * TILE_SIZE - half_x, y_height, float(cell.y) * TILE_SIZE - half_z)


func set_basket_z(z_pos: float) -> void:
	if _basket_root:
		_basket_root.position.z = clampf(z_pos, -1.95, 1.95)
		var gy := clampi(roundi(_basket_root.position.z + 2.0), 0, 4)
		basket_cell = Vector2i(5, gy)
		if _dock_collider:
			_dock_collider.position.z = _basket_root.position.z


func reset_basket_position() -> void:
	if _basket_root:
		_basket_root.position = basket_base_world_pos
	if _dock_collider:
		_dock_collider.position = Vector3(basket_base_world_pos.x, 0.35, basket_base_world_pos.z)


func world_to_grid(pos: Vector3) -> Vector2i:
	var half_x: float = (float(GRID_SIZE.x) - 1.0) * 0.5 * TILE_SIZE
	var half_z: float = (float(GRID_SIZE.y) - 1.0) * 0.5 * TILE_SIZE
	var gx: int = roundi((pos.x + half_x) / TILE_SIZE)
	var gz: int = roundi((pos.z + half_z) / TILE_SIZE)
	return Vector2i(gx, gz)


func is_in_bounds(cell: Vector2i) -> bool:
	return cell.x >= 0 and cell.x < GRID_SIZE.x and cell.y >= 0 and cell.y < GRID_SIZE.y


func is_cell_placeable(cell: Vector2i) -> bool:
	if not is_in_bounds(cell) or cell == basket_cell or placed_plants.has(cell):
		return false
	if split_stream_active and cell.x == 2:
		return false
	if (cell in disabled_cells) or (cell in blocked_cells) or (cell in lava_cells):
		return false
	return true


func get_plant_at(cell: Vector2i) -> BasePlant:
	if placed_plants.has(cell):
		return placed_plants[cell] as BasePlant
	return null


func get_plant_data_by_id(plant_id: String) -> PlantData:
	for pd in tray_datas:
		if pd.id == plant_id:
			return pd
	return null


func find_nearest_tray(world_pos: Vector3, max_dist: float = 1.15) -> int:
	var best_idx: int = -1
	var best_d: float = max_dist
	for i in range(tray_positions.size()):
		var flat_a := Vector2(world_pos.x, world_pos.z)
		var flat_b := Vector2(tray_positions[i].x, tray_positions[i].z)
		var d: float = flat_a.distance_to(flat_b)
		if d < best_d:
			best_d = d
			best_idx = i
	return best_idx


func is_near_bell(world_pos: Vector3, max_dist: float = 1.10) -> bool:
	var flat_a := Vector2(world_pos.x, world_pos.z)
	var flat_b := Vector2(bell_world_pos.x, bell_world_pos.z)
	return flat_a.distance_to(flat_b) <= max_dist


# --- Netcode-Ready request_* API (Real-Time Overcooked! — no wave lockouts!) ---

func _is_shift_open() -> bool:
	return wave_manager == null or wave_manager.is_shift_active()


func request_spawn_from_tray(tray_index: int) -> BasePlant:
	if not _is_shift_open():
		return null
	if tray_index < 0 or tray_index >= tray_datas.size():
		return null
	var p := BasePlant.new()
	p.setup(tray_datas[tray_index], Vector2i(1, 0))
	emit_signal("status_message", "Picked %s — E Place | Space/G THROW (careful!) | Q/R Rotate" % tray_datas[tray_index].display_name)
	return p


func request_place_plant(cell: Vector2i, plant: BasePlant, dir: Vector2i) -> bool:
	if not _is_shift_open():
		return false
	if plant == null or not is_cell_placeable(cell):
		if cell == BASKET_CELL:
			emit_signal("status_message", "Cannot place a plant inside the Delivery Basket!")
		return false
	if plant.get_parent() != null:
		plant.get_parent().remove_child(plant)
	add_child(plant)
	plant.grid_manager = self
	plant.grid_pos = cell
	plant.global_position = grid_to_world(cell, TABLE_TOP_Y)
	plant.set_facing(dir, false)
	plant.play_place_bounce()
	placed_plants[cell] = plant
	emit_signal("status_message", "Placed %s at (%d, %d)" % [plant.data.display_name, cell.x, cell.y])
	return true


func request_pickup_plant(cell: Vector2i) -> BasePlant:
	if not _is_shift_open():
		return null
	if not placed_plants.has(cell):
		return null
	var plant := placed_plants[cell] as BasePlant
	placed_plants.erase(cell)
	plant.grid_pos = Vector2i(-1, -1)
	if plant.get_parent() != null:
		plant.get_parent().remove_child(plant)
	emit_signal("status_message", "Picked up %s" % plant.data.display_name)
	return plant


func request_rotate_plant(cell: Vector2i, clockwise: bool = true) -> bool:
	if not _is_shift_open():
		return false
	var plant := get_plant_at(cell)
	if plant == null:
		return false
	var next_dir := rotate_dir(plant.facing_dir, clockwise)
	plant.set_facing(next_dir, true)
	emit_signal("status_message", "Rotated %s" % plant.data.display_name)
	return true


func request_poke_plant(cell: Vector2i) -> bool:
	if not _is_shift_open():
		return false
	var plant := get_plant_at(cell)
	if plant == null:
		return false
	if plant.poke():
		wave_active = true
		spawn_floating_text(grid_to_world(cell, TABLE_TOP_Y + 1.05), "POKE!", Color("#FF9B3D"))
		emit_signal("status_message", "Poked %s! Smack flying popcorn for Hand-Tossed bonus!" % plant.data.display_name)
		return true
	return false


func request_load_demo_combo() -> void:
	if not _is_shift_open():
		return
	# Clear existing placed plants
	for cell in placed_plants.keys():
		var old_p: BasePlant = placed_plants[cell]
		if is_instance_valid(old_p):
			old_p.queue_free()
	placed_plants.clear()

	# Guaranteed 4-plant chain into extended side BASKET (5, 2):
	# Chili (0,2) +X -> Heat -> Pop-Corn (1,2) +X -> Sound wakes Shy Cloud (1,1) [Juicy rain 3x3!]
	# Center Roasted popcorn hits Bouncy Shroom (3,2) +X -> BOINGS straight into BASKET (5,2)!
	# Bottom popcorn hits Bouncy Shroom (2,3) +X -> arcs to (4,3) along front-right walkway for Leaf Paddle play!
	var setup := [
		["sneeze_chili", Vector2i(0, 2), Vector2i(1, 0)],
		["pop_corn", Vector2i(1, 2), Vector2i(1, 0)],
		["shy_cloud", Vector2i(1, 1), Vector2i(0, 1)],
		["bouncy_shroom", Vector2i(3, 2), Vector2i(1, 0)],
		["bouncy_shroom", Vector2i(2, 3), Vector2i(1, 0)],
	]
	for item in setup:
		var pd := get_plant_data_by_id(item[0])
		if pd == null:
			continue
		var p := BasePlant.new()
		p.setup(pd, item[2])
		request_place_plant(item[1], p, item[2])

	emit_signal("status_message", "Demo kitchen loaded! Press F to poke/ring bell & fulfill Juicy Pop!")


func request_ring_bell() -> void:
	if not _is_shift_open() or _bell_cooldown > 0.0:
		return
	_bell_cooldown = 0.45

	if _bell_visual:
		var tw := create_tween()
		_bell_visual.scale = Vector3(1.16, 0.84, 1.16)
		tw.tween_property(_bell_visual, "scale", Vector3.ONE, 0.30).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)

	var chilies: Array[BasePlant] = []
	for cell in placed_plants.keys():
		var p := placed_plants[cell] as BasePlant
		if p != null and p.data != null and p.data.id == "sneeze_chili":
			chilies.append(p)

	if chilies.is_empty():
		emit_signal("status_message", "Place a Sneeze Chili on the bed (or press T for Demo) before ringing the bell!")
		return

	var triggered := 0
	for chili in chilies:
		if chili.receive_stimulus(PlantData.StimulusType.IMPACT, chili.facing_dir, {"from_bell": true, "chain_step": 1}):
			triggered += 1

	if triggered > 0:
		wave_active = true
		if sound_synth:
			sound_synth.play_bell()
		emit_signal("bell_rung")
		emit_signal("wave_started")
		emit_signal("status_message", "DING! Triggered %d Chili! Smack popcorn when ring glows GOLD!" % triggered)
	else:
		emit_signal("status_message", "Chilies are busy or resting — wait a moment for stamina regen!")


# --- Pot Throwing & Elemental Shop Disasters ---

func compute_throw_landing(thrower_id: int, from_pos: Vector3, throw_dir: Vector3) -> Dictionary:
	var fwd := Vector3(throw_dir.x, 0.0, throw_dir.z)
	if fwd.length_squared() < 0.001:
		fwd = Vector3(0.0, 0.0, -1.0)
	fwd = fwd.normalized()

	# 1. Check teammate catch cone (1.0..3.1 m ahead)
	var best_mate: Node3D = null
	var best_d := 999.0
	for p_node in _registered_players:
		if not is_instance_valid(p_node):
			continue
		var pid: int = int(p_node.get("player_index"))
		if pid == thrower_id:
			continue
		if p_node.get("held_plant") != null:
			continue
		var rel := Vector3(p_node.global_position.x - from_pos.x, 0.0, p_node.global_position.z - from_pos.z)
		var along := rel.dot(fwd)
		if along < 0.85 or along > 3.20:
			continue
		var perp := (rel - fwd * along).length()
		if perp <= 1.15 and along < best_d:
			best_d = along
			best_mate = p_node as Node3D

	if best_mate != null:
		return {
			"outcome": "catch",
			"pos": Vector3(best_mate.global_position.x, best_mate.global_position.y, best_mate.global_position.z),
			"cell": Vector2i(-1, -1),
			"target_player": best_mate,
		}

	# 2. Check clean swish auto-plant onto empty 5x5 cell
	var raw_x := clampf(from_pos.x + fwd.x * 2.40 + float(wind_drift_x) * 0.75, -4.65, 5.15)
	var raw_z := clampf(from_pos.z + fwd.z * 2.40, -3.85, 4.95)
	var raw_pos := Vector3(raw_x, TABLE_TOP_Y if is_on_garden_bed(Vector3(raw_x, 0.0, raw_z)) else 0.0, raw_z)
	var cell := world_to_grid(raw_pos)
	if is_cell_placeable(cell):
		return {
			"outcome": "plant",
			"pos": grid_to_world(cell, TABLE_TOP_Y),
			"cell": cell,
			"target_player": null,
		}

	# 3. Otherwise -> CRASH disaster!
	return {
		"outcome": "crash",
		"pos": raw_pos,
		"cell": cell,
		"target_player": null,
	}


func request_throw_plant(player_id: int, plant: BasePlant, from_pos: Vector3, throw_dir: Vector3, aim_dir: Vector2i) -> ThrownPot:
	if not _is_shift_open() or plant == null:
		return null
	var info := compute_throw_landing(player_id, from_pos, throw_dir)
	var tp := ThrownPot.new()
	tp.name = "ThrownPot_%s" % plant.data.id
	add_child(tp)
	tp.landed.connect(_on_thrown_pot_landed)
	var start_pos := Vector3(from_pos.x, from_pos.y + 0.65, from_pos.z)
	tp.launch(plant, start_pos, info["pos"], player_id, aim_dir, str(info["outcome"]), info["cell"], 0.42, 1.15)
	if sound_synth:
		sound_synth.play_throw()
	return tp


func _on_thrown_pot_landed(thrown_pot: ThrownPot, plant: BasePlant, land_pos: Vector3, thrower_id: int) -> void:
	if plant == null or not is_instance_valid(plant):
		if is_instance_valid(thrown_pot):
			thrown_pot.queue_free()
		return

	# 1. Re-verify live teammate catch
	for p_node in _registered_players:
		if not is_instance_valid(p_node):
			continue
		var pid: int = int(p_node.get("player_index"))
		if pid == thrower_id or p_node.get("held_plant") != null:
			continue
		var d := Vector2(p_node.global_position.x - land_pos.x, p_node.global_position.z - land_pos.z).length()
		if d <= 1.15 and p_node.has_method("receive_caught_plant"):
			var caught: bool = bool(p_node.call("receive_caught_plant", plant))
			if caught:
				if sound_synth:
					sound_synth.play_catch()
				spawn_floating_text(land_pos + Vector3(0.0, 1.15, 0.0), "NICE CATCH!", Color("#4EB8FF"))
				emit_signal("status_message", "NICE CATCH! Smooth pass!")
				thrown_pot.queue_free()
				return

	# 2. Check Swish Auto-Plant onto empty 5x5 cell
	var cell := world_to_grid(land_pos)
	if is_cell_placeable(cell):
		var tile_w := grid_to_world(cell, TABLE_TOP_Y)
		if Vector2(land_pos.x - tile_w.x, land_pos.z - tile_w.z).length() <= 0.55:
			request_place_plant(cell, plant, thrown_pot.aim_dir)
			spawn_floating_text(tile_w + Vector3(0.0, 1.05, 0.0), "SWISH!", Color("#5CE66E"))
			emit_signal("status_message", "SWISH! %s landed right in (%d, %d)!" % [plant.data.display_name, cell.x, cell.y])
			thrown_pot.queue_free()
			return

	# 3. CRASH! Pot shatters & plant unleashes an Elemental Shop Disaster!
	var plant_id := plant.data.id if plant.data else ""
	pot_crashes_count += 1
	plant.queue_free()
	thrown_pot.queue_free()
	if sound_synth:
		sound_synth.play_crash()
	spawn_floating_text(land_pos + Vector3(0.0, 0.95, 0.0), "CRASH!", Color("#FF5A4E"))
	_trigger_elemental_disaster(plant_id, land_pos)


func _trigger_elemental_disaster(plant_id: String, pos: Vector3) -> void:
	match plant_id:
		"sneeze_chili":
			_spawn_hazard(ElementalHazard.HazardType.FIRE, pos, 9.0)
			spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "FIRE HAZARD!", Color("#FF6A1A"))
			emit_signal("status_message", "OH NO! Dropped Chili started a FIRE! Throw a Shy Cloud to extinguish!")
			for p_node in _registered_players:
				if not is_instance_valid(p_node):
					continue
				if Vector2(p_node.global_position.x - pos.x, p_node.global_position.z - pos.z).length() <= 1.25:
					if p_node.has_method("apply_burn"):
						p_node.call("apply_burn", 1.3)
			var cell := world_to_grid(pos)
			if is_in_bounds(cell):
				dispatch_stimulus_to_cell(cell, PlantData.StimulusType.HEAT, Vector2i(1, 0), {"chain_step": 1})

		"shy_cloud":
			var extinguished := _extinguish_fires_near(pos, 1.85)
			_spawn_hazard(ElementalHazard.HazardType.PUDDLE, pos, 10.0)
			if extinguished > 0:
				spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "EXTINGUISHED!", Color("#56BEFF"))
				emit_signal("status_message", "Shy Cloud put out the fire — watch out for the slippery puddle!")
			else:
				spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "SLIPPERY PUDDLE!", Color("#56BEFF"))
				emit_signal("status_message", "Dropped Shy Cloud spilled a slippery puddle!")

		"bouncy_shroom":
			var ring_pos := Vector3(pos.x, maxf(pos.y, 0.10), pos.z)
			spawn_bounce_ring(world_to_grid(pos))
			spawn_floating_text(ring_pos + Vector3(0.0, 1.35, 0.0), "BOING CRASH!", Color("#FF5D8F"))
			emit_signal("status_message", "Bouncy Shroom exploded in a knockback shockwave!")
			for p_node in _registered_players:
				if not is_instance_valid(p_node):
					continue
				var away := Vector3(p_node.global_position.x - pos.x, 0.0, p_node.global_position.z - pos.z)
				if away.length() <= 1.95:
					if away.length_squared() < 0.001:
						away = Vector3(0.0, 0.0, 1.0)
					if p_node.has_method("apply_knockback"):
						p_node.call("apply_knockback", away.normalized(), 9.5, 0.45)
			for pr_item in active_projectiles.duplicate():
				if not is_instance_valid(pr_item):
					continue
				var proj := pr_item as ProjectileArc
				if proj.is_flying and Vector2(proj.global_position.x - pos.x, proj.global_position.z - pos.z).length() <= 1.95:
					var cell := world_to_grid(proj.global_position)
					redirect_projectile_from_pos(proj, proj.global_position, cell + Vector2i(0, -1), Vector2i(0, -1), 0.55, 1.35)

		"pop_corn":
			_spawn_hazard(ElementalHazard.HazardType.MESS, pos, 8.0)
			var cell := world_to_grid(pos)
			spawn_sound_ring(cell)
			spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "POPCORN MESS!", Color("#FFD23F"))
			emit_signal("status_message", "Dropped Pop-Corn made a slow sticky mess & woke nearby clouds!")
			for dx in range(-1, 2):
				for dy in range(-1, 2):
					if dx == 0 and dy == 0:
						continue
					dispatch_stimulus_to_cell(cell + Vector2i(dx, dy), PlantData.StimulusType.SOUND, Vector2i(dx, dy), {"chain_step": 1})
			for p_node in _registered_players:
				if not is_instance_valid(p_node):
					continue
				var away := Vector3(p_node.global_position.x - pos.x, 0.0, p_node.global_position.z - pos.z)
				if away.length() <= 1.45:
					if away.length_squared() < 0.001:
						away = Vector3(0.0, 0.0, 1.0)
					if p_node.has_method("apply_knockback"):
						p_node.call("apply_knockback", away.normalized(), 6.0, 0.30)

		"plump_berry":
			_spawn_hazard(ElementalHazard.HazardType.MESS, pos, 8.0)
			spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "BERRY SPLAT!", Color("#F03855"))
			emit_signal("status_message", "Dropped Plump Berry splattered jam everywhere!")

		"bongo_melon":
			var cell := world_to_grid(pos)
			spawn_sound_ring(cell)
			spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "MEGA BONGO!", Color("#3BB373"))
			emit_signal("status_message", "Bongo Melon boomed! Nearby clouds & plants woke up!")
			for dx in range(-2, 3):
				for dy in range(-2, 3):
					if dx == 0 and dy == 0:
						continue
					dispatch_stimulus_to_cell(cell + Vector2i(dx, dy), PlantData.StimulusType.SOUND, Vector2i(dx, dy), {"chain_step": 1})
			for p_node in _registered_players:
				if not is_instance_valid(p_node):
					continue
				var away := Vector3(p_node.global_position.x - pos.x, 0.0, p_node.global_position.z - pos.z)
				if away.length() <= 1.85:
					if away.length_squared() < 0.001:
						away = Vector3(0.0, 0.0, 1.0)
					if p_node.has_method("apply_knockback"):
						p_node.call("apply_knockback", away.normalized(), 7.5, 0.35)

		"chomp_trap":
			spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "CHOMPED!", Color("#FF6AD5"))
			emit_signal("status_message", "Dropped Chomp Trap bit nearby gardeners!")
			for p_node in _registered_players:
				if not is_instance_valid(p_node):
					continue
				if Vector2(p_node.global_position.x - pos.x, p_node.global_position.z - pos.z).length() <= 1.55:
					if p_node.has_method("apply_knockback"):
						p_node.call("apply_knockback", Vector3(0.0, 0.0, 1.0), 4.0, 0.85)

		"pollen_puff":
			var cell := world_to_grid(pos)
			spawn_pollen_puff(cell)
			spawn_floating_text(pos + Vector3(0.0, 1.35, 0.0), "POLLEN CLOUD!", Color("#FFEE93"))
			emit_signal("status_message", "Pollen Puff burst! Every nearby plant got triggered!")
			for dx in range(-1, 2):
				for dy in range(-1, 2):
					dispatch_stimulus_to_cell(cell + Vector2i(dx, dy), PlantData.StimulusType.POLLEN, Vector2i(dx, dy), {"chain_step": 1})


func _spawn_hazard(h_type: ElementalHazard.HazardType, pos: Vector3, duration: float) -> ElementalHazard:
	var hz := ElementalHazard.new()
	add_child(hz)
	hz.setup(h_type, pos, duration)
	active_hazards.append(hz)
	return hz


func _extinguish_fires_near(pos: Vector3, max_dist: float) -> int:
	var count := 0
	var p2 := Vector2(pos.x, pos.z)
	for h_item in active_hazards.duplicate():
		if not is_instance_valid(h_item):
			continue
		var hz := h_item as ElementalHazard
		if hz.hazard_type == ElementalHazard.HazardType.FIRE:
			if p2.distance_to(Vector2(hz.global_position.x, hz.global_position.z)) <= max_dist:
				hz.extinguish()
				count += 1
	return count


func has_chili_placed() -> bool:
	for cell in placed_plants.keys():
		var p := placed_plants[cell] as BasePlant
		if p != null and p.data != null and p.data.id == "sneeze_chili":
			return true
	return false


func reset_all_plant_charges() -> void:
	for cell in placed_plants.keys():
		var p := placed_plants[cell] as BasePlant
		if p != null:
			p.reset_for_new_wave()


## Netcode-ready mid-air Leaf Paddle swing entry point.
## Returns the number of airborne projectiles deflected.
func request_paddle_swing(player_id: int, swing_origin: Vector3, swing_forward: Vector3) -> int:
	var fwd := Vector3(swing_forward.x, 0.0, swing_forward.z)
	if fwd.length_squared() < 0.001:
		fwd = Vector3(0.0, 0.0, -1.0)
	fwd = fwd.normalized()

	var aim_dir := _cardinal_from_vec3(fwd)
	var hit_count: int = 0

	for proj in get_projectiles_in_paddle_range(swing_origin, fwd):
		var proj_cell := world_to_grid(proj.global_position)
		var dest_cell := _choose_paddle_target(proj_cell, proj.global_position, fwd, aim_dir)

		proj.apply_tag("Hand-Tossed")
		proj.chain_step += 1
		paddle_saves_count += 1

		var popup_text := "SMACK! x1.5"
		var popup_col := Color("#A8E05F")
		if proj.last_paddle_player_id != -1 and proj.last_paddle_player_id != player_id:
			proj.value_bonus_mult += 1.0
			popup_text = "TEAM PASS! +x2"
			popup_col = Color("#FFD23F")

		proj.last_paddle_player_id = player_id
		proj.paddle_hits += 1
		hit_count += 1

		if sound_synth:
			sound_synth.play_paddle(proj.chain_step)
		spawn_paddle_swoosh(proj.global_position)
		spawn_floating_text(proj.global_position + Vector3(0.0, 0.45, 0.0), popup_text, popup_col)
		redirect_projectile_from_pos(proj, proj.global_position, dest_cell, aim_dir, 0.52, 0.95)

	if saboteur_manager:
		saboteur_manager.try_shoo_saboteurs(swing_origin + fwd * PADDLE_REACH_OFFSET, PADDLE_HIT_RADIUS + 0.35)

	return hit_count


# --- Role Tool Endpoints (Leaf Blower, Spark Can, Tape Gun) ---

func request_use_blower(_player_id: int, origin: Vector3, fwd: Vector3) -> int:
	var dir := Vector3(fwd.x, 0.0, fwd.z)
	if dir.length_squared() < 0.001:
		dir = Vector3(0.0, 0.0, -1.0)
	dir = dir.normalized()
	var aim_dir := _cardinal_from_vec3(dir)
	var center := origin + dir * 1.25
	var acted := 0

	if sound_synth:
		sound_synth.play_blower()
	spawn_paddle_swoosh(Vector3(center.x, origin.y + 0.5, center.z))

	# Push airborne produce forward 2 tiles along aim_dir
	for item in active_projectiles.duplicate():
		if not is_instance_valid(item):
			continue
		var proj := item as ProjectileArc
		if not proj.is_flying:
			continue
		if Vector2(proj.global_position.x - center.x, proj.global_position.z - center.z).length() <= 2.35:
			var pc := world_to_grid(proj.global_position)
			proj.tape_freeze_timer = 0.0
			redirect_projectile_from_pos(proj, proj.global_position, pc + aim_dir * 2, aim_dir, 0.52, 0.85)
			acted += 1

	# Clear sticky MESS hazards in front
	for h_item in active_hazards.duplicate():
		if not is_instance_valid(h_item):
			continue
		var hz := h_item as ElementalHazard
		if hz.hazard_type == ElementalHazard.HazardType.MESS:
			if Vector2(hz.global_position.x - center.x, hz.global_position.z - center.z).length() <= 2.1:
				hz.extinguish()
				acted += 1

	# Trigger Pollen Puff in front
	var cell := world_to_grid(center)
	if is_in_bounds(cell):
		var pl := get_plant_at(cell)
		if pl and pl.data and pl.data.id == "pollen_puff":
			pl.receive_stimulus(PlantData.StimulusType.POLLEN, aim_dir, {"chain_step": 1})
			acted += 1

	if saboteur_manager:
		acted += saboteur_manager.try_shoo_saboteurs(center, 2.2)

	return acted


func request_use_spark_can(_player_id: int, origin: Vector3, fwd: Vector3) -> String:
	var dir := Vector3(fwd.x, 0.0, fwd.z)
	if dir.length_squared() < 0.001:
		dir = Vector3(0.0, 0.0, -1.0)
	dir = dir.normalized()
	var center := origin + dir * 1.05
	if sound_synth:
		sound_synth.play_spark()

	# 1. Extinguish nearby FIRE hazards
	if _extinguish_fires_near(center, 2.2) > 0:
		spawn_floating_text(center + Vector3(0.0, 1.0, 0.0), "EXTINGUISHED!", Color("#56BEFF"))
		return "extinguish"

	# 2. Refresh exhausted/tired plant stamina OR trigger Pop-Corn/Plump Berry!
	var cell := world_to_grid(center)
	var pl := get_plant_at(cell)
	if pl != null:
		if pl.is_exhausted or pl.charges_left < pl.data.max_charges:
			pl.refresh_stamina()
			spawn_floating_text(grid_to_world(cell, TABLE_TOP_Y + 1.05), "REFRESHED!", Color("#5CE66E"))
			return "refresh"
		if pl.data.id == "pop_corn":
			pl.receive_stimulus(PlantData.StimulusType.HEAT, pl.facing_dir, {"chain_step": 1})
			return "heat"
		if pl.data.id == "plump_berry":
			pl.receive_stimulus(PlantData.StimulusType.WATER, pl.facing_dir, {"chain_step": 1})
			return "water"

	return "splash"


func request_use_tape_gun(_player_id: int, origin: Vector3, fwd: Vector3) -> ElementalHazard:
	var dir := Vector3(fwd.x, 0.0, fwd.z)
	if dir.length_squared() < 0.001:
		dir = Vector3(0.0, 0.0, -1.0)
	dir = dir.normalized()
	var center := origin + dir * 1.25
	if sound_synth:
		sound_synth.play_tape()

	# Clean nearby puddle first if present
	for h_item in active_hazards.duplicate():
		if not is_instance_valid(h_item):
			continue
		var hz := h_item as ElementalHazard
		if hz.hazard_type == ElementalHazard.HazardType.PUDDLE:
			if Vector2(hz.global_position.x - center.x, hz.global_position.z - center.z).length() <= 1.85:
				hz.extinguish()
				spawn_floating_text(center + Vector3(0.0, 1.0, 0.0), "MOPPED!", Color("#FFE65E"))
				return null

	var pad_pos := Vector3(center.x, TABLE_TOP_Y if is_on_garden_bed(center) else 0.0, center.z)
	spawn_floating_text(pad_pos + Vector3(0.0, 0.9, 0.0), "TAPE TRAP!", Color("#FFE65E"))
	return _spawn_hazard(ElementalHazard.HazardType.TAPE, pad_pos, 5.5)


func _choose_paddle_target(proj_cell: Vector2i, proj_pos: Vector3, fwd: Vector3, aim_dir: Vector2i) -> Vector2i:
	# 1. Smart Aim Assist into dynamic basket_cell when swinging roughly toward it within range
	var basket_world := grid_to_world(basket_cell, TABLE_TOP_Y)
	var to_basket := Vector3(basket_world.x - proj_pos.x, 0.0, basket_world.z - proj_pos.z)
	var basket_dist := to_basket.length()
	if basket_dist > 0.1 and basket_dist <= 4.8:
		var dot := fwd.dot(to_basket.normalized())
		if dot >= 0.45:
			return basket_cell

	# 2. Snap to an active Bouncy Shroom or Sneeze Chili 1-2 tiles ahead along aim_dir
	for step: int in [1, 2]:
		var c: Vector2i = proj_cell + aim_dir * step
		var p := get_plant_at(c)
		if p != null and not p.is_exhausted and (p.data.id == "bouncy_shroom" or p.data.id == "sneeze_chili"):
			return c

	# 3. Otherwise smack 2 tiles forward along aim_dir
	return proj_cell + aim_dir * 2


func _cardinal_from_vec3(v: Vector3) -> Vector2i:
	if absf(v.x) >= absf(v.z):
		return Vector2i(1 if v.x >= 0.0 else -1, 0)
	return Vector2i(0, 1 if v.z >= 0.0 else -1)


# --- Chain Reaction Coordinator ---

func begin_plant_action() -> void:
	pending_plant_actions += 1


func end_plant_action() -> void:
	pending_plant_actions = maxi(0, pending_plant_actions - 1)
	_check_wave_complete()


func dispatch_stimulus_to_cell(cell: Vector2i, type: PlantData.StimulusType, source_dir: Vector2i, payload: Dictionary = {}) -> bool:
	var plant := get_plant_at(cell)
	if plant != null:
		return plant.receive_stimulus(type, source_dir, payload)
	return false


func apply_water_to_nearby_projectiles(center_cell: Vector2i, radius_cells: int = 1) -> void:
	for proj in active_projectiles:
		if not is_instance_valid(proj):
			continue
		var p := proj as ProjectileArc
		var p_cell := world_to_grid(p.global_position)
		if absi(p_cell.x - center_cell.x) <= radius_cells and absi(p_cell.y - center_cell.y) <= radius_cells:
			if not p.has_tag("Juicy"):
				p.apply_tag("Juicy")
				spawn_floating_text(p.global_position + Vector3(0, 0.35, 0), "JUICY!", Color("#56BEFF"))


func spawn_projectile(
	from_cell: Vector2i,
	to_cell: Vector2i,
	move_dir: Vector2i,
	base_value: int,
	initial_tags: Array[String],
	chain_step: int,
	duration: float = 0.65,
	arc_height: float = 0.95
) -> ProjectileArc:
	var proj := ProjectileArc.new()
	proj.projectile_id = _next_proj_id
	_next_proj_id += 1
	proj.name = "Projectile_%d" % proj.projectile_id
	proj.base_value = base_value
	proj.chain_step = chain_step
	add_child(proj)

	for tg in initial_tags:
		proj.apply_tag(tg)

	proj.landed.connect(_on_projectile_landed)
	active_projectiles.append(proj)

	var dest_cell := to_cell
	if wind_drift_x != 0 and dest_cell != basket_cell:
		dest_cell.x += wind_drift_x

	var from_pos := grid_to_world(from_cell, TABLE_TOP_Y + 0.56)
	var end_y := (BASKET_WORLD_POS.y + 0.34) if dest_cell == basket_cell else (TABLE_TOP_Y + 0.18 if is_in_bounds(dest_cell) else 0.18)
	var to_pos := grid_to_world(dest_cell, end_y)
	proj.launch(from_pos, to_pos, dest_cell, move_dir, duration, arc_height)
	return proj


func redirect_projectile(
	proj: ProjectileArc,
	from_cell: Vector2i,
	to_cell: Vector2i,
	move_dir: Vector2i,
	duration: float = 0.60,
	arc_height: float = 1.05
) -> void:
	var dest_cell := to_cell
	if wind_drift_x != 0 and dest_cell != basket_cell:
		dest_cell.x += wind_drift_x
	var from_pos := grid_to_world(from_cell, TABLE_TOP_Y + 0.58)
	redirect_projectile_from_pos(proj, from_pos, dest_cell, move_dir, duration, arc_height)


func redirect_projectile_from_pos(
	proj: ProjectileArc,
	from_pos: Vector3,
	to_cell: Vector2i,
	move_dir: Vector2i,
	duration: float = 0.55,
	arc_height: float = 0.95
) -> void:
	if proj == null or not is_instance_valid(proj):
		return
	var end_y := (BASKET_WORLD_POS.y + 0.34) if to_cell == basket_cell else (TABLE_TOP_Y + 0.18 if is_in_bounds(to_cell) else 0.18)
	var to_pos := grid_to_world(to_cell, end_y)
	proj.launch(from_pos, to_pos, to_cell, move_dir, duration, arc_height)


func _on_projectile_landed(proj: ProjectileArc, cell: Vector2i) -> void:
	if not is_instance_valid(proj):
		return

	if cell == basket_cell:
		if order_manager != null and order_manager.is_running:
			var res := order_manager.evaluate_delivery(proj.tags, proj.value_bonus_mult, proj.chain_step, proj.produce_id)
			if bool(res["matched"]):
				var pay: int = int(res["payout"])
				wave_score += pay
				delivered_count += 1
				max_chain = maxi(max_chain, proj.chain_step)
				if sound_synth:
					sound_synth.play_score(proj.chain_step)
				_bounce_basket()
				spawn_floating_text(
					_basket_root.position + Vector3(0.0, 1.10, 0.0),
					"+$%d  %s!" % [pay, str(res["order_name"])],
					Color("#FFD23F")
				)
			else:
				var pen: int = int(res["penalty"])
				wave_score = maxi(0, wave_score - pen)
				if sound_synth:
					sound_synth.play_order_fail()
				spawn_floating_text(
					_basket_root.position + Vector3(0.0, 1.10, 0.0),
					str(res["reason"]),
					Color("#FF5A4E")
				)
			emit_signal("score_changed", wave_score, max_chain, delivered_count)
		else:
			var payout := proj.compute_payout()
			wave_score += payout
			delivered_count += 1
			max_chain = maxi(max_chain, proj.chain_step)
			emit_signal("score_changed", wave_score, max_chain, delivered_count)
			if sound_synth:
				sound_synth.play_score(proj.chain_step)
			_bounce_basket()
			spawn_floating_text(
				_basket_root.position + Vector3(0.0, 1.05, 0.0),
				"+$%d" % payout,
				Color("#FFD23F") if payout > 0 else Color("#888888")
			)
		_retire_projectile(proj)
		return

	# Check if a plant sits on this tile and handles the Impact
	if placed_plants.has(cell):
		var handled := dispatch_stimulus_to_cell(cell, PlantData.StimulusType.IMPACT, proj.move_dir, {
			"projectile": proj,
			"chain_step": proj.chain_step,
		})
		if handled:
			return

	# Burnt produce sparks a free Heat stimulus on landing!
	if proj.has_tag("Burnt") and is_in_bounds(cell):
		spawn_heat_puff(cell)
		dispatch_stimulus_to_cell(cell, PlantData.StimulusType.HEAT, proj.move_dir, {"chain_step": proj.chain_step + 1})
	elif not is_in_bounds(cell):
		spawn_floating_text(proj.global_position + Vector3(0, 0.35, 0), "MISS!", Color("#F26D5B"))

	_retire_projectile(proj)


func _retire_projectile(proj: ProjectileArc) -> void:
	active_projectiles.erase(proj)
	if is_instance_valid(proj):
		proj.queue_free()
	_check_wave_complete()


func _check_wave_complete() -> void:
	if not wave_active or _wave_check_pending:
		return
	if active_projectiles.is_empty() and pending_plant_actions <= 0:
		_wave_check_pending = true
		var timer := get_tree().create_timer(0.35)
		timer.timeout.connect(func() -> void:
			_wave_check_pending = false
			if wave_active and active_projectiles.is_empty() and pending_plant_actions <= 0:
				wave_active = false
				emit_signal("wave_finished", wave_score, delivered_count, max_chain)
				emit_signal("status_message", "Wave finished! Score: $%d  |  Basket: %d  |  Max Chain: %dx" % [wave_score, delivered_count, max_chain])
		)


func _bounce_basket() -> void:
	if _basket_root == null:
		return
	_basket_root.scale = Vector3(1.16, 0.82, 1.16)
	var tw := create_tween()
	tw.tween_property(_basket_root, "scale", Vector3.ONE, 0.24).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)


# --- Lightweight Procedural 3D VFX (Self-Cleaning Tweens) ---

func spawn_pollen_puff(cell: Vector2i) -> void:
	var puff := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = 0.24
	sph.height = 0.48
	puff.mesh = sph
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.94, 0.52, 0.82)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	puff.material_override = mat
	add_child(puff)
	puff.global_position = grid_to_world(cell, TABLE_TOP_Y + 0.52)
	puff.scale = Vector3(0.45, 0.45, 0.45)

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(puff, "scale", Vector3(1.55, 1.25, 1.55), 0.34).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.36)
	tw.chain().tween_callback(puff.queue_free)


func spawn_heat_puff(cell: Vector2i) -> void:
	var puff := MeshInstance3D.new()
	var sph := SphereMesh.new()
	sph.radius = 0.22
	sph.height = 0.44
	puff.mesh = sph
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.46, 0.14, 0.88)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	puff.material_override = mat
	add_child(puff)
	puff.global_position = grid_to_world(cell, TABLE_TOP_Y + 0.42)
	puff.scale = Vector3(0.4, 0.4, 0.4)

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(puff, "scale", Vector3(1.75, 1.35, 1.75), 0.28).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.30)
	tw.chain().tween_callback(puff.queue_free)


func spawn_sound_ring(center_cell: Vector2i) -> void:
	var ring := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.38
	tor.outer_radius = 0.48
	tor.rings = 24
	tor.ring_segments = 8
	ring.mesh = tor
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.86, 0.24, 0.90)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ring.material_override = mat
	add_child(ring)
	ring.global_position = grid_to_world(center_cell, TABLE_TOP_Y + 0.55)
	ring.scale = Vector3(0.3, 1.0, 0.3)

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(ring, "scale", Vector3(3.2, 1.0, 3.2), 0.38).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.38)
	tw.chain().tween_callback(ring.queue_free)


func spawn_rain_burst(center_cell: Vector2i) -> void:
	var center := grid_to_world(center_cell, TABLE_TOP_Y + 1.15)
	if _extinguish_fires_near(center, 1.85) > 0:
		spawn_floating_text(grid_to_world(center_cell, TABLE_TOP_Y + 1.25), "EXTINGUISHED!", Color("#56BEFF"))
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(0.45, 0.82, 1.0, 0.88)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA

	var root := Node3D.new()
	add_child(root)
	root.global_position = center

	for dx in range(-1, 2):
		for dz in range(-1, 2):
			var drop := MeshInstance3D.new()
			var cap := CapsuleMesh.new()
			cap.radius = 0.05
			cap.height = 0.24
			drop.mesh = cap
			drop.position = Vector3(float(dx) * 0.72, 0.0, float(dz) * 0.72)
			drop.material_override = mat
			root.add_child(drop)

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(root, "position:y", TABLE_TOP_Y + 0.15, 0.36).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.40)
	tw.chain().tween_callback(root.queue_free)


func spawn_bounce_ring(cell: Vector2i) -> void:
	var ring := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.26
	tor.outer_radius = 0.35
	tor.rings = 18
	ring.mesh = tor
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.36, 0.56, 0.92)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ring.material_override = mat
	add_child(ring)
	ring.global_position = grid_to_world(cell, TABLE_TOP_Y + 0.60)
	ring.scale = Vector3(0.4, 1.0, 0.4)

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(ring, "scale", Vector3(1.8, 1.0, 1.8), 0.26).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.28)
	tw.chain().tween_callback(ring.queue_free)


func spawn_paddle_swoosh(world_pos: Vector3) -> void:
	var ring := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.22
	tor.outer_radius = 0.34
	tor.rings = 18
	ring.mesh = tor
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(0.68, 0.96, 0.35, 0.95)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ring.material_override = mat
	add_child(ring)
	ring.global_position = world_pos
	ring.scale = Vector3(0.45, 1.0, 0.45)

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(ring, "scale", Vector3(2.2, 1.0, 2.2), 0.24).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.26)
	tw.chain().tween_callback(ring.queue_free)


func spawn_floating_text(world_pos: Vector3, text: String, col: Color) -> void:
	var lbl := Label3D.new()
	lbl.text = text
	lbl.font_size = 44
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = col
	lbl.outline_size = 10
	lbl.outline_modulate = Color(0.14, 0.11, 0.09, 1.0)
	add_child(lbl)
	lbl.global_position = world_pos

	var tw := create_tween()
	tw.set_parallel(true)
	tw.tween_property(lbl, "position:y", lbl.position.y + 0.85, 0.85).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(lbl, "modulate:a", 0.0, 0.85).set_delay(0.25)
	tw.chain().tween_callback(lbl.queue_free)


static func rotate_dir(dir: Vector2i, clockwise: bool = true) -> Vector2i:
	if clockwise:
		return Vector2i(-dir.y, dir.x)
	return Vector2i(dir.y, -dir.x)


# --- Live Preview API ---

func set_player_preview(player_id: int, cell: Vector2i, plant: BasePlant, dir: Vector2i) -> void:
	_player_previews[player_id] = {
		"cell": cell,
		"plant": plant,
		"dir": dir,
	}


func clear_player_preview(player_id: int) -> void:
	_player_previews.erase(player_id)


# --- Scene Builders ---

func _build_table_grid() -> void:
	if ResourceLoader.exists(UNIFIED_TABLE_PATH):
		var u_scene: PackedScene = load(UNIFIED_TABLE_PATH)
		if u_scene:
			var u_table := u_scene.instantiate() as Node3D
			u_table.name = "PlantingTable5x5"
			_unified_table_node = u_table
			add_child(u_table)
	else:
		var tile_scene: PackedScene = null
		if ResourceLoader.exists(TABLE_TILE_PATH):
			tile_scene = load(TABLE_TILE_PATH)
		elif ResourceLoader.exists(TABLE_TILE_FALLBACK):
			tile_scene = load(TABLE_TILE_FALLBACK)
		var tiles_root := Node3D.new()
		tiles_root.name = "TableTiles"
		add_child(tiles_root)
		for gx in range(GRID_SIZE.x):
			for gz in range(GRID_SIZE.y):
				var pos := grid_to_world(Vector2i(gx, gz), 0.0)
				if tile_scene:
					var tile := tile_scene.instantiate() as Node3D
					tile.name = "Tile_%d_%d" % [gx, gz]
					tile.position = pos
					tiles_root.add_child(tile)

	# Walkable 5x5 raised garden bed: NO blocking table collider inside the bed!
	# Only keep the right-side Delivery Basket dock collider.
	var dock_body := StaticBody3D.new()
	dock_body.name = "BasketDockCollider"
	var side_cs := CollisionShape3D.new()
	var side_box := BoxShape3D.new()
	side_box.size = Vector3(0.92, 0.70, 0.94)
	side_cs.shape = side_box
	side_cs.position = Vector3(3.16, 0.35, 0.0)
	_dock_collider = side_cs
	dock_body.add_child(side_cs)
	add_child(dock_body)


func _build_room_bounds() -> void:
	var bounds := StaticBody3D.new()
	bounds.name = "RoomBounds"
	add_child(bounds)
	var walls := [
		[Vector3(0.3, 1.0, -4.3), Vector3(12.2, 2.0, 0.3)],
		[Vector3(0.3, 1.0,  5.45), Vector3(12.2, 2.0, 0.3)],
		[Vector3(-5.1, 1.0, 0.55), Vector3(0.3, 2.0, 10.3)],
		[Vector3( 5.6, 1.0, 0.55), Vector3(0.3, 2.0, 10.3)],
	]
	for w in walls:
		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = w[1]
		cs.shape = bs
		cs.position = w[0]
		bounds.add_child(cs)


func _build_delivery_basket() -> void:
	_basket_root = Node3D.new()
	_basket_root.name = "DeliveryBasket"
	_basket_root.position = BASKET_WORLD_POS
	add_child(_basket_root)

	if ResourceLoader.exists(BASKET_MODEL_PATH):
		var b_scene: PackedScene = load(BASKET_MODEL_PATH)
		if b_scene:
			var b_inst := b_scene.instantiate()
			b_inst.name = "BasketModel"
			_basket_root.add_child(b_inst)
	else:
		var wood_mat := StandardMaterial3D.new()
		wood_mat.albedo_color = Color("#D4A359")
		wood_mat.roughness = 0.68
		var base := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.84, 0.42, 0.84)
		base.mesh = bm
		base.position = Vector3(0.0, 0.21, 0.0)
		base.material_override = wood_mat
		_basket_root.add_child(base)

	var lbl := Label3D.new()
	lbl.text = "BASKET"
	lbl.font_size = 38
	lbl.position = Vector3(0.0, 0.96, 0.0)
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = Color("#5CE66E")
	lbl.outline_size = 9
	lbl.outline_modulate = Color(0.14, 0.10, 0.07, 1.0)
	_basket_root.add_child(lbl)


func _build_wave_bell() -> void:
	var bell_root := StaticBody3D.new()
	bell_root.name = "WaveBell"
	bell_root.position = bell_world_pos
	_bell_root = bell_root
	add_child(bell_root)

	var cs := CollisionShape3D.new()
	var cyl_col := CylinderShape3D.new()
	cyl_col.radius = 0.36
	cyl_col.height = 1.05
	cs.shape = cyl_col
	cs.position = Vector3(0.0, 0.525, 0.0)
	bell_root.add_child(cs)

	_bell_visual = Node3D.new()
	_bell_visual.name = "BellVisual"
	bell_root.add_child(_bell_visual)

	if ResourceLoader.exists(BELL_MODEL_PATH):
		var bl_scene: PackedScene = load(BELL_MODEL_PATH)
		if bl_scene:
			var bl_inst := bl_scene.instantiate()
			bl_inst.name = "BellModel"
			_bell_visual.add_child(bl_inst)
	else:
		var wood_mat := StandardMaterial3D.new()
		wood_mat.albedo_color = Color("#8C5A3C")
		wood_mat.roughness = 0.65
		var post := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 0.28
		pm.bottom_radius = 0.32
		pm.height = 0.75
		post.mesh = pm
		post.position = Vector3(0.0, 0.375, 0.0)
		post.material_override = wood_mat
		_bell_visual.add_child(post)

	var lbl := Label3D.new()
	lbl.text = "BELL (F)"
	lbl.font_size = 34
	lbl.position = Vector3(0.0, 1.38, 0.0)
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = Color("#C97B18")
	lbl.outline_size = 8
	lbl.outline_modulate = Color.WHITE
	bell_root.add_child(lbl)


func _build_supply_trays() -> void:
	var tray_mat := StandardMaterial3D.new()
	tray_mat.albedo_color = Color("#E8CFA6")
	tray_mat.roughness = 0.65

	var trim_mat := StandardMaterial3D.new()
	trim_mat.albedo_color = Color("#8C5A3C")
	trim_mat.roughness = 0.68

	var xs: Array[float] = [-3.08, -2.20, -1.32, -0.44, 0.44, 1.32, 2.20, 3.08]
	var z_pos := 4.25

	for i in range(PLANT_PATHS.size()):
		if not ResourceLoader.exists(PLANT_PATHS[i]):
			continue
		var p_data: PlantData = load(PLANT_PATHS[i])
		if p_data == null:
			continue
		tray_datas.append(p_data)
		var pos := Vector3(xs[i], 0.0, z_pos)
		tray_positions.append(pos)

		var tray := StaticBody3D.new()
		tray.name = "Tray_%s" % p_data.id
		tray.position = pos
		_tray_nodes.append(tray)
		add_child(tray)

		var cs := CollisionShape3D.new()
		var bs := BoxShape3D.new()
		bs.size = Vector3(0.78, 0.42, 0.76)
		cs.shape = bs
		cs.position = Vector3(0.0, 0.21, 0.0)
		tray.add_child(cs)

		var base := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.78, 0.28, 0.76)
		base.mesh = bm
		base.position = Vector3(0.0, 0.14, 0.0)
		base.material_override = trim_mat
		tray.add_child(base)

		var top_pad := MeshInstance3D.new()
		var tm := BoxMesh.new()
		tm.size = Vector3(0.68, 0.05, 0.64)
		top_pad.mesh = tm
		top_pad.position = Vector3(0.0, 0.29, 0.0)
		top_pad.material_override = tray_mat
		tray.add_child(top_pad)

		# Live display plant facing straight toward camera (+Z), clean shop mode (no buds/chevron)
		var display_plant := BasePlant.new()
		display_plant.setup(p_data, Vector2i(0, 1))
		display_plant.set_display_mode(true)
		display_plant.position = Vector3(0.0, 0.31, 0.0)
		display_plant.scale = Vector3(0.74, 0.74, 0.74)
		tray.add_child(display_plant)

		# Label placed BELOW the front tray rim so it never blocks the cute plant face!
		var lbl := Label3D.new()
		lbl.text = p_data.display_name
		lbl.font_size = 21
		lbl.position = Vector3(0.0, 0.14, 0.52)
		lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		lbl.modulate = Color("#FFF8E8")
		lbl.outline_size = 8
		lbl.outline_modulate = Color("#3A2416")
		tray.add_child(lbl)


func _build_preview_drawer() -> void:
	_preview_mesh = ImmediateMesh.new()
	_preview_node = MeshInstance3D.new()
	_preview_node.name = "PreviewDrawer"
	_preview_node.mesh = _preview_mesh
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.no_depth_test = true
	_preview_node.material_override = mat
	add_child(_preview_node)


func _redraw_previews() -> void:
	_preview_mesh.clear_surfaces()
	if _player_previews.is_empty():
		return

	_preview_mesh.surface_begin(Mesh.PRIMITIVE_LINES)
	for pid in _player_previews.keys():
		var info: Dictionary = _player_previews[pid]
		var cell: Vector2i = info["cell"]
		var plant: BasePlant = info["plant"]
		var dir: Vector2i = info["dir"]
		if not is_in_bounds(cell):
			continue

		var existing := get_plant_at(cell)
		var holding := plant != null and plant.grid_pos == Vector2i(-1, -1)

		var tile_col := Color(0.28, 0.90, 0.42, 0.95)
		if cell == basket_cell:
			tile_col = Color(0.95, 0.30, 0.25, 0.95)
		elif holding and existing != null:
			tile_col = Color(0.95, 0.30, 0.25, 0.95)
		elif not holding and existing != null:
			tile_col = Color(1.0, 0.82, 0.22, 0.98)

		_draw_tile_rect(cell, TABLE_TOP_Y + 0.025, 0.90, tile_col)

		var preview_plant: BasePlant = plant if holding else existing
		var preview_dir: Vector2i = dir if holding else (existing.facing_dir if existing != null else dir)
		if preview_plant == null or preview_plant.data == null:
			continue

		var arc_col: Color = preview_plant.data.accent_color
		arc_col.a = 0.95
		var start_pos := grid_to_world(cell, TABLE_TOP_Y + 0.48)
		var targets := preview_plant.get_preview_targets(cell, preview_dir)

		if preview_plant.data.preview_shape == PlantData.PreviewShape.AOE_3X3:
			for t_cell in targets:
				var ring_col := Color(0.45, 0.82, 1.0, 0.85) if is_in_bounds(t_cell) else Color(0.95, 0.35, 0.30, 0.55)
				_draw_tile_rect(t_cell, TABLE_TOP_Y + 0.03, 0.84, ring_col)
		else:
			for t_cell in targets:
				var is_goal := (t_cell == basket_cell)
				var end_y := (BASKET_WORLD_POS.y + 0.34) if is_goal else (TABLE_TOP_Y + 0.16)
				var end_pos := grid_to_world(t_cell, end_y)
				var line_col := Color("#5CE66E") if is_goal else arc_col
				_draw_dashed_arc(start_pos, end_pos, preview_plant.data.arc_height, line_col)
				var ring_col := Color("#5CE66E") if is_goal else (arc_col if is_in_bounds(t_cell) else Color(1.0, 0.38, 0.25, 0.90))
				var ring_y := (BASKET_WORLD_POS.y + 0.40) if is_goal else (TABLE_TOP_Y + 0.035)
				_draw_circle_ring(grid_to_world(t_cell, ring_y), 0.30 if is_goal else 0.28, ring_col, 16)

	_preview_mesh.surface_end()


func _draw_tile_rect(cell: Vector2i, y: float, size: float, col: Color) -> void:
	var c := grid_to_world(cell, y)
	var h := size * 0.5
	var p0 := c + Vector3(-h, 0.0, -h)
	var p1 := c + Vector3( h, 0.0, -h)
	var p2 := c + Vector3( h, 0.0,  h)
	var p3 := c + Vector3(-h, 0.0,  h)
	_add_line(p0, p1, col)
	_add_line(p1, p2, col)
	_add_line(p2, p3, col)
	_add_line(p3, p0, col)


func _draw_circle_ring(center: Vector3, radius: float, col: Color, segments: int = 16) -> void:
	for i in range(segments):
		var a0 := float(i) / float(segments) * TAU
		var a1 := float(i + 1) / float(segments) * TAU
		var p0 := center + Vector3(cos(a0) * radius, 0.0, sin(a0) * radius)
		var p1 := center + Vector3(cos(a1) * radius, 0.0, sin(a1) * radius)
		_add_line(p0, p1, col)


func _draw_dashed_arc(start_pos: Vector3, end_pos: Vector3, peak_height: float, col: Color) -> void:
	var segs := 18
	for i in range(0, segs, 2):
		var t0 := float(i) / float(segs)
		var t1 := float(mini(i + 1, segs)) / float(segs)
		var p0 := start_pos.lerp(end_pos, t0)
		var p1 := start_pos.lerp(end_pos, t1)
		p0.y += 4.0 * peak_height * t0 * (1.0 - t0)
		p1.y += 4.0 * peak_height * t1 * (1.0 - t1)
		_add_line(p0, p1, col)


func _add_line(a: Vector3, b: Vector3, col: Color) -> void:
	_preview_mesh.surface_set_color(col)
	_preview_mesh.surface_add_vertex(a)
	_preview_mesh.surface_set_color(col)
	_preview_mesh.surface_add_vertex(b)
