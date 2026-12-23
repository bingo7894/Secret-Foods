class_name ProjectileArc
extends Node3D

signal landed(projectile: ProjectileArc, cell: Vector2i)

var projectile_id: int = 0
var produce_id: String = "popcorn"
var base_value: int = 20
var value_bonus_mult: float = 1.0
var chain_step: int = 1
var tags: Array[String] = []
var target_cell: Vector2i = Vector2i.ZERO
var move_dir: Vector2i = Vector2i(1, 0)
var flight_duration: float = 0.65
var arc_height: float = 1.0
var is_flying: bool = false
var last_paddle_player_id: int = -1
var paddle_hits: int = 0
var is_paddle_highlighted: bool = false
var tape_freeze_timer: float = 0.0

var _start_pos: Vector3 = Vector3.ZERO
var _end_pos: Vector3 = Vector3.ZERO
var _elapsed: float = 0.0
var _spin_speed: Vector3 = Vector3(4.5, 6.2, 2.8)
var _pulse_time: float = 0.0

var _visual_root: Node3D
var _mesh_holder: Node3D
var _puff_mats: Array[StandardMaterial3D] = []
var _landing_ring: MeshInstance3D
var _landing_ring_mat: StandardMaterial3D = null
var _highlight_ring: MeshInstance3D = null
var _highlight_ring_mat: StandardMaterial3D = null
var _hitbox: Area3D
var _base_visual_scale: Vector3 = Vector3.ONE


func _init() -> void:
	_build_visual()
	_build_hitbox()


func _process(delta: float) -> void:
	if not is_flying:
		return
	if tape_freeze_timer > 0.0:
		tape_freeze_timer = maxf(0.0, tape_freeze_timer - delta)
		if is_paddle_highlighted and _highlight_ring and is_instance_valid(_highlight_ring):
			_pulse_time += delta
			_highlight_ring.rotate_y(delta * 4.5)
		return
	_elapsed += delta
	var t: float = clampf(_elapsed / maxf(flight_duration, 0.05), 0.0, 1.0)
	var pos: Vector3 = _start_pos.lerp(_end_pos, t)
	pos.y += 4.0 * arc_height * t * (1.0 - t)
	global_position = pos

	if _visual_root:
		_visual_root.rotate_x(_spin_speed.x * delta)
		_visual_root.rotate_y(_spin_speed.y * delta)
		_visual_root.rotate_z(_spin_speed.z * delta)

	if _landing_ring and is_instance_valid(_landing_ring):
		var s: float = lerpf(1.35, 0.62, t)
		if is_paddle_highlighted:
			s *= 1.25
		_landing_ring.scale = Vector3(s, 1.0, s)

	if is_paddle_highlighted and _highlight_ring and is_instance_valid(_highlight_ring):
		_pulse_time += delta
		_highlight_ring.rotate_y(delta * 4.5)
		var hs: float = 1.0 + 0.12 * sin(_pulse_time * 16.0)
		_highlight_ring.scale = Vector3(hs, hs, hs)

	if t >= 1.0:
		is_flying = false
		set_paddle_highlight(false)
		_cleanup_ring()
		emit_signal("landed", self, target_cell)


func freeze_on_tape(duration: float = 2.5) -> void:
	if tape_freeze_timer > 0.0:
		return
	tape_freeze_timer = duration


func setup_produce(p_produce_id: String) -> void:
	produce_id = p_produce_id
	_rebuild_produce_mesh()
	_refresh_tag_visuals()


func launch(
	from_pos: Vector3,
	to_pos: Vector3,
	p_target_cell: Vector2i,
	p_dir: Vector2i,
	p_duration: float = 0.65,
	p_arc_height: float = 1.0
) -> void:
	_start_pos = from_pos
	_end_pos = to_pos
	target_cell = p_target_cell
	move_dir = p_dir
	flight_duration = p_duration
	arc_height = p_arc_height
	_elapsed = 0.0
	is_flying = true
	global_position = from_pos
	_ensure_landing_ring()


