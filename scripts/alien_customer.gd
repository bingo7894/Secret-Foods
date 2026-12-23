class_name AlienCustomer
extends CharacterBody3D

signal panicked_escaped(customer: AlienCustomer)
signal bonked_dropped(species: int, world_pos: Vector3, was_witnessed: bool)
signal order_expired(customer: AlienCustomer)

enum Species { BOAR, DEER }
enum State {
	ENTERING,
	SEATED,
	GOING_RESTROOM,
	IN_RESTROOM,
	GOING_SMOKING,
	IN_SMOKING,
	LEAVING,
	PANIC_WITNESS,
}

const BOAR_MODEL := "res://assets/models/alien_boar.glb"
const DEER_MODEL := "res://assets/models/alien_deer.glb"
const VISION_RANGE := 3.6
const VISION_HALF_ANGLE_DEG := 52.0
const OUTLINE_COLOR := Color("#4A2E1B")

var species: Species = Species.BOAR
var state: State = State.ENTERING
var table_index: int = 0
var desired_dish: ItemEntity.ItemKind = ItemEntity.ItemKind.DISH_BOAR_STEAK
var order_time_left: float = 75.0
var order_max_time: float = 75.0
var routine_timer: float = 8.0
var secluded_timer: float = 12.0
var wants_smoke_next: bool = false
var is_served: bool = false
var has_been_bonked: bool = false

var game_manager: DinerGameManager = null
var diner_world: DinerWorld = null

var _waypoints: Array[Vector3] = []
var _visual_root: Node3D
var _vision_mesh: MeshInstance3D
var _vision_mat: StandardMaterial3D
var _status_label: Label3D
var _scan_timer: float = 0.25
var _forward_vec: Vector3 = Vector3(0.0, 0.0, 1.0)
static var _outline_mat: StandardMaterial3D = null


func setup(p_species: Species, p_table_idx: int, p_desired: ItemEntity.ItemKind, p_smoke_pref: bool, p_patience: float = 75.0) -> void:
	species = p_species
	table_index = p_table_idx
	desired_dish = p_desired
	wants_smoke_next = p_smoke_pref
	order_max_time = p_patience
	order_time_left = p_patience
	name = "Alien_%s_%d" % ["Boar" if species == Species.BOAR else "Deer", p_table_idx]

	collision_layer = 4
	collision_mask = 1
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.28
	cap.height = 1.10
	cs.shape = cap
	cs.position = Vector3(0.0, 0.55, 0.0)
	add_child(cs)

	_visual_root = Node3D.new()
	add_child(_visual_root)

	var path := BOAR_MODEL if species == Species.BOAR else DEER_MODEL
	if ResourceLoader.exists(path):
		var sc: PackedScene = load(path)
		if sc:
			var inst := sc.instantiate() as Node3D
			_visual_root.add_child(inst)
			_apply_face_and_outline(inst)

	_build_vision_cone()
	_build_status_label()

	var approach := DinerWorld.TABLE_APPROACH[clampi(table_index, 0, DinerWorld.TABLE_APPROACH.size() - 1)]
	position = DinerWorld.ENTRANCE_POS
	_waypoints = [approach]
	state = State.ENTERING
	routine_timer = randf_range(6.5, 11.0)


func get_order_name() -> String:
	return "Boar Steak" if desired_dish == ItemEntity.ItemKind.DISH_BOAR_STEAK else "Venison Burger"


