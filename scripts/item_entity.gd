class_name ItemEntity
extends Node3D

enum ItemKind {
	RAW_BOAR,
	RAW_DEER,
	PREPPED_BOAR,
	PREPPED_DEER,
	DISH_BOAR_STEAK,
	DISH_DEER_BURGER,
	BURNT_DISH,
	EVIDENCE_BOAR_CAP,
	EVIDENCE_DEER_CASE,
	LURE_SODA,
}

const MODEL_BOAR_MEAT := "res://assets/models/item_meat_boar.glb"
const MODEL_DEER_MEAT := "res://assets/models/item_meat_deer.glb"
const MODEL_PLATE := "res://assets/models/item_plate_dish.glb"
const MODEL_LURE_SODA := "res://assets/models/item_lure_soda.glb"

var kind: ItemKind = ItemKind.RAW_BOAR
var is_flying: bool = false
var _start_pos: Vector3 = Vector3.ZERO
var _end_pos: Vector3 = Vector3.ZERO
var _flight_t: float = 0.0
var _flight_dur: float = 0.35
var _label: Label3D = null
var _label_visible_override: bool = true
var _visual_root: Node3D = null


func set_label_visible(vis: bool) -> void:
	_label_visible_override = vis
	if _label:
		_label.visible = vis


func setup(p_kind: ItemKind) -> void:
	kind = p_kind
	_rebuild_visual()


func is_evidence() -> bool:
	return kind == ItemKind.EVIDENCE_BOAR_CAP or kind == ItemKind.EVIDENCE_DEER_CASE


func is_cooked_dish() -> bool:
	return kind == ItemKind.DISH_BOAR_STEAK or kind == ItemKind.DISH_DEER_BURGER


func is_raw_meat() -> bool:
	return kind == ItemKind.RAW_BOAR or kind == ItemKind.RAW_DEER


func is_prepped_meat() -> bool:
	return kind == ItemKind.PREPPED_BOAR or kind == ItemKind.PREPPED_DEER


func is_lure_soda() -> bool:
	return kind == ItemKind.LURE_SODA


func get_display_name() -> String:
	match kind:
		ItemKind.RAW_BOAR: return "RAW BOAR"
		ItemKind.RAW_DEER: return "RAW DEER"
		ItemKind.PREPPED_BOAR: return "CHOPPED BOAR"
		ItemKind.PREPPED_DEER: return "CHOPPED DEER"
		ItemKind.DISH_BOAR_STEAK: return "BOAR STEAK!"
		ItemKind.DISH_DEER_BURGER: return "VENISON BURGER!"
		ItemKind.BURNT_DISH: return "BURNT!"
		ItemKind.EVIDENCE_BOAR_CAP: return "EVIDENCE: CAP!"
		ItemKind.EVIDENCE_DEER_CASE: return "EVIDENCE: ANTLER!"
		ItemKind.LURE_SODA: return "CHILI SODA!"
	return "ITEM"


func toss_to(from_pos: Vector3, to_pos: Vector3, duration: float = 0.35) -> void:
	_start_pos = from_pos
	_end_pos = to_pos
	_flight_t = 0.0
	_flight_dur = maxf(0.15, duration)
	is_flying = true
	global_position = from_pos


func _process(delta: float) -> void:
	if is_flying:
		_flight_t += delta
		var t := clampf(_flight_t / _flight_dur, 0.0, 1.0)
		var p := _start_pos.lerp(_end_pos, t)
		p.y += 4.0 * 0.95 * t * (1.0 - t)
		global_position = p
		if _visual_root:
			_visual_root.rotate_y(delta * 9.0)
		if t >= 1.0:
			is_flying = false
			if _visual_root:
				_visual_root.rotation = Vector3.ZERO
	elif is_evidence() and _label:
		var pulse := 0.92 + 0.14 * sin(Time.get_ticks_msec() * 0.012)
		_label.scale = Vector3(pulse, pulse, pulse)


