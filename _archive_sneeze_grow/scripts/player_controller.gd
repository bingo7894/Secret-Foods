class_name PlayerController
extends CharacterBody3D

signal tool_changed(player_index: int, tool_name: String)

enum ToolType { LEAF_PADDLE, LEAF_BLOWER, SPARK_CAN, TAPE_GUN }

const PLAYER_MODEL_PATH := "res://assets/models/player_base.glb"
const PADDLE_MODEL_PATH := "res://assets/models/tool_leaf_paddle.glb"
const BLOWER_MODEL_PATH := "res://assets/models/tool_leaf_blower.glb"
const SPARK_CAN_MODEL_PATH := "res://assets/models/tool_spark_can.glb"
const TAPE_GUN_MODEL_PATH := "res://assets/models/tool_tape_gun.glb"

const TOOL_NAMES: Array[String] = ["Leaf Paddle", "Leaf Blower", "Spark Can", "Tape Gun"]

const PLAYER_OVERALL_COLORS: Array[Color] = [
	Color("#4B7BB5"),  # P1 Blue denim (matches player.png!)
	Color("#D95B4B"),  # P2 Coral-Red
	Color("#5CA84C"),  # P3 Fresh Green
	Color("#8E63C4"),  # P4 Soft Violet
]

@export var player_index: int = 0
@export var move_speed: float = 4.9

var grid_manager: GridManager
var held_plant: BasePlant = null
var active_tool: ToolType = ToolType.LEAF_PADDLE
var spark_charges: int = 2
var aim_dir: Vector2i = Vector2i(1, 0)
var forward_vec: Vector3 = Vector3(0.0, 0.0, -1.0)
var _spark_refill_timer: float = 0.0

var _visual_root: Node3D
var _hold_anchor: Node3D
var _paddle_pivot: Node3D
var _paddle_cooldown: float = 0.0
var _paddle_tween: Tween

# Leaf Paddle ground reach ring visual cues
var _paddle_indicator_root: Node3D = null
var _indicator_ring_mat: StandardMaterial3D = null
var _indicator_fill_mat: StandardMaterial3D = null
var _indicator_chevron_mat: StandardMaterial3D = null
var _indicator_pulse: float = 0.0
var paddle_has_target_in_range: bool = false

# Throw landing preview indicator
var _throw_indicator_root: Node3D = null
var _throw_ring_mat: StandardMaterial3D = null

# Elemental disaster status effects
var burn_timer: float = 0.0
var stun_timer: float = 0.0
var on_slippery: bool = false
var on_mess: bool = false
var external_vel: Vector3 = Vector3.ZERO
var _knockback_vel: Vector3 = Vector3.ZERO
var _burn_toast_cd: float = 0.0

# Rigged character animation state
var _anim_player: AnimationPlayer = null
var _skeleton: Skeleton3D = null
var _swing_anim_timer: float = 0.0
var _current_anim: String = ""
var _using_rig: bool = false


func _ready() -> void:
	if grid_manager == null:
		grid_manager = get_parent().get_node_or_null("GridManager") as GridManager
	if grid_manager:
		grid_manager.register_player(self)
	_build_collision()
	_build_character_visual()
	_build_paddle_reach_indicator()
	_build_throw_indicator()