func _physics_process(delta: float) -> void:
	if has_been_bonked:
		return

	# Walk along waypoints if any
	if not _waypoints.is_empty():
		var target := _waypoints[0]
		var to_t := Vector3(target.x - global_position.x, 0.0, target.z - global_position.z)
		var speed := 4.4 if state == State.PANIC_WITNESS else 2.25
		if to_t.length() <= 0.22:
			_waypoints.remove_at(0)
			if _waypoints.is_empty():
				_on_arrived()
		else:
			var dir := to_t.normalized()
			_forward_vec = dir
			velocity = dir * speed
			_visual_root.rotation.y = atan2(dir.x, dir.z)
			_visual_root.position.y = absf(sin(Time.get_ticks_msec() * 0.015)) * 0.07
			move_and_slide()
	else:
		velocity = Vector3.ZERO
		_visual_root.position.y = move_toward(_visual_root.position.y, 0.0, delta * 1.5)

	# State timers
	match state:
		State.SEATED:
			if not is_served:
				order_time_left -= delta
				if order_time_left <= 0.0:
					emit_signal("order_expired", self)
					_start_leaving()
					return
				routine_timer -= delta
				if routine_timer <= 0.0:
					_start_secluded_break()
		State.IN_RESTROOM, State.IN_SMOKING:
			secluded_timer -= delta
			if _status_label:
				_status_label.text = "[Space] BONK! (%.0fs)" % maxf(0.0, secluded_timer)
				_status_label.modulate = Color("#FF6A4E")
			if secluded_timer <= 0.0:
				_return_to_seat()

	# Wet Floor Sign intercepts approaching restroom customers
	if state == State.GOING_RESTROOM and diner_world != null and diner_world.is_restroom_blocked():
		if global_position.z > -0.82 and global_position.distance_to(DinerWorld.RESTROOM_DOOR) < 1.75:
			var approach := DinerWorld.TABLE_APPROACH[clampi(table_index, 0, DinerWorld.TABLE_APPROACH.size() - 1)]
			_waypoints = [Vector3(-3.15, 0.0, 0.25), Vector3(-3.15, 0.0, 2.15), approach]
			state = State.ENTERING
			routine_timer = randf_range(8.0, 12.0)
			if game_manager:
				game_manager.spawn_popup(global_position + Vector3(0.0, 1.55, 0.0), "WET FLOOR!", Color("#FFD23F"))
			if _status_label:
				_status_label.text = "Wet Floor! Returning..."
				_status_label.modulate = Color("#FFD23F")

	# Periodically scan vision cone for alien goo or dropped evidence!
	if state != State.PANIC_WITNESS and state != State.LEAVING:
		_scan_timer -= delta
		if _scan_timer <= 0.0:
			_scan_timer = 0.25
			_scan_for_evidence()


func _step_out_of_booth() -> void:
	var idx := clampi(table_index, 0, DinerWorld.TABLE_SEATS.size() - 1)
	var seat := DinerWorld.TABLE_SEATS[idx]
	if state == State.SEATED or global_position.y > 0.05 or global_position.distance_to(seat) < 0.55:
		global_position = DinerWorld.TABLE_APPROACH[idx]


func _on_arrived() -> void:
	match state:
		State.ENTERING:
			state = State.SEATED
			global_position = DinerWorld.TABLE_SEATS[clampi(table_index, 0, DinerWorld.TABLE_SEATS.size() - 1)]
			_forward_vec = Vector3(-1.0, 0.0, 0.0)
			_visual_root.rotation.y = atan2(-1.0, 0.0)
			_update_badge()
		State.GOING_RESTROOM:
			state = State.IN_RESTROOM
			secluded_timer = randf_range(10.0, 14.0)
			_forward_vec = Vector3(0.0, 0.0, 1.0)
			_visual_root.rotation.y = 0.0
		State.GOING_SMOKING:
			state = State.IN_SMOKING
			secluded_timer = randf_range(10.0, 14.0)
			_forward_vec = Vector3(-1.0, 0.0, 0.0)
			_visual_root.rotation.y = atan2(-1.0, 0.0)
		State.LEAVING:
			queue_free()
		State.PANIC_WITNESS:
			emit_signal("panicked_escaped", self)
			queue_free()


func _route_to_restroom() -> Array[Vector3]:
	return [Vector3(-3.15, 0.0, 2.15), Vector3(-3.15, 0.0, 0.25), DinerWorld.RESTROOM_DOOR, DinerWorld.RESTROOM_SPOT]


func _route_to_smoking() -> Array[Vector3]:
	if table_index == 2:
		return [Vector3(-0.48, 0.0, 2.15), Vector3(-0.48, 0.0, 0.35), DinerWorld.ALLEY_SIDE_DOOR, DinerWorld.SMOKING_SPOT]
	return [Vector3(-0.48, 0.0, 2.15), Vector3(-0.48, 0.0, 0.35), DinerWorld.ALLEY_SIDE_DOOR, DinerWorld.SMOKING_SPOT]


func force_restroom_break() -> bool:
	if has_been_bonked or is_served or state == State.PANIC_WITNESS or state == State.LEAVING:
		return false
	_step_out_of_booth()
	state = State.GOING_RESTROOM
	_waypoints = _route_to_restroom()
	wants_smoke_next = true
	if _status_label:
		_status_label.text = "URGENT RESTROOM!!"
		_status_label.modulate = Color("#FF6B6B")
	return true


func force_smoking_break() -> bool:
	if has_been_bonked or is_served or state == State.PANIC_WITNESS or state == State.LEAVING:
		return false
	_step_out_of_booth()
	state = State.GOING_SMOKING
	_waypoints = _route_to_smoking()
	wants_smoke_next = false
	if _status_label:
		_status_label.text = "Radio -> Smoke Break!"
		_status_label.modulate = Color("#FF74B8")
	return true


