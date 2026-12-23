class_name ThrownPot
extends Node3D

signal landed(thrown_pot: ThrownPot, plant: BasePlant, land_pos: Vector3, thrower_id: int)

var plant: BasePlant = null
var thrower_id: int = -1
var aim_dir: Vector2i = Vector2i(1, 0)
var target_cell: Vector2i = Vector2i(-1, -1)
var expected_outcome: String = "crash"

var _start_pos: Vector3 = Vector3.ZERO
var _end_pos: Vector3 = Vector3.ZERO
var _duration: float = 0.42
var _arc_height: float = 1.15
var _elapsed: float = 0.0
var _is_flying: bool = false

var _spin_holder: Node3D
var _target_ring: MeshInstance3D


func launch(
	p_plant: BasePlant,
	from_pos: Vector3,
	to_pos: Vector3,
	p_thrower_id: int,
	p_aim_dir: Vector2i,
	p_outcome: String = "crash",
	p_target_cell: Vector2i = Vector2i(-1, -1),
	p_duration: float = 0.42,
	p_arc_height: float = 1.15
) -> void:
	plant = p_plant
	thrower_id = p_thrower_id
	aim_dir = p_aim_dir
	expected_outcome = p_outcome
	target_cell = p_target_cell
	_start_pos = from_pos
	_end_pos = to_pos
	_duration = maxf(0.18, p_duration)
	_arc_height = p_arc_height
	_elapsed = 0.0
	_is_flying = true

	global_position = from_pos
	_spin_holder = Node3D.new()
	_spin_holder.name = "SpinHolder"
	add_child(_spin_holder)

	if plant != null:
		if plant.get_parent() != null:
			plant.get_parent().remove_child(plant)
		_spin_holder.add_child(plant)
		plant.position = Vector3.ZERO
		plant.set_facing(aim_dir, false)

	_build_target_ring()


func _process(delta: float) -> void:
	if not _is_flying:
		return
	_elapsed += delta
	var t := clampf(_elapsed / _duration, 0.0, 1.0)
	var pos := _start_pos.lerp(_end_pos, t)
	pos.y += 4.0 * _arc_height * t * (1.0 - t)
	global_position = pos

	if _spin_holder:
		_spin_holder.rotate_x(delta * 8.5)
		_spin_holder.rotate_z(delta * 3.5)

	if _target_ring and is_instance_valid(_target_ring):
		var s := lerpf(1.25, 0.72, t)
		_target_ring.scale = Vector3(s, 0.25, s)

	if t >= 1.0:
		_is_flying = false
		_cleanup_ring()
		if _spin_holder:
			_spin_holder.rotation = Vector3.ZERO
		emit_signal("landed", self, plant, _end_pos, thrower_id)


func _build_target_ring() -> void:
	if get_parent() == null:
		return
	_target_ring = MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.34
	tor.outer_radius = 0.44
	tor.rings = 20
	tor.ring_segments = 6
	_target_ring.mesh = tor

	var col := Color("#FF5A4E")
	if expected_outcome == "plant":
		col = Color("#5CE66E")
	elif expected_outcome == "catch":
		col = Color("#4EB8FF")
	col.a = 0.85

	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = col
	_target_ring.material_override = mat
	get_parent().add_child(_target_ring)
	_target_ring.global_position = Vector3(_end_pos.x, maxf(0.04, _end_pos.y + 0.04), _end_pos.z)
	_target_ring.scale = Vector3(1.25, 0.25, 1.25)


func _cleanup_ring() -> void:
	if _target_ring and is_instance_valid(_target_ring):
		_target_ring.queue_free()
		_target_ring = null


func _exit_tree() -> void:
	_cleanup_ring()
