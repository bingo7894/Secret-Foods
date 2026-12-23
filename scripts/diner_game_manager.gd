class_name DinerGameManager
extends Node

signal state_changed(state: int, night: int, time_left: float)
signal stats_changed(cash: int, suspicion: float, evidence_count: int, served: int)
signal orders_updated(customers: Array)
signal shift_finished(won: bool, stars: int, cash: int, served: int, busted: bool)
signal tutorial_updated(step: int, hint: String)

enum GameState { ACTIVE, WIN, BUSTED }

const SHIFT_DURATION := 150.0
const CLEAN_SUSPICION_DRIFT := 0.5
const MAX_SUSPICION_FLOOR := 60.0

var state: GameState = GameState.ACTIVE
var night: int = 1
var time_left: float = SHIFT_DURATION
var cash: int = 0
var suspicion: float = 0.0
var suspicion_floor: float = 0.0
var served_count: int = 0
var bonk_count: int = 0
var destroyed_evidence_count: int = 0
var tutorial_enabled: bool = true
var tutorial_step: int = 0
var _tutorial_reinforcement_spawned: bool = false

var customers: Array = []
var loose_items: Array = []
var goo_puddles: Array = []
var knocked_bodies: Array = []

var diner_world: DinerWorld
var sound: DinerSound

var _spawn_timer: float = 1.5
var _next_species_boar: bool = true
var _hud_sync_t: float = 0.0


func _ready() -> void:
	diner_world = get_parent().get_node_or_null("DinerWorld") as DinerWorld
	sound = get_parent().get_node_or_null("DinerSound") as DinerSound
	call_deferred("start_night", 1)


func is_shift_active() -> bool:
	return state == GameState.ACTIVE


func _get_night_config(p_night: int) -> Dictionary:
	match clampi(p_night, 1, 5):
		1:
			return {"max_customers": 2, "spawn_interval": 7.0, "patience": 90.0, "stars": [80, 160, 240]}
		2:
			return {"max_customers": 3, "spawn_interval": 6.0, "patience": 80.0, "stars": [120, 240, 340]}
		3:
			return {"max_customers": 3, "spawn_interval": 5.5, "patience": 75.0, "stars": [140, 270, 390]}
		4:
			return {"max_customers": 3, "spawn_interval": 5.0, "patience": 70.0, "stars": [170, 320, 450]}
		_:
			return {"max_customers": 3, "spawn_interval": 4.5, "patience": 65.0, "stars": [200, 360, 500]}


func _clamp_suspicion(val: float) -> float:
	var hi := 99.0 if (night == 1 and tutorial_enabled and tutorial_step > 0) else 100.0
	return clampf(val, suspicion_floor, hi)


func _tutorial_hint(step: int) -> String:
	match step:
		1: return "TUTORIAL 1/5: [E] Take START MEAT → [E] Place & [E] Chop on CHOP BOARD → GRILL → SERVE!"
		2: return "TUTORIAL 2/5: Follow the customer to the RESTROOM and press [Space] BONK!"
		3: return "TUTORIAL 3/5: Drag body [E] → hide inside the RESTROOM STALL [E]!"
		4: return "TUTORIAL 4/5: Mop the Goo [Space ×2] & burn Evidence at INCINERATOR [E]!"
		5: return "TUTORIAL 5/5: Retrieve body from Stall [E] & feed MEAT PROCESSOR [E]!"
	return ""


func _set_tutorial_step(step: int) -> void:
	tutorial_step = step
	emit_signal("tutorial_updated", tutorial_step, _tutorial_hint(tutorial_step))


func notify_body_dragged() -> void:
	if night == 1 and tutorial_enabled and tutorial_step == 3 and not _tutorial_reinforcement_spawned:
		_tutorial_reinforcement_spawned = true
		if customers.size() < 2:
			var free_idx := _find_free_table()
			if free_idx == -1:
				free_idx = 0
			var newcomer := spawn_customer(AlienCustomer.Species.BOAR, free_idx, ItemEntity.ItemKind.DISH_BOAR_STEAK, false)
			newcomer.routine_timer = 999.0
			spawn_popup(DinerWorld.ENTRANCE_POS + Vector3(0.0, 1.5, 0.0), "HIDE THE BODY IN STALL!", Color("#FF8A4E"))


