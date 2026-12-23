class_name SaboteurManager
extends Node3D

const SCARECROW_MODEL_PATH := "res://assets/models/helper_scarecrow.glb"
const CAT_MODEL_PATH := "res://assets/models/saboteur_sleepy_cat.glb"
const BEETLE_MODEL_PATH := "res://assets/models/saboteur_thief_beetle.glb"

var grid_manager: GridManager
var wave_manager: WaveManager

var scarecrow_node: Node3D = null
var sleepy_cat_node: Node3D = null
var sleepy_cat_cell: Vector2i = Vector2i(-1, -1)
var thief_beetle_node: Node3D = null

var _scarecrow_cd: float = 0.0
var _cat_spawn_timer: float = 16.0
var _beetle_spawn_timer: float = 20.0
var _beetle_angle: float = 0.0
var _stream_node: Node3D = null
var _stream_body: StaticBody3D = null
var _wind_lines: Array[MeshInstance3D] = []
var _basket_glide_t: float = 0.0
var _wind_gust_timer: float = 14.0
var _wind_gust_on: bool = false
var _wind_mode: String = "none"
var _cat_enabled: bool = false
var _beetle_enabled: bool = false
var _giant_cat: bool = false
var _current_day: int = 1
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.randomize()
	grid_manager = get_parent().get_node_or_null("GridManager") as GridManager
	wave_manager = get_parent().get_node_or_null("WaveManager") as WaveManager
	if grid_manager:
		grid_manager.saboteur_manager = self
	_build_scarecrow()
	_build_stage_props()
	apply_stage_for_day(wave_manager.current_day if wave_manager else 1)


func apply_stage_for_day(day: int) -> void:
	_current_day = clampi(day, 1, StageCatalog.get_stage_count())
	var st := StageCatalog.get_stage(_current_day)
	clear_saboteurs()

	_wind_mode = str(st.get("wind_mode", "none"))
	_cat_enabled = bool(st.get("cat_enabled", false))
	_beetle_enabled = bool(st.get("beetle_enabled", false))
	_giant_cat = bool(st.get("giant_cat", false))
	_cat_spawn_timer = 14.0 if not _giant_cat else 6.0
	_beetle_spawn_timer = 18.0
	_basket_glide_t = 0.0
	_wind_gust_on = (_wind_mode != "none")
	_wind_gust_timer = 14.0

	if grid_manager == null:
		return

	grid_manager.wind_drift_x = 1 if _wind_gust_on else 0
	grid_manager.split_stream_active = bool(st.get("split_river", false))
	grid_manager.moving_basket_active = bool(st.get("moving_basket", false))

	# StageArchitect owns custom river/chasm geometry & colliders — keep legacy overlay hidden
	if _stream_node:
		_stream_node.visible = false
	if _stream_body:
		var cs := _stream_body.get_child(0) as CollisionShape3D
		if cs:
			cs.disabled = true
	for wl in _wind_lines:
		wl.visible = (grid_manager.wind_drift_x != 0)

	update_scarecrow_visibility()


func update_scarecrow_visibility() -> void:
	if scarecrow_node == null:
		return
	var p_count := wave_manager.player_count if wave_manager else 1
	scarecrow_node.visible = (p_count == 1)


func clear_saboteurs() -> void:
	if sleepy_cat_node and is_instance_valid(sleepy_cat_node):
		sleepy_cat_node.queue_free()
	sleepy_cat_node = null
	if sleepy_cat_cell != Vector2i(-1, -1) and grid_manager:
		var pl := grid_manager.get_plant_at(sleepy_cat_cell)
		if pl:
			pl.is_cat_blocked = false
	sleepy_cat_cell = Vector2i(-1, -1)

	if thief_beetle_node and is_instance_valid(thief_beetle_node):
		thief_beetle_node.queue_free()
	thief_beetle_node = null


func spawn_sleepy_cat(force_cell: Vector2i = Vector2i(-1, -1)) -> bool:
	if grid_manager == null or (sleepy_cat_node != null and is_instance_valid(sleepy_cat_node)):
		return false
	var target_cell := force_cell
	if target_cell == Vector2i(-1, -1):
		var keys := grid_manager.placed_plants.keys()
		if keys.is_empty():
			return false
		target_cell = keys[_rng.randi_range(0, keys.size() - 1)]
	var pl := grid_manager.get_plant_at(target_cell)
	if pl == null:
		return false

	pl.is_cat_blocked = true
	sleepy_cat_cell = target_cell
	sleepy_cat_node = _instantiate_or_fallback(CAT_MODEL_PATH, Color("#F28D35"), Vector3(0.55, 0.34, 0.45), "SleepyCat")
	var cat_scale := 1.65 if _giant_cat else 1.0
	sleepy_cat_node.scale = Vector3(cat_scale, cat_scale, cat_scale)
	sleepy_cat_node.position = grid_manager.grid_to_world(target_cell, GridManager.TABLE_TOP_Y + 0.04)
	_attach_badge(sleepy_cat_node, "ZZZ! SHOO!", Color("#FFD23F"), 1.05)
	add_child(sleepy_cat_node)
	if grid_manager.sound_synth:
		grid_manager.sound_synth.play_cat()
	grid_manager.emit_signal("status_message", "Sleepy Cat sat on a plant! Swing/Blow to shoo it away!")
	return true