func _rebuild_visual() -> void:
	if _visual_root:
		_visual_root.queue_free()
	_visual_root = Node3D.new()
	add_child(_visual_root)

	var model_path := ""
	var label_col := Color("#FFF5DA")
	match kind:
		ItemKind.RAW_BOAR, ItemKind.PREPPED_BOAR:
			model_path = MODEL_BOAR_MEAT
			label_col = Color("#FF94C2")
		ItemKind.RAW_DEER, ItemKind.PREPPED_DEER:
			model_path = MODEL_DEER_MEAT
			label_col = Color("#FF8A75")
		ItemKind.DISH_BOAR_STEAK, ItemKind.DISH_DEER_BURGER:
			model_path = MODEL_PLATE
			label_col = Color("#FFD23F")
		ItemKind.BURNT_DISH:
			model_path = MODEL_PLATE
			label_col = Color("#6B6462")
		ItemKind.EVIDENCE_BOAR_CAP:
			label_col = Color("#FF5A4E")
		ItemKind.EVIDENCE_DEER_CASE:
			label_col = Color("#FF5A4E")
		ItemKind.LURE_SODA:
			model_path = MODEL_LURE_SODA
			label_col = Color("#FF6B6B")

	if model_path != "" and ResourceLoader.exists(model_path):
		var sc: PackedScene = load(model_path)
		if sc:
			var inst := sc.instantiate() as Node3D
			var sc_f := 1.05 if is_cooked_dish() else (0.78 if is_prepped_meat() else 1.0)
			inst.scale = Vector3(sc_f, sc_f, sc_f)
			if kind == ItemKind.BURNT_DISH:
				_tint_all(inst, Color("#262120"))
			elif is_prepped_meat():
				_tint_all(inst, Color("#FFE2A8"))
			_visual_root.add_child(inst)
	else:
		_build_evidence_prop()

	if _label:
		_label.queue_free()
	_label = Label3D.new()
	_label.text = get_display_name()
	_label.font_size = 26
	_label.position = Vector3(0.0, 0.62, 0.0)
	_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_label.modulate = label_col
	_label.outline_size = 10
	_label.outline_modulate = Color("#1A100B")
	_label.visible = _label_visible_override
	add_child(_label)


func _build_evidence_prop() -> void:
	var mat := StandardMaterial3D.new()
	mat.roughness = 0.45
	if kind == ItemKind.EVIDENCE_BOAR_CAP:
		mat.albedo_color = Color("#F07A2E")
		var cap := MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = 0.19
		sp.height = 0.22
		cap.mesh = sp
		cap.position = Vector3(0.0, 0.11, 0.0)
		cap.material_override = mat
		_visual_root.add_child(cap)
		var brim := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.28, 0.04, 0.18)
		brim.mesh = bm
		brim.position = Vector3(0.0, 0.07, 0.14)
		brim.material_override = mat
		_visual_root.add_child(brim)
	else:
		mat.albedo_color = Color("#E8C374")
		var ant1 := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.024
		cm.bottom_radius = 0.040
		cm.height = 0.34
		ant1.mesh = cm
		ant1.position = Vector3(-0.08, 0.12, 0.0)
		ant1.rotation_degrees = Vector3(0.0, 0.0, 28.0)
		ant1.material_override = mat
		_visual_root.add_child(ant1)
		var ant2 := MeshInstance3D.new()
		ant2.mesh = cm
		ant2.position = Vector3(0.08, 0.12, 0.0)
		ant2.rotation_degrees = Vector3(0.0, 0.0, -28.0)
		ant2.material_override = mat
		_visual_root.add_child(ant2)


func _tint_all(node: Node, col: Color) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var m := mi.get_active_material(s)
				if m is StandardMaterial3D:
					var c := m.duplicate() as StandardMaterial3D
					c.albedo_color = c.albedo_color.lerp(col, 0.65)
					mi.set_surface_override_material(s, c)
	for ch in node.get_children():
		_tint_all(ch, col)