func _physics_process(delta: float) -> void:
	if _burn_toast_cd > 0.0:
		_burn_toast_cd -= delta
	if burn_timer > 0.0:
		burn_timer = maxf(0.0, burn_timer - delta)
	if stun_timer > 0.0:
		stun_timer = maxf(0.0, stun_timer - delta)
	if spark_charges < 2:
		_spark_refill_timer += delta
		if _spark_refill_timer >= 4.5:
			_spark_refill_timer = 0.0
			spark_charges += 1

	var speed_mult := 0.55 if on_mess else 1.0
	var accel := 2.2 if on_slippery else 10.0
	var move_2d := Vector2.ZERO if stun_timer > 0.0 else _read_move_input()
	var move_dir := Vector3(move_2d.x, 0.0, move_2d.y)
	var is_moving := move_dir.length_squared() > 0.001

	if _knockback_vel.length_squared() > 0.05:
		velocity.x = _knockback_vel.x
		velocity.z = _knockback_vel.z
		_knockback_vel = _knockback_vel.move_toward(Vector3.ZERO, delta * 18.0)
	elif burn_timer > 0.0 and stun_timer > 0.0:
		# Panic burn wiggle!
		velocity.x = sin(Time.get_ticks_msec() * 0.04) * 2.8
		velocity.z = cos(Time.get_ticks_msec() * 0.035) * 2.8
	elif is_moving:
		move_dir = move_dir.normalized()
		var target_vx := move_dir.x * move_speed * speed_mult
		var target_vz := move_dir.z * move_speed * speed_mult
		if on_slippery:
			velocity.x = move_toward(velocity.x, target_vx, move_speed * accel * delta)
			velocity.z = move_toward(velocity.z, target_vz, move_speed * accel * delta)
		else:
			velocity.x = target_vx
			velocity.z = target_vz
		forward_vec = move_dir
		var target_yaw := atan2(-forward_vec.x, -forward_vec.z)
		_visual_root.rotation.y = lerp_angle(_visual_root.rotation.y, target_yaw, minf(1.0, delta * 14.0))
		if not _using_rig:
			_visual_root.position.y = absf(sin(Time.get_ticks_msec() * 0.014)) * 0.08
	else:
		velocity.x = move_toward(velocity.x, 0.0, move_speed * accel * delta)
		velocity.z = move_toward(velocity.z, 0.0, move_speed * accel * delta)
		if not _using_rig:
			_visual_root.position.y = move_toward(_visual_root.position.y, 0.0, delta * 2.0)

	velocity.x += external_vel.x
	velocity.z += external_vel.z
	velocity.y = 0.0
	move_and_slide()
	var target_y: float = GridManager.TABLE_TOP_Y if (grid_manager and grid_manager.is_on_garden_bed(global_position)) else 0.0
	position.y = move_toward(position.y, target_y, delta * 1.4)

	if _paddle_cooldown > 0.0:
		_paddle_cooldown -= delta
	if _swing_anim_timer > 0.0:
		_swing_anim_timer -= delta
	if _paddle_pivot:
		_paddle_pivot.visible = (held_plant == null)

	_update_character_animation(is_moving)
	_update_paddle_indicator(delta)
	_update_throw_indicator()
	_update_preview()


func _update_character_animation(is_moving: bool) -> void:
	if _anim_player == null:
		return
	var desired := "Idle"
	var speed := 1.0
	if _swing_anim_timer > 0.0 and _anim_player.has_animation("Swing_Use"):
		desired = "Swing_Use"
		speed = 1.4
	elif held_plant != null and _anim_player.has_animation("Carry"):
		desired = "Carry"
		speed = 1.15 if is_moving else 0.0
	elif is_moving and _anim_player.has_animation("Run"):
		desired = "Run"
		speed = 1.25
	elif _anim_player.has_animation("Idle"):
		desired = "Idle"
		speed = 1.0

	if desired != _current_anim:
		_current_anim = desired
		_anim_player.play(desired, 0.10, speed)
	else:
		_anim_player.speed_scale = speed


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventJoypadButton:
		var jb := event as InputEventJoypadButton
		if jb.pressed and jb.device == player_index:
			match jb.button_index:
				JOY_BUTTON_A:
					_handle_interact()
				JOY_BUTTON_B, JOY_BUTTON_X:
					if held_plant != null:
						_handle_throw()
					else:
						_use_active_tool()
				JOY_BUTTON_Y:
					_handle_poke_or_bell()
				JOY_BUTTON_LEFT_SHOULDER:
					_handle_rotate(false)
				JOY_BUTTON_RIGHT_SHOULDER:
					_handle_rotate(true)
				JOY_BUTTON_BACK:
					cycle_tool()
		return

	if not (event is InputEventKey):
		return
	var ke := event as InputEventKey
	if not ke.pressed or ke.echo:
		return

	if player_index == 0:
		match ke.physical_keycode:
			KEY_E:
				_handle_interact()
			KEY_SPACE:
				if held_plant != null:
					_handle_throw()
				else:
					_use_active_tool()
			KEY_G:
				if held_plant != null:
					_handle_throw()
			KEY_J:
				if held_plant == null:
					_use_active_tool()
			KEY_TAB:
				cycle_tool()
			KEY_Q:
				_handle_rotate(false)
			KEY_R:
				_handle_rotate(true)
			KEY_F:
				_handle_poke_or_bell()
	else:
		match ke.physical_keycode:
			KEY_ENTER, KEY_KP_ENTER:
				_handle_interact()
			KEY_SHIFT:
				if ke.location == KEY_LOCATION_RIGHT:
					if held_plant != null:
						_handle_throw()
					else:
						_use_active_tool()
			KEY_BACKSPACE:
				cycle_tool()
			KEY_COMMA:
				_handle_rotate(false)
			KEY_PERIOD:
				_handle_rotate(true)
			KEY_SLASH:
				_handle_poke_or_bell()