func spawn_thief_beetle() -> bool:
	if grid_manager == null or (thief_beetle_node != null and is_instance_valid(thief_beetle_node)):
		return false
	thief_beetle_node = _instantiate_or_fallback(BEETLE_MODEL_PATH, Color("#3B52A8"), Vector3(0.38, 0.24, 0.44), "ThiefBeetle")
	_beetle_angle = 0.0
	thief_beetle_node.position = Vector3(2.45, GridManager.TABLE_TOP_Y, 0.0)
	_attach_badge(thief_beetle_node, "THIEF!", Color("#8AD4FF"), 0.80)
	add_child(thief_beetle_node)
	grid_manager.emit_signal("status_message", "Thief Beetle prowling the edge! Shoo it for +$15!")
	return true


func try_shoo_saboteurs(origin: Vector3, max_dist: float = 2.0) -> int:
	var shooed := 0
	var p2 := Vector2(origin.x, origin.z)

	if sleepy_cat_node != null and is_instance_valid(sleepy_cat_node):
		var cd := p2.distance_to(Vector2(sleepy_cat_node.global_position.x, sleepy_cat_node.global_position.z))
		if cd <= max_dist:
			if sleepy_cat_cell != Vector2i(-1, -1) and grid_manager:
				var pl := grid_manager.get_plant_at(sleepy_cat_cell)
				if pl:
					pl.is_cat_blocked = false
			if grid_manager:
				grid_manager.spawn_floating_text(sleepy_cat_node.global_position + Vector3(0.0, 1.0, 0.0), "MEOW! SHOO!", Color("#FFD23F"))
				if grid_manager.sound_synth:
					grid_manager.sound_synth.play_cat()
			sleepy_cat_node.queue_free()
			sleepy_cat_node = null
			sleepy_cat_cell = Vector2i(-1, -1)
			shooed += 1

	if thief_beetle_node != null and is_instance_valid(thief_beetle_node):
		var bd := p2.distance_to(Vector2(thief_beetle_node.global_position.x, thief_beetle_node.global_position.z))
		if bd <= max_dist:
			if grid_manager:
				grid_manager.wave_score += 15
				grid_manager.emit_signal("score_changed", grid_manager.wave_score, grid_manager.max_chain, grid_manager.delivered_count)
				grid_manager.spawn_floating_text(thief_beetle_node.global_position + Vector3(0.0, 0.9, 0.0), "SHOO! +$15", Color("#5CE66E"))
				if grid_manager.sound_synth:
					grid_manager.sound_synth.play_catch()
			thief_beetle_node.queue_free()
			thief_beetle_node = null
			shooed += 1

	return shooed


func _process(delta: float) -> void:
	if grid_manager == null:
		return

	# Solo Scarecrow auto-deflect helper
	if _scarecrow_cd > 0.0:
		_scarecrow_cd = maxf(0.0, _scarecrow_cd - delta)
	if scarecrow_node and scarecrow_node.visible and _scarecrow_cd <= 0.0:
		for item in grid_manager.active_projectiles.duplicate():
			if not is_instance_valid(item):
				continue
			var proj := item as ProjectileArc
			if not proj.is_flying or proj.target_cell == grid_manager.basket_cell:
				continue
			var d := Vector2(proj.global_position.x - scarecrow_node.global_position.x, proj.global_position.z - scarecrow_node.global_position.z).length()
			if d <= 1.75:
				_scarecrow_cd = 2.4
				proj.apply_tag("Hand-Tossed")
				proj.chain_step += 1
				var tw := create_tween()
				tw.tween_property(scarecrow_node, "rotation:y", scarecrow_node.rotation.y + TAU, 0.35)
				grid_manager.spawn_floating_text(scarecrow_node.global_position + Vector3(0.0, 1.4, 0.0), "SCARECROW SAVE!", Color("#5CE66E"))
				if grid_manager.sound_synth:
					grid_manager.sound_synth.play_paddle(proj.chain_step)
				grid_manager.redirect_projectile_from_pos(proj, proj.global_position, grid_manager.basket_cell, Vector2i(1, 0), 0.50, 1.05)
				break

	# Wind gusts cycle (Stage 3 Rooftop)
	if _wind_mode == "gusts":
		_wind_gust_timer -= delta
		if _wind_gust_timer <= 0.0:
			_wind_gust_on = not _wind_gust_on
			_wind_gust_timer = 14.0 if _wind_gust_on else 8.0
			grid_manager.wind_drift_x = 1 if _wind_gust_on else 0
			for wl in _wind_lines:
				wl.visible = _wind_gust_on

	# Animate Wind streaks
	if grid_manager.wind_drift_x != 0:
		for i in range(_wind_lines.size()):
			var wl := _wind_lines[i]
			wl.position.x += delta * (4.2 + float(i) * 0.6)
			if wl.position.x > 3.6:
				wl.position.x = -3.6

	# Animate Final Boss Moving Basket
	if grid_manager.moving_basket_active:
		_basket_glide_t += delta
		var new_z := sin(_basket_glide_t * 0.90) * 1.85
		grid_manager.set_basket_z(new_z)

	# Only spawn saboteurs during active shift
	if wave_manager and not wave_manager.is_shift_active():
		return

	# Sleepy Cat (and Giant Cat in Stage 6!)
	if _cat_enabled and (sleepy_cat_node == null or not is_instance_valid(sleepy_cat_node)):
		_cat_spawn_timer -= delta
		if _cat_spawn_timer <= 0.0:
			_cat_spawn_timer = 18.0 if not _giant_cat else 12.0
			spawn_sleepy_cat()

	# Thief Beetle
	if _beetle_enabled:
		if thief_beetle_node == null or not is_instance_valid(thief_beetle_node):
			_beetle_spawn_timer -= delta
			if _beetle_spawn_timer <= 0.0:
				_beetle_spawn_timer = 22.0
				spawn_thief_beetle()
		else:
			_beetle_angle += delta * 0.65
			thief_beetle_node.position = Vector3(cos(_beetle_angle) * 2.40, GridManager.TABLE_TOP_Y + 0.02, sin(_beetle_angle) * 2.40)
			thief_beetle_node.rotation.y = -_beetle_angle
			for item in grid_manager.active_projectiles.duplicate():
				if not is_instance_valid(item):
					continue
				var proj := item as ProjectileArc
				if proj.is_flying and proj.global_position.y < GridManager.TABLE_TOP_Y + 0.65:
					var d := Vector2(proj.global_position.x - thief_beetle_node.global_position.x, proj.global_position.z - thief_beetle_node.global_position.z).length()
					if d <= 0.90:
						grid_manager.spawn_floating_text(thief_beetle_node.global_position + Vector3(0.0, 0.85, 0.0), "STOLEN!", Color("#FF5A4E"))
						grid_manager._retire_projectile(proj)
						break