func _start_secluded_break() -> void:
	if not wants_smoke_next and diner_world != null and diner_world.is_restroom_blocked():
		routine_timer = 3.0
		return
	_step_out_of_booth()
	if wants_smoke_next:
		state = State.GOING_SMOKING
		_waypoints = _route_to_smoking()
		if _status_label:
			_status_label.text = "Smoke Break..."
			_status_label.modulate = Color("#FF74B8")
	else:
		state = State.GOING_RESTROOM
		_waypoints = _route_to_restroom()
		if _status_label:
			_status_label.text = "Restroom..."
			_status_label.modulate = Color("#7AE0FF")
	wants_smoke_next = not wants_smoke_next


func _return_to_seat() -> void:
	var approach := DinerWorld.TABLE_APPROACH[clampi(table_index, 0, DinerWorld.TABLE_APPROACH.size() - 1)]
	if state == State.IN_RESTROOM:
		_waypoints = [DinerWorld.RESTROOM_DOOR, Vector3(-3.15, 0.0, 0.25), Vector3(-3.15, 0.0, 2.15), approach]
	else:
		_waypoints = [DinerWorld.ALLEY_SIDE_DOOR, Vector3(-0.48, 0.0, 0.35), Vector3(-0.48, 0.0, 2.15), approach]
	state = State.ENTERING
	routine_timer = randf_range(9.0, 14.0)
	_update_badge()


func _start_leaving() -> void:
	_step_out_of_booth()
	state = State.LEAVING
	_waypoints = [Vector3(global_position.x, 0.0, 2.55), DinerWorld.ENTRANCE_POS]
	if _status_label:
		_status_label.text = "Bye!"


func fulfill_order(is_wrong_dish: bool = false) -> void:
	is_served = true
	if _status_label:
		if is_wrong_dish:
			_status_label.text = "WRONG?! 😠"
			_status_label.modulate = Color("#FF9B3D")
		else:
			_status_label.text = "YUM! ★"
			_status_label.modulate = Color("#5CE66E")
	var tw := create_tween()
	tw.tween_interval(1.2)
	tw.tween_callback(_start_leaving)


func trigger_panic(reason: String = "WITNESS!") -> void:
	if state == State.PANIC_WITNESS or has_been_bonked:
		return
	_step_out_of_booth()
	state = State.PANIC_WITNESS
	if _vision_mat:
		_vision_mat.albedo_color = Color(1.0, 0.22, 0.18, 0.42)
	if _status_label:
		_status_label.text = "! %s" % reason
		_status_label.modulate = Color("#FF3B30")
	# Route back to front entrance through doorway cleanly
	if global_position.x < -2.45 and global_position.z < -0.85:
		_waypoints = [DinerWorld.RESTROOM_DOOR, Vector3(-3.15, 0.0, 0.25), Vector3(-3.15, 0.0, 2.55), DinerWorld.ENTRANCE_POS]
	elif global_position.x > 2.65:
		_waypoints = [DinerWorld.ALLEY_SIDE_DOOR, Vector3(-0.48, 0.0, 0.35), Vector3(-0.48, 0.0, 2.55), DinerWorld.ENTRANCE_POS]
	else:
		_waypoints = [Vector3(global_position.x, 0.0, 2.55), DinerWorld.ENTRANCE_POS]


func can_see_point(world_pos: Vector3) -> bool:
	if has_been_bonked or state == State.LEAVING:
		return false
	var from_p := global_position + Vector3(0.0, 0.72, 0.0)
	var to_p := world_pos + Vector3(0.0, 0.55, 0.0)
	var flat_diff := Vector3(to_p.x - from_p.x, 0.0, to_p.z - from_p.z)
	var dist := flat_diff.length()
	if dist > VISION_RANGE:
		return false
	if dist > 0.35:
		var fwd := Vector3(_forward_vec.x, 0.0, _forward_vec.z).normalized()
		var dot := fwd.dot(flat_diff.normalized())
		if dot < cos(deg_to_rad(VISION_HALF_ANGLE_DEG)):
			return false

	# Real physics raycast against Layer 2 (VisionWall)!
	var space := get_world_3d().direct_space_state
	if space == null:
		return false
	var query := PhysicsRayQueryParameters3D.create(from_p, to_p)
	query.collision_mask = 2
	var hit := space.intersect_ray(query)
	return hit.is_empty()


