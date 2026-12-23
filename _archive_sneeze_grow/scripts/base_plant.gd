class_name BasePlant
extends Node3D

const POT_SCENE_PATH := "res://assets/models/pot_standard.glb"
const BUD_ACTIVE_COLOR := Color(0.36, 0.86, 0.34, 1.0)
const BUD_EMPTY_COLOR := Color(0.55, 0.55, 0.58, 1.0)

const PLANT_VISUAL_SCALE := Vector3(1.35, 1.35, 1.35)
const PLANT_TILT_UP_DEG := -12.0  # tilts +Z front face upward toward 3/4 camera
const OUTLINE_COLOR := Color("#4A2E1B")
const OUTLINE_GROW_PLANT := 0.020
const OUTLINE_GROW_POT := 0.024

const FACE_OFFSETS := {
	"normal": Vector3(0.00, 0.00, 0.0),
	"inhale": Vector3(0.25, 0.00, 0.0),
	"achoo": Vector3(0.50, 0.00, 0.0),
	"happy": Vector3(0.75, 0.00, 0.0),
	"exhausted": Vector3(0.00, 0.50, 0.0),
	"grumpy": Vector3(0.25, 0.50, 0.0),
	"normal_clean": Vector3(0.50, 0.50, 0.0),
	"startled": Vector3(0.75, 0.50, 0.0),
}

var data: PlantData
var grid_manager: GridManager = null
var grid_pos: Vector2i = Vector2i(-1, -1)
var facing_dir: Vector2i = Vector2i(1, 0)
var charges_left: int = 3
var is_exhausted: bool = false
var is_busy: bool = false
var is_cat_blocked: bool = false
var chomp_state: int = 0  # 0=idle, 1=chewing, 2=ready_to_spit
var chomp_timer: float = 0.0

var visual_pivot: Node3D
var model_holder: Node3D
var _stamina_buds_root: Node3D
var _direction_chevron: MeshInstance3D
var _stamina_buds: Array[MeshInstance3D] = []
var _face_mat: BaseMaterial3D = null
var _rot_tween: Tween
var _active_tween: Tween
var _regen_timer: float = 0.0
var _chomped_proj: ProjectileArc = null
var _chomp_label: Label3D = null
static var _outline_mat_plant: StandardMaterial3D = null
static var _outline_mat_pot: StandardMaterial3D = null


func _ready() -> void:
	if _stamina_buds_root != null:
		_stamina_buds_root.global_rotation = Vector3.ZERO


