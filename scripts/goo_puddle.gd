class_name GooPuddle
extends Node3D

var scrub_progress: float = 0.0
var is_cleaned: bool = false
var _mesh: MeshInstance3D = null
var _label: Label3D = null


func setup(col: Color, world_pos: Vector3) -> void:
	name = "GooPuddle"
	position = Vector3(world_pos.x, 0.02, world_pos.z)

	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(col.r, col.g, col.b, 0.86)
	mat.roughness = 0.16
	mat.emission_enabled = true
	mat.emission = col
	mat.emission_energy_multiplier = 0.45
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA

	_mesh = MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.62
	cyl.bottom_radius = 0.68
	cyl.height = 0.032
	cyl.radial_segments = 16
	_mesh.mesh = cyl
	_mesh.material_override = mat
	add_child(_mesh)

	for off: Vector3 in [Vector3(0.45, 0.0, 0.25), Vector3(-0.42, 0.0, -0.22)]:
		var blob := MeshInstance3D.new()
		var bc := CylinderMesh.new()
		bc.top_radius = 0.22
		bc.bottom_radius = 0.24
		bc.height = 0.028
		bc.radial_segments = 10
		blob.mesh = bc
		blob.position = off
		blob.material_override = mat
		add_child(blob)

	_label = Label3D.new()
	_label.text = "EVIDENCE! [Space] MOP"
	_label.font_size = 24
	_label.position = Vector3(0.0, 0.68, 0.0)
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.modulate = Color("#FF75EA")
	_label.outline_size = 7
	_label.outline_modulate = Color("#241812")
	add_child(_label)


func scrub(amount: float = 0.52) -> bool:
	if is_cleaned:
		return true
	scrub_progress = minf(1.0, scrub_progress + amount)
	var k := maxf(0.18, 1.0 - scrub_progress * 0.82)
	scale = Vector3(k, 1.0, k)
	if scrub_progress >= 1.0:
		is_cleaned = true
		queue_free()
		return true
	return false