func _scan_for_evidence() -> void:
	if game_manager == null:
		return
	for kb_item in game_manager.knocked_bodies:
		if is_instance_valid(kb_item):
			var kb := kb_item as KnockedOutBody
			if not kb.is_hidden and can_see_point(kb.global_position):
				trigger_panic("SAW A BODY!!")
				game_manager.suspicion = minf(100.0, game_manager.suspicion + 15.0)
				if game_manager.sound:
					game_manager.sound.play_alert()
				game_manager.spawn_popup(global_position + Vector3(0.0, 1.85, 0.0), "SAW A BODY!!", Color("#FF3B30"))
				return
	for p_item in game_manager.goo_puddles:
		if is_instance_valid(p_item) and not (p_item as GooPuddle).is_cleaned:
			if can_see_point((p_item as Node3D).global_position):
				trigger_panic("SPOTTED GOO!")
				if game_manager.sound:
					game_manager.sound.play_alert()
				return
	for it_item in game_manager.loose_items:
		if is_instance_valid(it_item) and (it_item as ItemEntity).is_evidence():
			if can_see_point((it_item as Node3D).global_position):
				trigger_panic("EVIDENCE!")
				if game_manager.sound:
					game_manager.sound.play_alert()
				return


func bonk(was_witnessed: bool) -> void:
	if has_been_bonked:
		return
	has_been_bonked = true
	emit_signal("bonked_dropped", int(species), global_position, was_witnessed)
	queue_free()


func _update_badge() -> void:
	if _status_label == null:
		return
	if is_served:
		_status_label.text = "YUM!"
		_status_label.modulate = Color("#5CE66E")
	else:
		_status_label.text = "Wants: %s" % get_order_name()
		_status_label.modulate = Color("#FFD23F")


func _build_vision_cone() -> void:
	_vision_mesh = MeshInstance3D.new()
	var im := ImmediateMesh.new()
	im.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	var half_rad := deg_to_rad(VISION_HALF_ANGLE_DEG)
	var segs := 14
	for i in range(segs):
		var a0 := lerpf(-half_rad, half_rad, float(i) / float(segs))
		var a1 := lerpf(-half_rad, half_rad, float(i + 1) / float(segs))
		im.surface_add_vertex(Vector3(0.0, 0.04, 0.0))
		im.surface_add_vertex(Vector3(sin(a0) * VISION_RANGE, 0.04, cos(a0) * VISION_RANGE))
		im.surface_add_vertex(Vector3(sin(a1) * VISION_RANGE, 0.04, cos(a1) * VISION_RANGE))
	im.surface_end()
	_vision_mesh.mesh = im
	_vision_mat = StandardMaterial3D.new()
	_vision_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_vision_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_vision_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_vision_mat.albedo_color = Color(1.0, 0.84, 0.20, 0.24)
	_vision_mesh.material_override = _vision_mat
	_visual_root.add_child(_vision_mesh)

	# Crisp outer arc boundary ribbon so vision range reads unmistakably!
	var rim := MeshInstance3D.new()
	var rm := ImmediateMesh.new()
	rm.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	var r_in := VISION_RANGE - 0.08
	for i in range(segs):
		var a0 := lerpf(-half_rad, half_rad, float(i) / float(segs))
		var a1 := lerpf(-half_rad, half_rad, float(i + 1) / float(segs))
		var p0 := Vector3(sin(a0) * r_in, 0.048, cos(a0) * r_in)
		var p1 := Vector3(sin(a0) * VISION_RANGE, 0.048, cos(a0) * VISION_RANGE)
		var p2 := Vector3(sin(a1) * VISION_RANGE, 0.048, cos(a1) * VISION_RANGE)
		var p3 := Vector3(sin(a1) * r_in, 0.048, cos(a1) * r_in)
		rm.surface_add_vertex(p0); rm.surface_add_vertex(p1); rm.surface_add_vertex(p2)
		rm.surface_add_vertex(p0); rm.surface_add_vertex(p2); rm.surface_add_vertex(p3)
	rm.surface_end()
	rim.mesh = rm
	var rim_mat := StandardMaterial3D.new()
	rim_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rim_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	rim_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	rim_mat.albedo_color = Color(1.0, 0.88, 0.24, 0.72)
	rim.material_override = rim_mat
	_visual_root.add_child(rim)


func _build_status_label() -> void:
	_status_label = Label3D.new()
	_status_label.position = Vector3(0.0, 1.72, 0.0)
	_status_label.font_size = 28
	_status_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_status_label.outline_size = 10
	_status_label.outline_modulate = Color("#1A100B")
	_status_label.text = "Entering..."
	add_child(_status_label)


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
