class_name ElementalHazard
extends Node3D

enum HazardType { FIRE, PUDDLE, MESS, TAPE }

var hazard_type: HazardType = HazardType.FIRE
var radius: float = 0.90
var time_left: float = 9.0

var _flames: Array[Node3D] = []
var _anim_t: float = 0.0
var _extinguishing: bool = false


func setup(h_type: HazardType, world_pos: Vector3, duration: float = 9.0) -> void:
	hazard_type = h_type
	time_left = duration
	position = Vector3(world_pos.x, maxf(world_pos.y, 0.02), world_pos.z)

	match h_type:
		HazardType.FIRE:
			radius = 0.88
			name = "Hazard_Fire"
			_build_fire_visual()
		HazardType.PUDDLE:
			radius = 1.05
			name = "Hazard_Puddle"
			_build_puddle_visual()
		HazardType.MESS:
			radius = 0.95
			name = "Hazard_Mess"
			_build_mess_visual()
		HazardType.TAPE:
			radius = 0.72
			name = "Hazard_Tape"
			_build_tape_visual()


func _process(delta: float) -> void:
	if _extinguishing:
		return
	_anim_t += delta
	time_left -= delta

	if hazard_type == HazardType.FIRE:
		for i in range(_flames.size()):
			var fl := _flames[i]
			var s := 1.0 + 0.16 * sin(_anim_t * 14.0 + float(i) * 2.1)
			fl.scale = Vector3(1.0, s, 1.0)
			fl.rotation.y += delta * (1.8 if i % 2 == 0 else -1.5)

	if time_left <= 0.5:
		var k := clampf(time_left / 0.5, 0.0, 1.0)
		scale = Vector3(k, maxf(0.15, k), k)

	if time_left <= 0.0:
		queue_free()


func extinguish() -> void:
	if _extinguishing:
		return
	_extinguishing = true
	var tw := create_tween()
	tw.tween_property(self, "scale", Vector3(1.25, 0.05, 1.25), 0.22).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_callback(queue_free)


func _make_mat(col: Color, rough: float = 0.45, unshaded: bool = true) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	if col.a < 0.99:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	return m


func _build_fire_visual() -> void:
	# Scorched ember floor disc
	var base := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.72
	cyl.bottom_radius = 0.80
	cyl.height = 0.03
	cyl.radial_segments = 16
	base.mesh = cyl
	base.position = Vector3(0.0, 0.015, 0.0)
	base.material_override = _make_mat(Color(0.32, 0.10, 0.06, 0.86), 0.9, false)
	add_child(base)

	var flame_specs := [
		[Vector3(0.0, 0.30, 0.0), 0.28, 0.62, Color("#FF6A1A")],
		[Vector3(-0.26, 0.22, 0.14), 0.20, 0.44, Color("#FF9B24")],
		[Vector3(0.24, 0.24, -0.15), 0.21, 0.48, Color("#FFD23F")],
	]
	for spec in flame_specs:
		var fl := MeshInstance3D.new()
		var cone := CylinderMesh.new()
		cone.top_radius = 0.02
		cone.bottom_radius = spec[1]
		cone.height = spec[2]
		cone.radial_segments = 8
		fl.mesh = cone
		fl.position = spec[0]
		fl.material_override = _make_mat(spec[3], 0.4, true)
		add_child(fl)
		_flames.append(fl)


func _build_puddle_visual() -> void:
	var puddle_mat := _make_mat(Color(0.32, 0.76, 1.0, 0.72), 0.18, false)
	puddle_mat.metallic = 0.10
	puddle_mat.render_priority = 1

	var blobs := [
		[Vector3(0.0, 0.02, 0.0), 0.92, 0.022],
		[Vector3(0.55, 0.018, 0.35), 0.42, 0.018],
		[Vector3(-0.52, 0.018, -0.32), 0.36, 0.018],
	]
	for b in blobs:
		var mi := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = b[1]
		cyl.bottom_radius = b[1] * 1.04
		cyl.height = b[2]
		cyl.radial_segments = 18
		mi.mesh = cyl
		mi.position = b[0]
		mi.material_override = puddle_mat
		add_child(mi)


func _build_mess_visual() -> void:
	var splat := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.80
	cyl.bottom_radius = 0.86
	cyl.height = 0.024
	cyl.radial_segments = 14
	splat.mesh = cyl
	splat.position = Vector3(0.0, 0.012, 0.0)
	splat.material_override = _make_mat(Color(0.28, 0.20, 0.13, 0.85), 0.95, false)
	add_child(splat)

	var crumb_mat := _make_mat(Color("#FFF0B3"), 0.65, false)
	var shard_mat := _make_mat(Color("#C96A42"), 0.70, false)
	var spots := [
		[Vector3(-0.35, 0.08, -0.25), 0.11, true],
		[Vector3(0.42, 0.07, -0.18), 0.09, false],
		[Vector3(-0.20, 0.09, 0.40), 0.10, true],
		[Vector3(0.30, 0.08, 0.32), 0.12, true],
		[Vector3(0.02, 0.07, -0.42), 0.085, false],
	]
	for sp in spots:
		var ch := MeshInstance3D.new()
		if sp[2]:
			var sph := SphereMesh.new()
			sph.radius = sp[1]
			sph.height = sp[1] * 1.7
			ch.mesh = sph
			ch.material_override = crumb_mat
		else:
			var bm := BoxMesh.new()
			bm.size = Vector3(sp[1] * 2.0, 0.05, sp[1] * 1.4)
			ch.mesh = bm
			ch.rotation_degrees = Vector3(0.0, 32.0, 14.0)
			ch.material_override = shard_mat
		ch.position = sp[0]
		add_child(ch)


func _build_tape_visual() -> void:
	var pad := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(1.05, 0.025, 1.05)
	pad.mesh = bm
	pad.position = Vector3(0.0, 0.015, 0.0)
	pad.material_override = _make_mat(Color(1.0, 0.90, 0.42, 0.88), 0.35, true)
	add_child(pad)

	var cross_mat := _make_mat(Color(1.0, 0.98, 0.88, 0.95), 0.25, true)
	for rot_y: float in [45.0, -45.0]:
		var strip := MeshInstance3D.new()
		var sm := BoxMesh.new()
		sm.size = Vector3(1.12, 0.032, 0.18)
		strip.mesh = sm
		strip.position = Vector3(0.0, 0.022, 0.0)
		strip.rotation_degrees = Vector3(0.0, rot_y, 0.0)
		strip.material_override = cross_mat
		add_child(strip)