func _process(delta: float) -> void:
	if _stamina_buds_root != null and _stamina_buds_root.visible:
		_stamina_buds_root.global_rotation = Vector3.ZERO

	# Real-time Overcooked stamina auto-recovery (so plants stay usable across the whole shift)
	if data != null and not is_busy and grid_pos != Vector2i(-1, -1) and charges_left < data.max_charges:
		_regen_timer += delta
		if is_exhausted and _regen_timer >= 3.5:
			_regen_timer = 0.0
			charges_left = data.max_charges
			is_exhausted = false
			set_face_expression(_default_idle_face())
			update_charge_visuals()
			if visual_pivot:
				var tw := create_tween()
				tw.tween_property(visual_pivot, "rotation:z", 0.0, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		elif not is_exhausted and _regen_timer >= 2.8:
			_regen_timer = 0.0
			charges_left = mini(data.max_charges, charges_left + 1)
			update_charge_visuals()
	else:
		_regen_timer = 0.0

	# Chomp Trap chewing -> ready_to_spit -> gulp cycle
	if chomp_state == 1:
		chomp_timer -= delta
		if _chomp_label:
			_chomp_label.visible = true
			_chomp_label.text = "CHEWING %.1fs" % maxf(0.0, chomp_timer)
			_chomp_label.modulate = Color("#FFD23F")
		if chomp_timer <= 0.0:
			chomp_state = 2
			chomp_timer = 2.5
			set_face_expression("happy")
			if grid_manager and grid_manager.sound_synth:
				grid_manager.sound_synth.play_catch()
	elif chomp_state == 2:
		chomp_timer -= delta
		if _chomp_label:
			_chomp_label.visible = true
			_chomp_label.text = "TAP F! x3! (%.1fs)" % maxf(0.0, chomp_timer)
			_chomp_label.modulate = Color("#FF6AD5")
		if chomp_timer <= 0.0:
			_gulp_chomped_produce()
	elif _chomp_label:
		_chomp_label.visible = false


func setup(p_data: PlantData, initial_dir: Vector2i = Vector2i(1, 0)) -> void:
	data = p_data
	charges_left = p_data.max_charges
	is_exhausted = false
	is_busy = false
	name = "Plant_%s" % p_data.id

	# Shared standard pot mesh at origin (0, 0, 0) + stylized brown toon outline
	if ResourceLoader.exists(POT_SCENE_PATH):
		var pot_scene: PackedScene = load(POT_SCENE_PATH)
		if pot_scene:
			var pot_inst: Node = pot_scene.instantiate()
			pot_inst.name = "Pot"
			add_child(pot_inst)
			_apply_toon_outline(pot_inst, _get_outline_material(OUTLINE_GROW_POT))
	else:
		_build_fallback_pot()

	# Base pivot inside soil seat so Squash-Stretch tweens anchor cleanly
	visual_pivot = Node3D.new()
	visual_pivot.name = "VisualPivot"
	visual_pivot.position = Vector3(0.0, 0.31, 0.0)
	add_child(visual_pivot)

	# Chunky 1.35x Team17 scale + subtle upward tilt toward 3/4 camera (isolated from animation tweens!)
	model_holder = Node3D.new()
	model_holder.name = "ModelHolder"
	model_holder.scale = PLANT_VISUAL_SCALE
	model_holder.rotation_degrees = Vector3(PLANT_TILT_UP_DEG, 0.0, 0.0)
	visual_pivot.add_child(model_holder)

	var loaded_model := false
	if data.model_path != "" and ResourceLoader.exists(data.model_path):
		var model_scene: PackedScene = load(data.model_path)
		if model_scene:
			var inst: Node = model_scene.instantiate()
			inst.name = "PlantModel"
			if data.float_height > 0.0 and inst is Node3D:
				(inst as Node3D).position.y = data.float_height
			model_holder.add_child(inst)
			_find_and_clone_face_material(inst)
			_apply_toon_outline(inst, _get_outline_material(OUTLINE_GROW_PLANT))
			loaded_model = true

	if not loaded_model:
		_build_greybox_plant(data)

	_build_direction_chevron(data.accent_color)
	_build_stamina_buds(data.max_charges)
	update_charge_visuals()
	set_face_expression(_default_idle_face())
	set_facing(initial_dir, false)


func set_display_mode(is_shop_display: bool) -> void:
	if _stamina_buds_root:
		_stamina_buds_root.visible = not is_shop_display
	if _direction_chevron:
		_direction_chevron.visible = not is_shop_display


func _default_idle_face() -> String:
	if data and data.id == "sneeze_chili":
		return "normal"
	return "normal_clean"


func set_face_expression(expr: String) -> void:
	if _face_mat == null:
		return
	var offset: Vector3 = FACE_OFFSETS.get(expr, Vector3.ZERO)
	_face_mat.uv1_offset = offset


func set_facing(dir: Vector2i, animate: bool = true) -> void:
	if dir == Vector2i.ZERO:
		return
	facing_dir = dir
	# Blender -Y exported with export_yup=True maps to Godot +Z
	var target_yaw: float = atan2(float(dir.x), float(dir.y))
	if not animate or not is_inside_tree():
		rotation.y = target_yaw
		if is_inside_tree() and _stamina_buds_root != null:
			_stamina_buds_root.global_rotation = Vector3.ZERO
		return
	if _rot_tween and _rot_tween.is_valid():
		_rot_tween.kill()
	var diff: float = wrapf(target_yaw - rotation.y, -PI, PI)
	_rot_tween = create_tween()
	_rot_tween.set_parallel(true)
	_rot_tween.tween_property(self, "rotation:y", rotation.y + diff, 0.11).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	visual_pivot.scale = Vector3(1.08, 0.90, 1.08)
	_rot_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.14).set_trans(Tween.TRANS_SPRING).set_ease(Tween.EASE_OUT)


func play_place_bounce() -> void:
	scale = Vector3(1.18, 0.78, 1.18)
	var tw := create_tween()
	tw.tween_property(self, "scale", Vector3.ONE, 0.22).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)


