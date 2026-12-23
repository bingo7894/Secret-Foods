class_name KnockedOutBody
extends Node3D

const BOAR_MODEL := "res://assets/models/alien_boar.glb"
const DEER_MODEL := "res://assets/models/alien_deer.glb"
const OUTLINE_COLOR := Color("#4A2E1B")

var species: AlienCustomer.Species = AlienCustomer.Species.BOAR
var is_dragged: bool = false
var is_hidden: bool = false

var _body_pivot: Node3D
var _stars_pivot: Node3D
var _label: Label3D
var _bob_phase: float = 0.0
static var _outline_mat: StandardMaterial3D = null


func setup(p_species: AlienCustomer.Species) -> void:
	species = p_species
	name = "KO_%s" % get_species_name()

	_body_pivot = Node3D.new()
	add_child(_body_pivot)

	var path := BOAR_MODEL if species == AlienCustomer.Species.BOAR else DEER_MODEL
	if ResourceLoader.exists(path):
		var sc: PackedScene = load(path)
		if sc:
			var inst := sc.instantiate() as Node3D
			_body_pivot.add_child(inst)
			_apply_face_and_outline(inst)

	# Lay knocked-out alien flat on the floor in a goofy cartoon sprawl
	_body_pivot.rotation_degrees = Vector3(90.0, 0.0, 0.0)
	_body_pivot.position = Vector3(0.0, 0.24, -0.35)

	_build_dizzy_stars()
	_build_label()
	_refresh_label()


func get_species_name() -> String:
	return "BOAR" if species == AlienCustomer.Species.BOAR else "DEER"


func set_dragged(dragged: bool) -> void:
	is_dragged = dragged
	_refresh_label()


func set_hidden(hidden: bool) -> void:
	is_hidden = hidden
	visible = not hidden
	if hidden:
		is_dragged = false
	_refresh_label()


func _process(delta: float) -> void:
	if not visible or _stars_pivot == null:
		return
	_bob_phase += delta
	_stars_pivot.rotate_y(delta * 4.5)
	_stars_pivot.position.y = 0.62 + sin(_bob_phase * 5.0) * 0.05


func _build_dizzy_stars() -> void:
	_stars_pivot = Node3D.new()
	_stars_pivot.position = Vector3(0.0, 0.62, 0.15)
	add_child(_stars_pivot)

	var star_mat := StandardMaterial3D.new()
	star_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	star_mat.albedo_color = Color("#FFD23F")
	star_mat.emission_enabled = true
	star_mat.emission = Color("#FFD23F")
	star_mat.emission_energy_multiplier = 1.2

	var orbit_radius := 0.30
	for i in range(3):
		var angle := deg_to_rad(float(i) * 120.0)
		var star := MeshInstance3D.new()
		var sm := BoxMesh.new()
		sm.size = Vector3(0.11, 0.11, 0.11)
		star.mesh = sm
		star.material_override = star_mat
		star.position = Vector3(cos(angle) * orbit_radius, 0.0, sin(angle) * orbit_radius)
		star.rotation_degrees = Vector3(45.0, 45.0, 0.0)
		_stars_pivot.add_child(star)


func _build_label() -> void:
	_label = Label3D.new()
	_label.position = Vector3(0.0, 1.05, 0.0)
	_label.font_size = 24
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.outline_size = 7
	_label.outline_modulate = Color("#241812")
	add_child(_label)


func _refresh_label() -> void:
	if _label == null:
		return
	if is_hidden:
		_label.visible = false
		return
	_label.visible = true
	if is_dragged:
		_label.text = "DRAGGING -> PROCESSOR / HIDE"
		_label.modulate = Color("#FF8A4E")
	else:
		_label.text = "KO %s! [E] DRAG" % get_species_name()
		_label.modulate = Color("#FFD23F")


func _apply_face_and_outline(node: Node) -> void:
	if _outline_mat == null:
		_outline_mat = StandardMaterial3D.new()
		_outline_mat.cull_mode = BaseMaterial3D.CULL_FRONT
		_outline_mat.grow = true
		_outline_mat.grow_amount = 0.018
		_outline_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_outline_mat.albedo_color = OUTLINE_COLOR
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is StandardMaterial3D:
					var mn := mat.resource_name.to_lower()
					var cloned := mat.duplicate() as StandardMaterial3D
					var is_face_detail := ("face" in mn or "atlas" in mn or "eye" in mn or "highlight" in mn or "blush" in mn or "brow" in mn or "face" in mi.name.to_lower())
					if is_face_detail:
						cloned.next_pass = null
						if "atlas" in mn:
							cloned.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
							cloned.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
							cloned.render_priority = 2
						elif "highlight" in mn:
							cloned.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
					else:
						cloned.next_pass = _outline_mat
					mi.set_surface_override_material(s, cloned)
	for ch in node.get_children():
		_apply_face_and_outline(ch)