func apply_tag(tag_name: String) -> void:
	match tag_name:
		"Roasted":
			if "Burnt" in tags:
				return
			if "Roasted" in tags:
				tags.erase("Roasted")
				tags.append("Burnt")
			else:
				tags.append("Roasted")
		"Juicy":
			if "Burnt" in tags:
				tags.erase("Burnt")
			if not ("Juicy" in tags):
				tags.append("Juicy")
		"Fizzy":
			if not ("Fizzy" in tags):
				tags.append("Fizzy")
				chain_step += 1
		"Hand-Tossed":
			if not ("Hand-Tossed" in tags):
				tags.append("Hand-Tossed")
		"Glazed":
			if not ("Glazed" in tags):
				tags.append("Glazed")
		_:
			if not (tag_name in tags):
				tags.append(tag_name)
	_refresh_tag_visuals()


func has_tag(tag_name: String) -> bool:
	return tag_name in tags


func get_flight_progress() -> float:
	return clampf(_elapsed / maxf(flight_duration, 0.05), 0.0, 1.0)


func compute_payout() -> int:
	if "Burnt" in tags:
		return 0
	var tag_mult: float = 1.0
	if "Roasted" in tags:
		tag_mult *= 1.5
	if "Juicy" in tags:
		tag_mult *= 1.5
	if "Hand-Tossed" in tags:
		tag_mult *= 1.5
	if "Glazed" in tags:
		tag_mult *= 3.0
	var chain_mult: float = 1.0 + float(maxi(0, chain_step - 1)) * 0.15
	return int(round(float(base_value) * tag_mult * value_bonus_mult * chain_mult))


func set_paddle_highlight(active: bool) -> void:
	if is_paddle_highlighted == active:
		return
	is_paddle_highlighted = active
	if _highlight_ring and is_instance_valid(_highlight_ring):
		_highlight_ring.visible = active
	if _landing_ring_mat != null:
		_landing_ring_mat.albedo_color = Color(1.0, 0.824, 0.247, 0.95) if active else Color(0.18, 0.14, 0.10, 0.55)
	_refresh_tag_visuals()


func _refresh_tag_visuals() -> void:
	var col := Color("#F03855") if produce_id == "berry" else Color("#FFF6D6")
	var emit_col := Color.BLACK
	var emit_energy := 0.0
	var rough := 0.44 if produce_id == "berry" else 0.55
	var target_scale := _base_visual_scale

	if "Burnt" in tags:
		col = Color("#2B2624")
		emit_col = Color("#FF6A24")
		emit_energy = 0.25
		rough = 0.85
	else:
		if "Roasted" in tags:
			col = Color("#FF8A4B") if produce_id == "berry" else Color("#FFD466")
		if "Juicy" in tags:
			target_scale *= 1.30
			col = col.lerp(Color("#8AD4FF"), 0.28)
			rough = 0.28
		if "Fizzy" in tags:
			emit_col = Color("#FFEE66")
			emit_energy = 0.35
		if "Hand-Tossed" in tags:
			emit_col = Color("#FFBA3B")
			emit_energy = 0.50
		if "Glazed" in tags:
			col = Color("#FF6AD5")
			emit_col = Color("#FF6AD5")
			emit_energy = 0.55
			rough = 0.18

	if is_paddle_highlighted:
		emit_col = Color("#FFD23F")
		emit_energy = maxf(emit_energy, 0.85)

	if _visual_root:
		_visual_root.scale = target_scale
	for m in _puff_mats:
		m.albedo_color = col
		m.roughness = rough
		if emit_energy > 0.0:
			m.emission_enabled = true
			m.emission = emit_col
			m.emission_energy_multiplier = emit_energy
		else:
			m.emission_enabled = false


func _ensure_landing_ring() -> void:
	_cleanup_ring()
	if not is_inside_tree() or get_parent() == null:
		return
	_landing_ring = MeshInstance3D.new()
	_landing_ring.name = "LandingRing_%d" % projectile_id
	var torus := TorusMesh.new()
	torus.inner_radius = 0.18
	torus.outer_radius = 0.25
	torus.rings = 14
	torus.ring_segments = 6
	_landing_ring.mesh = torus
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.824, 0.247, 0.95) if is_paddle_highlighted else Color(0.18, 0.14, 0.10, 0.55)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_landing_ring_mat = mat
	_landing_ring.material_override = mat
	get_parent().add_child(_landing_ring)
	_landing_ring.global_position = Vector3(_end_pos.x, maxf(0.03, _end_pos.y - 0.13), _end_pos.z)


