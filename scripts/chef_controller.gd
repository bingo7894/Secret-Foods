class_name ChefController
extends CharacterBody3D

const CHEF_MODEL := "res://assets/models/chef_player.glb"
const ACCENT_COLORS: Array[Color] = [Color("#3B7DD8"), Color("#F26D5B")]
const DRAG_SPEED_MULT := 0.65

@export var player_index: int = 0
@export var move_speed: float = 5.2

var game_manager: DinerGameManager = null
var diner_world: DinerWorld = null
var held_item: ItemEntity = null
var dragged_body: KnockedOutBody = null
var forward_vec: Vector3 = Vector3(0.0, 0.0, 1.0)

var _visual_root: Node3D
var _hold_anchor: Node3D
var _drag_anchor: Node3D
var _action_cd: float = 0.0


func _ready() -> void:
	game_manager = get_parent().get_node_or_null("DinerGameManager") as DinerGameManager
	diner_world = get_parent().get_node_or_null("DinerWorld") as DinerWorld

	collision_layer = 4
	collision_mask = 1
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.30
	cap.height = 1.15
	cs.shape = cap
	cs.position = Vector3(0.0, 0.575, 0.0)
	add_child(cs)

	_visual_root = Node3D.new()
	add_child(_visual_root)

	if ResourceLoader.exists(CHEF_MODEL):
		var sc: PackedScene = load(CHEF_MODEL)
		if sc:
			var inst := sc.instantiate() as Node3D
			_visual_root.add_child(inst)
			_tint_and_fix_materials(inst, ACCENT_COLORS[clampi(player_index, 0, 1)])

	_hold_anchor = Node3D.new()
	_hold_anchor.position = Vector3(0.0, 0.72, 0.55)
	_visual_root.add_child(_hold_anchor)

	_drag_anchor = Node3D.new()
	_drag_anchor.position = Vector3(0.0, 0.0, -0.78)
	_visual_root.add_child(_drag_anchor)

	var lbl := Label3D.new()
	lbl.text = "P%d" % (player_index + 1)
	lbl.font_size = 32
	lbl.position = Vector3(0.0, 1.56, 0.0)
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = ACCENT_COLORS[clampi(player_index, 0, 1)]
	lbl.outline_size = 8
	lbl.outline_modulate = Color.WHITE
	_visual_root.add_child(lbl)


func get_effective_move_speed() -> float:
	if dragged_body != null and is_instance_valid(dragged_body):
		return move_speed * DRAG_SPEED_MULT
	return move_speed


func reset_carried() -> void:
	if held_item != null and is_instance_valid(held_item):
		held_item.queue_free()
	held_item = null
	dragged_body = null


func _physics_process(delta: float) -> void:
	if _action_cd > 0.0:
		_action_cd -= delta

	var eff_speed := get_effective_move_speed()
	var dragging := dragged_body != null and is_instance_valid(dragged_body)
	var mv := _read_input()
	var dir := Vector3(mv.x, 0.0, mv.y)
	if dir.length_squared() > 0.001:
		dir = dir.normalized()
		forward_vec = dir
		velocity = dir * eff_speed
		_visual_root.rotation.y = lerp_angle(_visual_root.rotation.y, atan2(dir.x, dir.z), minf(1.0, delta * 14.0))
		var bob_freq := 0.011 if dragging else 0.016
		var bob_amp := 0.045 if dragging else 0.08
		_visual_root.position.y = absf(sin(Time.get_ticks_msec() * bob_freq)) * bob_amp
	else:
		velocity = velocity.move_toward(Vector3.ZERO, eff_speed * 10.0 * delta)
		_visual_root.position.y = move_toward(_visual_root.position.y, 0.0, delta * 2.0)

	velocity.y = 0.0
	move_and_slide()
	position.y = 0.0


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey):
		return
	var ke := event as InputEventKey
	if not ke.pressed or ke.echo:
		return

	if player_index == 0:
		match ke.physical_keycode:
			KEY_E: try_interact()
			KEY_SPACE: try_bonk_or_mop()
			KEY_Q: try_toss()
	else:
		match ke.physical_keycode:
			KEY_ENTER, KEY_KP_ENTER: try_interact()
			KEY_SHIFT:
				if ke.location == KEY_LOCATION_RIGHT:
					try_bonk_or_mop()
			KEY_SLASH: try_toss()