func set_tool(t: ToolType) -> void:
	active_tool = t
	if _paddle_pivot:
		for ch in _paddle_pivot.get_children():
			ch.queue_free()
		_spawn_tool_mesh(_paddle_pivot, Vector3.ZERO if _using_rig else Vector3(0.0, 180.0, 0.0))
	emit_signal("tool_changed", player_index, get_tool_name())


func cycle_tool() -> void:
	var next_idx := (int(active_tool) + 1) % 4
	set_tool(next_idx as ToolType)
	if grid_manager:
		grid_manager.emit_signal("status_message", "P%d Tool: %s" % [player_index + 1, get_tool_name()])


func get_tool_name() -> String:
	return TOOL_NAMES[clampi(int(active_tool), 0, TOOL_NAMES.size() - 1)]


func _use_active_tool() -> void:
	if active_tool == ToolType.LEAF_PADDLE:
		_swing_paddle()
		return
	if _paddle_cooldown > 0.0 or grid_manager == null:
		return
	_paddle_cooldown = 0.28
	_swing_anim_timer = 0.30
	if _anim_player and _anim_player.has_animation("Swing_Use"):
		_current_anim = "Swing_Use"
		_anim_player.play("Swing_Use", 0.04, 1.35)
	match active_tool:
		ToolType.LEAF_BLOWER:
			grid_manager.request_use_blower(player_index, global_position, forward_vec)
		ToolType.SPARK_CAN:
			if spark_charges > 0:
				spark_charges -= 1
				_spark_refill_timer = 0.0
				grid_manager.request_use_spark_can(player_index, global_position, forward_vec)
			else:
				grid_manager.spawn_floating_text(global_position + Vector3(0.0, 1.45, 0.0), "REFILLING...", Color("#8AD4FF"))
		ToolType.TAPE_GUN:
			grid_manager.request_use_tape_gun(player_index, global_position, forward_vec)


func _handle_throw() -> void:
	if held_plant == null or grid_manager == null:
		return
	var plant_to_throw := held_plant
	held_plant = null
	grid_manager.request_throw_plant(player_index, plant_to_throw, global_position, forward_vec, aim_dir)


func _handle_poke_or_bell() -> void:
	if grid_manager == null:
		return
	var cell := _get_probe_cell()
	if grid_manager.is_in_bounds(cell) and grid_manager.request_poke_plant(cell):
		return
	grid_manager.request_ring_bell()


func receive_caught_plant(plant: BasePlant) -> bool:
	if held_plant != null or plant == null:
		return false
	aim_dir = plant.facing_dir
	_attach_held_plant(plant)
	return true


func apply_burn(duration: float = 1.2) -> void:
	burn_timer = maxf(burn_timer, duration)
	stun_timer = maxf(stun_timer, 0.55)
	if _burn_toast_cd <= 0.0 and grid_manager:
		_burn_toast_cd = 1.0
		grid_manager.spawn_floating_text(global_position + Vector3(0.0, 1.55, 0.0), "HOT!", Color("#FF6A1A"))