func start_night(p_night: int) -> void:
	night = clampi(p_night, 1, 5)
	state = GameState.ACTIVE
	time_left = SHIFT_DURATION
	cash = 0
	suspicion = 0.0
	suspicion_floor = 0.0
	served_count = 0
	bonk_count = 0
	destroyed_evidence_count = 0
	_tutorial_reinforcement_spawned = false
	var cfg := _get_night_config(night)
	_spawn_timer = float(cfg["spawn_interval"]) * 0.45

	for c in customers.duplicate():
		if is_instance_valid(c): c.queue_free()
	customers.clear()
	for it in loose_items.duplicate():
		if is_instance_valid(it): it.queue_free()
	loose_items.clear()
	for gp in goo_puddles.duplicate():
		if is_instance_valid(gp): gp.queue_free()
	goo_puddles.clear()
	for kb in knocked_bodies.duplicate():
		if is_instance_valid(kb): kb.queue_free()
	knocked_bodies.clear()

	for ch in get_parent().get_children():
		if ch is ChefController:
			(ch as ChefController).reset_carried()

	if diner_world:
		diner_world.reset_starter_crate()

	# Spawn opening pair: Boar-folk & Deer-folk!
	var c0 := spawn_customer(AlienCustomer.Species.BOAR, 0, ItemEntity.ItemKind.DISH_BOAR_STEAK, false)
	var c1 := spawn_customer(AlienCustomer.Species.DEER, 1, ItemEntity.ItemKind.DISH_DEER_BURGER, true)

	if night == 1 and tutorial_enabled:
		c0.routine_timer = 999.0
		c1.routine_timer = 11.0
		c1.wants_smoke_next = false
		_set_tutorial_step(1)
	else:
		_set_tutorial_step(0)

	emit_signal("state_changed", state, night, time_left)
	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)
	emit_signal("orders_updated", customers)


func _process(delta: float) -> void:
	if state != GameState.ACTIVE:
		return

	# Clean invalid references
	for i in range(customers.size() - 1, -1, -1):
		if not is_instance_valid(customers[i]): customers.remove_at(i)
	for i in range(loose_items.size() - 1, -1, -1):
		if not is_instance_valid(loose_items[i]): loose_items.remove_at(i)
	for i in range(goo_puddles.size() - 1, -1, -1):
		if not is_instance_valid(goo_puddles[i]) or (goo_puddles[i] as GooPuddle).is_cleaned:
			goo_puddles.remove_at(i)
	for i in range(knocked_bodies.size() - 1, -1, -1):
		if not is_instance_valid(knocked_bodies[i]):
			knocked_bodies.remove_at(i)

	time_left = maxf(0.0, time_left - delta)
	if time_left <= 0.0:
		_finish_shift(false)
		return

	# Keep diner lively according to active Night config
	var cfg := _get_night_config(night)
	var max_cust := int(cfg["max_customers"])
	var spawn_int := float(cfg["spawn_interval"])
	var pause_spawns := (night == 1 and tutorial_enabled and tutorial_step > 0)
	if not pause_spawns:
		_spawn_timer -= delta
		if _spawn_timer <= 0.0 and customers.size() < max_cust:
			_spawn_timer = spawn_int
			var seat_idx := _find_free_table()
			if seat_idx != -1:
				var sp := AlienCustomer.Species.BOAR if _next_species_boar else AlienCustomer.Species.DEER
				var dish := ItemEntity.ItemKind.DISH_DEER_BURGER if _next_species_boar else ItemEntity.ItemKind.DISH_BOAR_STEAK
				_next_species_boar = not _next_species_boar
				spawn_customer(sp, seat_idx, dish, seat_idx % 2 == 1)

	if night == 1 and tutorial_enabled and tutorial_step > 0:
		_update_tutorial()

	# Suspicion gently cools when no evidence is left out (never below permanent floor!)
	var ev_count := get_active_evidence_count()
	if ev_count == 0:
		suspicion = _clamp_suspicion(suspicion - delta * CLEAN_SUSPICION_DRIFT)
	else:
		suspicion = _clamp_suspicion(suspicion + delta * float(ev_count) * 0.4)

	if suspicion >= 100.0:
		_finish_shift(true)
		return

	_hud_sync_t += delta
	if _hud_sync_t >= 0.15:
		_hud_sync_t = 0.0
		emit_signal("stats_changed", cash, suspicion, ev_count, served_count)
		emit_signal("orders_updated", customers)