func reset_for_new_wave() -> void:
	if _active_tween and _active_tween.is_valid():
		_active_tween.kill()
	charges_left = data.max_charges if data else 3
	is_exhausted = false
	is_busy = false
	_regen_timer = 0.0
	if visual_pivot:
		visual_pivot.rotation = Vector3.ZERO
		visual_pivot.scale = Vector3.ONE
	set_face_expression(_default_idle_face())
	update_charge_visuals()


func update_charge_visuals() -> void:
	for i in range(_stamina_buds.size()):
		var bud := _stamina_buds[i]
		var mat := bud.material_override as StandardMaterial3D
		if mat == null:
			continue
		if i < charges_left:
			mat.albedo_color = BUD_ACTIVE_COLOR
			mat.emission_enabled = true
			mat.emission = BUD_ACTIVE_COLOR
			mat.emission_energy_multiplier = 0.35
			bud.scale = Vector3.ONE
		else:
			mat.albedo_color = BUD_EMPTY_COLOR
			mat.emission_enabled = false
			bud.scale = Vector3(0.75, 0.75, 0.75)


func get_preview_targets(from_cell: Vector2i, dir: Vector2i) -> Array[Vector2i]:
	var targets: Array[Vector2i] = []
	if data == null:
		return targets
	match data.preview_shape:
		PlantData.PreviewShape.LINE_ARC:
			targets.append(from_cell + dir * data.action_range)
		PlantData.PreviewShape.SPREAD_3:
			var perp := Vector2i(-dir.y, dir.x)
			targets.append(from_cell + dir * data.action_range)
			targets.append(from_cell + dir + perp)
			targets.append(from_cell + dir - perp)
		PlantData.PreviewShape.AOE_3X3:
			for dx in range(-1, 2):
				for dy in range(-1, 2):
					if dx == 0 and dy == 0:
						continue
					targets.append(from_cell + Vector2i(dx, dy))
	return targets


## Returns true if the plant accepted/handled the stimulus (and took ownership of payload["projectile"] if present).
func receive_stimulus(type: PlantData.StimulusType, _source_dir: Vector2i, payload: Dictionary = {}) -> bool:
	if data == null or grid_manager == null:
		return false

	# Shy Cloud floats above the tile: let passing IMPACT produce drift underneath with a free Juicy buff!
	if data.id == "shy_cloud" and type == PlantData.StimulusType.IMPACT and payload.has("projectile"):
		var pass_proj: ProjectileArc = payload["projectile"]
		if pass_proj != null and is_instance_valid(pass_proj):
			pass_proj.apply_tag("Juicy")
			var forward_cell := grid_pos + pass_proj.move_dir
			grid_manager.redirect_projectile(pass_proj, grid_pos, forward_cell, pass_proj.move_dir, 0.45, 0.55)
			return true
		return false

	if is_cat_blocked or is_exhausted or charges_left <= 0 or is_busy:
		return false

	var incoming_chain: int = int(payload.get("chain_step", 1))
	var incoming_proj: ProjectileArc = payload.get("projectile", null)

	match data.id:
		"sneeze_chili":
			if type == PlantData.StimulusType.IMPACT or type == PlantData.StimulusType.POLLEN:
				_trigger_sneeze_chili(incoming_chain, incoming_proj)
				return true
		"pop_corn":
			if type == PlantData.StimulusType.HEAT or type == PlantData.StimulusType.POLLEN:
				_trigger_pop_corn(incoming_chain)
				return true
		"shy_cloud":
			if type == PlantData.StimulusType.SOUND or type == PlantData.StimulusType.POLLEN:
				_trigger_shy_cloud(incoming_chain)
				return true
		"bouncy_shroom":
			if type == PlantData.StimulusType.IMPACT and incoming_proj != null and is_instance_valid(incoming_proj):
				_trigger_bouncy_shroom(incoming_proj)
				return true
		"plump_berry":
			if type == PlantData.StimulusType.WATER or type == PlantData.StimulusType.POLLEN:
				_trigger_plump_berry(incoming_chain)
				return true
		"bongo_melon":
			if type == PlantData.StimulusType.IMPACT and incoming_proj != null and is_instance_valid(incoming_proj):
				_trigger_bongo_melon(incoming_proj)
				return true
		"chomp_trap":
			if type == PlantData.StimulusType.IMPACT and incoming_proj != null and is_instance_valid(incoming_proj) and chomp_state == 0:
				_trigger_chomp_trap(incoming_proj)
				return true
		"pollen_puff":
			if type == PlantData.StimulusType.SOUND or type == PlantData.StimulusType.POLLEN:
				_trigger_pollen_puff(incoming_chain)
				return true

	return false