func apply_knockback(dir: Vector3, strength: float = 9.0, stun: float = 0.45) -> void:
	var flat := Vector3(dir.x, 0.0, dir.z)
	if flat.length_squared() < 0.001:
		flat = Vector3(0.0, 0.0, 1.0)
	_knockback_vel = flat.normalized() * strength
	stun_timer = maxf(stun_timer, stun)
	if grid_manager:
		grid_manager.spawn_floating_text(global_position + Vector3(0.0, 1.55, 0.0), "BOINGED!", Color("#FF5D8F"))


func set_hazard_surface(slip: bool, mess: bool) -> void:
	on_slippery = slip
	on_mess = mess


func set_external_velocity(v: Vector3) -> void:
	external_vel = v


func _swing_paddle() -> void:
	if _paddle_cooldown > 0.0:
		return
	_paddle_cooldown = 0.22
	_swing_anim_timer = 0.36
	if _anim_player and _anim_player.has_animation("Swing_Use"):
		_current_anim = "Swing_Use"
		_anim_player.play("Swing_Use", 0.04, 1.45)

	if _paddle_pivot and not _using_rig:
		if _paddle_tween and _paddle_tween.is_valid():
			_paddle_tween.kill()
		_paddle_pivot.rotation.y = deg_to_rad(-75.0)
		_paddle_tween = create_tween()
		_paddle_tween.tween_property(_paddle_pivot, "rotation:y", deg_to_rad(80.0), 0.12).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
		_paddle_tween.tween_property(_paddle_pivot, "rotation:y", deg_to_rad(-10.0), 0.16).set_trans(Tween.TRANS_SPRING).set_ease(Tween.EASE_OUT)

	if grid_manager and not grid_manager.active_projectiles.is_empty():
		grid_manager.request_paddle_swing(player_index, global_position, forward_vec)
	_spawn_swing_arc_vfx()


func _read_move_input() -> Vector2:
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
	# Gamepad left stick support (P1-P4)
	if Input.get_connected_joypads().has(player_index):
		var jx := Input.get_joy_axis(player_index, JOY_AXIS_LEFT_X)
		var jy := Input.get_joy_axis(player_index, JOY_AXIS_LEFT_Y)
		if absf(jx) > 0.22: v.x += jx
		if absf(jy) > 0.22: v.y += jy
	return v


func _get_probe_cell() -> Vector2i:
	if grid_manager == null:
		return Vector2i(-1, -1)
	var probe_pos := global_position + forward_vec * 0.72
	var cell := grid_manager.world_to_grid(probe_pos)
	if grid_manager.is_in_bounds(cell):
		return cell
	var foot_cell := grid_manager.world_to_grid(global_position)
	if grid_manager.is_in_bounds(foot_cell):
		return foot_cell
	return cell


func _update_preview() -> void:
	if grid_manager == null:
		return
	var cell := _get_probe_cell()
	if grid_manager.is_in_bounds(cell):
		grid_manager.set_player_preview(player_index, cell, held_plant, aim_dir)
	else:
		grid_manager.clear_player_preview(player_index)


func _handle_interact() -> void:
	if grid_manager == null:
		return

	if grid_manager.is_near_bell(global_position, 1.15):
		grid_manager.request_ring_bell()
		return

	var tray_idx := grid_manager.find_nearest_tray(global_position + forward_vec * 0.45, 1.05)
	if tray_idx == -1:
		tray_idx = grid_manager.find_nearest_tray(global_position, 1.15)
	if tray_idx != -1:
		if held_plant == null:
			var spawned := grid_manager.request_spawn_from_tray(tray_idx)
			if spawned:
				_attach_held_plant(spawned)
		else:
			var old_name := held_plant.data.display_name
			held_plant.queue_free()
			held_plant = null
			grid_manager.emit_signal("status_message", "Returned %s to supply rack" % old_name)
		return

	var cell := _get_probe_cell()
	if not grid_manager.is_in_bounds(cell):
		return

	if held_plant != null:
		var plant_to_place := held_plant
		if grid_manager.request_place_plant(cell, plant_to_place, aim_dir):
			held_plant = null
	else:
		var picked := grid_manager.request_pickup_plant(cell)
		if picked != null:
			aim_dir = picked.facing_dir
			_attach_held_plant(picked)