func _update_tutorial() -> void:
	match tutorial_step:
		1:
			if bonk_count >= 1:
				_set_tutorial_step(3)
			elif served_count >= 1:
				_set_tutorial_step(2)
				for c_var in customers:
					if is_instance_valid(c_var):
						var c := c_var as AlienCustomer
						if not c.is_served and not c.has_been_bonked:
							c.force_restroom_break()
							c.secluded_timer = 999.0
							break
		2:
			if bonk_count >= 1:
				_set_tutorial_step(3)
		3:
			if diner_world:
				for spot_var in diner_world.hide_spots:
					var spot: Dictionary = spot_var
					var hb: KnockedOutBody = spot["hidden_body"]
					if hb != null and is_instance_valid(hb):
						_set_tutorial_step(4)
						break
		4:
			if goo_puddles.is_empty() and destroyed_evidence_count >= 1:
				_set_tutorial_step(5)
		5:
			if diner_world:
				for st_var in diner_world.stations:
					var st: Dictionary = st_var
					if str(st["id"]) == "processor" and int(st["processing_species"]) >= 0:
						_set_tutorial_step(0)
						for c_var in customers:
							if is_instance_valid(c_var):
								(c_var as AlienCustomer).routine_timer = randf_range(7.0, 12.0)
						spawn_popup(Vector3(0.0, 1.8, -1.5), "TUTORIAL COMPLETE!", Color("#8EF567"))
						break


func spawn_customer(sp: AlienCustomer.Species, table_idx: int, desired: ItemEntity.ItemKind, smoke_pref: bool) -> AlienCustomer:
	var cfg := _get_night_config(night)
	var c := AlienCustomer.new()
	c.game_manager = self
	c.diner_world = diner_world
	c.setup(sp, table_idx, desired, smoke_pref, float(cfg["patience"]))
	c.panicked_escaped.connect(_on_witness_escaped)
	c.bonked_dropped.connect(_on_customer_bonked)
	c.order_expired.connect(_on_order_expired)
	get_parent().add_child(c)
	customers.append(c)
	return c


func get_active_evidence_count() -> int:
	var count := 0
	for gp in goo_puddles:
		if is_instance_valid(gp) and not (gp as GooPuddle).is_cleaned:
			count += 1
	for it in loose_items:
		if is_instance_valid(it) and (it as ItemEntity).is_evidence():
			count += 1
	for kb in knocked_bodies:
		if is_instance_valid(kb) and not (kb as KnockedOutBody).is_hidden:
			count += 1
	return count


func notify_evidence_changed() -> void:
	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)


func get_witnesses_at(world_pos: Vector3, exclude_customer: AlienCustomer = null) -> Array:
	var witnesses: Array = []
	for c_var in customers:
		if not is_instance_valid(c_var):
			continue
		var c := c_var as AlienCustomer
		if c == exclude_customer or c.has_been_bonked or c.state == AlienCustomer.State.LEAVING:
			continue
		if c.can_see_point(world_pos):
			witnesses.append(c)
	return witnesses


func perform_bonk(target: AlienCustomer) -> bool:
	if target == null or target.has_been_bonked:
		return false
	var witnesses := get_witnesses_at(target.global_position, target)
	var was_witnessed := not witnesses.is_empty()
	if was_witnessed:
		for w_var in witnesses:
			var w := w_var as AlienCustomer
			w.trigger_panic("SAW YOU!")
		suspicion = _clamp_suspicion(suspicion + 18.0)
		if sound:
			sound.play_alert()
		spawn_popup(target.global_position + Vector3(0.0, 1.5, 0.0), "WITNESSED!", Color("#FF3B30"))
	else:
		spawn_popup(target.global_position + Vector3(0.0, 1.5, 0.0), "BONK! DRAG TO KITCHEN!", Color("#FFD23F"))

	if sound:
		sound.play_bonk()
	bonk_count += 1
	_spawn_cartoon_puff(target.global_position + Vector3(0.0, 0.75, 0.0))
	target.bonk(was_witnessed)
	return true


func _on_customer_bonked(species_int: int, world_pos: Vector3, _was_witnessed: bool) -> void:
	var ev_k := ItemEntity.ItemKind.EVIDENCE_BOAR_CAP if species_int == AlienCustomer.Species.BOAR else ItemEntity.ItemKind.EVIDENCE_DEER_CASE
	var goo_col := Color("#B54CFF") if species_int == AlienCustomer.Species.BOAR else Color("#36E0A8")

	var ko_body := KnockedOutBody.new()
	ko_body.setup(species_int as AlienCustomer.Species)
	ko_body.position = Vector3(world_pos.x, 0.0, world_pos.z)
	get_parent().add_child(ko_body)
	knocked_bodies.append(ko_body)

	var ev := ItemEntity.new()
	ev.setup(ev_k)
	ev.position = world_pos + Vector3(0.42, 0.05, 0.15)
	get_parent().add_child(ev)
	loose_items.append(ev)

	var puddle := GooPuddle.new()
	puddle.setup(goo_col, world_pos)
	get_parent().add_child(puddle)
	goo_puddles.append(puddle)

	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)