func _trigger_sneeze_chili(incoming_chain: int, incoming_proj: ProjectileArc) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	if incoming_proj != null and is_instance_valid(incoming_proj):
		incoming_proj.is_flying = false
		incoming_proj.visible = false

	set_face_expression("inhale")
	_active_tween = create_tween()
	# Anticipation (0.22s): lean back, puff tall
	_active_tween.set_parallel(true)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(0.86, 1.24, 0.86), 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "rotation:x", -0.26, 0.22).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)

	# Sneeze snap (0.09s)
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("achoo")
		if grid_manager == null:
			return
		var next_chain := incoming_chain + 1
		var c1 := grid_pos + facing_dir
		var c2 := grid_pos + facing_dir * 2
		grid_manager.spawn_heat_puff(c1)
		grid_manager.spawn_heat_puff(c2)
		if grid_manager.sound_synth:
			grid_manager.sound_synth.play_sneeze()
		grid_manager.dispatch_stimulus_to_cell(c1, PlantData.StimulusType.HEAT, facing_dir, {"chain_step": next_chain})
		grid_manager.dispatch_stimulus_to_cell(c2, PlantData.StimulusType.HEAT, facing_dir, {"chain_step": next_chain})

		if incoming_proj != null and is_instance_valid(incoming_proj):
			incoming_proj.visible = true
			incoming_proj.apply_tag("Roasted")
			incoming_proj.chain_step = maxi(incoming_proj.chain_step + 1, next_chain)
			grid_manager.redirect_projectile(incoming_proj, grid_pos, c2, facing_dir, 0.58, data.arc_height)
	)
	_active_tween.set_parallel(true)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.24, 0.74, 1.24), 0.09).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "rotation:x", 0.36, 0.09).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)

	# Recovery (0.28s) + consume charge
	_active_tween.chain().set_parallel(true)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.28).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "rotation:x", 0.0, 0.24).set_trans(Tween.TRANS_SPRING).set_ease(Tween.EASE_OUT)
	_active_tween.chain().tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func _trigger_pop_corn(incoming_chain: int) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	set_face_expression("inhale")
	_active_tween = create_tween()
	# Hot swell / anticipation (0.20s)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.20, 1.18, 1.20), 0.10).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(0.92, 1.28, 0.92), 0.10).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)

	# POP! Launch 3 Roasted popcorns + emit 3x3 Sound ring
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("happy")
		if grid_manager == null:
			return
		var next_chain := incoming_chain + 1
		grid_manager.spawn_sound_ring(grid_pos)
		if grid_manager.sound_synth:
			grid_manager.sound_synth.play_pop(next_chain)
		var targets := get_preview_targets(grid_pos, facing_dir)
		for t_cell in targets:
			var launch_dir: Vector2i = facing_dir
			var tags: Array[String] = ["Roasted"]
			grid_manager.spawn_projectile(grid_pos, t_cell, launch_dir, data.base_value, tags, next_chain, 0.68, data.arc_height)

		# Dispatch Sound stimulus to 3x3 surrounding tiles
		for dx in range(-1, 2):
			for dy in range(-1, 2):
				if dx == 0 and dy == 0:
					continue
				grid_manager.dispatch_stimulus_to_cell(grid_pos + Vector2i(dx, dy), PlantData.StimulusType.SOUND, Vector2i(dx, dy), {"chain_step": next_chain})
	)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.28, 0.72, 1.28), 0.08).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.28).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func _trigger_shy_cloud(incoming_chain: int) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	set_face_expression("startled")
	_active_tween = create_tween()
	# Startled shiver (0.18s)
	_active_tween.tween_property(visual_pivot, "position:x", -0.07, 0.06)
	_active_tween.tween_property(visual_pivot, "position:x", 0.07, 0.06)
	_active_tween.tween_property(visual_pivot, "position:x", 0.0, 0.06)

	# Cry rain 3x3!
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("achoo")
		if grid_manager == null:
			return
		var next_chain := incoming_chain + 1
		grid_manager.spawn_rain_burst(grid_pos)
		for dx in range(-1, 2):
			for dy in range(-1, 2):
				if dx == 0 and dy == 0:
					continue
				grid_manager.dispatch_stimulus_to_cell(grid_pos + Vector2i(dx, dy), PlantData.StimulusType.WATER, Vector2i(dx, dy), {"chain_step": next_chain})
		grid_manager.apply_water_to_nearby_projectiles(grid_pos, 1)
	)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.16, 0.84, 1.16), 0.12).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.24).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func _trigger_bouncy_shroom(incoming_proj: ProjectileArc) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	incoming_proj.is_flying = false
	incoming_proj.global_position = grid_manager.grid_to_world(grid_pos, GridManager.TABLE_TOP_Y + 0.68)
	set_face_expression("inhale")

	_active_tween = create_tween()
	# Quick spring compress (0.10s)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.30, 0.62, 1.30), 0.10).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("happy")
		if grid_manager == null or not is_instance_valid(incoming_proj):
			return
		var bounce_dist: int = data.action_range + (1 if incoming_proj.has_tag("Fizzy") else 0)
		var dest_cell := grid_pos + facing_dir * bounce_dist
		incoming_proj.value_bonus_mult += 0.25
		incoming_proj.chain_step += 1
		grid_manager.spawn_bounce_ring(grid_pos)
		if grid_manager.sound_synth:
			grid_manager.sound_synth.play_pop(incoming_proj.chain_step)
		grid_manager.redirect_projectile(incoming_proj, grid_pos, dest_cell, facing_dir, 0.62, data.arc_height)
	)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(0.84, 1.32, 0.84), 0.08).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.26).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func _trigger_plump_berry(incoming_chain: int) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	set_face_expression("inhale")
	_active_tween = create_tween()
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.24, 1.18, 1.24), 0.16).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("happy")
		if grid_manager == null:
			return
		var next_chain := incoming_chain + 1
		if grid_manager.sound_synth:
			grid_manager.sound_synth.play_pop(next_chain)
		var tags: Array[String] = ["Juicy"]
		for step: int in [1, 2]:
			var proj := grid_manager.spawn_projectile(
				grid_pos,
				grid_pos + facing_dir * step,
				facing_dir,
				data.base_value,
				tags,
				next_chain,
				0.64,
				data.arc_height
			)
			proj.setup_produce("berry")
	)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.18, 0.78, 1.18), 0.08)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.24).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func _trigger_bongo_melon(incoming_proj: ProjectileArc) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	incoming_proj.is_flying = false
	incoming_proj.global_position = grid_manager.grid_to_world(grid_pos, GridManager.TABLE_TOP_Y + 0.72)
	set_face_expression("inhale")
	_active_tween = create_tween()
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.26, 0.72, 1.26), 0.10)
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("happy")
		if grid_manager == null or not is_instance_valid(incoming_proj):
			return
		var next_chain := incoming_proj.chain_step + 1
		incoming_proj.value_bonus_mult *= 2.0
		incoming_proj.apply_tag("Fizzy")
		incoming_proj.chain_step = next_chain
		grid_manager.spawn_sound_ring(grid_pos)
		grid_manager.spawn_floating_text(grid_manager.grid_to_world(grid_pos, GridManager.TABLE_TOP_Y + 1.15), "BONGO x2!", Color("#5CE66E"))
		if grid_manager.sound_synth:
			grid_manager.sound_synth.play_paddle(next_chain)
		for dx in range(-1, 2):
			for dy in range(-1, 2):
				if dx == 0 and dy == 0:
					continue
				grid_manager.dispatch_stimulus_to_cell(grid_pos + Vector2i(dx, dy), PlantData.StimulusType.SOUND, Vector2i(dx, dy), {"chain_step": next_chain})
		grid_manager.redirect_projectile(incoming_proj, grid_pos, grid_pos + facing_dir, facing_dir, 0.56, data.arc_height)
	)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.28).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func _ensure_chomp_label() -> void:
	if _chomp_label != null:
		return
	_chomp_label = Label3D.new()
	_chomp_label.position = Vector3(0.0, 1.75, 0.0)
	_chomp_label.font_size = 34
	_chomp_label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_chomp_label.outline_size = 8
	_chomp_label.outline_modulate = Color("#2D1E12")
	_chomp_label.visible = false
	add_child(_chomp_label)