func _handle_rotate(clockwise: bool) -> void:
	if held_plant != null:
		aim_dir = GridManager.rotate_dir(aim_dir, clockwise)
		held_plant.set_facing(aim_dir, true)
		return
	if grid_manager == null:
		return
	var cell := _get_probe_cell()
	if grid_manager.is_in_bounds(cell):
		grid_manager.request_rotate_plant(cell, clockwise)


func _attach_held_plant(plant: BasePlant) -> void:
	held_plant = plant
	if plant.get_parent() != null:
		plant.get_parent().remove_child(plant)
	_hold_anchor.add_child(plant)
	plant.position = Vector3.ZERO
	plant.set_facing(aim_dir, false)


func _exit_tree() -> void:
	if grid_manager:
		grid_manager.clear_player_preview(player_index)
		grid_manager.unregister_player(self)


func _build_paddle_reach_indicator() -> void:
	_paddle_indicator_root = Node3D.new()
	_paddle_indicator_root.name = "PaddleReachIndicator"
	_paddle_indicator_root.top_level = true
	_paddle_indicator_root.visible = false
	add_child(_paddle_indicator_root)

	# Crisp outer reach ring matching GridManager.PADDLE_HIT_RADIUS exactly
	var ring_mi := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = GridManager.PADDLE_HIT_RADIUS - 0.045
	tor.outer_radius = GridManager.PADDLE_HIT_RADIUS
	tor.rings = 40
	tor.ring_segments = 8
	ring_mi.mesh = tor
	ring_mi.scale = Vector3(1.0, 0.25, 1.0)
	_indicator_ring_mat = StandardMaterial3D.new()
	_indicator_ring_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_indicator_ring_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_indicator_ring_mat.albedo_color = Color(0.48, 0.92, 0.36, 0.58)
	_indicator_ring_mat.render_priority = 1
	ring_mi.material_override = _indicator_ring_mat
	_paddle_indicator_root.add_child(ring_mi)

	# Soft translucent fill disc
	var fill_mi := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = GridManager.PADDLE_HIT_RADIUS - 0.03
	cyl.bottom_radius = GridManager.PADDLE_HIT_RADIUS - 0.03
	cyl.height = 0.004
	cyl.radial_segments = 32
	fill_mi.mesh = cyl
	_indicator_fill_mat = StandardMaterial3D.new()
	_indicator_fill_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_indicator_fill_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_indicator_fill_mat.albedo_color = Color(0.48, 0.92, 0.36, 0.09)
	fill_mi.material_override = _indicator_fill_mat
	_paddle_indicator_root.add_child(fill_mi)

	# Forward aim chevron pointing along local -Z
	var chev_mi := MeshInstance3D.new()
	var prism := PrismMesh.new()
	prism.size = Vector3(0.36, 0.28, 0.05)
	chev_mi.mesh = prism
	chev_mi.position = Vector3(0.0, 0.01, -GridManager.PADDLE_HIT_RADIUS + 0.22)
	chev_mi.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
	_indicator_chevron_mat = StandardMaterial3D.new()
	_indicator_chevron_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_indicator_chevron_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_indicator_chevron_mat.albedo_color = Color(0.70, 0.98, 0.55, 0.72)
	_indicator_chevron_mat.render_priority = 2
	chev_mi.material_override = _indicator_chevron_mat
	_paddle_indicator_root.add_child(chev_mi)