func find_nearest_knocked_body(world_pos: Vector3, max_dist: float = 1.55) -> KnockedOutBody:
	var best: KnockedOutBody = null
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for kb_var in knocked_bodies:
		if not is_instance_valid(kb_var):
			continue
		var kb := kb_var as KnockedOutBody
		if kb.is_hidden or kb.is_dragged:
			continue
		var d := p2.distance_to(Vector2(kb.global_position.x, kb.global_position.z))
		if d < best_d:
			best_d = d
			best = kb
	return best


func consume_knocked_body(body: KnockedOutBody) -> void:
	if body == null:
		return
	knocked_bodies.erase(body)
	if is_instance_valid(body):
		body.queue_free()
	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)


func destroy_evidence_item(item: ItemEntity, pos: Vector3) -> void:
	if item.is_evidence():
		destroyed_evidence_count += 1
		suspicion = _clamp_suspicion(suspicion - 10.0)
		spawn_popup(pos + Vector3(0.0, 1.35, 0.0), "EVIDENCE DESTROYED!", Color("#5CE66E"))
	else:
		spawn_popup(pos + Vector3(0.0, 1.35, 0.0), "BURNT TRASH!", Color("#FF9B3D"))
	if sound:
		sound.play_incinerate()
	item.queue_free()
	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)


func serve_lure_soda_to_customer(soda: ItemEntity, customer: AlienCustomer) -> bool:
	if soda == null or customer == null or not soda.is_lure_soda():
		return false
	if customer.is_served or customer.state != AlienCustomer.State.SEATED:
		return false
	var lured := customer.force_restroom_break()
	if not lured:
		return false
	soda.queue_free()
	if sound:
		sound.play_soda()
	spawn_popup(customer.global_position + Vector3(0.0, 1.6, 0.0), "FIZZY SODA! -> RESTROOM!", Color("#FF6B6B"))
	return true


func trigger_radio_lure() -> int:
	var lured := 0
	for c_var in customers:
		if not is_instance_valid(c_var):
			continue
		var c := c_var as AlienCustomer
		if c.species == AlienCustomer.Species.BOAR and c.state == AlienCustomer.State.SEATED and not c.is_served:
			if c.force_smoking_break():
				lured += 1
	return lured


func serve_dish_to_customer(dish: ItemEntity, customer: AlienCustomer) -> bool:
	if customer.is_served or not dish.is_cooked_dish():
		return false
	if customer.desired_dish == dish.kind:
		var base := 60 if dish.kind == ItemEntity.ItemKind.DISH_BOAR_STEAK else 70
		var tip := 20 if (customer.order_time_left / customer.order_max_time) > 0.4 else 5
		cash += base + tip
		served_count += 1
		dish.queue_free()
		customer.fulfill_order(false)
		if sound:
			sound.play_serve()
		spawn_popup(customer.global_position + Vector3(0.0, 1.5, 0.0), "+$%d SERVED!" % (base + tip), Color("#5CE66E"))
		emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)
		return true
	# Wrong dish: 50% base price, $0 tip, +8 suspicion (Section 8.1)
	var half_base := 30 if dish.kind == ItemEntity.ItemKind.DISH_BOAR_STEAK else 35
	cash += half_base
	served_count += 1
	suspicion = _clamp_suspicion(suspicion + 8.0)
	dish.queue_free()
	customer.fulfill_order(true)
	if sound:
		sound.play_alert()
	spawn_popup(customer.global_position + Vector3(0.0, 1.5, 0.0), "WRONG DISH! +$%d (+8%% SUSP)" % half_base, Color("#FF9B3D"))
	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)
	return true


func find_nearest_bonkable_customer(world_pos: Vector3, max_dist: float) -> AlienCustomer:
	var best: AlienCustomer = null
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for c_var in customers:
		if not is_instance_valid(c_var): continue
		var c := c_var as AlienCustomer
		if c.has_been_bonked or c.is_served: continue
		if c.state == AlienCustomer.State.LEAVING or c.state == AlienCustomer.State.SEATED: continue
		var d := p2.distance_to(Vector2(c.global_position.x, c.global_position.z))
		if d < best_d:
			best_d = d
			best = c
	return best