func _trigger_chomp_trap(incoming_proj: ProjectileArc) -> void:
	_ensure_chomp_label()
	_chomped_proj = incoming_proj
	incoming_proj.is_flying = false
	incoming_proj.visible = false
	chomp_state = 1
	chomp_timer = 2.0
	set_face_expression("inhale")
	if grid_manager:
		grid_manager.spawn_floating_text(grid_manager.grid_to_world(grid_pos, GridManager.TABLE_TOP_Y + 1.15), "CHOMP!", Color("#FF6AD5"))


func _spit_chomped_produce() -> bool:
	var proj := _chomped_proj
	_chomped_proj = null
	chomp_state = 0
	if _chomp_label:
		_chomp_label.visible = false
	if proj == null or not is_instance_valid(proj) or grid_manager == null:
		return false
	proj.visible = true
	proj.apply_tag("Glazed")
	proj.chain_step += 1
	set_face_expression("achoo")
	_consume_charge()
	grid_manager.spawn_floating_text(grid_manager.grid_to_world(grid_pos, GridManager.TABLE_TOP_Y + 1.2), "GLAZED x3!", Color("#FF6AD5"))
	if grid_manager.sound_synth:
		grid_manager.sound_synth.play_pop(proj.chain_step)
	grid_manager.redirect_projectile(proj, grid_pos, grid_pos + facing_dir * data.action_range, facing_dir, 0.58, data.arc_height)
	return true


