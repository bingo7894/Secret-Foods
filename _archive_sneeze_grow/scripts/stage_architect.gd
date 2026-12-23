class_name StageArchitect
extends Node3D

var grid_manager: GridManager
var greenhouse_env: GreenhouseEnvironment

var active_arch: String = "greenhouse"
var _world_root: Node3D = null
var _t: float = 0.0

# Stage 2: River Ferry
var ferry_raft_node: Node3D = null
var _river_wall_north: CollisionShape3D = null
var _river_wall_south: CollisionShape3D = null
var _prev_raft_z: float = 0.0

# Stage 3: Busy Market Street
var delivery_carts: Array = []
var _warning_beacons: Array[StandardMaterial3D] = []

# Stage 4: Glacier Ice Floes
var ice_floe_node: Node3D = null
var _floe_wall_l: CollisionShape3D = null
var _floe_wall_r: CollisionShape3D = null

# Stage 5: Conveyor Factory
var steam_vents_active: bool = false
var _steam_cycle_t: float = 0.0
var _steam_puffs: Array[Node3D] = []
var _factory_gears: Array[Node3D] = []
var _top_chevrons: Array[MeshInstance3D] = []
var _bot_chevrons: Array[MeshInstance3D] = []
var _steam_cells: Array[Vector2i] = []

# Stage 6: Twin Sky Airships
var gangplank_top: Node3D = null
var gangplank_bottom: Node3D = null
var top_bridge_open: bool = true
var _bridge_timer: float = 9.0
var _airship_wall_top: CollisionShape3D = null
var _airship_wall_mid: CollisionShape3D = null
var _airship_wall_bot: CollisionShape3D = null
var _propellers: Array[Node3D] = []


func _ready() -> void:
	grid_manager = get_parent().get_node_or_null("GridManager") as GridManager
	greenhouse_env = get_parent().get_node_or_null("GreenhouseEnv") as GreenhouseEnvironment


func build_stage(stage: Dictionary) -> void:
	_clear_world()
	active_arch = str(stage.get("arch", "greenhouse"))
	_t = 0.0
	_steam_cycle_t = 0.0
	steam_vents_active = false
	_steam_cells.clear()
	for c: Vector2i in stage.get("steam_cells", []):
		_steam_cells.append(c)

	var is_classic := (active_arch == "greenhouse")
	if greenhouse_env:
		greenhouse_env.visible = is_classic
		if is_classic:
			greenhouse_env.apply_biome("greenhouse")
	if grid_manager and grid_manager._unified_table_node:
		grid_manager._unified_table_node.visible = is_classic

	if is_classic:
		_set_lighting(Color(0.42, 0.66, 0.85), Color(0.84, 0.90, 0.79), Color(1.0, 0.91, 0.77), 0.95, Color(1.0, 0.87, 0.69))
		return

	_world_root = Node3D.new()
	_world_root.name = "CustomWorld_%s" % active_arch
	add_child(_world_root)

	match active_arch:
		"river_ferry":
			_build_river_ferry(stage)
		"market_street":
			_build_market_street(stage)
		"glacier_floes":
			_build_glacier_floes(stage)
		"conveyor_factory":
			_build_conveyor_factory(stage)
		"sky_airships":
			_build_sky_airships(stage)


func _clear_world() -> void:
	if _world_root and is_instance_valid(_world_root):
		_world_root.queue_free()
	_world_root = null
	ferry_raft_node = null
	_river_wall_north = null
	_river_wall_south = null
	delivery_carts.clear()
	_warning_beacons.clear()
	ice_floe_node = null
	_floe_wall_l = null
	_floe_wall_r = null
	_steam_puffs.clear()
	_factory_gears.clear()
	_top_chevrons.clear()
	_bot_chevrons.clear()
	gangplank_top = null
	gangplank_bottom = null
	_airship_wall_top = null
	_airship_wall_mid = null
	_airship_wall_bot = null
	_propellers.clear()


func _process(delta: float) -> void:
	if active_arch == "greenhouse" or _world_root == null:
		return
	_t += delta

	match active_arch:
		"river_ferry":
			_tick_river_ferry(delta)
		"market_street":
			_tick_market_street(delta)
		"glacier_floes":
			_tick_glacier_floes()
		"conveyor_factory":
			_tick_conveyor_factory(delta)
		"sky_airships":
			_tick_sky_airships(delta)


# --- Helpers ---