func _update_paddle_indicator(delta: float) -> void:
	if _paddle_indicator_root == null:
		return
	var show_ring: bool = (grid_manager != null and not grid_manager.active_projectiles.is_empty() and held_plant == null)
	_paddle_indicator_root.visible = show_ring
	if not show_ring:
		paddle_has_target_in_range = false
		return

	var fwd := Vector3(forward_vec.x, 0.0, forward_vec.z)
	if fwd.length_squared() < 0.001:
		fwd = Vector3(0.0, 0.0, -1.0)
	fwd = fwd.normalized()

	var strike_y: float = maxf(global_position.y, GridManager.TABLE_TOP_Y) + 0.035
	_paddle_indicator_root.global_position = Vector3(
		global_position.x + fwd.x * GridManager.PADDLE_REACH_OFFSET,
		strike_y,
		global_position.z + fwd.z * GridManager.PADDLE_REACH_OFFSET
	)
	_paddle_indicator_root.rotation = Vector3(0.0, atan2(-fwd.x, -fwd.z), 0.0)

	var in_range := grid_manager.get_projectiles_in_paddle_range(global_position, fwd)
	paddle_has_target_in_range = not in_range.is_empty()

	if paddle_has_target_in_range:
		_indicator_pulse += delta
		var s: float = 1.0 + 0.035 * sin(_indicator_pulse * 18.0)
		_paddle_indicator_root.scale = Vector3(s, 1.0, s)
		_indicator_ring_mat.albedo_color = Color(1.0, 0.84, 0.20, 0.95)
		_indicator_fill_mat.albedo_color = Color(1.0, 0.84, 0.20, 0.20)
		_indicator_chevron_mat.albedo_color = Color(1.0, 0.94, 0.45, 0.98)
	else:
		_paddle_indicator_root.scale = Vector3.ONE
		_indicator_ring_mat.albedo_color = Color(0.48, 0.92, 0.36, 0.58)
		_indicator_fill_mat.albedo_color = Color(0.48, 0.92, 0.36, 0.09)
		if grid_manager.will_paddle_aim_basket(global_position, fwd):
			_indicator_chevron_mat.albedo_color = Color(0.36, 0.95, 0.48, 0.90)
		else:
			_indicator_chevron_mat.albedo_color = Color(0.70, 0.98, 0.55, 0.72)


func _build_throw_indicator() -> void:
	_throw_indicator_root = Node3D.new()
	_throw_indicator_root.name = "ThrowPreviewRing"
	_throw_indicator_root.top_level = true
	_throw_indicator_root.visible = false
	add_child(_throw_indicator_root)

	var ring := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.34
	tor.outer_radius = 0.44
	tor.rings = 24
	tor.ring_segments = 6
	ring.mesh = tor
	ring.scale = Vector3(1.0, 0.25, 1.0)
	_throw_ring_mat = StandardMaterial3D.new()
	_throw_ring_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_throw_ring_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_throw_ring_mat.albedo_color = Color("#5CE66E")
	_throw_ring_mat.render_priority = 2
	ring.material_override = _throw_ring_mat
	_throw_indicator_root.add_child(ring)


func _update_throw_indicator() -> void:
	if _throw_indicator_root == null:
		return
	var show_throw := (held_plant != null and grid_manager != null)
	_throw_indicator_root.visible = show_throw
	if not show_throw:
		return
	var info := grid_manager.compute_throw_landing(player_index, global_position, forward_vec)
	var lp: Vector3 = info["pos"]
	_throw_indicator_root.global_position = Vector3(lp.x, maxf(lp.y, 0.04) + 0.04, lp.z)
	var outcome := str(info["outcome"])
	if outcome == "catch":
		_throw_ring_mat.albedo_color = Color(0.30, 0.72, 1.0, 0.90)
	elif outcome == "plant":
		_throw_ring_mat.albedo_color = Color(0.36, 0.90, 0.43, 0.90)
	else:
		_throw_ring_mat.albedo_color = Color(1.0, 0.35, 0.30, 0.92)