func _gulp_chomped_produce() -> void:
	if _chomped_proj != null and is_instance_valid(_chomped_proj):
		if grid_manager:
			grid_manager._retire_projectile(_chomped_proj)
		else:
			_chomped_proj.queue_free()
	_chomped_proj = null
	chomp_state = 0
	if _chomp_label:
		_chomp_label.visible = false
	set_face_expression("exhausted")
	if grid_manager:
		grid_manager.spawn_floating_text(grid_manager.grid_to_world(grid_pos, GridManager.TABLE_TOP_Y + 1.15), "GULP! EATEN!", Color("#FF5A4E"))


func _trigger_pollen_puff(incoming_chain: int) -> void:
	is_busy = true
	grid_manager.begin_plant_action()
	set_face_expression("inhale")
	_active_tween = create_tween()
	_active_tween.tween_property(visual_pivot, "scale", Vector3(0.90, 1.22, 0.90), 0.16)
	_active_tween.chain().tween_callback(func() -> void:
		set_face_expression("achoo")
		if grid_manager == null:
			return
		var next_chain := incoming_chain + 1
		if grid_manager.sound_synth:
			grid_manager.sound_synth.play_sneeze()
		for step: int in [1, 2, 3]:
			var tc := grid_pos + facing_dir * step
			grid_manager.spawn_pollen_puff(tc)
			grid_manager.dispatch_stimulus_to_cell(tc, PlantData.StimulusType.POLLEN, facing_dir, {"chain_step": next_chain})
	)
	_active_tween.tween_property(visual_pivot, "scale", Vector3(1.20, 0.80, 1.20), 0.08)
	_active_tween.tween_property(visual_pivot, "scale", Vector3.ONE, 0.24).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_active_tween.tween_callback(func() -> void:
		is_busy = false
		_consume_charge()
		if not is_exhausted:
			set_face_expression(_default_idle_face())
		if grid_manager:
			grid_manager.end_plant_action()
	)


func refresh_stamina() -> void:
	if data == null:
		return
	charges_left = data.max_charges
	is_exhausted = false
	_regen_timer = 0.0
	if visual_pivot:
		visual_pivot.rotation.z = 0.0
	set_face_expression(_default_idle_face())
	update_charge_visuals()


func poke() -> bool:
	if data == null or is_busy:
		return false
	if data.id == "chomp_trap" and chomp_state == 2:
		return _spit_chomped_produce()
	if data.id != "sneeze_chili" or is_exhausted or charges_left <= 0:
		return false
	return receive_stimulus(PlantData.StimulusType.IMPACT, facing_dir, {"from_poke": true, "chain_step": 1})


func _consume_charge() -> void:
	charges_left = maxi(0, charges_left - 1)
	_regen_timer = 0.0
	update_charge_visuals()
	if charges_left <= 0:
		is_exhausted = true
		set_face_expression("exhausted")
		var tw := create_tween()
		tw.tween_property(visual_pivot, "rotation:z", 0.36, 0.28).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)