func _make_mat(col: Color, rough: float = 0.72, unshaded: bool = false, emit_e: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	if col.a < 0.99:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if emit_e > 0.0:
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = emit_e
	return m


func _add_box(parent: Node3D, pos: Vector3, size: Vector3, mat: Material, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.material_override = mat
	parent.add_child(mi)
	return mi


func _add_cyl(parent: Node3D, pos: Vector3, r_top: float, r_bot: float, h: float, mat: Material, segs: int = 12, rot_deg: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r_top
	cm.bottom_radius = r_bot
	cm.height = h
	cm.radial_segments = segs
	mi.mesh = cm
	mi.position = pos
	mi.rotation_degrees = rot_deg
	mi.material_override = mat
	parent.add_child(mi)
	return mi


func _add_wall_collider(parent: StaticBody3D, pos: Vector3, size: Vector3) -> CollisionShape3D:
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	cs.position = pos
	parent.add_child(cs)
	return cs


func _set_lighting(sky_top: Color, sky_hor: Color, key_col: Color, key_e: float, rim_col: Color) -> void:
	var p := get_parent()
	if p == null:
		return
	var we := p.get_node_or_null("WorldEnvironment") as WorldEnvironment
	if we and we.environment and we.environment.sky and we.environment.sky.sky_material is ProceduralSkyMaterial:
		var sm := we.environment.sky.sky_material as ProceduralSkyMaterial
		sm.sky_top_color = sky_top
		sm.sky_horizon_color = sky_hor
		sm.ground_horizon_color = sky_hor.darkened(0.25)
	var kl := p.get_node_or_null("KeyLight") as DirectionalLight3D
	if kl:
		kl.light_color = key_col
		kl.light_energy = key_e
	var rl := p.get_node_or_null("RimLight") as DirectionalLight3D
	if rl:
		rl.light_color = rim_col


func _build_modular_soil_plots(disabled_cells: Array, soil_col: Color, trim_col: Color, ring_col: Color) -> void:
	var soil_m := _make_mat(soil_col, 0.92)
	var trim_m := _make_mat(trim_col, 0.72)
	var ring_m := _make_mat(ring_col, 0.65)
	var ring_mesh := TorusMesh.new()
	ring_mesh.inner_radius = 0.21
	ring_mesh.outer_radius = 0.26
	ring_mesh.rings = 16
	ring_mesh.ring_segments = 6

	for gx in range(5):
		for gy in range(5):
			var cell := Vector2i(gx, gy)
			if cell in disabled_cells:
				continue
			var wp := grid_manager.grid_to_world(cell, 0.0) if grid_manager else Vector3(gx - 2, 0.0, gy - 2)
			_add_box(_world_root, wp + Vector3(0.0, 0.04, 0.0), Vector3(0.95, 0.08, 0.95), trim_m)
			_add_box(_world_root, wp + Vector3(0.0, 0.068, 0.0), Vector3(0.84, 0.036, 0.84), soil_m)
			var rm := MeshInstance3D.new()
			rm.mesh = ring_mesh
			rm.position = wp + Vector3(0.0, 0.086, 0.0)
			rm.scale = Vector3(1.0, 0.4, 1.0)
			rm.material_override = ring_m
			_world_root.add_child(rm)


# --- STAGE 2: RIVER FERRY CROSSING ---

func _build_river_ferry(stage: Dictionary) -> void:
	_set_lighting(Color("#46A7D8"), Color("#C9EFF8"), Color(1.0, 0.95, 0.84), 0.98, Color("#9EE8FF"))

	# Sparkling turquoise river spanning whole view beneath islands
	_add_box(_world_root, Vector3(0.0, -0.30, 0.5), Vector3(40.0, 0.20, 40.0), _make_mat(Color("#2BA5D9"), 0.16))
	# White river foam strips flowing along Z
	var foam_m := _make_mat(Color(0.86, 0.97, 1.0, 0.65), 0.3, true)
	for fz in [-3.2, -1.6, 0.0, 1.8, 3.6]:
		_add_box(_world_root, Vector3(-0.2 + sin(fz) * 0.18, -0.19, fz), Vector3(0.18, 0.02, 0.95), foam_m)

	# Left Island & Right Island timber decks
	var wood_a := _make_mat(Color("#C49A5A"), 0.78)
	var bank_m := _make_mat(Color("#4F9E5F"), 0.90)
	var post_m := _make_mat(Color("#6E4B2B"), 0.78)
	_add_box(_world_root, Vector3(-3.05, -0.06, 0.70), Vector3(4.85, 0.14, 10.6), wood_a)
	_add_box(_world_root, Vector3(-4.20, -0.10, -2.50), Vector3(3.20, 0.16, 4.8), bank_m)
	_add_box(_world_root, Vector3( 3.05, -0.06, 0.70), Vector3(4.85, 0.14, 10.6), wood_a)
	_add_box(_world_root, Vector3( 4.20, -0.10, -2.50), Vector3(3.20, 0.16, 4.8), bank_m)

	# Wooden pier pilings along river edge
	for pz in [-3.6, -1.8, 0.0, 1.8, 3.6]:
		_add_cyl(_world_root, Vector3(-0.72, 0.12, pz), 0.11, 0.13, 0.56, post_m, 8)
		_add_cyl(_world_root, Vector3( 0.72, 0.12, pz), 0.11, 0.13, 0.56, post_m, 8)

	# Lily pads floating in the chasm
	var lily_m := _make_mat(Color("#4AB85C"), 0.75)
	for lp in [Vector3(0.18, -0.18, -3.5), Vector3(-0.22, -0.18, 2.8), Vector3(0.15, -0.18, 4.3)]:
		_add_cyl(_world_root, lp, 0.34, 0.34, 0.03, lily_m, 14)

	_build_modular_soil_plots(stage["disabled_cells"], Color("#5C3D28"), Color("#8F6538"), Color("#C96A42"))

	# Moving Wooden Ferry Raft gliding along Z!
	ferry_raft_node = Node3D.new()
	ferry_raft_node.name = "MovingFerryRaft"
	_add_box(ferry_raft_node, Vector3(0.0, -0.02, 0.0), Vector3(1.38, 0.10, 1.76), _make_mat(Color("#D8A662"), 0.72))
	for rx in [-0.45, 0.0, 0.45]:
		_add_box(ferry_raft_node, Vector3(rx, 0.04, 0.0), Vector3(0.38, 0.04, 1.66), post_m)
	# Bright red/cream rope bumpers on front/back ends
	_add_box(ferry_raft_node, Vector3(0.0, 0.12, -0.84), Vector3(1.36, 0.16, 0.10), _make_mat(Color("#D95B4B"), 0.6))
	_add_box(ferry_raft_node, Vector3(0.0, 0.12,  0.84), Vector3(1.36, 0.16, 0.10), _make_mat(Color("#D95B4B"), 0.6))
	_world_root.add_child(ferry_raft_node)

	var body := StaticBody3D.new()
	body.name = "RiverGapBody"
	_river_wall_north = _add_wall_collider(body, Vector3(0.0, 0.6, -4.0), Vector3(1.05, 1.4, 4.0))
	_river_wall_south = _add_wall_collider(body, Vector3(0.0, 0.6,  4.0), Vector3(1.05, 1.4, 4.0))
	_world_root.add_child(body)
	_prev_raft_z = 0.0


func _tick_river_ferry(delta: float) -> void:
	if ferry_raft_node == null:
		return
	var rz := sin(_t * 0.78) * 2.15
	var raft_vz := (rz - _prev_raft_z) / maxf(delta, 0.001)
	_prev_raft_z = rz
	ferry_raft_node.position = Vector3(0.0, 0.0, rz)

	# Keep river gap open strictly across the raft width (rz ± 0.90)
	if _river_wall_north:
		var n_end := rz - 0.90
		var n_start := -5.2
		var n_len := maxf(0.2, n_end - n_start)
		(_river_wall_north.shape as BoxShape3D).size = Vector3(1.05, 1.4, n_len)
		_river_wall_north.position = Vector3(0.0, 0.6, (n_start + n_end) * 0.5)
	if _river_wall_south:
		var s_start := rz + 0.90
		var s_end := 5.8
		var s_len := maxf(0.2, s_end - s_start)
		(_river_wall_south.shape as BoxShape3D).size = Vector3(1.05, 1.4, s_len)
		_river_wall_south.position = Vector3(0.0, 0.6, (s_start + s_end) * 0.5)

	if grid_manager:
		for p_node in grid_manager._registered_players:
			if not is_instance_valid(p_node):
				continue
			var on_raft := absf(p_node.global_position.x) <= 0.74 and absf(p_node.global_position.z - rz) <= 0.95
			if p_node.has_method("set_external_velocity"):
				p_node.call("set_external_velocity", Vector3(0.0, 0.0, raft_vz) if on_raft else Vector3.ZERO)


# --- STAGE 3: BUSY MARKET STREET ---

func _build_market_street(stage: Dictionary) -> void:
	_set_lighting(Color("#5462A6"), Color("#F5AD7E"), Color("#FFD399"), 1.02, Color("#FFB07A"))

	# Wide cobblestone sidewalks & dark asphalt road across middle row z=0!
	var stone_m := _make_mat(Color("#D4C2A5"), 0.88)
	var curb_m := _make_mat(Color("#9B8A72"), 0.82)
	var road_m := _make_mat(Color("#3D3B42"), 0.92)
	var stripe_m := _make_mat(Color("#FFF5DA"), 0.75, true)

	_add_box(_world_root, Vector3(0.3, -0.06, -2.90), Vector3(13.2, 0.14, 4.76), stone_m)
	_add_box(_world_root, Vector3(0.3, -0.06,  3.10), Vector3(13.2, 0.14, 5.16), stone_m)
	_add_box(_world_root, Vector3(0.3, -0.10,  0.00), Vector3(24.0, 0.10, 1.18), road_m)
	_add_box(_world_root, Vector3(0.3, -0.01, -0.56), Vector3(13.2, 0.08, 0.12), curb_m)
	_add_box(_world_root, Vector3(0.3, -0.01,  0.56), Vector3(13.2, 0.08, 0.12), curb_m)

	# White crosswalk stripes along center & outer lanes
	for cx in [-2.0, 0.0, 2.0]:
		for sz in [-0.36, -0.12, 0.12, 0.36]:
			_add_box(_world_root, Vector3(cx, -0.04, sz), Vector3(0.55, 0.015, 0.13), stripe_m)

	# Colorful striped European market stalls & awnings along back edge!
	var stall_colors := [Color("#D94E41"), Color("#3C99DC"), Color("#E6A935"), Color("#56A84E")]
	var cream_m := _make_mat(Color("#FFF5E4"), 0.78)
	for i in range(4):
		var sx := -3.6 + float(i) * 2.55
		var awning_m := _make_mat(stall_colors[i], 0.65)
		_add_box(_world_root, Vector3(sx, 0.45, -4.45), Vector3(2.05, 0.90, 0.92), _make_mat(Color("#8E5B37"), 0.78))
		_add_box(_world_root, Vector3(sx, 1.95, -4.35), Vector3(2.15, 0.18, 1.35), awning_m, Vector3(18.0, 0.0, 0.0))
		_add_box(_world_root, Vector3(sx - 0.55, 1.97, -4.35), Vector3(0.38, 0.19, 1.36), cream_m, Vector3(18.0, 0.0, 0.0))
		_add_box(_world_root, Vector3(sx + 0.55, 1.97, -4.35), Vector3(0.38, 0.19, 1.36), cream_m, Vector3(18.0, 0.0, 0.0))
		for px in [-0.95, 0.95]:
			_add_cyl(_world_root, Vector3(sx + px, 1.05, -3.95), 0.06, 0.06, 2.1, _make_mat(Color("#5E3D26"), 0.8), 8)

	# Crosswalk warning beacons
	for bx in [-3.1, 3.1]:
		var b_mat := _make_mat(Color("#FFD23F"), 0.35, true, 1.0)
		_warning_beacons.append(b_mat)
		_add_cyl(_world_root, Vector3(bx, 0.55, -0.78), 0.05, 0.06, 1.1, _make_mat(Color("#38343B"), 0.5), 8)
		var lamp := MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = 0.16
		sp.height = 0.32
		lamp.mesh = sp
		lamp.position = Vector3(bx, 1.15, -0.78)
		lamp.material_override = b_mat
		_world_root.add_child(lamp)

	_build_modular_soil_plots(stage["disabled_cells"], Color("#5C3D28"), Color("#B07A54"), Color("#D46A42"))

	# 2 Passing 3D Farm Delivery Carts!
	var cart_cols := [Color("#E05344"), Color("#3D7EC7")]
	for i in range(2):
		var cart := Node3D.new()
		cart.name = "DeliveryCart_%d" % i
		_add_box(cart, Vector3(0.0, 0.34, 0.0), Vector3(1.52, 0.34, 0.86), _make_mat(Color("#9A653A"), 0.72))
		_add_box(cart, Vector3(-0.28, 0.68, 0.0), Vector3(0.68, 0.42, 0.70), _make_mat(cart_cols[i], 0.55))
		_add_box(cart, Vector3( 0.42, 0.60, 0.0), Vector3(0.48, 0.30, 0.66), _make_mat(Color("#FFD23F"), 0.55))
		var w_mat := _make_mat(Color("#2D2726"), 0.85)
		for wx in [-0.52, 0.52]:
			for wz in [-0.46, 0.46]:
				_add_cyl(cart, Vector3(wx, 0.17, wz), 0.18, 0.18, 0.10, w_mat, 10, Vector3(90.0, 0.0, 0.0))
		cart.position = Vector3(-5.0 + float(i) * 8.5, 0.0, 0.0)
		_world_root.add_child(cart)
		delivery_carts.append(cart)


func _tick_market_street(delta: float) -> void:
	var warning_on := false
	for c_node in delivery_carts:
		var cart := c_node as Node3D
		cart.position.x += delta * 3.8
		if cart.position.x > 8.5:
			cart.position.x = -8.5
		if cart.position.x > -5.5 and cart.position.x < 3.5:
			warning_on = true

		if grid_manager:
			for p_node in grid_manager._registered_players:
				if not is_instance_valid(p_node):
					continue
				if absf(p_node.global_position.x - cart.position.x) < 0.92 and absf(p_node.global_position.z - cart.position.z) < 0.62:
					if p_node.get("stun_timer") <= 0.05 and p_node.has_method("apply_knockback"):
						var push_z := 1.0 if p_node.global_position.z >= 0.0 else -1.0
						p_node.call("apply_knockback", Vector3(0.0, 0.0, push_z), 10.5, 0.55)
						grid_manager.spawn_floating_text(p_node.global_position + Vector3(0.0, 1.4, 0.0), "BEEP BEEP!", Color("#FFD23F"))

	var pulse := 0.5 + 0.5 * sin(_t * 16.0)
	for bm in _warning_beacons:
		bm.albedo_color = Color("#FF4C3B") if (warning_on and pulse > 0.45) else Color("#FFD23F")


# --- STAGE 4: GLACIER ICE FLOES ---

func _build_glacier_floes(stage: Dictionary) -> void:
	_set_lighting(Color("#5E98D4"), Color("#DCEFFF"), Color("#EBF6FF"), 0.94, Color("#A8DCFF"))

	# Deep arctic ocean
	_add_box(_world_root, Vector3(0.0, -0.34, 0.5), Vector3(40.0, 0.20, 40.0), _make_mat(Color("#255F8E"), 0.14))

	var ice_top := _make_mat(Color("#EAF6FF"), 0.22)
	var ice_side := _make_mat(Color("#9CD2F2"), 0.30)

	# 3 Separate Floating Iceberg Decks!
	# North Glacier (Basket sits here!)
	_add_box(_world_root, Vector3(0.0, -0.06, -2.55), Vector3(6.4, 0.18, 2.85), ice_side)
	_add_box(_world_root, Vector3(0.0,  0.00, -2.55), Vector3(6.1, 0.08, 2.65), ice_top)
	# West Ice Deck
	_add_box(_world_root, Vector3(-2.85, -0.06, 1.75), Vector3(4.5, 0.18, 6.2), ice_side)
	_add_box(_world_root, Vector3(-2.85,  0.00, 1.75), Vector3(4.2, 0.08, 5.9), ice_top)
	# East Ice Deck
	_add_box(_world_root, Vector3( 2.85, -0.06, 1.75), Vector3(4.5, 0.18, 6.2), ice_side)
	_add_box(_world_root, Vector3( 2.85,  0.00, 1.75), Vector3(4.2, 0.08, 5.9), ice_top)

	# Distant snowy iceberg peaks & frosted pines
	var snow_m := _make_mat(Color("#F0FAFF"), 0.72)
	for pos in [Vector3(-6.2, 0.6, -4.5), Vector3(6.4, 0.7, -4.4), Vector3(-6.8, 0.4, 1.5), Vector3(6.8, 0.5, 1.8)]:
		_add_cyl(_world_root, pos, 0.12, 1.15, 2.2, snow_m, 6)

	_build_modular_soil_plots(stage["disabled_cells"], Color("#5D7B91"), Color("#A8D8F5"), Color("#E6F7FF"))

	# Sliding Center Ice Floe gliding left-right across center gap!
	ice_floe_node = Node3D.new()
	ice_floe_node.name = "SlidingIceFloe"
	_add_box(ice_floe_node, Vector3(0.0, -0.04, 0.0), Vector3(1.55, 0.14, 1.85), ice_side)
	_add_box(ice_floe_node, Vector3(0.0,  0.02, 0.0), Vector3(1.38, 0.06, 1.68), ice_top)
	_world_root.add_child(ice_floe_node)

	var body := StaticBody3D.new()
	body.name = "GlacierGapBody"
	_floe_wall_l = _add_wall_collider(body, Vector3(0.0, 0.6, 1.9), Vector3(0.95, 1.4, 2.0))
	_floe_wall_r = _add_wall_collider(body, Vector3(0.0, 0.6, 3.6), Vector3(0.95, 1.4, 2.0))
	_world_root.add_child(body)


func _tick_glacier_floes() -> void:
	if ice_floe_node == null:
		return
	var fx := sin(_t * 0.68) * 0.75
	ice_floe_node.position = Vector3(fx, 0.0, 0.25)
	# Bridge is passable when floe is reasonably centered; gently open front edge otherwise
	var bridged := absf(fx) < 0.62
	if _floe_wall_l:
		_floe_wall_l.disabled = bridged


# --- STAGE 5: CONVEYOR FACTORY KITCHEN ---

func _build_conveyor_factory(stage: Dictionary) -> void:
	_set_lighting(Color("#2D252C"), Color("#8F5D3A"), Color("#FFD194"), 1.00, Color("#FF9D4D"))

	var floor_m := _make_mat(Color("#474147"), 0.82)
	var wall_m := _make_mat(Color("#5E4B42"), 0.84)
	var brass_m := _make_mat(Color("#D4A13E"), 0.30)
	var belt_m := _make_mat(Color("#262429"), 0.85)
	var chev_m := _make_mat(Color("#FFD23F"), 0.45, true)

	_add_box(_world_root, Vector3(0.3, -0.06, 0.65), Vector3(13.0, 0.14, 11.2), floor_m)
	_add_box(_world_root, Vector3(0.3, 1.45, -4.65), Vector3(13.2, 3.1, 0.35), wall_m)
	# Horizontal brass pipe across back wall
	_add_cyl(_world_root, Vector3(0.3, 2.25, -4.35), 0.16, 0.16, 12.6, brass_m, 10, Vector3(0.0, 0.0, 90.0))

	# 3 Spinning Brass Gears on back wall!
	for gx in [-3.4, 0.3, 4.0]:
		var gear := Node3D.new()
		gear.position = Vector3(gx, 1.85, -4.35)
		_add_cyl(gear, Vector3.ZERO, 0.62, 0.62, 0.12, brass_m, 12, Vector3(90.0, 0.0, 0.0))
		for k in range(6):
			var a := k * (TAU / 6.0)
			_add_box(gear, Vector3(cos(a) * 0.62, sin(a) * 0.62, 0.0), Vector3(0.24, 0.24, 0.14), brass_m, Vector3(0.0, 0.0, rad_to_deg(a)))
		_world_root.add_child(gear)
		_factory_gears.append(gear)

	# Central Brass Boiler Island Obstacle ((2,1)..(2,3))
	var boiler := StaticBody3D.new()
	boiler.name = "CentralBoiler"
	_add_wall_collider(boiler, Vector3(0.0, 0.65, 0.0), Vector3(0.92, 1.3, 2.90))
	_add_box(boiler, Vector3(0.0, 0.42, 0.0), Vector3(0.90, 0.84, 2.86), _make_mat(Color("#7A4929"), 0.58))
	_add_cyl(boiler, Vector3(0.0, 0.92, -0.75), 0.32, 0.36, 0.95, brass_m, 14)
	_add_cyl(boiler, Vector3(0.0, 0.92,  0.75), 0.32, 0.36, 0.95, brass_m, 14)
	_world_root.add_child(boiler)

	# Top Conveyor Belt (row y=0 -> z=-2.0, pushes RIGHT +X!)
	_add_box(_world_root, Vector3(0.0, 0.02, -2.0), Vector3(5.30, 0.08, 0.96), belt_m)
	for i in range(6):
		var ch := _add_box(_world_root, Vector3(-2.4 + float(i) * 0.96, 0.072, -2.0), Vector3(0.22, 0.02, 0.66), chev_m)
		_top_chevrons.append(ch)

	# Bottom Conveyor Belt (row y=4 -> z=+2.0, pushes LEFT -X!)
	_add_box(_world_root, Vector3(0.0, 0.02, 2.0), Vector3(5.30, 0.08, 0.96), belt_m)
	for i in range(6):
		var ch := _add_box(_world_root, Vector3(-2.4 + float(i) * 0.96, 0.072, 2.0), Vector3(0.22, 0.02, 0.66), chev_m)
		_bot_chevrons.append(ch)

	_build_modular_soil_plots(stage["disabled_cells"], Color("#594030"), Color("#8F693D"), Color("#D4A13E"))

	# 2 Periodic Steam Vents at (1,2) and (3,2)!
	var steam_m := _make_mat(Color(0.95, 0.98, 1.0, 0.68), 0.5, true)
	for sc: Vector2i in _steam_cells:
		var wp := grid_manager.grid_to_world(sc, 0.09) if grid_manager else Vector3.ZERO
		_add_cyl(_world_root, wp, 0.30, 0.34, 0.06, _make_mat(Color("#2D282C"), 0.5), 12)
		var puff := Node3D.new()
		puff.position = wp
		for k in range(3):
			var sp := MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 0.24 - float(k) * 0.04
			sm.height = sm.radius * 1.8
			sp.mesh = sm
			sp.position = Vector3(0.0, 0.28 + float(k) * 0.34, 0.0)
			sp.material_override = steam_m
			puff.add_child(sp)
		puff.visible = false
		_world_root.add_child(puff)
		_steam_puffs.append(puff)


func _tick_conveyor_factory(delta: float) -> void:
	for i in range(_factory_gears.size()):
		_factory_gears[i].rotation.z += delta * (1.2 if i % 2 == 0 else -1.0)

	# Scroll conveyor chevrons
	for ch in _top_chevrons:
		ch.position.x += delta * 2.4
		if ch.position.x > 2.55:
			ch.position.x = -2.55
	for ch in _bot_chevrons:
		ch.position.x -= delta * 2.4
		if ch.position.x < -2.55:
			ch.position.x = 2.55

	# Periodic steam vents (5s cycle: 2.5s idle, 2.5s blasting steam!)
	_steam_cycle_t += delta
	if _steam_cycle_t >= 5.0:
		_steam_cycle_t = 0.0
	steam_vents_active = (_steam_cycle_t >= 2.5)
	for pf in _steam_puffs:
		pf.visible = steam_vents_active
		if steam_vents_active:
			pf.scale = Vector3.ONE * (0.95 + 0.14 * sin(_t * 14.0))

	# Push players standing on belts + burn/roast on active steam vents!
	if grid_manager:
		for p_node in grid_manager._registered_players:
			if not is_instance_valid(p_node):
				continue
			var push := Vector3.ZERO
			var px: float = p_node.global_position.x
			var pz: float = p_node.global_position.z
			if absf(px) <= 2.65:
				if absf(pz + 2.0) <= 0.50:
					push = Vector3(2.55, 0.0, 0.0)
				elif absf(pz - 2.0) <= 0.50:
					push = Vector3(-2.55, 0.0, 0.0)
			if p_node.has_method("set_external_velocity"):
				p_node.call("set_external_velocity", push)

			if steam_vents_active:
				for sc: Vector2i in _steam_cells:
					var wp := grid_manager.grid_to_world(sc, 0.08)
					if Vector2(px - wp.x, pz - wp.z).length() <= 0.55 and p_node.has_method("apply_burn"):
						p_node.call("apply_burn", 0.9)


# --- STAGE 6: TWIN SKY AIRSHIPS FINALE ---

func _build_sky_airships(stage: Dictionary) -> void:
	_set_lighting(Color("#1A204C"), Color("#8F4E94"), Color("#FFE2B8"), 1.00, Color("#D29BFF"))

	var cloud_m := _make_mat(Color(0.92, 0.90, 0.98, 0.85), 0.92)
	var hull_m := _make_mat(Color("#7D4A32"), 0.72)
	var deck_m := _make_mat(Color("#A86E46"), 0.76)
	var brass_m := _make_mat(Color("#E8B84A"), 0.30)
	var lantern_m := _make_mat(Color("#FFD23F"), 0.35, true, 2.2)

	# Floating clouds deep below the airships
	for cp in [Vector3(-5.0, -1.8, -2.5), Vector3(0.0, -2.1, -0.5), Vector3(5.2, -1.9, -2.2), Vector3(-2.5, -2.0, 3.8), Vector3(3.0, -1.8, 3.5)]:
		var sp := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 2.4
		sm.height = 1.6
		sp.mesh = sm
		sp.position = cp
		sp.material_override = cloud_m
		_world_root.add_child(sp)

	# Twin Wooden Airship Hulls!
	for sx in [-2.85, 2.85]:
		_add_box(_world_root, Vector3(sx, -0.06, 0.70), Vector3(4.50, 0.14, 9.8), deck_m)
		_add_box(_world_root, Vector3(sx, -0.45, 0.70), Vector3(4.30, 0.65, 9.4), hull_m)
		# Brass railings & golden glowing carnival lanterns
		for lz in [-3.4, -1.4, 0.6, 2.6, 4.4]:
			var rail_x := sx + (-2.22 if sx < 0 else 2.22)
			_add_cyl(_world_root, Vector3(rail_x, 0.45, lz), 0.06, 0.06, 0.90, brass_m, 8)
			var lt := MeshInstance3D.new()
			var lsp := SphereMesh.new()
			lsp.radius = 0.14
			lsp.height = 0.28
			lt.mesh = lsp
			lt.position = Vector3(rail_x, 0.95, lz)
			lt.material_override = lantern_m
			_world_root.add_child(lt)
		# Spinning wooden side propellers
		for pz in [-1.8, 2.2]:
			var prop := Node3D.new()
			prop.position = Vector3(sx + (-2.65 if sx < 0 else 2.65), -0.35, pz)
			_add_box(prop, Vector3.ZERO, Vector3(0.08, 1.45, 0.22), brass_m)
			_add_box(prop, Vector3.ZERO, Vector3(0.08, 0.22, 1.45), brass_m)
			_world_root.add_child(prop)
			_propellers.append(prop)

	_build_modular_soil_plots(stage["disabled_cells"], Color("#5C3D28"), Color("#B07648"), Color("#FFD23F"))

	# Alternating Retractable Sky Gangplanks!
	var plank_m := _make_mat(Color("#E3B462"), 0.68)
	gangplank_top = Node3D.new()
	gangplank_top.name = "GangplankTop"
	gangplank_top.position = Vector3(0.0, 0.02, -1.70)
	_add_box(gangplank_top, Vector3.ZERO, Vector3(1.55, 0.10, 1.08), plank_m)
	_world_root.add_child(gangplank_top)

	gangplank_bottom = Node3D.new()
	gangplank_bottom.name = "GangplankBottom"
	gangplank_bottom.position = Vector3(0.0, 0.02, 1.70)
	_add_box(gangplank_bottom, Vector3.ZERO, Vector3(1.55, 0.10, 1.08), plank_m)
	_world_root.add_child(gangplank_bottom)

	# Chasm wall segments blocking retracted gaps along x=0
	var cbody := StaticBody3D.new()
	cbody.name = "AirshipChasmBody"
	_airship_wall_top = _add_wall_collider(cbody, Vector3(0.0, 0.6, -1.70), Vector3(0.95, 1.4, 1.15))
	_airship_wall_mid = _add_wall_collider(cbody, Vector3(0.0, 0.6,  0.00), Vector3(0.95, 1.4, 2.25))
	_airship_wall_bot = _add_wall_collider(cbody, Vector3(0.0, 0.6,  1.70), Vector3(0.95, 1.4, 1.15))
	_world_root.add_child(cbody)

	top_bridge_open = true
	_bridge_timer = 9.0
	_apply_bridge_state()


func _apply_bridge_state() -> void:
	if gangplank_top:
		gangplank_top.visible = top_bridge_open
	if gangplank_bottom:
		gangplank_bottom.visible = not top_bridge_open
	if _airship_wall_top:
		_airship_wall_top.disabled = top_bridge_open
	if _airship_wall_bot:
		_airship_wall_bot.disabled = not top_bridge_open


func _tick_sky_airships(delta: float) -> void:
	for i in range(_propellers.size()):
		_propellers[i].rotation.x += delta * (8.5 if i % 2 == 0 else -8.5)

	_bridge_timer -= delta
	if _bridge_timer <= 0.0:
		top_bridge_open = not top_bridge_open
		_bridge_timer = 9.0
		_apply_bridge_state()
		if grid_manager:
			grid_manager.emit_signal("status_message", "BRIDGES SHIFTING! Cross on the %s gangplank!" % ("NORTH" if top_bridge_open else "SOUTH"))