func _spawn_swing_arc_vfx() -> void:
	if get_parent() == null:
		return
	var fwd := Vector3(forward_vec.x, 0.0, forward_vec.z)
	if fwd.length_squared() < 0.001:
		fwd = Vector3(0.0, 0.0, -1.0)
	fwd = fwd.normalized()

	var burst := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = GridManager.PADDLE_HIT_RADIUS - 0.16
	tor.outer_radius = GridManager.PADDLE_HIT_RADIUS
	tor.rings = 28
	tor.ring_segments = 6
	burst.mesh = tor

	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(1.0, 0.88, 0.28, 0.85) if paddle_has_target_in_range else Color(0.62, 0.96, 0.42, 0.65)
	burst.material_override = mat

	get_parent().add_child(burst)
	burst.global_position = Vector3(
		global_position.x + fwd.x * GridManager.PADDLE_REACH_OFFSET,
		global_position.y + 0.55,
		global_position.z + fwd.z * GridManager.PADDLE_REACH_OFFSET
	)
	burst.scale = Vector3(0.55, 0.25, 0.55)

	var tw := burst.create_tween()
	tw.set_parallel(true)
	tw.tween_property(burst, "scale", Vector3(1.12, 0.25, 1.12), 0.18).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(mat, "albedo_color:a", 0.0, 0.18)
	tw.chain().tween_callback(burst.queue_free)


func _build_collision() -> void:
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.30
	cap.height = 1.15
	cs.shape = cap
	cs.position = Vector3(0.0, 0.58, 0.0)
	add_child(cs)


func _build_character_visual() -> void:
	_visual_root = Node3D.new()
	_visual_root.name = "VisualRoot"
	add_child(_visual_root)

	var p_color := PLAYER_OVERALL_COLORS[clampi(player_index, 0, PLAYER_OVERALL_COLORS.size() - 1)]

	# Carry anchor in front (-Z) of the character
	_hold_anchor = Node3D.new()
	_hold_anchor.name = "HoldAnchor"
	_hold_anchor.position = Vector3(0.0, 0.54, -0.58)
	_visual_root.add_child(_hold_anchor)

	# Player label above head
	var lbl := Label3D.new()
	lbl.text = "P%d" % (player_index + 1)
	lbl.font_size = 34
	lbl.position = Vector3(0.0, 1.50, 0.0)
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = p_color
	lbl.outline_size = 8
	lbl.outline_modulate = Color.WHITE
	_visual_root.add_child(lbl)

	# Try loading rigged player_base.glb first!
	if ResourceLoader.exists(PLAYER_MODEL_PATH):
		var p_scene: PackedScene = load(PLAYER_MODEL_PATH)
		if p_scene:
			var model_inst := p_scene.instantiate() as Node3D
			model_inst.name = "GardenerRig"
			# Blender -Y front maps to Godot +Z -> rotate 180 deg so character faces player's -Z forward
			model_inst.rotation_degrees = Vector3(0.0, 180.0, 0.0)
			_visual_root.add_child(model_inst)
			_using_rig = true

			_tint_overalls_and_fix_face(model_inst, p_color)
			_anim_player = _find_node_of_type(model_inst, "AnimationPlayer") as AnimationPlayer
			_skeleton = _find_node_of_type(model_inst, "Skeleton3D") as Skeleton3D
			_configure_animations()
			_mount_paddle_on_skeleton()
			return

	# Greybox fallback if player_base.glb isn't present
	_build_greybox_fallback(p_color)


func _configure_animations() -> void:
	if _anim_player == null:
		return
	for anim_name in ["Idle", "Run", "Carry"]:
		if _anim_player.has_animation(anim_name):
			var anim := _anim_player.get_animation(anim_name)
			if anim:
				anim.loop_mode = Animation.LOOP_LINEAR
	if _anim_player.has_animation("Idle"):
		_current_anim = "Idle"
		_anim_player.play("Idle")