func _get_outline_material(grow_amount: float) -> StandardMaterial3D:
	if is_equal_approx(grow_amount, OUTLINE_GROW_POT):
		if _outline_mat_pot == null:
			_outline_mat_pot = _create_outline_mat(OUTLINE_GROW_POT)
		return _outline_mat_pot
	if _outline_mat_plant == null:
		_outline_mat_plant = _create_outline_mat(OUTLINE_GROW_PLANT)
	return _outline_mat_plant


func _create_outline_mat(grow_amount: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.cull_mode = BaseMaterial3D.CULL_FRONT
	m.grow = true
	m.grow_amount = grow_amount
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = OUTLINE_COLOR
	return m


func _apply_toon_outline(node: Node, outline_mat: StandardMaterial3D) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is BaseMaterial3D:
					var m_name := mat.resource_name.to_lower()
					# Never put dark outline shell over transparent face decals!
					if "face" in m_name or "atlas" in m_name or "face" in mi.name.to_lower():
						continue
					var cloned := mat.duplicate() as BaseMaterial3D
					cloned.next_pass = outline_mat
					mi.set_surface_override_material(s, cloned)
	for child in node.get_children():
		_apply_toon_outline(child, outline_mat)


func _find_and_clone_face_material(node: Node) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh:
			for s in range(mi.mesh.get_surface_count()):
				var mat := mi.get_active_material(s)
				if mat is BaseMaterial3D:
					var m_name := mat.resource_name.to_lower()
					if "face" in m_name or "atlas" in m_name or "face" in mi.name.to_lower():
						var cloned := mat.duplicate() as BaseMaterial3D
						# Bright UNSHADED cartoon face unaffected by dark shadow shading!
						if cloned is StandardMaterial3D:
							var sm := cloned as StandardMaterial3D
							sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
							sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
							sm.render_priority = 2
							sm.next_pass = null
						mi.set_surface_override_material(s, cloned)
						_face_mat = cloned
						return
	for child in node.get_children():
		_find_and_clone_face_material(child)
		if _face_mat != null:
			return


func _make_mat(col: Color, rough: float = 0.52, emit_strength: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	if emit_strength > 0.0:
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = emit_strength
	return m


func _build_fallback_pot() -> void:
	var pot := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 0.26
	cyl.bottom_radius = 0.19
	cyl.height = 0.36
	pot.mesh = cyl
	pot.position = Vector3(0.0, 0.18, 0.0)
	pot.material_override = _make_mat(Color("#C96A42"), 0.65)
	add_child(pot)


func _build_direction_chevron(accent: Color) -> void:
	var marker := MeshInstance3D.new()
	marker.name = "FacingChevron"
	var prism := PrismMesh.new()
	prism.size = Vector3(0.18, 0.14, 0.08)
	marker.mesh = prism
	marker.position = Vector3(0.0, 0.36, 0.33)
	marker.rotation_degrees = Vector3(90.0, 0.0, 0.0)
	marker.material_override = _make_mat(accent, 0.35, 0.45)
	_direction_chevron = marker
	add_child(marker)


func _build_stamina_buds(count: int) -> void:
	var buds_root := Node3D.new()
	buds_root.name = "StaminaBuds"
	var top_y: float = 1.50
	if data.id == "shy_cloud":
		top_y = 1.66
	elif data.id == "bouncy_shroom":
		top_y = 1.48
	buds_root.position = Vector3(0.0, top_y, 0.0)
	_stamina_buds_root = buds_root
	add_child(buds_root)

	var spacing := 0.15
	for i in range(count):
		var bud := MeshInstance3D.new()
		var sp := SphereMesh.new()
		sp.radius = 0.052
		sp.height = 0.115
		sp.radial_segments = 12
		sp.rings = 8
		bud.mesh = sp
		var offset_x := (float(i) - float(count - 1) * 0.5) * spacing
		bud.position = Vector3(offset_x, 0.0, 0.0)
		bud.material_override = _make_mat(BUD_ACTIVE_COLOR, 0.4, 0.35)
		buds_root.add_child(bud)
		_stamina_buds.append(bud)


func _build_greybox_plant(p_data: PlantData) -> void:
	match p_data.id:
		"pop_corn":
			var cob := MeshInstance3D.new()
			var cap := CapsuleMesh.new()
			cap.radius = 0.145
			cap.height = 0.56
			cob.mesh = cap
			cob.position = Vector3(0.0, 0.28, 0.0)
			cob.material_override = _make_mat(Color("#FFD23F"), 0.46)
			visual_pivot.add_child(cob)

			for side in [-1.0, 1.0]:
				var husk := MeshInstance3D.new()
				var h_mesh := BoxMesh.new()
				h_mesh.size = Vector3(0.10, 0.32, 0.18)
				husk.mesh = h_mesh
				husk.position = Vector3(side * 0.13, 0.16, 0.0)
				husk.rotation_degrees = Vector3(0.0, 0.0, -side * 18.0)
				husk.material_override = _make_mat(Color("#5CC24E"), 0.52)
				visual_pivot.add_child(husk)

			for side in [-1.0, 1.0]:
				var eye := MeshInstance3D.new()
				var e_sp := SphereMesh.new()
				e_sp.radius = 0.032
				e_sp.height = 0.064
				eye.mesh = e_sp
				eye.position = Vector3(side * 0.065, 0.33, 0.135)
				eye.material_override = _make_mat(Color("#231F20"), 0.35)
				visual_pivot.add_child(eye)

		"shy_cloud":
			var cloud_root := Node3D.new()
			cloud_root.position = Vector3(0.0, p_data.float_height, 0.0)
			visual_pivot.add_child(cloud_root)

			var puff_mat := _make_mat(Color("#F4FAFF"), 0.65)
			var puffs := [
				[Vector3(0.0, 0.18, 0.0), 0.20],
				[Vector3(-0.18, 0.11, 0.0), 0.14],
				[Vector3(0.18, 0.11, 0.0), 0.14],
				[Vector3(0.0, 0.10, -0.10), 0.13],
				[Vector3(0.0, 0.10, 0.11), 0.13],
			]
			for info in puffs:
				var p := MeshInstance3D.new()
				var s := SphereMesh.new()
				s.radius = info[1]
				s.height = info[1] * 1.75
				p.mesh = s
				p.position = info[0]
				p.material_override = puff_mat
				cloud_root.add_child(p)

			var drop_mat := _make_mat(Color("#8AD4FF"), 0.35, 0.35)
			for side in [-1.0, 0.0, 1.0]:
				var d := MeshInstance3D.new()
				var dm := SphereMesh.new()
				dm.radius = 0.036
				dm.height = 0.08
				d.mesh = dm
				d.position = Vector3(side * 0.12, -0.09, 0.04)
				d.material_override = drop_mat
				cloud_root.add_child(d)

			for side in [-1.0, 1.0]:
				var eye := MeshInstance3D.new()
				var es := SphereMesh.new()
				es.radius = 0.028
				es.height = 0.056
				eye.mesh = es
				eye.position = Vector3(side * 0.075, 0.17, 0.19)
				eye.material_override = _make_mat(Color("#231F20"), 0.35)
				cloud_root.add_child(eye)

		"bouncy_shroom":
			var stalk := MeshInstance3D.new()
			var st := CylinderMesh.new()
			st.top_radius = 0.09
			st.bottom_radius = 0.12
			st.height = 0.28
			stalk.mesh = st
			stalk.position = Vector3(0.0, 0.14, 0.0)
			stalk.material_override = _make_mat(Color("#FFF3E0"), 0.60)
			visual_pivot.add_child(stalk)

			var cap := MeshInstance3D.new()
			var cm := CylinderMesh.new()
			cm.top_radius = 0.20
			cm.bottom_radius = 0.28
			cm.height = 0.16
			cap.mesh = cm
			cap.position = Vector3(0.0, 0.32, 0.02)
			cap.rotation_degrees = Vector3(20.0, 0.0, 0.0)
			cap.material_override = _make_mat(Color("#FF5D8F"), 0.45)
			visual_pivot.add_child(cap)

			var dot_mat := _make_mat(Color("#FFF9F0"), 0.55)
			for off in [Vector3(-0.09, 0.09, -0.02), Vector3(0.09, 0.09, -0.01), Vector3(0.0, 0.09, 0.09)]:
				var dot := MeshInstance3D.new()
				var ds := SphereMesh.new()
				ds.radius = 0.045
				ds.height = 0.032
				dot.mesh = ds
				dot.position = off
				dot.material_override = dot_mat
				cap.add_child(dot)

		_:
			var fallback := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(0.32, 0.42, 0.32)
			fallback.mesh = bm
			fallback.position = Vector3(0.0, 0.21, 0.0)
			fallback.material_override = _make_mat(p_data.accent_color, 0.5)
			visual_pivot.add_child(fallback)