func find_nearest_customer(world_pos: Vector3, max_dist: float, seated_only: bool) -> AlienCustomer:
	var best: AlienCustomer = null
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for c_var in customers:
		if not is_instance_valid(c_var): continue
		var c := c_var as AlienCustomer
		if c.has_been_bonked or c.is_served: continue
		if seated_only and c.state != AlienCustomer.State.SEATED: continue
		var d := p2.distance_to(Vector2(c.global_position.x, c.global_position.z))
		if d < best_d:
			best_d = d
			best = c
	return best


func find_nearest_loose_item(world_pos: Vector3, max_dist: float) -> ItemEntity:
	var best: ItemEntity = null
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for it_var in loose_items:
		if not is_instance_valid(it_var): continue
		var it := it_var as ItemEntity
		if it.is_flying: continue
		var d := p2.distance_to(Vector2(it.global_position.x, it.global_position.z))
		if d < best_d:
			best_d = d
			best = it
	return best


func find_nearest_puddle(world_pos: Vector3, max_dist: float) -> GooPuddle:
	var best: GooPuddle = null
	var best_d := max_dist
	var p2 := Vector2(world_pos.x, world_pos.z)
	for gp_var in goo_puddles:
		if not is_instance_valid(gp_var): continue
		var gp := gp_var as GooPuddle
		if gp.is_cleaned: continue
		var d := p2.distance_to(Vector2(gp.global_position.x, gp.global_position.z))
		if d < best_d:
			best_d = d
			best = gp
	return best


func _find_free_table() -> int:
	for idx in range(DinerWorld.TABLE_SEATS.size()):
		var used := false
		for c_var in customers:
			if is_instance_valid(c_var) and (c_var as AlienCustomer).table_index == idx:
				used = true
				break
		if not used:
			return idx
	return -1


func _on_witness_escaped(_c: AlienCustomer) -> void:
	suspicion_floor = minf(MAX_SUSPICION_FLOOR, suspicion_floor + 15.0)
	suspicion = _clamp_suspicion(suspicion + 40.0)
	if sound:
		sound.play_alert()
	spawn_popup(DinerWorld.ENTRANCE_POS + Vector3(0.0, 1.5, 0.0), "WITNESS ESCAPED! FLOOR %d%%!" % int(suspicion_floor), Color("#FF3B30"))
	emit_signal("stats_changed", cash, suspicion, get_active_evidence_count(), served_count)


func _on_order_expired(_c: AlienCustomer) -> void:
	suspicion = _clamp_suspicion(suspicion + 8.0)


func _finish_shift(busted: bool) -> void:
	if busted:
		state = GameState.BUSTED
		if sound: sound.play_busted()
		emit_signal("shift_finished", false, 0, cash, served_count, true)
	else:
		var cfg := _get_night_config(night)
		var thresh: Array = cfg["stars"]
		var stars := 0
		if cash >= int(thresh[2]): stars = 3
		elif cash >= int(thresh[1]): stars = 2
		elif cash >= int(thresh[0]): stars = 1
		state = GameState.WIN
		if sound:
			if stars >= 1: sound.play_pass()
			else: sound.play_busted()
		emit_signal("shift_finished", stars >= 1, stars, cash, served_count, false)


func _spawn_cartoon_puff(world_pos: Vector3) -> void:
	var puff := MeshInstance3D.new()
	var sp := SphereMesh.new()
	sp.radius = 0.55
	sp.height = 1.0
	puff.mesh = sp
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = Color(1.0, 0.96, 0.85, 0.95)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	puff.material_override = m
	puff.position = world_pos
	get_parent().add_child(puff)
	var tw := puff.create_tween()
	tw.set_parallel(true)
	tw.tween_property(puff, "scale", Vector3(1.9, 1.6, 1.9), 0.32).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(m, "albedo_color:a", 0.0, 0.35)
	tw.chain().tween_callback(puff.queue_free)


func spawn_popup(world_pos: Vector3, text: String, col: Color) -> void:
	var lbl := Label3D.new()
	lbl.text = text
	lbl.font_size = 34
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.modulate = col
	lbl.outline_size = 9
	lbl.outline_modulate = Color("#241812")
	lbl.position = world_pos
	get_parent().add_child(lbl)
	var tw := lbl.create_tween()
	tw.set_parallel(true)
	tw.tween_property(lbl, "position:y", lbl.position.y + 0.9, 0.95)
	tw.tween_property(lbl, "modulate:a", 0.0, 0.95).set_delay(0.25)
	tw.chain().tween_callback(lbl.queue_free)