func _read_input() -> Vector2:
	var v := Vector2.ZERO
	if player_index == 0:
		if Input.is_physical_key_pressed(KEY_A): v.x -= 1.0
		if Input.is_physical_key_pressed(KEY_D): v.x += 1.0
		if Input.is_physical_key_pressed(KEY_W): v.y -= 1.0
		if Input.is_physical_key_pressed(KEY_S): v.y += 1.0
	else:
		if Input.is_physical_key_pressed(KEY_LEFT): v.x -= 1.0
		if Input.is_physical_key_pressed(KEY_RIGHT): v.x += 1.0
		if Input.is_physical_key_pressed(KEY_UP): v.y -= 1.0
		if Input.is_physical_key_pressed(KEY_DOWN): v.y += 1.0
	return v


func try_interact() -> bool:
	if diner_world == null or game_manager == null or not game_manager.is_shift_active():
		return false

	if dragged_body != null and not is_instance_valid(dragged_body):
		dragged_body = null

	# 0. When dragging a knocked-out alien body: feed processor, hide in spot, or drop!
	if dragged_body != null:
		var proc_st := diner_world.find_nearest_station(global_position, 1.72)
		if not proc_st.is_empty() and str(proc_st["kind"]) == "processor":
			if diner_world.start_processing_body(proc_st, dragged_body):
				game_manager.consume_knocked_body(dragged_body)
				dragged_body = null
				game_manager.spawn_popup((proc_st["node"] as Node3D).global_position + Vector3(0.0, 1.5, 0.0), "PROCESSING...", Color("#FF9B3D"))
				return true
			game_manager.spawn_popup((proc_st["node"] as Node3D).global_position + Vector3(0.0, 1.5, 0.0), "PROCESSOR BUSY!", Color("#FF5A4E"))
			return false

		var hide_spot := diner_world.find_nearest_hide_spot(global_position, 1.95)
		if not hide_spot.is_empty():
			if diner_world.stash_body_in_spot(hide_spot, dragged_body):
				dragged_body = null
				game_manager.notify_evidence_changed()
				game_manager.spawn_popup((hide_spot["node"] as Node3D).global_position + Vector3(0.0, 1.5, 0.0), "BODY HIDDEN!", Color("#7AE0FF"))
				return true
			game_manager.spawn_popup((hide_spot["node"] as Node3D).global_position + Vector3(0.0, 1.5, 0.0), "SPOT FULL!", Color("#FF5A4E"))
			return false

		var body_to_drop := dragged_body
		dragged_body = null
		if body_to_drop.get_parent() != null:
			body_to_drop.get_parent().remove_child(body_to_drop)
		game_manager.get_parent().add_child(body_to_drop)
		var drop_bp := global_position - forward_vec * 0.45
		drop_bp.y = 0.0
		body_to_drop.position = drop_bp
		body_to_drop.rotation = Vector3(0.0, _visual_root.rotation.y, 0.0)
		body_to_drop.set_dragged(false)
		return true

	# 1. Serve Lure Soda or cooked dish to seated customer!
	if held_item != null and held_item.is_lure_soda():
		var lure_cust := game_manager.find_nearest_customer(global_position, 2.05, true)
		if lure_cust != null and game_manager.serve_lure_soda_to_customer(held_item, lure_cust):
			held_item = null
			return true

	if held_item != null and held_item.is_cooked_dish():
		var customer := game_manager.find_nearest_customer(global_position, 2.05, true)
		if customer != null:
			var served := game_manager.serve_dish_to_customer(held_item, customer)
			if served:
				held_item = null
				return true

	# 1b. Helpful feedback if player presses E beside a seated diner while holding wrong item
	if held_item != null and not held_item.is_cooked_dish() and not held_item.is_lure_soda():
		var near_diner := game_manager.find_nearest_customer(global_position, 2.05, true)
		if near_diner != null:
			var hint := "BURN IN INCINERATOR!" if (held_item.is_evidence() or held_item.kind == ItemEntity.ItemKind.BURNT_DISH) else "CHOP & GRILL FIRST!"
			if game_manager.sound:
				game_manager.sound.play_sign()
			game_manager.spawn_popup(near_diner.global_position + Vector3(0.0, 1.65, 0.0), hint, Color("#FFD23F"))
			return false

	# 2. Interact with nearest kitchen station
	var st := diner_world.find_nearest_station(global_position, 1.62)
	if not st.is_empty():
		var kind := str(st["kind"])
		var st_item: ItemEntity = st["item"]
		var st_node := st["node"] as Node3D

		if kind == "soda" and held_item == null:
			var cup := diner_world.dispense_lure_soda()
			if cup != null:
				game_manager.get_parent().add_child(cup)
				_pickup_item(cup)
				game_manager.spawn_popup(st_node.global_position + Vector3(0.0, 1.45, 0.0), "CHILI SODA! SERVE TO LURE!", Color("#FF6B6B"))
				return true
			game_manager.spawn_popup(st_node.global_position + Vector3(0.0, 1.45, 0.0), "OUT OF SODA!", Color("#B0A8A0"))
			return false

		if kind == "incinerator" and held_item != null:
			if held_item.is_evidence() or held_item.kind == ItemEntity.ItemKind.BURNT_DISH:
				game_manager.destroy_evidence_item(held_item, st_node.global_position)
				held_item = null
				return true

		if kind == "chop":
			if held_item != null and held_item.is_raw_meat() and st_item == null:
				_reparent_item_to(held_item, st_node, Vector3(0.0, 0.88, 0.0))
				held_item.set_label_visible(false)
				st["item"] = held_item
				held_item = null
				return true
			elif st_item != null and st_item.is_raw_meat() and held_item == null:
				var prepped_k := ItemEntity.ItemKind.PREPPED_BOAR if st_item.kind == ItemEntity.ItemKind.RAW_BOAR else ItemEntity.ItemKind.PREPPED_DEER
				st_item.setup(prepped_k)
				st_item.set_label_visible(false)
				if game_manager.sound:
					game_manager.sound.play_chop()
				game_manager.spawn_popup(st_node.global_position + Vector3(0.0, 1.35, 0.0), "CHOPPED!", Color("#FFD23F"))
				return true

		if kind == "grill":
			if held_item != null and held_item.is_prepped_meat() and st_item == null:
				_reparent_item_to(held_item, st_node, Vector3(0.0, 0.88, 0.0))
				held_item.set_label_visible(false)
				st["item"] = held_item
				st["progress"] = 0.0
				held_item = null
				if game_manager.sound:
					game_manager.sound.play_sizzle()
				return true

		# Generic station pick up
		if held_item == null and st_item != null and is_instance_valid(st_item):
			st["item"] = null
			st["progress"] = 0.0
			_pickup_item(st_item)
			return true

		# Incompatible held item in front of a station -> explain instead of silently dropping on the floor!
		if held_item != null:
			var msg := "HANDS FULL! ([Q] TOSS)"
			if kind == "grill" and held_item.is_raw_meat():
				msg = "CHOP ON BOARD FIRST!"
			elif kind == "grill" and st_item != null:
				msg = "GRILL FULL!"
			elif kind == "chop" and st_item != null:
				msg = "BOARD FULL! [E] EMPTY HAND"
			elif kind == "processor":
				msg = "DRAG KO BODY HERE!"
			elif kind == "incinerator":
				msg = "ONLY EVIDENCE / BURNT!"
			if game_manager.sound:
				game_manager.sound.play_sign()
			game_manager.spawn_popup(st_node.global_position + Vector3(0.0, 1.55, 0.0), msg, Color("#FFD23F"))
			return false

	# 3. Empty-handed: Wet Sign / Radio / retrieve hidden body / grab KO'd body / loose item
	if held_item == null:
		if diner_world.is_near_wet_sign(global_position, 1.55) and not diner_world.is_restroom_blocked():
			if diner_world.deploy_wet_sign():
				game_manager.spawn_popup(global_position + Vector3(0.0, 1.5, 0.0), "RESTROOM BLOCKED (9s)!", Color("#FFD23F"))
				return true

		if diner_world.is_near_radio(global_position, 1.55):
			var radio_on := diner_world.toggle_radio()
			if radio_on:
				game_manager.trigger_radio_lure()
				game_manager.spawn_popup(global_position + Vector3(0.0, 1.5, 0.0), "RADIO ON! BOARS -> ALLEY!", Color("#7AE0FF"))
			else:
				game_manager.spawn_popup(global_position + Vector3(0.0, 1.5, 0.0), "RADIO OFF", Color("#B0A8A0"))
			return true

		var occ_spot := diner_world.find_nearest_hide_spot(global_position, 1.95)
		if not occ_spot.is_empty():
			var hb: KnockedOutBody = occ_spot["hidden_body"]
			if hb != null and is_instance_valid(hb):
				var taken := diner_world.retrieve_body_from_spot(occ_spot)
				if taken != null:
					_start_dragging_body(taken)
					game_manager.notify_evidence_changed()
					game_manager.spawn_popup((occ_spot["node"] as Node3D).global_position + Vector3(0.0, 1.5, 0.0), "RETRIEVED BODY!", Color("#FF8A4E"))
					return true

		var ko_body := game_manager.find_nearest_knocked_body(global_position, 1.55)
		if ko_body != null:
			_start_dragging_body(ko_body)
			game_manager.spawn_popup(global_position + Vector3(0.0, 1.5, 0.0), "DRAGGING! (SLOW)", Color("#FF8A4E"))
			return true

		var floor_item := game_manager.find_nearest_loose_item(global_position, 1.45)
		if floor_item != null:
			game_manager.loose_items.erase(floor_item)
			_pickup_item(floor_item)
			return true

	# 4. Drop item neatly on floor
	if held_item != null:
		var drop_p := global_position + forward_vec * 0.55
		drop_p.y = 0.05
		_reparent_item_to(held_item, game_manager.get_parent(), drop_p)
		held_item.set_label_visible(true)
		game_manager.loose_items.append(held_item)
		held_item = null
		return true

	return false