func _mount_paddle_on_skeleton() -> void:
	if _skeleton != null and _skeleton.find_bone("Hand_R_Socket") != -1:
		var att := BoneAttachment3D.new()
		att.name = "RightHandToolSocket"
		att.bone_name = "Hand_R_Socket"
		_skeleton.add_child(att)

		_paddle_pivot = Node3D.new()
		_paddle_pivot.name = "LeafPaddlePivot"
		att.add_child(_paddle_pivot)
		_spawn_paddle_mesh(_paddle_pivot, Vector3.ZERO)
		return

	# Fallback pivot attached directly to visual root
	_paddle_pivot = Node3D.new()
	_paddle_pivot.name = "LeafPaddlePivot"
	_paddle_pivot.position = Vector3(0.28, 0.55, -0.18)
	_paddle_pivot.rotation.y = deg_to_rad(-10.0)
	_visual_root.add_child(_paddle_pivot)
	_spawn_paddle_mesh(_paddle_pivot, Vector3(0.0, 180.0, 0.0))


func _spawn_paddle_mesh(parent_node: Node3D, rot_deg: Vector3) -> void:
	_spawn_tool_mesh(parent_node, rot_deg)


func _spawn_tool_mesh(parent_node: Node3D, rot_deg: Vector3) -> void:
	var model_path := PADDLE_MODEL_PATH
	var fallback_col := Color("#5CC24E")
	match active_tool:
		ToolType.LEAF_BLOWER:
			model_path = BLOWER_MODEL_PATH
			fallback_col = Color("#FF8A3D")
		ToolType.SPARK_CAN:
			model_path = SPARK_CAN_MODEL_PATH
			fallback_col = Color("#56B4E9")
		ToolType.TAPE_GUN:
			model_path = TAPE_GUN_MODEL_PATH
			fallback_col = Color("#FFD23F")

	if ResourceLoader.exists(model_path):
		var pad_scene: PackedScene = load(model_path)
		if pad_scene:
			var pad_inst := pad_scene.instantiate() as Node3D
			pad_inst.name = "ActiveToolModel"
			pad_inst.rotation_degrees = rot_deg
			parent_node.add_child(pad_inst)
			return

	var leaf_mat := StandardMaterial3D.new()
	leaf_mat.albedo_color = fallback_col
	leaf_mat.roughness = 0.45
	var blade := MeshInstance3D.new()
	var bm_sp := SphereMesh.new()
	bm_sp.radius = 0.22
	bm_sp.height = 0.08
	blade.mesh = bm_sp
	blade.position = Vector3(0.0, 0.0, -0.42)
	blade.material_override = leaf_mat
	parent_node.add_child(blade)


func _tint_overalls_and_fix_face(node: Node, overall_color: Color) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is StandardMaterial3D:
					var m_name := mat.resource_name.to_lower()
					if "apron" in m_name:
						var cloned := mat.duplicate() as StandardMaterial3D
						cloned.albedo_color = overall_color
						mi.set_surface_override_material(s, cloned)
					elif "face" in m_name or "atlas" in m_name:
						var f_cloned := mat.duplicate() as StandardMaterial3D
						f_cloned.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
						f_cloned.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
						f_cloned.render_priority = 2
						mi.set_surface_override_material(s, f_cloned)
	for child in node.get_children():
		_tint_overalls_and_fix_face(child, overall_color)


func _find_node_of_type(node: Node, type_name: String) -> Node:
	if node.get_class() == type_name:
		return node
	for child in node.get_children():
		var found := _find_node_of_type(child, type_name)
		if found != null:
			return found
	return null


func _build_greybox_fallback(apron_col: Color) -> void:
	var body_mat := StandardMaterial3D.new()
	body_mat.albedo_color = apron_col
	body_mat.roughness = 0.58

	var body := MeshInstance3D.new()
	var bm := CapsuleMesh.new()
	bm.radius = 0.27
	bm.height = 0.72
	body.mesh = bm
	body.position = Vector3(0.0, 0.38, 0.0)
	body.material_override = body_mat
	_visual_root.add_child(body)

	_paddle_pivot = Node3D.new()
	_paddle_pivot.position = Vector3(0.28, 0.55, -0.18)
	_visual_root.add_child(_paddle_pivot)
	_spawn_paddle_mesh(_paddle_pivot, Vector3(0.0, 180.0, 0.0))