func _cleanup_ring() -> void:
	if _landing_ring and is_instance_valid(_landing_ring):
		_landing_ring.queue_free()
		_landing_ring = null
	_landing_ring_mat = null


func _exit_tree() -> void:
	_cleanup_ring()


func _build_visual() -> void:
	_visual_root = Node3D.new()
	_visual_root.name = "VisualRoot"
	add_child(_visual_root)

	# Glowing gold halo shown whenever this airborne produce is inside a player's Leaf Paddle reach
	_highlight_ring = MeshInstance3D.new()
	_highlight_ring.name = "PaddleHighlightRing"
	var h_tor := TorusMesh.new()
	h_tor.inner_radius = 0.28
	h_tor.outer_radius = 0.35
	h_tor.rings = 20
	h_tor.ring_segments = 8
	_highlight_ring.mesh = h_tor
	_highlight_ring.rotation_degrees = Vector3(18.0, 0.0, 0.0)
	_highlight_ring_mat = StandardMaterial3D.new()
	_highlight_ring_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_highlight_ring_mat.albedo_color = Color("#FFD23F")
	_highlight_ring_mat.emission_enabled = true
	_highlight_ring_mat.emission = Color("#FFD23F")
	_highlight_ring_mat.emission_energy_multiplier = 1.6
	_highlight_ring_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_highlight_ring_mat.render_priority = 3
	_highlight_ring.material_override = _highlight_ring_mat
	_highlight_ring.visible = false
	add_child(_highlight_ring)

	_mesh_holder = Node3D.new()
	_mesh_holder.name = "MeshHolder"
	_visual_root.add_child(_mesh_holder)
	_rebuild_produce_mesh()


func _rebuild_produce_mesh() -> void:
	if _mesh_holder == null:
		return
	for ch in _mesh_holder.get_children():
		ch.queue_free()
	_puff_mats.clear()

	var model_path := "res://assets/models/produce_berry.glb" if produce_id == "berry" else "res://assets/models/produce_popcorn.glb"
	if ResourceLoader.exists(model_path):
		var scene: PackedScene = load(model_path)
		if scene:
			var inst := scene.instantiate()
			_mesh_holder.add_child(inst)
			_collect_and_clone_materials(inst)
			if not _puff_mats.is_empty():
				return

	# Fallback chunky 3-puff popcorn cluster / berry sphere
	if produce_id == "berry":
		var b_mi := MeshInstance3D.new()
		var bs := SphereMesh.new()
		bs.radius = 0.135
		bs.height = 0.28
		b_mi.mesh = bs
		var bm := StandardMaterial3D.new()
		bm.albedo_color = Color("#F03855")
		bm.roughness = 0.44
		b_mi.material_override = bm
		_puff_mats.append(bm)
		_mesh_holder.add_child(b_mi)
		return

	var offsets := [
		[Vector3(0.0, 0.04, 0.0), 0.11],
		[Vector3(-0.08, -0.02, 0.05), 0.085],
		[Vector3(0.08, -0.02, -0.04), 0.088],
	]
	for info in offsets:
		var puff := MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = info[1]
		sp.height = info[1] * 1.9
		sp.radial_segments = 10
		sp.rings = 7
		puff.mesh = sp
		puff.position = info[0]
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color("#FFF6D6")
		mat.roughness = 0.55
		puff.material_override = mat
		_puff_mats.append(mat)
		_mesh_holder.add_child(puff)


func _collect_and_clone_materials(node: Node) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is StandardMaterial3D:
					var cloned := mat.duplicate() as StandardMaterial3D
					mi.set_surface_override_material(s, cloned)
					_puff_mats.append(cloned)
	for child in node.get_children():
		_collect_and_clone_materials(child)


func _build_hitbox() -> void:
	# Forgiving hitbox (~1.5x visual radius) for Step 3 mid-air Leaf Paddle deflections
	_hitbox = Area3D.new()
	_hitbox.name = "Hitbox"
	var cs := CollisionShape3D.new()
	var sph := SphereShape3D.new()
	sph.radius = 0.36
	cs.shape = sph
	_hitbox.add_child(cs)
	add_child(_hitbox)