func _build_scarecrow() -> void:
	scarecrow_node = _instantiate_or_fallback(SCARECROW_MODEL_PATH, Color("#E6BE68"), Vector3(0.55, 0.95, 0.35), "SoloScarecrow")
	scarecrow_node.position = Vector3(2.85, 0.0, 1.55)
	scarecrow_node.rotation_degrees = Vector3(0.0, -32.0, 0.0)
	_attach_badge(scarecrow_node, "SOLO HELPER", Color("#5CE66E"), 1.32)
	add_child(scarecrow_node)


func _build_stage_props() -> void:
	# Split River running down column x=2 (with back bridge around z=-3.1!)
	_stream_node = Node3D.new()
	_stream_node.name = "SplitStream"
	_stream_node.visible = false
	var water := MeshInstance3D.new()
	var wm := BoxMesh.new()
	wm.size = Vector3(0.92, 0.06, 5.10)
	water.mesh = wm
	water.position = Vector3(0.0, 0.06, 0.0)
	var wmat := StandardMaterial3D.new()
	wmat.albedo_color = Color(0.28, 0.72, 0.98, 0.82)
	wmat.roughness = 0.16
	wmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	water.material_override = wmat
	_stream_node.add_child(water)
	add_child(_stream_node)

	_stream_body = StaticBody3D.new()
	_stream_body.name = "StreamCollider"
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(0.86, 1.4, 5.05)
	cs.shape = bs
	cs.position = Vector3(0.0, 0.7, 0.0)
	cs.disabled = true
	_stream_body.add_child(cs)
	add_child(_stream_body)

	# Day 5 Wind streaks
	var wline_mat := StandardMaterial3D.new()
	wline_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	wline_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	wline_mat.albedo_color = Color(0.92, 0.98, 1.0, 0.55)
	for i in range(5):
		var wl := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(1.15, 0.03, 0.06)
		wl.mesh = bm
		wl.material_override = wline_mat
		wl.position = Vector3(-2.0 + float(i) * 1.1, 0.85 + float(i % 2) * 0.35, -1.8 + float(i) * 0.9)
		wl.visible = false
		add_child(wl)
		_wind_lines.append(wl)


func _instantiate_or_fallback(path: String, fallback_col: Color, fallback_size: Vector3, node_name: String) -> Node3D:
	if ResourceLoader.exists(path):
		var sc: PackedScene = load(path)
		if sc:
			var inst := sc.instantiate() as Node3D
			inst.name = node_name
			return inst
	var root := Node3D.new()
	root.name = node_name
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = fallback_size
	mi.mesh = bm
	mi.position.y = fallback_size.y * 0.5
	var m := StandardMaterial3D.new()
	m.albedo_color = fallback_col
	mi.material_override = m
	root.add_child(mi)
	return root


func _attach_badge(parent_node: Node3D, text: String, col: Color, height_y: float) -> void:
	var lbl := Label3D.new()
	lbl.text = text
	lbl.font_size = 28
	lbl.position = Vector3(0.0, height_y, 0.0)
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = col
	lbl.outline_size = 8
	lbl.outline_modulate = Color("#2D1E12")
	parent_node.add_child(lbl)