func try_bonk_or_mop() -> bool:
	if game_manager == null or not game_manager.is_shift_active() or _action_cd > 0.0:
		return false
	_action_cd = 0.25

	# Play snappy pan bonk animation!
	var tw := create_tween()
	_visual_root.scale = Vector3(1.18, 0.86, 1.18)
	tw.tween_property(_visual_root, "scale", Vector3.ONE, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

	# 1. BONK priority over MOP (Section 8.1); seated diners are excluded from accidental bonk!
	var target := game_manager.find_nearest_bonkable_customer(global_position, 1.72)
	if target != null:
		game_manager.perform_bonk(target)
		return true

	# 2. Scrub nearby alien goo puddle!
	var puddle := game_manager.find_nearest_puddle(global_position, 1.60)
	if puddle != null:
		var cleaned := puddle.scrub(0.55)
		if game_manager.sound:
			game_manager.sound.play_mop()
		game_manager.spawn_popup(puddle.global_position + Vector3(0.0, 0.9, 0.0), "SPARKLING CLEAN!" if cleaned else "SCRUB!", Color("#7AE0FF"))
		if cleaned:
			game_manager.goo_puddles.erase(puddle)
		return true

	# 3. Helpful feedback when pressing Space beside a seated diner in public!
	var seated := game_manager.find_nearest_customer(global_position, 1.85, true)
	if seated != null:
		if game_manager.sound:
			game_manager.sound.play_sign()
		game_manager.spawn_popup(seated.global_position + Vector3(0.0, 1.65, 0.0), "TOO PUBLIC! WAIT ALONE OR LURE!", Color("#FFD23F"))
		return false

	return false


func try_toss() -> bool:
	if dragged_body != null and is_instance_valid(dragged_body):
		if game_manager:
			game_manager.spawn_popup(global_position + Vector3(0.0, 1.5, 0.0), "TOO HEAVY TO TOSS!", Color("#FF8A4E"))
		return false
	if held_item == null or game_manager == null:
		return false
	var it := held_item
	held_item = null
	var end_p := global_position + forward_vec * 2.5
	end_p.x = clampf(end_p.x, -5.8, 5.8)
	end_p.z = clampf(end_p.z, -3.9, 3.6)
	end_p.y = 0.06
	_reparent_item_to(it, game_manager.get_parent(), global_position + Vector3(0.0, 0.8, 0.0))
	it.set_label_visible(true)
	it.toss_to(global_position + Vector3(0.0, 0.8, 0.0), end_p, 0.36)
	game_manager.loose_items.append(it)
	return true


func _start_dragging_body(body: KnockedOutBody) -> void:
	dragged_body = body
	if body.get_parent() != null:
		body.get_parent().remove_child(body)
	_drag_anchor.add_child(body)
	body.position = Vector3.ZERO
	body.rotation = Vector3.ZERO
	body.set_dragged(true)
	if game_manager:
		game_manager.notify_body_dragged()


func _pickup_item(it: ItemEntity) -> void:
	held_item = it
	it.set_label_visible(true)
	_reparent_item_to(it, _hold_anchor, Vector3.ZERO)


func _reparent_item_to(it: ItemEntity, new_parent: Node, local_pos: Vector3) -> void:
	if it.get_parent() != null:
		it.get_parent().remove_child(it)
	new_parent.add_child(it)
	it.position = local_pos
	it.rotation = Vector3.ZERO


static var _outline_mat: StandardMaterial3D = null


func _tint_and_fix_materials(node: Node, accent: Color) -> void:
	if _outline_mat == null:
		_outline_mat = StandardMaterial3D.new()
		_outline_mat.cull_mode = BaseMaterial3D.CULL_FRONT
		_outline_mat.grow = true
		_outline_mat.grow_amount = 0.015
		_outline_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_outline_mat.albedo_color = Color("#4A2E1B")
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is StandardMaterial3D:
					var mn := mat.resource_name.to_lower()
					var cloned := mat.duplicate() as StandardMaterial3D
					var is_face_detail := ("face" in mn or "atlas" in mn or "eye" in mn or "highlight" in mn or "blush" in mn or "brow" in mn or "face" in mi.name.to_lower())
					if "accent" in mn:
						cloned.albedo_color = accent
						cloned.next_pass = _outline_mat
					elif is_face_detail:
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
		_tint_and_fix_materials(ch, accent)
